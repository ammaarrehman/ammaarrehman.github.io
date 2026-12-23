// The room: Ammaar's own desk and homelab rack, at night or on a quiet day. Everything is modelled in code from his
// photographs of it; there are no downloaded models or textures, and nothing readable from the photographs is here.
// At night the light bar on the monitor throws one warm pool on a black desk with honey-wood edges, the screens and
// the rack's small lights do the rest, and a faint purple wash sits on the wall behind. By day the same dark room has
// a soft window. The frame is rendered in HDR and finished in one pass (a trace of bloom, a neutral tone curve, a
// vignette). The monitor is a door to pi's island, the MacBook to the terminal, the rack to the homelab in Work; the
// light bar (or its dial) and the window are switches. Every one of those is also a plain link or button on the page.
import * as THREE from "../vendor/three/three.module.min.js";
const LINKS = { island: "/#island", terminal: "/terminal" };

const Q = new URLSearchParams(location.search);
const STILL = Q.has("freeze"); // captures only: one fixed moment, no motion
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const TOUCH = matchMedia("(hover: none)").matches;
const html = document.documentElement;
const ARROW = '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>';

function rnd(seed) { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => (s = (s * 16807) % 2147483647, (s - 1) / 2147483646); }
function canvasTex(w, h, draw, srgb = true) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h, c); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function rrect(w, h, r) { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; }
// a box with softened edges: w by h in the shape plane, d deep along z, centred on the origin
function rbox(w, h, d, r = .004, corner = r) {
  const g = new THREE.ExtrudeGeometry(rrect(Math.max(1e-3, w - 2 * r), Math.max(1e-3, h - 2 * r), corner), { depth: Math.max(1e-4, d - 2 * r), bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 2, curveSegments: 5 });
  g.translate(0, 0, -(d - 2 * r) / 2); return g;
}
// the same, lying flat: w across x, d along z, t tall
function slabXZ(w, d, t, r = .004) { const g = rbox(w, d, t, r, r * 1.5); g.rotateX(-Math.PI / 2); return g; }

// many small static parts become one mesh per material, so a detailed object costs a few draws instead of a hundred
function fuse(group) {
  group.updateMatrixWorld(true); const inv = group.matrixWorld.clone().invert(), sets = new Map(), gone = [];
  group.traverse((m) => { if (!m.isMesh || m.isInstancedMesh || m.userData.keep) return; const k = m.material.uuid + (m.castShadow ? 1 : 0); if (!sets.has(k)) sets.set(k, []); sets.get(k).push(m); });
  sets.forEach((ms) => { if (ms.length < 2) return; const P = [], N = [], U = [];
    ms.forEach((m) => { const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); g.applyMatrix4(inv.clone().multiply(m.matrixWorld)); P.push(g.attributes.position.array); N.push(g.attributes.normal.array); U.push(g.attributes.uv.array); g.dispose(); gone.push(m); });
    const cat = (a) => { const o = new Float32Array(a.reduce((s, x) => s + x.length, 0)); let i = 0; a.forEach((x) => { o.set(x, i); i += x.length; }); return o; };
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(cat(P), 3)); g.setAttribute("normal", new THREE.BufferAttribute(cat(N), 3)); g.setAttribute("uv", new THREE.BufferAttribute(cat(U), 2));
    const f = new THREE.Mesh(g, ms[0].material); f.castShadow = ms[0].castShadow; f.receiveShadow = true; Object.assign(f.userData, ms[0].userData); group.add(f); });
  gone.forEach((m) => { m.geometry.dispose(); m.removeFromParent(); });
}
// a 5 by 7 dot-matrix face, for the readouts on the rack's panel
const DOTS = { 0: "0E11131519110E", 1: "040C040404040E", 2: "0E11010204081F", 3: "1F02040201110E", 4: "02060A121F0202", 5: "1F101E0101110E", 6: "0608101E11110E", 7: "1F010204080808", 8: "0E11110E11110E", 9: "0E11110F01020C", r: "0000161910101010", p: "00001E11111E1010", ":": "00040400040400", ".": "000000000C0C00" };

export async function mount(el, valid = () => true, failed = () => {}) {
  await Promise.all([document.fonts.load('500 30px "Geist Mono"'), document.fonts.load('600 30px "Geist Mono"')]).catch(() => {});
  if (!valid()) return null;
  const cv = document.createElement("canvas"); cv.setAttribute("aria-hidden", "true"); el.append(cv);
  const tip = document.createElement("div"); tip.className = "envtip"; tip.setAttribute("aria-hidden", "true"); document.body.append(tip);
  const lifetime = new AbortController();
  let R;
  function release() {
    if (lifetime.signal.aborted) return;
    lifetime.abort();
    cv.remove(); tip.remove(); el.classList.remove("is-live"); el.style.pointerEvents = "";
    html.classList.remove("room-live"); document.body.style.cursor = "";
    window.__envReady = false; window.__envReadyAt = null;
    if (R) {
      try { R.dispose(); } finally { if (!R.getContext().isContextLost()) R.forceContextLoss(); }
    }
  }
  try {
    R = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: "high-performance" });
    return buildRoom(el, cv, tip, R, lifetime.signal, release, failed);
  } catch (err) {
    release();
    throw err;
  }
}

function buildRoom(el, cv, tip, R, signal, release, failed) {
  let CALM = STILL || motion.matches;
  cv.addEventListener("webglcontextlost", failed, { signal });
  R.toneMapping = THREE.NoToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
  const MOBILE = innerWidth < 900 || TOUCH;
  let dprCap = Math.min(devicePixelRatio || 1, MOBILE ? 1.5 : 1.75); if (STILL && Q.has("plate")) dprCap = devicePixelRatio;

  const S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, 1, .03, 40);
  S.fog = new THREE.FogExp2(0x05060a, .06);
  // what polished things reflect: a dark room with one warm strip, a cool window and a low purple glow, not a showroom
  const pm = new THREE.PMREMGenerator(R);
  { const E = new THREE.Scene(), card = (c, k, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); E.add(m); };
    E.add(new THREE.Mesh(new THREE.BoxGeometry(12, 8, 12), new THREE.MeshBasicMaterial({ color: 0x0b0c12, side: THREE.BackSide })));
    card(0xffc890, 9, 4.2, .5, -1.5, 3.2, 3); card(0xbccbe6, 5, 1.8, 2.6, 5, 1.6, -1.2); card(0x7a52c8, 1.6, 4, 1.4, -3.5, -.4, -4); card(0xffe2bd, 1.1, 5, 3, -4.5, 1.5, 3.5);
    S.environment = pm.fromScene(E, .03, .1, 50).texture; S.environmentIntensity = .3; E.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } }); }

  // ---------------- surfaces ----------------
  // grain for roughness and relief: no surface in a real room is the same shine all over
  const grain = (w, h, seed, base, spread, smudges, fine) => { const t = canvasTex(w, h, (g) => { const r = rnd(seed); g.fillStyle = `rgb(${base},${base},${base})`; g.fillRect(0, 0, w, h); g.filter = "blur(14px)";
    for (let i = 0; i < smudges; i++) { const v = r() > .5 ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},${r() * spread})`; g.beginPath(); g.ellipse(r() * w, r() * h, 20 + r() * 130, 10 + r() * 60, r() * 3, 0, 7); g.fill(); }
    g.filter = "none"; const d = g.getImageData(0, 0, w, h); for (let i = 0; i < d.data.length; i += 4) { const v = (r() - .5) * fine; d.data[i] += v; d.data[i + 1] += v; d.data[i + 2] += v; } g.putImageData(d, 0, 0); }, false); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const plaster = grain(1024, 1024, 11, 128, .07, 500, 16); plaster.repeat.set(2.2, 2.2);
  const paint = new THREE.MeshStandardMaterial({ color: 0x3a3b3f, roughness: .94, bumpMap: plaster, bumpScale: .55 }); // warm limewash plaster
  const trim = new THREE.MeshStandardMaterial({ color: 0xb2b5b8, roughness: .5 });
  const topRough = grain(1024, 512, 21, 150, .22, 110, 46);
  const blackTop = new THREE.MeshStandardMaterial({ color: 0x242427, roughness: .78, roughnessMap: topRough, bumpMap: topRough, bumpScale: .1 });
  // natural wood, grain along the length (u): slow growth rings, fine fibre, short dark pores. One field gives the
  // colour, the shine and the relief, so light catches the grain the way it does on an oiled edge
  const noise2 = (seed) => { const r = rnd(seed), T = Float32Array.from({ length: 65536 }, r); return (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const q = (a, b) => T[((b & 255) << 8) | (a & 255)]; return (q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - g) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * g; }; };
  const woodField = (() => { const w = 1024, h = 256, n = noise2(5), f = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = y / h * 8 + n(x * .006, y * .02) * 1.7 + n(x * .02, 40 + y * .05) * .25; const ring = v - Math.floor(v); f[y * w + x] = .2 * (ring * ring) + .5 * n(x * .03, y * .8 + 90) + .3 * n(x * .14, y * 1.9 + 30); } return { w, h, f }; })();
  const woodTex = (px, srgb) => { const t = canvasTex(woodField.w, woodField.h, (g, w, h) => { const d = g.createImageData(w, h), r = rnd(9); for (let i = 0; i < w * h; i++) { px(woodField.f[i], d.data, i * 4); d.data[i * 4 + 3] = 255; } g.putImageData(d, 0, 0); for (let i = 0; i < 700; i++) { g.fillStyle = srgb ? `rgba(58,42,28,${r() * .3})` : `rgba(255,255,255,${r() * .3})`; g.fillRect(r() * w, r() * h, 5 + r() * 18, 1); } }, srgb); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.1, 5); return t; };
  const honeyTex = woodTex((v, d, i) => { const k = Math.min(1, v * 1.15); d[i] = 173 - k * 58; d[i + 1] = 149 - k * 55; d[i + 2] = 121 - k * 49; }, true);
  const honeyRough = woodTex((v, d, i) => { d[i] = d[i + 1] = d[i + 2] = 118 + v * 110; }, false);
  const walnutTex = woodTex((v, d, i) => { const k = Math.min(1, v * 1.2); d[i] = 116 - k * 56; d[i + 1] = 88 - k * 46; d[i + 2] = 66 - k * 38; }, true);
  const walnut = new THREE.MeshPhysicalMaterial({ map: walnutTex, roughness: .62, roughnessMap: honeyRough, bumpMap: honeyRough, bumpScale: -.35, clearcoat: .32, clearcoatRoughness: .3 }); // oiled, a soft sheen
  const honey = new THREE.MeshPhysicalMaterial({ map: honeyTex, roughness: .72, roughnessMap: honeyRough, bumpMap: honeyRough, bumpScale: -.5, clearcoat: .18, clearcoatRoughness: .38 });
  const floorTex = canvasTex(1024, 1024, (g, w, h) => { const r = rnd(8), pw = w / 7; for (let p = 0; p < 7; p++) { const tone = 44 + r() * 16; g.fillStyle = `rgb(${tone},${tone * .78},${tone * .6})`; g.fillRect(p * pw, 0, pw, h);
    for (let i = 0; i < 46; i++) { g.strokeStyle = `rgba(16,9,4,${r() * .3})`; g.lineWidth = 1 + r() * 2; const x = p * pw + r() * pw; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (r() - .5) * 8, h); g.stroke(); } g.fillStyle = "rgba(6,3,2,.8)"; g.fillRect(p * pw, 0, 2, h); } });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(2.4, 1.6);
  const steelRough = grain(512, 512, 31, 190, .12, 60, 40);
  const blackSteel = new THREE.MeshStandardMaterial({ color: 0x222327, roughness: .66, roughnessMap: steelRough, metalness: .4 }); // powder coat
  const blackSatin = new THREE.MeshStandardMaterial({ color: 0x0e0e10, roughness: .42 });
  const blackGloss = new THREE.MeshPhysicalMaterial({ color: 0x050506, roughness: .16, clearcoat: 1, clearcoatRoughness: .06 });
  blackGloss.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <aomap_fragment>", "reflectedLight.directSpecular *= 0.; clearcoatSpecularDirect *= 0.;"); }; // it mirrors the room, not the helper lights right in front of it
  const nearBlack = new THREE.MeshStandardMaterial({ color: 0x060607, roughness: .9 });
  const silver = new THREE.MeshStandardMaterial({ color: 0xa9abb0, roughness: .34, metalness: 1 });
  const spaceBlack = new THREE.MeshStandardMaterial({ color: 0x47484d, roughness: .56, roughnessMap: steelRough, metalness: .94 });
  const felt = new THREE.MeshStandardMaterial({ color: 0x101012, roughness: 1, bumpMap: topRough, bumpScale: .5 });
  const whitePlastic = new THREE.MeshStandardMaterial({ color: 0xb4b3b0, roughness: .5 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: .62 });

  const add = (geo, mat, x, y, z, parent = S, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; };
  const box = (w, h, d, mat, x, y, z, parent, cast) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent, cast);
  const keep = (m) => { m.userData.keep = true; return m; };
  const emissive = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
  const cable = (pts, mat, r = .0028, parent = S) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 56, r, 9), mat); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };

  // ---------------- the room: a navy wall with a window at the right, floor, ceiling ----------------
  const ZW = -1.14, DEPTH = .14, WIN = { x0: .4, x1: .98, y0: .96, y1: 2.34 }, wcx = (WIN.x0 + WIN.x1) / 2, wcy = (WIN.y0 + WIN.y1) / 2, ww = WIN.x1 - WIN.x0, wh = WIN.y1 - WIN.y0;
  const ws = new THREE.Shape(); ws.moveTo(-3, 0); ws.lineTo(4, 0); ws.lineTo(4, 2.8); ws.lineTo(-3, 2.8); ws.lineTo(-3, 0);
  const hole = new THREE.Path(); hole.moveTo(WIN.x0, WIN.y0); hole.lineTo(WIN.x0, WIN.y1); hole.lineTo(WIN.x1, WIN.y1); hole.lineTo(WIN.x1, WIN.y0); hole.lineTo(WIN.x0, WIN.y0); ws.holes.push(hole);
  const shell = new THREE.Group(); S.add(shell);
  const wall = keep(add(new THREE.ShapeGeometry(ws, 4), paint, 0, 0, ZW, shell));
  const side = add(new THREE.PlaneGeometry(4, 2.8), paint, -1.95, 1.4, .8, shell, false); side.rotation.y = Math.PI / 2;
  const floor = add(new THREE.PlaneGeometry(7, 5), new THREE.MeshStandardMaterial({ map: floorTex, roughness: .6 }), .5, 0, 1.2, shell, false); floor.rotation.x = -Math.PI / 2;
  const ceil = add(new THREE.PlaneGeometry(7, 5), paint, .5, 2.8, 1.2, shell, false); ceil.rotation.x = Math.PI / 2;
  box(7, .09, .016, paint, .5, .045, ZW + .008, shell, false); // skirting
  box(ww, .012, DEPTH, trim, wcx, WIN.y1 + .006, ZW - DEPTH / 2, shell); box(.012, wh, DEPTH, trim, WIN.x0 - .006, wcy, ZW - DEPTH / 2, shell); box(.012, wh, DEPTH, trim, WIN.x1 + .006, wcy, ZW - DEPTH / 2, shell);
  const ZF = ZW - DEPTH + .05;
  [[ww, .05, wcx, WIN.y1 - .025], [ww, .06, wcx, WIN.y0 + .03], [.05, wh, WIN.x0 + .025, wcy], [.05, wh, WIN.x1 - .025, wcy], [ww, .045, wcx, wcy]].forEach(([w, h, x, y]) => box(w, h, .05, trim, x, y, ZF, shell)); // a sash window
  [[.07, wh + .14, WIN.x0 - .035, wcy], [.07, wh + .14, WIN.x1 + .035, wcy], [ww + .14, .07, wcx, WIN.y1 + .035]].forEach(([w, h, x, y]) => add(rbox(w, h, .018, .004), trim, x, y, ZW + .009, shell)); // its casing
  add(slabXZ(ww + .18, DEPTH + .08, .03, .006), trim, wcx, WIN.y0 - .015, ZW - DEPTH / 2 + .04, shell);
  // a dark curtain drawn back to the far side of the window
  { const g = new THREE.PlaneGeometry(.3, 1.62, 90, 12), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), u = x / .3 + .5; p.setZ(i, Math.sin(u * 44 + Math.sin(y * 2.1) * .5) * .017 + Math.sin(u * 17) * .008); p.setX(i, x * (1 + .05 * Math.sin(y * 1.8))); } g.computeVertexNormals();
    add(g, new THREE.MeshStandardMaterial({ color: 0x1d2233, roughness: .95, side: THREE.DoubleSide }), WIN.x1 + .05, 1.56, ZW + .115, shell); add(new THREE.CylinderGeometry(.008, .008, 1.5, 12), blackSteel, wcx - .05, 2.38, ZW + .115, shell).rotation.z = Math.PI / 2; }

  // ---------------- the glass and the quiet street behind it, drawn by one shader ----------------
  const GLSL_COMMON = `
    float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    // rain on a pane: x = how much a drop covers this point, yz = how it bends what is behind
    vec3 rainOn(vec2 uv, float t, float amt){
      vec2 g = uv * vec2(30., 22.); vec2 id = floor(g); vec2 f = fract(g) - .5;
      vec2 o = (vec2(h21(id + 1.7), h21(id + 3.1)) - .5) * .7; float r = .05 + .15 * h21(id + 5.3);
      vec2 dv = (f - o) * vec2(1., 1.12); float d = length(dv);
      float bead = step(.5, h21(id)) * smoothstep(r, r * .45, d);
      float col = floor(uv.x * 16.); float cx = fract(uv.x * 16.) - .5 - (h21(vec2(col, 3.)) - .5) * .5 - sin(uv.y * 23. + col) * .05;
      float live = step(.45, h21(vec2(col, 11.)));
      float y = fract(uv.y * .9 + t * (.05 + .07 * h21(vec2(col, 1.))) + h21(vec2(col, 2.)));
      float head = live * smoothstep(.16, .04, length(vec2(cx, (y - .04) * 5.)));
      float trail = live * smoothstep(.05, .0, abs(cx)) * smoothstep(.04, .35, y) * smoothstep(.95, .4, y) * .6;
      float m = clamp(bead + head + trail * .5, 0., 1.) * amt;
      vec2 bend = (dv * bead * 2.2 + vec2(cx, (y - .04)) * head * .9) * amt;
      return vec3(m, bend); }`;
  const glassU = { t: { value: 0 }, day: { value: 0 }, rain: { value: 1 }, sun: { value: 0 } };
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), new THREE.ShaderMaterial({ uniforms: glassU, fog: false,
    vertexShader: `varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `precision highp float; varying vec2 v; uniform float t, day, rain, sun; const float ASP = ${(ww / wh).toFixed(4)}; ${GLSL_COMMON}
      float nz(float x){ float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(h21(vec2(i, 3.)), h21(vec2(i + 1., 3.)), f); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ return n2(p) * .5 + n2(p * 2.03 + 7.1) * .3 + n2(p * 4.1 + 3.3) * .2; }
      float rect(vec2 p, vec2 c, vec2 h){ vec2 d = abs(p - c) - h; return smoothstep(.0022, -.0022, max(d.x, d.y)); }
      // a tree's crown: a lumpy disc, ragged at the edge
      float crown(vec2 p, vec2 c, float r, float sd){ vec2 d = (p - c) / vec2(1., .86); float a = atan(d.y, d.x); float e = r * (.82 + .26 * n2(vec2(a * 2.2 + sd, sd)) + .07 * n2(p * 60. + sd)); return smoothstep(.004, -.004, length(d) - e); }
      // Georgian sash windows on a grid: x = the white frame, y = glass, z = this one is lit tonight
      vec3 sashes(vec2 p, float x0, float x1, float y, float pitch, vec2 h, float sd){
        float k = floor((p.x - x0) / pitch); float cx = x0 + (k + .5) * pitch; float inside = step(x0, p.x) * step(p.x, x1);
        vec2 q = (p - vec2(cx, y)) / h; float outer = smoothstep(1.06, .94, max(abs(q.x), abs(q.y)));
        float glassM = smoothstep(.8, .7, max(abs(q.x), abs(q.y))) * (1. - smoothstep(.09, .02, abs(q.x)) * .9) * (1. - smoothstep(.07, .02, abs(q.y - .05)) * .9);
        return vec3(clamp(outer - glassM, 0., 1.), glassM, step(.48, h21(vec2(k, y * 31. + sd)))) * inside; }
      // a lamp post along the walk: x = post, y = lantern
      vec2 lampPost(vec2 p, float x, float base, float h){ float w = h * .028; float post = smoothstep(w, w * .4, abs(p.x - x)) * step(base, p.y) * step(p.y, base + h * .86);
        float lan = smoothstep(.0012, -.0012, length((p - vec2(x, base + h * .93)) / vec2(.8, 1.2)) - h * .05); return vec2(post, lan); }
      // The view: an original campus scene, inspired by red-brick Georgian halls, not any one real place. Across a lit
      // brick walk and a lawn stands a hall with white sash windows; further off, softened by distance, another with a
      // white cupola. In units of the window's height, its width is ASP
      vec3 campus(vec2 u){
        vec2 p = vec2(u.x * ASP, u.y) * 1.6; float n = 1. - day, mist = .3 + .4 * rain;
        float cl = fbm(p * vec2(2.6, 5.) + vec2(t * .004, 0.));
        vec3 skyN = mix(vec3(.050, .062, .100), vec3(.008, .014, .036), smoothstep(.45, 1.1, p.y)) + vec3(.018, .024, .040) * smoothstep(.45, .85, cl) * smoothstep(1.2, .45, p.y) * (1. - rain * .4);
        vec3 skyClear = mix(vec3(.80, .86, .92), vec3(.30, .50, .82), smoothstep(.3, 1., p.y)) + smoothstep(.55, .8, cl) * .16;
        vec3 skyGrey = mix(vec3(.70, .72, .75), vec3(.50, .54, .60), smoothstep(.3, 1., p.y)) * (.92 + cl * .16);
        vec3 c = mix(skyN, mix(skyGrey, skyClear, sun), day);
        vec3 haze = mix(vec3(.040, .048, .075), mix(vec3(.64, .67, .71), vec3(.70, .78, .87), sun), day);
        vec3 warm = vec3(1., .74, .48), lampC = vec3(1., .90, .76);
        // the far hall and its cupola, floodlit at night
        float farB = rect(p, vec2(.10, .375), vec2(.24, .075)), farR = rect(p, vec2(.10, .462), vec2(.225, .013));
        float drum = rect(p, vec2(.27, .497), vec2(.021, .024)), lant = rect(p, vec2(.27, .538), vec2(.013, .018));
        float kS = clamp((p.y - .556) / .075, 0., 1.), spire = smoothstep(.0015, -.0015, abs(p.x - .27) - .012 * (1. - kS)) * step(.556, p.y) * step(p.y, .631);
        float cup = max(drum, max(lant, spire));
        vec3 farBrick = mix(vec3(.030, .022, .022), mix(vec3(.36, .19, .15), vec3(.48, .24, .17), sun), day);
        vec3 sF = sashes(p, -.14, .34, .4, .036, vec2(.008, .017), 1.); vec3 sF2 = sashes(p, -.14, .34, .34, .036, vec2(.008, .017), 2.);
        vec3 farCol = farBrick + (sF.x + sF2.x) * mix(.012, .35, day) - (sF.y + sF2.y) * mix(0., .12, day) + warm * (sF.y * sF.z + sF2.y * sF2.z) * .22 * n;
        c = mix(c, mix(farCol, haze, .35 + mist * .5), farB);
        c = mix(c, mix(mix(vec3(.018, .020, .026), vec3(.27, .29, .32), day), haze, .3 + mist * .5), farR);
        vec3 cupC = mix(vec3(.30, .29, .27), vec3(.90, .90, .88), day) * mix(1., .9 + .1 * sun, day) - vec3(.15) * lant * (1. - day) ;
        c = mix(c, mix(cupC, haze, (.25 + mist * .4) * day), cup);
        c += vec3(.9, .85, .75) * .018 * n * exp(-length((p - vec2(.27, .52)) * vec2(1.6, 1.)) * 14.) * (1. - rain * .4); // floodlight in the damp air
        // a line of trees in front of it
        float far2 = smoothstep(.006, -.006, p.y - (.33 + fbm(vec2(p.x * 14., 1.)) * .07));
        c = mix(c, mix(mix(vec3(.014, .022, .026), mix(vec3(.17, .23, .16), vec3(.22, .32, .17), sun), day), haze, .3 + mist * .4), far2 * step(.17, p.y));
        // the near hall: red brick in courses, a white cornice, a slate roof, two storeys of sash windows
        float body = rect(p, vec2(.58, .285), vec2(.44, .12)), cor = rect(p, vec2(.58, .409), vec2(.445, .006)), kR = clamp((p.y - .415) / .05, 0., 1.);
        float roofM = smoothstep(.002, -.002, abs(p.x - .58) - (.43 - kR * .05)) * step(.415, p.y) * step(p.y, .465);
        float course = .9 + .1 * smoothstep(.35, .5, abs(fract(p.y * 260.) - .5)) * (.6 + .4 * n2(vec2(p.x * 90., floor(p.y * 260.))));
        vec3 brick = mix(vec3(.020, .011, .010), mix(vec3(.34, .16, .12), vec3(.50, .22, .14), sun), day) * course;
        brick += warm * .06 * n * smoothstep(.30, .17, p.y) * (1. - smoothstep(.3, .5, p.x) * .3); // lamps light the wall from below
        vec3 s1 = sashes(p, .16, 1.02, .235, .052, vec2(.012, .024), 3.), s2 = sashes(p, .16, 1.02, .335, .052, vec2(.012, .024), 4.);
        brick *= mix(1., .55, smoothstep(.38, .405, p.y)) * mix(.8, 1., smoothstep(.165, .21, p.y)); // shade under the cornice, damp at the foot
        vec3 glassD = mix(vec3(.08, .10, .13), vec3(.16, .20, .26), p.y * 2. - .4);
        vec3 nearCol = brick;
        nearCol = mix(nearCol, mix(vec3(.05, .045, .045), vec3(.86, .86, .84) * mix(.85, 1., sun), day), s1.x + s2.x);
        nearCol = mix(nearCol, mix(mix(vec3(.010, .013, .020), warm * (.2 + .3 * h21(floor(p * 19.2))), s1.z * step(.35, h21(floor(p * 19.2) + 2.))), glassD, day), s1.y);
        nearCol = mix(nearCol, mix(mix(vec3(.010, .013, .020), warm * (.15 + .25 * h21(floor(p * 19.2) + 5.)), s2.z * step(.45, h21(floor(p * 19.2) + 7.))), glassD, day), s2.y);
        c = mix(c, mix(nearCol, haze, .06 + mist * .18), body);
        c = mix(c, mix(vec3(.05, .046, .044), vec3(.88, .88, .86), day), cor);
        c = mix(c, mix(mix(vec3(.012, .014, .018), vec3(.22, .24, .27), day), haze, .1 + mist * .2), roofM);
        c += warm * .05 * n * (s1.y * s1.z + s2.y * s2.z) * exp(-2.); // a little glow around the lit windows
        // its centre: a white portico, four columns under a pediment, and a chimney at each end
        vec3 white = mix(vec3(.050, .046, .042) + warm * .05 * smoothstep(.32, .18, p.y), vec3(.88, .88, .86) * mix(.86, 1., sun), day);
        float kP = clamp((p.y - .415) / .055, 0., 1.), ped = smoothstep(.002, -.002, abs(p.x - .44) - .08 * (1. - kP)) * step(.413, p.y) * step(p.y, .47);
        float tymp = smoothstep(.002, -.002, abs(p.x - .44) - .062 * (1. - clamp((p.y - .421) / .04, 0., 1.))) * step(.421, p.y) * step(p.y, .461);
        float bay = rect(p, vec2(.44, .238), vec2(.074, .066)), ent = rect(p, vec2(.44, .309), vec2(.082, .007)), cols = 0.;
        for (int k = 0; k < 4; k++) cols = max(cols, rect(p, vec2(.44 + (float(k) - 1.5) * .045, .238), vec2(.0055, .066)));
        float door = rect(p, vec2(.44, .205), vec2(.014, .034));
        c = mix(c, mix(vec3(.008, .008, .010) + warm * .04 * n, vec3(.20, .12, .10), day), bay);
        c = mix(c, mix(warm * .35, vec3(.10, .09, .09), day), door);
        c = mix(c, white, max(cols, ent)); c = mix(c, white, ped); c = mix(c, white * mix(.6, .82, day), tymp);
        float chim = max(rect(p, vec2(.20, .47), vec2(.012, .03)), rect(p, vec2(.93, .47), vec2(.012, .03)));
        c = mix(c, mix(brick * .8, haze, .08 + mist * .15), chim);
        // the lawn, and the brick walk crossing it towards the hall
        float ground = smoothstep(.172, .168, p.y);
        vec3 lawn = mix(vec3(.010, .015, .013), mix(vec3(.14, .21, .10), vec3(.20, .31, .12), sun), day) * (.85 + .3 * n2(p * vec2(40., 120.)));
        c = mix(c, lawn, ground);
        float yc = .025 + .16 * p.x, w = .034 - .032 * p.x, walk = smoothstep(.0015, -.0015, abs(p.y - yc) - w) * ground;
        float pav = .85 + .15 * smoothstep(.3, .5, abs(fract((p.x * 3. + p.y) * 140.) - .5));
        vec3 walkC = mix(vec3(.022, .017, .016), mix(vec3(.36, .23, .19), vec3(.48, .30, .23), sun), day) * pav;
        c = mix(c, walkC, walk);
        // lamp posts along the walk, smaller as they go; at night their pools of light, and in the rain their reflections
        vec3 lx = vec3(.07, .34, .60), lh = vec3(.13, .10, .078); float glow = 0., pool = 0., refl = 0.;
        for (int i = 0; i < 3; i++) { float x = lx[i], hh = lh[i], base = .025 + .16 * x + (.034 - .032 * x) + .002;
          vec2 L = lampPost(p, x, base, hh); c = mix(c, mix(vec3(.012), vec3(.10, .11, .10), day), L.x);
          vec2 head = vec2(x, base + hh * .93); float dl = length((p - head) / hh);
          c = mix(c, mix(lampC * 1.6, vec3(.30, .32, .30), day), L.y);
          glow += exp(-dl * 22.) * .7 + exp(-dl * 6.) * .09 + exp(-dl * 2.2) * .022;
          pool += exp(-length((p - vec2(x, base - .006)) / hh * vec2(1.1, 3.6))) * (walk + ground * .45);
          refl += exp(-abs(p.x - x) / hh * 22.) * smoothstep(base, base - hh * .5, p.y) * walk; }
        c += lampC * n * (glow * (1. + rain * .6) + pool * .06 + refl * rain * .12);
        // a tree close by on the left, and a smaller one further along the hall
        float tr1 = crown(p, vec2(.02, .40), .17, 1.), trunk = smoothstep(.007, .003, abs(p.x - .045 + (p.y - .12) * .05)) * step(.10, p.y) * step(p.y, .33);
        float tr2 = crown(p, vec2(.66, .25), .085, 4.) + smoothstep(.003, .0012, abs(p.x - .655)) * step(.15, p.y) * step(p.y, .22);
        vec3 leafN = vec3(.008, .012, .012) + warm * .02 * smoothstep(.36, .24, p.y), leafD = mix(vec3(.10, .15, .08), vec3(.16, .25, .10), sun) * (.75 + .35 * fbm(p * 40.) + .15 * sun * smoothstep(.3, .55, p.y));
        c = mix(c, mix(vec3(.008), vec3(.10, .08, .07), day), trunk);
        c = mix(c, mix(leafN, leafD, day), clamp(tr1, 0., 1.));
        c = mix(c, mix(mix(leafN, leafD, day), haze, .08 + mist * .15), clamp(tr2, 0., 1.));
        return c * mix(1., .94 + sun * .3, day); }
      void main(){
        vec2 u = v; vec3 wet = rainOn(u, t, rain); vec2 q = u + wet.yz * .05;
        vec3 c = campus(q);
        if (wet.x > .02) { vec2 l = u + wet.yz * .12; vec3 lens = campus(l) * mix(1.5, .92, day) + .003 * (1. - day); c = mix(c, lens, wet.x * .8); } c *= 1. - wet.x * (1. - smoothstep(.0, .6, wet.x)) * .2;
        float fx = (u.x + u.y * .1) * 160.; float cell = floor(fx); float fy = fract(u.y * 2.6 + t * (1.9 + h21(vec2(cell, 4.))) + h21(vec2(cell, 5.)) * 9.);
        c += rain * smoothstep(.04, .0, abs(fract(fx) - .5)) * smoothstep(0., .25, fy) * smoothstep(.55, .3, fy) * mix(.012, .06, day);
        gl_FragColor = vec4(c, 1.); }` }));
  glass.position.set(wcx, wcy, ZW - DEPTH + .03); S.add(glass);

  // the rain's shadow: the same drops, rendered as a light mask that the window light projects into the room
  const rainRT = new THREE.WebGLRenderTarget(256, 320, { depthBuffer: false });
  const rainMask = new THREE.ShaderMaterial({ uniforms: glassU, vertexShader: `varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: `precision highp float; varying vec2 v; uniform float t, rain; ${GLSL_COMMON}
      void main(){ vec3 w = rainOn(v, t, rain); float l = 1. - w.x * .55 + length(w.yz) * 1.6 * rain; gl_FragColor = vec4(vec3(clamp(l, .25, 1.8)), 1.); }` });
  const fsq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); const postScene = new THREE.Scene(); postScene.add(fsq);
  fsq.frustumCulled = false;

  // ---------------- the desk: one solid walnut top with eased edges, on a slim black steel frame ----------------
  const DY = .74, DX0 = -1.04, DX1 = .9, DZ = -.77, DD = .68, ZFRONT = DZ + DD / 2, ZBACK = DZ - DD / 2, DW = DX1 - DX0, DCX = (DX0 + DX1) / 2;
  const SY = DY; // everything stands on the top itself: no raised shelf
  const desk = new THREE.Group(); S.add(desk);
  const planarUV = (g, k) => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) * k, p.getZ(i) * k + p.getY(i) * .4); return g; };
  const TT = .034; add(planarUV(slabXZ(DW, DD, TT, .007), .52), walnut, DCX, DY - TT / 2, DZ, desk);
  // the frame: a sled at each end (two posts, a foot and a top rail) and one rail along the back
  [DX0 + .07, DX1 - .07].forEach((x) => { [ZFRONT - .07, ZBACK + .07].forEach((z) => box(.03, DY - TT - .02, .03, blackSteel, x, (DY - TT - .02) / 2 + .01, z, desk)); box(.03, .02, DD - .1, blackSteel, x, .01, DZ, desk); box(.03, .022, DD - .1, blackSteel, x, DY - TT - .011, DZ, desk); });
  box(DW - .17, .04, .02, blackSteel, DCX, DY - TT - .03, ZBACK + .07, desk);

  // ---------------- the monitor: thin metal edge, black border, on an arm, with a light bar and a camera on top ----------------
  const loadTex = (src) => { const t = new THREE.Texture(); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const i = new Image(); i.onload = () => { if (signal.aborted) return; t.image = i; t.needsUpdate = true; picturesLeft--; wake(); }; i.onerror = () => { picturesLeft--; }; i.src = src; return t; };
  let picturesLeft = 2; // the island from out at sea, by night and by day: the game's own art (tools/env/panorama.cjs)
  const monU = { night: { value: loadTex("/img/env/island-pano-night.webp") }, dayT: { value: loadTex("/img/env/island-pano-day.webp") }, day: { value: 0 }, k: { value: 1 }, t: { value: 0 } };
  const MX = .03, MY = DY + .38, MZ = -.9, mon = new THREE.Group(); mon.position.set(MX, MY, MZ); mon.rotation.x = -.03; desk.add(mon);
  const MWD = .616, MHT = .357;
  add(rbox(MWD, MHT, .012, .0022, .006), silver, 0, 0, -.0034, mon); add(rbox(MWD - .0036, MHT - .0036, .003, .001, .005), blackGloss, 0, 0, .0022, mon);
  add(rbox(.34, .2, .022, .008, .03), blackSatin, 0, -.01, -.02, mon);
  const monMat = new THREE.ShaderMaterial({ uniforms: monU, fog: false, vertexShader: `varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    // The picture is the game's own art, painted once (tools/env/panorama.cjs). What moves is worked out from it here, on
    // the monitor's pixels only: the sea stirs, cloud and stars drift, the crater breathes, lamps flicker, the beam turns.
    fragmentShader: `precision highp float; varying vec2 v; uniform sampler2D night, dayT; uniform float day, k, t;
      float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float sea(vec3 c){ return smoothstep(.50, .62, c.b / (c.r + c.g + c.b + .0001)); }
      vec3 alive(sampler2D pic, vec2 u, float lit){
        float below = smoothstep(.735, .70, u.y), above = smoothstep(.78, .90, u.y);
        vec3 c = texture2D(pic, u + vec2(sin(t * .021) * .022 * above, 0.)).rgb; float water = sea(c) * below;
        if (water > .01) { float z = .74 - u.y; // nearer water moves in bigger, slower strokes
          vec2 q = u + vec2(sin(u.y * 210. / (.35 + z) + t * .55) * .0016, sin(u.x * 46. + t * .4 + u.y * 60.) * .0011) * (.3 + z * 1.6); vec3 w = texture2D(pic, q).rgb; c = mix(c, w, water * sea(w));
          float g = n(vec2(u.x * 26. + t * .05, u.y * 190. / (.4 + z) - t * .22)) * n(vec2(u.x * 60. - t * .09, u.y * 320. / (.4 + z) + t * .13)); c += c * smoothstep(.36, .8, g) * water * mix(.8, .5, lit); }
        return c; }
      void main(){ vec2 u = (v - .5) * .955 + .5 + vec2(sin(t * .045) * .010, sin(t * .031 + 1.) * .006); // a slow drift, as if from a boat
        vec2 q = (u - vec2(CRATER)) * vec2(1.778, 1.); float up = q.y - .022; // smoke leans away on the wind as it climbs
        float smoke = 0.; if (up > -.02 && up < .26 && abs(q.x) < .2) { vec2 s = vec2(q.x - up * up * 1.5, up); float wd = .012 + up * .20; smoke = exp(-s.x * s.x / (wd * wd)) * smoothstep(-.01, .03, up) * smoothstep(.25, .04, up) * smoothstep(.22, .74, n(vec2(s.x * 26., up * 22. - t * .34)) * .65 + n(vec2(s.x * 58. + 4., up * 48. - t * .55)) * .35); }
        vec3 c = vec3(0.);
        if (day < .996) { vec3 m = alive(night, u, 0.);
          float warm = smoothstep(.10, .5, m.r - m.b) ; m *= 1. + warm * (.22 * sin(t * 2.3 + h(floor(u * 46.)) * 40.) - .06); // lamps and torches
          float star = smoothstep(.12, .3, m.g) * smoothstep(.80, .84, u.y); m *= 1. + star * (.55 * sin(t * 1.4 + h(floor(u * 90.)) * 60.));
          m = mix(m, vec3(.085, .062, .085) + vec3(.34, .10, .03) * exp(-max(up, 0.) * 26.), smoke * .6);
          m += vec3(1., .34, .10) * exp(-dot(q, q) * 420.) * (.09 + .05 * sin(t * 1.1) + .025 * sin(t * 2.7));
          vec2 b = (u - vec2(LAMP)) * vec2(1.778, 1.); vec2 f = vec2(b.x, b.y / .3); float r = length(f), a = atan(f.y, f.x) - t * .42; float w = min(abs(mod(a + 3.1416, 6.2832) - 3.1416), abs(mod(a, 6.2832) - 3.1416)); // two beams, seen almost edge on
          m += vec3(1., .86, .56) * pow(smoothstep(.34, .0, w), 2.) * exp(-r * 7.) * smoothstep(.0, .03, r) * .3; m += vec3(1., .88, .6) * exp(-dot(b, b) * 5200.) * .7;
          m = mix(vec3(dot(m, vec3(.3, .55, .15))), m, .74) * vec3(1.04, 1.06, .72); c = m * 1.45; }
        if (day > .004) { vec3 d = alive(dayT, u, 1.); d *= 1. - .16 * smoothstep(.5, .78, n(vec2(u.x * 3.2 - t * .018, u.y * 7.))) * smoothstep(.74, .6, u.y); // cloud shadow
          d = mix(d, vec3(.62, .62, .63), smoke * .5); c = mix(c, d * .86, day); }
        gl_FragColor = vec4(c * k, 1.); }`.replace("CRATER", ".4719, .6473").replace("LAMP", ".8589, .5134") });
  const monScreen = keep(add(new THREE.PlaneGeometry(.598, .3364), monMat, 0, .0015, .0041, mon, false)); monScreen.userData.door = "island";
  // the glass in front of a picture adds only reflections, never darkens it
  const glassCoat = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: .22, metalness: .9, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: .22 });
  glassCoat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <aomap_fragment>", "reflectedLight.directSpecular *= 0.;"); }; // reflections of the room only: the helper lights sit too close to it
  keep(add(new THREE.PlaneGeometry(MWD - .006, MHT - .006), glassCoat, 0, 0, .0046, mon, false));
  // the light bar sits on the top edge and leans out over the desk; the lit strip is underneath
  const bar = new THREE.Group(); bar.position.set(0, MHT / 2 + .012, .03); mon.add(bar); const BARW = .45;
  { const c = new THREE.CapsuleGeometry(.0105, BARW, 8, 20); c.rotateZ(Math.PI / 2); add(c, blackSatin, 0, 0, 0, bar); add(rbox(.07, .03, .03, .006), blackSatin, 0, -.004, -.026, bar); add(rbox(.05, .05, .012, .004), blackSatin, 0, -.028, -.046, bar); }
  const tubeMat = new THREE.MeshBasicMaterial({ color: 0xffffff }); const tube = keep(add(new THREE.PlaneGeometry(BARW - .02, .009), tubeMat, 0, -.0098, .0035, bar, false)); tube.rotation.x = Math.PI / 2 - .32;
  { const c = new THREE.Group(); c.position.set(.0, .024, -.012); bar.add(c); add(rbox(.07, .024, .022, .008, .01), blackSatin, 0, 0, 0, c); const l = add(new THREE.CylinderGeometry(.0075, .0075, .004, 24), blackGloss, 0, 0, .012, c); l.rotation.x = Math.PI / 2; }
  { const arm = (a, b, r, m = blackSatin) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), o = add(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 20), m, 0, 0, 0, desk); o.position.copy(A).lerp(B, .5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); };
    // a single-arm mount clamped to the back edge: a post, an elbow, a short reach to the back of the monitor
    const ZC = ZBACK + .045; add(rbox(.07, .03, .075, .006), blackSatin, MX - .17, DY + .015, ZC, desk); arm([MX - .17, DY, ZC], [MX - .17, MY - .02, ZC], .013);
    add(new THREE.CylinderGeometry(.018, .018, .03, 24), blackSatin, MX - .17, MY - .02, ZC, desk); arm([MX - .17, MY - .02, ZC], [MX, MY - .02, -.97], .011); add(rbox(.07, .07, .016, .006), blackSatin, MX, MY - .01, -.958, desk); }
  fuse(bar); bar.traverse(keep); fuse(mon); // the bar stays its own object: it is the light switch

  // ---------------- the MacBook: space black, a notch, a black key well, open on its felt sleeve, running the terminal ----------------
  const lapC = document.createElement("canvas"); lapC.width = 1024; lapC.height = 665; const lg = lapC.getContext("2d");
  const lapTex = new THREE.CanvasTexture(lapC); lapTex.colorSpace = THREE.SRGBColorSpace; lapTex.anisotropy = 8;
  const SCRIPT = [["whoami", ["ammaar rehman", "cybersecurity & information systems"]], ["ls projects/", ["oathx   homelab   aws-lab   intake-triage   trading-lab"]], ["cat focus.txt", ["security, cloud, systems"]]];
  let typed = { i: 0, c: 0, lastDraw: -1 };
  function drawLaptop(t) {
    const total = SCRIPT.reduce((a, [cmd, out]) => a + cmd.length + 8, 0) + 30, k = Math.floor((t * 9) % (total + 40));
    const cursorOn = Math.floor(t * 1.8) % 2 === 0, key = k * 2 + (cursorOn ? 1 : 0);
    if (key === typed.lastDraw) return; typed.lastDraw = key;
    lg.fillStyle = "#141418"; lg.fillRect(0, 0, 1024, 665); lg.textBaseline = "top"; lg.font = '400 27px "Geist Mono", monospace';
    let y = 46, n = k; const X = 40, lh = 40;
    lg.fillStyle = "#77736b"; lg.fillText("Last login on ttys001", X, y); y += lh;
    const prompt = () => { lg.fillStyle = "#e9e6df"; lg.fillText("ammaar", X, y); let x = X + lg.measureText("ammaar").width; lg.fillStyle = "#ffb000"; lg.fillText("@", x, y); x += lg.measureText("@").width; lg.fillStyle = "#e9e6df"; lg.fillText("rehman ~ % ", x, y); return x + lg.measureText("rehman ~ % ").width; };
    for (const [cmd, out] of SCRIPT) {
      if (n < 0) break; const x = prompt(); const shown = cmd.slice(0, Math.max(0, n)); lg.fillStyle = "#e9e6df"; lg.fillText(shown, x, y);
      if (n <= cmd.length) { if (cursorOn) lg.fillRect(x + lg.measureText(shown).width + 2, y + 2, 15, 30); return void (lapTex.needsUpdate = true); }
      n -= cmd.length + 8; y += lh;
      out.forEach((o, i) => { lg.fillStyle = i ? "#9c988f" : "#e9e6df"; lg.fillText(o, X, y); y += lh; }); y += 10;
    }
    const x = prompt(); if (cursorOn) { lg.fillStyle = "#ffb000"; lg.fillRect(x + 2, y + 2, 15, 30); }
    lapTex.needsUpdate = true;
  }

  const lap = new THREE.Group(); lap.position.set(.315, DY + .004, -.57); lap.rotation.y = -.27; desk.add(lap);
  add(slabXZ(.352, .262, .0034, .0014), felt, .002, -.0018, .012, lap);
  add(slabXZ(.3126, .2212, .0112, .0042), spaceBlack, 0, .0056, 0, lap);
  add(slabXZ(.2745, .1135, .0006, .0003), nearBlack, 0, .0112, -.0395, lap, false);
  { // the real key layout, row by row: widths in key units, then the legends on top as one thin sheet
    const ROWS = [["esc", "", "", "", "", "", "", "", "", "", "", "", "", ""], ["`", "1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "-", "=", "delete:1.5"], ["tab:1.5", ..."QWERTYUIOP[]\\"], ["caps:1.75", ..."ASDFGHJKL;'", "return:1.75"], ["shift:2.25", ..."ZXCVBNM,./", "shift:2.25"], ["fn", "control", "option", "command:1.25", " :5", "command:1.25", "option", "<", "^", ">"]];
    const pitch = .01872, X0 = -.01872 * 7.25, kg = slabXZ(.0163, .0163, .0011, .0004), mats = [], c = document.createElement("canvas"); c.width = 1160; c.height = 480; const g = c.getContext("2d"); g.fillStyle = "#d8d8da"; g.textAlign = "center"; g.textBaseline = "middle";
    ROWS.forEach((row, r) => { let u = 0; const z = -.0872 + r * pitch + (r ? .0008 : 0); const list = r === 0 ? row.map((x) => x + ":" + 14.5 / 14) : row; list.forEach((k) => { const i = k.lastIndexOf(":"), n = i > 0 ? k.slice(0, i) : k, w = i > 0 ? +k.slice(i + 1) : 1; const cx = X0 + (u + w / 2) * pitch;
      mats.push(new THREE.Matrix4().makeTranslation(cx, .0119, z).multiply(new THREE.Matrix4().makeScale((w * pitch - .0024) / .0163, 1, 1))); g.font = `500 ${n.length > 1 ? 13 : 24}px "Geist Mono"`; if (n !== " ") g.fillText(n, (u + w / 2) * 80, 40 + r * 80); u += w; }); });
    const lk = new THREE.InstancedMesh(kg, new THREE.MeshStandardMaterial({ color: 0x0f0f11, roughness: .5 }), mats.length); mats.forEach((m, i) => lk.setMatrixAt(i, m)); lk.receiveShadow = true; lap.add(lk);
    const lt = new THREE.CanvasTexture(c); lt.colorSpace = THREE.SRGBColorSpace; lt.anisotropy = 8; const sheet = keep(add(new THREE.PlaneGeometry(pitch * 14.5, pitch * 6), new THREE.MeshStandardMaterial({ map: lt, transparent: true, depthWrite: false, roughness: .6, emissive: 0xffffff, emissiveMap: lt, emissiveIntensity: .05 }), 0, .01256, -.0872 + pitch * 2.5 + .0004, lap, false)); sheet.rotation.x = -Math.PI / 2; }
  add(slabXZ(.13, .081, .0004, .0002), new THREE.MeshStandardMaterial({ color: 0x3d3e42, roughness: .62, metalness: .6 }), 0, .0113, .0615, lap, false);
  add(new THREE.CylinderGeometry(.0042, .0042, .27, 16), blackSatin, 0, .0098, -.1085, lap).rotation.z = Math.PI / 2; // hinge
  const lid = new THREE.Group(); lid.position.set(0, .0112, -.1095); lid.rotation.x = -.34; lap.add(lid);
  add(rbox(.3126, .2165, .0044, .0019, .009), spaceBlack, 0, .1082, -.0024, lid); add(rbox(.3096, .2135, .0008, .0004, .008), blackGloss, 0, .1082, .0002, lid, false);
  const lapMat = new THREE.MeshBasicMaterial({ map: lapTex, fog: false });
  const lapScreen = keep(add(new THREE.PlaneGeometry(.3022, .1962), lapMat, 0, .1095, .0008, lid, false)); lapScreen.userData.door = "terminal";
  add(rbox(.0285, .0068, .0004, .0002, .0022), nearBlack, 0, .2046, .001, lid, false); // the notch
  keep(add(new THREE.PlaneGeometry(.3086, .2125), glassCoat, 0, .1082, .0014, lid, false));
  const lapLight = new THREE.PointLight(0xbfcbe6, .05, .6, 2); lapLight.position.set(0, .06, .1); lid.add(lapLight);
  fuse(lap);

  // a low-profile keyboard under the monitor: a brushed case and dark caps, laid out as a compact 75%
  const keys = new THREE.Group(); keys.position.set(-.01, DY, -.57); desk.add(keys);
  { add(slabXZ(.318, .118, .011, .004), new THREE.MeshStandardMaterial({ color: 0x8d8e92, roughness: .38, roughnessMap: steelRough, metalness: .85 }), 0, .0055, 0, keys);
    add(slabXZ(.306, .106, .002, .002), nearBlack, 0, .0108, 0, keys, false);
    const u = .0188, rows = [[1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1], [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5, 1], [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25, 1], [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.75, 1, 1], [1.25, 1.25, 1.25, 6.25, 1, 1, 1, 1, 1, 1]];
    const cap = slabXZ(.0168, .0166, .0042, .0018), list = [];
    rows.forEach((r, ri) => { let x = -u * 8; r.forEach((w) => { list.push(new THREE.Matrix4().makeTranslation(x + w * u / 2, .0128, -.047 + ri * u * .99).multiply(new THREE.Matrix4().makeScale((w * u - .002) / .0168, 1, 1))); x += w * u; }); });
    const caps = new THREE.InstancedMesh(cap, new THREE.MeshStandardMaterial({ color: 0x1a1b1e, roughness: .55 }), list.length); list.forEach((m, i) => caps.setMatrixAt(i, m)); caps.castShadow = true; caps.receiveShadow = true; keys.add(caps); }
  // ---------------- small things he keeps on it: a bottle, the light bar's dial, a sculpted mouse ----------------
  const bits = new THREE.Group(), mouse = new THREE.Group(); desk.add(bits, mouse);
  { const pts = [[0, 0], [.033, 0], [.0365, .004], [.0368, .02], [.0368, .168], [.035, .18], [.0325, .187], [.0325, .191], [.0345, .193], [.0345, .222], [.0315, .232], [.02, .238], [0, .239]].map(([a, b]) => new THREE.Vector2(a, b)); const m = new THREE.MeshStandardMaterial({ color: 0x111214, roughness: .56, roughnessMap: steelRough }); add(new THREE.LatheGeometry(pts, 64), m, -.33, SY, -1.0, bits); const h = add(new THREE.TorusGeometry(.016, .0042, 10, 28, Math.PI), m, -.33, SY + .232, -1.0, bits); h.rotation.y = .7; }
  const dial = new THREE.Group(); dial.position.set(-.04, DY, -.56); desk.add(dial);
  add(new THREE.CylinderGeometry(.0355, .0365, .011, 64), blackSatin, 0, .0065, 0, dial); add(new THREE.CylinderGeometry(.0335, .0345, .006, 64), new THREE.MeshStandardMaterial({ color: 0x3a3b3f, roughness: .42, metalness: .75 }), 0, .015, 0, dial);
  const dialLight = emissive(0xffe6c4, 1.2); { const r = keep(add(new THREE.RingGeometry(.0042, .0052, 40), dialLight, 0, .0182, 0, dial, false)); r.rotation.x = -Math.PI / 2; }
  { const g = new THREE.SphereGeometry(1, 40, 28), p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); y = Math.max(y, -.12); const hump = 1 + .34 * Math.exp(-Math.pow(z - .25, 2) * 3.4); p.setXYZ(i, x * .037 * (1 - .12 * z) + (x < 0 ? -.008 * (1 - Math.abs(z)) : 0), y * .0185 * hump, z * .06); } g.computeVertexNormals(); const m = add(g, rubber, 0, .0035, 0, mouse); m.rotation.y = -.1; add(new THREE.CylinderGeometry(.0065, .0065, .006, 20), rubber, .002, .0185, -.031, mouse).rotation.z = Math.PI / 2; }
  fuse(dial); fuse(bits); fuse(mouse); fuse(keys);

  // ---------------- the rack: ten-inch, black, at the left end. Built top to bottom from the photographs ----------------
  const RW = .27, RD = .25, RH = .35, rack = new THREE.Group(); rack.position.set(-.62, DY + .006, -.86); rack.rotation.y = .16; S.add(rack);
  const ZR = RD / 2, yOf = (mm) => RH - mm / 1000; // heights are measured down from the top, in millimetres
  [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([a, b]) => { add(rbox(.024, RH, .003, .0008), blackSteel, a * (RW / 2 - .012), RH / 2, b * ZR, rack); box(.003, RH, .024, blackSteel, a * (RW / 2 - .0015), RH / 2, b * (ZR - .012), rack); });
  [-1, 1].forEach((a) => { box(.002, RH - .004, RD - .046, blackSteel, a * (RW / 2 - .003), RH / 2, 0, rack); }); box(RW - .02, RH - .02, .002, nearBlack, 0, RH / 2, -ZR + .004, rack);
  add(slabXZ(RW + .006, RD + .006, .005, .0018), blackGloss, 0, RH + .0025, 0, rack); add(slabXZ(RW, RD, .006, .002), blackSteel, 0, .003, 0, rack);
  [-1, 1].forEach((a) => { const s = new THREE.Shape(); s.moveTo(-.03, 0); s.lineTo(-.022, .034); s.lineTo(-.016, .04); s.lineTo(.016, .04); s.lineTo(.022, .034); s.lineTo(.03, 0); s.lineTo(.018, 0); s.lineTo(.013, .025); s.lineTo(-.013, .025); s.lineTo(-.018, 0); s.lineTo(-.03, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: .012, bevelEnabled: true, bevelThickness: .0015, bevelSize: .0015, bevelSegments: 2 }); add(g, blackSatin, a * (RW / 2 - .036), RH + .0065, ZR - .03, rack); });
  add(rbox(RW - .048, .026, .003, .0008), blackSteel, 0, yOf(14), ZR + .001, rack);
  // the touchscreen, showing his Rack Panel: the same layout as the real one, as it read one evening
  const panC = canvasTex(1280, 400, (g) => { g.fillStyle = "#0a0b0e"; g.fillRect(0, 0, 1280, 400); const W1 = "#f2f3f5", D1 = "#8b8f97", K = "#24262b", mono = (s, w = 500) => (g.font = `${w} ${s}px "Geist Mono", monospace`);
    const dots = (str, x, y, s, col = W1) => { for (const ch of str) { const h = DOTS[ch]; if (!h) { x += s * 4; continue; } const rows = h.match(/../g).slice(0, 8); rows.forEach((b, j) => { for (let i = 0; i < 5; i++) if (parseInt(b, 16) & (16 >> i)) { g.fillStyle = col; g.fillRect(x + i * s, y + j * s, s - 1, s - 1); } }); x += (ch === "." || ch === ":" ? 5 : 6) * s; } return x; };
    const tx = (s, x, y, sz, col, w) => { mono(sz, w); g.fillStyle = col; g.fillText(s, x, y); };
    dots("rp5", 18, 24, 7); tx("up 3h 41m", 18, 100, 16, D1); g.fillStyle = W1; g.fillRect(18, 121, 8, 8); tx("all checks passing", 35, 131, 17, W1, 600); tx("22:38", 18, 212, 16, D1);
    [["cpu", "0-100%", "1.8", "%", .06], ["soc", "20-90 °c", "44.7", "°c", .42], ["memory", "of 7.9 gib", "13", "%", .12], ["ethernet", "link, route", "11.1", "kb/s in", .3]].forEach(([a, b, v, u, f], i) => { const y = 40 + i * 85.5; tx(a, 306, y + 18, 16, W1); tx(b, 306, y + 35, 13, D1); const x = dots(v, 418, y, 5.6); tx(u, x + 4, y + 38, 15, D1);
      for (let c = 0; c < 48; c++) for (let r = 0; r < 8; r++) { const on = c > 18 && 8 - r <= Math.max(1, Math.round(f * 8 + Math.sin(c * 1.7 + i) * .5)); g.fillStyle = on ? (i === 1 ? W1 : "#b9bdc4") : K; g.fillRect(630 + c * 5, y + r * 5, 4, 4); } if (i < 3) { g.fillStyle = "#1c1e22"; g.fillRect(306, y + 62, 564, 1); } });
    tx("resolver", 898, 32, 16, W1); [["clients", 60, ""], ["adguard", 92, "4"], ["unbound", 143, "4"], ["root servers", 190, ""]].forEach(([s, y, v], i) => { g.fillStyle = i ? W1 : D1; g.fillRect(898, y - 10, 8, 8); tx(s, 922, y, 17, W1, v ? 600 : 400); if (v) { dots(v, 1100, y - 15, 2.6); tx("ms", 1124, y, 13, D1); } });
    g.fillStyle = "#1c1e22"; g.fillRect(1164, 0, 1, 400); ["overview", "resolver", "machine", "checks"].forEach((s, i) => { g.fillStyle = i ? "#33363c" : W1; g.fillRect(1183, 35 + i * 100, 22, 4); tx(s, 1183, 62 + i * 100, 16, i ? D1 : W1, i ? 400 : 600); }); });
  add(rbox(RW - .046, .084, .004, .001), blackSteel, 0, yOf(71), ZR + .0015, rack); add(rbox(.214, .0765, .004, .0012, .004), blackGloss, 0, yOf(71), ZR + .005, rack);
  const panMat = new THREE.MeshBasicMaterial({ map: panC, fog: false }); keep(add(new THREE.PlaneGeometry(.1856, .058), panMat, 0, yOf(71), ZR + .0086, rack, false)); keep(add(new THREE.PlaneGeometry(.212, .0745), glassCoat, 0, yOf(71), ZR + .0088, rack, false));
  // the switch on its vented tray: eight ports, three in use
  const ySw = yOf(148); box(RW - .05, .002, RD - .04, blackSteel, 0, ySw - .0155, .01, rack); add(rbox(RW - .05, .006, .002, .0006), blackSteel, 0, ySw - .0135, ZR + .001, rack);
  add(rbox(.16, .027, .1, .0016), blackSatin, .022, ySw, ZR - .062, rack);
  const PX = (i) => -.018 + i * .0136;
  const swT = canvasTex(1024, 176, (g, w, h) => { g.fillStyle = "#131416"; g.fillRect(0, 0, w, h); const X = (m) => (m - .022 + .08) / .16 * w; for (let i = 0; i < 8; i++) { const x = X(PX(i)); g.fillStyle = "#8f9297"; g.fillRect(x - 38, 46, 76, 78); g.fillStyle = "#050506"; g.fillRect(x - 32, 54, 64, 64); g.fillStyle = "#2c2d30"; g.fillRect(x - 13, 46, 26, 12); g.fillStyle = "#a98b47"; for (let k = 0; k < 8; k++) g.fillRect(x - 22 + k * 6, 60, 2, 12); g.fillStyle = "#85888e"; g.font = '500 17px "Geist Mono"'; g.textAlign = "center"; g.fillText(i + 1, x, 150); } g.textAlign = "left"; g.fillStyle = "#a3a6ac"; g.font = '500 18px "Geist Mono"'; g.fillText("8-port gigabit switch", 26, 30); g.fillStyle = "#777a80"; g.font = '500 14px "Geist Mono"'; g.fillText("power", 42, 122); });
  keep(add(new THREE.PlaneGeometry(.158, .0265), new THREE.MeshStandardMaterial({ map: swT, roughness: .5 }), .022, ySw, ZR - .0115, rack, false));
  // two Raspberry Pis behind their own faceplates: the left one running, the right one waiting
  const yPi = yOf(214); add(rbox(RW - .046, .0365, .003, .0008), blackSteel, 0, yPi, ZR + .001, rack);
  const piT = canvasTex(2048, 336, (g, w, h) => { g.fillStyle = "#17181a"; g.fillRect(0, 0, w, h); const bay = (x0, on) => { g.fillStyle = "#1e1f22"; g.fillRect(x0, 14, 968, 308); g.strokeStyle = "#0a0a0b"; g.lineWidth = 5; g.strokeRect(x0, 14, 968, 308); const hole = (x, y, w2, h2) => { g.fillStyle = "#050506"; g.fillRect(x0 + x, y, w2, h2); };
      if (on) { g.fillStyle = "#a7aaae"; g.fillRect(x0 + 212, 60, 190, 168); hole(230, 78, 154, 138); [[450, "#2f6fd0"], [642, "#15161a"]].forEach(([x, c]) => { g.fillStyle = "#a7aaae"; g.fillRect(x0 + x, 50, 164, 178); hole(x + 12, 62, 140, 66); hole(x + 12, 146, 140, 66); g.fillStyle = c; g.fillRect(x0 + x + 24, 74, 116, 22); g.fillRect(x0 + x + 24, 158, 116, 22); }); g.fillStyle = "#b9bcc0"; g.beginPath(); g.roundRect(x0 + 690, 254, 96, 34, 16); g.fill(); hole(700, 262, 76, 18); }
      else { [190, 376, 562].forEach((x) => hole(x, 54, 166, 160)); g.fillStyle = "#4b3f2a"; g.fillRect(x0 + 214, 70, 8, 130); g.fillStyle = "#234a33"; g.fillRect(x0 + 400, 188, 130, 16); g.fillStyle = "#d9d3bd"; g.fillRect(x0 + 190, 244, 112, 46); g.fillRect(x0 + 384, 244, 112, 46); g.fillStyle = "#8d876f"; for (let k = 0; k < 4; k++) { g.fillRect(x0 + 206 + k * 24, 258, 8, 18); g.fillRect(x0 + 400 + k * 24, 258, 8, 18); } g.fillStyle = "#b9bcc0"; g.beginPath(); g.roundRect(x0 + 640, 254, 96, 34, 16); g.fill(); hole(650, 262, 76, 18); } }; bay(44, true); bay(1036, false); });
  keep(add(new THREE.PlaneGeometry(RW - .05, .0355), new THREE.MeshStandardMaterial({ map: piT, roughness: .55, metalness: .1 }), 0, yPi, ZR + .0027, rack, false));
  { const pcb = new THREE.MeshStandardMaterial({ color: 0x1a4a30, roughness: .5 }); [-.053, .053].forEach((x, i) => { box(.085, .0016, .056, pcb, x, yPi + .019, ZR - .05, rack); box(.04, .012, .04, i ? nearBlack : blackSatin, x - .008, yPi + .026, ZR - .05, rack); box(.008, .009, .03, nearBlack, x + .03, yPi + .024, ZR - .05, rack); }); }
  // the empty bay: a slotted tray, then a honeycomb plate
  const slotT = canvasTex(512, 512, (g, w, h) => { g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.fillStyle = "#000"; for (let r = 0; r < 3; r++) for (let i = 0; i < 15; i++) { g.beginPath(); g.roundRect(22 + i * 32, 26 + r * 160, 13, 136, 6); g.fill(); } }, false);
  const holed = (t) => new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: .6, metalness: .35, alphaMap: t, alphaTest: .5, side: THREE.DoubleSide });
  { const m = keep(add(new THREE.PlaneGeometry(RW - .05, RD - .05), holed(slotT), 0, yOf(300), .01, rack)); m.rotation.x = -Math.PI / 2; }
  const hexT = canvasTex(1024, 144, (g, w, h) => { g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.fillStyle = "#000"; const s = 15, dx = s * 1.9, dy = s * 1.65; for (let r = 0; r < 5; r++) for (let c = 0; c < 33; c++) { const x = 42 + c * dx + (r % 2) * dx / 2, y = 18 + r * dy; if (x > w - 40) continue; g.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + Math.PI / 6; g.lineTo(x + Math.cos(a) * s * .82, y + Math.sin(a) * s * .82); } g.fill(); } }, false);
  keep(add(new THREE.PlaneGeometry(RW - .046, .032), holed(hexT), 0, yOf(321), ZR + .002, rack));
  // screws and the column of holes down each post
  { const heads = [], holes = [], M = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z); [-1, 1].forEach((a) => { [34, 108, 124, 168, 198, 230, 308, 334].forEach((mm) => heads.push(M(a * (RW / 2 - .0165), yOf(mm), ZR + .004))); for (let mm = 40; mm < 342; mm += 10.6) holes.push(M(a * (RW / 2 - .0078), yOf(mm), ZR + .0017)); heads.push(M(a * (RW / 2 - .012), yOf(9), ZR + .0022)); });
    const hg = new THREE.SphereGeometry(.0041, 14, 8, 0, 6.2832, 0, 1.45); hg.scale(1, .62, 1); hg.rotateX(Math.PI / 2); const hm = new THREE.InstancedMesh(hg, new THREE.MeshStandardMaterial({ color: 0x2a2b2e, roughness: .3, metalness: .9 }), heads.length); heads.forEach((m, i) => hm.setMatrixAt(i, m)); hm.castShadow = true; rack.add(hm);
    const og = new THREE.CircleGeometry(.0022, 14), om = new THREE.InstancedMesh(og, nearBlack, holes.length); holes.forEach((m, i) => om.setMatrixAt(i, m)); rack.add(om); }
  // the mesh router on top, its band lit, and a spare lead coiled beside it
  const router = new THREE.Group(); router.position.set(.018, RH + .005, .005); rack.add(router);
  { const lower = [[0, 0], [.042, 0], [.0525, .009], [.053, .012], [.053, .0375], [.0515, .0378], [0, .0378]].map(([a, b]) => new THREE.Vector2(a, b)), upper = [[0, 0], [.0515, 0], [.053, .0003], [.053, .027], [.0515, .0292], [.047, .0302], [0, .0306]].map(([a, b]) => new THREE.Vector2(a, b)); add(new THREE.LatheGeometry(lower, 72), whitePlastic, 0, 0, 0, router); add(new THREE.LatheGeometry(upper, 72), whitePlastic, 0, .0392, 0, router); }
  const bandMat = emissive(0xf3f6ff, 1.5); keep(add(new THREE.CylinderGeometry(.0518, .0518, .0016, 72, 1, true), bandMat, 0, .0384, 0, router, false));
  const leadW = new THREE.MeshStandardMaterial({ color: 0xd6d3cc, roughness: .5 }), leadB = new THREE.MeshStandardMaterial({ color: 0x1f6fc4, roughness: .45 }), leadK = new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: .5 });
  [0, 1, 2].forEach((i) => { const t = add(new THREE.TorusGeometry(.031 - i * .0012, .0026, 8, 44), leadW, -.074, RH + .0085 + i * .0049, -.02 + i * .002, rack); t.rotation.x = Math.PI / 2; });
  // patch leads, as they hang: a loop of blue, a white one straight across, a black one down to the Pi
  const plug = (x, y, z, mat) => { add(rbox(.0105, .0085, .02, .001), mat, x, y, z + .004, rack); add(rbox(.008, .007, .014, .002), mat, x, y - .001, z + .018, rack); };
  const zP = ZR - .006, clear = new THREE.MeshStandardMaterial({ color: 0x9da3b8, roughness: .25, transparent: true, opacity: .75 }); plug(PX(0), ySw - .001, zP, leadB); plug(PX(1), ySw - .001, zP, clear); plug(PX(3), ySw - .001, zP, leadW);
  cable([[PX(0), ySw - .002, zP + .022], [PX(0) - .006, ySw - .014, zP + .05], [-.052, yOf(192), zP + .058], [-.088, yOf(186), zP + .052], [-.112, yOf(158), zP + .046], [-.098, yOf(128), zP + .038], [-.066, yOf(121), zP + .012], [-.05, yOf(123), zP - .03], [-.045, yOf(124), zP - .1]], leadB, .0032, rack);
  cable([[PX(3), ySw - .002, zP + .022], [PX(3) - .006, ySw - .006, zP + .044], [-.01, yOf(140), zP + .042], [-.055, yOf(127), zP + .028], [-.085, yOf(123), zP + .002], [-.097, yOf(124), zP - .04], [-.099, yOf(126), zP - .1]], leadW, .0032, rack);
  cable([[PX(1), ySw - .002, zP + .022], [PX(1) - .002, ySw - .02, zP + .046], [-.016, yOf(190), zP + .044], [-.0585, yPi + .004, zP + .04], [-.0625, yPi + .002, zP + .02]], leadK, .0017, rack); add(rbox(.0105, .0085, .02, .001), clear, -.063, yPi + .003, ZR + .009, rack);
  add(rbox(.026, .014, .022, .002), leadK, -.1, yPi + .002, ZR + .012, rack); cable([[-.1, yPi, zP + .03], [-.104, yPi - .03, zP + .05], [-.122, yPi - .08, zP + .05], [-.13, .02, zP + .03], [-.16, .004, zP - .03], [-.2, .002, zP - .1]], leadK, .0036, rack);
  cable([[-.026, yPi - .012, zP + .01], [-.03, yPi - .05, zP + .02], [.008, yOf(296), zP + .012], [.034, yOf(270), zP - .006], [.03, yPi - .014, zP - .03]], leadK, .0016, rack); cable([[-.075, yPi - .016, zP + .01], [-.07, yPi - .05, zP + .004], [-.04, yOf(290), zP - .02], [-.03, yOf(298), zP - .06]], leadK, .0016, rack);
  fuse(rack); fuse(router);
  // status lights: link and speed over each port in use, the switch's power light, one red Pi light, the other Pi's dark
  const LEDS = [[-.0475, ySw + .003, "g", 0], [PX(0) - .0036, ySw + .0083, "g", 1], [PX(0) + .0036, ySw + .0083, "g", 1], [PX(1) - .0036, ySw + .0083, "g", 1], [PX(1) + .0036, ySw + .0083, "a", 1], [PX(3) - .0036, ySw + .0083, "g", 1], [PX(3) + .0036, ySw + .0083, "a", 0], [-.0668, yPi + .0098, "g", 1, 1], [-.0546, yPi + .0075, "a", 1, 1], [-.0528, yPi - .0105, "r", 0, 2], [.0285, yPi - .0105, "x", 0, 2], [-.0335, yPi - .0105, "w", 0, 1]];
  const LEDC = { g: [0x3dff6a, 2.6], a: [0xffb02a, 2.4], r: [0xff2a1e, 3], w: [0xdfeaff, 1.4], x: [0x3a0a08, .6] };
  const leds = new THREE.InstancedMesh(new THREE.BoxGeometry(.0026, .0018, .001), new THREE.MeshBasicMaterial({ color: 0xffffff }), LEDS.length);
  const ledCol = (c, on) => new THREE.Color(LEDC[c][0]).multiplyScalar(LEDC[c][1] * (on ? 1 : .12)); LEDS.forEach(([x, y, c, b, pi], i) => { const m = new THREE.Matrix4().makeTranslation(x, y, pi ? ZR + .0036 : ZR - .0108); if (pi === 2) m.scale(new THREE.Vector3(1.5, 2.1, 1.6)); leds.setMatrixAt(i, m); leds.setColorAt(i, ledCol(c, true)); }); rack.add(leds);
  const rackGlow = new THREE.PointLight(0x7dff9a, .006, .25, 2); rackGlow.position.set(-.05, ySw, ZR + .03); rack.add(rackGlow);
  const panLight = new THREE.PointLight(0xc9d6f5, .03, .6, 2); panLight.position.set(0, yOf(60), ZR + .2); rack.add(panLight);
  const labHits = []; rack.traverse((n) => { if (n.isMesh) { n.userData.door = "homelab"; labHits.push(n); } });
  fuse(desk.children.length ? (() => { const g = new THREE.Group(); desk.children.slice().forEach((c) => { if (c.isMesh) g.add(c); }); desk.add(g); return g; })() : desk); fuse(shell);

  // contact shadows: where a thing meets the desk the light can't get in, and shadow maps are too coarse to say so
  const aoTex = canvasTex(128, 128, (g) => { g.fillStyle = "#000"; g.fillRect(0, 0, 128, 128); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, "#fff"); gr.addColorStop(.35, "#999"); gr.addColorStop(.7, "#2a2a2a"); gr.addColorStop(1, "#000"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }, false);
  const contact = (w, d, x, y, z, k = .55, rot = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: aoTex, transparent: true, opacity: k, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.rotation.set(-Math.PI / 2, 0, rot); m.position.set(x, y, z); m.renderOrder = 1; S.add(m); return m; };

  // Where the movable things stand. Wide screens have them side by side; upright ones bring the MacBook in under the
  // monitor and the rack in closer, so all three are whole on a phone too. [x, z, turn] for each
  const PLACES = { wide: { rack: [-.575, -.86, .17], lap: [.47, -.6, -.36], dial: [-.27, -.6, 0], mouse: [.215, -.55, -.06], keys: [-.01, -.57, 0] }, tall: { rack: [-.515, -.85, .08], lap: [.13, -.55, -.12], dial: [-.33, -.52, 0], mouse: [.42, -.53, -.1], keys: [-.165, -.69, 0] } };
  const THINGS = { keys: [keys, contact(.36, .16, 0, DY + .0011, 0, .7)], rack: [rack, contact(.36, .3, 0, DY + .0011, 0, .8)], lap: [lap, contact(.4, .31, 0, DY + .0011, 0, .75)], dial: [dial, contact(.095, .095, 0, DY + .0011, 0, .75)], mouse: [mouse, contact(.1, .15, 0, DY + .0011, 0, .75)] };
  mouse.position.y = DY; contact(.1, .1, -.33, SY + .0011, -1.0, .75);
  let placed = null;
  function arrange(name) { if (placed === name) return; placed = name; Object.entries(PLACES[name]).forEach(([k, [x, z, r]]) => THINGS[k].forEach((o, i) => { o.position.x = x; o.position.z = z; if (i) o.rotation.z = r; else o.rotation.y = r; })); SHADOWED.forEach((l) => (l.shadow.needsUpdate = true)); }
  contact(DW, .22, DCX, DY + .0013, ZBACK + .04, .5); contact(.12, .13, MX - .17, DY + .0008, ZBACK + .045, .6); contact(2.5, 1.4, DCX, .003, DZ, .85);

  // ---------------- light ----------------
  const hemi = new THREE.HemisphereLight(0x7f8bb4, 0x141518, .05); S.add(hemi);
  // the bar: two lamps along its length, so objects get the soft doubled edge a strip light gives
  const barLights = [-.12, .12].map((x) => { const l = new THREE.SpotLight(0xfff1e4, 0, 3.2, 1.08, .9, 2); l.userData.x = x; l.position.set(x, -.014, .012); l.target.position.set(x * 1.5, -.5, .3); bar.add(l, l.target); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -.0006; l.shadow.normalBias = .003; l.shadow.radius = 5; l.shadow.camera.near = .02; return l; });
  // a lamp elsewhere in the room, off to the left: low and warm, it shapes the rack's face and the wood
  const fill = new THREE.SpotLight(0xe6e9ee, 0, 6, .145, 1, 1.6); fill.position.set(-1.35, 1.75, 1.25); fill.target.position.set(-.63, .9, -.8); fill.castShadow = true; fill.shadow.mapSize.set(1024, 1024); fill.shadow.bias = -.0006; fill.shadow.normalBias = .004; fill.shadow.radius = 7; S.add(fill, fill.target);
  // the purple: a strip on the back of the desk, washing the wall behind the monitor
  const wash = [-.24, .02].map((x) => { const l = new THREE.SpotLight(0x5f78b8, 0, 1.5, 1.3, 1, 1.7); l.position.set(MX + x, SY + .16, ZW + .12); l.target.position.set(MX + x * 1.6, SY + .34, ZW - .1); S.add(l, l.target); return l; });
  const graze = new THREE.SpotLight(0xf4f0ec, 0, 4.2, .62, .85, 1.6); graze.position.set(-.5, 2.75, ZW + .42); graze.target.position.set(-.3, .7, ZW + .02); graze.castShadow = true; graze.shadow.mapSize.set(1024, 1024); graze.shadow.bias = -.0005; graze.shadow.normalBias = .004; graze.shadow.radius = 9; S.add(graze, graze.target);
  const monLight = new THREE.SpotLight(0x86a0dc, 1, 2, 1.3, 1, 2); monLight.position.set(0, 0, .02); monLight.target.position.set(0, -.25, .8); mon.add(monLight, monLight.target);
  const winLight = new THREE.SpotLight(0x9fb0dc, 14, 8, .5, .6, 1.2); winLight.position.set(wcx + .5, WIN.y1 + .7, ZW - 2.1); winLight.target.position.set(.35, .55, .1);
  winLight.map = rainRT.texture; winLight.castShadow = true; winLight.shadow.mapSize.set(1024, 1024); winLight.shadow.bias = -.0004; winLight.shadow.radius = 4; S.add(winLight, winLight.target);
  const carLight = new THREE.SpotLight(0xfff0dc, 0, 9, .5, .7, 1.1); carLight.map = rainRT.texture; carLight.castShadow = true; carLight.shadow.mapSize.set(512, 512); S.add(carLight, carLight.target);
  const SUN_DIR = new THREE.Vector3(-.42, -.5, .76).normalize(); // in through the window, high and from the right: a patch of sun on the desk and the wall beside it
  const sun = new THREE.DirectionalLight(0xffdcae, 0); sun.target.position.set(.35, DY, -.72); sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, -6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 1, far: 12 }); sun.shadow.bias = -.0003; sun.shadow.radius = 3; S.add(sun, sun.target);
  const skyFill = new THREE.SpotLight(0xdde6f2, 0, 7, 1.15, 1, 1.4); skyFill.position.set(wcx - .1, wcy + .1, ZW + .12); skyFill.target.position.set(-.5, .75, .1); S.add(skyFill, skyFill.target); // the window as a soft source
  const dayFill = new THREE.DirectionalLight(0xe8ebf2, 0); dayFill.position.set(.4, 2.2, 2.4); dayFill.target.position.set(-.1, .9, -.8); S.add(dayFill, dayFill.target);
  // captures only: one far light that is moved round the room for every sample, which is what makes real ambient shade
  const dome = new THREE.DirectionalLight(0xffffff, 0); dome.castShadow = true; dome.shadow.mapSize.set(1024, 1024); Object.assign(dome.shadow.camera, { left: -1.9, right: 1.9, top: 1.6, bottom: -1.6, near: .1, far: 8 }); dome.shadow.bias = -.0006; dome.shadow.normalBias = .004; dome.target.position.set(0, .95, -.7); dome.visible = false; S.add(dome, dome.target);
  // static geometry: shadows are drawn once and again only when the light changes
  const SHADOWED = [...barLights, fill, winLight, sun, graze]; SHADOWED.forEach((l) => { l.shadow.autoUpdate = false; l.shadow.needsUpdate = true; });

  // ---------------- post: HDR, a trace of bloom, a neutral curve, vignette ----------------
  const rtOpts = { type: THREE.HalfFloatType, depthBuffer: false };
  const sceneRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: MOBILE ? 2 : 4 });
  const mips = [0, 1, 2, 3, 4].map(() => new THREE.WebGLRenderTarget(1, 1, rtOpts));
  const VS = `varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
  const down = new THREE.ShaderMaterial({ uniforms: { src: { value: null }, px: { value: new THREE.Vector2() }, thr: { value: 1 }, first: { value: 0 } }, vertexShader: VS, depthTest: false, depthWrite: false,
    fragmentShader: `precision highp float; varying vec2 v; uniform sampler2D src; uniform vec2 px; uniform float thr, first;
      vec3 s(vec2 o){ return texture2D(src, v + o * px).rgb; }
      void main(){ vec3 c = s(vec2(0)) * .5 + (s(vec2(-1, -1)) + s(vec2(1, -1)) + s(vec2(-1, 1)) + s(vec2(1, 1))) * .125;
        if (first > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(thr, thr * 1.8, l); c = min(c, vec3(12.)); }
        gl_FragColor = vec4(c, 1.); }` });
  const up = new THREE.ShaderMaterial({ uniforms: { src: { value: null }, px: { value: new THREE.Vector2() } }, vertexShader: VS, depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending,
    fragmentShader: `precision highp float; varying vec2 v; uniform sampler2D src; uniform vec2 px;
      void main(){ vec3 c = vec3(0); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { float w = (i == 0 ? 2. : 1.) * (j == 0 ? 2. : 1.); c += texture2D(src, v + vec2(i, j) * px).rgb * w; }
        gl_FragColor = vec4(c / 16., 1.); }` });
  const comp = new THREE.ShaderMaterial({ uniforms: { scene: { value: sceneRT.texture }, bloom: { value: mips[0].texture }, exposure: { value: 1 }, bloomK: { value: .1 }, vign: { value: .5 }, t: { value: 0 }, res: { value: new THREE.Vector2() }, fade: { value: 0 }, curve: { value: .3 }, cool: { value: .5 } },
    vertexShader: VS, depthTest: false, depthWrite: false,
    fragmentShader: `precision highp float; varying vec2 v; uniform sampler2D scene, bloom; uniform float exposure, bloomK, vign, t, fade, curve, cool; uniform vec2 res;
      // Khronos PBR Neutral: colours stay what they are until they near white, then roll off gently
      vec3 neutral(vec3 c){ float x = min(c.r, min(c.g, c.b)); float o = x < .08 ? x - 6.25 * x * x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); const float s = .72; if (p < s) return c; float d = 1. - s; float n = 1. - d * d / (p + d - s); c *= n / p; float g = 1. - 1. / (.18 * (p - n) + 1.); return mix(c, vec3(n), g); }
      vec3 srgb(vec3 c){ c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
      void main(){ vec2 d = v - .5;
        vec3 c = texture2D(scene, v).rgb + texture2D(bloom, v).rgb * bloomK;
        c *= exposure * (1. - fade); c *= mix(1., smoothstep(1., .2, length(d * vec2(1.05, 1.1))), vign);
        c = srgb(neutral(c)); c = mix(c, c * c * (3. - 2. * c), curve); // a gentle S: blacks settle, mid tones keep their place
        float lum = dot(c, vec3(.2126, .7152, .0722)); c *= mix(vec3(1.), vec3(.95, .99, 1.06), (1. - smoothstep(0., .45, lum)) * cool); // shadows lean cool, so no brown cast
        c += (fract(sin(dot(v * res + t, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255. * 1.6;
        gl_FragColor = vec4(c, 1.); }` });
  let W = 1, H = 1;
  function sizePost() {
    const pw = Math.max(1, Math.floor(W * R.getPixelRatio())), ph = Math.max(1, Math.floor(H * R.getPixelRatio()));
    sceneRT.setSize(pw, ph); comp.uniforms.res.value.set(pw, ph);
    mips.forEach((m, i) => m.setSize(Math.max(1, pw >> (i + 1)), Math.max(1, ph >> (i + 1))));
  }
  function pass(mat, target) { fsq.material = mat; R.setRenderTarget(target); R.render(postScene, postCam); }
  function bloomPass(from) {
    let src = from;
    mips.forEach((m, i) => { down.uniforms.src.value = src; down.uniforms.first.value = i === 0 ? 1 : 0; down.uniforms.px.value.set(1 / m.width, 1 / m.height).multiplyScalar(i === 0 ? .5 : 1); pass(down, m); src = m.texture; });
    for (let i = mips.length - 2; i >= 0; i--) { up.uniforms.src.value = mips[i + 1].texture; up.uniforms.px.value.set(1 / mips[i + 1].width, 1 / mips[i + 1].height); R.autoClear = false; pass(up, mips[i]); R.autoClear = true; }
  }

  // ---------------- time of day: every value is a blend of night and day, so a switch is a slow change of light ----------------
  const st = { day: html.classList.contains("light") ? 1 : 0, rain: html.dataset.rain === "off" ? 0 : 1, lamp: 1 };
  const tgt = { day: st.day, rain: st.rain, lamp: 1 };
  const mixv = (a, b, k) => a + (b - a) * k;
  const cA = new THREE.Color(), cB = new THREE.Color();
  let shots = false; // true while a still is being made
  function applyLight() {
    const d = st.day, r = st.rain, sunny = d * (1 - r), on = st.lamp, n = 1 - d, barK = on * mixv(1, .25, d);
    barLights.forEach((l) => (l.intensity = 2.7 * barK)); tubeMat.color.setRGB(1, .93, .84).multiplyScalar(mixv(.03, 5, barK)); dialLight.color.setRGB(1, .86, .68).multiplyScalar(mixv(.08, 1.3, on));
    fill.intensity = 12 * n; wash.forEach((l) => (l.intensity = mixv(.1, .02, d))); graze.intensity = mixv(5, 0, d) * on;
    winLight.intensity = mixv(9, 16, d) * mixv(1, .5, sunny); winLight.color.copy(cA.set(0x7f97d8).lerp(cB.set(0xe4ebf6), d));
    sun.intensity = 15 * sunny; skyFill.intensity = mixv(0, 19, d); dayFill.intensity = mixv(0, 1.5, d) * (shots ? .5 : 1);
    const amb = mixv(.13, mixv(2.6, 1.8, sunny), d); hemi.intensity = shots ? amb * .25 : amb; hemi.color.copy(cA.set(0x7f8bb4).lerp(cB.set(0xebe6dd), d)); hemi.groundColor.copy(cA.set(0x131416).lerp(cB.set(0x55514c), d));
    dome.userData.k = amb * 1.15; S.environmentIntensity = mixv(.3, .8, d);
    S.fog.color.copy(cA.set(0x05060a).lerp(cB.set(0x8d94a0), d)); S.fog.density = mixv(.05, .02, d);
    monU.day.value = d; monU.k.value = mixv(1, .95, d) * hoverK.island; lapMat.color.setScalar(mixv(.9, .85, d) * hoverK.terminal); panMat.color.setScalar(mixv(1.5, 1.1, d)); bandMat.color.setRGB(.95, .97, 1).multiplyScalar(mixv(1.25, 1.05, d));
    monLight.intensity = mixv(.85, .25, d); lapLight.intensity = mixv(.009, 0, d); panLight.intensity = mixv(.022, .004, d);
    glassU.day.value = d; glassU.rain.value = r; glassU.sun.value = sunny;
    comp.uniforms.exposure.value = mixv(1.25, 1.1, d) * (MOBILE ? 1.06 : 1); comp.uniforms.bloomK.value = mixv(.07, .04, d); down.uniforms.thr.value = mixv(1.1, 1.6, d); comp.uniforms.vign.value = mixv(.5, .3, d); comp.uniforms.curve.value = mixv(.3, .12, d); comp.uniforms.cool.value = mixv(.8, .3, d);
  }
  const hoverK = { island: 1, terminal: 1 };
  function themeTargets() { tgt.day = html.classList.contains("light") ? 1 : 0; tgt.rain = html.dataset.rain === "off" ? 0 : 1; }

  // ---------------- camera: one composition, framed for wide and for upright screens ----------------
  const P = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 34 };
  // fit: half the clear width (beside the rail) over the height at which rack, monitor and MacBook are all whole. On a
  // narrower window the view widens by up to `room`, which is also how much more the still pictures show than a screen
  // needs. css/env.css places them with the same numbers (--fit, --room, --sw, --most), so 3D and Still stay in step.
  const SET = {
    wide: { pos: [-.1, 1.15, 1.22], look: [-.02, .9, -.9], fov: 36.8, fit: .644, room: 1.15, sw: 2.2, deep: { pos: [-.5, 1.08, .0], look: [-.6, .93, -.9] }, work: { pos: [-.12, 1.42, .6], look: [-.04, 1.38, -1] } },
    tall: { pos: [-.17, 1.32, 1.49], look: [-.16, 1.2, -.9], fov: 58, fit: .231, room: 1.06, sw: .62, deep: { pos: [-.55, 1.12, .25], look: [-.56, .95, -.9] }, work: { pos: [-.2, 1.45, .9], look: [-.15, 1.4, -1] } }
  };
  // between the two: windows with room for the rail or for the wide desk, but not for both. The upright arrangement,
  // from the same spot, placed in what is left beside the rail; its picture is wider, because it runs on under the rail
  SET.mid = { ...SET.tall, fit: .245, room: 1.2, sw: 1.05, most: 1.5 };
  let pose = SET.wide, fovNow = pose.fov, rail = 280, shiftY = 0;
  function size() {
    W = innerWidth; H = innerHeight; const shape = Q.get("plate") || window.ENV_SHAPE(), tall = shape !== "wide";
    pose = SET[shape]; rail = W > 900 && !Q.has("plate") ? parseFloat(getComputedStyle(html).getPropertyValue("--rail")) || 280 : 0; arrange(tall ? "tall" : "wide");
    shiftY = tall ? H * .07 : 0;
    const zoom = Q.has("plate") ? 1 / pose.room : Math.max(1 / pose.room, (W + rail) / (pose.sw * pose.room * H), Math.min(pose.most || 1, (W - rail) / 2 / H / pose.fit));
    fovNow = 2 * Math.atan(Math.tan(pose.fov * Math.PI / 360) / zoom) * 180 / Math.PI;
    R.setPixelRatio(dprCap); R.setSize(W, H, false);
    cam.aspect = (W + rail) / (H + shiftY * 2); cam.fov = fovNow; // with a view offset, aspect is the full virtual view's
    // put the optical centre in the middle of what is left of the rail, and a little high on phones
    cam.setViewOffset(W + rail, H + shiftY * 2, 0, shiftY * 2, W, H);
    cam.updateProjectionMatrix(); sizePost(); wake();
  }
  const V = (a) => new THREE.Vector3(...a);
  let px = 0, py = 0, tx = 0, ty = 0, prog = 0, tprog = 0, fly = null;
  function frameCam(dt, t) {
    const k = 1 - Math.exp(-dt * 2.6); px += (tx - px) * k; py += (ty - py) * k;
    prog += (tprog - prog) * (1 - Math.exp(-dt * 4));
    const e = prog * prog * (3 - 2 * prog);
    P.pos.copy(V(pose.pos)).lerp(V(pose.deep.pos), e); P.look.copy(V(pose.look)).lerp(V(pose.deep.look), e);
    const br = CALM ? 0 : 1;
    P.pos.x += px * .07 + Math.sin(t * .21) * .008 * br; P.pos.y += -py * .04 + Math.sin(t * .17 + 1) * .005 * br;
    P.look.x += px * .02; P.look.y -= py * .012;
    let fov = fovNow;
    if (fly) { // into a screen: the camera ends square to it, close enough that it fills the frame
      const f = Math.min(1, (performance.now() - fly.t0) / 1000), s = f * f * f * (f * (f * 6 - 15) + 10);
      P.pos.lerp(fly.pos, s); P.look.lerp(fly.look, s); fov = mixv(fov, fly.fov, s); fly.glow = s;
    }
    cam.position.copy(P.pos); cam.lookAt(P.look); if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
  function enter(kind) {
    const scr = kind === "island" ? monScreen : lapScreen, c = new THREE.Vector3(), n = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion();
    scr.getWorldPosition(c); scr.getWorldQuaternion(q); n.applyQuaternion(q);
    fly = { kind, t0: performance.now(), pos: c.clone().addScaledVector(n, kind === "island" ? .47 : .25), look: c.clone(), fov: pose.fov * .82, glow: 0 };
    setDoor(null); wake();
  }
  function reset() { fly = null; hoverK.island = hoverK.terminal = 1; comp.uniforms.fade.value = 0; wake(); }

  // ---------------- doors and switches ----------------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const lampHits = []; [bar, dial].forEach((g) => g.traverse((n) => n.isMesh && (n.userData.door = "lamp", lampHits.push(n))));
  glass.userData.door = "window";
  const HITS = [monScreen, lapScreen, ...labHits, ...lampHits, glass];
  const LABEL = { island: "pi's island", terminal: "The terminal", homelab: "Homelab, in Work", lamp: () => (tgt.lamp ? "Light off" : "Light on"), window: () => (tgt.rain ? "Stop the rain" : "Let it rain") };
  let door = null, armed = null, armT = 0;
  function pick(x, y) { ndc.set((x / W) * 2 - 1, -(y / H) * 2 + 1); ray.setFromCamera(ndc, cam); const h = ray.intersectObjects(HITS, false)[0]; return h ? h.object.userData.door : null; }
  function setDoor(d, x, y) {
    if (d !== door) { door = d; document.body.style.cursor = d ? "pointer" : "";
      const l = d ? (typeof LABEL[d] === "function" ? LABEL[d]() : LABEL[d]) : ""; tip.innerHTML = d ? `${l}${/island|terminal|homelab/.test(d) ? " " + ARROW : ""}` : ""; tip.classList.toggle("on", !!d); }
    if (d && x !== undefined) { tip.style.left = x + "px"; tip.style.top = y + 24 + "px"; }
  }
  const blocked = (e) => e.target !== cv || html.classList.contains("menu-open") || fly || scrollY > H * .5;
  function aim(e) {
    tx = (e.clientX / W - .5) * 2; ty = (e.clientY / H - .5) * 2;
    lastInput = performance.now(); wake();
  }
  function onMove(e) {
    aim(e);
    if (e.pointerType === "touch") return;
    if (blocked(e)) { setDoor(null); return; }
    setDoor(pick(e.clientX, e.clientY), e.clientX, e.clientY);
  }
  function act(d) {
    if (d === "island" || d === "terminal") window.enterDoor ? window.enterDoor(d) : (location.href = LINKS[d]);
    else if (d === "homelab") window.openWork && window.openWork("homelab");
    else if (d === "lamp") { tgt.lamp = tgt.lamp ? 0 : 1; setDoor(null); }
    else if (d === "window") { window.ENV_SET ? window.ENV_SET("rain", tgt.rain ? "off" : "on") : null; setDoor(null); }
  }
  function onClick(e) {
    if (blocked(e)) return;
    const d = pick(e.clientX, e.clientY); if (!d) { armed = null; setDoor(null); return; }
    // on touch the first tap names the door, a second tap on it goes in
    if (e.pointerType === "touch" || TOUCH) { if (armed !== d || performance.now() - armT > 4000) { armed = d; armT = performance.now(); door = null; setDoor(d, e.clientX, e.clientY); return; } }
    armed = null; act(d);
  }
  addEventListener("pointermove", onMove, { passive: true, signal }); cv.addEventListener("click", onClick);
  el.style.pointerEvents = "auto"; // the canvas takes clicks only while the room is live
  cv.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch") aim(e); }, { passive: true, signal });


  // ---------------- loop ----------------
  let raf = 0, running = false, last = performance.now(), acc = 0, n = 0, slow = 0, blinkT = 0, frameNo = 0, carT = 9, car = null, time = STILL ? 7.6 : 0, ready = false;
  const demos = Array.from(document.querySelectorAll(".wmedia video"));
  const demoInterval = 100; // milliseconds between draws for an idle video backdrop
  let lastDraw = 0, lastScroll = -Infinity, lastInput = -Infinity, lastMotion = -Infinity;
  function roomInterval(now) {
    if (CALM || fly) return 0;
    // Bridge short gaps between input events, then follow the actual easing.
    // A single pointer event can move the camera for several seconds.
    const interacting = now - lastInput < 160 || Math.abs(tx - px) > .002 || Math.abs(ty - py) > .002 ||
      Math.abs(tgt.day - st.day) > .002 || Math.abs(tgt.rain - st.rain) > .002 || Math.abs(tgt.lamp - st.lamp) > .002;
    const moving = interacting || Math.abs(tprog - prog) > .002;
    if (moving) lastMotion = now;

    // Leave headroom for compositing while scrolling. A new pointer gesture
    // interrupts the momentum guard after a 40 ms gap in wheel/scroll events.
    const sinceScroll = now - lastScroll;
    if (sinceScroll < 340 && (sinceScroll < 40 || lastInput <= lastScroll)) {
      return 1000 / (interacting || scrollY <= H * 1.25 ? 60 : 30);
    }
    if (moving) return 0;
    if (scrollY > H * .9 && demos.some(v => !v.paused)) {
      // Ease into the idle interval over 750 ms. Input bypasses it immediately.
      return demoInterval * Math.min(1, (now - lastMotion) / 750);
    }
    // Preserve the original one-in-three idle cadence below the room.
    return scrollY > H * 1.25 ? null : 0;
  }
  // nothing to draw while the tab is hidden or pi's island covers the page
  const vis = () => !document.hidden && !signal.aborted && !html.classList.contains("in-world") && !html.classList.contains("menu-open");
  function wake() { if (!running && vis()) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); } }
  function frame(now) {
    try { loop(now); } catch (err) { failed(); console.error(err); }
  }
  function loop(now) {
    if (!vis()) { running = false; return; }
    const interval = Math.min(.05, (now - last) / 1000); last = now; frameNo++;
    if (!CALM) time += interval;
    const budget = roomInterval(now);
    // Allow 1 ms for timestamp rounding. Only idle, non-video sections
    // use the frame counter instead of a time budget.
    const skip = budget === null ? frameNo % 3 : now - lastDraw < budget - 1;
    if (skip) { raf = requestAnimationFrame(frame); return; }
    // Animate by elapsed time. Intentional skips are not slow frames for the governor.
    const dt = budget && lastDraw ? Math.min(.15, (now - lastDraw) / 1000) : interval;
    lastDraw = now;
    const ek = 1 - Math.exp(-dt * 1.6);
    st.day += (tgt.day - st.day) * ek; st.rain = CALM ? tgt.rain : st.rain + (tgt.rain - st.rain) * ek; st.lamp += (tgt.lamp - st.lamp) * (1 - Math.exp(-dt * 9));
    hoverK.island += (((door === "island" || (fly && fly.kind === "island")) ? 1.22 + (fly ? fly.glow * .35 : 0) : 1) - hoverK.island) * (1 - Math.exp(-dt * 8));
    hoverK.terminal += (((door === "terminal" || (fly && fly.kind === "terminal")) ? 1.3 + (fly ? fly.glow * .4 : 0) : 1) - hoverK.terminal) * (1 - Math.exp(-dt * 8));
    if (Math.abs(tgt.day - st.day) > .002 || Math.abs(tgt.lamp - st.lamp) > .002) SHADOWED.forEach((l) => (l.shadow.needsUpdate = true));
    applyLight();
    glassU.t.value = time; monU.t.value = time;
    frameCam(dt, time);
    // a car passes outside every so often: its lights cross the ceiling through the wet glass
    carT -= dt;
    if (carT < 0 && !CALM && !car) { car = { t: 0, dir: Math.random() > .5 ? 1 : -1 }; carT = 22 + Math.random() * 26; }
    if (car) { car.t += dt / 3.8; const u = car.t, x = wcx + car.dir * (2.6 - u * 5.2);
      carLight.position.set(x, .3, ZW - 3.2); carLight.target.position.set(wcx - car.dir * (.8 - u * 1.6), 2.6, 1.2);
      carLight.intensity = Math.sin(Math.min(1, u) * Math.PI) * 11 * (1 - st.day); if (u >= 1) { car = null; carLight.intensity = 0; } }
    carLight.shadow.autoUpdate = !!car;
    // traffic on the switch: only the link lights flicker
    blinkT += dt; if (blinkT > .11 && !STILL) { blinkT = 0; LEDS.forEach((l, i) => l[3] && Math.random() < .3 && leds.setColorAt(i, ledCol(l[2], Math.random() > .3))); leds.instanceColor.needsUpdate = true; }
    if (budget === demoInterval || frameNo % 3 === 0 || STILL) drawLaptop(time);
    if (fly) comp.uniforms.fade.value = Math.max(0, (performance.now() - fly.t0 - 650) / 450);
    draw(sceneRT, sceneRT.texture);
    if (!ready) { ready = true; window.__envReady = true; window.__envReadyAt = performance.now(); el.classList.add("is-live"); html.classList.add("room-live"); }
    // governor: if frames run long for a while, render fewer pixels
    acc += interval; n++; if (acc > 1) { if (acc / n > .022 && dprCap > .8) { if (++slow > 1) { dprCap = Math.max(.75, dprCap - .25); size(); slow = 0; } } else slow = 0; acc = 0; n = 0; }
    if (CALM && !fly && Math.abs(tgt.day - st.day) < .002 && Math.abs(tgt.lamp - st.lamp) < .002 && Math.abs(tprog - prog) < .002) { running = false; return; }
    raf = requestAnimationFrame(frame);
  }
  function draw(target, source) { // rain mask, the scene into HDR, bloom, composite
    fsq.material = rainMask; R.setRenderTarget(rainRT); R.render(postScene, postCam);
    R.setRenderTarget(target); R.render(S, cam);
    finish(source);
  }
  function finish(source) { comp.uniforms.scene.value = source; bloomPass(source); comp.uniforms.t.value = (frameNo % 64); pass(comp, null); }

  // ---------------- a still: the same frame, taken slowly ----------------
  // Many exposures are averaged. Between them the light bar's sample slides along the bar, the other lamps move inside
  // their own size, the ambient light moves round the room, and the camera shifts inside its aperture. So shadows
  // soften with distance, corners darken, and what is off the focal plane goes gently soft, which one live frame can't do.
  async function still(N = 256, aperture = .0035) {
    running = true; shots = true; STILLS.on = true; applyLight(); frameCam(0, time); drawLaptop(time); dome.visible = true; const r = rnd(1234567), ha = (i, b) => { let f = 1, x = 0; while (i > 0) { f /= b; x += f * (i % b); i = Math.floor(i / b); } return x; };
    const sum = new THREE.WebGLRenderTarget(sceneRT.width, sceneRT.height, { type: THREE.FloatType, depthBuffer: false });
    const addMat = new THREE.ShaderMaterial({ uniforms: { src: { value: sceneRT.texture }, k: { value: 1 / N } }, vertexShader: VS, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true, fragmentShader: `precision highp float; varying vec2 v; uniform sampler2D src; uniform float k; void main(){ gl_FragColor = vec4(min(texture2D(src, v).rgb, vec3(24.)) * k, 1.); }` });
    const home = cam.position.clone(), focus = P.look.clone(); { const dir = P.look.clone().sub(home).normalize(), c = new THREE.Vector3(); monScreen.getWorldPosition(c); focus.copy(home).addScaledVector(dir, c.sub(home).dot(dir)); }
    const right = new THREE.Vector3(), upv = new THREE.Vector3(), fp = fill.position.clone(), sp = winLight.position.clone(), sunp = sun.position.clone(), mp = monLight.position.clone(), bp = barLights.map((l) => l.position.clone()), tp = barLights.map((l) => l.target.position.clone()), v0 = { ...cam.view };
    const soft = SHADOWED.map((l) => l.shadow.radius); SHADOWED.forEach((l) => (l.shadow.radius = 1.5));
    R.setRenderTarget(sum); R.setClearColor(0x000000, 0); R.clear();
    for (let i = 0; i < N; i++) {
      const a = ha(i + 1, 2), b = ha(i + 1, 3), c = ha(i + 1, 5), e = ha(i + 1, 7), jit = (s) => (r() - .5) * s;
      barLights.forEach((l, j) => { const x = (j ? 0 : -.5) * BARW + (a * .5) * BARW; l.position.set(x, bp[j].y, bp[j].z + jit(.006)); l.target.position.set(x * 1.1, tp[j].y, tp[j].z); });
      { const q = Math.sqrt(b) * .2, w = c * 6.283; fill.position.copy(fp).add(new THREE.Vector3(Math.cos(w) * q, Math.sin(w) * q, jit(.1))); }
      winLight.position.copy(sp).add(new THREE.Vector3(jit(.5), jit(.5), 0)); sun.position.copy(sunp).add(new THREE.Vector3(jit(.07), jit(.07), jit(.07))); monLight.position.set((b - .5) * .56, (e - .5) * .3, mp.z);
      { const u = c * 1.0, w = e * 6.283, y = .12 + .88 * u, s = Math.sqrt(1 - y * y * .98); const dir = new THREE.Vector3(Math.cos(w) * s, y, Math.abs(Math.sin(w)) * s + .15).normalize(); dome.position.copy(dome.target.position).addScaledVector(dir, 4); dome.intensity = dome.userData.k * (1 + dir.y * .6); dome.color.copy(hemi.color); }
      SHADOWED.forEach((l) => (l.shadow.needsUpdate = true)); dome.shadow.needsUpdate = true;
      cam.position.copy(home); cam.lookAt(P.look); cam.updateMatrixWorld(); right.setFromMatrixColumn(cam.matrixWorld, 0); upv.setFromMatrixColumn(cam.matrixWorld, 1);
      { const q = Math.sqrt(ha(i + 1, 11)) * aperture, w = ha(i + 1, 13) * 6.283; cam.position.addScaledVector(right, Math.cos(w) * q).addScaledVector(upv, Math.sin(w) * q); cam.lookAt(focus); }
      cam.setViewOffset(v0.fullWidth, v0.fullHeight, v0.offsetX + (a - .5), v0.offsetY + (b - .5), v0.width, v0.height);
      fsq.material = rainMask; R.setRenderTarget(rainRT); R.render(postScene, postCam); R.setRenderTarget(sceneRT); R.render(S, cam);
      R.autoClear = false; pass(addMat, sum); R.autoClear = true; if (i % 8 === 7) await new Promise((ok) => setTimeout(ok));
    }
    SHADOWED.forEach((l, i) => (l.shadow.radius = soft[i])); cam.position.copy(home); cam.lookAt(P.look); cam.setViewOffset(v0.fullWidth, v0.fullHeight, v0.offsetX, v0.offsetY, v0.width, v0.height); cam.updateMatrixWorld();
    finish(sum.texture); return cv.toDataURL("image/png"); // the room is reloaded for the next one
  }
  // where the doors are on screen, as fractions of the frame: the still picture's click areas are placed from these
  function spots() { cam.updateMatrixWorld(); const r4 = (x) => +x.toFixed(4), rect = (o, w, h, cx = 0, cy = 0, cz = 0) => { const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => new THREE.Vector3(cx + a * w / 2, cy + b * h / 2, cz).applyMatrix4(o.matrixWorld).project(cam)).map((q) => [q.x * .5 + .5, .5 - q.y * .5]); const x = p.map((q) => q[0]), y = p.map((q) => q[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)].map(r4); };
    return { island: rect(monScreen, .598, .3364), terminal: rect(lapScreen, .3022, .1962), homelab: rect(rack, RW, RH + .07, 0, RH / 2 + .035, ZR) }; }
  const STILLS = { on: false };
  const onTheme = () => { lastInput = performance.now(); themeTargets(); wake(); };
  motion.addEventListener("change", () => { CALM = STILL || motion.matches; wake(); }, { signal });
  document.addEventListener("themechange", onTheme, { signal }); document.addEventListener("raintoggle", onTheme, { signal });
  document.addEventListener("visibilitychange", wake, { signal });
  // Trackpad momentum can continue at the page boundary without a scroll
  // event. Keep the room paced until that input stops, without moving the page.
  const paceScroll = () => { lastScroll = performance.now(); };
  addEventListener("wheel", paceScroll, { passive: true, signal });
  const onScroll = (event) => {
    if (event) paceScroll();
    tprog = Math.min(1, scrollY / (innerHeight * 1.2)); wake();
  };
  addEventListener("scroll", onScroll, { passive: true, signal }); addEventListener("resize", size, { signal });
  const mo = new MutationObserver(wake); mo.observe(html, { attributes: true, attributeFilter: ["class"] });
  signal.addEventListener("abort", () => { mo.disconnect(); cancelAnimationFrame(raf); }, { once: true });
  if (CALM) { st.day = tgt.day; st.rain = tgt.rain; }
  size(); onScroll(); applyLight(); drawLaptop(time); wake();
  const api = { enter, reset, still, spots, debug: { S, R, P, SET, size, monLight, barLights, fill, wash, winLight, carLight, sun, skyFill, dayFill, hemi, cam, wall, rack, desk, mon, lap, glass, comp, THREE, applyLight, get rain() { return st.rain; }, get pictures() { return picturesLeft; }, get dpr() { return dprCap; } }, dispose() { // switching the room off gives back the GPU memory, not just the frames
      if (signal.aborted) return;
      if (window.__room === api) window.__room = null;
      try {
        S.traverse((n) => {
          if (n.geometry) n.geometry.dispose();
          if (n.material) [].concat(n.material).forEach((m) => {
            Object.values(m).forEach((v) => v && v.isTexture && v.dispose()); m.dispose();
          });
        });
        [sceneRT, rainRT, ...mips].forEach((t) => t.dispose());
        monU.night.value.dispose(); monU.dayT.value.dispose();
        if (S.environment) S.environment.dispose();
        pm.dispose();
      } finally { release(); }
    } };
  window.__room = api;
  return api;
}