#!/usr/bin/env node
/* deploy: builds .deploy/ from an allowlist, checks it, deploys it to Cloudflare, then checks
   the live site. Nothing ships unless it's on the list below.

     node tools/deploy.mjs              build, check, deploy, smoke-test
     node tools/deploy.mjs --dry-run    build and check only (no Cloudflare account needed)
     node tools/deploy.mjs --check      only the live checks, against what's deployed now
     node tools/deploy.mjs --help       usage only
   It takes at most one option, and refuses any other argument (exit 2) before it builds, writes, installs
   or deploys anything (tools/deploy-args.mjs; tested by tools/deploy-args.test.mjs).

   It stops (exit 1) if:
     - a file the pages reference (html src/href/srcset, css url(), js paths) is missing
     - anything that must never ship is in .deploy/: *.md, tools/, .git, *.env, wrangler.*
     - any file contains something shaped like a key: ghp_, github_pat_, -----BEGIN
     - the CSP in the <meta> tags doesn't match the one in _headers (the header may add
       frame-ancestors and upgrade-insecure-requests, which a meta tag can't or shouldn't carry)
     - the staged MAP-B island would ship (until its approved switch-over): js/maps/home.js, run in a sandbox,
       must register the format-1, 100 x 80 island and nothing staged; no shipped script's code (comments aside)
       may name ISLAND_MAPS_STAGED or ISLAND_MAPS_STAGED_CONTENT (B3b's content layer), switch on the preview flag
       or carry a staged map ("staged": true)
     node tools/deploy.mjs --guard-self-test   proves that guard stops a synthetic staged map, and passes the real one
   The deploy itself needs `npx wrangler login` once (see docs/hosting.md). No token is stored. */
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { execSync } from "node:child_process";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { parseDeployArgs, USAGE } from "./deploy-args.mjs";

// 0. the command line, before anything else happens
const ARGS = parseDeployArgs(process.argv.slice(2));
if (ARGS.error) { console.error(`deploy.mjs: ${ARGS.error}\nnothing was built or deployed.\n\n${USAGE}`); process.exit(2); }
if (ARGS.mode === "help") { console.log(USAGE); process.exit(0); }

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, ".deploy");
const SITE = "https://ammaarrehman.com";
const DRY = ARGS.mode === "dry-run";
const CHECK = ARGS.mode === "check";

import { publicFiles, publicFile } from "./public-files.mjs";
const NEVER = [
  /^(docs|collection|concepts|art|exploration|resume)\//i,
  /^(js\/env\/(collection|data)\.js|img\/env\/island-map\.webp|js\/vendor\/three\/RoomEnvironment\.js)$/i,
  /\.md$/i, /(^|\/)tools\//, /(^|\/)\.git(\/|$)/, /\.env$/i, /(^|\/)\.dev\.vars$/, /(^|\/)wrangler\./, /(^|\/)node_modules\//];
const KEYISH = [/ghp_[A-Za-z0-9]{20,}/, /github_pat_[A-Za-z0-9_]{20,}/, /-----BEGIN [A-Z ]*(PRIVATE )?KEY-----/];
const TEXT = new Set([".html", ".css", ".js", ".json", ".txt", ".xml", ".webmanifest", ".svg", ""]);

const fail = [];
/* the staged MAP-B island stays local until the approved switch-over (B4 lifts the format-1 rule): home is the
   text of js/maps/home.js, scripts [path, text] every shipped script. Judged by what runs, not by words in comments */
function stagedMapProblems(home, scripts) {
  const out = [], ctx = { window: {} };
  try { vm.runInNewContext(home, ctx, { timeout: 2000 }); } catch (e) { return [`js/maps/home.js doesn't run: ${e.message}`]; }
  const H = ctx.window.ISLAND_MAPS && ctx.window.ISLAND_MAPS.home;
  if (!H || H.format !== 1 || H.w !== 100 || H.h !== 80 || H.staged !== undefined) out.push(`js/maps/home.js isn't the format-1, 100 x 80 production island (format ${H && H.format}, ${H && H.w} x ${H && H.h}${H && H.staged !== undefined ? ", staged " + H.staged : ""})`);
  if (ctx.window.ISLAND_MAPS_STAGED !== undefined) out.push("js/maps/home.js registers ISLAND_MAPS_STAGED");
  if (ctx.window.ISLAND_MAPS_STAGED_CONTENT !== undefined) out.push("js/maps/home.js registers ISLAND_MAPS_STAGED_CONTENT");
  if (ctx.window.ISLAND_MAP_PREVIEW !== undefined) out.push("js/maps/home.js switches on the MAP-B preview flag");
  for (const [f, text] of scripts) {
    const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:\\])\/\/[^\n]*/g, "$1");
    if (/\bISLAND_MAPS_STAGED\b/.test(code)) out.push(`${f} names ISLAND_MAPS_STAGED, the staged map's registry`);
    if (/\bISLAND_MAPS_STAGED_CONTENT\b/.test(code)) out.push(`${f} names ISLAND_MAPS_STAGED_CONTENT, the staged content's registry`);
    if (/\bISLAND_MAP_PREVIEW\s*=(?!=)/.test(code)) out.push(`${f} switches on the MAP-B preview flag`);
    if (/["']staged["']\s*:\s*true/.test(code)) out.push(`${f} carries a staged map ("staged": true)`);
  }
  return out;
}
if (ARGS.mode === "guard-self-test") {
  const realHome = readFileSync(join(ROOT, "js/maps/home.js"), "utf8"), staged = readFileSync(join(ROOT, "tools/maps/staged/home.js"), "utf8");
  const wrapped = staged + "\nwindow.ISLAND_MAPS = window.ISLAND_MAPS || {}; window.ISLAND_MAPS.home = window.ISLAND_MAPS_STAGED.home;\nwindow.ISLAND_MAP_PREVIEW = \"mapb-staged\";\n";
  const content = readFileSync(join(ROOT, "tools/maps/staged/home.content.js"), "utf8");
  const contentWrapped = staged + "\n" + content + "\nwindow.ISLAND_MAPS = window.ISLAND_MAPS || {}; window.ISLAND_MAPS.home = Object.assign({}, window.ISLAND_MAPS_STAGED.home, { content: window.ISLAND_MAPS_STAGED_CONTENT.home });\nwindow.ISLAND_MAP_PREVIEW = \"mapb-content\";\n";
  const cases = [
    ["the real js/maps/home.js and js/world.js pass", realHome, [["js/world.js", readFileSync(join(ROOT, "js/world.js"), "utf8")]], false],
    ["the staged file shipped as js/maps/home.js is stopped", staged, [], true],
    ["the preview wrapper shipped as js/maps/home.js is stopped", wrapped, [], true],
    ["a format-2 map registered as the home island is stopped", realHome.replace('"format": 1', '"format": 2'), [], true],
    ["a script switching on the preview flag is stopped", realHome, [["js/extra.js", "window.ISLAND_MAP_PREVIEW = 'mapb-staged';"]], true],
    ["the content preview's wrapper shipped as js/maps/home.js is stopped", contentWrapped, [], true],
    ["a script naming the staged content's registry is stopped", realHome, [["js/extra.js", "var c = window.ISLAND_MAPS_STAGED_CONTENT;"]], true],
    ["the words in a comment don't stop it", realHome, [["js/extra.js", "/* ISLAND_MAPS_STAGED, \"staged\": true */\n// ISLAND_MAP_PREVIEW = x\nvar a = 1;"]], false]
  ];
  let bad = 0;
  for (const [name, home, scripts, stop] of cases) { const p = stagedMapProblems(home, scripts); const ok = stop ? p.length > 0 : p.length === 0; if (!ok) bad++; console.log(`${ok ? "ok  " : "FAIL"} ${name}${p.length ? ": " + p.join("; ") : ""}`); }
  process.exit(bad ? 1 : 0);
}
if (CHECK) { await live(); process.exit(0); }
function walk(dir) {
  return readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
}

// 1. build
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
for (const a of publicFiles()) {
  const src = publicFile(a);
  if (!src) throw new Error("missing or unsafe required file: " + a);
  cpSync(src, join(OUT, a));
}
const files = walk(OUT).map((p) => relative(OUT, p).split("\\").join("/"));
console.log(`built .deploy/ with ${files.length} files`);

// 2. nothing forbidden, nothing key-shaped
for (const f of files) {
  if (NEVER.some((re) => re.test(f))) fail.push(`must not ship: ${f}`);
  if (TEXT.has(extname(f).toLowerCase())) {
    const body = readFileSync(join(OUT, f), "utf8");
    if (/Private development preview|Placeholder ·|DESCRIBE THE PHOTO/i.test(body) ||
        (f === "js/env/photos.js" && (!body.includes("/img/photos/") || /src\s*:\s*null/.test(body)))) {
      fail.push("development photography content in " + f);
    }
    for (const re of KEYISH) if (re.test(body)) fail.push(`key-shaped string in ${f} (${re})`);
  }
}

// 2b. the staged MAP-B island can't ship
for (const p of stagedMapProblems(readFileSync(join(OUT, "js/maps/home.js"), "utf8"), files.filter((f) => extname(f) === ".js").map((f) => [f, readFileSync(join(OUT, f), "utf8")]))) fail.push(`MAP-B must not ship yet: ${p}`);

// 3. every referenced file exists
const have = new Set(files);
const refs = new Map();
function ref(from, raw) {
  if (raw.startsWith(SITE + "/")) raw = raw.slice(SITE.length);
  let u = raw.trim().replace(/[?#].*$/, "");
  if (!u || /^(https?:|mailto:|tel:|data:|blob:|javascript:|#|\/\/)/i.test(raw.trim())) return;
  const base = u.startsWith("/") ? "" : dirname(from);
  const dirRef = u.endsWith("/");
  u = join(base, u.replace(/^\//, "")).split("\\").join("/");
  if (u === "." || u === "") u = "index.html";
  else if (dirRef) u = u.replace(/\/+$/, "") + "/index.html";
  else if (!extname(u) && have.has(u + ".html")) u += ".html";    // html_handling auto-trailing-slash serves terminal.html at /terminal
  if (!refs.has(u)) refs.set(u, from);
}
for (const f of files) {
  const ext = extname(f).toLowerCase();
  if (ext !== ".html" && ext !== ".css" && ext !== ".js" && ext !== ".webmanifest") continue;
  const body = readFileSync(join(OUT, f), "utf8");
  if (ext === ".html") {
    for (const m of body.matchAll(/\s(src|href|poster|srcset|imagesrcset|content)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
      const key = m[1].toLowerCase(), value = m[2] ?? m[3] ?? m[4];
      if (key === "content" && !value.startsWith(SITE + "/")) continue;
      if (key.endsWith("srcset")) value.split(",").forEach(c => ref(f, c.trim().split(/\s+/)[0]));
      else ref(f, value);
    }
    for (const [video] of body.matchAll(/<video\b[^>]*>[\s\S]*?<\/video>/gi)) {
      if (!/\sposter\s*=\s*["']?[^"'\s>]/i.test(video)) fail.push("missing poster in " + f);
      for (const type of ["webm", "mp4"]) {
        const sources = [...video.matchAll(/<source\b[^>]*\ssrc\s*=\s*["']?([^"'\s>]+)/gi)];
        if (!sources.some(m => m[1].split(/[?#]/)[0].endsWith("." + type))) fail.push("missing " + type + " source in " + f);
      }
    }
  }
  if (ext === ".css") for (const m of body.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^'")]+))\s*\)/g)) ref(f, m[1] ?? m[2] ?? m[3]);
  if (ext === ".webmanifest") for (const m of body.matchAll(/"src":\s*"([^"]+)"/g)) ref("index.html", m[1]);
  // Module specifiers resolve at the importer. Document asset paths resolve at the page.
  // Include lazy import("...js?v=" + version) and re-exports as well as side-effect imports.
  if (ext === ".js") for (const m of body.matchAll(/\b(?:from\s*|import\s*(?:\(\s*)?)["'`]((?:\.{0,2}\/)[^"'`?#\s]+)/g)) ref(f, m[1]);
  if (ext === ".js") for (const m of body.matchAll(/["'`]((?:\/)?(?:js|css|assets|fonts|img|audio)\/[A-Za-z0-9_./-]+\.[a-z0-9]+)/g)) ref("index.html", m[1]);
}
for (const [u, from] of refs) if (!have.has(u)) fail.push(`missing: ${u} (referenced from ${from})`);
console.log(`checked ${refs.size} references`);

// 4. the meta CSP matches the header's
const hdr = readFileSync(join(OUT, "_headers"), "utf8").match(/Content-Security-Policy:\s*(.+)/);
const norm = (p) => p.split(";").map((d) => d.trim()).filter((d) => d && !/^(frame-ancestors|upgrade-insecure-requests)\b/.test(d)).sort().join("; ");
for (const f of files.filter((f) => extname(f) === ".html")) {
  const meta = readFileSync(join(OUT, f), "utf8").match(/http-equiv="Content-Security-Policy" content="([^"]+)"/);
  if (!hdr || !meta) fail.push(`CSP missing in ${!hdr ? "_headers" : f}`);
  else if (norm(meta[1]) !== norm(hdr[1])) fail.push(`CSP in ${f} differs from _headers:\n    meta:   ${norm(meta[1])}\n    header: ${norm(hdr[1])}`);
}

if (fail.length) { console.error("\nnot deploying:\n  " + fail.join("\n  ")); process.exit(1); }
console.log("checks passed");
if (DRY) { console.log("dry run: stopping before the deploy"); process.exit(0); }

// 5. deploy, then look at the live site (only when it was run with no option at all)
if (ARGS.mode !== "deploy") { console.error(`deploy.mjs: mode ${ARGS.mode} doesn't deploy; stopping`); process.exit(1); }
execSync("npx wrangler deploy", { cwd: ROOT, stdio: "inherit" });
await live();

async function live() {
  const smoke = [];
  const get = (u, o) => fetch(u, o).catch((e) => { smoke.push(`${u}: ${e.cause?.code || e.message}`); return null; });
  const home = await get(SITE + "/", { redirect: "manual" });
  if (home) {
    if (home.status !== 200) smoke.push(`${SITE}/ returned ${home.status}`);
    if (!home.headers.get("content-security-policy")) smoke.push("no Content-Security-Policy header on /");
    if (!home.headers.get("strict-transport-security")) smoke.push("no Strict-Transport-Security header on /");
  }
  const sec = await get(SITE + "/.well-known/security.txt");
  if (sec && sec.status !== 200) smoke.push(`security.txt returned ${sec.status}`);
  const lost = await get(SITE + "/nothing-here-" + Date.now());
  if (lost && lost.status !== 404) smoke.push(`a missing page returned ${lost.status}, not 404`);
  if (smoke.length) { console.error("\nthe live checks failed (a new domain can take a few minutes to resolve; retry with --check):\n  " + smoke.join("\n  ")); process.exit(1); }
  console.log(`live and checked: ${SITE}/`);
}
