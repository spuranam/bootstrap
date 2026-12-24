# Validation and quality gates

Use these checks to review repository changes. They do not prove that a workstation installed or works correctly.

For commands run from a checkout outside the active mise config directory, set `MISE_CONFIG_DIR="$PWD"`. Omit the
prefix when the checkout is `~/.config/mise`.

## Markdown and Agent Skills

The Markdown and shell linters are pinned, locked, task-only dependencies declared in the `maintenance` capability
(committed to `mise.maintenance.lock`). They are not part of workstation bootstrap; install them explicitly once from
their locks after mise and Node.js are available:

```sh
MISE_CONFIG_DIR="$PWD" MISE_LOCKED=1 mise -E maintenance install --locked \
  node@26 npm:markdownlint-cli2@0.25.0 aqua:koalaman/shellcheck@0.12.0 aqua:gitleaks/gitleaks@8.30.1
```

Prettier is pinned in the base configuration for interactive formatting of selected files. Format an explicit file or
directory with `prettier --write <path>` and review the diff; use `prettier --check <path>` to check formatting without
changing files. Prettier can reflow Markdown, so do not run it across the repository as a bulk operation without
reviewing the resulting diff.

After Markdown changes, lint every Markdown file, including hidden project skills:

```sh
MISE_CONFIG_DIR="$PWD" mise run verify:docs
```

After changing `AGENTS.md`, `CLAUDE.md`, `SKILLS.md`, `.agents/skills/` or `.claude/skills/`, run the combined check. It
lints Markdown first, then checks skill directories, required frontmatter, catalog entries, documentation links, the
Claude symlink adapters, and the shared-instructions import:

```sh
MISE_CONFIG_DIR="$PWD" mise run verify:skills
```

When the linter cannot be installed, `node tools/validate-skills.mjs` provides an offline metadata and link check only;
it does not replace Markdown lint. For a full Agent Skills format check, run an independently installed
`skills-ref validate .agents/skills/<name>` for each skill.

Claude Code also provides a skill validator. Run it against the canonical directories because its validator skips the
symlink adapters, even though Claude sessions follow those links when loading skills:

```sh
claude plugin validate .agents/skills
```

Static checks do not establish that an assistant actually selects a skill for a request. Use the opt-in
[manual skill evaluation guide](SKILL-EVALUATION.md) for runtime discovery and behavior checks.

## Mise configuration checks

Run these on a supported macOS or Linux system with mise installed:

```sh
MISE_CONFIG_DIR="$PWD" mise config ls
MISE_CONFIG_DIR="$PWD" mise tasks validate
MISE_CONFIG_DIR="$PWD" mise -E full bootstrap --dry-run --skip task
MISE_CONFIG_DIR="$PWD" mise bootstrap status
MISE_CONFIG_DIR="$PWD" mise doctor
MISE_CONFIG_DIR="$PWD" mise doctor project
```

The config and task commands check parsing. The bootstrap dry run previews declarative changes without applying them;
`--skip task` avoids running the post-bootstrap task. `mise doctor project` may report missing tools before bootstrap;
run it after the selected tools have been installed.

## CI coverage

CI runs several offline gates — Markdown lint, Agent Skills plus link/anchor checks and the config pin invariant
(`verify:skills`), unit tests for the Node validators (`verify:tools`), task-shell shellcheck (`verify:shell`) and a
gitleaks secret scan (`verify:secrets`) — then parses mise configuration and previews selected capability combinations
on macOS, Ubuntu and Fedora. It installs the pinned, locked task-only linters and minimum Fedora container
prerequisites. The config matrix excludes the Flatpak package manager because CI does not configure or trust Flathub.
CI does not run non-dry-run workstation bootstrap, install GUI apps, or perform privileged package setup.

## Real-device acceptance

Before declaring a platform ready, validate it on a fresh or disposable device. Record the OS version, architecture,
mise version, selected capabilities, lockfile revision, bootstrap result and applicable README Step 9 checks. Never
record identity values, tokens, private keys or credential paths.

1. **macOS Apple Silicon:** Apply the reviewed locked bootstrap, open a fresh login shell, and run
   `mise run macos:brew-check` and `mise run podman:desktop-check`. Confirm unprefixed GNU commands and Homebrew
   developer CLIs resolve under `/opt/homebrew`; complete Podman Desktop onboarding and initialize its machine.
2. **Ubuntu and Fedora:** Complete the documented Flatpak/Flathub preflight, apply the reviewed configuration with the
   expected package manager, and run `mise run podman:desktop-check`. Confirm the CLI foundation and user Flatpak app.
3. **Podman-backed `act`:** Start the Podman machine or rootless socket, run a representative workflow with
   `mise run act-podman -- <event>`, and record which workflow features work. Upstream `act` does not guarantee Podman
   compatibility; CI remains the source of truth for workflows not validated locally.
4. **Rerun:** Confirm user files are preserved and `mise dot diff` is understandable.
5. **Python and uv:** `uv python list --only-installed` shows the mise-installed interpreter; uv does not download a
   second Python.
6. **gcloud:** On macOS, `mise run cloud:python-check` shows workstation Python 3.14.11 for both Python and gcloud. On
   Linux, confirm `CLOUDSDK_PYTHON` is unset and gcloud uses its backend-provided runtime.
7. **Cloud and Kubernetes CLIs:** With those capabilities selected, `mise run cloud:check` reports gcloud, Azure CLI,
   OpenTofu and cloudflared versions. `mise run kubernetes:check` reports the configured Kubernetes/OpenShift CLI and
   installer versions, including Kustomize.
8. **Locks:** Before the first consumer bootstrap, a seed maintainer has generated and reviewed locks for supported
   platforms, tested a locked installation and committed the lockfiles and dependency sidecars.

CI checks configuration and dry-run plans only. It is **not** a substitute for real-device acceptance: package-manager
installs, macOS (Homebrew/GNU PATH, Oh My Zsh, casks), Podman machine creation, Flatpak desktop integration, SSO/OAuth
and persistent multi-run behavior on a durable device remain unproven. Config parsing and dry runs on an already
configured machine do not satisfy these criteria.
