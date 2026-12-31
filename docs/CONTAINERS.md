# Container tools and local GitHub Actions

The base workstation installs `golinux`, `yq`, `act`, `crane`, `oras`, `skopeo`, Podman and Podman Desktop. It does not
install Docker or Buildah. Use `crane` and `skopeo` to inspect and copy container images without starting Podman; use
ORAS to push and pull OCI artifacts. Mise locks the Aqua packages for `yq`, `act`, `crane` and ORAS in `mise.lock`.
Platform package managers supply `skopeo`, Podman and Podman Desktop.

`golinux` is managed as a Go CLI from `github.com/goccy/go-linux/cmd/golinux`. It runs Linux/ARM64 OCI images in a
Go-based emulated guest and can be useful for isolated local workloads. It is experimental alongside Podman: it does
not build images, requires guest images to provide ARM64, and guest CPU work is slower due to emulation. Keep Podman as
the workstation's general container engine. Review the project's GPL-2.0 distribution note before redistributing
applications built with the go-linux library.

| Platform | Podman CLI and Skopeo | Podman Desktop |
| --- | --- | --- |
| macOS | Homebrew formula | Homebrew cask |
| Ubuntu | apt package | User Flatpak from Flathub |
| Fedora | dnf package | User Flatpak from Flathub |

On macOS, this project deliberately keeps both Podman components under Homebrew. Podman's recommended DMG installer
bundles Podman Desktop and Podman, but should not be mixed with a separate Homebrew Podman installation. On Linux,
Flatpak is installed through apt/dnf; the user-scoped Flathub remote is configured as a one-time prerequisite before
the first full bootstrap. Podman Desktop's first-run setup and creation of a macOS Podman machine remain interactive.
On macOS, mise skips Podman Desktop if its cask is already recorded as Homebrew-managed; use Homebrew or the app's
updater for that existing installation. The `adopt = true` declaration applies only when mise first installs a cask.

## Linux preflight

Run the preflight for the distribution's package manager. Review the dry run before applying it. This installs the
declared base OS packages, including Podman, Skopeo and Flatpak. Podman Desktop is installed later.

Ubuntu/Debian:

```sh
mise bootstrap packages apply --manager apt --dry-run
# After reviewing and approving the package plan:
mise bootstrap packages apply --manager apt
```

Fedora/RHEL:

```sh
mise bootstrap packages apply --manager dnf --dry-run
# After reviewing and approving the package plan:
mise bootstrap packages apply --manager dnf
```

Add the user-scoped Flathub remote once:

```sh
flatpak remote-add --user --if-not-exists flathub https://flathub.org/repo/flathub.flatpakrepo
flatpak remotes --user
```

Then continue with the normal locked bootstrap preview. The `flatpak-user:io.podman_desktop.PodmanDesktop` declaration
installs the desktop app for the current user. Employer policy may require a different approved remote or may prohibit
Flathub; do not replace that policy with an unreviewed remote.

## First Podman start

On macOS, open Podman Desktop and complete its setup to create and start the Podman machine. You can also manage it
from the CLI with `podman machine list`, `podman machine start` and `podman machine stop`. Bootstrap installs the app
and CLI but does not create, start or stop a VM.

On Linux, Podman uses the host kernel. To let Docker API clients such as `act` connect to the rootless Podman service,
start the user socket when needed:

```sh
systemctl --user start podman.socket
```

The runtime socket is normally `$XDG_RUNTIME_DIR/podman/podman.sock`.

## Run `act` through Podman

Use the repository task wrapper so `DOCKER_HOST` and `act`'s container socket option point at the same Podman socket.
This avoids setting a global `DOCKER_HOST` in `.zshrc.local`, which would redirect every Docker-API client in every
shell session.

```sh
mise run act-podman -- --list
mise run act-podman -- push
```

Replace `push` with the GitHub Actions event or arguments you want to run. On macOS, the wrapper discovers the socket
for the configured Podman machine. On Linux, it uses the rootless user socket and reports how to start it when
inactive.

Podman exposes a Docker-compatible API, and `act` accepts a Docker API endpoint. However, upstream `act` currently
states that Podman is not a supported container backend. The wrapper is therefore a best-effort integration, not a
claim of upstream support. Test the actual workflows, service containers, volume mounts and action images your
projects need on each target OS. Keep CI as the source of truth for workflows that fail under Podman. Do not install
Docker as a hidden fallback.

## Verify

```sh
mise run verify:core
mise run podman:desktop-check
podman info
```

`podman info` verifies that the engine is reachable; on macOS the Podman machine must be running. Run a real
`act-podman` workflow to verify the Docker API compatibility required by that workflow.

Official references: [Podman installation](https://podman.io/docs/installation), [Podman Desktop on macOS](https://podman-desktop.io/docs/installation/macos-install),
[Podman Desktop on Linux](https://podman-desktop.io/docs/installation/linux-install), [mise Flatpak packages](https://mise.jdx.dev/bootstrap/packages/flatpak.html),
[act installation and backend support](https://nektosact.com/installation/), and [yq](https://github.com/mikefarah/yq).
