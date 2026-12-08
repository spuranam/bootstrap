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
  node@26 npm:markdownlint-cli@0.50.1 aqua:koalaman/shellcheck@0.12.0
```

After Markdown changes, lint every Markdown file, including hidden project skills:

```sh
MISE_CONFIG_DIR="$PWD" mise run verify:docs
```

After changing `AGENTS.md`, `SKILLS.md` or `.agents/skills/`, run the combined check. It lints Markdown first, then
checks the skill directories, required frontmatter, catalog entries and documentation links:

```sh
MISE_CONFIG_DIR="$PWD" mise run verify:skills
```

When the linter cannot be installed, `node tools/validate-skills.mjs` provides an offline metadata and link check only;
it does not replace Markdown lint. For a full Agent Skills format check, run an independently installed
`skills-ref validate .agents/skills/<name>` for each skill.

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
prerequisites.

A dedicated `e2e` job additionally performs a **real locked bootstrap** on a clean, non-root Ubuntu runner
(`desktop,supply-chain`): it installs foundation and supply-chain tools, applies the desktop dotfiles, runs
`verify:core` and `supply-chain:check`, then unapplies the member modules — with a step timeout that guards against the
`unapply` hang. CI still does not sign in to credential providers, install GUI apps, exercise live cloud access, or run
a non-dry-run bootstrap on macOS.

## Real-device acceptance

Before declaring a platform ready, validate it on a fresh or disposable device. Record the OS version, architecture,
mise version, selected capabilities, lockfile revision, bootstrap result and applicable README Step 9 checks. Never
record identity values, tokens, private keys or credential paths.

1. **macOS Apple Silicon:** Apply the reviewed locked bootstrap, open a fresh login shell, and run
   `mise run macos:brew-check`. Confirm unprefixed GNU commands and Homebrew developer CLIs resolve under
   `/opt/homebrew`.
2. **Ubuntu and Fedora:** Apply the same reviewed configuration with the expected package manager. Validate the CLI-only
   foundation without requiring a GUI.
3. **Rerun:** Confirm user files are preserved and `mise dot diff` is understandable.
4. **Python and uv:** `uv python list --only-installed` shows the mise-installed interpreter; uv does not download a
   second Python.
5. **gcloud:** On macOS, `mise run cloud:python-check` shows workstation Python 3.14.10 for both Python and gcloud. On
   Linux, confirm `CLOUDSDK_PYTHON` is unset and gcloud uses its backend-provided runtime.
6. **Cloud and Kubernetes CLIs:** With those capabilities selected, `mise run cloud:check` reports gcloud and
   OpenTofu versions, and `mise run kubernetes:check` reports the configured Kubernetes/OpenShift CLI versions,
   including Kustomize.
7. **Locks:** Before the first consumer bootstrap, a seed maintainer has generated and reviewed locks for supported
   platforms, tested a locked installation and committed the lockfiles and dependency sidecars.

CI now exercises the Linux CLI apply→verify→unapply lifecycle on an ephemeral Ubuntu runner (the `e2e` job), which is
the first automated non-dry-run evidence. It is **not** a substitute for real-device acceptance: macOS (Homebrew/GNU
PATH, Oh My Zsh, casks), GUI apps, SSO/OAuth and persistent multi-run behaviour on a durable device remain unproven.
Config parsing and dry runs on an already configured machine do not satisfy these criteria.
