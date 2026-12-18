# Uninstall mise-workstation

This guide removes the workstation setup applied from this repository. Teardown is not one transaction: mise-managed
files, mise tool installations, Homebrew packages, application data, credentials and the seed checkout have separate
lifecycles. On an employer-managed device, get the required approval before removing software or authentication.

Some Homebrew packages may have been installed before this project. The project cannot reliably infer which installed
packages it introduced, so compare them with a known pre-setup inventory before uninstalling them.

## 1. Inspect and back up the active configuration

Run the read-only checks from the active config directory:

```sh
cd "$HOME/.config/mise"
mise config ls
mise bootstrap status
mise dot status
mise dot diff
mise bootstrap packages status
```

On macOS, also inventory Homebrew packages and applications:

```sh
brew list --formula
brew list --cask
```

Back up `~/.config/mise` and its device-local `miserc.local.toml` to a separate path that does not already exist. Keep
the reviewed seed checkout too; it may be an rsync source or contain uncommitted work. Do not delete the declarations
yet: `mise bootstrap unapply` needs the current config to identify managed resources, and plans removals from that
config rather than from a history of bootstrap runs. See the official
[`mise bootstrap unapply` reference](https://mise.jdx.dev/cli/bootstrap/unapply.html).

## 2. Unapply managed files and shell setup

If `miserc.local.toml` exists, back it up and edit its `env` array to `[]` so bootstrap will not select those
capabilities again. If it does not exist, skip this edit. Keep the file and all `config.*.toml` declarations in place
until unapply is complete. Then preview the capabilities that were applied, passing the **individual capability
module names** — not an `env_set` alias.

> **Important:** Do not pass an `env_set` name (`dev`, `platform`, `full`) to `mise bootstrap unapply`. Observed in mise
> 2026.11.11, an `env_set` argument sends `unapply` into an infinite self-re-exec loop and hangs. Expand the set into
> its member modules instead. `full` is `desktop ai cloud kubernetes supply-chain`; `dev` is `desktop ai cloud`;
> `platform` is `cloud kubernetes supply-chain`. Individual module names (including `bitwarden`) work normally.

For a `full` workstation with optional Bitwarden selected separately, preview with the expanded member list:

```sh
mise bootstrap unapply desktop ai cloud kubernetes supply-chain bitwarden --dry-run
```

If the device used a different selection, replace those names with the capabilities it used; omit `bitwarden` if it
was never selected. Review every target. Changed user files are kept unless forced, and this guide does not recommend
`--force`. If the plan is correct, run the same command without `--dry-run` and let mise prompt before removal:

```sh
mise bootstrap unapply desktop ai cloud kubernetes supply-chain bitwarden
```

Unapply can remove unchanged mise-managed dotfile entries and edits, including shell activation and PATH/completion
blocks. It does not remove Homebrew packages, application credentials, or the seed source files. Leave
`~/.zshrc.local` intact unless you separately decide to remove your own shell customizations. Review any remaining
changes with `mise dot status` before deleting the active config.

## 3. Remove applications and Homebrew packages separately

`mise bootstrap unapply` reports packages for separate cleanup; `mise implode` does not uninstall Homebrew packages.
This repository declares these macOS formulae and a pinned Oh My Zsh Git checkout:

- `binutils`, `coreutils`, `findutils`, `gawk`, `git`, `gnu-getopt`, `gnu-sed`, `gnu-tar`, `grep`, `make`,
  `openssl@3`, `podman`, `zsh`, `zsh-completions`

The base configuration also installs the `podman-desktop` cask. Remove it separately with
`brew uninstall --cask podman-desktop` only after reviewing the containers and machine data described below.

`mise bootstrap unapply` does not remove the checkout at `~/.oh-my-zsh`. If you want to remove it, inspect that path
and preserve any custom themes or plugins before deleting it manually. If you changed the login shell to Homebrew zsh,
switch back before uninstalling the formula: add the macOS path (usually `/bin/zsh`) if needed, run
`chsh -s /bin/zsh`, open a new terminal, then remove the Homebrew zsh path from `/etc/shells` only after confirming no
other account or script relies on it. Review that file before editing; do not remove the Homebrew shell entry while it
is still an account's login shell.

The `desktop` capability declares these casks:

- `visual-studio-code`, `ghostty`, `iterm2`, `font-go-mono-nerd-font`

The optional `bitwarden` capability also declares the `bitwarden` cask. For formulae, check whether installed formulae
depend on a candidate before removing it:

```sh
brew uses --installed PACKAGE
```

Uninstall only packages you have confirmed should be removed, using `brew uninstall FORMULA` or
`brew uninstall --cask CASK`. Do not use `mise bootstrap packages prune` as a shortcut: pruning is not limited to one
capability and can remove packages that another setup expects. Do not assume a declared package was introduced by this
project, especially when the initial bootstrap reported it was already installed.

On Linux, the `config.linux.toml` foundation declares `git`, `curl`, `ca-certificates`, `flatpak` and `podman` for apt
or dnf, plus the user Flatpak app `io.podman_desktop.PodmanDesktop`. Review system packages with apt/dnf and remove only
packages you confirmed this setup added and that no other software needs. Remove the user app, if wanted, with
`flatpak uninstall --user io.podman_desktop.PodmanDesktop`. `mise bootstrap unapply` does not remove OS packages or
Flatpak apps.

The optional `desktop:vscode-extensions` task installs extensions separately from bootstrap. If you ran it, check
`code --list-extensions` and remove only extensions you intend to remove, for example with
`code --uninstall-extension golang.go`. Cask removal does not necessarily erase application preferences or user data.

## 4. Revoke credentials and review application data

Removing a CLI does not revoke provider access. Revoke or sign out through each provider's supported flow before
removing its local state. Use [Credential and secret lifecycle](CREDENTIALS.md) for GitHub, gcloud/ADC, Azure CLI,
Bitwarden and fnox cleanup. Do not copy credentials to a backup or delete cloud credential files as a substitute for provider-side
revocation.

Podman containers, images, volumes and the macOS Podman machine live outside mise's tool-install directories. Review
and back up any data you need before removing Podman. Do not run `podman machine reset` or delete Podman's data
directories as a generic cleanup step; those actions can destroy containers and volumes.

Codex and Claude Code keep per-user state outside mise's tool-install directories. Decide separately whether to retain
their settings, MCP choices, session history and other local data. Deleting that data is not required to remove their
binaries and may be irreversible; consult the vendor's cleanup guidance before doing so.

## 5. Remove mise and its managed tools (optional)

If mise is shared by other projects, keep it and remove only the tools you have reviewed. List the selected versions,
then preview removal of those exact `tool@version` entries and repeat only after review:

```sh
mise -E full ls --current
mise uninstall --dry-run TOOL@VERSION
```

`mise uninstall --all` without tool names removes every tool version from the mise data directory, including versions
shared with other projects. Use that broad command only when removing all mise-managed tools is intentional.

For a standalone mise installation, preview the exact paths:

```sh
mise implode --dry-run --config
```

`--config` includes `~/.config/mise`, which contains the device-local selection and may contain local changes. Review
the listed paths and preserve anything needed for the seed or recovery. If the preview is correct and the device is
not relying on a shared mise installation, run:

```sh
mise implode --config
```

This removes the mise executable, mise-managed tools, cache/state and the config directory. Without `--config`, the
config directory remains. A system-wide mise data directory may be shared by other users; stop if the dry run lists
paths used by them.

If Homebrew or another OS package manager installed mise, remove the CLI with that same package manager. Before doing
so, use `mise uninstall --dry-run --all` to inspect the tool installations; only run `mise uninstall --all` if you
intend to remove every mise-managed tool version and no other project relies on them. Back up and review the remaining
mise data/config paths separately. See [mise uninstall guidance](https://mise.jdx.dev/installing-mise.html#uninstalling).

The source checkout—such as `/Volumes/.../bootstrap` or a separate Git clone—is not removed by `mise implode`. Keep it
or delete it separately only after checking for work you need. Open a new shell and verify `mise` is no longer on PATH
only if you intended to remove the executable.

## Completion checklist

- The intended capabilities were unapplied without forcing removal of changed user files.
- Homebrew packages and GUI applications were reviewed individually; pre-existing or shared packages were retained.
- Provider credentials were revoked separately where required; local settings/history were reviewed before deletion.
- The active mise config was removed only if intended, and the independent seed checkout was preserved or deliberately
  removed.
- `~/.zshrc.local` and unrelated user settings remain intact unless separately reviewed for removal.
