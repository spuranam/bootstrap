# Git repository hash formats

This workstation sets `init.defaultObjectFormat = sha256` in managed Git defaults and in the user's global Git config.
It affects repositories created with `git init`; it does not rewrite existing repositories. Cloning a remote keeps that
remote's object format.

GitHub supports SHA-256 repositories in public preview. The local repository and its remote must use the same format;
Git cannot fetch or push between SHA-1 and SHA-256 repositories. GitHub CLI does not currently expose the SHA-256
choice when creating a repository, so create the remote through a supported GitHub web/API path and select SHA-256
before pushing. Existing GitHub repositories remain SHA-1 unless created otherwise.

To create a one-off SHA-1 repository despite the global default, run:

```sh
git init --object-format=sha1
```

To inspect an existing repository's format:

```sh
git rev-parse --show-object-format
```

See [GitHub's SHA-256 repository documentation](https://docs.github.com/en/repositories/creating-and-managing-repositories/about-repositories)
and the official [`git init` reference](https://git-scm.com/docs/git-init).
