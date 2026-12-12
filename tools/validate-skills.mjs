#!/usr/bin/env node
// Offline, dependency-free checks for the repository's intentionally simple
// Agent Skills frontmatter, documentation links, and config invariants. Not a
// general YAML parser. Pure helpers are exported for unit testing
// (tools/validate-skills.test.mjs); all IO runs only in main().
import { existsSync, readFileSync, readlinkSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const skillsDir = join(repo, '.agents', 'skills');
const claudeSkillsDir = join(repo, '.claude', 'skills');
const claudeInstructionsFile = join(repo, 'CLAUDE.md');
const catalogFile = join(repo, 'SKILLS.md');
const errors = [];
const required = [
  'workstation-bootstrap',
  'mise-module-authoring',
  'credential-setup',
  'cloud-development',
  'workstation-diagnostics',
];

function requireFile(path) {
  if (!existsSync(path) || !statSync(path).isFile()) {
    errors.push(`Missing file: ${path}`);
    return null;
  }
  return readFileSync(path, 'utf8');
}

// GitHub-style heading slug: lowercase, drop non-word characters, spaces to
// hyphens, trim stray hyphens. Matches anchors such as DECISIONS.md#adr-016--...
export function slugify(headingText) {
  return headingText
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, '')
    .replace(/ /g, '-')
    .replace(/^-+|-+$/g, '');
}

// Config invariant: the Python pin in config.toml must match the exact
// interpreter version hardcoded into CLOUDSDK_PYTHON in config.macos.toml
// (see ADR-006). Returns an array of error strings (empty when consistent).
export function checkPinInvariant(coreToml, macosToml) {
  const errs = [];
  const pin = coreToml.match(/^python\s*=\s*"([^"]+)"/m)?.[1];
  const cloudsdk = macosToml.match(/^\s*CLOUDSDK_PYTHON\s*=\s*"([^"]+)"/m)?.[1];
  if (!pin) errs.push('config.toml: could not find the python = "x.y.z" pin');
  else if (!cloudsdk) errs.push('config.macos.toml: could not find CLOUDSDK_PYTHON');
  else if (!cloudsdk.includes(`/python/${pin}/`)) {
    errs.push(
      `config.macos.toml: CLOUDSDK_PYTHON (${cloudsdk}) does not reference the ` +
      `config.toml python pin ${pin} — update both together (ADR-006)`,
    );
  }
  return errs;
}

// Claude Code discovers project-local skills under .claude/skills. Keep those
// entries as relative symlinks to the canonical .agents/skills directories.
export function checkClaudeSkillAdapters(skillNames, entries) {
  const errs = [];
  const byName = new Map(entries.map((entry) => [entry.name, entry]));
  for (const name of skillNames) {
    const entry = byName.get(name);
    if (!entry) {
      errs.push(`.claude/skills: missing adapter for ${name}`);
    } else if (!entry.isSymlink) {
      errs.push(`.claude/skills/${name}: expected a symlink to the canonical skill`);
    } else if (entry.target !== `../../.agents/skills/${name}`) {
      errs.push(`.claude/skills/${name}: expected relative target ../../.agents/skills/${name}`);
    }
  }
  for (const entry of entries) {
    if (!skillNames.includes(entry.name)) errs.push(`.claude/skills: unexpected adapter ${entry.name}`);
  }
  return errs;
}

export function checkClaudeInstructionBridge(content) {
  return /^@AGENTS\.md\s*$/m.test(content)
    ? []
    : ['CLAUDE.md: expected an @AGENTS.md import so Claude Code receives the shared repository instructions'];
}

// Heading slugs for a Markdown file, with numeric suffixes for repeats.
const slugCache = new Map();
function headingSlugs(path) {
  if (slugCache.has(path)) return slugCache.get(path);
  const slugs = new Set();
  const counts = new Map();
  const content = existsSync(path) ? readFileSync(path, 'utf8') : '';
  for (const match of content.matchAll(/^#{1,6}\s+(.+?)\s*$/gm)) {
    const base = slugify(match[1]);
    const seen = counts.get(base) ?? 0;
    counts.set(base, seen + 1);
    slugs.add(seen === 0 ? base : `${base}-${seen}`);
  }
  slugCache.set(path, slugs);
  return slugs;
}

function checkLinks(path, content) {
  for (const match of content.matchAll(/\]\(([^)]+)\)/g)) {
    const [rawHref, ...fragmentParts] = match[1].split('#');
    const href = rawHref.trim();
    const fragment = fragmentParts.join('#').trim();
    if (/^(https?:\/\/|mailto:)/i.test(href)) continue;
    if (href.startsWith('/')) {
      errors.push(`${path}: absolute Markdown link is not portable: ${href}`);
      continue;
    }
    const target = href ? resolve(dirname(path), decodeURIComponent(href)) : path;
    if (href && !existsSync(target)) {
      errors.push(`${path}: broken link: ${href}`);
      continue;
    }
    // Validate intra-repo anchors (heading fragments) against the target file.
    if (fragment && target.endsWith('.md')) {
      if (!headingSlugs(target).has(fragment.toLowerCase())) {
        const where = href || basename(path);
        errors.push(`${path}: broken anchor: ${where}#${fragment}`);
      }
    }
  }
}

function walkMarkdown(dir, acc = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkMarkdown(full, acc);
    else if (entry.name.endsWith('.md')) acc.push(full);
  }
  return acc;
}

function main() {
  const names = existsSync(skillsDir) ? readdirSync(skillsDir).filter((name) => {
    return statSync(join(skillsDir, name)).isDirectory();
  }).sort() : [];
  const catalog = requireFile(catalogFile);
  requireFile(join(repo, 'AGENTS.md'));
  const claudeInstructions = requireFile(claudeInstructionsFile);
  if (claudeInstructions !== null) errors.push(...checkClaudeInstructionBridge(claudeInstructions));
  for (const name of required) {
    if (!names.includes(name)) errors.push(`Required skill directory missing: ${name}`);
  }
  for (const name of names) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) || name.length > 64) {
      errors.push(`Invalid skill directory name: ${name}`);
    }
    const file = join(skillsDir, name, 'SKILL.md');
    const content = requireFile(file);
    if (content === null) continue;
    const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
    if (!match) {
      errors.push(`${file}: expected YAML frontmatter at start`);
      continue;
    }
    const properties = new Map();
    for (const line of match[1].split(/\r?\n/)) {
      const property = line.match(/^([a-z-]+):\s*(.*?)\s*$/);
      if (!property) {
        errors.push(`${file}: unsupported frontmatter line (keep a simple key: value): ${line}`);
        continue;
      }
      if (properties.has(property[1])) errors.push(`${file}: duplicate ${property[1]} property`);
      properties.set(property[1], property[2].replace(/^(['"])(.*)\1$/, '$2'));
    }
    const declaredName = properties.get('name') ?? '';
    const description = properties.get('description') ?? '';
    if (declaredName !== name) errors.push(`${file}: frontmatter name must match directory ${name}`);
    if (!description || description.length > 1024) errors.push(`${file}: description must be 1–1024 characters`);
    if (!content.slice(match[0].length).trim()) errors.push(`${file}: missing skill instructions`);
    if (catalog && !catalog.includes(`.agents/skills/${name}/SKILL.md`)) {
      errors.push(`${catalogFile}: skill ${name} not listed with its SKILL.md link`);
    }
  }

  if (!existsSync(claudeSkillsDir) || !statSync(claudeSkillsDir).isDirectory()) {
    errors.push(`Missing Claude skill adapter directory: ${claudeSkillsDir}`);
  } else {
    const adapters = readdirSync(claudeSkillsDir, { withFileTypes: true }).map((entry) => {
      const path = join(claudeSkillsDir, entry.name);
      return {
        name: entry.name,
        isSymlink: entry.isSymbolicLink(),
        target: entry.isSymbolicLink() ? readlinkSync(path) : '',
      };
    });
    errors.push(...checkClaudeSkillAdapters(names, adapters));
  }

  // Repo-wide Markdown link and anchor validation (file existence + heading anchors).
  const markdownFiles = walkMarkdown(repo);
  for (const file of markdownFiles) checkLinks(file, readFileSync(file, 'utf8'));

  // Config invariant (ADR-006).
  const coreConfig = requireFile(join(repo, 'config.toml'));
  const macosConfig = requireFile(join(repo, 'config.macos.toml'));
  if (coreConfig && macosConfig) errors.push(...checkPinInvariant(coreConfig, macosConfig));

  if (errors.length) {
    for (const error of errors) console.error(`ERROR: ${error}`);
    console.error(`Agent Skills validation failed (${errors.length} error${errors.length === 1 ? '' : 's'}).`);
    process.exitCode = 1;
  } else {
    console.log(`Agent Skills validation passed: ${names.length} skills, ${markdownFiles.length} Markdown files (links and anchors), config pin invariant.`);
  }
}

// Run only when invoked directly, so tests can import the helpers without IO.
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main();
}
