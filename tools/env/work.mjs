/* Run from the site root against its loopback preview. No production access. */
import assert from 'node:assert/strict';
import * as pw from 'playwright';
import { lifecycle } from './lifecycle.mjs';
import { recovery } from './recovery.mjs';
const BASE=process.env.BASE||'http://127.0.0.1:8146'
assert(['localhost','127.0.0.1'].includes(new URL(BASE).hostname))
const slugs=['oathx','homelab','aws','triage','trading-lab']
const errors=[]
async function audit(name){
 const b=await pw[name].launch(name==='chromium'?{args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']}:{})
 async function test(label,fn,options={}){
 const p=await b.newPage({viewport:{width:1440,height:900},...options});p.setDefaultTimeout(30000)
 const uncaught=[];p.on('pageerror',e=>uncaught.push(e.message))
 const hidden=v=>p.evaluate(v=>{Object.defineProperty(document,'hidden',{configurable:true,value:v});document.dispatchEvent(new Event('visibilitychange'))},v)
 try{await fn(p,hidden);assert.deepEqual(uncaught,[]);console.log('PASS',name,label)}catch(e){console.error('FAIL',name,label,e.message);errors.push(label)}finally{await p.close()}
 }
 try{
 await test('keyboard, history, responsive Work and no modal',async p=>{
 await p.goto(BASE+'/?scene=still');await p.locator('.rail [data-work]').press('Enter')
 await p.waitForURL(/#projects$/);assert.equal(await p.locator('article.work .wgo').count(),5)
 assert.equal(await p.locator('#workview,.stage').count(),0)
 // On macOS WebKit, Option-Tab includes links in keyboard navigation.
 await p.keyboard.press(name==='webkit' && process.platform==='darwin' ? 'Alt+Tab' : 'Tab')
 assert(await p.evaluate(()=>document.activeElement.matches('#projects .windex a[href="#oathx"]')))
 await p.goBack();await p.goForward();await p.waitForURL(/#projects$/)
 for(const width of [320,390,820,900,901,1024,1440]){
 await p.setViewportSize({width,height:844})
 if(width<=900){await p.locator('.menu-btn').press('Enter');await p.locator('.set-btn').press('Enter');await p.keyboard.press('Escape');assert(await p.locator('.set-btn').evaluate(x=>x===document.activeElement));await p.keyboard.press('Escape');assert(await p.locator('.menu-btn').evaluate(x=>x===document.activeElement))}
 assert(await p.evaluate(()=>!document.querySelector('main').inert&&document.documentElement.scrollWidth<=innerWidth+1))
 }
 await p.goto(BASE+'/?scene=still#work');await p.waitForURL(/#projects$/)
 },{reducedMotion:'reduce'})
 await test('cold start, 1% intersection, pause under overlays',async(p,hidden)=>{
 const requests=[];p.on('request',r=>{if(/\.(webm|mp4)(\?|$)/.test(r.url()))requests.push(r.url())})
 await p.goto(BASE+'/?scene=still');await p.waitForTimeout(1200);assert.deepEqual(requests,[])
 const v=p.locator('#oathx video')
 await v.evaluate(x=>scrollBy({top:x.getBoundingClientRect().top-innerHeight+x.clientHeight*.01,behavior:'instant'}))
 await p.waitForTimeout(800);assert.equal(requests.length,0,'stream fetched below threshold')
 await v.evaluate(x=>scrollBy({top:x.clientHeight*.39,behavior:'instant'}))
 await p.waitForFunction(()=>document.querySelector('#oathx video').currentTime>0)
 assert(requests.length>0 && requests.every(r=>r.includes('/oathx.')))
 await p.click('.set-btn')
 await p.waitForFunction(()=>document.querySelector('#oathx video').paused)
 await p.keyboard.press('Escape')
 await p.waitForFunction(()=>!document.querySelector('#oathx video').paused)
 })
 await test('only one eligible Work demo loads and advances',async p=>{
   const requests=[]
   p.on('request',r=>{if(/\.(webm|mp4)(\?|$)/.test(r.url()))requests.push(r.url())})
   await p.goto(BASE+'/?scene=still')
   const center=id=>p.locator('#'+id+' video').evaluate(v=>v.scrollIntoView({block:'center',behavior:'instant'}))
   const playing=id=>p.waitForFunction(id=>{
     const active=Array.from(document.querySelectorAll('video')).filter(v=>!v.paused)
     return active.length===1 && active[0].closest('article').id===id && active[0].currentTime>0
   },id)
   // WebKit can report queued frames in totalVideoFrames seconds after pause.
   // Count frames handed to the compositor and check the media clock separately.
   await p.locator('video').evaluateAll(list=>list.forEach(v=>{
     v.presented=0
     v.requestVideoFrameCallback?.(function count(){v.presented++;v.requestVideoFrameCallback(count)})
   }))
   const snapshot=()=>p.locator('video').evaluateAll(list=>list.map(v=>[v.paused,v.currentTime,v.presented,v.webkitDecodedFrameCount]))
   await center('homelab')
   await playing('homelab')
   assert(requests.length && requests.every(url=>url.includes('/homelab-ha-dns.')),requests.join(', '))
   // OathX's button is visible above the centered row. Explicit Play takes over.
   await p.locator('#oathx .wplay').press('Enter')
   await playing('oathx')
   await p.waitForTimeout(400)
   const first=await snapshot()
   await p.waitForTimeout(800)
   const next=await snapshot()
   assert(next[0][1]>first[0][1])
   assert.deepEqual(first.slice(1),next.slice(1))
   await p.click('.set-btn')
   await p.waitForTimeout(400)
   const paused=await snapshot()
   assert(paused.every(v=>v[0]))
   await p.waitForTimeout(600)
   assert.deepEqual(await snapshot(),paused)
   await p.keyboard.press('Escape')
   await playing('oathx')
   await center('trading')
   await playing('trading')
   await center('homelab')
   await playing('homelab')
 })
 await test('skipping Work does not start downloads',async p=>{
   const requests=[]
   p.on('request',r=>{if(/\.(webm|mp4)(\?|$)/.test(r.url()))requests.push(r.url())})
   await p.goto(BASE+'/?scene=still')
   await p.evaluate(()=>document.querySelector('#contact').scrollIntoView({behavior:'smooth'}))
   await p.waitForFunction(()=>document.querySelector('#contact').getBoundingClientRect().top<innerHeight)
   await p.waitForTimeout(500)
   assert.deepEqual(requests,[])
 })
 await test('demos suspend during island loading and recover on failure',async p=>{
   let release
   const hold=new Promise(resolve=>{release=resolve})
   await p.route('**/js/world.js*',async r=>{await hold;await r.abort()})
   await p.goto(BASE+'/?scene=still#oathx')
   const playing=()=>p.waitForFunction(()=>!document.querySelector('#oathx video').paused && document.querySelector('#oathx video').currentTime>0)
   await playing()
   try{
     await p.locator('.rail [data-door=island]').press('Enter')
     await p.waitForSelector('.rail [data-door=island][aria-busy=true]')
     assert(await p.locator('video').evaluateAll(list=>list.every(v=>v.paused)))
   }finally{release()}
   await playing()
 })
 for(const kind of ['island','menu'])await test('suspension under '+kind,async p=>{
 await p.goto(BASE+'/?scene=still#oathx')
 await p.waitForFunction(()=>document.querySelector('#oathx video').currentTime>0)
 if(kind==='menu')await p.click('.menu-btn')
 else {await p.click('.rail [data-door=island]');await p.waitForSelector('#world.show')}
 await p.waitForTimeout(600);assert(await p.locator('#oathx video').evaluate(v=>v.paused))
 await p.click(kind==='menu'?'.menu-btn':'.w-exit')
 await p.waitForFunction(()=>!document.querySelector('#oathx video').paused)
 },{viewport:{width:kind==='menu'?390:1440,height:844}})
 for(const slug of slugs)await test('case '+slug,async(p,hidden)=>{
 const url=BASE+'/work/'+slug+'/'
 await p.goto(url);await p.reload();const v=p.locator('video');await v.scrollIntoViewIfNeeded()
 await p.waitForFunction(()=>document.querySelector('video').currentTime>0)
 await hidden(true);await p.waitForTimeout(300);assert(await v.evaluate(x=>x.paused))
 await hidden(false);await p.waitForFunction(()=>!document.querySelector('video').paused)
 await p.locator('.wplay').press('Enter');await hidden(true);await hidden(false)
 assert(await v.evaluate(x=>x.paused));await p.locator('.wplay').press('Enter')
 await p.evaluate(()=>scrollTo({top:document.body.scrollHeight,behavior:'instant'}));await p.waitForTimeout(600)
 if(await v.evaluate(x=>x.getBoundingClientRect().bottom<0))assert(await v.evaluate(x=>x.paused))
 })
 await test('reduced motion, all rows, explicit play',async p=>{
 await p.goto(BASE+'/');assert.equal(await p.locator('html').getAttribute('data-scene'),'still')
 for(const v of await p.locator('article.work video').all()){await v.scrollIntoViewIfNeeded();await p.waitForTimeout(300);assert(await v.evaluate(x=>x.paused&&x.currentTime===0))}
 await p.locator('.wplay').last().press('Enter');await p.waitForFunction(()=>document.querySelector('#trading video').currentTime>0)
 },{reducedMotion:'reduce'})
 await test('blocked streams retain navigation and communicate failure',async p=>{
 await p.route(/\.(mp4|webm)(\?|$)/,r=>r.abort());await p.goto(BASE+'/?scene=still#oathx')
 await p.waitForTimeout(1500);assert.equal(await p.locator('article.work .wgo').count(),5)
 await p.locator('#oathx .wgo').press('Enter');await p.waitForURL(/work\/oathx\//)
 await p.locator("video").scrollIntoViewIfNeeded()
 await p.waitForSelector('.wplay[aria-disabled=true]')
 assert.equal(await p.locator('.wplay').textContent(), 'Unavailable')
 })
 await test('blocked room leaves Still and keyboard links',async p=>{
 await p.route('**/js/env/room.js*',r=>r.abort());await p.goto(BASE+'/?scene=live')
 await p.waitForSelector('html[data-scene=still]');await p.locator('.rail [data-work]').press('Enter');await p.waitForURL(/#projects$/)
 })
 for (const [width,height] of [[390,844],[820,1180],[1440,900]]) {
   await test('responsive preview and case links at '+width,async p=>{
     for(const theme of ['night','day']) {
       await p.goto(BASE+'/?scene=still&time='+theme+'&rain=on')
       await p.evaluate(()=>document.fonts.ready.then(()=>true))
       await p.waitForTimeout(800)
       await p.screenshot({path:name+'-'+width+'-'+theme+'.png'})
     }
     for (const slug of slugs) {
       const link=p.locator('article.work .wgo[href="/work/'+slug+'/"]')
       await link.scrollIntoViewIfNeeded()
       await p.waitForTimeout(500)
       await p.screenshot({path:name+'-'+width+'-'+slug+'-row.png'})
       await link.press('Enter')
       await p.waitForURL(BASE+'/work/'+slug+'/')
       await p.evaluate(()=>document.fonts.ready.then(()=>true))
       await p.waitForTimeout(500)
       assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
       await p.screenshot({path:name+'-'+width+'-'+slug+'.png',fullPage:true})
       await p.goBack()
     }
   },{viewport:{width,height},reducedMotion:'reduce'})
 }
 await recovery(test,BASE)
 await lifecycle(test,BASE)
 }finally{await b.close()}
}
for(const name of (process.env.ENGINES || "chromium,firefox,webkit").split(",")){
 try { await audit(name) }
 catch(e){console.error("BLOCKED",name,e.message);errors.push(name)}
}
if(errors.length)process.exitCode=1
