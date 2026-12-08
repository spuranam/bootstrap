#!/usr/bin/env node
// Offline linter for the shell embedded in mise `run` blocks.
//
// mise stores task (and doctor-check) shell inline in TOML, where shellcheck
// cannot see it. This extracts every `run = …` value from the config*.toml
// files — multi-line `'''…'''`/`"""…"""` blocks, single-line `"…"`/`'…'`
// strings, and `[ … ]` arrays (each element is a separate mise shell
// invocation) — writes each command to a temp script, and runs shellcheck over
// them. It never edits the configuration, so it introduces no behavior change —
// only lint coverage.
//
// Usage: node tools/lint-task-shell.mjs [config_dir]
//   SHELLCHECK  path to the shellcheck binary (defaults to `shellcheck` on PATH)
//
// The `verify:shell` task puts the pinned shellcheck on PATH via `mise exec`,
// mirroring how `verify:docs` resolves markdownlint. The pure parser functions
// are exported for unit testing (tools/lint-task-shell.test.mjs).

import { readdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

// Parse a single TOML string beginning at index `i` (a quote character).
// Returns { value, end } where `end` is the index just past the closing quote.
export function parseString(text, i) {
  if (text.startsWith("'''", i) || text.startsWith('"""', i)) {
    const delim = text.slice(i, i + 3);
    const j = text.indexOf(delim, i + 3);
    if (j === -1) throw new Error("unterminated multi-line string");
    // TOML trims a newline immediately after the opening delimiter.
    const body = text.slice(i + 3, j).replace(/^\r?\n/, "");
    return { value: body, end: j + 3 };
  }
  if (text[i] === "'") {
    // Literal string: no escapes, ends at the next single quote.
    const j = text.indexOf("'", i + 1);
    if (j === -1) throw new Error("unterminated literal string");
    return { value: text.slice(i + 1, j), end: j + 1 };
  }
  if (text[i] === '"') {
    // Basic string: handle the escape sequences shell commands actually use.
    let out = "";
    for (let j = i + 1; j < text.length; j++) {
      const c = text[j];
      if (c === "\\") {
        const n = text[j + 1];
        out += n === "n" ? "\n" : n === "t" ? "\t" : n === "r" ? "\r" : n;
        j++;
        continue;
      }
      if (c === '"') return { value: out, end: j + 1 };
      out += c;
    }
    throw new Error("unterminated basic string");
  }
  throw new Error("expected a quoted string");
}

// Parse a `run = ` value (string or array) beginning at index `i`.
// Returns { values: string[], end }.
export function parseValue(text, i) {
  while (text[i] === " " || text[i] === "\t") i++;
  if (text[i] === "[") {
    const values = [];
    i++;
    while (i < text.length) {
      while (i < text.length && /[\s,]/.test(text[i])) i++;
      if (text[i] === "#") {
        const nl = text.indexOf("\n", i);
        i = nl === -1 ? text.length : nl + 1;
        continue;
      }
      if (text[i] === "]") return { values, end: i + 1 };
      if (text[i] === "'" || text[i] === '"') {
        const { value, end } = parseString(text, i);
        values.push(value);
        i = end;
      } else {
        throw new Error("unexpected token in run array");
      }
    }
    throw new Error("unterminated run array");
  }
  if (text[i] === "'" || text[i] === '"') {
    const { value, end } = parseString(text, i);
    return { values: [value], end };
  }
  // Non-string value (should not happen for `run`); skip the rest of the line.
  const nl = text.indexOf("\n", i);
  return { values: [], end: nl === -1 ? text.length : nl + 1 };
}

// Extract every `run = …` command from TOML text, remembering its source line.
// `file` is only used to label results. Returns [{ file, line, index, body }].
export function extractCommandsFromText(text, file = "inline") {
  const commands = [];
  const keyRe = /^[ \t]*run[ \t]*=[ \t]*/gm;
  let match;
  while ((match = keyRe.exec(text)) !== null) {
    const valueStart = match.index + match[0].length;
    const line = text.slice(0, valueStart).split("\n").length; // 1-indexed
    let parsed;
    try {
      parsed = parseValue(text, valueStart);
    } catch (error) {
      throw new Error(`${file}:${line}: ${error.message}`);
    }
    parsed.values.forEach((body, idx) => {
      commands.push({
        file,
        line,
        index: parsed.values.length > 1 ? idx + 1 : null,
        body,
      });
    });
    // Resume scanning past the value we just consumed so a `run =` appearing
    // inside a multi-line body is not mistaken for another key.
    keyRe.lastIndex = parsed.end;
  }
  return commands;
}

function main() {
  const configDir = process.argv[2] ?? process.env.MISE_CONFIG_DIR ?? process.cwd();
  const shellcheck = process.env.SHELLCHECK ?? "shellcheck";

  // Collect config*.toml at the repository root (config.toml plus config.<module>.toml).
  const tomlFiles = readdirSync(configDir)
    .filter((name) => /^config(\.[a-z-]+)?\.toml$/.test(name))
    .sort();

  const commands = tomlFiles.flatMap((file) =>
    extractCommandsFromText(readFileSync(join(configDir, file), "utf8"), file),
  );

  if (commands.length === 0) {
    console.error("No task shell commands found; check the config directory argument.");
    process.exit(1);
  }

  const workDir = mkdtempSync(join(tmpdir(), "mise-task-shell-"));
  let failed = 0;
  try {
    for (const { file, line, index, body } of commands) {
      const suffix = index === null ? "" : `-${index}`;
      const scriptName = `${file.replace(/\.toml$/, "")}-L${line}${suffix}.sh`;
      const scriptPath = join(workDir, scriptName);
      // mise runs task shell with POSIX sh by default; lint it as sh.
      writeFileSync(scriptPath, `# shellcheck shell=sh\n${body}\n`);
      const result = spawnSync(shellcheck, ["--format=tty", scriptPath], {
        encoding: "utf8",
      });
      if (result.error) {
        console.error(`Could not run shellcheck (${shellcheck}): ${result.error.message}`);
        process.exit(1);
      }
      if (result.status !== 0) {
        failed++;
        const where = index === null
          ? `${file} (run block at line ${line})`
          : `${file} (run array element ${index} at line ${line})`;
        // Rewrite the temp path in output back to the real source for context.
        const out = (result.stdout + result.stderr).replaceAll(scriptPath, where);
        process.stderr.write(out);
      }
    }
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }

  if (failed > 0) {
    console.error(`\nshellcheck reported problems in ${failed} of ${commands.length} run command(s).`);
    process.exit(1);
  }
  console.log(`Task shell lint passed: ${commands.length} run command(s) across ${tomlFiles.length} config file(s).`);
}

// Run only when invoked directly, so tests can import the parser without IO.
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main();
}
