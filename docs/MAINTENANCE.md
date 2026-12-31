# Maintenance and updates

This guide covers the two roles that use this repository:

- **Consumers** synchronize a reviewed seed and apply its committed locks. They do not resolve or bump versions.
- **Seed maintainers** update requests and locks, validate the result, and publish reviewed changes.

The active config at `~/.config/mise` may be a Git checkout or an rsync-managed copy. The Git consumer workflow below
requires the active directory to be a checkout. For rsync-managed devices, update the reviewed source checkout and copy
from it using the rsync workflow below. Run bootstrap previews from the active config directory. For seed-maintenance
commands in a separate checkout, prefix mise with `MISE_CONFIG_DIR="$PWD"`. Read [validation](VALIDATION.md) for quality
gates and clean-device evidence; see [recovery](RECOVERY.md) if an update fails.

## Synchronize a consumer device

Review the incoming commit and bootstrap plan before updating the device. Keep any local changes out of the update:

```sh
cd "$HOME/.config/mise"
git status --short
git fetch origin
git log --oneline HEAD..origin/main
MISE_LOCKED=1 mise bootstrap --update --dry-run
# After reviewing and approving the plan:
MISE_LOCKED=1 mise bootstrap --update
mise doctor project
```

`--update` fast-forwards the configuration checkout; locked mode prevents an uncovered version or platform from being
resolved. It does not copy credentials or make bootstrap transactional. If strict mode reports missing lock coverage,
stop and send the failure to the seed maintainer rather than generating locks on the consumer device.

### Sync from a reviewed local checkout with rsync

Use this one-way copy when the reviewed seed is available as a local checkout, such as on a mounted volume, and you
prefer not to update `~/.config/mise` with Git. Set `SEED_CHECKOUT` to that checkout. Review its remote, working tree
and current commit:

```sh
export SEED_CHECKOUT="/path/to/reviewed/bootstrap"
git -C "$SEED_CHECKOUT" remote get-url origin
git -C "$SEED_CHECKOUT" status --short
git -C "$SEED_CHECKOUT" log -1 --oneline --decorate
```

If the source checkout needs an upstream update, fetch and inspect it before fast-forwarding. Skip this block when the
current source commit is the one you reviewed:

```sh
git -C "$SEED_CHECKOUT" fetch origin
git -C "$SEED_CHECKOUT" log --oneline HEAD..origin/main
# After reviewing the incoming commits:
git -C "$SEED_CHECKOUT" merge --ff-only origin/main
```

Adjust `origin/main` if the approved source uses a different remote branch. Sync only a reviewed commit; resolve or
discard unintended source changes first. For first-device setup, create the destination only after confirming it does
not exist, for example with `mkdir -p "$HOME/.config/mise"`. For an existing destination, back up or review local files
before syncing. Preview the file copy:

```sh
export SEED_CHECKOUT="/Volumes/spuranam/Projects/workspace/bootstrap"

/usr/bin/rsync -aniv --checksum \
  --exclude='.git/' \
  --exclude='miserc.local.toml' \
  "$SEED_CHECKOUT/" \
  "$HOME/.config/mise/"

/usr/bin/rsync -aniv --checksum \
  "$SEED_CHECKOUT/" \
  "$HOME/.config/mise/"

# preview, change nothing
MISE_LOCKED=1 mise bootstrap --update --dry-run
# review dotfile changes (see below)
mise dot diff
# only after reviewing/approving:
MISE_LOCKED=1 mise bootstrap --update
mise doctor project

####
mise run verify:core
mise doctor && mise doctor project
# plus the module checks for whatever you selected, e.g.:
mise run supply-chain:check   # kubernetes:check / ai:check / etc.
```

The trailing slash copies the checkout's contents. `--checksum` compares file contents even when size and timestamp
match. Review the itemized changes, then repeat the command without `-n` to copy. The exclusions keep source Git
metadata and the device-local capability selection out of the transfer; existing destination `.git` and
`miserc.local.toml` are left alone. This is a merge, not a mirror: without `--delete`, destination-only files remain.
Do not add `--delete` as a shortcut for cleanup.

Rsync transfers files only; it does not update Git history, install tools, or apply the new mise configuration. After
copying, run the locked bootstrap dry run from `~/.config/mise` and inspect dotfile changes as described in
[README Step 6](../README.md#step-6--preview-without-changing-the-workstation). Apply only the reviewed plan from
[README Step 7](../README.md#step-7--apply-the-approved-plan). For ongoing updates, use either this rsync workflow from
a reviewed source checkout or the Git workflow above. Do not run Git update commands in an rsync-managed destination
even if it retains `.git` metadata; rsync does not advance the destination's Git history.

## Update mise-managed tool versions

The version-update examples assume a Git checkout at `~/.config/mise`. For an rsync-managed device, run lock generation
and Git review in the reviewed source checkout. Replace `cd "$HOME/.config/mise"` with `cd "$SEED_CHECKOUT"` and prefix
each mise command with `MISE_CONFIG_DIR="$PWD"`. Then copy the reviewed changes to the active config and run its
bootstrap preview there.

The request in `config*.toml` expresses the allowed update policy: an exact version, release line such as `node = "26"`,
or rolling channel such as `gh = "latest"`. Committed lockfiles record a selected version for each supported platform.
Change the request only when deliberately changing that policy; ordinary upgrades of a rolling or release-line request
usually change only its lock entry.

The global config sets `minimum_release_age = "24h"`. A lock bump skips releases newer than a day and selects the latest
eligible version; keep that hold in place unless a specific release needs an explicitly reviewed exception.

Go command-line tools use mise's `go:` backend and are pinned to Go module release versions in the config file for their
capability. They are built with the repository's selected Go runtime, installed into mise's managed tool directories,
and captured in the corresponding lockfile (`mise.lock` for the foundation, `mise.kubernetes.lock` for Kubernetes tools).
To update one, review its upstream release and module requirements, change the exact version, regenerate the lock,
inspect the diff, and test the locked install as described below. Go libraries are application dependencies and belong
in the application's `go.mod`, not this workstation tool list. The mise lock records the CLI's top-level module version
only; Go's module metadata and checksum database govern its build dependencies.

`yaml-lint-rs` publishes prebuilt binaries for the supported macOS ARM64 and Linux ARM64/x64 platforms. The shared
configuration uses mise's GitHub backend, and `mise.lock` records release URLs and checksums. To upgrade, review the
upstream [releases](https://github.com/hiromaily/yaml-lint-rs/releases), advance the lock with
`mise lock --global --bump 'github:hiromaily/yaml-lint-rs'`, inspect the generated entries, and test locked installs on
macOS and Linux. This project does not currently run `yaml-lint` as a required repository check because upstream
documents only partial yamllint rule coverage.

Version indexes can lag a newly published upstream release. When the upstream project has announced a newer version
than `mise latest` or a lock preview reports, verify the release on the publisher's official page and resolve that
specific version with `mise lock TOOL@VERSION`. Review the generated checksums and URLs for every supported platform
before accepting the lock update.

For mise-managed `gcloud`, do not use `gcloud components update` as the workstation upgrade path. It changes the local
CLI and may move it beyond the version recorded in mise's lockfile; it does not update cloud resources. Use the reviewed
lock workflow below. See Google's [component management guide](https://docs.cloud.google.com/sdk/docs/components).

### Rolling or release-line request

In a reviewed seed branch, advance one tool at a time. This example advances gcloud:

```sh
cd "$HOME/.config/mise"
mise -E cloud lock --global --bump gcloud --dry-run
# Review the proposed resolution, then write the lock:
mise -E cloud lock --global --bump gcloud
git status --short
git diff -- config.cloud.toml '*.lock' 'locks/**'
MISE_LOCKED=1 mise -E cloud bootstrap --dry-run --skip task
```

Inspect new, untracked lockfiles and generated sidecars directly; normal `git diff` omits untracked files. After review,
test the locked install and applicable checks on a representative workstation before committing:

```sh
mise -E full install --locked
mise -E full run verify:core
```

Omit the tool name only when intentionally reviewing updates for all floating requests. Avoid `mise upgrade` and
`mise bootstrap --upgrade` as ways to bypass the lock review.

Consumers keep using committed locks; they do not run this resolution workflow on their workstation.

### Azure CLI

The global foundation manages Azure CLI through mise's PyPI backend. `mise.lock` records the resolved CLI version and
`locks/` contains its frozen Python dependency graph. To update its rolling request:

```sh
mise lock --global --bump azure-cli --dry-run
# Review the version and dependency lock, then write them:
mise lock --global --bump azure-cli
git diff -- config.toml mise.lock locks/
MISE_LOCKED=1 mise bootstrap --dry-run --skip task
```

Keep `az login` out of bootstrap and tests. Users sign in explicitly with `mise run cloud:azure-auth`; see
[Azure CLI identity](CREDENTIALS.md#azure-cli-identity).

### Update Codex and Claude Code

The optional `ai` capability installs both CLIs through mise's npm backend, using the foundation's managed Node.js.
Claude Code's self-updater is disabled so its selected version follows the reviewed lock
([ADR-012](../DECISIONS.md#adr-012--ai-is-optional-approvals-dont-equal-sandboxing)). Codex is pinned to an exact
version while mise's version index catches up with the published npm release. Verify the current npm `latest` tag and
publisher release notes before updating either pin in `config.ai.toml`; regenerate the exact package locks and
dependency sidecars:

```sh
mise -E ai lock --global 'npm:@openai/codex@VERSION' --dry-run
# After reviewing the generated package dependency sidecar and plan:
mise -E ai lock --global 'npm:@openai/codex@VERSION'
mise -E ai lock --global 'npm:@anthropic-ai/claude-code@VERSION' --dry-run
# After reviewing the version and platform plan:
mise -E ai lock --global 'npm:@anthropic-ai/claude-code@VERSION'
git status --short
git diff -- config.ai.toml '*.lock' 'locks/**'
MISE_LOCKED=1 mise -E ai bootstrap --dry-run --skip task
```

Review and commit the generated npm dependency sidecars under `locks/mise.ai/` along with `mise.ai.lock`. Test the
locked install on a representative device before publishing the seed. Consumers install the versions in the committed
lock and do not run `--bump`.

OpenCode is currently pinned to an exact version in `config.ai.toml` because the mise version index lagged the
verified upstream release. For an update, verify the release on the upstream project, change the TOML pin, and resolve
that exact version across supported platforms:

```sh
mise -E ai lock --global opencode@VERSION --dry-run
# After reviewing release artifacts and checksums:
mise -E ai lock --global opencode@VERSION
MISE_LOCKED=1 mise -E ai bootstrap --dry-run --skip task
```

### Update Oh My Zsh

The macOS configuration pins the Oh My Zsh Git checkout to a full commit SHA in `config.macos.toml` under
`[bootstrap.repos]` (rationale: [ADR-016](../DECISIONS.md#adr-016--homebrew-zsh-with-pinned-oh-my-zsh)). Update it only
after reviewing the upstream changes. Find the current upstream commit:

```sh
git ls-remote https://github.com/ohmyzsh/ohmyzsh.git HEAD
```

Review the commit and its changes, then replace the `ref` with the reviewed full SHA. Preview the checkout plan before
applying it:

```sh
mise bootstrap repos apply --dry-run
# After reviewing the plan:
mise bootstrap repos apply
```

The repository checkout is not covered by mise tool lockfiles. Keep Oh My Zsh automatic updates disabled in
`~/.zshrc.local` so framework changes follow this reviewed pin. If the checkout at `~/.oh-my-zsh` has local edits or
an unexpected remote, stop and reconcile it manually rather than forcing an update.

### Exact TOML pin

For an exact pin, first set the reviewed version in the owning configuration file, then resolve only that tool:

```sh
cd "$HOME/.config/mise"
# Edit config.toml to the reviewed exact version first.
mise -E full lock --global python --dry-run
mise -E full lock --global python
git status --short
git diff -- config.toml '*.lock' 'locks/**'
MISE_LOCKED=1 mise -E full bootstrap --dry-run --skip task
```

After review, validate using `mise -E full install --locked` and `mise -E full run verify:core`. Keep request and lock
changes together in the same reviewed change.

### Generate initial platform coverage

When the seed does not yet have lockfiles, its maintainer resolves the supported platforms before consumer bootstrap.
The dry run may read release metadata but does not install tools or write locks:

```sh
cd "$HOME/.config/mise"
mise -E full lock --global \
  --platform macos-arm64,linux-x64,linux-arm64 \
  --dry-run
# After reviewing resolutions, repeat without --dry-run:
mise -E full lock --global \
  --platform macos-arm64,linux-x64,linux-arm64
git status --short
git diff -- '*.lock' 'locks/**'
```

If supporting the optional Bitwarden capability, resolve its tool separately with the same platform list:

```sh
mise -E bitwarden lock --global 'npm:@bitwarden/cli' \
  --platform macos-arm64,linux-x64,linux-arm64 \
  --dry-run
# After review, repeat without --dry-run and inspect the generated files.
```

Never hand-write or guess lock metadata. Before designating a seed ready for consumers, follow the locked-install and
clean-device evidence requirements in [validation](VALIDATION.md).

## Upgrade package-manager tools and applications

OS package manager declarations use `"latest"` as a presence policy: ordinary apply accepts an installed version and
does not upgrade it. Package upgrades are separate from mise tool lock updates and are not recorded in mise lockfiles.
Review the exact manager plan first:

```sh
mise bootstrap packages upgrade --manager brew --dry-run
# Review the proposed formula upgrades; then apply with explicit approval:
mise bootstrap packages upgrade --manager brew
mise run macos:brew-check

# macOS GUI applications, including Podman Desktop:
mise bootstrap packages upgrade --manager brew-cask --dry-run
# After reviewing the plan:
mise bootstrap packages upgrade --manager brew-cask

# Linux user-scoped Flatpak applications, including Podman Desktop:
mise bootstrap packages upgrade --manager flatpak-user --dry-run
# After reviewing the plan:
mise bootstrap packages upgrade --manager flatpak-user
```

These operations use each manager's configured repositories/remotes and current package metadata. They do not change
`mise.lock` or pin Skopeo, Podman or Podman Desktop versions. Update the Aqua tools (direnv, Hugo, `yq`, `act`, `crane`
and `oras`) through the reviewed lock workflow above. On Linux, confirm the user's Flathub remote is configured
before upgrading Podman Desktop; see [container setup](CONTAINERS.md#linux-preflight). Homebrew cask auto-update
behavior is defined by each cask; mise's cask upgrade operation updates configured casks when its package metadata
shows a newer version. Mise skips casks it identifies as installed by Homebrew; `adopt = true` does not transfer
ownership of an already Homebrew-managed cask. Upgrade those casks with Homebrew, or use the application's updater
when available. See mise's [package manager guide](https://mise.jdx.dev/bootstrap/packages/) for current manager
behavior.

## Review and publish the seed

Before committing, confirm the expected remote, local Git author identity and every staged path for secrets. Include
generated locks and sidecars when they change:

```sh
cd "$HOME/.config/mise"
git remote get-url origin
# Expected: https://github.com/spuranam/bootstrap.git
git status --short
git add .
git diff --cached --check
git diff --cached --name-only
# Inspect the complete staged diff before continuing:
git diff --cached
git commit -m 'Update declarative mise workstation'
```

Push only after separately approving publication:

```sh
git push origin HEAD
```

Do not publish from a managed device unless policy permits it. Seed publication is never part of bootstrap.
