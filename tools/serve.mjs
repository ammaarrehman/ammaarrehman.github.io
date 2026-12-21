#!/usr/bin/env node
/* serve: a local static server that behaves like the Cloudflare deploy. It serves the public manifest,
   applies every header from _headers, and answers missing paths with 404.html and a 404 status.
   (HSTS and upgrade-insecure-requests are left off locally; they only make sense over https.)

     node tools/serve.mjs            http://localhost:8000
     PORT=8123 node tools/serve.mjs

   Also imported by audit.mjs, which starts it on a spare port, and by tools/mapb-preview.mjs, which passes
   overrides: { "/js/maps/home.js": () => ({ type, body }) }, exact paths answered from memory by the tool's own
   function (never from a path a request names). Without overrides it serves exactly as before. */
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
  ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
  ".webp": "image/webp", ".woff2": "font/woff2", ".pdf": "application/pdf", ".txt": "text/plain", ".xml": "application/xml",
  ".webm": "video/webm", ".mp4": "video/mp4"
};

function headers() {
  const out = {};
  for (const line of readFileSync(join(ROOT, "_headers"), "utf8").split("\n")) {
    const m = line.match(/^\s+([A-Za-z-]+):\s*(.+)$/);
    if (!m || m[1] === "Strict-Transport-Security") continue;
    out[m[1]] = m[1] === "Content-Security-Policy" ? m[2].replace(/;\s*upgrade-insecure-requests/, "") : m[2];
  }
  return out;
}

import { publicFiles, publicFile } from "./public-files.mjs";
export function handler({ overrides = null } = {}) {
  const H = headers(), routes = new Map();
  for (const name of publicFiles()) {
    if (name === "_headers") continue;
    const canonical = "/" + name.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, "");
    routes.set(canonical, { name, canonical });
    if (!name.endsWith(".html")) continue;
    const base = canonical.replace(/\/$/, "");
    for (const alias of [base, base + "/", base + "/index", base + "/index.html", base + ".html"]) {
      if (alias.startsWith("/")) routes.set(alias, { name, canonical });
    }
  }
  return (req, res) => {
    let path, u;
    try {
      u = new URL(req.url, "http://x");
      path = decodeURIComponent(u.pathname);
    } catch { res.writeHead(400); res.end(); return; }
    const ov = overrides && Object.prototype.hasOwnProperty.call(overrides, path) ? overrides[path] : null;
    if (ov) { const o = ov(); res.writeHead(200, { ...H, "Content-Type": o.type, "Cache-Control": "no-store" }); res.end(req.method === "HEAD" ? undefined : o.body); return; }
    const route = routes.get(path);
    let p = route && publicFile(route.name), status = 200;
    if (p && path !== route.canonical) {
      res.writeHead(307, { ...H, Location: route.canonical + u.search, "Cache-Control": "no-store" });
      res.end(); return;
    }
    if (!p) { p = publicFile("404.html"); status = 404; }
    if (!p) { res.writeHead(500); res.end(); return; }
    const type = TYPES[extname(p)] || "application/octet-stream", body = readFileSync(p);
    // video: one byte range at a time, as Cloudflare answers it (Safari won't play an mp4 without ranges)
    const range = status === 200 && /^video\//.test(type) && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
    if (range) {
      let a = range[1] === "" ? body.length - Number(range[2]) : Number(range[1]), b = range[1] === "" || range[2] === "" ? body.length - 1 : Number(range[2]);
      b = Math.min(b, body.length - 1);
      if (!(a >= 0 && a <= b)) { res.writeHead(416, { ...H, "Content-Range": `bytes */${body.length}` }); res.end(); return; }
      res.writeHead(206, { ...H, "Content-Type": type, "Accept-Ranges": "bytes", "Content-Range": `bytes ${a}-${b}/${body.length}`, "Content-Length": b - a + 1, "Cache-Control": "no-store" });
      res.end(req.method === "HEAD" ? undefined : body.subarray(a, b + 1)); return;
    }
    res.writeHead(status, { ...H, "Content-Type": type, ...(/^video\//.test(type) ? { "Accept-Ranges": "bytes" } : {}), "Cache-Control": "no-store" });
    res.end(req.method === "HEAD" ? undefined : body);
  };
}
export function serve(port = 8000, options) {
  const server = createServer(handler(options));
  return new Promise((ok, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => ok(server));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 8000;
  await serve(port);
  console.log(`serving the site at http://localhost:${port}/ (Ctrl+C to stop)`);
}
