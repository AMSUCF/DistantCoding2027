/* core.js: the workbench everything else in this game is built on.
   Plain scripts, no build step. Every file adds one part to the global SSM
   ("Sunshine State Machine") and registers itself with SSM.module().

   What is in here: small maths helpers, the event bus, the palette, the shared
   materials, a Builder that turns thousands of simple shapes into a few big
   meshes, painted signs, collision, input, and the main loop. */
'use strict';
const SSM = window.SSM = {};
(() => {
const T = THREE;

/* ---------- maths ---------- */
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const inv = (a, b, v) => clamp((v - a) / (b - a));
const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);
const easeIn = (t) => Math.pow(clamp(t), 3);
/* Frame-rate independent follow: moves a towards b, faster when `rate` is larger. */
const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
const wrapAngle = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const dampAngle = (a, b, rate, dt) => a + wrapAngle(b - a) * (1 - Math.exp(-rate * dt));
/* A repeatable random number source, so the city is the same city every time. */
const rng = (seed = 1) => {
  let s = seed >>> 0 || 1;
  const f = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (a, b) => a + (b - a) * f(); f.int = (a, b) => Math.floor(f.range(a, b + 1)); f.pick = (arr) => arr[Math.floor(f() * arr.length)]; f.chance = (p) => f() < p;
  return f;
};
Object.assign(SSM, { TAU, clamp, lerp, inv, smooth, easeOut, easeIn, damp, dampAngle, wrapAngle, rng });

/* ---------- events, flags ---------- */
const subs = {};
SSM.on = (name, fn) => { (subs[name] = subs[name] || []).push(fn); };
SSM.emit = (name, data) => { (subs[name] || []).forEach(fn => SSM.safe('event ' + name, () => fn(data))); };
SSM.issues = [];
SSM.safe = (where, fn) => { try { return fn(); } catch (e) {
  const m = where + ': ' + (e && e.message); if (!SSM.issues.includes(m)) { SSM.issues.push(m); console.error('[ssm]', where, e); } } };
const params = new URLSearchParams(location.search);
SSM.params = params;
SSM.dev = params.has('dev');
SSM.store = { get(k, d) { try { const v = localStorage.getItem('ssm.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('ssm.' + k, JSON.stringify(v)); } catch (e) { /* storage may be off */ } } };

/* ---------- palette: citrus, swamp, sky, storm ---------- */
SSM.C = {
  orange: '#ff7a1a', tangerine: '#ff9b3d', grapefruit: '#ff5d5d', lemon: '#ffd23f', lime: '#b6d94c', gator: '#2f7d4f', gatorDark: '#1d4d37',
  palm: '#3f9a4b', palmLight: '#7cbf4a', grass: '#78a83e', grassDry: '#a9b154', oak: '#4c7a3a', bark: '#8a6a4c', moss: '#9fb08a',
  sand: '#f0dcae', stucco: '#f6e3c5', cream: '#fff4dc', coral: '#ff8f73', aqua: '#4cc9c4', teal: '#138f96', sky: '#58b7ee', ocean: '#1a8aa5',
  asphalt: '#4b4d55', line: '#f7f1de', concrete: '#c9c3b5', concreteDark: '#8f8b82', cone: '#ff6a13', steel: '#9aa4ad',
  storm: '#1b2140', stormMid: '#3a4566', ink: '#17172a', white: '#ffffff', brick: '#b5563c', roof: '#c96a4a', flamingo: '#ff8fb1', red: '#e23d3d'
};
/* The seven states of the machine. One colour each, used by the HUD, the map and the markers. */
SSM.STATES = [
  { id: 'type', name: 'TYPE', color: '#7fe08a', place: 'CAMPUS' }, { id: 'click', name: 'CLICK', color: '#ffd23f', place: 'TOOLBOX ROW' },
  { id: 'paste', name: 'PASTE', color: '#ff8fb1', place: 'THE DRIVE-THRU' }, { id: 'approve', name: 'APPROVE', color: '#ff7a1a', place: 'I-4' },
  { id: 'orchestrate', name: 'ORCHESTRATE', color: '#4cc9c4', place: 'SYNERGY KINGDOM' }, { id: 'judge', name: 'JUDGE', color: '#9d8cff', place: 'THE EYE' },
  { id: 'read', name: 'READ', color: '#fff4dc', place: 'THE CONVENTION' }
];

/* ---------- quality ----------
   plain: how soon distant things switch to their simpler versions (1 is normal).
   face: how near a person must be, in metres, to get the most detailed face. */
const QUALITY = {
  low: { px: 0.75, shadow: 1024, shadowRange: 70, bloom: false, msaa: 0, crowd: 26, traffic: 14, foliage: 0.45, rain: 2500, far: 1100, plain: 3.2, face: 2.4 },
  medium: { px: 1, shadow: 2048, shadowRange: 95, bloom: true, msaa: 2, crowd: 44, traffic: 22, foliage: 0.8, rain: 6000, far: 1700, plain: 1.4, face: 6.2 },
  high: { px: 1.5, shadow: 4096, shadowRange: 120, bloom: true, msaa: 4, crowd: 60, traffic: 30, foliage: 1, rain: 9000, far: 2400, plain: 0.7, face: 6.2 }
};
SSM.qualityName = params.get('q') || SSM.store.get('quality', 'medium');
if (!QUALITY[SSM.qualityName]) SSM.qualityName = 'medium';
SSM.quality = Object.assign({}, QUALITY[SSM.qualityName]);

/* ---------- shared uniforms: one place to change the weather for every surface ---------- */
SSM.u = {
  uTime: { value: 0 }, uWind: { value: 0.25 }, uWindDir: { value: new T.Vector2(1, 0.3).normalize() },
  uWet: { value: 0 },    /* 0 dry, 1 soaked: surfaces darken and shine */
  uNight: { value: 0.15 }, /* 0 noon, 1 night: how strongly windows and signs glow */
  uPower: { value: 1 }   /* 1 the grid is up, 0 blackout: everything plugged in goes dark */
};

/* ---------- materials ----------
   matte  painted, plaster, cloth        gloss  car paint, plastic
   metal  steel, chrome                  glass  dark reflective glass
   leaf   anything that moves in wind    glow   lit by the grid (goes out in a blackout)
   lamp   has its own battery            tower / office / stucco  walls with windows */
const mats = SSM.mats = {};
const patchCommon = (m, o = {}) => {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, SSM.u);
    sh.vertexShader = 'uniform float uTime,uWind;uniform vec2 uWindDir;\nvarying vec3 vWPos;varying vec3 vWNor;\n' + sh.vertexShader;
    let v = '';
    if (o.wind) v += `
      { vec4 wp0 = vec4(transformed,1.0);
        #ifdef USE_INSTANCING
          wp0 = instanceMatrix * wp0;
        #endif
        wp0 = modelMatrix * wp0;
        float hgt = max(0.0, transformed.y);
        float gust = 0.55 + 0.45*sin(uTime*1.3 + wp0.x*0.045 + wp0.z*0.06);
        float sway = sin(uTime*2.1 + wp0.x*0.31 + wp0.z*0.27 + hgt*0.35)*0.35 + 0.65*gust;
        float flut = sin(uTime*9.0 + wp0.x*2.1 + wp0.y*3.3 + wp0.z*1.7);
        float amt = uWind*hgt*hgt*0.0065*sway;
        transformed.x += uWindDir.x*amt + flut*uWind*0.035*min(hgt*0.4,1.5);
        transformed.z += uWindDir.y*amt + flut*uWind*0.028*min(hgt*0.4,1.5);
        transformed.y -= amt*0.22; }`;
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + v)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      { vec4 w4 = vec4(transformed,1.0); vec3 n3 = objectNormal;
        #ifdef USE_INSTANCING
          w4 = instanceMatrix * w4; n3 = mat3(instanceMatrix) * n3;
        #endif
        vWPos = (modelMatrix * w4).xyz; vWNor = normalize(mat3(modelMatrix) * n3); }`);
    sh.fragmentShader = 'uniform float uTime,uWet,uNight,uPower;varying vec3 vWPos;varying vec3 vWNor;\n' + (o.head || '') + sh.fragmentShader;
    if (o.color) sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + o.color);
    if (o.wet !== false) sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      { float up = clamp(vWNor.y,0.0,1.0); float w = uWet*(0.35+0.65*up); diffuseColor.rgb *= 1.0-0.38*w; roughnessFactor = mix(roughnessFactor, 0.16, w*0.85); ${o.rough || ''} }`);
    if (o.emit) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + o.emit);
    if (o.extra) o.extra(sh);
  };
  m.customProgramCacheKey = () => (o.key || m.name) + (o.wind ? 'w' : '');
  return m;
};
SSM.patchMaterial = patchCommon;
const std = (name, p, o) => { const m = new T.MeshStandardMaterial(Object.assign({ vertexColors: true }, p)); m.name = name; patchCommon(m, Object.assign({ key: name }, o)); mats[name] = m; return m; };
std('matte', { roughness: 0.88, metalness: 0 });
std('gloss', { roughness: 0.28, metalness: 0.08, envMapIntensity: 1.1 });
std('metal', { roughness: 0.32, metalness: 0.85 });
std('glass', { roughness: 0.06, metalness: 0.55, envMapIntensity: 1.5 });
/* paint: those four in one, with the finish kept on each corner. Scenery wears this, so that a building
   made of plaster, steel and glass is one draw and not four. The Builder does the sorting. */
const FINISH = { matte: [0.88, 0], gloss: [0.28, 0.08], metal: [0.32, 0.85], glass: [0.06, 0.55] };
std('paint', { roughness: 1, metalness: 1 }, { extra: (sh) => {
  sh.vertexShader = 'attribute vec2 finish;varying vec2 vFinish;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;');
  sh.fragmentShader = 'varying vec2 vFinish;\n' + sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vFinish.x;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vFinish.y;'); } });
std('leaf', { roughness: 0.75, side: T.DoubleSide }, { wind: true });
/* Glow: ignores lighting, feeds the bloom. */
const glowMat = (name, power) => { const m = new T.MeshBasicMaterial({ vertexColors: true }); m.name = name; m.toneMapped = true;
  patchCommon(m, { key: name, wet: false, color: power ? 'diffuseColor.rgb *= mix(0.045, 1.0, uPower) * (1.0 + 1.6*uNight);' : 'diffuseColor.rgb *= (1.15 + 1.6*uNight);' }); mats[name] = m; };
glowMat('glow', true); glowMat('lamp', false);
/* Walls with windows. UVs are in metres, so any box can wear them. */
const facade = (name, cw, ch, fw, fh, glass, lit, base) => std(name, { roughness: 0.8, metalness: 0 }, {
  head: 'float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}\nfloat gWin;float gLit;\n',
  color: `{ gWin = 0.0; gLit = 0.0; vec2 uvm = vMetre; if (abs(vWNor.y) < 0.5) { vec2 cell = floor(uvm/vec2(${cw.toFixed(2)},${ch.toFixed(2)})); vec2 f = fract(uvm/vec2(${cw.toFixed(2)},${ch.toFixed(2)}));
      vec2 e = fwidth(uvm)/vec2(${cw.toFixed(2)},${ch.toFixed(2)}); vec2 lo = vec2(${((1 - fw) / 2).toFixed(3)},${((1 - fh) / 2).toFixed(3)});
      vec2 a = smoothstep(lo-e,lo+e,f)*(1.0-smoothstep(1.0-lo-e,1.0-lo+e,f)); float fade = 1.0-smoothstep(0.35,0.9,max(e.x,e.y));
      gWin = mix(${(fw * fh).toFixed(3)}, a.x*a.y, fade) * step(${base.toFixed(2)}, uvm.y);
      float r = h21(cell + floor(vWPos.xz*0.02)); gLit = step(1.0-${lit.toFixed(2)}, r)*gWin;
      vec3 gl = ${glass}; gl *= 0.75+0.5*h21(cell*1.7); diffuseColor.rgb = mix(diffuseColor.rgb, gl, gWin); } }`,
  rough: 'roughnessFactor = mix(roughnessFactor, 0.08, gWin);',
  emit: 'totalEmissiveRadiance += gLit*uPower*uNight*mix(vec3(1.0,0.72,0.38),vec3(0.75,0.9,1.0),step(0.8,h21(floor(vMetre*0.21))))*1.5;',
  extra: (sh) => { sh.vertexShader = 'attribute vec2 metre;varying vec2 vMetre;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMetre = metre;'); sh.fragmentShader = 'varying vec2 vMetre;\n' + sh.fragmentShader; }
});
facade('tower', 2.4, 3.6, 0.88, 0.8, 'vec3(0.10,0.20,0.27)', 0.42, 0.5);
facade('office', 3.2, 3.6, 0.62, 0.5, 'vec3(0.10,0.17,0.22)', 0.4, 0.8);
facade('stucco', 4.2, 3.2, 0.34, 0.46, 'vec3(0.12,0.18,0.22)', 0.5, 0.3);
const WINDOWED = { tower: 1, office: 1, stucco: 1 };

/* ---------- the Builder ----------
   Give it boxes, cylinders and spheres; it bakes them into one mesh per
   material. x, z are the centre; y is the BOTTOM for boxes, cylinders and
   cones, and the CENTRE for spheres. Rotations are in radians. */
const units = {};
/* Every shape is modelled once and kept. Corners that sit in the same place and
   face the same way are shared, so a rounded box costs 220 points, not 900.
   `far` lists plainer versions for when the shape is small on screen:
   [how to make it, how far its outline strays from the real one, in metres]. */
const unit = (key, make, far) => {
  if (units[key]) return units[key]; const seen = new Map(), p = [], n = [];
  const take = (g) => { if (!g.attributes.normal) g.computeVertexNormals(); const a = g.attributes.position.array, b = g.attributes.normal.array, id = [], out = [];
    for (let i = 0; i < a.length; i += 3) { const k = Math.round(a[i] * 2e4) + ',' + Math.round(a[i + 1] * 2e4) + ',' + Math.round(a[i + 2] * 2e4) + ',' + Math.round(b[i] * 500) + ',' + Math.round(b[i + 1] * 500) + ',' + Math.round(b[i + 2] * 500); let v = seen.get(k); if (v === undefined) { seen.set(k, v = p.length / 3); p.push(a[i], a[i + 1], a[i + 2]); n.push(b[i], b[i + 1], b[i + 2]); } id.push(v); }
    if (g.index) for (const q of g.index.array) out.push(id[q]); else for (const q of id) out.push(q); return out; };
  const i = take(make()), u = { p, n, i, e: extent(p) }; if (far) u.far = far.map(([mk, err]) => ({ i: take(mk()), err })); return (units[key] = u);
};
/* Width, height and depth of a list of points. */
const extent = SSM.extent = (p) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i++) { const a = i % 3; if (p[i] < lo[a]) lo[a] = p[i]; if (p[i] > hi[a]) hi[a] = p[i]; } return [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]]; };
/* Plainer versions of any shape at all: corners that are close together and face
   roughly the same way are pulled into one, and triangles left with no width go. */
const coarse = SSM.coarse = (p, n, tri) => { const out = []; let last = tri.length; if (last < 180) return null;
  for (const m of FAR) { const c = m * 0.6, seen = new Map(), id = [], i = []; for (let v = 0; v < p.length; v += 3) { const k = Math.round(p[v] / c) + ',' + Math.round(p[v + 1] / c) + ',' + Math.round(p[v + 2] / c) + ',' + Math.round(n[v] * 1.4) + ',' + Math.round(n[v + 1] * 1.4) + ',' + Math.round(n[v + 2] * 1.4); let q = seen.get(k); if (q === undefined) seen.set(k, q = v / 3); id.push(q); }
    for (let t = 0; t < tri.length; t += 3) { const A = id[tri[t]], B = id[tri[t + 1]], C = id[tri[t + 2]]; if (A !== B && B !== C && A !== C) i.push(A, B, C); } if (i.length < last * 0.8 && i.length) { out.push({ i, err: c }); last = i.length; } }
  return out.length ? out : null; };
/* What a mesh needs to know about each shape in it: which triangles, how big, and any plainer versions. */
const note = SSM.note = (B, at, count, base, u, e, scale = 1, k = scale, flip = false) => { const [a, b, c] = e, lo = Math.min(a, b, c); (B.parts = B.parts || []).push({ at, count, base, u, flip, size: scale * Math.sqrt(lo === a ? b * c : lo === b ? a * c : a * b), k }); };
/* How far a many-sided circle of radius 1 falls short of a true one. */
const short = (sides, arc = TAU) => 1 - Math.cos(arc / 2 / sides);
/* Plainer rings: first a five-sided tube, then a three-sided one, then fewer steps round the ring as well. */
const hoops = (make, n, arc, t) => { const skip = (J, s) => () => { const g = make(), W = n + 1, i = []; for (let j = 1; j < J.length; j++) for (let k = s; k <= n; k += s) { const a = W * J[j] + k - s, b = W * J[j - 1] + k - s; i.push(a, b, a + s, b, b + s, a + s); } g.setIndex(i); return g; };
  return [[[0, 2, 4, 6, 8, 10], 1, t * 0.19], [[0, 3, 7, 10], 1, t * 0.5]].concat([2, 4].filter(s => n % s === 0 && n / s >= 4).map(s => [[0, 3, 7, 10], s, Math.max(short(n / s, arc), t * 0.5)])).sort((a, b) => a[2] - b[2]).map(([J, s, e]) => [skip(J, s), e]); };
/* Half as many sides, then a quarter, but never fewer than four. */
const fewer = (sides) => [Math.round(sides / 2), Math.round(sides / 4)].filter(q => q >= 4);
/* ---------- less detail, further away ----------
   Each baked mesh carries up to six lists of triangles over the same points: the
   full one, then one for each distance below, which leaves out whatever would be
   under two pixels wide and uses the plainer version of any curve whose change
   would be under half a pixel. The numbers are metres per pixel, on a picture
   1080 lines tall: with an ordinary lens, about 60, 120, 230, 460 and 930 metres. */
const FAR = [0.05, 0.1, 0.2, 0.4, 0.8];
class Bucket { constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.i = []; this.parts = []; } }
/* Works out those lists. Returns the triangles, and where each list starts and stops. */
const levels = (B, bright) => {
  const out = B.i.slice(), runs = [{ start: 0, count: out.length }], parts = []; let to = 0;
  /* triangles that some other file put in by hand have no known size, so they are always kept */
  const rest = (a, b) => { if (b > a) parts.push({ at: a, count: b - a, size: 1e9, u: {}, k: 1 }); };
  for (const q of B.parts || []) { rest(to, q.at); parts.push(q); to = q.at + q.count; } rest(to, B.i.length);
  for (const m of FAR) { const from = out.length, last = runs[runs.length - 1]; let n = 0; const pick = [];
    /* lights are kept three times longer, because at night a speck of light still shows */
    for (const q of parts) { if (q.size < m * (bright ? 0.7 : 2)) continue; let c = -1; if (q.u.far) for (let j = 0; j < q.u.far.length; j++) if (q.u.far[j].err * q.k <= m * 0.6) c = j; pick.push(q, c); n += c < 0 ? q.count : q.u.far[c].i.length; }
    if (n > last.count * 0.88) { runs.push(last); continue; }   /* hardly any saving: use the list before */
    for (let i = 0; i < pick.length; i += 2) { const q = pick[i], c = pick[i + 1]; if (c < 0) for (let j = 0; j < q.count; j++) out.push(B.i[q.at + j]); else { const f = q.u.far[c].i; for (let j = 0; j < f.length; j += 3) out.push(q.base + f[j], q.base + f[q.flip ? j + 2 : j + 1], q.base + f[q.flip ? j + 1 : j + 2]); } }
    runs.push({ start: from, count: out.length - from }); }
  return { index: out, runs };
};
const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _s = new T.Vector3(), _v = new T.Vector3(), _nm = new T.Matrix3(), _c1 = new T.Color(), _c2 = new T.Color();
/* Plainer versions of a pipe: every second (then fourth) ring, and half the sides. */
const thinner = (p, N, S, r) => { const out = []; for (const q of [1, 2, 4]) { if (N % q || S % 2 || S < 6 || N / q < 1) break; const row = S + 1, i = []; let off = 0;
  for (let a = 0; a < N; a += q) { for (let j = 1; j < q; j++) { let d = 0; for (let c = 0; c < 3; c++) { let m = 0; for (const [h, w] of [[0, j / q - 1], [j, 1], [q, -j / q]]) m += w * (p[(a + h) * row * 3 + c] + p[((a + h) * row + S / 2) * 3 + c]) / 2; d += m * m; } off = Math.max(off, d); }
    for (let k = 0; k < S; k += 2) { const A = a * row + k, B = (a + q) * row + k; i.push(A, B, A + 2, B, B + 2, A + 2); } }
  out.push({ i, err: Math.max(Math.sqrt(off), r * short(S / 2)) }); } return out.length ? out : null; };
class Builder {
  constructor(name) { this.name = name; this.b = {}; this.stack = [new T.Matrix4()]; }
  get top() { return this.stack[this.stack.length - 1]; }
  /* Move the pen: everything until pop() is placed relative to here. */
  push(x = 0, y = 0, z = 0, ry = 0, s = 1) { const m = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(0, ry, 0)), new T.Vector3(s, s, s)); this.stack.push(this.top.clone().multiply(m)); return this; }
  pop() { if (this.stack.length > 1) this.stack.pop(); return this; }
  add(u, x, y, z, sx, sy, sz, color, o = {}) {
    const mat = o.mat || 'matte', B = this.b[mat] || (this.b[mat] = new Bucket());
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); _q.setFromEuler(_e);
    _m.compose(_v.set(x, y, z), _q, _s.set(sx, sy, sz)).premultiply(this.top); _nm.getNormalMatrix(_m);
    _c1.set(color); _c2.set(o.top || color); const k = o.lum || 1, ao = o.ao == null ? 0.78 : o.ao, flip = _m.determinant() < 0;
    const base = B.p.length / 3, p = u.p, n = u.n, win = WINDOWED[mat];
    /* remember how big this shape is, so that it can be left out when it is too small to see */
    { const z = this.top.getMaxScaleOnAxis(), e = u.e || extent(p); note(B, B.i.length, u.i.length, base, u, [Math.abs(e[0] * sx), Math.abs(e[1] * sy), Math.abs(e[2] * sz)], z, z * Math.max(sx, u.flat ? 0 : sy, sz), flip); }
    for (let i = 0; i < p.length; i += 3) {
      const lx = p[i], ly = p[i + 1], lz = p[i + 2];
      _v.set(lx, ly, lz).applyMatrix4(_m); B.p.push(_v.x, _v.y, _v.z); const wy = _v.y;
      _v.set(n[i], n[i + 1], n[i + 2]).applyMatrix3(_nm).normalize(); B.n.push(_v.x, _v.y, _v.z);
      const t = clamp(o.sphere ? (ly + 1) / 2 : ly), a = (mat === 'glow' || mat === 'lamp') ? 1 : lerp(ao, 1, smooth(wy / 2.4));
      B.c.push(lerp(_c1.r, _c2.r, t) * a * k, lerp(_c1.g, _c2.g, t) * a * k, lerp(_c1.b, _c2.b, t) * a * k);
      if (win) { const side = Math.abs(n[i]) > 0.5 ? lz * sz + sz / 2 : lx * sx + sx / 2; B.m.push(side + (o.u0 || 0), ly * sy); }
    }
    for (let i = 0; i < u.i.length; i += 3) { if (flip) B.i.push(base + u.i[i], base + u.i[i + 2], base + u.i[i + 1]); else B.i.push(base + u.i[i], base + u.i[i + 1], base + u.i[i + 2]); }
    return this;
  }
  box(x, y, z, w, h, d, color, o) { return this.add(unit('box', () => new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)), x, y, z, w, h, d, color, o); }
  /* A box with softened edges: use it for anything the camera gets close to. r is in metres. */
  rbox(x, y, z, w, h, d, r, color, o) { const k = 'rb' + [w, h, d, r].map(v => v.toFixed(2)).join('_'); r = Math.min(r, w / 2, h / 2, d / 2); const u = unit(k, () => new T.RoundedBoxGeometry(w, h, d, 2, r).translate(0, h / 2, 0), [[() => new T.BoxGeometry(w, h, d).translate(0, h / 2, 0), r * 0.42]]); return this.add(u, x, y, z, 1, 1, 1, color, o); }
  cyl(x, y, z, rt, rb, h, color, o = {}) { const seg = o.seg || 16, k = 'cy' + seg + (o.open ? 'o' : '') + (rt / Math.max(rb, 1e-6)).toFixed(3) + (rb < 1e-6 ? 'i' : ''); const R = Math.max(rt, rb), mk = (q) => () => new T.CylinderGeometry(rt / R, rb / R, 1, q, 1, !!o.open).translate(0, 0.5, 0), u = unit(k, mk(seg), fewer(seg).map(q => [mk(q), short(q)])); u.flat = true; return this.add(u, x, y, z, R * (o.sx || 1), h, R * (o.sz || 1), color, o); }
  cone(x, y, z, r, h, color, o = {}) { return this.cyl(x, y, z, r * 0.001, r, h, color, o); }
  sphere(x, y, z, r, color, o = {}) { const s = o.seg || 16; const rows = Math.max(6, Math.round(s * 0.65)); return this.add(unit('sp' + s, () => new T.SphereGeometry(1, s, rows), fewer(s).map(q => [() => new T.SphereGeometry(1, q, Math.max(3, Math.round(rows * q / s))), short(q)])), x, y, z, r * (o.sx || 1), r * (o.sy || 1), r * (o.sz || 1), color, Object.assign({ sphere: true }, o)); }
  ico(x, y, z, r, color, o = {}) { const d = o.detail || 0; return this.add(unit('ic' + d, () => new T.IcosahedronGeometry(1, d), d > 1 ? [[() => new T.IcosahedronGeometry(1, 1), 0.09]] : null), x, y, z, r * (o.sx || 1), r * (o.sy || 1), r * (o.sz || 1), color, Object.assign({ sphere: true }, o)); }
  /* A ring lying flat (like a tyre on the ground) unless rotated. arc in radians. */
  torus(x, y, z, r, tube, color, o = {}) { const a = o.arc || TAU, k = 'to' + (tube / r).toFixed(3) + a.toFixed(2) + (o.seg || 32); const n = o.seg || 32, mk = (i, j) => () => new T.TorusGeometry(1, tube / r, i, j, a).rotateX(Math.PI / 2); return this.add(unit(k, mk(10, n), hoops(mk(10, n), n, a, tube / r)), x, y, z, r, r, r, color, o); }
  plane(x, y, z, w, d, color, o) { return this.add(unit('pl', () => new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), x, y, z, w, 1, d, color, Object.assign({ ao: 1 }, o)); }
  disc(x, y, z, r, color, o = {}) { return this.add(unit('di' + (o.seg || 32), () => new T.CircleGeometry(1, o.seg || 32).rotateX(-Math.PI / 2)), x, y, z, r * (o.sx || 1), 1, r * (o.sz || 1), color, Object.assign({ ao: 1 }, o)); }
  /* A pitched roof: ridge along x. */
  gable(x, y, z, w, h, d, color, o) { return this.add(unit('ga', () => { const s = new T.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1); s.closePath(); return new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).rotateY(Math.PI / 2); }), x, y, z, w, h, d, color, Object.assign({ ao: 1 }, o)); }
  hip(x, y, z, w, h, d, color, o) { return this.add(unit('hi', () => new T.CylinderGeometry(0.0001, Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0).toNonIndexed()), x, y, z, w, h, d, color, Object.assign({ ao: 1 }, o)); }
  /* Any other shape: pass a THREE geometry and a key to reuse it by. o.far may list plainer versions, as for unit() above. */
  geo(key, make, x, y, z, color, o = {}) { const s = o.s || 1; return this.add(unit('g_' + key, make, o.far), x, y, z, s * (o.sx || 1), s * (o.sy || 1), s * (o.sz || 1), color, o); }
  /* A pipe through points [[x,y,z], ...]. */
  tube(pts, r, color, o = {}) { const cv = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p)), !!o.closed, 'catmullrom', o.tension == null ? 0.5 : o.tension); const N = o.steps || pts.length * 6, S = o.seg || 8, g = new T.TubeGeometry(cv, N, r, S, !!o.closed); const u = { p: g.attributes.position.array, n: g.attributes.normal.array, i: g.index.array, far: thinner(g.attributes.position.array, N, S, r) }; return this.add(u, 0, 0, 0, 1, 1, 1, color, o); }
  /* An outline [[x,z],...] pulled up by h: odd-shaped slabs, letters, islands. */
  slab(x, y, z, pts, h, color, o = {}) { const sh = new T.Shape(pts.map(p => new T.Vector2(p[0], -p[1]))); const g = new T.ExtrudeGeometry(sh, { depth: h, bevelEnabled: !!o.bevel, bevelSize: o.bevel || 0, bevelThickness: o.bevel || 0, bevelSegments: 2, curveSegments: 8 }).rotateX(-Math.PI / 2); if (!g.index) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); } const p = g.attributes.position.array, n = g.attributes.normal.array, i = g.index.array; return this.add({ p, n, i, far: coarse(p, n, i) }, x, y, z, 1, 1, 1, color, o); }
  /* Pour the plain finishes into one bucket, if there are two or more of them. */
  onePaint() {
    const L = Object.keys(this.b).filter(k => FINISH[k] && this.b[k].p.length); if (L.length < 2) return; const A = new Bucket(); A.f = [];
    for (const k of L) { const B = this.b[k], base = A.p.length / 3, at = A.i.length, n = B.p.length / 3, r = FINISH[k][0] * 255, m = FINISH[k][1] * 255;
      for (const a of ['p', 'n', 'c']) for (let i = 0; i < B[a].length; i++) A[a].push(B[a][i]); for (let i = 0; i < n; i++) A.f.push(r, m); for (let i = 0; i < B.i.length; i++) A.i.push(base + B.i[i]);
      for (const q of B.parts || []) { q.at += at; q.base += base; A.parts.push(q); } delete this.b[k]; }
    this.b.paint = A; }
  /* With `far` true each geometry also carries its lists for a distance; hand those meshes to SSM.watch(). */
  geometries(far) {
    const out = {}; if (far) this.onePaint();
    for (const k in this.b) { const B = this.b[k]; if (!B.p.length) continue; const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(B.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(B.c, 3));
      if (B.m.length) g.setAttribute('metre', new T.Float32BufferAttribute(B.m, 2));
      if (B.f) g.setAttribute('finish', new T.BufferAttribute(new Uint8Array(B.f), 2, true));
      let ix = B.i; if (far) { const q = levels(B, k === 'glow' || k === 'lamp'); ix = q.index; g.userData.runs = q.runs; g.setDrawRange(0, B.i.length); }
      g.setIndex(B.p.length / 3 > 65535 ? new T.Uint32BufferAttribute(ix, 1) : new T.Uint16BufferAttribute(ix, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); out[k] = g; }
    return out;
  }
  /* Bake and add to the world (or to `parent`). Returns the group. */
  done(parent, o = {}) {
    const grp = new T.Group(); grp.name = this.name; const gs = this.geometries(true);
    for (const k in gs) { const me = SSM.watch(new T.Mesh(gs[k], mats[k])); me.name = this.name + ':' + k; me.castShadow = o.cast !== false && k !== 'glow' && k !== 'lamp'; me.receiveShadow = k !== 'glow' && k !== 'lamp'; grp.add(me); }
    if (o.static !== false) { grp.updateMatrixWorld(true); grp.traverse(c => { c.matrixAutoUpdate = false; }); }
    (parent === undefined ? SSM.world : parent) && (parent === undefined ? SSM.world : parent).add(grp); this.b = {}; return grp;
  }
}
SSM.Builder = Builder;
SSM.build = (name) => new Builder(name);
/* One shape, many copies: palms, lamps, parked cars. Copies are grouped into
   160 m squares so the camera can skip the ones it cannot see. */
SSM.proto = (name, make, o = {}) => {
  const b = new Builder(name); make(b); const gs = b.geometries(true), list = [];
  return { list, add(x, y, z, ry = 0, s = 1, sy) { list.push([x, y, z, ry, s, sy || s]); return this; },
    done(parent) { const cells = {}, cs = o.cell || 160, out = [];
      list.forEach(p => { const k = Math.floor(p[0] / cs) + '_' + Math.floor(p[2] / cs); (cells[k] = cells[k] || []).push(p); });
      for (const c in cells) for (const k in gs) { const L = cells[c], me = new T.InstancedMesh(gs[k], mats[k], L.length);
        L.forEach((p, i) => { _m.compose(_v.set(p[0], p[1], p[2]), _q.setFromEuler(_e.set(0, p[3], 0)), _s.set(p[4], p[5], p[4])); me.setMatrixAt(i, _m); });
        me.instanceMatrix.needsUpdate = true; me.computeBoundingSphere(); SSM.watch(me); me.castShadow = o.cast !== false && k !== 'glow' && k !== 'lamp'; me.receiveShadow = o.receive !== false && k !== 'glow' && k !== 'lamp'; me.name = name + ':' + k; (parent || SSM.world).add(me); out.push(me); }
      return out; } };
};

/* ---------- what is worth drawing ----------
   Just before each picture, measure how far every watched mesh is and choose its
   list of triangles. A mesh with nothing left to show is skipped altogether.
   Shadows use a list at least one step plainer: a shadow is softer than a pixel. */
const watched = SSM.watched = []; let mapPass = false;
const drawPlain = function () { const r = this.geometry.drawRange, n = this.look.run; r.start = n.start; r.count = n.count; };
const drawShade = function () { const r = this.geometry.drawRange, n = mapPass ? this.look.map : this.look.shade; r.start = n.start; r.count = n.count; };
const drawAll = function () { const r = this.geometry.drawRange, n = this.look.runs[0]; r.start = n.start; r.count = n.count; };   /* leave it as it was, for anyone sharing the shape */
SSM.watch = (me, o = {}) => {
  const g = me.geometry, runs = g.userData.runs || null; if (!g.boundingSphere) g.computeBoundingSphere();
  const w = { me, runs, k: 0, run: null, shade: null, map: null, box: null, at: [1e9, 0, 0, 0, 0, 0], zoom: 1, size: o.size || g.boundingSphere.radius * 2, bright: me.material === mats.glow || me.material === mats.lamp };
  if (o.box) { w.box = o.box; w.fixed = true; }   /* for copies that move about: roughly where they stay */
  if (runs) { w.run = w.shade = runs[0]; w.map = runs[4]; me.look = w; me.onBeforeRender = drawPlain; me.onBeforeShadow = drawShade; me.onAfterRender = me.onAfterShadow = drawAll; }
  g.addEventListener('dispose', () => { const i = watched.indexOf(w); if (i >= 0) watched.splice(i, 1); }); watched.push(w); return me; };
/* The box a mesh fills in the world. Worked out again only if the mesh has moved. */
const boxOf = (w) => { if (w.fixed) return w.box; const e = w.me.matrixWorld.elements, a = w.at; if (w.box && a[0] === e[12] && a[1] === e[13] && a[2] === e[14] && a[3] === e[0] && a[4] === e[5] && a[5] === e[8]) return w.box;
  a[0] = e[12]; a[1] = e[13]; a[2] = e[14]; a[3] = e[0]; a[4] = e[5]; a[5] = e[8]; const me = w.me;
  if (me.isInstancedMesh) { if (!me.boundingBox) me.computeBoundingBox(); } else if (!me.geometry.boundingBox) me.geometry.computeBoundingBox(); w.zoom = me.matrixWorld.getMaxScaleOnAxis(); return (w.box = (w.box || new T.Box3()).copy(me.isInstancedMesh ? me.boundingBox : me.geometry.boundingBox).applyMatrix4(me.matrixWorld)); };
const lookOver = (cam) => {
  const e = cam.matrixWorld.elements, x = e[12], y = e[13], z = e[14], px = 2 * Math.tan(cam.fov * Math.PI / 360) / 1080 * (SSM.quality.plain || 1);
  for (let i = 0; i < watched.length; i++) { const w = watched[i], me = w.me; if (!me.visible) continue; const b = boxOf(w), dx = Math.max(b.min.x - x, 0, x - b.max.x), dy = Math.max(b.min.y - y, 0, y - b.max.y), dz = Math.max(b.min.z - z, 0, z - b.max.z), m = Math.sqrt(dx * dx + dy * dy + dz * dz) * px;
    let on = w.size * w.zoom >= m * (w.bright ? 0.7 : 2);
    if (w.runs) { const f = m / w.zoom; let k = 0; while (k < 5 && f >= FAR[k] * (k < w.k ? 0.95 : 1.05)) k++; /* a little slack, so nothing flickers on a border */ w.k = k; w.run = w.runs[k]; w.shade = w.runs[Math.min(5, k + (SSM.quality.shadow < 2048 ? 2 : 1))]; /* shadows are drawn on a coarser grid than the picture */ if (!w.run.count) on = false; }
    me.layers.mask = on ? 1 : 0; } };
/* The shadow map of the whole city is one pixel to 0.7 m and is kept for seconds,
   so it takes everything large, wherever the camera is looking just now. */
SSM.mapShadows = (on) => { mapPass = on; if (on) for (const w of watched) w.me.layers.mask = (w.runs ? w.map.count > 0 : w.size * w.zoom > 0.8) ? 1 : 0; };

/* ---------- painted signs ----------
   Every sign is drawn on canvas. Still signs share a few big sheets, so a
   hundred of them cost a handful of draws. `y` is the bottom edge. */
const FONT = SSM.FONT = { poster: 'Anton', chunky: '"Bowlby One"', sign: '"Barlow Condensed"', text: 'Barlow', hand: '"Permanent Marker"', code: '"IBM Plex Mono"' };
SSM.font = (kind, size, weight) => `${weight || (kind === 'sign' ? 700 : kind === 'text' ? 400 : kind === 'code' ? 500 : 400)} ${size}px ${FONT[kind] || kind}, "Arial Narrow", Arial, sans-serif`;
/* Shrinks the size until the words fit in width w. */
SSM.fitText = (c, text, kind, size, w, weight) => { let s = size; c.font = SSM.font(kind, s, weight); while (s > 6 && c.measureText(text).width > w) { s *= 0.95; c.font = SSM.font(kind, s, weight); } return s; };
/* Draws lines stacked and centred. lines: 'text' or {t, k:kind, s:relative size, c:colour, w:weight}. */
SSM.paintSign = (c, W, H, o) => {
  c.save(); c.fillStyle = o.bg || '#fff4dc'; c.fillRect(0, 0, W, H);
  if (o.border) { c.strokeStyle = o.border; c.lineWidth = Math.max(3, Math.min(W, H) * 0.035); const q = c.lineWidth * 1.1; c.strokeRect(q, q, W - 2 * q, H - 2 * q); }
  const L = (Array.isArray(o.text) ? o.text : [o.text]).map(l => typeof l === 'string' ? { t: l } : l), tot = L.reduce((a, l) => a + (l.s || 1), 0), pad = Math.min(W, H) * (o.pad == null ? 0.09 : o.pad), ih = H - 2 * pad; let y = pad;
  c.textAlign = o.align || 'center'; c.textBaseline = 'middle';
  L.forEach(l => { const h = ih * (l.s || 1) / tot, k = l.k || o.font || 'sign'; SSM.fitText(c, l.t, k, h * (k === 'poster' || k === 'chunky' ? 0.78 : 0.92), W - 2 * pad, l.w); c.fillStyle = l.c || o.fg || '#17172a'; c.fillText(l.t, c.textAlign === 'left' ? pad : c.textAlign === 'right' ? W - pad : W / 2, y + h / 2 + h * 0.03); y += h; });
  c.restore();
};
const SHEET = 2048, sheets = [];
const slot = (w, h) => { for (const s of sheets) { for (const r of s.rows) if (h <= r.h && h > r.h * 0.6 && r.x + w <= SHEET) { const p = { s, x: r.x, y: r.y }; r.x += w + 4; return p; } if (s.y + h <= SHEET) { const r = { y: s.y, h, x: w + 4 }; s.rows.push(r); s.y += h + 4; return { s, x: 0, y: r.y }; } }
  const cv = document.createElement('canvas'); cv.width = cv.height = SHEET; const s = { cv, c: cv.getContext('2d'), rows: [], y: 0, quads: { lit: [], glow: [] } }; sheets.push(s); return slot(w, h); };
SSM.sign = (o) => {
  const px = o.px || clamp(1000 / Math.max(o.w, o.h * 1.6), 24, 110), W = Math.min(1024, Math.round(o.w * px)), H = Math.min(1024, Math.round(o.h * px)), p = slot(W, H), c = p.s.c;
  c.save(); c.translate(p.x, p.y); c.beginPath(); c.rect(0, 0, W, H); c.clip(); if (o.draw) o.draw(c, W, H); else SSM.paintSign(c, W, H, o); c.restore();
  p.s.quads[o.glow ? 'glow' : 'lit'].push({ x: o.x, y: o.y, z: o.z, w: o.w, h: o.h, ry: o.ry || 0, rx: o.rx || 0, both: !!o.both, uv: [p.x / SHEET, 1 - (p.y + H) / SHEET, (p.x + W) / SHEET, 1 - p.y / SHEET] });
};
SSM.finishSigns = () => { /* called once, after every module has built */
  sheets.forEach((s, si) => { const tex = new T.CanvasTexture(s.cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = T.LinearMipmapLinearFilter;
    for (const kind of ['lit', 'glow']) { const cells = {}; s.quads[kind].forEach(q => { (cells.all = cells.all || []).push(q); });   /* one mesh per sheet: the triangles are few, the draws were many */
      const m = kind === 'lit' ? new T.MeshStandardMaterial({ map: tex, roughness: 0.6 }) : new T.MeshBasicMaterial({ map: tex }); m.name = 'sign-' + kind;
      patchCommon(m, { key: 'sign-' + kind, wet: false, color: kind === 'glow' ? 'diffuseColor.rgb *= mix(0.06,1.0,uPower)*(1.0+0.55*uNight);' : '' });
      for (const k in cells) { const P = [], N = [], U = [], I = [];
        cells[k].forEach(q => { const put = (flip) => { const b0 = P.length / 3; [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]].forEach(([a, b], i) => { _e.set(q.rx, q.ry + (flip ? Math.PI : 0), 0, 'YXZ'); _v.set(a * q.w, b * q.h, 0).applyEuler(_e); P.push(_v.x + q.x, _v.y + q.y, _v.z + q.z); _v.set(0, 0, 1).applyEuler(_e); N.push(_v.x, _v.y, _v.z); U.push(i === 0 || i === 3 ? q.uv[0] : q.uv[2], i < 2 ? q.uv[1] : q.uv[3]); }); I.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3); }; put(false); if (q.both) put(true); });
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); const me = new T.Mesh(g, m); me.name = 'signs' + si + kind; me.receiveShadow = kind === 'lit'; SSM.world.add(me); } } });
};
/* A sign that can change during the game. sign.paint({text, bg, fg}) or sign.draw(fn). */
SSM.liveSign = (o) => {
  const px = o.px || clamp(1000 / Math.max(o.w, o.h), 24, 128), cv = document.createElement('canvas'); cv.width = Math.min(2048, Math.round(o.w * px)); cv.height = Math.min(2048, Math.round(o.h * px)); const c = cv.getContext('2d');
  const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
  const m = o.glow === false ? new T.MeshStandardMaterial({ map: tex, roughness: 0.6 }) : new T.MeshBasicMaterial({ map: tex }); m.name = 'livesign'; if (o.both) m.side = T.DoubleSide; if (o.alpha) { m.transparent = true; }
  patchCommon(m, { key: 'live' + (o.glow === false ? 'l' : o.always ? 'a' : 'g'), wet: false, color: o.glow === false || o.always ? '' : 'diffuseColor.rgb *= mix(0.06,1.0,uPower)*(1.0+0.45*uNight);' });
  const me = new T.Mesh(new T.PlaneGeometry(o.w, o.h).translate(0, o.h / 2, 0), m); me.position.set(o.x || 0, o.y || 0, o.z || 0); me.rotation.set(o.rx || 0, o.ry || 0, 0, 'YXZ'); SSM.watch(me);
  const S = { mesh: me, canvas: cv, tex, key: '', draw(fn, key) { if (key != null && key === S.key) return; S.key = key == null ? '' : key; c.clearRect(0, 0, cv.width, cv.height); fn(c, cv.width, cv.height); tex.needsUpdate = true; }, paint(p) { S.draw((q, W, H) => SSM.paintSign(q, W, H, p), JSON.stringify(p)); } };
  if (o.text) S.paint(o); if (o.parent !== null) (o.parent || SSM.world).add(me); return S;
};

/* ---------- collision: circles and turned boxes on the ground plane ---------- */
const CELL = 20, grid = new Map();
const cellsOf = (x, z, r, fn) => { for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) fn(i * 4096 + j); };
const put = (o, r) => { o.on = true; cellsOf(o.x, o.z, r, k => { let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(o); }); return o; };
SSM.solid = {
  /* y0..y1 is the height range that blocks. tag is for whoever wants to know what was hit. */
  circle: (x, z, r, y1 = 4, tag = '', y0 = -5) => put({ k: 0, x, z, r, y0, y1, tag }, r),
  box: (x, z, w, d, ry = 0, y1 = 20, tag = '', y0 = -5) => put({ k: 1, x, z, hw: w / 2, hd: d / 2, cs: Math.cos(ry), sn: Math.sin(ry), y0, y1, tag }, Math.hypot(w, d) / 2),
  /* Push a circle (radius r, feet at y, height h) out of everything solid. */
  resolve(x, y, z, r, h = 1.8) {
    const out = { x, z, hit: null, nx: 0, nz: 0 };
    for (let pass = 0; pass < 2; pass++) { const seen = new Set(); cellsOf(out.x, out.z, r, k => { const a = grid.get(k); if (!a) return; for (const o of a) { if (!o.on || seen.has(o) || y > o.y1 - 0.25 || y + h < o.y0) continue; seen.add(o);
      if (o.k === 0) { const dx = out.x - o.x, dz = out.z - o.z, d = Math.hypot(dx, dz), m = r + o.r; if (d < m) { const nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0; out.x = o.x + nx * m; out.z = o.z + nz * m; out.hit = o; out.nx = nx; out.nz = nz; } }
      else { const dx = out.x - o.x, dz = out.z - o.z, lx = dx * o.cs - dz * o.sn, lz = dx * o.sn + dz * o.cs, qx = clamp(lx, -o.hw, o.hw), qz = clamp(lz, -o.hd, o.hd); let ex = lx - qx, ez = lz - qz; const d = Math.hypot(ex, ez);
        if (d >= r) continue; let nx, nz, push; if (d > 1e-4) { nx = ex / d; nz = ez / d; push = r - d; } else { const px = o.hw - Math.abs(lx), pz = o.hd - Math.abs(lz); if (px < pz) { nx = Math.sign(lx) || 1; nz = 0; push = px + r; } else { nx = 0; nz = Math.sign(lz) || 1; push = pz + r; } }
        const wx = nx * o.cs + nz * o.sn, wz = -nx * o.sn + nz * o.cs; out.x += wx * push; out.z += wz * push; out.hit = o; out.nx = wx; out.nz = wz; } } }); if (!out.hit) break; }
    return out;
  },
  /* First solid thing between two points, as a fraction 0..1, or 1 if clear. Used by the camera. */
  ray(x0, y0, z0, x1, y1, z1, r = 0.3) { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.ceil(L / 0.8)); for (let i = 1; i <= n; i++) { const t = i / n, y = lerp(y0, y1, t); if (SSM.solid.resolve(lerp(x0, x1, t), y, lerp(z0, z1, t), r, 0.2).hit) return Math.max(0, (i - 1) / n); } return 1; }
};

/* ---------- a path along points, with rounded corners, measured in metres ---------- */
SSM.path = (pts, o = {}) => {
  const rad = o.radius == null ? 12 : o.radius, P = pts.map(p => ({ x: p[0], z: p[1], y: p[2], r: p[3] })), out = []; const n = P.length, closed = !!o.closed;
  const at = (i) => P[(i + n) % n];
  for (let i = 0; i < n; i++) { const p = P[i]; if (!closed && (i === 0 || i === n - 1)) { out.push(p); continue; }
    const a = at(i - 1), b = at(i + 1), da = Math.hypot(a.x - p.x, a.z - p.z), db = Math.hypot(b.x - p.x, b.z - p.z), R = Math.min(p.r == null ? rad : p.r, da * 0.48, db * 0.48);
    if (R < 0.5) { out.push(p); continue; } const s = { x: p.x + (a.x - p.x) / da * R, z: p.z + (a.z - p.z) / da * R }, e = { x: p.x + (b.x - p.x) / db * R, z: p.z + (b.z - p.z) / db * R };
    for (let k = 0; k <= 8; k++) { const t = k / 8, u = 1 - t; out.push({ x: u * u * s.x + 2 * u * t * p.x + t * t * e.x, z: u * u * s.z + 2 * u * t * p.z + t * t * e.z }); } }
  if (closed) out.push(out[0]); const S = [0]; for (let i = 1; i < out.length; i++) S.push(S[i - 1] + Math.hypot(out[i].x - out[i - 1].x, out[i].z - out[i - 1].z)); const len = S[S.length - 1];
  const point = (s) => { if (closed) s = ((s % len) + len) % len; else s = clamp(s, 0, len); let lo = 0, hi = S.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; } const t = S[hi] > S[lo] ? (s - S[lo]) / (S[hi] - S[lo]) : 0, a = out[lo], b = out[hi]; return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t) }; };
  return { length: len, closed, points: out, point,
    /* Position at s metres along, `side` metres to the right, and the heading (0 = facing +z, like every model). */
    at(s, side = 0) { const p = point(s), a = point(s - 1.6), b = point(s + 1.6), h = Math.atan2(b.x - a.x, b.z - a.z); return { x: p.x - Math.cos(h) * side, z: p.z + Math.sin(h) * side, ry: h }; } };
};

/* ---------- input: keyboard, mouse, gamepad ---------- */
const down = new Set(), hit = new Set();
const MAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'run', ShiftRight: 'run', Space: 'jump', KeyE: 'use', Enter: 'use', KeyF: 'cannon', Tab: 'swap', KeyM: 'map', KeyR: 'read', KeyP: 'auto', KeyC: 'camera', KeyQ: 'radio', KeyH: 'horn', KeyJ: 'journal', Escape: 'pause', Digit1: 'one', Digit2: 'two', Digit3: 'three' };
const input = SSM.input = { mx: 0, my: 0, wheel: 0, pad: null, look: { x: 0, y: 0 }, move: { x: 0, y: 0 }, typing: false,
  held: (a) => down.has(a), pressed: (a) => hit.has(a), clear() { hit.clear(); input.mx = input.my = input.wheel = 0; }, press(a) { hit.add(a); }, hold(a, v) { v ? down.add(a) : down.delete(a); } };
addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (input.typing) { if (e.code === 'KeyN' && e.shiftKey && SSM.mode !== 'play') SSM.emit('key', e); /* the presenter window opens from the title screen too */ return; } const a = MAP[e.code]; SSM.emit('key', e); if (a) { if (!e.repeat) hit.add(a); down.add(a); if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); } });
addEventListener('keyup', (e) => { const a = MAP[e.code]; if (a) down.delete(a); });
addEventListener('blur', () => down.clear());
addEventListener('mousemove', (e) => { if (document.pointerLockElement || e.buttons & 1 || e.buttons & 2) { input.mx += e.movementX || 0; input.my += e.movementY || 0; } });
addEventListener('wheel', (e) => { input.wheel += Math.sign(e.deltaY); }, { passive: true });
const padBtn = { 0: 'jump', 1: 'horn', 2: 'cannon', 3: 'use', 4: 'radio', 5: 'read', 8: 'map', 9: 'pause', 10: 'run', 12: 'one', 14: 'two', 15: 'three', 13: 'swap' }, padWas = {};
const pollInput = () => {
  let mx = (down.has('right') ? 1 : 0) - (down.has('left') ? 1 : 0), my = (down.has('up') ? 1 : 0) - (down.has('down') ? 1 : 0), lx = 0, ly = 0; input.pad = null;
  const pads = navigator.getGamepads ? navigator.getGamepads() : []; for (const p of pads) { if (!p || !p.connected) continue; const d = (v) => Math.abs(v) < 0.14 ? 0 : v; if (d(p.axes[0] || 0) || d(p.axes[1] || 0)) { mx = d(p.axes[0]); my = -d(p.axes[1]); } lx = d(p.axes[2] || 0); ly = d(p.axes[3] || 0); input.pad = { rt: p.buttons[7] ? p.buttons[7].value : 0, lt: p.buttons[6] ? p.buttons[6].value : 0 };
    for (const b in padBtn) { const on = p.buttons[b] && p.buttons[b].pressed; if (on && !padWas[b]) hit.add(padBtn[b]); if (on !== !!padWas[b]) on ? down.add(padBtn[b]) : down.delete(padBtn[b]); padWas[b] = on; } break; }
  /* a gamepad that goes to sleep lets go of its buttons */ if (!input.pad) for (const b in padWas) if (padWas[b]) { down.delete(padBtn[b]); padWas[b] = false; }
  input.move.x = mx; input.move.y = my; input.look.x = lx; input.look.y = ly;
};

/* ---------- modules and the loop ----------
   build() runs once, in `order`. update(dt, t) runs every frame.
   SSM.mode is 'menu', 'auto' or 'play'. */
const modules = SSM.modules = [];
SSM.module = (m) => { modules.push(m); SSM[m.name] = SSM[m.name] || m.api || {}; return m; };
SSM.mode = 'menu'; SSM.time = 0; SSM.wall = 0; SSM.slow = 1; SSM.focus = new T.Vector3();
SSM.setMode = (m, d) => { const from = SSM.mode; SSM.mode = m; SSM.emit('mode', { from, to: m, data: d }); };
const step = (dt) => { const d = dt * SSM.slow; SSM.time += d; SSM.wall += dt; SSM.u.uTime.value = SSM.time; pollInput(); for (const m of modules) if (m.update && m.ready) SSM.safe(m.name + '.update', () => m.update(d, SSM.time, dt)); input.clear(); };
SSM.draw = () => { if (SSM.render) SSM.safe('render', SSM.render); else SSM.renderer.render(SSM.scene, SSM.camera); };
/* For tests: advance n frames of dt seconds without waiting, then draw once. */
SSM.step = (n = 1, dt = 1 / 30) => { for (let i = 0; i < n; i++) step(dt); SSM.draw(); };
let last = 0, slowFor = 0, eased = 0, rateWas = 0, noHelp = 0;
/* If the machine cannot keep up, make the picture cheaper a little at a time, starting with what nobody will notice:
   plainer things in the distance, then fewer pixels, then a smaller area of sharp shadows, and only at the end the
   smoothing of edges. Nothing reloads, nobody disappears, and it never goes back up in the middle of a talk. */
const fewerPixels = () => { SSM.quality.px *= 0.85; SSM.resize(); };
const EASE = [(q) => { q.plain *= 1.6; q.face *= 0.75; }, fewerPixels, (q) => { q.shadowRange = Math.min(q.shadowRange, 70); if (SSM.sky && SSM.sky.ease) SSM.sky.ease(); }, fewerPixels, (q) => { q.plain *= 1.4; }, fewerPixels, (q) => { q.msaa = 0; if (SSM.sky && SSM.sky.ease) SSM.sky.ease(); }, fewerPixels];
/* Under 40 pictures a second for three seconds: take one step. Some projectors only ever show 30 a second, whatever
   we do, so when three steps in a row have made no difference, stop. */
SSM.keepUp = (dt) => { slowFor = SSM.fps < 40 ? slowFor + dt : Math.max(0, slowFor - dt * 2); if (slowFor < 3 || eased >= EASE.length || noHelp >= 3) return; slowFor = 0;
  if (eased) noHelp = SSM.fps < rateWas * 1.05 ? noHelp + 1 : 0; rateWas = SSM.fps; if (noHelp < 3) SSM.safe('keepUp', () => EASE[eased++](SSM.quality)); };
const frame = (now) => { requestAnimationFrame(frame); if (SSM.frozen) return; const dt = clamp((now - last) / 1000, 0.001, SSM.mode === 'auto' ? 1 : 0.5); last = now;   /* never backwards: the first picture can carry a time from before the start */
  /* Any change of size comes before the picture is drawn: it wipes the screen, and afterwards would show as a black blink. */
  if (!SSM.dev) SSM.keepUp(dt);
  /* A slow picture is made up for with several small steps, so that ten minutes stay ten minutes. */
  const n = Math.ceil(dt / 0.05); for (let i = 0; i < n; i++) step(dt / n); SSM.draw(); SSM.fps = lerp(SSM.fps || 60, Math.min(120, 1 / dt), 1 - Math.exp(-3 * dt)); };
SSM.resize = () => { const w = innerWidth, h = innerHeight; SSM.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * SSM.quality.px > 2 ? 2 : Math.max(0.5, Math.min(devicePixelRatio || 1, SSM.quality.px * (devicePixelRatio > 1 ? 1.15 : 1)))); SSM.renderer.setSize(w, h, false); SSM.camera.aspect = w / h; SSM.camera.updateProjectionMatrix(); SSM.emit('resize', { w, h }); };
SSM.boot = async (progress = () => {}) => {
  const cv = document.getElementById('view');
  SSM.renderer = new T.WebGLRenderer({ canvas: cv, antialias: SSM.quality.msaa > 0, powerPreference: 'high-performance', preserveDrawingBuffer: SSM.dev });
  SSM.renderer.outputColorSpace = T.SRGBColorSpace; SSM.renderer.toneMapping = T.ACESFilmicToneMapping; SSM.renderer.toneMappingExposure = 1; SSM.renderer.shadowMap.enabled = true; SSM.renderer.shadowMap.type = T.PCFShadowMap;
  SSM.scene = new T.Scene(); SSM.world = new T.Group(); SSM.world.name = 'world'; SSM.actors = new T.Group(); SSM.actors.name = 'actors'; SSM.scene.add(SSM.world, SSM.actors);
  SSM.camera = new T.PerspectiveCamera(55, 16 / 9, 0.15, SSM.quality.far + 1200); SSM.camera.position.set(0, 40, 120);
  addEventListener('resize', () => SSM.resize()); SSM.resize();
  await Promise.all(Object.values(FONT).map(f => document.fonts.load('32px ' + f).catch(() => {}))); await Promise.all(['500 32px "Barlow Condensed"', '900 32px "Barlow Condensed"', '700 32px "Barlow Condensed"', '600 32px Barlow'].map(f => document.fonts.load(f).catch(() => {})));
  modules.sort((a, b) => (a.order || 50) - (b.order || 50)); const only = params.get('only') ? params.get('only').split(',') : null;
  for (let i = 0; i < modules.length; i++) { const m = modules[i]; if (only && !only.includes(m.name) && !m.always) continue; progress(i / modules.length, m.label || m.name); await new Promise(r => setTimeout(r, 0)); const t0 = performance.now(); if (m.build) await SSM.safe(m.name + '.build', () => m.build()); m.ready = true; m.ms = Math.round(performance.now() - t0); }
  if (!modules.some(m => m.name === 'sky' && m.ready)) SSM.fallbackLight();
  SSM.finishSigns(); { const was = SSM.scene.onBeforeRender; SSM.scene.onBeforeRender = function (r, s, cam, t) { if (was) was.call(this, r, s, cam, t); if (cam === SSM.camera) lookOver(cam); }; } if (SSM.sky && SSM.sky.warm) { progress(1, 'Mixing the paint'); await new Promise(r => setTimeout(r, 0)); await SSM.safe('sky.warm', () => SSM.sky.warm()); } progress(1, 'ready'); SSM.ready = true; SSM.emit('ready'); last = performance.now(); if (params.has('step')) SSM.frozen = true; requestAnimationFrame(frame);
};
/* A plain sun and sky, used only while no sky module is loaded. */
SSM.fallbackLight = () => { const s = new T.DirectionalLight(0xffe2b8, 3.2); s.position.set(-120, 140, 90); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); Object.assign(s.shadow.camera, { left: -120, right: 120, top: 120, bottom: -120, near: 1, far: 500 }); s.shadow.bias = -0.0004; s.shadow.normalBias = 0.05; SSM.scene.add(s, s.target, new T.HemisphereLight(0x9fd4ff, 0x8a7a50, 1.3)); SSM.scene.background = new T.Color('#9fd0e8'); SSM.scene.fog = new T.Fog('#cfe0df', 300, 1500); SSM.fallbackSun = s; };
})();
