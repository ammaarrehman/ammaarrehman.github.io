const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm'),hash=f=>require('node:crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex'),read=f=>fs.readFileSync(f,'utf8')
const files=read('tools/public-files.txt').trim().split(/\s+/),html=files.filter(x=>x.endsWith('.html'))
assert.equal(html.length,8)
for(let n of files){assert.equal(hash(n),hash('.deploy/'+n),n);assert(!/^(?:docs|tools|collection|concepts|exploration|art|resume)\/|\.md$|\.env$/.test(n))}
console.log(files.length,'package files match source')
// trading-lab: the provable claim is rules before results, and two experiments ran more than once
for(const n of files.filter(x=>/\.(html|js)$/.test(x)))assert(!/git before any data|on a single run|CI self-tests/.test(read(n)),n+' has the old trading-lab wording')
const home=read('index.html'),term=read('terminal.html'),s=read('js/env/shell.js')
let site='https://ammaarrehman.com/',pages=[]
for(const n of html){
const body=read(n),path=n==='terminal.html'?'':n.replace('index.html','')
if(n!=='terminal.html'){
  const style=body.indexOf('href="/css/env.css?')
  assert(style>=0 && style<body.indexOf('<script src='),n+' must load the transition stylesheet before blocking scripts')
}
const og=n.startsWith('work/')?'img/env/og-'+n.split('/')[1]+'.jpg':'img/env/og.jpg'
assert(body.includes('property="og:image" content="'+site+og+'"') && files.includes(og),n+' sharing image')
if(n==='404.html')assert(body.includes('name="robots" content="noindex"'))
else{assert(body.includes('rel="canonical" href="'+site+path+'"'));assert(body.includes('property="og:url" content="'+site+path+'"'));if(n!=='terminal.html')pages.push(site+path)}
for(let x of body.matchAll(/target="_blank"[^>]*>/g))if(!x[0].includes('noopener'))console.log('review target',n,x[0])
if(n.startsWith('work/')){
let slug=n.split('/')[1],id=slug==='trading-lab'?'trading':slug
let row=home.split('<article class="work" id="'+id+'"')[1].split('</article>')[0]
assert.equal(row.split('href="/'+path+'"').length-1,2)
let media=body.match(/<video .*?<\/video>/g);assert.equal(media.length,1);assert(row.includes(media[0]))
assert(/muted loop playsinline controls preload="none"/.test(media[0]))
assert(/width="1280" height="800" aria-label=".{40}/.test(media[0]))
let src=[...media[0].matchAll(/(?:poster|src)="\/(.*?)"/g)].map(m=>m[1]);assert.equal(src.length,3);assert(src.every(f=>files.includes(f)))
assert(/<img [^>]*loading="lazy"[^>]*alt="[^"]+"/.test(body))
for(const rel of ['prev','next'])assert(body.includes('rel="'+rel+'"'))
assert(body.includes('/#projects'))
console.log('PASS',slug,'home, case, labels, direct links, media, lazy screenshot, back, prev, next',src.map(f=>fs.statSync(f).size))
}}
assert.deepEqual([...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(x=>x[1]).sort(),pages.sort());console.log('PASS metadata, 6 sitemap entries, 404')
for(const n of ['index.html','terminal.html','js/world.js']){
let t=read(n);for(const re of [/Spring 2027/,/scheduled/i,/January 2027/,/December 2028/,/Selected December 11, 2026/,n==='index.html'?/Conferral<\/dt><dd>Pending verification.*Final GPA<\/dt><dd>Pending verification/:/conferral and final GPA.*pending/i])assert(re.test(t))
}
const paths=[...home.split('<ul class="arc">')[1].split('</ul>')[0].matchAll(/data-repo="(.*?)"/g)].map(m=>m[1]);assert.equal(paths.length,6)
let env={window:{},document:{documentElement:{classList:{add(){}}}}};vm.runInNewContext(read("js/head.js"),env)
for(let p of paths){assert(term.includes('data-repo="'+p+'"'));assert(env.window.SITE.hostUrl(p).startsWith('https://github.com/'))}
env.window.SITE.CODE_HOST=null;assert(paths.every(p=>env.window.SITE.hostUrl(p)===null));console.log('PASS chronology, 6 archive rows, repository switches')
const email=home.match(/data-copy="(.*?)"/)[1];assert(home.includes('href="mailto:'+email+'"'))
for(let ok of [true,false]){
let handler,spoken,button={addEventListener:(e,f)=>handler=f,getAttribute:()=>email}
vm.runInNewContext(s.slice(s.indexOf('$$(".copy")'),s.indexOf('/* ---------- the room ----------')),{navigator:{clipboard:{writeText:x=>({then:(a,b)=>{assert(x===email);ok?a():b()}})}},$$:()=>[button],setTimeout(){},say:m=>spoken=m})
handler();assert(ok?spoken.includes('copied'):spoken.includes(email))
}
console.log('PASS mail link and simulated clipboard success and denial')
