# Agent Skills catalog

Agent Skills are **task-specific instructions** that compatible coding assistants load on demand. This file is a
human-readable directory; it is **not** an auto-discovered skill. The individual `SKILL.md` files are the standard
format. See [Agent Skills specification](https://agentskills.io/specification).

Repository-wide agent rules: [AGENTS.md](AGENTS.md). Operator documentation: [README.md](README.md). Security policy:
[docs/SECURITY.md](docs/SECURITY.md).

| Skill | Use when | Scope |
| --- | --- | --- |
| [workstation-bootstrap](.agents/skills/workstation-bootstrap/SKILL.md) | First-time setup, adoption, or safe re-provisioning of a reviewed macOS/Linux seed | This repository |
| [mise-module-authoring](.agents/skills/mise-module-authoring/SKILL.md) | Changing mise declarations, tool versions/locks, tasks, dotfiles, or checks | This repository |
| [credential-setup](.agents/skills/credential-setup/SKILL.md) | Per-device SSH/GitHub auth, Bitwarden/fnox, or AI provider secrets | This repository |
| [cloud-development](.agents/skills/cloud-development/SKILL.md) | Cloud/Kubernetes capability setup, gcloud/ADC/Python issues, or OpenShift/Tekton | This repository |
| [workstation-diagnostics](.agents/skills/workstation-diagnostics/SKILL.md) | Diagnosing mise, package, dotfile, authentication, or runtime failures | This repository |

## Discovery and usage

All three clients use the same project skill content. Codex and OpenCode discover
`.agents/skills/<name>/SKILL.md`; Claude Code discovers `.claude/skills/<name>/SKILL.md`. The latter paths are relative
symlinks to the canonical `.agents/skills/` directories. OpenCode scans both locations and gives `.agents/skills/`
higher precedence, so it loads the canonical copy. [`CLAUDE.md`](CLAUDE.md) imports [`AGENTS.md`](AGENTS.md), giving
Claude Code the same repository instructions as Codex and OpenCode, including on versions or sessions that do not
load `AGENTS.md` directly. See the [Codex](https://developers.openai.com/codex/skills/),
[Claude Code](https://code.claude.com/docs/en/skills), and [OpenCode](https://opencode.ai/docs/skills/) discovery
documentation. Open **this Git repository** as the working project; merely installing its global mise configuration
does not make its maintenance skills global.

Ask your assistant to perform a specific task such as _"Use the mise-module-authoring skill to add a pinned tool to the
Kubernetes module."_ Some assistants offer an explicit skill picker; automatic selection is not guaranteed.

Each skill has frontmatter with a unique `name`, a trigger-oriented `description`, and focused instructions. Skills do
not grant OS permissions or access to secrets; existing agent permissions and device policy still apply.

## Repository skills versus globally available developer skills

The five skills above maintain **this workstation repository**. They are intentionally not deployed globally by
`config.ai.toml`. For reusable Go, Kubernetes, Tekton or supply-chain development skills in _other_ repositories, prefer
dedicated, reviewed skills in those projects or an explicitly approved global `~/.agents/skills` collection.

Mise can discover skills shipped by certain installed tools: `mise skills ls`. Its `mise skills sync` links
tool-provided skills into an agent directory, which is a **different mechanism** from this repo's five maintained
skills. Do not enable automatic synchronization or link unreviewed skills globally by default. See
[mise skills documentation](https://mise.jdx.dev/cli/skills.html).

## Maintaining and validating skills

- Edit the canonical `.agents/skills/<name>/SKILL.md`; keep `.claude/skills/<name>` as a relative symlink to it. Do not
  maintain duplicate skill bodies. Keep `CLAUDE.md` as an import of shared `AGENTS.md` instructions, not a second set of
  project rules.
- Run `mise run verify:skills` after changes. It runs pinned markdownlint across every Markdown file before validating
  skill metadata, catalog links, Claude skill adapters and the shared-instructions import. Use
  `node tools/validate-skills.mjs` only when an offline metadata-only check is necessary.
- New skill directories are discovered automatically. Each must contain a conforming `SKILL.md` and be linked from this
  catalog; the five baseline skills remain required.
- CI applies the same combined gate. The local metadata validator is **not** a complete YAML/specification parser; use
  `skills-ref validate` if its reference CLI is installed for an additional check. Claude Code users can run
  `claude plugin validate .agents/skills` to validate the canonical skill directories; validating `.claude/skills`
  alone skips its symlinked entries.
- Keep skills declarative and advisory. Never embed credentials, autonomous login, destructive commands, or unreviewed
  third-party scripts.
- For real trigger and behavior checks in Codex, Claude Code, or OpenCode, use the opt-in cases in
  [docs/SKILL-EVALUATION.md](docs/SKILL-EVALUATION.md). CI does not call hosted models and cannot prove that an agent
  selected or followed a skill.
