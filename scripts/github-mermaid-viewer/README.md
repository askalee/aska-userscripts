# GitHub Mermaid Viewer

Opens Mermaid diagrams from individual GitHub issues and pull requests in a separate window. The script runs on `github.com` and restricts its controls to `/OWNER/REPO/issues/NUMBER` and `/OWNER/REPO/pull/NUMBER`, including their subpages.

## Features

* Render using the embedded Mermaid 12.4.1 bundle without loading Mermaid from a CDN at runtime.
* Change layout, direction, line style and theme; configure layout-specific options.
* Zoom, pan, fit the diagram to the window, edit Mermaid source and download SVG.
* Remember settings in browser `localStorage`.

## Usage

Install [GitHub Mermaid Viewer](https://raw.githubusercontent.com/askalee/aska-userscripts/main/scripts/github-mermaid-viewer/github-mermaid-viewer.user.js) with a userscript manager. Open an individual GitHub issue or pull request containing a Mermaid diagram, then click **在獨立視窗檢視** above it. Allow popups for GitHub if the viewer is blocked.

## Third-party code

The embedded Mermaid bundle and its dependencies are subject to multiple licenses, not just MIT. Notices, upstream source links and build provenance are recorded in [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md) and included in the standalone script. The bundle retains upstream license comments.

## Development

```bash
node --check scripts/github-mermaid-viewer/github-mermaid-viewer.user.js
node --test scripts/github-mermaid-viewer/github-mermaid-viewer.test.cjs
```
