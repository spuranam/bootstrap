# direnv

The base mise configuration installs direnv from the Aqua backend and records its resolved version in `mise.lock`.
The `verify:core` task checks that the command launches. Shell integration is a separate, local step: bootstrap does not
edit user shell configuration to activate direnv.

## Enable the shell hook

On macOS, add the hook at the end of `~/.zshrc.local`, after the Oh My Zsh initialization and other prompt setup. Merge
the line into the existing file; do not replace it:

```zsh
eval "$(direnv hook zsh)"
```

On Linux with Bash, add this line at the end of `~/.bashrc`, after prompt customizations:

```bash
eval "$(direnv hook bash)"
```

Restart the shell, then check `direnv version` and `direnv status`. The hook runs direnv when you change directories.
The shell startup guidance is from the [official direnv setup docs](https://direnv.net/docs/hook.html).

## Use a project environment

Create or review a project's `.envrc`, then explicitly trust it from that project directory:

```sh
cd /path/to/project
$EDITOR .envrc  # create it, or merge the setting into its existing contents
direnv allow
```

For example, the project file may contain:

```sh
export PROJECT_ENV=development
```

Treat `.envrc` as executable shell code. Review it before running `direnv allow`; direnv requires approval again after
the file changes. Avoid putting credentials in a committed `.envrc` or other plaintext project file. For project
secrets, use the repository's documented `fnox exec -- <command>` workflow with an approved local provider.

Use mise's `mise.toml` for project tool versions. Use direnv for additional directory-scoped environment variables;
do not add a second mise activation through direnv when mise is already activated by the workstation shell.

## Verify

```sh
mise run verify:core
direnv status
```

`verify:core` checks the installed CLI. `direnv status` reports shell-hook and `.envrc` state; it does not approve an
untrusted `.envrc`.
