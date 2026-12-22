# ammaarrehman.com

The source for [ammaarrehman.com](https://ammaarrehman.com), the portfolio of Ammaar Rehman: cybersecurity, cloud infrastructure and the projects behind them.

The homepage is a desk at night, drawn in 3D. The monitor opens a small game, the laptop opens a terminal, and the work is readable without either.

## What's here

| Part | What it is |
| --- | --- |
| Homepage and project pages | Static HTML with a three.js room behind it. A still picture replaces the room when 3D is unavailable or reduced motion is on |
| [pi's island](https://ammaarrehman.com/#island) | A top-down pixel game drawn on canvas. Its landmarks are the projects. Progress is saved in your browser |
| [The terminal](https://ammaarrehman.com/terminal) | The original version of this site, kept working |

## How it's built

- Plain HTML, CSS and JavaScript. There is no framework. three.js is the only runtime library, and it is served from this site.
- `tools/env/pages.mjs` generates the homepage, project pages and 404 page, so shared text has one source. The case studies are in `tools/env/cases.mjs`.
- The 3D room and the game load only when needed. Text, links and the résumé work without JavaScript.
- Hosting is Cloudflare Workers static assets. Only files listed in `tools/public-files.txt` are deployed.

## Security

- The content security policy allows scripts, styles, fonts and images from this site only. No inline scripts and no third-party requests on page load.
- Framing is blocked, MIME sniffing is off, and camera, microphone, location, payment and USB access are disabled. See [`_headers`](_headers).
- There are no accounts, cookies or analytics. Settings and game progress stay in your browser.
- To report a problem, see [`security.txt`](.well-known/security.txt).

## Accessibility

Pages are checked with axe against WCAG 2.2 A and AA, in day and night modes. Keyboard focus, the phone menu, reduced motion and the no-JavaScript page have their own tests. Automated checks don't replace testing with people who use assistive technology.

## Run it locally

You need Node.js. The site itself has nothing to install.

```sh
node tools/serve.mjs          # http://localhost:8000, with the production headers
```

The tests need the development tools:

```sh
cd tools && npm ci && npx playwright install chromium webkit && cd ..
node tools/env/pages.mjs --check             # generated pages are current
npm --prefix tools run html                  # HTML validation
node tools/focus.mjs                         # keyboard focus in the game
PORT=8151 node tools/serve.mjs &             # then, against that server:
BASE=http://127.0.0.1:8151 node tools/env/refine.mjs
node tools/deploy.mjs --dry-run              # build the package without deploying
```

`node tools/deploy.mjs` with no option deploys the live site.

## Credits

Designed, directed and reviewed by Ammaar Rehman. Much of the code was written with AI coding agents, Claude Code and Codex. Most commits name the agent that worked on them.

[three.js](https://threejs.org) is MIT licensed. The fonts use the SIL Open Font License, with each license in [`fonts/`](fonts/).

© 2026 Ammaar Rehman
