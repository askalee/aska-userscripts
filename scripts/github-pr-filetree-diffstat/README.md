# GitHub PR File Tree Diff Stats

On a GitHub pull request's **Files changed** tab, the file tree shows additions and deletions for each file whose diff has loaded. The summary above the file filter excludes generated files. Excluded files still show their line counts with dimmed badges.

## Installation

1. Install Tampermonkey.
2. Open the [script installation link](https://raw.githubusercontent.com/askalee/aska-userscripts/main/scripts/github-pr-filetree-diffstat/github-pr-filetree-diffstat.user.js) and confirm the installation in Tampermonkey.
3. Open a GitHub pull request and switch to **Files changed**, or open the tab directly. The script runs on `https://github.com/*/*/pull/*`.

## Configuring exclusion rules

On a pull request page, open the Tampermonkey menu and select **Configure file exclusions**. Enter a comma-separated list of patterns. Confirm to save the rules and refresh the counts immediately. Submit an empty list to restore the defaults.

- The default rules cover lockfiles such as `package-lock.json` and `yarn.lock`, as well as some build artifacts.
- `*` matches characters within one path segment, and `**` can match across directory boundaries. Patterns without a `/`, such as `*.min.js`, match the filename.
