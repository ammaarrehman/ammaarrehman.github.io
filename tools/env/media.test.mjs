// Controlled event sequences complement browser request, playback and decoder probes.
import { readFileSync } from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
const shell = readFileSync(new URL("../../js/env/shell.js", import.meta.url), "utf8");
const code = shell.slice(shell.indexOf("var players ="), shell.indexOf("if (!HOME) return; // project"));
function events() {
  const handlers = {};
  return { addEventListener(name, fn) { (handlers[name] ||= []).push(fn); },
    fire(name) { for (const fn of handlers[name] || []) fn(); } };
}
function player(reduced = false) {
  const button = { ...events(), firstChild: {}, getAttribute: () => "Pause the demo",
    setAttribute(k, v) { this[k] = v; }, removeAttribute(k) { delete this[k]; } };
  const sources = [0,1].map(() => ({ ...events(), remove() { this.removed = true; } }));
  let intersection, mutation;
  const video = { ...events(), paused: true, closest: () => ({ querySelector: () => button }),
    removeAttribute() {}, NETWORK_LOADING: 2, networkState: 1, currentTime: 0, loads: 0, plays: 0,
    appendChild(src) { src.removed = false; }, load() { this.loads++; this.currentTime = 0; },
    play() { this.plays++; this.paused = false; this.fire("play"); return Promise.resolve(); },
    pause() { this.paused = true; this.fire("pause"); } };
  const flags = new Set(), document = events(), motion = events(), page = events(), setPop = { hidden: true };
  const context = { ...page, going: false, html: { classList: { contains: key => flags.has(key) } }, main: {}, setPop, document,
    motion, REDUCED: reduced, window: { IntersectionObserver: true }, $$: s => s === "source" ? sources : [video],
    say: msg => { button.message = msg; },
    MutationObserver: class { constructor(fn) { mutation = fn; } observe() {} },
    IntersectionObserver: class { constructor(fn) { intersection = fn; } observe() {} } };
  vm.runInNewContext(code, context);
  return { video, button, document, setPop, sources, flags, page, motion, mutation,
    see: (...ratios) => intersection(ratios.map(q => ({ target: video, isIntersecting: q > 0, intersectionRatio: q }))) };
}
const { video, button, document, setPop, sources, flags, page, motion, mutation, see } = player();
see(.01); see(.349); assert.equal(video.plays, 0);
see(.35); assert(!video.paused);
see(1, .25); assert(video.paused);
see(.8);
for (const overlay of ["in-world","menu-open","entering"]) {
  flags.add(overlay); mutation(); assert(video.paused);
  flags.delete(overlay); mutation(); assert(!video.paused);
}
setPop.hidden = false; mutation(); assert(video.paused);
setPop.hidden = true; mutation(); assert(!video.paused);
document.fire("island:opening"); assert(video.paused);
document.fire("island:closed"); assert(!video.paused);
page.fire("pageswap"); assert(video.paused);
flags.add("revealing"); page.fire("pageshow"); assert(video.paused);
flags.delete("revealing"); mutation(); assert(!video.paused);
video.networkState = 2; video.currentTime = 2.25;
document.hidden = true; document.fire("visibilitychange");
assert(video.paused && video.loads === 1 && sources.every(s => s.removed));
document.hidden = false; document.fire("visibilitychange"); video.fire("loadedmetadata");
assert(!video.paused && video.currentTime === 2.25 && sources.every(s => !s.removed));
button.fire("click"); see(0); see(.9); page.fire("pagehide"); page.fire("pageshow");
assert(video.paused); button.fire("click"); assert(!video.paused);
motion.matches = true; motion.fire("change"); assert(video.paused);
const calm = player(true); calm.see(1); assert(calm.video.paused);
calm.button.fire("click"); assert(!calm.video.paused);
const exhausted = player();
exhausted.video.play = () => new Promise(() => {});
exhausted.see(.5);
exhausted.sources[0].fire("error");
assert(!exhausted.button.message);
exhausted.sources[1].fire("error");
assert(exhausted.button.message && exhausted.button["aria-disabled"] === "true");
const blocked = player();
blocked.video.play = () => Promise.reject({ name: "NotAllowedError" });
blocked.see(1); await new Promise(resolve => setImmediate(resolve));
assert.equal(blocked.button["aria-label"], "Play the demo");
blocked.video.play = () => Promise.reject({ name: "NotSupportedError" });
blocked.button.fire("click"); await new Promise(resolve => setImmediate(resolve));
assert(blocked.button.message && blocked.button["aria-disabled"] === "true");
console.log("PASS threshold, overlays, stream cancellation and resume, pause, motion and failures");
