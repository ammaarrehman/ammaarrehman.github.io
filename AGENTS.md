# Working on this repository

Notes for coding agents and contributors. The site is plain HTML, CSS and JavaScript with no build step. See `README.md` for what it is and how to run it.

## Where things are

- `terminal.html` is the original site and the source of the shared wording. `js/world.js` is pi's island.
- `tools/env/pages.mjs` writes `index.html`, `404.html`, `css/island.css` and `work/*/index.html`. Edit the generator or `tools/env/cases.mjs`, never the generated files, then run it.
- Only files listed in `tools/public-files.txt` are deployed. Add new images and pages there.

## Before you commit

```sh
node tools/env/pages.mjs --check
npm --prefix tools run html
node tools/deploy.mjs --dry-run && node tools/env/static.test.cjs
```

Then run the browser checks for whatever you changed. `README.md` lists them.

## Rules

- `node tools/deploy.mjs` with no option deploys the live site. Use `--dry-run` unless the owner has asked for a release.
- Everything is served from this site. Don't add third-party scripts, fonts, trackers or inline scripts; the content security policy blocks them.
- Keep existing saves in pi's island working.
- Claims about projects must be true and traceable to their repositories.
- Never commit secrets, private addresses or personal records.
- One commit per change. Never force push.
