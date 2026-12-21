import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import { publicFiles } from "../public-files.mjs";
import { readFileSync } from "node:fs";
const base = process.env.BASE || "http://127.0.0.1:8142";
for (const file of ["terminal.html","index.html","js/world.js"]) {
  const s = readFileSync(new URL("../../"+file,import.meta.url),"utf8");
  // the home page says it in Education's rows; the terminal and the island in a sentence
  const pending = file === "index.html" ? /<dt>Conferral<\/dt><dd>Pending verification<\/dd>[\s\S]*?<dt>Final GPA<\/dt><dd>Pending verification<\/dd>/ : /conferral and final GPA.*pending/i;
  for (const rx of [/Spring 2027/,/scheduled/i,/January 2027/,/December 2028/,/Selected December 11, 2026/,pending]) assert.match(s,rx,file+" "+rx);
  assert.doesNotMatch(s,/\bincoming (student|researcher)|runs from January 2027|from January 2027/i);
}
for (const engine of [chromium, webkit]) {
  const b = await engine.launch();
  try {
    for (const host of [true,false]) {
      const p = await b.newPage({reducedMotion:"reduce"});
      if (!host) await p.route("**/js/head.js*",async r=>{
        const response=await r.fetch();
        await r.fulfill({response,body:(await response.text()).replace(/CODE_HOST: \{[^}]+\}/,"CODE_HOST: null")});
      });
      for (const n of publicFiles().filter(f=>f.endsWith(".html"))) {
        await p.goto(base+"/"+n+"?scene=still");
        const count=await p.locator('a[href^="https://github.com/ammaarrehman"]').count();
        assert.equal(count>0,host && (n!=="404.html" || !!await p.locator("[data-repo]").count()),n+" "+host+" "+count);
      }
      console.log(engine.name(),"8 pages, host",host);
      await p.close();
    }
  } finally { await b.close(); }
}
