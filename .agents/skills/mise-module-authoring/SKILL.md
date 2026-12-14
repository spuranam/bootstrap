---
name: mise-module-authoring
description: Use when changing repository mise declarations, tool versions or locks, tasks, dotfiles, or diagnostic checks.
---

# Authoring mise modules

## Principles

- Read [architecture](../../../ARCHITECTURE.md), [decisions](../../../DECISIONS.md), and
  [AGENTS.md](../../../AGENTS.md).
- Prefer native mise configuration. Add code only when `[tools]`, packages, tasks, dotfiles, wrappers and diagnostics
  cannot express the requirement.
- Preserve `config.toml` as a credential-free, small CLI foundation. Put optional software in an existing capability
  (`desktop`, `ai`, `cloud`, `kubernetes`, `supply-chain`, `bitwarden`) unless a distinct lifecycle justifies another.
- Support macOS/Linux explicitly; OS-specific system packages belong in appropriate platform/module declarations. Don't
  assume GUI packages are available on headless Linux.
- Pin important runtimes, document justified `latest` usage, and avoid committing guessed `mise.lock` entries.
- For standalone Go CLIs, prefer mise's `go:` backend with an exact module release version; check the module's Go
  requirement against the managed runtime. Keep Go libraries in the consuming project's `go.mod`. The Go backend lock
  records the top-level module version only, so review the upstream module's dependency metadata and checksum behavior.
- For tools that need shell hooks, manage the CLI declaratively but document the per-device hook in the user's local
  shell configuration; do not deploy it by editing the user's local shell body.
- Preserve project `auto_install = false`. Tasks and diagnostics must fail clearly when their prerequisites are absent;
  document an explicit bootstrap or `mise install` command instead of relying on task-time installation.
- Never add secrets, work/personal identity details, or cloud tokens to TOML or dotfiles.
- On macOS, keep the repository-owned `~/.zshrc` surface limited to the mise activation block and the bridge declared
  in `config.macos.toml`. Preserve untracked `~/.zshrc.local`; never absorb its device-specific contents into Git.
- Manage macOS zsh with the Homebrew `zsh` package and pin Oh My Zsh through `[bootstrap.repos]`; never run the upstream
  installer, keep framework activation and plugins/themes in `~/.zshrc.local`, and leave `/etc/shells`/`chsh` as an
  explicit per-device step. See [ADR-016](../../../DECISIONS.md#adr-016--homebrew-zsh-with-pinned-oh-my-zsh).
- Declare shared Apple Silicon formulae with native `brew:` packages in `config.macos.toml`. Preserve the reviewed
  GNU-first macOS PATH, including formula `gnubin`, `gnu-getopt`, GNU binutils and OpenSSL CLI paths. Do not add global
  compiler/linker flags for keg-only libraries without a separate reviewed requirement. See
  [ADR-014](../../../DECISIONS.md#adr-014--gnu-first-macos-command-environment).

## Workflow

1. Identify the correct `config.<capability>.toml` and check existing patterns before changing syntax.
2. Verify that the proposed mise feature and backend exist in the target version, especially for bootstrap packages,
   module selection, wrappers and dotfile merge semantics.
3. Make the smallest declarative edit. Preserve existing user settings and the Linux/macos separation.
4. Update `README.md` for changed user-facing behavior; add an ADR if changing an architectural commitment.
5. Validate `mise config ls`, `mise tasks validate`, and the relevant
   `mise -E <modules> bootstrap --dry-run --skip task` preview **when mise is available**.
6. Run `mise run verify:docs` if Markdown changed, or `mise run verify:skills` if skill/catalog files changed. Inspect
   `mise dot diff` before applying any dotfile change.
7. Report the planned install/update/removal effect; request approval before any real bootstrap, upgrade, Git push or
   system modification.

## Avoid

No new top-level Bash installer, secrets in global `[env]`, unconditional native package installation, or silent
deletion of previously installed tools.
