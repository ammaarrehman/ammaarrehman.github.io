// Deterministic replay of the audit's pending and rejected script cases.
import vm from "node:vm";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = name => readFileSync(new URL("../../js/" + name + ".js",import.meta.url),"utf8");
const shell = read("env/shell"), island = read("env/island");
const flight = shell.slice(shell.indexOf("var going = false"),shell.indexOf("window.enterDoor = enter;"));
const tick = () => new Promise(resolve => setImmediate(resolve));
for (const scene of ["live","still","terminal"]) {
  for (const initial of ["error","pending"]) {
    const classes = new Set(), timers = new Set(), messages = [], hint = {};
    const door = { isConnected:true, closest:()=>null, addEventListener(name,f){this[name]=f;},
      setAttribute(){this.busy=true;}, removeAttribute(){this.busy=false;} };
    const html = { classList:{contains:k=>classes.has(k),add:k=>classes.add(k),remove:k=>classes.delete(k)} };
    let mode = initial, entered = 0, focus, pending, late;
    const body = { appendChild(el) {
      if (el.src.includes("world.js")) {
        pending = el; late = el.onload;
        if (mode === "pending") return;
        if (mode === "error") return el.onerror();
        c.islandEnter = () => entered++;
      }
      el.onload();
    }};
    const c = { document:{body,activeElement:door,documentElement:html,getElementById:()=>({}),
      querySelector:q=>q===".orb-hint"?hint:scene==="terminal"?door:null, querySelectorAll:()=>[door],
      createElement:()=>({dataset:{},remove(){this.removed=true;}}) },
      body, html, refreshMedia(){}, focus:el=>{focus=el;}, room:scene==="live"?{enter(){},reset(){}}:null,
      REDUCED:false,scrollY:0,innerHeight:900,veil:{classList:{add(){}}},location:{hash:""},
      performance:{now:()=>0},addEventListener(){},setTimeout(f,ms){timers.add(f);return f;},
      clearTimeout:f=>timers.delete(f), ENV_SAY:x=>messages.push(x) };
    c.window=c;
    const start = () => scene==="terminal"?door.click():c.enter("island");
    vm.runInNewContext(island+"\n"+flight,c);
    start(); await tick();
    if (initial==="pending") {
      assert.equal(timers.size,1);
      for (const f of [...timers]) f();
      await tick();
      assert(pending.removed);
      vm.runInNewContext(read("world"), {document:{currentScript:pending}});
      late(); await tick();
    }
    assert(!c.going && !classes.has("entering") && !door.busy && messages.length===1 && !entered);
    if (scene!=="terminal") assert.equal(focus,door);
    else assert.match(hint.textContent,/try again/);
    mode="good"; start(); await tick();
    for (const f of [...timers]) f();
    assert.equal(entered,1);
    console.log("PASS",scene,initial,"reset, retry and single entry");
  }
}
