#!/usr/bin/env node
/* build-garden.js: takes everything that stands up in our garden out of the garden's own 3D tour, makes it light enough for
   a game, and writes js/garden-data.js and js/garden-data-leaves.js. js/garden.js turns those numbers back into shapes.

     node tools/build-garden.js                                      reads http://127.0.0.1:5199/probe.html
     node tools/build-garden.js http://127.0.0.1:5173/               another address
     node tools/build-garden.js <address> --meshoptimizer <folder>   where that package is
     node tools/build-garden.js --raw <folder>                       keep what was read there, or start from it next time

   You only need this if the garden's model has changed. It takes about a minute.

   What it needs:
   - The garden's website running on this computer (`npm run dev` there). Any page of it will do:
     this file starts the tour by itself.
   - Playwright with Chromium, as for check.js.
   - meshoptimizer (MIT licence), a package that makes shapes simpler. It is not part of this repository and should not be
     put into it. Install it in some other folder (`npm install meshoptimizer`) and say where, with --meshoptimizer or by
     putting that folder in NODE_PATH.

   How the garden gets lighter. The tour has about twenty million triangles in 451,733 separate pieces, just after it opens (`pieces`
   in js/garden-words.js). This file reads 435,950 of them; the others are what is left out, see below.
   1. Every leaf, petal, board and pot is given a much simpler shape with the same colour. For a leaf or a petal that is a
      strip of a few flat pieces and a short description of its outline, which js/garden.js cuts out while drawing.
   2. Of small leaves only some stay, tiny ones first to go, and the ones that stay are made larger to cover for the rest.
      All the leaflets of a fern stay, and so does the green carpet on the front lawn.
   3. The statues and the raised beds lose the corners that matter least.
   4. How dark it is under the leaves is worked out once, here, and mixed into the colours.
   5. The numbers are sorted so that neighbours come one after the other, only the difference from one to the next is kept, and
      the result is squeezed the way a zip file is. That makes the files a third smaller.
   The random choices always come out the same.

   Left out on purpose: the ground and the lake (build-garden-ground.js), the sky, everything that moves, the painted
   backdrop of trees outside the garden, and a plant label that has a name on it. Nothing about where the garden is in the
   world is read or written. */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), { pathToFileURL } = require('url');
const args = process.argv.slice(2), option = (n) => { const i = args.indexOf('--' + n); return i < 0 ? null : args.splice(i, 2)[1] };
const rawFolder = option('raw'), optimizer = option('meshoptimizer'), url = args[0] || 'http://127.0.0.1:5199/probe.html', out = path.resolve(__dirname, '../js'), log = console.log;

/* ================= 1. reading the tour =================
   Everything in `inPage` runs inside the garden's own page. */
const inPage = async() => {
  /* ---------- start the tour, unless the page has done it, and wait for its first pictures ---------- */
  if (window.frames_ === undefined) { window.frames_ = 0; document.body.innerHTML = '<canvas id="c" style="width:320px;height:180px"></canvas><div style="display:none"><div id="r"></div></div>';
    const [walk, model] = await Promise.all([import('/app/tour/walk.ts'), import('/app/model.ts')]);
    window.input = { go: 0, turn: 0, run: false, paused: false, playback: { hold: true, pace: 1 }, visit: { area: model.zone('J') } }; input.auditFrame = (r) => { window.R = r; window.frames_++; };
    walk.start(document.querySelector('#c'), document.querySelector('#r'), input, { update() {}, stop() {}, enable() {} }, () => {}, () => {}, () => {}, () => {}); }
  for (let i = 0; i < 1600 && window.frames_ < 2; i++) await new Promise(r => setTimeout(r, 100)); if (window.frames_ < 2) throw new Error('the tour did not start');
  /* the copy of three.js that the tour itself uses */
  if (!window.T) window.T = await import(performance.getEntriesByType('resource').map(e => e.name).find(n => /\/three(\.module)?\.js/.test(n)));
  input.paused = true; window.freeze = true;

  /* ---------- plant the garden once more, in a scene of our own ---------- */
  const [B, L, O, TR, SK] = await Promise.all(['batch', 'scene', 'ornaments', 'terrain', 'sky'].map(n => import('/app/tour/' + n + '.ts')));
  const scene = new T.Scene(), here = new T.Vector3(), parts = B.gardenParts(scene, here);
  SK.daylight(scene, parts); TR.terrain(scene, parts); const groundSet = new Set(scene.children);   /* sky and ground: not ours */
  /* The layer with the tree crowns ends with a backdrop of trees outside the garden: everything after the frame called 'multi'. Leave that out. */
  let beyond = false; const fence = Object.assign({}, parts); for (const k of ['part', 'box', 'ball', 'bar', 'limb', 'beam', 'leaf', 'cinnamon']) fence[k] = (...a) => beyond ? undefined : parts[k](...a); fence.frame = (id, ...a) => { parts.frame(id, ...a); if (id === 'multi') beyond = true };
  for (const [seed, draw] of L.gardenLayers) { beyond = false; parts.seeded(seed, () => draw(fence)) } O.ornaments(scene, parts); parts.finish();
  scene.updateMatrixWorld(true); await new Promise(r => setTimeout(r, 6000));
  const shapes = {}, order = []; for (const m of scene.children) if (m.isInstancedMesh) { let s = shapes[m.name]; if (!s) { s = shapes[m.name] = { geo: m.geometry, mat: m.material, ms: [], n: 0 }; order.push(m.name) } s.ms.push(m); s.n += m.count }
  const singles = scene.children.filter(m => m.isMesh && !m.isInstancedMesh && !groundSet.has(m));
  const b64 = (a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s) };
  /* The colours are worked out by the tour's own materials, on the graphics chip. So every sample corner is drawn as one dot,
     without sun or shade, and its colour is read back. */
  const W = 2048;
  const kept = {}; const bake = (mesh, mat, geo, count, K, instanced, tag) => { const key = tag + K; let c = kept[key]; const total = count * K, H = Math.ceil(total / W); if (!c) {
   c = mat.clone(); const was = mat.onBeforeCompile; c.map = mat.map; c.userData.H = { value: 1 };
   c.alphaTest = 0; c.alphaToCoverage = false; c.transparent = false; c.blending = T.NoBlending; c.depthTest = false; c.depthWrite = false; c.side = T.DoubleSide; c.fog = false;
   c.onBeforeCompile = (sh, r) => { was.call(mat, sh, r);
    for (const k of ['walking']) if (sh.uniforms[k]) sh.uniforms[k] = { value: false }; if (sh.uniforms.clearRadius) sh.uniforms.clearRadius = { value: 0 }; if (sh.uniforms.subject) sh.uniforms.subject = { value: new T.Vector4() }; if (sh.uniforms.breeze) sh.uniforms.breeze = { value: 0 };
    sh.uniforms.bakeH = c.userData.H; sh.vertexShader = 'uniform float bakeH;attribute float sampleId;\n' + sh.vertexShader.replace(/}\s*$/, `
     { float id=sampleId${instanced ? `+float(gl_InstanceID)*${K}.0`: ''}; float y=floor(id/${W}.0),x=id-y*${W}.0; gl_Position=vec4((x+.5)/${W / 2}.0-1.,(y+.5)/bakeH*2.-1.,0.,1.);gl_PointSize=1.;} }`);
    sh.fragmentShader = sh.fragmentShader.replace('float sun=shadeAt(gardenPoint);', 'float sun=1.;').replace('diffuseColor.rgb*=shadeAt(sunP);', '').replace(/discard;/g, ';').replace(/}\s*$/, ' gl_FragColor=vec4(diffuseColor.rgb,1.); }') };
   const ck = 'bake' + key; c.customProgramCacheKey = () => ck; kept[key] = c; } c.userData.H.value = H;
   const g = geo.clone(); const ids = new Float32Array(geo.attributes.position.count); for (let i = 0; i < ids.length; i++) ids[i] = i; g.setAttribute('sampleId', new T.BufferAttribute(ids, 1)); g.setIndex(null);
   let o; if (instanced) { o = new T.InstancedMesh(g, c, count); o.instanceMatrix = mesh.instanceMatrix; o.instanceColor = mesh.instanceColor; o.count = count } else { o = new T.Mesh(g, c); mesh.matrixWorld.decompose(o.position, o.quaternion, o.scale) }
   o.isMesh = false; o.isPoints = true; o.frustumCulled = false;
   const sc = new T.Scene(); sc.add(new T.HemisphereLight(0xffffff, 0xffffff, 1), o);
   const rt = new T.WebGLRenderTarget(W, H, { type: T.FloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false });
   const cam = new T.PerspectiveCamera(50, 1, 0.1, 1000); cam.position.set(560, 40, 600);
   R.shadowMap.enabled = false; R.setRenderTarget(rt); R.setClearColor(0, 0); R.clear(); R.render(sc, cam); const out = new Float32Array(W * H * 4); R.readRenderTargetPixels(rt, 0, 0, W, H, out); R.setRenderTarget(null); R.shadowMap.enabled = true; rt.dispose(); g.dispose();
   return out };
  const meta = { shapes: [], singles: [] }, store = window.store = {};
  for (const name of order) { const s = shapes[name], n = s.n, g = s.geo, P = new Float32Array(n * 10), C = new Float32Array(n * 3), D = new Float32Array(n * 6); let at = 0;
   const nv = g.attributes.position.count, spray = !!s.mat.map;
   /* sixteen sample corners of each shape: eight from the half near its foot, eight from the half near its tip */
   const sk = g.attributes.surfaceKind, py = g.attributes.position; const key = []; for (let i = 0; i < nv; i++) key.push([i, sk ? sk.getY(i) : py.getY(i)]); key.sort((a, b) => a[1] - b[1]); const K = 16, ids = []; let q = 7; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
   for (let h = 0; h < 2; h++) for (let k = 0; k < K / 2; k++) { const a = Math.floor((h + (k + rnd() * 0.99) / (K / 2)) * nv / 2); ids.push(key[Math.min(nv - 1, a)][0]) }
   const sg = new T.BufferGeometry(); for (const k in g.attributes) { const a = g.attributes[k], w = a.itemSize, b = new Float32Array(K * w); ids.forEach((id, i) => { for (let j = 0; j < w; j++) b[i * w + j] = a.getComponent(id, j) }); sg.setAttribute(k, new T.BufferAttribute(b, w)) }
   const p = new T.Vector3(), r = new T.Quaternion(), k3 = new T.Vector3(), M = new T.Matrix4(), col = new T.Color();
   for (const m of s.ms) { const px = spray ? null : bake(m, s.mat, sg, m.count, K, true, 'inst');
    for (let i = 0; i < m.count; i++, at++) { m.getMatrixAt(i, M); M.decompose(p, r, k3); P.set([p.x, p.y, p.z, r.x, r.y, r.z, r.w, k3.x, k3.y, k3.z], at * 10); m.getColorAt(i, col); C.set([col.r, col.g, col.b], at * 3);
     if (px) for (let h = 0; h < 2; h++) for (let c = 0; c < 3; c++) { let v = 0, w = 0; for (let k = 0; k < K / 2; k++) { const x = px[(i * K + h * K / 2 + k) * 4 + c]; if (isFinite(x) && px[(i * K + h * K / 2 + k) * 4 + 3] > 0) { v += Math.max(0, x); w++ } } D[at * 6 + h * 3 + c] = w ? v / w : 0 } } }
   const G = { position: g.attributes.position.array, normal: g.attributes.normal.array, color: g.attributes.color.array, index: g.index ? new Uint32Array(g.index.array) : null };
   meta.shapes.push({ name, n }); store[name] = { P: b64(P), C: b64(C), D: spray ? null : b64(D), G };
  }
  singles.forEach((m, i) => { const mats = [].concat(m.material), g = m.geometry; m.updateMatrixWorld(true); const o = { i, verts: g.attributes.position.count, matrix: m.matrixWorld.toArray() };
   let D = null; try { const px = bake(m, mats[0], g, 1, g.attributes.position.count, false, 'one' + i); D = new Float32Array(o.verts * 3); for (let k = 0; k < o.verts; k++) for (let c = 0; c < 3; c++) D[k * 3 + c] = px[k * 4 + c] } catch (e) {}
   store['single' + i] = { P: b64(new Float32Array(g.attributes.position.array)), N: g.attributes.normal ? b64(new Float32Array(g.attributes.normal.array)) : null, I: g.index ? b64(new Uint32Array(g.index.array)) : null, D: D ? b64(D) : null }; meta.singles.push(o) });
  /* the things the tour can look at closely, and from where; the dock's outline; how high the ground is, every ten units */
  meta.details = [...parts.details].map(([id, d]) => [id, d.center.toArray(), d.span, d.yaw, d.pitch]);
  const MO = await import('/app/model.ts'); meta.items = MO.items.map(i => [i.id, i.name, i.zone, i.x, i.y]);
  const GR = await import('/app/tour/grounds.ts'); meta.pier = GR.pier; meta.dockY = GR.dockY; const ys = []; for (let z = 0; z <= 1300; z += 10) for (let x = 0; x <= 1120; x += 10) ys.push(+GR.grade(x, z).toFixed(2)); meta.ground = ys;
  for (const s of meta.shapes) { const G = store[s.name].G; for (const k in G) G[k] = G[k] ? b64(G[k]) : null }
  /* four photographs of surfaces, from the garden's own model, in grey and small */
  const skins = {}; for (const n of ['timber', 'oak', 'concrete', 'slab']) { const im = new Image(); im.src = '/field/surface-' + n + '.webp'; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.filter = 'grayscale(1)'; g.drawImage(im, 0, 0, 512, 512); skins[n] = c.toDataURL('image/webp', 0.42) }
  meta.skins = skins; return meta };

const readTour = async() => { const { chromium } = require('playwright'), b = await chromium.launch(), raw = {}; try { const p = await b.newPage({ viewport: { width: 320, height: 180 } }); p.setDefaultTimeout(170000); p.on('pageerror', e => log('the page says:', e.message));
 await p.goto(url); const meta = await p.evaluate(inPage); raw.meta = Buffer.from(JSON.stringify(meta));
 for (const name of [...meta.shapes.map(s => s.name), ...meta.singles.map(s => 'single' + s.i)]) { const d = await p.evaluate(n => store[n], name), put = (k, v) => { if (v) raw[name + '.' + k] = Buffer.from(v, 'base64') }; for (const k in d) if (k === 'G') for (const g in d.G) put('G' + g, d.G[g]); else put(k, d[k]) }
 return raw } finally { await b.close() } };

/* ================= 2. making it lighter, and writing it down ================= */
const lighten = (raw, M) => {
const meta = JSON.parse(raw.meta), get = (n, k, T = Float32Array) => { const b = raw[n + '.' + k]; return b ? new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) : null };
const CM = 6.2204;            /* centimetres in one of the garden's units */
let seed = 20271; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const turn = (q, v) => { const [x, y, z, w] = q, [a, b, c] = v, tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a); return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx] };
const mulq = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
/* ---------- the simple shapes ---------- */
const shapes = [], nums = {};      /* what garden.js gets: corner points, triangles, how it moves and what it is made of */
const G = (n) => ({ P: get(n, 'Gposition'), N: get(n, 'Gnormal'), I: get(n, 'Gindex', Uint32Array) });
const corner = (g, i, t, u = 0) => [g.P[i * 3], g.P[i * 3 + 1], g.P[i * 3 + 2], g.N[i * 3], g.N[i * 3 + 1], g.N[i * 3 + 2], t, u];
const areaOf = (v, I) => { let a = 0; for (let k = 0; k < I.length; k += 3) { const [p, q, r] = [v[I[k]], v[I[k + 1]], v[I[k + 2]]], u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], w = [r[0] - p[0], r[1] - p[1], r[2] - p[2]]; a += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2 } return a };
/* A leaf or petal is a sheet of rows and columns. Keep a few rows, and of each row the two edges (and the middle, if `mid`). */
const sheet = (n, cols, rows, mid = false) => { const g = G(n), R = g.P.length / 3 / cols, c = (cols - 1) / 2, v = [], I = []; let last = null;
  rows.forEach((t, j) => { const r = Math.round(t * (R - 1)), id = (k) => r * cols + k, point = j === 0 && !mid.wide || j === rows.length - 1; let row;
    if (point) { v.push(corner(g, cols === 2 ? id(0) : id(Math.round(c)), t)); if (cols === 2) { const a = v[v.length - 1], b = corner(g, id(1), t); for (let k = 0; k < 6; k++) a[k] = (a[k] + b[k]) / 2 } row = [v.length - 1] }
    else { row = []; for (const k of mid.on ? [0, Math.round(c), cols - 1] : [0, cols - 1]) { v.push(corner(g, id(k), t, k / c - 1)); row.push(v.length - 1) } }
    if (last) { const a = last, b = row; for (let k = 0; k < Math.max(a.length, b.length) - 1; k++) { const a0 = a[Math.min(k, a.length - 1)], a1 = a[Math.min(k + 1, a.length - 1)], b0 = b[Math.min(k, b.length - 1)], b1 = b[Math.min(k + 1, b.length - 1)]; if (a0 !== a1) I.push(a0, a1, b0); if (b0 !== b1) I.push(a1, b1, b0) } } last = row });
  /* fewer corners make a smaller leaf: widen it to the area it had */
  const full = []; for (let i = 0; i < g.P.length / 3; i++) full.push(corner(g, i, 0)); const k = Math.min(1.3, areaOf(full, g.I || [...full.keys()]) / areaOf(v, I)); for (const p of v) p[0] *= k;
  return { v, I } };
/* The same leaf as a plain strip of rectangles, as wide as the leaf at its widest. garden.js cuts the real, curved outline out
   of it, dot by dot, so a leaf of two triangles has a smooth edge. The outline is t^a (1-t)^b, foot to tip; a and b are the
   ones that come closest to the original. teeth: how many along each edge. */
const outline = {}; const fit = (n, g, cols) => { if (outline[n]) return outline[n]; const R = g.P.length / 3 / cols, c = (cols - 1) >> 1, P = (r, k) => g.P.subarray((r * cols + k) * 3, (r * cols + k) * 3 + 3), a0 = P(0, c), a1 = P(R - 1, c), L = Math.hypot(a1[1] - a0[1], a1[2] - a0[2]), along = (p) => ((p[1] - a0[1]) * (a1[1] - a0[1]) + (p[2] - a0[2]) * (a1[2] - a0[2])) / L / L;
  /* walk round the edge, both sides and over the end, and note how wide it is at each step from foot to tip */
  const w = new Float32Array(41); for (const side of [0, cols - 1]) { const walk = []; for (let r = 0; r < R; r++) walk.push(P(r, side)); for (let k = side; k !== c; k += Math.sign(c - side)) walk.push(P(R - 1, k)); walk.push(a1); for (let i = 1; i < walk.length; i++) { const s0 = along(walk[i - 1]), s1 = along(walk[i]), x0 = Math.abs(walk[i - 1][0]), x1 = Math.abs(walk[i][0]); for (let j = 0; j <= 40; j++) { const t = j / 40; if (t < Math.min(s0, s1) || t > Math.max(s0, s1)) continue; const x = Math.abs(s1 - s0) < 1e-6 ? Math.max(x0, x1) : lerp(x0, x1, (t - s0) / (s1 - s0)); w[j] = Math.max(w[j], x) } } }
  const top = Math.max(...w); let best = null; for (let a = 0.2; a < 2.05; a += 0.05) for (let b = 0.1; b < 2.05; b += 0.05) { const p = a / (a + b); let e = 0; for (let j = 1; j < 40; j++) { const t = j / 40; e += (Math.pow(t / p, a) * Math.pow((1 - t) / (1 - p), b) - w[j] / top) ** 2 } if (!best || e < best[0]) best = [e, a, b] }
  return outline[n] = { top, cut: [+best[1].toFixed(2), +best[2].toFixed(2)] } };
const strip = (n, cols, rows, teeth = 0) => { const g = G(n), R = g.P.length / 3 / cols, o = fit(n, g, cols), v = [], I = [];
  rows.forEach((t, j) => { const r = Math.round(t * (R - 1)), lit = Math.round(clamp(t, 0.12, 0.88) * (R - 1)), P = (i, k) => g.P[i * 3 + k], m = r * cols + ((cols - 1) >> 1); for (const u of [-1, 1]) { const e = lit * cols + (u < 0 ? 0 : cols - 1), q = lit * cols + ((cols - 1) >> 1), N = (k) => g.N[e * 3 + k] * 0.45 + g.N[q * 3 + k] * 0.55, c = (k) => P(m, k); v.push([c(0) + u * o.top * Math.sign(P(e, 0) * u || 1), c(1), c(2), N(0), N(1), N(2), t, u]) }
    if (j) { const k = j * 2; I.push(k - 2, k - 1, k, k - 1, k + 1, k) } });
  return { v, I, cut: [...o.cut, teeth] } };
const add = (name, s, o) => { nums[name] = shapes.length; shapes.push(Object.assign({ name, v: s.v, I: s.I, cut: s.cut }, o)); return s };
/* o.code: how much it moves (0-3) + 4 x how much light passes through (0-3) + 16 x (0 leaf, 1 petal, 2 dry or dull).
   o.plain: the simpler shape for a few metres away. o.bare: the simplest, with nothing cut out of it, for shadows and from afar. */
const LEAF = 3 + 4 * 2, PETAL = 2 + 4 * 3 + 16, DULL = 1 + 32;
const leafy = (name, from, cols, rows, code = LEAF, mid = {}) => add(name, sheet(from, cols, rows, mid), { code, from, plain: mid.plain });
const cutout = (from, cols, looks, middle, code = LEAF, teeth = 0) => { leafy(from + '0', from, cols, middle, code); looks.forEach(([name, rows], i) => add(name, strip(from, cols, rows, teeth), { code, from, bare: from + '0', plain: i ? looks[0][0] : undefined })) };
const ROWS = [0, 0.33, 0.67, 1];
cutout('leaf', 3, [['leaf4', [0, 1]], ['leaf6', [0, 0.45, 1]], ['leaf8', ROWS]], [0, 0.45, 1]); cutout('herb', 3, [['herb4', [0, 1]], ['herb6', [0, 0.45, 1]], ['herb8', ROWS]], [0, 0.4, 1]); cutout('lance', 3, [['lance4', [0, 1]], ['lance6', [0, 0.45, 1]], ['lance8', [0, 0.25, 0.5, 0.75, 1]]], [0, 0.42, 1]);
fit('pinna', G('pinna'), 3).cut = [0.45, 0.6]; cutout('pinna', 3, [['pinna4', [0, 1]]], [0, 0.5, 1], 2 + 4);
/* blades of grass bend a great deal, and are too narrow for an outline */
leafy('grass', 'grass', 2, [0, 0.22, 0.44, 0.64, 0.82, 1], 2 + 4, { wide: true, plain: 'grass5' }); leafy('grass5', 'grass', 2, [0, 0.36, 0.7, 1], 2 + 4, { wide: true, plain: 'grass3' });
/* the plainest of all: one triangle, a little wider to cover as much */
{ const one = (name, from, foot) => { const f = shapes[nums[from]], a = f.v[foot[0]], b = f.v[foot[1]], c = f.v[f.v.length - 1], v = [a, b, c].map(p => [...p]); v[0][1] *= 0.55; v[1][1] *= 0.55; v[0][2] *= 0.45; v[1][2] *= 0.45; const k = areaOf(f.v, f.I) / areaOf(v, [0, 1, 2]); v[0][0] *= Math.min(k, 1.6); v[1][0] *= Math.min(k, 1.6); add(name, { v, I: [0, 1, 2] }, { code: f.code, from: f.from }) }; one('grass3', 'grass', [0, 1]) }
for (const [n, teeth] of [['toothed', 11], ['wax', 0], ['velvet', 0], ['pentas', 0]]) cutout(n, 7, [[n + '4', [0, 1]], [n, ROWS]], [0, 0.42, 1], LEAF, teeth); cutout('heartleaf', 7, [['heartleaf4', [0, 1]], ['heartleaf', ROWS]], [0, 0.2, 0.66, 1]); outline.strawberry = { top: 0.6, cut: [0.5, 0.42] }; cutout('strawberry', 7, [['strawberry4', [0, 1]], ['strawberry', ROWS]], [0, 0.2, 0.66, 1], LEAF, 6);
cutout('spiral', 7, [['spiral6', [0, 0.4, 0.72, 1]], ['spiral', [0, 0.2, 0.4, 0.6, 0.8, 1]]], [0, 0.3, 0.68, 1]);
leafy('sheath', 'sheath', 9, [0, 0.4, 1], 2 + 4);
for (const [n, cols] of [['camellia', 17], ['violet', 17], ['princess', 17], ['saucer', 17], ['ivory', 11], ['star', 5], ['lily', 9], ['spoon', 9]]) cutout(n, cols, [[n + '4', [0, 1]], [n, [0, 0.5, 1]]], [0, 0.6, 1], PETAL); cutout('ray', 5, [['ray4', [0, 1]], ['ray', [0, 0.6, 1]]], [0, 0.6, 1], PETAL);
for (const n of ['fall', 'standard']) cutout(n, 13, [[n + '4', [0, 0.5, 1]], [n, [0, 0.25, 0.5, 0.75, 1]]], [0, 0.4, 1], PETAL);
leafy('antler', 'antler', 3, [0, 0.3, 0.65, 1], 1 + 4);
/* fans: a few wide wedges, each bent over at the web, which garden.js cuts into as many fingers as the real leaf has */
const fan = (name, from, segs, stride, rows, wedges, web, o = {}) => { const g = G(from), v = [], I = [], at = (s, t, c) => 1 + s * stride + (Math.round(t * rows) - 1) * 3 + c, ribs = [], out = lerp(1, 1 / Math.cos(Math.PI * 0.75 / wedges), 0.7);   /* a wedge cuts the corner between its two sides, so its ends are pushed out a little */
  for (let w = 0; w <= wedges; w++) { const i = clamp(Math.round(w / wedges * segs - 0.5), 0, segs - 1), side = w === 0 ? 0 : w === wedges ? 2 : 1, u = w / wedges * 2 - 1, tip = corner(g, at(i, 1, 1), 1, u); for (let c = 0; c < 3; c++) tip[c] *= out; ribs.push([v.push(corner(g, at(i, web, side), web, u)) - 1, v.push(tip) - 1]) }
  for (let w = 1; w <= wedges; w++) { const hub = v.push(corner(g, 0, 0, (w - 0.5) / wedges * 2 - 1)) - 1, [a, b] = ribs[w - 1], [c, d] = ribs[w]; I.push(hub, a, c, a, b, c, c, b, d) }
  return add(name, { v, I, cut: [web, segs, -2] }, Object.assign({ code: 2 + 4, from }, o)) };
{ const old = (name, from, segs, stride, rows, skip, web = 0.4) => { const g = G(from), v = [corner(g, 0, 0)], I = [], at = (s, t, c) => 1 + s * stride + (Math.round(t * rows) - 1) * 3 + c; for (let s = 0; s < segs; s += skip) { const e = Math.min(segs - 1, s + skip - 1), m = Math.min(segs - 1, s + (skip >> 1)); const L = v.push(corner(g, at(s, web, 0), 0.6)) - 1, R = v.push(corner(g, at(e, web, 2), 0.6)) - 1, Tp = v.push(corner(g, at(m, 1, 1), 1)) - 1; I.push(0, L, R, L, Tp, R) } return add(name, { v, I }, { code: 2 + 4, from }) };
  old('fan0', 'fan', 25, 15, 5, 3); old('palm0', 'palm', 43, 29, 9, 4, 0.45); }
fan('fan', 'fan', 25, 15, 5, 8, 0.4, { bare: 'fan0', plain: 'fan9' }); fan('fan9', 'fan', 25, 15, 5, 5, 0.4, { bare: 'fan0' }); fan('palm', 'palm', 43, 29, 9, 12, 0.44, { bare: 'palm0', plain: 'palm9' }); fan('palm9', 'palm', 43, 29, 9, 7, 0.44, { bare: 'palm0' });
/* a lily pad, a petal, leaf scrap or scale, and small round things: one square each, out of which garden.js cuts a circle. The pad gets its notch there too. */
const square = (flat) => { const v = []; for (const y of [-1, 1]) for (const x of [-1, 1]) v.push(flat ? [x, 0.04, -y, 0, 1, 0, (y + 1) / 2, x] : [x, y, 0, x * 0.35, y * 0.35, 0.87, (y + 1) / 2, x]); return { v, I: [0, 1, 2, 1, 3, 2] } };
{ const v = [[0, 0.012, 0, 0, 1, 0, 0]], I = [], n = 9; for (let k = 0; k <= n; k++) { const a = 0.17 + (Math.PI * 2 - 0.34) * k / n; v.push([Math.sin(a), 0.05, -Math.cos(a), 0, 1, 0, 1]); if (k) I.push(0, k + 1, k) } add('pad0', { v, I }, { code: 4 + 64, from: 'pad' }); }
{ const v = [], I = [0, 1, 2, 0, 2, 3]; for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; v.push([Math.sin(a) * 1.18, Math.cos(a) * 1.18, 0, Math.sin(a) * 0.35, Math.cos(a) * 0.35, 0.87, 0.5 + 0.5 * Math.cos(a)]) } add('chip0', { v, I }, { code: PETAL, from: 'petal' }); }
add('pad', Object.assign(square(true), { cut: [0.5, 0.5, -1] }), { code: 4 + 64, from: 'pad', bare: 'pad0' });
add('chip4', Object.assign(square(), { cut: [0.5, 0.5, 0] }), { code: PETAL, from: 'petal', bare: 'chip0' });
add('fleck', Object.assign(square(), { cut: [0.6, 0.5, 0] }), { code: DULL, from: 'petal', bare: 'chip0' });
/* small round things and thin stems always turn to face you: see garden.js */
add('dot', Object.assign(square(), { cut: [0.5, 0.5, -3] }), { code: 192, from: 'round', pack: 3, bare: 'dot0' }); add('dot0', { v: [0, 1, 2, 3].map(k => [Math.sin(k * Math.PI / 2) * 1.15, Math.cos(k * Math.PI / 2) * 1.15, 0, 0, 0, 1, 0.5 + 0.5 * Math.cos(k * Math.PI / 2)]), I: [0, 1, 2, 0, 2, 3] }, { code: 192, from: 'round', pack: 3 });
add('twig', { v: [[0, -0.5, 0, 0, 0, 1, 0], [0, -0.5, 0, 0, 0, -1, 0], [0, 0.5, 0, 0, 0, 1, 1], [0, 0.5, 0, 0, 0, -1, 1]], I: [0, 1, 2, 2, 1, 3] }, { code: 128, from: 'twig', pack: 2, plain: 'twig3' }); add('twig3', { v: [[0, -0.5, 0, 0, 0, 1, 0], [0, -0.5, 0, 0, 0, -1, 0], [0, 0.62, 0, 0, 0, 0, 1]], I: [0, 1, 2] }, { code: 128, from: 'twig', pack: 2 });
add('stem', { v: [[0, -0.5, 0, 0, 0, 1, 0], [0, -0.5, 0, 0, 0, -1, 0], [0, 0.5, 0, 0, 0, 1, 1], [0, 0.5, 0, 0, 0, -1, 1]], I: [0, 1, 2, 2, 1, 3] }, { code: 128, from: 'twig', pack: 2 });
/* branches of leaves, needles and moss: one bent card each, cut out by a picture that garden.js paints */
const card = (name, cell, drape) => { const v = []; for (const y of [0, 0.5, 1]) for (const x of [-0.5, 0.5]) { v.push([drape ? x * (y === 1 ? 0.45 : 1) : x, drape ? y - 1 : y, drape ? 0 : 0.1 * Math.sin(Math.PI * y) - (0.08), 0, drape ? 0 : 0.25, drape ? 1 : 0.97, y]) } add(name, { v, I: [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4] }, { code: (drape ? 2 + 4 : 2 + 4 * 2), card: cell, from: name }) };
card('bough', 0); card('sprig', 1); card('needles', 2); card('fork', 3); card('lichen', 4, true);
/* solid things */
const box = () => { const v = [], I = []; for (const [a, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) { const b = (a + 1) % 3, c = (a + 2) % 3, at = v.length; for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const x = [0, 0, 0]; x[a] = s * 0.5; x[b] = p * 0.5; x[c] = q * 0.5; const n = [0, 0, 0]; n[a] = s; v.push([...x, ...n, x[1] + 0.5]) } s > 0 ? I.push(at, at + 1, at + 2, at, at + 2, at + 3) : I.push(at, at + 2, at + 1, at, at + 3, at + 2) } return { v, I } };
const lathe = (pts, n, tone = () => 1, shift = 0) => { const v = [], I = [], m = pts.length; for (let k = 0; k <= n; k++) for (let j = 0; j < m; j++) { const a = k / n * Math.PI * 2 + shift, [r, y] = pts[j], p = pts[Math.max(0, j - 1)], q = pts[Math.min(m - 1, j + 1)]; let nr = q[1] - p[1], ny = -(q[0] - p[0]); const l = Math.hypot(nr, ny) || 1; v.push([Math.sin(a) * r, y, Math.cos(a) * r, Math.sin(a) * nr / l, ny / l, Math.cos(a) * nr / l, tone(j)]); if (k && j) { const b = k * (m) + j, c = b - m; I.push(c - 1, b - 1, c, b - 1, b, c) } } return { v, I } };
const capped = (s, y, r, n) => { const c = s.v.push([0, y, 0, 0, Math.sign(y), 0, 1]) - 1; for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; s.v.push([Math.sin(a) * r, y, Math.cos(a) * r, 0, Math.sign(y), 0, 1]); const p = c + 1 + k, q = c + 1 + (k + 1) % n; y > 0 ? s.I.push(c, p, q) : s.I.push(c, q, p) } return s };
const solid = (name, s, o = {}) => add(name, s, Object.assign({ solid: 1 }, o));
solid('box', box());
for (const n of [3, 4, 7]) solid('limb' + n, lathe([[1, -0.5], [0.672, 0.5]], n), { sway: 1, plain: n > 4 ? 'limb4' : n > 3 ? 'limb3' : undefined });
solid('pole3', lathe([[1.15, -0.5], [1.15, 0.5]], 3)); for (const n of [4, 6]) solid('pole' + n, capped(lathe([[1, -0.5], [1, 0.5]], n), 0.5, 1, n), { plain: n > 4 ? 'pole4' : 'pole3' });
solid('disc7', capped(lathe([[1, -0.5], [1, 0.5]], 7), 0.5, 1, 7), { plain: 'lid' }); solid('disc14', capped(lathe([[1, -0.5], [1, 0.5]], 14), 0.5, 1, 14), { plain: 'disc7' });
{ const v = [[0, 0.5, 0, 0, 1, 0, 1]], I = []; for (let k = 0; k < 11; k++) { const a = k / 11 * Math.PI * 2; v.push([Math.sin(a), 0.5, Math.cos(a), 0, 1, 0, 1]); I.push(0, 1 + k, 1 + (k + 1) % 11) } solid('lid', { v, I }) }
solid('cone', lathe([[1, -0.5], [0.02, 0.5]], 8));
{ const pot = [[0.7, -0.497], [0.93, 0.37], [1, 0.4], [0.985, 0.5], [0.9, 0.49], [0.87, 0.27]], tone = [0.62, 1, 1.2, 1.2, 0.66, 0.3]; solid('pot6', lathe([[0.74, -0.497], [1.04, 0.5], [0.86, 0.42]], 6, j => [0.7, 1.15, 0.3][j])); solid('pot9', lathe([[0.7, -0.497], [0.97, 0.38], [0.99, 0.5], [0.88, 0.3]], 9, j => [0.62, 1.05, 1.2, 0.3][j]), { plain: 'pot6' }); solid('pot16', lathe(pot, 16, j => tone[j]), { plain: 'pot9' }); }
solid('ball', lathe([[0.01, -1], [0.75, -0.66], [1, 0], [0.75, 0.66], [0.01, 1]], 8), { plain: 'octa' }); solid('egg', lathe([[0.01, -1], [0.86, -0.5], [0.86, 0.5], [0.01, 1]], 7), { plain: 'octa' });
solid('octa', { v: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(p => [...p, ...p, p[1] * 0.5 + 0.5]), I: [0, 2, 4, 4, 2, 1, 1, 2, 5, 5, 2, 0, 4, 3, 0, 1, 3, 4, 5, 3, 1, 0, 3, 5] });
/* trunks: twelve sides and five rings of the flared, twisted original */
{ const g = G('bark'), v = [], I = [], n = 12, rows = [29, 28, 26, 22, 14, 0]; for (let k = 0; k <= n; k++) for (let j = 0; j < rows.length; j++) { v.push(corner(g, rows[j] * 85 + Math.round(k % n / n * 84), 1)); if (k && j) { const b = k * rows.length + j, c = b - rows.length; I.push(c - 1, b - 1, c, b - 1, b, c) } } solid('bark', { v, I }, { sway: 1 }); }
/* everything else is made simpler by a program that takes away the corners that matter least */
const weld = (P, N, C, I) => { const key = {}, pos = [], nor = [], col = [], cnt = [], map = new Uint32Array(P.length / 3); for (let i = 0; i < map.length; i++) { const k = P[i * 3].toFixed(3) + ',' + P[i * 3 + 1].toFixed(3) + ',' + P[i * 3 + 2].toFixed(3); let j = key[k]; if (j == null) { j = key[k] = cnt.length; pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); nor.push(0, 0, 0); col.push(0, 0, 0); cnt.push(0) } map[i] = j; cnt[j]++; for (let c = 0; c < 3; c++) { nor[j * 3 + c] += N[i * 3 + c]; col[j * 3 + c] += C ? C[i * 3 + c] : 1 } }
  for (let j = 0; j < cnt.length; j++) { const l = Math.hypot(nor[j * 3], nor[j * 3 + 1], nor[j * 3 + 2]) || 1; for (let c = 0; c < 3; c++) { nor[j * 3 + c] /= l; col[j * 3 + c] /= cnt[j] } } const J = []; const n = I ? I.length : map.length; for (let k = 0; k < n; k += 3) { const a = map[I ? I[k] : k], b = map[I ? I[k + 1] : k + 1], c = map[I ? I[k + 2] : k + 2]; if (a !== b && b !== c && a !== c) J.push(a, b, c) }
  return { P: new Float32Array(pos), N: new Float32Array(nor), C: new Float32Array(col), I: new Uint32Array(J) } };
const fewer = (w, tris, weight = 0.15) => { const n = w.P.length / 3, A = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) A[i] = Math.sqrt(clamp(w.C[i]));
  let [J] = M.simplifyWithAttributes(w.I, w.P, 3, A, 3, [weight, weight, weight], null, Math.min(w.I.length, tris * 3), 1, []); if (J.length > tris * 3 * 1.25) { const [K] = M.simplifySloppy(w.I, w.P, 3, null, tris * 3, 1); if (K.length) J = K } return J };
/* Keep only the corners in use, each with the average colour of the corners nearby that went. */
const tidy = (w, lists) => { const used = new Map(), ord = []; for (const J of lists) for (const i of J) if (!used.has(i)) { used.set(i, ord.length); ord.push(i) } const n = ord.length, C = new Float32Array(n * 3), cnt = new Float32Array(n), b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 0; i < w.P.length; i++) { b[i % 3] = Math.min(b[i % 3], w.P[i]); b[i % 3 + 3] = Math.max(b[i % 3 + 3], w.P[i]) }
  const cell = Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / Math.max(6, Math.sqrt(n) / 1.6), h = {}, K = (x, y, z) => Math.floor((x - b[0]) / cell) * 1e6 + Math.floor((y - b[1]) / cell) * 1e3 + Math.floor((z - b[2]) / cell); ord.forEach((i, k) => { const q = K(w.P[i * 3], w.P[i * 3 + 1], w.P[i * 3 + 2]); (h[q] = h[q] || []).push(k) });
  for (let i = 0; i < w.P.length / 3; i++) { const x = w.P[i * 3], y = w.P[i * 3 + 1], z = w.P[i * 3 + 2]; let best = -1, d = 1e9; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) { const L = h[K(x + dx * cell, y + dy * cell, z + dz * cell)]; if (L) for (const k of L) { const o = ord[k] * 3, e = (w.P[o] - x) ** 2 + (w.P[o + 1] - y) ** 2 + (w.P[o + 2] - z) ** 2 + (w.N[o] * w.N[i * 3] + w.N[o + 1] * w.N[i * 3 + 1] + w.N[o + 2] * w.N[i * 3 + 2] < 0 ? cell * cell : 0); if (e < d) { d = e; best = k } } } if (best >= 0) { cnt[best]++; for (let c = 0; c < 3; c++) C[best * 3 + c] += w.C[i * 3 + c] } }
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3); ord.forEach((i, k) => { for (let c = 0; c < 3; c++) { P[k * 3 + c] = w.P[i * 3 + c]; N[k * 3 + c] = w.N[i * 3 + c]; C[k * 3 + c] = cnt[k] ? C[k * 3 + c] / cnt[k] : w.C[i * 3 + c] } }); return { P, N, C, I: lists.map(J => Uint32Array.from(J, i => used.get(i))) } };
const simple = (name, tris, o = {}) => { const g = G(name), w = weld(g.P, g.N, get(name, 'Gcolor'), g.I), t = tidy(w, [fewer(w, tris)]), v = []; let lo = 1e9, hi = -1e9; for (let i = 1; i < t.P.length; i += 3) { lo = Math.min(lo, t.P[i]); hi = Math.max(hi, t.P[i]) } for (let i = 0; i < t.P.length / 3; i++) v.push([t.P[i * 3], t.P[i * 3 + 1], t.P[i * 3 + 2], t.N[i * 3], t.N[i * 3 + 1], t.N[i * 3 + 2], (t.P[i * 3 + 1] - lo) / (hi - lo || 1)]); return add(name, { v, I: [...t.I[0]] }, Object.assign({ from: name }, o)) };
for (const [n, t] of [['boot', 12], ['banana', 34]]) simple(n, t, { code: n === 'banana' ? 2 + 4 * 2 : 1 });
for (const [n, t] of [['scarlet', 14], ['salvia', 14], ['ember', 12], ['lion', 10], ['orchid', 44]]) simple(n, t, { code: PETAL });
for (const [n, t] of [['pepper', 40], ['tomato', 48], ['starfruit', 90], ['berry', 160], ['finger', 36], ['bag', 150], ['raffia', 56], ['plaid', 64], ['basin', 160], ['rim', 72], ['boulder', 420], ['water', 48], ['insert', 60]]) simple(n, t, { solid: 1, plain: ['pepper', 'tomato'].includes(n) ? 'egg' : undefined });

/* ---------- light under the leaves ----------
   Count how much stands in each little cube of the garden, then look up from every cube in thirteen directions. */
const V = 5, X0 = 150, Y0 = -35, Z0 = -60, NX = 172, NY = 33, NZ = 272, dens = new Float32Array(NX * NY * NZ), vox = (x, y, z) => { const i = Math.floor((x - X0) / V), j = Math.floor((y - Y0) / V), k = Math.floor((z - Z0) / V); return i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ ? -1 : i + NX * (j + NY * k) };
const flat = { leaf: 0.42, herb: 0.5, lance: 0.35, grass: 0.3, pinna: 0.5, toothed: 0.55, wax: 0.55, velvet: 0.55, spiral: 0.45, heartleaf: 0.6, strawberry: 0.6, bough: 0.32, sprig: 0.3, needles: 0.2, fork: 0.2, lichen: 0.2, fan: 0.45, palm: 0.7, banana: 0.55, pad: 2.6 };
const cores = new Set(['box', 'plank', 'brick', 'siding', 'shingle', 'pane', 'loam', 'galvanized']);
const S = {}; for (const s of meta.shapes) S[s.name] = { n: s.n, P: get(s.name, 'P'), C: get(s.name, 'C'), D: get(s.name, 'D') };
for (const [name, s] of Object.entries(S)) for (let i = 0; i < s.n; i++) { const o = i * 10, p = [s.P[o], s.P[o + 1], s.P[o + 2]], q = s.P.subarray(o + 3, o + 7), k = [s.P[o + 7], s.P[o + 8], s.P[o + 9]];
  if (cores.has(name)) { const nn = k.map(v => Math.max(1, Math.ceil(v / 2.5))); if (nn[0] * nn[1] * nn[2] > 4e5) continue; for (let a = 0; a < nn[0]; a++) for (let b = 0; b < nn[1]; b++) for (let c = 0; c < nn[2]; c++) { const w = turn(q, [((a + 0.5) / nn[0] - 0.5) * k[0], ((b + 0.5) / nn[1] - 0.5) * k[1], ((c + 0.5) / nn[2] - 0.5) * k[2]]), id = vox(p[0] + w[0], p[1] + w[1], p[2] + w[2]); if (id >= 0) dens[id] += k[0] * k[1] * k[2] / nn[0] / nn[1] / nn[2] * 1.1 / Math.max(0.3, Math.min(...k) / 2.5) / V ** 2 } }
  else if (flat[name]) { const L = name === 'lichen' ? -1 : 1, parts = k[1] > 7 ? 3 : 1; for (let a = 0; a < parts; a++) { const w = turn(q, [0, L * k[1] * (a + 0.5) / parts, 0]), id = vox(p[0] + w[0], p[1] + w[1], p[2] + w[2]); if (id >= 0) dens[id] += flat[name] * k[0] * (name === 'pad' ? k[2] : k[1]) * 0.5 / parts / V ** 2 } } }
const sky = new Float32Array(dens.length), dirs = [[0, 1, 0, 1.4]]; for (let a = 0; a < 6; a++) dirs.push([Math.sin(a * 1.047) * 0.7, 0.71, Math.cos(a * 1.047) * 0.7, 0.8]); for (let a = 0; a < 6; a++) dirs.push([Math.sin(a * 1.047 + 0.5) * 0.93, 0.36, Math.cos(a * 1.047 + 0.5) * 0.93, 0.4]);
const sumW = dirs.reduce((a, d) => a + d[3], 0);
for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { let v = 0; for (const [dx, dy, dz, w] of dirs) { let t = 0; for (let r = 1; r <= 16; r++) { const s = r * 1.0, a = Math.round(i + dx * s), b = Math.round(j + dy * s), c = Math.round(k + dz * s); if (b >= NY || a < 0 || c < 0 || a >= NX || c >= NZ || b < 0) break; t += dens[a + NX * (b + NY * c)]; if (t > 5) break } v += w * Math.exp(-t * 0.85) } sky[i + NX * (j + NY * k)] = v / sumW }
const skyAt = (x, y, z) => { const u = clamp((x - X0) / V - 0.5, 0, NX - 1.01), v = clamp((y - Y0) / V - 0.5, 0, NY - 1.01), w = clamp((z - Z0) / V - 0.5, 0, NZ - 1.01), i = u | 0, j = v | 0, k = w | 0, a = u - i, b = v - j, c = w - k, g = (p, q, r) => sky[p + NX * (q + NY * r)]; return lerp(lerp(lerp(g(i, j, k), g(i + 1, j, k), a), lerp(g(i, j + 1, k), g(i + 1, j + 1, k), a), b), lerp(lerp(g(i, j, k + 1), g(i + 1, j, k + 1), a), lerp(g(i, j + 1, k + 1), g(i + 1, j + 1, k + 1), a), b), c) };
/* a coarser copy goes with the garden, for the solid things and the ground */
const SC = 10, SX = 86, SY = 10, SZ = 134, coarse = new Uint8Array(SX * SY * SZ); for (let k = 0; k < SZ; k++) for (let j = 0; j < SY; j++) for (let i = 0; i < SX; i++) { let t = 0; for (const a of [2.5, 7.5]) for (const b of [2.5, 7.5]) for (const c of [2.5, 7.5]) t += skyAt(X0 + i * SC + a, Y0 + j * SC + b, Z0 + k * SC + c); coarse[i + SX * (j + SY * k)] = Math.round(t / 8 * 255) }

/* ---------- which pieces stay ----------
   `keep` is the share that stays, by size in centimetres. The ones that stay are made larger to cover for the rest.
   Close to a plant that has its own close-up in the tour, everything stays as it was. */
const stars = meta.details.filter(d => d[2] < 34).map(d => [...d[1], Math.min(8, Math.max(3, d[2] * 0.36))]);
const starred = (x, y, z) => stars.some(s => (s[0] - x) ** 2 + (s[1] - y) ** 2 + (s[2] - z) ** 2 < s[3] ** 2);
const ramp = (list) => (v) => { let i = 0; while (i < list.length - 1 && v > list[i + 1][0]) i++; const a = list[i], b = list[Math.min(i + 1, list.length - 1)]; return a === b || v <= a[0] ? a[1] : lerp(a[1], b[1], clamp((v - a[0]) / (b[0] - a[0]))) };
const keep = { leaf: ramp([[3, 0.2], [8, 0.36], [14, 0.46], [22, 0.85]]), herb: ramp([[3, 0.18], [8, 0.32], [14, 0.42], [22, 0.8]]), lance: ramp([[3, 0.18], [8, 0.32], [15, 0.42], [25, 0.8], [40, 1]]), grass: ramp([[2, 0.03], [4, 0.08], [7, 0.28], [16, 0.62], [40, 0.9], [60, 1]]), pinna: ramp([[2, 0.3], [6, 0.6], [10, 0.8]]),
  toothed: () => 0.8, wax: () => 0.85, heartleaf: () => 0.75, strawberry: () => 0.92, twig: ramp([[2, 0.0], [4, 0.12], [7, 0.32], [11, 0.62], [16, 1]]), petal: ramp([[0.4, 0.05], [0.8, 0.16], [1.5, 0.42], [3, 0.75], [5, 1]]), round: ramp([[0.6, 0], [1.2, 0.34], [2, 0.6], [4, 0.85], [6, 1]]), bud: ramp([[0.6, 0.12], [1.2, 0.6], [2, 0.85], [4, 1]]),
  pole: ramp([[1.2, 0.0], [2, 0.12], [4, 0.35], [8, 0.8], [12, 1]]), bough: () => 0.85, sprig: () => 0.9, lichen: () => 0.8, ray: () => 0.9, star: () => 0.85, spoon: ramp([[1, 0.3], [2, 0.6], [4, 1]]), drupe: () => 0.85, disc: ramp([[0.8, 0], [1.5, 0.3], [3, 0.7], [5, 1]]), limb: () => 1, rock: () => 0.6 };

/* turn a flat or round scrap so that its thinnest side is its z */
const R2 = Math.SQRT1_2; const thin = (q, k) => { const m = k.indexOf(Math.min(...k)); return m === 2 ? [q, k] : m === 1 ? [mulq(q, [R2, 0, 0, R2]), [k[0], k[2], k[1]]] : [mulq(q, [0, R2, 0, R2]), [k[2], k[1], k[0]]] };
const leaves = [], solids = [];       /* what stays: shape, p where, q how it is turned, k how large, c its colour */
/* White, yellow and red flowers pale or darken toward the tip in their own way, so each sort of colour has its own copy of a
   petal. A dead leaf has its own copy too: no light comes through it. And so has the carpet of green that creeps over the front
   lawn, the first thing seen from the street: it is a carpet only while it is thick, so none of it is left out. */
const inCarpet = (x, z) => x > 750 && x < 880 && z > 918 && z < 1030;
const sortOf = (shape, c, mat) => { const s = shapes[nums[shape]], flower = s.code >> 4 === 1; let kind = null, code = s.code; if (!s.cut || s.code > 63) return shape;
  if (mat) { kind = 'carpet'; code = s.code & ~12 | 4 } else
  if (flower) { const m = Math.max(...c), n = Math.min(...c); kind = n > m * 0.55 ? 'white' : c[2] < c[1] * 0.6 && c[1] > c[0] * 0.3 ? 'gold' : c[2] > c[0] ? 'blue' : 'red' } else if (c[0] > c[1] * 1.12 && s.code !== DULL) { kind = 'dry'; code = DULL }
  if (!kind) return shape; const name = shape + ' ' + kind; if (nums[name] == null) { nums[name] = shapes.length; shapes.push(Object.assign({}, s, { name, code })) } return name };
const sums = {}; const tone = (name, D, i) => { const s = sums[name] = sums[name] || new Float64Array(7); for (let c = 0; c < 6; c++) s[c] += D[i * 6 + c]; s[6]++ };
/* the surface of a solid thing: garden.js has a small picture or a rule for each */
const SURF = { plain: 0, paint: 1, board: 2, bark: 3, painted: 4, brick: 5, shingle: 6, siding: 7, stone: 8, soil: 9, pane: 10, tin: 11, copper: 12, clay: 13, water: 14, cinnamon: 15, statue: 16, iron: 17, deck: 18, net: 19, fabric: 20, fruit: 21, slab: 22 };
const surfOf = { box: 'paint', plank: 'board', painted: 'painted', brick: 'brick', shingle: 'shingle', siding: 'siding', pane: 'pane', loam: 'soil', soil: 'soil', galvanized: 'tin', disc: 'plain', pole: 'plain', limb: 'bark', bark: 'bark', cinnamon: 'cinnamon', pot: 'clay', rock: 'stone', crown: 'plain', cone: 'plain', basin: 'stone', rim: 'stone', insert: 'stone', boulder: 'stone', water: 'water', raffia: 'fabric', plaid: 'fabric', bag: 'fabric', berry: 'fruit', tomato: 'fruit', pepper: 'fruit', starfruit: 'fruit', finger: 'fruit', round: 'plain', bud: 'plain' };
const lot = (x, z) => x > 165 && x < 985 && z > -55 && z < 1290;
let far = 0;
/* A fern or a coontie is known by its fronds: leaflets in two even rows. Thin a row out and it is no longer a fern, so first
   find the rows (every second leaflet, all pointing the same way, evenly spaced). Those leaflets stay, all of them, as they are. */
const frond = (s) => { const mark = new Uint8Array(s.n), P = s.P, U = [], F = [], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; for (let i = 0; i < s.n; i++) { const q = P.subarray(i * 10 + 3, i * 10 + 7); U.push(turn(q, [0, 1, 0])); F.push(turn(q, [0, 0, 1])) }
  for (let i = 0; i < s.n; i++) { if (mark[i]) continue; const row = [i]; let last = null; for (let j = i + 2; j < s.n && !mark[j]; j += 2) { const p = row[row.length - 1], d = [0, 1, 2].map(c => P[j * 10 + c] - P[p * 10 + c]), l = Math.hypot(...d); if (l < 0.05 || l > P[i * 10 + 8] || dot(U[p], U[j]) < 0.93 || dot(F[p], F[j]) < 0.8) break; const e = d.map(v => v / l); if (last && (dot(e, last[0]) < 0.95 || Math.abs(l / last[1] - 1) > 0.35)) break; last = [e, l]; row.push(j) } if (row.length > 4) for (const j of row) mark[j] = 1 } return mark };
const floorAt = (x, z) => meta.ground[Math.round(z / 10) * 113 + Math.round(x / 10)] || 0;
for (const [name, s] of Object.entries(S)) { if (name === 'iron') continue; const share = keep[name] || (() => 1), rows = ['lance', 'leaf', 'herb'].includes(name) ? frond(s) : null;
 for (let i = 0; i < s.n; i++) { const o = i * 10, p = [s.P[o], s.P[o + 1], s.P[o + 2]]; let q = [s.P[o + 3], s.P[o + 4], s.P[o + 5], s.P[o + 6]], k = [s.P[o + 7], s.P[o + 8], s.P[o + 9]]; if (!lot(p[0], p[2])) { far++; continue }
  const cm = Math.max(k[0] * (name === 'round' || name === 'petal' || name === 'bud' || name === 'disc' ? 2 : 1), k[1] * (name === 'round' || name === 'petal' || name === 'bud' ? 2 : 1), 0) * CM;
  if (name === 'painted' && Math.abs(k[1] - 1.313) < 0.02) continue;   /* the courses of a brick wall: garden.js draws those on the wall itself */
  const inFrond = name === 'pinna' || rows && rows[i], low = (name === 'leaf' || name === 'herb') && p[1] - floorAt(p[0], p[2]) < 1.8;   /* `low`: what creeps along the ground, better many and small */
  const dry = name === 'leaf' && s.D && s.D[i * 6] + s.D[i * 6 + 3] > 1.12 * (s.D[i * 6 + 1] + s.D[i * 6 + 4]);
  const star = starred(...p), mat = low && !dry && inCarpet(p[0], p[2]), keepIt = mat ? 1 : dry && cm > 12 ? 0.9 : name === 'pole' && k[0] >= 0.1 || inFrond ? 1 : low && !star && !dry ? Math.max(0.52, share(cm)) : star && !['twig', 'pole', 'round', 'disc', 'grass'].includes(name) ? 1 : Math.min(1, share(cm) * (star ? 1.8 : 1)); if (rnd() >= keepIt) continue;
  const big = low ? Math.min(1.25, 1 / Math.sqrt(keepIt)) : 1 / Math.sqrt(Math.max(keepIt, 0.12)); let c, shape = null, grow = 'all', solidKind = null;
  const D = s.D; if (D) c = [0, 1, 2].map(j => (D[i * 6 + j] + D[i * 6 + 3 + j]) / 2); else { const f = name === 'lichen' ? 0.5 : name === 'bough' || name === 'sprig' ? 0.8 : 0.9; c = [s.C[i * 3] * f, s.C[i * 3 + 1] * f, s.C[i * 3 + 2] * f] }
  switch (name) {
   case 'leaf': shape = cm > 19 || star ? 'leaf8' : cm > 12.5 ? 'leaf6' : 'leaf4'; break; case 'herb': shape = cm > 19 || star ? 'herb8' : cm > 12.5 ? 'herb6' : 'herb4'; break; case 'lance': shape = cm > 30 || star ? 'lance8' : cm > 14 ? 'lance6' : 'lance4'; break;
   case 'grass': shape = 'grass'; grow = 'wide'; break; case 'pinna': shape = 'pinna4'; break; case 'fan': shape = cm > 70 ? 'fan' : 'fan9'; break; case 'pad': shape = 'pad'; break;
   case 'petal': { [q, k] = thin(q, k); shape = 'chip4'; break }
   case 'twig': shape = Math.hypot(p[0] - 799, p[1] - 19) < 30 && Math.abs(p[2] - 876) < 14 ? 'stem' : 'twig'; grow = 'thick'; break;   /* the arch is made of nothing but twigs, so they count for more there */
   case 'round': case 'drupe': if (name === 'round' && k[1] < 0.55 * Math.min(k[0], k[2]) && cm < 9) { [q, k] = thin(q, k); p[1] += 0.12; shape = 'fleck' } else if (cm < 9) { shape = 'dot'; const r = Math.cbrt(k[0] * k[1] * k[2]); k = [Math.max(r, k[1] * 0.6) * 0.92, r, r] } else { solidKind = 'egg' } break;
   case 'bud': if (cm < 2.4) { shape = 'dot'; const r = Math.cbrt(k[0] * k[1] * k[2]); k = [r, r, r] } else solidKind = cm > 12 ? 'ball' : 'egg'; break;
   case 'pole': { const r = k[0] * CM; if (r < 0.62) { shape = 'stem'; grow = 'thick' } else solidKind = r > 1.6 ? 'pole6' : 'pole4'; break }
   case 'limb': { const r = k[0] * CM; solidKind = r > 7 ? 'limb7' : r > 1.6 ? 'limb4' : 'limb3'; break }
   case 'cinnamon': solidKind = k[0] * CM > 4 ? 'limb7' : 'limb4'; break; case 'pot': solidKind = k[0] * CM > 16 ? 'pot16' : 'pot9'; break;
   case 'disc': solidKind = k[0] * CM > 9 ? 'disc14' : 'disc7'; break; case 'soil': solidKind = 'lid'; break; case 'crown': solidKind = 'ball'; break; case 'rock': solidKind = 'egg'; break; case 'cone': solidKind = 'cone'; if (c[2] > c[0]) c = c.map(v => v * 0.6); break;   /* the caps of the lamps */
   case 'box': case 'plank': case 'painted': case 'brick': case 'shingle': case 'siding': case 'pane': case 'loam': case 'galvanized': solidKind = 'box'; break;
   default: shape = name }
  if (name === 'pole' && Math.abs(p[0] - 358) < 0.3 && p[1] < 0.5 && k[1] > 4) { p[0] = 358; p[1] += 0.15; q = [-R2, 0, 0, R2] }   /* the thin hose by the towers came in pieces that did not meet, and looked like a crack in the paving */
  if (name === 'box' && (Math.abs(p[2] - 845.45) < 0.05 && k[0] > 80 || Math.abs(p[0] - 575.55) < 0.05 && k[2] > 60)) { c = [0.27, 0.43, 0.57]; solids.push({ shape: 'box', surf: SURF.painted, p, q, k: [k[0] + 0.3, k[1], k[2] + 0.3], c, size: 99 }); continue }
  if (solidKind === 'box' && Math.abs(p[2] - 624.8) < 0.15 && k[1] < 1 && p[1] > 33) p[2] += 0.45;   /* the shed's gable: two layers a hair apart would flicker */
  if (name === 'siding') { const m = (s.C[i * 3] + s.C[i * 3 + 1] + s.C[i * 3 + 2]) / 3; c = [0, 1, 2].map(j => lerp(s.C[i * 3 + j], m, 0.12) * 0.52) }   /* the shed's boards: the sample corners lie in the dark grooves between them, so a pale blue shed came out navy. Take the paint itself */
  if (name === 'box' && k[0] === 51 && k[2] === 51) { solids.push({ shape: 'box', surf: SURF.siding, p, q, k, c: [0.13, 0.18, 0.243], size: 99 }); continue }   /* and its back wall, which the original leaves as one dark sheet: the same paint, the same boards */
  if (name === 'box' && Math.abs(k[0] - 2.5) < 0.01 && Math.abs(k[1] - 1.6) < 0.01) { k = [1.85, 1.2, k[2]]; c = c.map(v => v * 0.42) }   /* four bright green plant markers: on a big screen they looked like something left unfinished, so here they are smaller and darker */
  if (name === 'shingle' && Math.abs(k[1] - 2) < 0.01) p[1] += 0.6;   /* the main roof: the wall boards under it came through in pale lines */
  if (solidKind === 'box' && c[2] > c[0] * 1.35 && c[2] > 0.2) { const g = (c[0] + c[1] + c[2]) / 3; c = c.map(v => clamp(lerp(v, g, -0.10) * 1.05)) }
  if (solidKind || shapes[nums[shape]].solid) { solids.push({ shape: solidKind || shape, surf: SURF[name === 'bud' && cm > 12 ? 'clay' : surfOf[name] || 'plain'], p, q, k, c, size: Math.hypot(...k) }); continue }
  if (inFrond && !star && name !== 'pinna') shape = name + '4';
  if (mat) shape = name + '4'; shape = sortOf(shape, c, mat); if (dry) c = c.map(v => v * 0.72); if (mat) { c = c.map(v => v * 0.74); k = k.map(v => v * 0.84) }
  /* shade from the leaves above */
  const v = skyAt(p[0], p[1], p[2]), dark = lerp(0.58, 1.08, Math.pow(clamp(v * 1.3), 0.75));
  if (D) tone(shape, D, i); else { const s = sums[shape] = sums[shape] || new Float64Array(7); for (let j = 0; j < 3; j++) { s[j] += c[j] * 0.68; s[j + 3] += c[j] * 1.32 } s[6]++ }
  if (grow === 'all') k = k.map(v => v * Math.min(big, 1.75)); else if (grow === 'wide') k = [k[0] * Math.min(big * big, 1.4), k[1] * Math.min(big, 1.1), k[2]]; else k = [k[0] * Math.min(big, 1.6), k[1], k[2]];
  leaves.push({ shape, p, q, k, c: c.map(v => v * dark) }) } }
/* what each simple shape lost in colour from its foot to its tip */
for (const [n, s] of Object.entries(sums)) { const m = [0, 1, 2].map(c => (s[c] + s[c + 3]) / 2); shapes[nums[n]].lo = m.map((v, c) => +(s[c] / v || 1).toFixed(3)); shapes[nums[n]].hi = m.map((v, c) => +(s[c + 3] / v || 1).toFixed(3)) }
log('leaves', leaves.length, 'solids', solids.length, 'outside', far);

/* ---------- statues, beds and other single things ----------
   The numbers are the order in which the tour makes them: if the garden's model changes, check this list. The first word is
   the surface, the number how many triangles may stay. Number 10, a plant label with a name on it, is left out on purpose. */
const single = []; const PLAN = { 0: ['copper', 1100], 1: ['copper', 1100], 2: ['copper', 1100], 3: ['copper', 1100], 4: ['copper', 1100], 5: ['copper', 1100], 7: ['slab', 360], 8: ['water', 80], 9: ['plain', 760], 11: ['clay', 90], 12: ['clay', 90], 13: ['statue', 900], 14: ['paint', 500], 15: ['paint', 500], 17: ['statue', 760], 18: ['statue', 760], 19: ['statue', 500], 20: ['statue', 2200], 21: ['statue', 2800], 22: ['statue', 14000], 23: ['statue', 2400], 24: ['statue', 4600], 25: ['water', 900], 26: ['statue', 7000], 27: ['statue', 2400], 28: ['statue', 2600] };
const NAME = { 13: 'banana-heart', 17: 'cane-a', 18: 'cane-b', 19: 'cane-bow', 20: 'frog', 21: 'figure', 22: 'stone-post', 23: 'camellia-frog', 24: 'gargoyle', 25: 'blue-pot', 26: 'planter-face', 27: 'white-rabbit', 28: 'rabbit' };
/* A statue is read by its hollows: eyes, folds, the gaps between curls. Smooth a copy of it, see which corners now lie below the
   smoothed skin and which stand proud of it, and darken or lighten them a little. That survives when most of the corners go. */
const hollows = (w, amount) => { const n = w.P.length / 3, S = Float32Array.from(w.P), A = new Float32Array(n * 3), k = new Float32Array(n), b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 0; i < n * 3; i++) { b[i % 3] = Math.min(b[i % 3], S[i]); b[i % 3 + 3] = Math.max(b[i % 3 + 3], S[i]) } const size = Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]), sum = new Float32Array(n);
  for (let go = 1; go <= 24; go++) { A.fill(0); k.fill(0); for (let i = 0; i < w.I.length; i += 3) for (let e = 0; e < 3; e++) { const p = w.I[i + e], q = w.I[i + (e + 1) % 3]; for (let c = 0; c < 3; c++) { A[p * 3 + c] += S[q * 3 + c]; A[q * 3 + c] += S[p * 3 + c] } k[p]++; k[q]++ } for (let i = 0; i < n; i++) if (k[i]) for (let c = 0; c < 3; c++) S[i * 3 + c] = A[i * 3 + c] / k[i];
    if (go === 6 || go === 24) for (let i = 0; i < n; i++) sum[i] += ((S[i * 3] - w.P[i * 3]) * w.N[i * 3] + (S[i * 3 + 1] - w.P[i * 3 + 1]) * w.N[i * 3 + 1] + (S[i * 3 + 2] - w.P[i * 3 + 2]) * w.N[i * 3 + 2]) / size * (go === 6 ? 260 : 90) }
  for (let i = 0; i < n; i++) { const d = clamp(1 - amount * sum[i], 0.34, 1.22); for (let c = 0; c < 3; c++) w.C[i * 3 + c] *= d } };
const put = (name, surf, P, N, C, I, tris, o = {}) => { const w = weld(P, N, C, I); if (o.hollow) hollows(w, o.hollow); const hi = fewer(w, tris, o.weight), lo = tris > 500 ? fewer({ P: w.P, N: w.N, C: w.C, I: hi }, Math.round(tris * 0.24), o.weight) : null, t = tidy(w, lo ? [hi, lo] : [hi]);
  for (let i = 0; i < t.C.length / 3; i++) { const v = skyAt(t.P[i * 3] + t.N[i * 3] * 3, t.P[i * 3 + 1] + t.N[i * 3 + 1] * 3, t.P[i * 3 + 2] + t.N[i * 3 + 2] * 3), d = lerp(0.62, 1.05, Math.pow(clamp(v * 1.3), 0.75)); for (let c = 0; c < 3; c++) t.C[i * 3 + c] *= d }
  single.push({ name, surf: SURF[surf], P: t.P, N: t.N, C: t.C, I: t.I }); log('  ', name, (I ? I.length : P.length / 3) / 3, '->', hi.length / 3, lo ? lo.length / 3 : '', 'corners', t.P.length / 3) };
for (const s of meta.singles) { const plan = PLAN[s.i]; if (!plan) continue; const n = 'single' + s.i, P = get(n, 'P'), N = get(n, 'N') || new Float32Array(P.length), C = get(n, 'D'), I = get(n, 'I', Uint32Array), m = s.matrix, W = new Float32Array(P.length), U = new Float32Array(P.length), det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
  const sq = [0, 1, 2].map(c => m[c * 4] ** 2 + m[c * 4 + 1] ** 2 + m[c * 4 + 2] ** 2);
  for (let i = 0; i < P.length; i += 3) for (let r = 0; r < 3; r++) { W[i + r] = m[r] * P[i] + m[4 + r] * P[i + 1] + m[8 + r] * P[i + 2] + m[12 + r]; U[i + r] = m[r] * N[i] / sq[0] + m[4 + r] * N[i + 1] / sq[1] + m[8 + r] * N[i + 2] / sq[2] }
  const J = I ? Uint32Array.from(I) : Uint32Array.from({ length: P.length / 3 }, (_, i) => i); if (det < 0) for (let i = 0; i < J.length; i += 3) { const t = J[i]; J[i] = J[i + 1]; J[i + 1] = t }
  if (s.i === 8) for (let i = 1; i < W.length; i += 3) W[i] = 0.3;
  if (s.i === 9) for (let i = 1; i < W.length; i += 3) W[i] += 0.5;   /* the flat blue hose lies three centimetres higher: the ground here is made of larger pieces, and it dipped in and out of them */
  put(NAME[s.i] || n, plan[0], W, U, C, J, plan[1], { weight: s.i >= 17 && s.i <= 19 ? 1.2 : 0.25, hollow: s.i >= 20 && s.i !== 25 ? 1 : 0 }) }
{ const g = G('iron'), s = S.iron, o = [s.P[0], s.P[1], s.P[2]], q = s.P.subarray(3, 7), k = [s.P[7], s.P[8], s.P[9]], W = new Float32Array(g.P.length), U = new Float32Array(g.P.length), C = get('iron', 'Gcolor'); const m = [0, 1, 2].map(c => (s.D[c] + s.D[c + 3]) / 2); let a = 0; for (const v of C) a += v / C.length;
 for (let i = 0; i < W.length; i += 3) { const w = turn(q, [g.P[i] * k[0], g.P[i + 1] * k[1], g.P[i + 2] * k[2]]), u = turn(q, [g.N[i], g.N[i + 1], g.N[i + 2]]); for (let c = 0; c < 3; c++) { W[i + c] = w[c] + o[c]; U[i + c] = u[c]; C[i + c] *= m[c] / a } } put('heron', 'iron', W, U, C, g.I, 6200, { weight: 0.2 }) }
/* the dock itself: a flat outline in the original, given the thickness of its boards */
{ const pts = (meta.pier.match(/-?[\d.]+ -?[\d.]+/g) || []).map(p => p.split(' ').map(Number)); const y = meta.dockY, P = [], N = [], I = []; const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); let A = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; A += p[0] * q[1] - q[0] * p[1] }); if (A < 0) pts.reverse();
 const idx = pts.map((_, i) => i); pts.forEach(p => { P.push(p[0], y, p[1]); N.push(0, 1, 0) }); let guard = 0; while (idx.length > 2 && guard++ < 400) { for (let i = 0; i < idx.length; i++) { const a = pts[idx[(i + idx.length - 1) % idx.length]], b = pts[idx[i]], c = pts[idx[(i + 1) % idx.length]]; if (cross(a, b, c) <= 1e-6) continue; if (idx.some(k => { const p = pts[k]; return p !== a && p !== b && p !== c && cross(a, b, p) > 0 && cross(b, c, p) > 0 && cross(c, a, p) > 0 })) continue; I.push(idx[(i + idx.length - 1) % idx.length], idx[(i + 1) % idx.length], idx[i]); idx.splice(i, 1); break } }
 pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [(q[1] - p[1]) / l, 0, -(q[0] - p[0]) / l], at = P.length / 3; P.push(p[0], y, p[1], q[0], y, q[1], q[0], y - 1.9, q[1], p[0], y - 1.9, p[1]); for (let k = 0; k < 4; k++) N.push(...n); I.push(at, at + 1, at + 2, at, at + 2, at + 3) });
 const C = []; for (let i = 0; i < P.length / 3; i++) { const e = i < pts.length ? 1 : 0.55; C.push(0.42 * e, 0.40 * e, 0.36 * e) } single.push({ name: 'dock-boards', surf: SURF.deck, P: new Float32Array(P), N: new Float32Array(N), C: new Float32Array(C), I: [Uint32Array.from(I)] }) }
{ const P = get('single6', 'P'), I = get('single6', 'I', Uint32Array); single.push({ name: 'pool-net', surf: SURF.net, P, N: get('single6', 'N') || new Float32Array(P.length).fill(0.57), C: new Float32Array(P.length).fill(0.02), I: [I || Uint32Array.from({ length: P.length / 3 }, (_, i) => i)] }) }

/* ---------- packing ---------- */
const bytes = []; const w8 = (v) => bytes.push(clamp(Math.round(v), 0, 255)), w16 = (v) => { v = clamp(Math.round(v), 0, 65535); bytes.push(v & 255, v >> 8) };
const spot = (p) => { w16((p[0] - 150) / 860 * 65535); w16((p[1] + 35) / 180 * 65535); w16((p[2] + 60) / 1360 * 65535) };
const quat = (q) => { const l = Math.hypot(...q); q = q.map(v => v / l); let m = 0; for (let i = 1; i < 4; i++) if (Math.abs(q[i]) > Math.abs(q[m])) m = i; if (q[m] < 0) q = q.map(v => -v); const r = q.filter((_, i) => i !== m).map(v => Math.round((v * Math.SQRT2 * 0.5 + 0.5) * 1023)); let n = (m * 2 ** 30) + (r[0] * 2 ** 20) + (r[1] * 2 ** 10) + r[2]; bytes.push(n % 256, Math.floor(n / 256) % 256, Math.floor(n / 65536) % 256, Math.floor(n / 16777216) % 256) };
const sized = (k) => { for (const v of k) w8(Math.log2(Math.max(v, 0.02) / 0.02) * 18) };
const paint = (c) => { for (const v of c) w8(Math.sqrt(clamp(v, 0, 1.3) / 1.3) * 255) };
/* To keep the files small, everything is squeezed the way a zip file is (garden.js has the few lines that undo it). That works
   far better when like stands next to like, so numbers of one sort are written together, and where neighbours are nearly the
   same only the difference is written. `parts` says how: [how many bytes, how many belong together, is it a difference]. */
const squeeze = (b) => zlib.deflateRawSync(Buffer.from(b), { level: 9 }).toString('base64');
const fold = (b, parts) => { const out = new Uint8Array(b.length); let at = 0; for (const [n, wide, step] of parts) { const src = b.slice(at, at + n), m = n / wide; if (step) for (let i = n - 2; i >= wide; i -= 2) { let d = (src[i] | src[i + 1] << 8) - (src[i - wide] | src[i - wide + 1] << 8); d = (d << 16) >> 16; d = d < 0 ? -2 * d - 1 : 2 * d; src[i] = d & 255; src[i + 1] = d >> 8 } for (let i = 0; i < m; i++) for (let j = 0; j < wide; j++) out[at + j * m + i] = src[i * wide + j]; at += n } return squeeze(out) };
const CELL = 100, cellOf = (p, c = CELL) => Math.floor((p[0] - 150) / c) + 100 * Math.floor((p[2] + 60) / c);
const bundle = (list, c) => { const cells = {}; for (const r of list) { const k = cellOf(r.p, c), key = r.shape + (r.surf != null ? '|' + r.surf : ''); ((cells[k] = cells[k] || {})[key] = cells[k][key] || []).push(r) } const index = []; bytes.length = 0;
  for (const k of Object.keys(cells).map(Number).sort((a, b) => a - b)) { const row = [k]; for (const key of Object.keys(cells[k]).sort()) { const L = cells[k][key], [sh, su] = key.split('|'); row.push(nums[sh], su == null ? 0 : +su, L.length); if (L[0].surf == null) L.sort((a, b) => a.o - b.o);   /* tufts are shuffled here, so that a tree thins out evenly */
    for (const r of L) { spot(r.p); quat(r.q); if (r.surf != null) for (const v of r.k) w16(Math.log2(Math.max(v, 0.02) / 0.02) * 3000); else sized(r.k); paint(r.c) } } index.push(row) } const wide = list[0].surf != null ? 19 : 16; return { index, b64: fold(Uint8Array.from(bytes), [[bytes.length, wide, false]]) } };
/* Leaves are most of it, so they are written shortest: about 7 bytes each. Each square and each sort of leaf is a run, in the
   order in which the tour made them, so the next leaf is usually the neighbour on the same twig. `unfold` in garden.js reads this. */
const leafBundle = (list) => { const cells = {}; for (const r of list) { const k = cellOf(r.p); ((cells[k] = cells[k] || {})[r.shape] = cells[k][r.shape] || []).push(r) } const index = [], cols = Array.from({ length: 19 }, () => []), put = (c, v) => cols[c].push(clamp(Math.round(v), 0, 255)), size = (v) => Math.log2(Math.max(v, 0.02) / 0.02) * 9;
  const step = (c, now, was, n) => { let d = ((now - was) % n + n) % n; if (d >= n / 2) d -= n; d = d < 0 ? -2 * d - 1 : 2 * d; put(c, d & 255); put(c + 1, d >> 8) };
  for (const k of Object.keys(cells).map(Number).sort((a, b) => a - b)) { const row = [k], x0 = 150 + (k % 100) * CELL, z0 = -60 + Math.floor(k / 100) * CELL; for (const sh of Object.keys(cells[k]).sort()) { const L = cells[k][sh], s = shapes[nums[sh]]; let X = 0, Y = 0, Z = 0; row.push(nums[sh], 0, L.length);
    for (const r of L) { const x = clamp(Math.round((r.p[0] - x0) / CELL * 2047), 0, 2047), y = clamp(Math.round((r.p[1] + 35) / 180 * 4095), 0, 4095), z = clamp(Math.round((r.p[2] - z0) / CELL * 2047), 0, 2047); step(0, x, X, 2048); step(2, y, Y, 4096); step(4, z, Z, 2048); X = x; Y = y; Z = z; put(6, size(r.k[0]));
      const c = r.c.map(v => Math.sqrt(clamp(v, 0, 1.3) / 1.3)); put(7, c[0] * 31); put(8, c[1] * 63); put(9, c[2] * 31); if (s.pack === 3) continue; put(17, size(r.k[1]));
      if (s.pack === 2) turn(r.q, [0, 1, 0]).forEach((v, i) => put(14 + i, v * 127 + 128)); else { let q = r.q, m = 0; const l = Math.hypot(...q); q = q.map(v => v / l); for (let i = 1; i < 4; i++) if (Math.abs(q[i]) > Math.abs(q[m])) m = i; if (q[m] < 0) q = q.map(v => -v); put(10, m); q.filter((_, i) => i !== m).forEach((v, i) => put(11 + i, (v * Math.SQRT2 * 0.5 + 0.5) * 255)); if (!s.kz) put(18, size(r.k[2])) } } } index.push(row) }
  return { index, b64: squeeze([].concat(...cols)) } };
const cards = leaves.filter(r => shapes[nums[r.shape]].card != null), plain = leaves.filter(r => shapes[nums[r.shape]].card == null);
{ const ks = {}; for (const l of plain) { const q = ks[l.shape] = ks[l.shape] || [1e9, -1e9]; const t = l.k[2] / l.k[1]; q[0] = Math.min(q[0], t); q[1] = Math.max(q[1], t) } for (const n in ks) if (ks[n][1] / ks[n][0] < 1.03) shapes[nums[n]].kz = +((ks[n][0] + ks[n][1]) / 2).toFixed(3) }
for (const r of cards) r.o = rnd(); const A = leafBundle(plain), B = bundle(cards, 400), Cc = bundle(solids, 200);
const ones = single.map(s => { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; s.P.forEach((v, i) => { b[i % 3] = Math.min(b[i % 3], v); b[i % 3 + 3] = Math.max(b[i % 3 + 3], v) }); const c = [0, 1, 2].map(i => (b[i] + b[i + 3]) / 2), r = Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2;
  bytes.length = 0; for (let i = 0; i < s.P.length; i++) w16((s.P[i] - c[i % 3]) / r * 32767 + 32768); const n = s.P.length / 3; for (let i = 0; i < n * 3; i++) w8(s.N[i] * 127 + 128); for (let i = 0; i < n * 3; i++) w8(Math.sqrt(clamp(s.C[i], 0, 1.3) / 1.3) * 255); const lists = s.I.map(J => J.length); for (const J of s.I) for (const i of J) bytes.push(i & 255, i >> 8);
  return { name: s.name, surf: s.surf, c: c.map(v => +v.toFixed(3)), r: +r.toFixed(4), n, lists, d: fold(Uint8Array.from(bytes), [[n * 6, 6, true], [n * 3, 3], [n * 3, 3], [bytes.length - n * 12, 2, true]]) } });
const round = (v) => +v.toFixed(3);
for (const s of shapes) { if (s.plain) s.plain = nums[s.plain]; if (s.bare) s.bare = nums[s.bare] }
const table = shapes.map(s => ({ n: s.name, plain: s.plain, bare: s.bare, cut: s.cut, v: s.v.map(p => p.length === 8 ? p : [...p, 0]).flat().map(round), i: s.I, code: s.code || 0, lo: s.lo, hi: s.hi, kz: s.kz, pack: s.pack, card: s.card, solid: s.solid, sway: s.sway }));
/* The named things: name, middle, size, and from which side and how high the tour itself looks at them. */
const extra = [['towers', [331.5, 13, 1025], 42, 0.55, 0.2], ['beds', [318, 9, 1090], 70, 0.33, 0.36], ['porch', [642, 14, 812], 52, 0.12, 0.12], ['pool', [628, 6, 490], 150, 2.7, 0.5], ['shed', [797, 19, 633], 66, -2.521, 0.206], ['tomato', [262, 20, 1096], 24, 0.5, 0.1], ['compost', [451, 12, 696], 44, -1.1, 0.5], ['moss', [330, 40, 812], 60, 0.6, -0.1]];
const seen = [...extra, ...meta.details.filter(d => !extra.some(e => e[0] === d[0]))], places = [...seen.map(([id, c, span, yaw, pitch]) => [id, ...c.map(v => +v.toFixed(1)), +span.toFixed(1), +yaw.toFixed(2), +pitch.toFixed(2)]), ...meta.items.filter(i => !seen.some(d => d[0] === i[0])).map(i => [i[0], i[3], +(floorAt(i[3], i[4]) + 6).toFixed(1), i[4], 16, 0, 0.3])];
const first = { cell: CELL, cards: B.index, solids: Cc.index, leaves: A.index, shapes: table, places, sky: { x: X0, y: Y0, z: Z0, c: SC, n: [SX, SY, SZ] } };
const note = '/* Made by tools/build-garden.js. Do not change it by hand: run the tool again. */\n';
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'garden-data.js'), note + 'SSM.gardenData = ' + JSON.stringify(Object.assign(first, { skyData: squeeze(coarse), cardData: B.b64, solidData: Cc.b64, ones, skins: meta.skins })) + ';\n');
fs.writeFileSync(path.join(out, 'garden-data-leaves.js'), note + '/* The leaves. */\nSSM.gardenData.leafData = "' + A.b64 + '";\n');
for (const f of ['garden-data.js', 'garden-data-leaves.js']) log(f, (fs.statSync(path.join(out, f)).size / 1e6).toFixed(2) + ' MB');
const triOf = (L) => L.reduce((a, r) => a + shapes[nums[r.shape]].I.length / 3, 0); log('triangles: leaves', triOf(plain), 'cards', triOf(cards), 'solids', triOf(solids), 'single', single.reduce((a, s) => a + s.I[0].length / 3, 0));
};

(async() => { const t = Date.now(); let raw = null;
 if (rawFolder && fs.existsSync(path.join(rawFolder, 'meta'))) { raw = {}; for (const f of fs.readdirSync(rawFolder)) raw[f] = fs.readFileSync(path.join(rawFolder, f)); log('starting from', rawFolder) }
 else { raw = await readTour(); log('read the tour in', Math.round((Date.now() - t) / 1000), 'seconds'); if (rawFolder) { fs.mkdirSync(rawFolder, { recursive: true }); for (const f in raw) fs.writeFileSync(path.join(rawFolder, f), raw[f]) } }
 let found = null; const places = [optimizer && path.join(optimizer, 'index.js'), optimizer && path.join(optimizer, 'node_modules/meshoptimizer/index.js')].filter(Boolean); try { places.push(require.resolve('meshoptimizer')) } catch (e) {}
 for (const f of places) if (!found && fs.existsSync(f)) found = f; if (!found) throw new Error('meshoptimizer was not found. Install it outside this repository and say where: --meshoptimizer <folder>');
 const M = (await import(pathToFileURL(found).href)).MeshoptSimplifier; await M.ready; M.useExperimentalFeatures = true; lighten(raw, M); log('done in', Math.round((Date.now() - t) / 1000), 'seconds') })().catch (e => { console.error(e.message); process.exit(1) });
