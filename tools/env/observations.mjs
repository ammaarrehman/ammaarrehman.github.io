// Add probes to browser responses only. Exercise the actual renderer, simulation and Web Audio nodes.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const base=process.env.BASE || "http://127.0.0.1:8142";
const b=await chromium.launch();
try {
  const p=await b.newPage({viewport:{width:1240,height:780}});
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  await p.addInitScript(()=>{sessionStorage.booted="1"; window.obs={lava:new Set(),loops:{},calls:[],shadow:0,zap:0,gate:0,bugs:0};});
  async function watch(file,changes) {
    await p.route("**/js/"+file+".js*", async r=>{
      const response=await r.fetch();
      let body=await response.text();
      for(const [at,add] of changes) {
        assert(body.includes(at),at);
        body=body.replace(at,add+at);
      }
      await r.fulfill({response,body});
    });
  }
  await watch("hands",[
    ["ctx.drawImage(lamp,", "obs.lamp=[mx,my]; "],
    ["ctx.fillText(gl.ch,", "obs.glint=true; "],
    ["if (near > 0)", "obs.gap=bx-ax; "],
    ["ctx.fillRect(sx - 1,", "obs.spark=true; "]
  ]);
  await p.goto(base+"/terminal"); await p.mouse.move(551,313);
  await p.waitForFunction(()=>obs.glint && obs.lamp?.[0]===551);
  const gap=await p.evaluate(()=>obs.gap);
  await p.evaluate(()=>scrollTo({top:document.body.scrollHeight,behavior:"instant"}));
  await p.waitForFunction(start=>obs.spark && obs.gap<start,gap);
  console.log("hands",gap,await p.evaluate(()=>[obs.gap,obs.lamp,obs.glint,obs.spark]));
  await watch("audio",[
    ["out.gain.setTargetAtTime(Math.max(0, p.vol)","obs.loops[name]=p.vol; if (p.vol !== undefined) "]
  ]);
  await watch("world",[
    ["var s = SPR.gate,","obs.gate++; "],
    ["ctx.fillRect(X + 2 + ((hash(tx,","obs.zap++; "],
    ["ctx.fillRect((fx - camX) * E,","obs.bugs++; "],
    ["ctx.ellipse(ptero.x,","obs.shadow++; "],
    ["ctx.fillRect(ox + p[0], oy + p[1],","if(i===0) obs.lava.add(ctx.fillStyle); "],
    ["SND.sfx(name, o);","obs.calls.push([name,o.vol]); "],
    ["if (DEBUG) window.__island = ", "window.inspectIsland=()=>({bots,drones,trex,ZONES,sky,quake,lights,ptero,smoke,volc,VX,VY,flashGate,shakeBy,readSky,enterRoom,exitRoom,startRift,rift,car,toggleCar,updateSound,nyNow,room,GATE,camX,camY,sfx}); "]
  ]);
  await p.goto(base+"/?scene=still&debug=1&step=1&seed=6#island");
  await p.waitForSelector("#world.show");
  await p.evaluate(()=>__island.step(170));
  await p.focus(".w-cv"); await p.keyboard.press("ArrowRight");
  if (!await p.evaluate(()=>Sound.on())) await p.click(".w-sound");
  await p.waitForFunction(()=>Sound.ready());
  const result=await p.evaluate(()=>{
    const a=__island, w=inspectIsland, c=w(), seen=new Set();
    const pass=(key,val)=>{if(val) seen.add(key);};
    const step=n=>a.step(n);
    step(2);
    const {h}=c.nyNow(), clock=new Intl.DateTimeFormat("en-GB",{timeZone:"America/New_York",hour:"2-digit",minute:"2-digit"}).format(new Date()).split(":").map(Number);
    pass("clock",Math.abs(h-clock[0]-clock[1]/60)<0.02);
    a.terminal(true); a.term("time 0"); a.terminal(false);
    c.readSky(); step(2);
    pass("night",c.sky.dark>.9 && a.getSave().secrets.includes("night") && w().lights.length);
    a.teleport(c.bots[0].x,c.bots[0].y); step(2);
    pass("dialogue",c.bots.some(b=>b.bark));
    const z=c.ZONES["trex-roar"], choices=[];
    for(let x=Math.ceil(z[0]);x<z[2];x++) for(let y=Math.ceil(z[1]);y<z[3];y++) {
      const dx=x*16+8,dy=y*16+8;
      if(a.tile(x,y).walkable) choices.push({dx,dy,d:Math.hypot(dx-c.trex.x,dy-c.trex.y)});
    }
    const q=choices.sort((a,b)=>a.d-b.d)[0];
    a.teleport(q.dx,q.dy); step(2);
    pass("roar",c.trex.roar>0 && w().quake>0 && a.getSave().secrets.includes("roar"));
    pass("impact",c.shakeBy(4)>0 && [1,2,3,4,5].filter(()=>c.flashGate()).length===3);
    a.fireEvent("ptero"); step(2); const x=c.ptero.x; step(30);
    pass("flight",x!==c.ptero.x && obs.shadow);
    const drones=new Set(),cargo=new Set();
    for(let i=0;i<160;i++) {
      step(30);
      for(const b of c.bots) {
        if(b.work>0) seen.add(b.kind);
        if(b===c.bots[0]) cargo.add([b.leg,!!b.carry].join());
      }
      drones.add(c.drones[0].state);
    }
    pass("delivery",["out","drop","home","land","rest"].every(s=>drones.has(s)));
    pass("cargo",[...cargo].some(s=>s.includes("true")) && [...cargo].some(s=>s.includes("false")));
    pass("fence",obs.zap); pass("fireflies",obs.bugs); pass("gate",obs.gate);
    a.terminal(true); a.term("time 12"); a.terminal(false); step(2);
    pass("day",c.sky.dark===0 && c.sky.set>12 && c.sky.rise<12);
    a.teleport(c.VX,c.VY+40);
    for(let i=0;i<30;i++) step(15);
    pass("lava",obs.lava.size>1 && w().smoke.length);
    pass("volcano",obs.loops.rumble>0);
    const n=obs.calls.length;
    c.sfx("roar",w().camX+10,w().camY+10);
    c.sfx("roar",w().camX+900,w().camY+900);
    pass("distance",obs.calls.length===n+1);
    a.teleport(c.car.x,c.car.y); c.toggleCar(); c.updateSound(1/60);
    pass("engine",obs.loops.engine>0);
    c.enterRoom("depot"); c.updateSound(1/60);
    pass("room",Object.values(obs.loops).every(v=>!v) && w().room.items.some(i=>i.kind==="charger") && w().room.items.some(i=>i.kind==="bench2"));
    c.exitRoom(); c.startRift(); step(300);
    pass("battle",obs.loops.aura>0 && obs.loops.waves===0 && w().rift.orbs.some(o=>o.name==="fog"));
    return {seen:[...seen],drones:[...drones],cargo:[...cargo],lava:obs.lava.size,bugs:obs.bugs,zap:obs.zap,shadow:obs.shadow,dist:q.d,stats:Sound.stats(),loops:obs.loops};
  });
  console.log(JSON.stringify(result));
  assert.deepEqual(errors,[]);
  const expected="clock night dialogue roar impact flight welder gardener delivery cargo fence fireflies gate day lava volcano distance engine room battle".split(" ");
  assert.deepEqual(expected.filter(key=>!result.seen.includes(key)),[]);
} finally { await b.close(); }
