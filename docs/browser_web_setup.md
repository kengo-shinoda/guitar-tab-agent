# Browser Web Setup

This browser app is an experimental alpha for short, clean guitar audio. It
generates playable, reviewable TAB candidates, not exact ground-truth
fingering. Feedback and reproducible issues should be filed through
[GitHub Issues](https://github.com/kengo-shinoda/guitar-tab-agent/issues).

## Prerequisites

- Node.js 22 or newer.
- npm.

## Development

Install dependencies and start the Vite dev server:

```bash
cd web
npm ci
npm run dev
```

## Checks

Run the browser package checks from `web/`:

```bash
npm run typecheck
npm run test
npm run build
```

## Preview

Preview a production build from `web/`:

```bash
npm run preview
```

## Static Hosting

`npm run build` writes static files to `web/dist/`. The app can be served by
any static file server.

GitHub Pages deployment is prepared but not enabled automatically. The prepared
workflow is `.github/workflows/deploy-web-pages.yml`, and it only runs through
`workflow_dispatch`.

The app is currently published at https://kengo-shinoda.github.io/guitar-tab-agent/;
the steps below remain valid for redeploys.

To publish with GitHub Pages, a maintainer must:

1. Open the repository on GitHub.
2. Go to Settings > Pages.
3. Set Source to GitHub Actions.
4. Go to Actions > Deploy Web To GitHub Pages.
5. Click Run workflow and confirm the branch.

Do not add a push trigger unless the project intentionally wants automatic
publishing.

## Privacy

All inference runs in the browser. Audio does not leave the device during
generation. The published GitHub Pages site uses Cloudflare Web Analytics for
cookieless page statistics and Web Vitals; no audio, filenames, TAB output, or
settings are transmitted, and local or self-hosted builds contain no analytics.
In production, expect `static.cloudflareinsights.com` for the analytics script
and `cloudflareinsights.com` for the beacon, in addition to same-origin static
assets. There is no CSP today; if one is added later, these two origins must be
allowed for the published analytics build.

## Attribution

The browser MVP uses `@spotify/basic-pitch`, licensed under Apache-2.0, and its
browser model assets. Preserve Spotify copyright and license attribution when
distributing the static build. See
[Browser web port](browser_web_port.md) for implementation notes and parity
boundaries.

## Known Limitations

- Analysis pauses while the tab is hidden or backgrounded because TensorFlow.js
  yields through `requestAnimationFrame`.
- The first Generate action downloads and warms the model, about 900 KB, and is
  slower than later runs.
- Basic Pitch note events in the browser are not guaranteed byte-identical to
  Python Basic Pitch. Strict parity applies from `NoteEvent` onward.
- TAB output is draft quality. Review and correction are expected.
- Microphone recording prompts for browser permission and is capped at 30
  seconds for the short-phrase MVP.
- Recorded audio is converted into the same local file-style input as upload
  audio; it stays on the device and is not persisted by the app.
- Preview tones are synthetic pitch-only tones. They cannot express the audible
  difference between same-pitch/different-string TAB candidates.
