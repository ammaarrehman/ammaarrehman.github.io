#!/usr/bin/env node
/* pages: writes the Environment site's static pages from the release document.

     node tools/env/pages.mjs          write index.html and work/<project>/index.html
     node tools/env/pages.mjs --check  only compare; exit 1 if a page is out of date

   Why a generator: every sentence about Ammaar must stay word for word what the December release says
   (terminal.html, the original page), and the four project diagrams are long hand-made SVGs. Copying them by
   hand would drift. So this script lifts the release's own markup (roles, bullets, project copy, diagrams,
   archive rows, education, the island's markup) and sets it in the new design. The only wording changes are in
   EDITS below, each one listed for Ammaar's approval in docs/env/COPY.md. The pages it writes are ordinary
   committed HTML: the site still has no build step, and nothing here ships (tools/ is never deployed). */
import { CASES } from "./cases.mjs";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const CHECK = process.argv.includes("--check");
const T = readFileSync(join(ROOT, "terminal.html"), "utf8");
const V = "2026122102"; // cache version for the Environment's own files
// Only approved photographs may have a public list. The test fixture stays in tools.
const photoScript = existsSync(join(ROOT, "js/env/photos.js"))
  ? `  <script src="/js/env/photos.js?v=${V}"></script>\n` : "";
// the footer's year: the year the pages were written, kept current in the browser by js/env/shell.js ([data-year])
const YEAR = new Date().getFullYear();

// ---------- wording changes on top of the release text (evergreen wording approved by Ammaar, 2026-12-19) ----------
const EDITS = [
  // time-bound phrases restated as the same dated facts, so nothing expires when January comes
  ["JAN 2027", "January 2027"],
  // no em dashes in shipped copy (handoff 4)
  ["Phi Theta Kappa Honor Society — Alpha Alpha Sigma Chapter", "Phi Theta Kappa Honor Society, Alpha Alpha Sigma Chapter"],
  // About keeps to the story; the A.A. conferral and final GPA stay in Education's Howard Community College rows,
  // which already read "Pending verification" (Ammaar, art direction round 2; awaiting his approval of the cut)
  ["\n              My A.A. in General Studies conferral and final GPA at <b>Howard Community College</b> are pending verification.", ""]
];
const edit = (s) => EDITS.reduce((a, [from, to]) => a.split(from).join(to), s);

// ---------- small helpers ----------
const must = (re, s, what) => { const m = s.match(re); if (!m) throw new Error("release markup changed: " + what); return m; };
const all = (re, s) => [...s.matchAll(re)];
const strip = (h) => h.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const ext = '<svg class="ic ic-ext" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 11l6-6M6 5h5v5"/></svg>';
const arrow = '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>';
const back = '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M13 8H3M7 4L3 8l4 4"/></svg>';
// the release's link text ends in " ↗"; here an icon says the same thing
const links = (h) => h.replace(/\s*↗\s*<\/a>/g, " " + ext + "</a>");
const abs = (h) => h.replace(/(src|href|srcset)="assets\//g, '$1="/assets/').replace(/, assets\//g, ", /assets/");

// ---------- the release's pieces ----------
const world = T.slice(T.indexOf('<div id="world"'), T.indexOf('<canvas class="warp" hidden aria-hidden="true"></canvas>') + '<canvas class="warp" hidden aria-hidden="true"></canvas>'.length);
if (world.length < 2000) throw new Error("release markup changed: the island");
const articles = all(/<article class="work-item[^"]*"[^>]*>([\s\S]*?)<\/article>/g, T).map((m) => m[1]);
if (articles.length !== 5) throw new Error("release markup changed: expected 5 projects, found " + articles.length);

const META = [
  { slug: "oathx", id: "oathx", kind: "Asset security", year: "2026", path: "asset-security-dashboard", stack: ["React", "TypeScript", "Supabase", "PostgreSQL"] },
  { slug: "homelab", id: "homelab", kind: "Infrastructure", year: "2026", path: "homelab/ha-dns" },
  { slug: "aws", id: "aws", kind: "Cloud", year: "2026", path: "homelab/terraform-aws-static-site" },
  { slug: "triage", id: "triage", kind: "AI automation", year: "2026", path: "claude-intake-triage/evals" },
  { slug: "trading-lab", id: "trading", kind: "Research", year: "2026", path: "trading-lab" }
];
const PROJECTS = articles.map((a, i) => {
  const m = META[i];
  const title = strip(must(/<h3 class="work-title">([\s\S]*?)<\/h3>/, a, "title")[1]);
  const descs = all(/<p class="work-desc">([\s\S]*?)<\/p>/g, a).map((x) => x[1].trim());
  const img = must(/<img class="work-img"[^>]*>/, a, "image")[0];
  const alt = must(/alt="([^"]*)"/, img, "alt")[1];
  const src = must(/src="([^"]*)"/, img, "src")[1];
  const srcset = (img.match(/srcset="([^"]*)"/) || [])[1];
  const [w, h] = [must(/width="(\d+)"/, img, "w")[1], must(/height="(\d+)"/, img, "h")[1]];
  const diagram = (a.match(/<div class="work-diagram">([\s\S]*?)<\/div>/) || [])[1];
  const stack = m.stack || all(/<span>([^<]+)<\/span>/g, (a.match(/<div class="work-stack">([\s\S]*?)<\/div>/) || ["", ""])[1]).map((x) => x[1]);
  const linkBlocks = all(/<div class="work-links">([\s\S]*?)<\/div>/g, a).map((x) => x[1].trim());
  const versions = (a.match(/<dl class="work-versions">([\s\S]*?)<\/dl>/) || [])[1];
  const caption = (a.match(/<figcaption>\s*<p>([\s\S]*?)<\/p>/) || [])[1];
  const status = (a.match(/<div class="work-meta">([\s\S]*?)<\/div>/) || [])[1];
  return { ...m, n: String(i + 1).padStart(2, "0"), title, descs, alt, src, srcset, w, h, diagram, stack, linkBlocks, versions, caption, status };
});
const archive = all(/<a class="rack-row" data-repo="([^"]*)">([\s\S]*?)<\/a>/g, T).map((m) => ({
  repo: m[1], title: strip(must(/rack-title">([\s\S]*?)</, m[2], "rack title")[1]), desc: must(/rack-desc">([\s\S]*?)<\/span>/, m[2], "rack desc")[1].trim(), tag: strip(must(/class="status[^"]*">([\s\S]*?)</, m[2], "rack tag")[1])
}));
if (archive.length !== 6) throw new Error("release markup changed: archive");
const about = must(/<div class="about-text">([\s\S]*?)<\/div>/, T, "about")[1].trim();
const xps = all(/<div class="xp">\s*<div class="xp-when">([\s\S]*?)<\/div>\s*<div>\s*<h3>([\s\S]*?)<\/h3>([\s\S]*?)<\/div>\s*<\/div>/g, must(/<div class="xp-list">([\s\S]*?)\n {8}<\/div>\n {6}<\/div>/, T, "experience")[1])
  .map((m) => {
    const whenRaw = m[1].replace(/<span class="xp-dot[^>]*><\/span>/, "");
    const [when, where] = whenRaw.split(/<br \/>/);
    return { when: strip(when), where: where ? strip(where) : "", live: /xp-dot live/.test(m[1]), org: strip(m[2]), body: m[3].trim() };
  });
if (xps.length !== 4) throw new Error("release markup changed: experience");
const edu = all(/<section class="t-box" aria-label="([^"]*)">\s*<h3 class="t-box-title">([\s\S]*?)<\/h3>([\s\S]*?)<\/section>/g, must(/<div class="edu-grid">([\s\S]*?)\n {8}<\/div>/, T, "education")[1])
  .map((m) => ({ label: m[1], title: m[2].replace(/&amp;/g, "&"), sub: (m[3].match(/<p>([\s\S]*?)<\/p>/) || [])[1], rows: all(/<div><dt>([\s\S]*?)<\/dt><dd>([\s\S]*?)<\/dd><\/div>/g, m[3]).map((r) => [r[1], r[2]]) }));
if (edu.length !== 4) throw new Error("release markup changed: education");
const skillsSrc = readFileSync(join(ROOT, "js/skills.js"), "utf8");
const SKILLS = Function("return " + must(/var groups = (\{[\s\S]*?\});/, skillsSrc, "skills")[1])();
const SKILL_NAMES = { cloud_infra: "Cloud and infrastructure", security_grc: "Security and GRC", systems_networking: "Systems and networking", monitoring: "Monitoring", programming: "Programming", ai_automation: "AI and automation" };
const DT = { DEGREE: "Degree", START: "Start", GRADUATION: "Graduation", CONFERRAL: "Conferral", "FINAL GPA": "Final GPA", AWS: "AWS", COMPTIA: "CompTIA", READY5: "Ready5", TRAINING: "Training", HCC: "HCC", PTK: "PTK", CRC: "CRC" };

// ---------- shared page parts ----------
const RESUME = "/assets/resume/Ammaar_Rehman_Resume.pdf";
const CSP = must(/<meta http-equiv="Content-Security-Policy" content="[^"]*" \/>/, T, "csp")[0];
const OG = { img: "og.jpg", alt: "A desk at night beside a rainy window: a homelab rack, a monitor showing pi's island, a laptop at a terminal, and the name ammaar rehman." };
function head({ title, desc, path, extra = "", noindex = false, og = OG, type = "profile" }) {
  // Discover the transition opt-in before a blocking script can delay the stylesheet.
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  ${CSP}
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${title}</title>
  <meta name="description" content="${desc}" />
  <meta name="color-scheme" content="dark light" />
  <meta name="theme-color" content="#0b0b0c" />
${noindex ? '  <meta name="robots" content="noindex" />\n' : `  <link rel="canonical" href="https://ammaarrehman.com${path}" />`}
  <meta property="og:type" content="${type}" />
  <meta property="og:url" content="https://ammaarrehman.com${path}" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${desc}" />
  <meta property="og:image" content="https://ammaarrehman.com/img/env/${og.img}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="${og.alt}" />
  <meta name="twitter:card" content="summary_large_image" />
${extra}  <link rel="stylesheet" href="/css/env.css?v=${V}" />
${path === "/" ? `  <link rel="stylesheet" href="/css/island.css?v=${V}" />\n` : ""}  <script src="/js/head.js?v=20261129"></script>
  <script src="/js/env/head.js?v=${V}"></script>
  <link rel="icon" type="image/svg+xml" href="/assets/favicon.svg" />
  <link rel="icon" type="image/png" sizes="32x32" href="/assets/favicon-32.png" />
  <link rel="apple-touch-icon" href="/assets/apple-touch-icon.png" />
  <link rel="manifest" href="/site.webmanifest" />
  <link rel="me" href="https://www.linkedin.com/in/ammaarrehman/" />
  <link rel="me" href="https://github.com/ammaarrehman" />
  <link rel="preload" href="/fonts/inter-tight-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin />
</head>`;
}
// the rail on wide screens, the menu sheet on phones: one nav, so the two can never disagree
function rail({ home }) {
  const h = home ? "" : "/";
  // not the h1: on phones the rail is the closed menu, so a heading here would be missing for screen readers
  const name = `<p class="id"><a href="${home ? "#top" : "/"}" class="nm">ammaar rehman</a><span class="rl">Cybersecurity and information systems.</span></p>`;
  return `  <header class="mbar">
    <a href="${home ? "#top" : "/"}" class="nm">ammaar rehman</a>
    <button class="menu-btn" type="button" aria-expanded="false" aria-controls="rail">Menu</button>
  </header>
  <aside class="rail" id="rail" aria-label="Site">
    ${name}
    <nav aria-label="Site">
      <ul class="nav">
        <li><a href="${h}#projects" data-spy="projects work" data-work>Work</a></li>
        <li><a href="${h}#about" data-spy="about skills">About</a></li>
        <li><a href="${h}#experience" data-spy="experience education">Experience</a></li>
        <li><a href="${RESUME}" target="_blank" rel="noopener noreferrer">Résumé <span class="ext">PDF</span></a></li>
        <li><a href="${h}#contact" data-spy="contact">Contact</a></li>
      </ul>
    </nav>
    <div class="rfoot">
      <p class="rdoors"><a href="/#island" class="door" data-door="island">pi's island ${arrow}</a><a href="/terminal" class="door" data-door="terminal">The terminal ${arrow}</a></p>
      <p class="rlinks"><a data-gh="hide" data-repo="">GitHub</a><a href="https://www.linkedin.com/in/ammaarrehman/" target="_blank" rel="noopener noreferrer">LinkedIn</a></p>
      <div class="settings" hidden>
        <button class="set-btn" type="button" aria-expanded="false" aria-controls="room-sets"><svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 5h7M13 5h1M2 11h1M7 11h7"/><circle cx="11" cy="5" r="2"/><circle cx="5" cy="11" r="2"/></svg><span class="k">Room</span><span class="set-now"></span></button>
        <div class="sets-pop" id="room-sets" role="group" aria-label="Room settings" hidden><div class="sets">
          <div role="group" aria-label="Time"><span aria-hidden="true">Time</span><button type="button" data-set="time" data-val="night" aria-pressed="false">Night</button><button type="button" data-set="time" data-val="day" aria-pressed="false">Day</button></div>
          <div role="group" aria-label="Rain"><span aria-hidden="true">Rain</span><button type="button" data-set="rain" data-val="on" aria-pressed="false">On</button><button type="button" data-set="rain" data-val="off" aria-pressed="false">Off</button></div>
          <div role="group" aria-label="View"><span aria-hidden="true">View</span><button type="button" data-set="scene" data-val="live" aria-pressed="false" title="The room in 3D">3D</button><button type="button" data-set="scene" data-val="still" aria-pressed="false" title="A still picture of the room, no 3D">Still</button></div>
        </div></div>
      </div>
    </div>
  </aside>`;
}
const room = `  <div class="env" id="env" aria-hidden="true"><div class="still"></div></div>
  <div class="grain" aria-hidden="true"></div>`;
const scripts = (more = "", before = "") => `${before}  <script src="/js/env/shell.js?v=${V}"></script>
${more}`;

// ---------- the home page ----------
const P0 = PROJECTS;
// Selected work: one feature per project. A short lede (one or two of the release's own sentences, checked word for
// word below), the case study link, and the largest picture we honestly have: a recording of the public demo, an
// explanatory animation (labelled as one), or the release screenshot. The label under each says which it is.
const DEMOS = {
  oathx: { name: "oathx", label: "Recorded in the public demo, fictional data", what: "the OathX demo", aria: "OathX: a screen recording of the public demo, with fictional data. A device with two recorded gaps is edited, and the Home count of devices with gaps drops from 6 to 5." },
  homelab: { name: "homelab-ha-dns", label: "Explanatory animation, not a recording", what: "the DNS failover animation", aria: "An explanatory animation of homelab v1 high-availability DNS: devices query one floating IP, keepalived moves it to the backup Raspberry Pi when the node stops answering, and back when it returns." },
  aws: { name: "aws-lab", label: "Explanatory animation, not a recording", what: "the AWS lab animation", aria: "An explanatory animation of the AWS Infrastructure Lab: HTTPS requests from a visitor go through CloudFront and Origin Access Control to a private S3 bucket; the lab is torn down after testing, then Terraform provisions it again." },
  triage: { name: "triage-flow", label: "Explanatory animation, not a recording", what: "the triage animation", aria: "An explanatory animation of the Claude Intake Triage Assistant: a fictional request from the eval set goes from Google Forms through Google Sheets and Apps Script to the Claude API and becomes a structured record; then the tallies of one 15-case evaluation run, 15 of 15 and 9 of 10." },
  trading: { name: "trading-method", label: "Explanatory animation, not a recording", what: "the trading-lab animation", aria: "An explanatory animation of trading-lab's method: each of the nine experiments has pass/fail rules committed to git before any results, a backtest built to catch its own bugs, and a verdict from those rules; all nine end rejected before live trading." }
};
const LEDE = {
  oathx: "A React and TypeScript app that helps small nonprofits record who is responsible for each device, identify gaps in recorded security controls, and track remediation.",
  homelab: "I previously built and tested two-node DNS redundancy using keepalived, VRRP, and configuration sync.",
  aws: "Provisioned a private S3 origin with Terraform, verified HTTPS through CloudFront, and scoped S3 access to the distribution using Origin Access Control and a bucket policy.",
  triage: "Used the Claude API and Google Apps Script to turn free-text requests into records with categories, urgency, next steps, and human-review flags.",
  trading: "Do popular trading strategies actually have an edge? Pass/fail rules committed to git before any results, backtests built to catch their own bugs, each judged by those rules. All nine were rejected before live trading."
};
const SHORT = { oathx: "OathX", homelab: "Homelab", aws: "AWS", triage: "Triage", trading: "trading-lab" };
PROJECTS.forEach((p) => {
  const all = p.descs.map(strip).join(" ");
  LEDE[p.id].split(/(?<=[.?]) /).forEach((sentence) => { if (!all.includes(sentence)) throw new Error("lede is not the release's wording: " + p.id + ": " + sentence); });
  const c = p.c = CASES[p.slug];   // the case study's own words, where they replace the release's
  p.lede = c.homeLede || LEDE[p.id]; p.short = SHORT[p.id];
  if (c.path) p.path = c.path;
  if (c.demoLabel) DEMOS[p.id].label = c.demoLabel;
});
// a project's demo as a figure: the video, its label (recorded or explanatory) and a Play/Pause button. Work and the case pages share it
const demo = (d, cls = "") => `<figure class="wmedia${cls}"><div class="wframe"><video muted loop playsinline controls preload="none" poster="/assets/work/demos/${d.name}.webp" width="1280" height="800" aria-label="${d.aria}"><source src="/assets/work/demos/${d.name}.webm" type="video/webm" /><source src="/assets/work/demos/${d.name}.mp4" type="video/mp4" /></video></div><figcaption><span>${d.label}</span><button class="wplay" type="button" aria-label="Pause ${d.what}" hidden><span>Pause</span></button></figcaption></figure>`;
const feature = (p) => {
  const d = DEMOS[p.id], wide = !d && Math.abs(p.w / p.h - 1.6) > .08;
  const media = d
    ? `<div class="wframe"><video muted loop playsinline controls preload="none" poster="/assets/work/demos/${d.name}.webp" width="1280" height="800" aria-label="${d.aria}"><source src="/assets/work/demos/${d.name}.webm" type="video/webm" /><source src="/assets/work/demos/${d.name}.mp4" type="video/mp4" /></video></div>`
    : `<img src="/${p.src}"${p.srcset ? ` srcset="${p.srcset.replace(/(^|,\s*)assets\//g, "$1/assets/")}"` : ""} sizes="(min-width: 901px) 52vw, 92vw" alt="${p.alt}" width="${p.w}" height="${p.h}" loading="lazy" decoding="async" />`;
  return `<article class="work" id="${p.id}" aria-labelledby="${p.id}-t">
            ${d ? demo(d) : `<figure class="wmedia${wide ? " fit" : ""}">${media}<figcaption><span>Screenshot</span></figcaption></figure>`}
            <div class="wtext"><p class="wmeta"><span>${p.n}</span><span>${p.kind}</span><span>${p.year}</span></p><h3 id="${p.id}-t"><a href="/work/${p.slug}/">${p.title}</a></h3><p class="wlede">${p.lede}</p><a class="wgo" href="/work/${p.slug}/">Read the case study ${arrow}</a></div>
          </article>`;
};
const row = (p) => `<li id="${p.id}"><a href="/work/${p.slug}/" data-id="${p.id}"><span class="n">${p.n}</span><span class="t">${p.title}</span><span class="k">${p.kind}</span></a></li>`;
const home = `${head({
  title: "ammaar rehman · cybersecurity and information systems",
  desc: "Ammaar Rehman's portfolio: OathX, a Raspberry Pi homelab, a Terraform AWS lab and other security projects, with how each was built and tested.",
  path: "/",
  extra: `  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Person",
    "name": "Ammaar Rehman",
    "alternateName": "ammaar rehman",
    "knowsAbout": ["Cybersecurity", "Cloud infrastructure", "Information systems"],
    "url": "https://ammaarrehman.com/",
    "image": "https://ammaarrehman.com/assets/headshot.jpg",
    "address": { "@type": "PostalAddress", "addressLocality": "Ellicott City", "addressRegion": "MD", "addressCountry": "US" },
    "sameAs": ["https://github.com/ammaarrehman", "https://www.linkedin.com/in/ammaarrehman/"]
  }
  </script>
`
})}
<body class="home">
  <a class="skip" href="#main">Skip to content</a>
${room}
${rail({ home: true })}
  <main id="main" tabindex="-1">
    <section class="hero" id="top" aria-label="Introduction">
      <h1 class="sr-only">ammaar rehman, cybersecurity and information systems</h1>
      <p class="intro">I build and secure systems across cybersecurity, cloud infrastructure and automation. I begin studying Information Systems at the University of Maryland in January 2027.</p>
      <div class="doors"><a href="#projects" data-work>Work ${arrow}</a><a href="/#island" data-door="island">pi's island ${arrow}</a><a href="/terminal" data-door="terminal">The terminal ${arrow}</a></div>
    </section>
    <div id="sections">
      <section class="section" id="projects" aria-labelledby="work-h"><div class="panel">
        <div class="phead"><h2 class="label" id="work-h">Selected work</h2><nav class="windex" aria-label="Projects">${P0.map((p) => `<a href="#${p.id}">${p.short}</a>`).join("")}</nav></div>
        <div class="works">
          ${P0.map(feature).join("\n          ")}
        </div>
        <div class="archive" id="archive">
          <h3 class="label">Archive</h3>
          <ul class="arc">
            ${archive.map((r) => `<li><a data-repo="${r.repo}"><span class="t">${r.title.replace(/\/$/, "")}</span><span class="d">${r.desc}</span><span class="g">${r.tag === "ACTIVE" ? "Active" : r.tag}</span></a></li>`).join("\n            ")}
          </ul>
        </div>
      </div></section>
      <section class="section" id="about" aria-labelledby="about-h"><div class="panel about-panel"><div class="about">
        <figure class="portrait"><img src="/img/env/portrait.jpg" srcset="/img/env/portrait.jpg 720w, /img/env/portrait-2x.jpg 1440w" sizes="(min-width: 901px) 224px, 168px" alt="Ammaar Rehman" width="720" height="708" loading="lazy" decoding="async" /><figcaption>Ellicott City, Maryland</figcaption></figure>
        <div class="prose">
          <h2 class="label" id="about-h">About</h2>
          ${edit(about).replace(/\n\s+/g, "\n          ")}
          <p class="award-line"><b>Most Innovative Use of AI</b><span>Cyber Ready Clinic, Fall 2026, for OathX</span></p>
        </div>
        </div>
        <section id="photographs" aria-labelledby="ph-h" hidden><div class="photos" id="photos">
        <div class="head"><h2 class="label" id="ph-h">Photographs</h2>
          <div class="pctl"><button class="pprev" type="button" aria-label="Previous photograph">${back}</button><button class="toggle" type="button" aria-pressed="false">Pause</button><button class="pnext" type="button" aria-label="Next photograph">${arrow}</button></div></div>
        <ul class="strip" aria-label="Photographs" tabindex="0"></ul>
      </div></section>
      </div></section>
      <section class="section" id="skills" aria-labelledby="skills-h"><div class="panel">
        <h2 class="label" id="skills-h">Skills</h2>
        <p class="sub">Tools and frameworks I’ve used in projects and assessment support.</p>
        <div class="skills">
          ${Object.entries(SKILLS).map(([k, items]) => `<div class="sk"><h3>${SKILL_NAMES[k]}</h3><ul>${items.map((x) => x.startsWith("::") ? `<li class="grp">${x.slice(2)}</li>` : `<li>${x}</li>`).join("")}</ul></div>`).join("\n          ")}
        </div>
      </div></section>
      <section class="section" id="experience" aria-labelledby="xp-h"><div class="panel">
        <h2 class="label" id="xp-h">Experience</h2>
        <ol class="roles">
          ${xps.map((x) => `<li class="role-item"><div class="when">${edit(x.when).replace(/^([A-Z]{3}) (\d{4}) – ([A-Z]{3}) (\d{4})$/, (_, a, b, c, d) => `${cap(a)} ${b} to ${cap(c)} ${d}`).replace(/^([A-Z]{3}) (\d{4}) – PRESENT$/, (_, a, b) => `${cap(a)} ${b} to now`)}${x.live ? ' <span class="live" aria-hidden="true"></span>' : ""}${x.where ? `<span class="where">${cap1(x.where)}</span>` : ""}</div>
            <div class="what"><h3>${x.org}</h3>${edit(x.body).replace(/\n\s+/g, "")}</div></li>`).join("\n          ")}
        </ol>
      </div></section>
      <section class="section" id="education" aria-labelledby="edu-h"><div class="panel">
        <h2 class="label" id="edu-h">Education and certifications</h2>
        <div class="edu">
          ${edu.map((e) => `<section class="eb" aria-label="${e.label}"><h3>${e.title.replace("&", "&amp;")}</h3>${e.sub ? `<p class="sub">${e.sub}</p>` : ""}<dl>${e.rows.map(([d, v]) => `<div><dt>${DT[d] || d}</dt><dd>${links(edit(v)).replace(/<span class="t-dim">· /g, '<span class="dim">').replace(/<span class="t-dim">/g, '<span class="dim">')}</dd></div>`).join("")}</dl></section>`).join("\n          ")}
        </div>
      </div></section>
      <section class="section" id="contact" aria-labelledby="ct-h"><div class="panel contact">
        <div><h2 class="label" id="ct-h">Contact</h2><p class="big">Want to talk? Email is the fastest way to reach me.</p>
          <p class="mail"><a href="mailto:ammaarrehmanf@gmail.com">ammaarrehmanf@gmail.com</a><button class="copy" type="button" data-copy="ammaarrehmanf@gmail.com" hidden>Copy</button></p></div>
        <dl>
          <div class="mg"><dt>Work history</dt><dd><a href="https://www.linkedin.com/in/ammaarrehman/" target="_blank" rel="noopener noreferrer">LinkedIn ${ext}</a></dd></div>
          <div class="mg" data-gh="hide"><dt>Code</dt><dd><a data-repo="">GitHub ${ext}</a></dd></div>
          <div class="mg"><dt>Résumé</dt><dd><a href="${RESUME}" target="_blank" rel="noopener noreferrer">December 2026 PDF ${ext}</a></dd></div>
          <div class="mg"><dt>Enter</dt><dd class="col"><a href="/#island" data-door="island">pi's island</a><a href="/terminal" data-door="terminal">The terminal</a></dd></div>
        </dl>
      </div>
      <footer class="foot"><span>ammaar rehman / <span data-year>${YEAR}</span></span><span>HTML, CSS and JavaScript<span data-host-only hidden>, <a data-gh="hide" data-repo="ammaarrehman.github.io">source on <span data-host-name>GitHub</span></a></span>. pi lives on the island.</span><a href="#top">Back to top</a></footer></section>
    </div>
  </main>

  ${world.replace(/\n {2}/g, "\n  ")}

${scripts(`  <script src="/js/env/island.js?v=${V}"></script>`, photoScript)}
</body>
</html>
`;
function cap(m) { return m[0] + m.slice(1).toLowerCase(); }
function cap1(s) { return s[0].toUpperCase() + s.slice(1); }

// ---------- a project page ----------
function page(p, i) {
  const prev = PROJECTS[(i + PROJECTS.length - 1) % PROJECTS.length], next = PROJECTS[(i + 1) % PROJECTS.length];
  const c = p.c, lead = c.lede || p.descs[0];
  const [primaryLinks, shotLinks] = p.linkBlocks;
  const d = DEMOS[p.id]; // with a demo, the demo leads and the screenshot follows the notes (so it loads lazily)
  const img = `<img src="/${p.src}"${p.srcset ? ` srcset="${p.srcset.replace(/(^|,\s*)assets\//g, "$1/assets/")}" sizes="(max-width: 900px) calc(100vw - 40px), min(1100px, calc(100vw - 380px))"` : ""} width="${p.w}" height="${p.h}" decoding="async" ${d ? 'loading="lazy"' : 'fetchpriority="high"'} alt="${p.alt}" />`;
  const shot = `<figure class="shot">${img}${c.shotCap || p.caption ? `<figcaption>${c.shotCap || p.caption}${shotLinks ? ` <span class="case-links">${links(abs(shotLinks)).replace(/\n\s+/g, "")}</span>` : ""}</figcaption>` : ""}</figure>`;
  const fig = (f, first) => `<figure class="shot"><img src="/${f.src}" width="${f.w}" height="${f.h}" decoding="async" ${first ? 'fetchpriority="high"' : 'loading="lazy"'} alt="${f.alt}" /><figcaption>${f.cap}</figcaption></figure>`;
  const pieces = {
    versions: () => `<section class="versions" aria-labelledby="v-h"><h2 class="label" id="v-h">Versions</h2><dl>${p.versions.trim().replace(/\n\s+/g, "")}</dl></section>`,
    demo: () => demo(d, " case-demo"), shot: () => shot,
    diagram: () => `<section class="diagram" aria-labelledby="dg-h"><h2 class="label" id="dg-h">How it fits together</h2><div class="work-diagram">${p.diagram.trim()}</div></section>`
  };
  const body = c.body.map((b, n) => typeof b === "string" ? pieces[b]() : b.fig ? fig(b.fig) : `<section class="cs" aria-labelledby="cs-${n}"><h2 class="label" id="cs-${n}">${b.h}</h2>${b.html}</section>`).join("\n        ");
  const url = `https://ammaarrehman.com/work/${p.slug}/`, og = { img: `og-${p.slug}.jpg`, alt: c.ogAlt };
  const ld = `  <script type="application/ld+json">
  ${JSON.stringify({ "@context": "https://schema.org", "@type": "SoftwareSourceCode", name: p.title, description: c.desc, url, image: `https://ammaarrehman.com/img/env/${og.img}`, codeRepository: `https://github.com/ammaarrehman/${c.code}`, author: { "@type": "Person", name: "Ammaar Rehman", url: "https://ammaarrehman.com/" } })}
  </script>
`;
  return `${head({ title: `${c.title} · ammaar rehman`, desc: c.desc, path: `/work/${p.slug}/`, og, type: "article", extra: ld })}
<body class="case">
  <a class="skip" href="#main">Skip to content</a>
${room}
${rail({ home: false })}
  <main id="main" tabindex="-1">
    <article class="panel case-page" aria-labelledby="case-h">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="/#projects">${back} Work</a><span class="path">${p.path}</span></nav>
      <header class="case-head">
        <p class="kicker wmeta"><span>${p.n}</span><span>${p.kind}${p.status ? ` · ${strip(p.status).replace(/^DONE\s*/, "Done, ").replace(" / ", ", ")}` : ""}</span><span>${p.year}</span></p>
        <h1 id="case-h">${p.title}</h1>
        <p class="lede">${lead}</p>
        ${primaryLinks ? `<p class="case-links">${links(primaryLinks).replace(/\n\s+/g, "")}</p>` : ""}
      </header>
      ${c.lead ? fig(c.lead.fig, true) : demo(d, " case-demo")}
      <div class="case-body">
        ${body}
        <section class="stack" aria-labelledby="st-h"><h2 class="label" id="st-h">Stack</h2><ul>${p.stack.map((s) => `<li>${s}</li>`).join("")}</ul></section>
      </div>
      <nav class="pn" aria-label="More work">
        <a href="/work/${prev.slug}/" rel="prev"><span class="lbl">${back} Previous</span><span class="t">${prev.title}</span></a>
        <a href="/work/${next.slug}/" rel="next"><span class="lbl">Next ${arrow}</span><span class="t">${next.title}</span></a>
      </nav>
    </article>
    <footer class="foot"><span>ammaar rehman / <span data-year>${YEAR}</span></span><a href="/terminal">The original terminal</a><a href="/#projects">All work</a></footer>
  </main>
${scripts()}
</body>
</html>
`;
}

// ---------- the 404 page: served for any missing path, so every URL in it is absolute. Its words are the release 404's ----------
const lost = `${head({ title: "404 · ammaar rehman", desc: "Nothing on this page.", path: "/404", noindex: true })}
<body class="case lost">
  <a class="skip" href="#main">Skip to content</a>
${room}
${rail({ home: false })}
  <main id="main" tabindex="-1">
    <article class="panel case-page lost-page" aria-labelledby="lost-h">
      <header class="case-head">
        <p class="kicker"><span class="n">404</span>Not found</p>
        <h1 id="lost-h">Nothing on this page.</h1>
        <p class="lede">pi looked everywhere on the island. The link may be old, or the page moved.</p>
        <p class="case-links"><a href="/">Home ${arrow}</a><a href="/#projects">Work ${arrow}</a><a href="/#contact">Contact ${arrow}</a><a href="/terminal">The terminal ${arrow}</a></p>
      </header>
    </article>
  </main>
${scripts()}
</body>
</html>
`;

// ---------- the island's stylesheet: the release's own rules, lifted out of css/styles.css ----------
// The terminal page keeps css/styles.css as it was. The home page has no styles.css, so the island's block is
// copied here word for word, with the variables and resets it relied on scoped to the island alone.
const CSS = readFileSync(join(ROOT, "css/styles.css"), "utf8");
const islandStart = CSS.indexOf("/* ── pi's ISLAND"), islandEnd = CSS.indexOf("/* ── REVEAL ──");
if (islandStart < 0 || islandEnd < islandStart) throw new Error("release css changed: the island block");
const fontFaces = CSS.split("\n").filter((l) => /^@font-face \{ font-family:'(Cascadia Mono|Geist)'/.test(l)).join("\n");
const islandCss = `/* island: pi's island's own look on the Environment pages. GENERATED by tools/env/pages.mjs from css/styles.css
   (the release stylesheet, which the terminal page still uses). Edit the release rules there, then run the script. */
${fontFaces}
.world, canvas.warp { --mono:'Cascadia Mono', ui-monospace, Menlo, monospace; --sans:'Geist', system-ui, -apple-system, 'Segoe UI', sans-serif; --ease:cubic-bezier(.2,.7,.2,1); }
.world { font-family:var(--mono); font-size:14px; line-height:1.7; color:#9e9e9e; -webkit-font-smoothing:antialiased; }
.world *, .world *::before, .world *::after { box-sizing:border-box; margin:0; padding:0; }
.world { --t1:#efefef; --accent:#f454a6; } html.light .world { --t1:#161616; --accent:#b3206f; }
.world a { color:var(--t1); text-decoration:none; }
.world :focus-visible { outline:1px dashed var(--accent); outline-offset:3px; border-radius:0; }
${CSS.slice(islandStart, islandEnd).trim()}
@media (prefers-reduced-motion: reduce) {
  .w-more { animation:none; }
  .w-term, .w-toast-in { animation:none; }
}
@media print { .world, .warp { display:none !important; } }
`;

// ---------- write or compare ----------
const out = [["index.html", home], ["404.html", lost], ["css/island.css", islandCss], ...PROJECTS.map((p, i) => [`work/${p.slug}/index.html`, page(p, i)])];
let stale = 0;
for (const [f, source] of out) {
  const html = source.replace(/[ \t]+$/gm, "");
  if (/—/.test(html.replace(/<svg[\s\S]*?<\/svg>/g, ""))) throw new Error(f + ": an em dash would ship");
  const full = join(ROOT, f);
  if (CHECK) { if (!existsSync(full) || readFileSync(full, "utf8") !== html) { console.log("out of date:", f); stale++; } continue; }
  mkdirSync(dirname(full), { recursive: true }); writeFileSync(full, html); console.log("wrote", f, html.length, "bytes");
}
if (CHECK) { console.log(stale ? `${stale} page(s) out of date: run node tools/env/pages.mjs` : "pages are current"); process.exit(stale ? 1 : 0); }
export { PROJECTS, EDITS };
