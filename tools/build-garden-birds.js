/* build-garden-birds.js: takes nine of the garden's birds out of the garden model, makes each
   one small enough for a game (at most 1,500 triangles where the garden uses 200,000 to
   560,000), and packs them into js/garden-birds-data.js. With --calls it also makes
   js/garden-calls.js from the garden's own recordings.

   You only need this if the garden's birds change. The game never runs it.

   How a bird gets lighter. In the garden every feather is a shape of its own. Seen from a
   path, what counts is the outline and the pattern. So the tool wraps each part of the bird (body,
   wing, tail, head) in a plain skin of a few hundred triangles, and then looks from
   every point of that skin straight in at the real bird, and writes down the colour of the feather
   it meets. The pictures it paints that way lie on the plain skin. Bills, eyes and legs are
   the garden's own shapes with fewer sides.

   It needs what build-figment.js needs (the garden running on this machine, Playwright, meshoptimizer),
   and for --calls the program ffmpeg and the garden's folder public/calls.

   node tools/build-garden-birds.js [--garden http://127.0.0.1:5199] [--mesh <folder with node_modules>] [--calls <the garden's folder>] [--look <folder>] */
'use strict';
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url'), { execFileSync } = require('child_process');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const GARDEN = arg('garden', 'http://127.0.0.1:5199'), MESH = arg('mesh', process.cwd()), LOOK = arg('look', ''), CALLS = arg('calls', ''), JS = path.join(__dirname, '..', 'js');

/* name in the game, name in the garden's records, height above the ground there, the three figures the records give, and which way it faces */
const BIRDS = [
  { id: 'jay', code: 'blujay', title: 'Blue Jay', call: 'blujay', photo: false },
  { id: 'woodpecker', code: 'rebwoo', title: 'Red-bellied Woodpecker', call: 'rebwoo', photo: false },
  { id: 'crow', code: 'fiscro', title: 'Fish Crow', call: 'fiscro', photo: false },
  { id: 'hawk', code: 'reshaw', title: 'Red-shouldered Hawk', call: 'reshaw', photo: false },
  { id: 'crane', code: 'sandhill', title: 'Sandhill Crane', call: 'sancra', photo: true },
  { id: 'owl', code: 'owl', title: 'Barred Owl', call: 'brdowl', photo: true },
  { id: 'wren', code: 'carwre', title: 'Carolina Wren', call: 'carwre', photo: true },
  { id: 'cardinal', code: 'norcar', title: 'Northern Cardinal', call: 'norcar', photo: true },
  { id: 'heron', code: 'heron', title: 'Little Blue Heron', call: null, photo: true } ];

/* ================================================================ in the browser */
const harvest = (T, rig, records, grounds, BIRDS) => {
  const { PI, sin, cos, abs, min, max, sqrt, floor } = Math, TAU = PI * 2, clamp = (v, a = 0, b = 1) => min(b, max(a, v)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
  const N = 1024, TALL = 2048, FINE = 1.3 /* how fine the feathers are painted */, cv = document.createElement('canvas'); cv.width = N; cv.height = TALL; const cx = cv.getContext('2d'); cx.fillStyle = '#6a5a4a'; cx.fillRect(0, 0, N, TALL); let penX = 2, penY = 2, tall = 0; const G = 2, srgb = (v) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
  const patch = (w, h, paint) => { if (w > 60) { w = Math.round(w * FINE); h = Math.round(h * FINE); } if (penX + w + G > N) { penX = 2; penY += tall + G * 2; tall = 0; } const x = penX, y = penY; penX += w + G * 2; tall = max(tall, h); const im = cx.createImageData(w + 2 * G, h + 2 * G), hold = Array.from({ length: h }, (_, j) => Array.from({ length: w }, (_, i) => paint((i + 0.5) / w, (j + 0.5) / h)));
    /* where nothing was met, take the nearest colour in the row */ let last = [0.2, 0.17, 0.14]; for (const row of hold) { for (let k = 0; k < 2; k++) for (let i = 0; i < w; i++) { const q = k ? w - 1 - i : i; if (row[q]) last = row[q]; else if (k) row[q] = last; } }
    for (let j = 0; j < h + 2 * G; j++) for (let i = 0; i < w + 2 * G; i++) { const c = hold[clamp(j - G, 0, h - 1)][clamp(i - G, 0, w - 1)], k = (j * (w + 2 * G) + i) * 4; im.data[k] = clamp(srgb(c[0])) * 255; im.data[k + 1] = clamp(srgb(c[1])) * 255; im.data[k + 2] = clamp(srgb(c[2])) * 255; im.data[k + 3] = 255; } cx.putImageData(im, x - G, y - G); return (u, v) => [(x + u * w) / N, (y + v * h) / N]; };
  const flat = new Map(), plain = (c) => { const k = c.map(v => v.toFixed(3)).join(); if (!flat.has(k)) flat.set(k, patch(4, 4, () => c)); return () => flat.get(k)(0.5, 0.5); };

  /* The garden's shapes as grids: a point, a colour and a share of the head's movement for any place on them. */
  const where = (mesh) => { if (mesh.where) return mesh.where; const p = mesh.geometry.attributes.position, n = p.count, P = new Float32Array(n * 3), v = new T.Vector3(); for (let i = 0; i < n; i++) { if (mesh.isSkinnedMesh) mesh.getVertexPosition(i, v); else v.fromBufferAttribute(p, i); v.applyMatrix4(mesh.matrixWorld); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; } return mesh.where = P; };
  const grid = (mesh, i) => { const c = mesh.geometry.cap ? mesh.geometry.cap[i] : i, P = where(mesh), C = mesh.geometry.attributes.color.array, S = mesh.geometry.attributes.skinWeight; const mix = (A, stride, dims, off = 0) => (t, a) => { const y = clamp(t) * c.length, r = min(c.length - 1, floor(y)), x = (((a / TAU) % 1) + 1) % 1 * c.sides, k = floor(x) % c.sides, l = (k + 1) % c.sides, f = y - r, g = x - floor(x), out = []; for (let d = 0; d < dims; d++) { const at = (rr, kk) => A[(c.base + rr * c.sides + kk) * stride + off + d]; out.push((1 - f) * ((1 - g) * at(r, k) + g * at(r, l)) + f * ((1 - g) * at(r + 1, k) + g * at(r + 1, l))); } return out; };
    return { P: mix(P, 3, 3), C: mix(C, 3, 3), W: S ? mix(S.array, 4, 1, 1) : null, cap: c }; };
  /* What a ray meets first: the triangles of the chosen shapes, sorted into boxes. */
  const target = (list, cell = 0.14) => { const tri = [], box = new Map(), key = (x, y, z) => x * 73856093 ^ y * 19349663 ^ z * 83492791; for (const [mesh, keep] of list) { const P = where(mesh), C = mesh.geometry.attributes.color.array, g = mesh.geometry, caps = g.cap || [], put = (a, b, c) => { const q = tri.length; tri.push([P.subarray(a * 3, a * 3 + 3), P.subarray(b * 3, b * 3 + 3), P.subarray(c * 3, c * 3 + 3), a, b, c, C]); const t = tri[q], lo = [0, 1, 2].map(k => floor(min(t[0][k], t[1][k], t[2][k]) / cell)), hi = [0, 1, 2].map(k => floor(max(t[0][k], t[1][k], t[2][k]) / cell)); for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = key(x, y, z); let l = box.get(k); if (!l) box.set(k, l = []); l.push(q); } };
      caps.forEach((c, i) => { if (!keep(c, i, mesh)) return; for (let r = 0; r < c.length; r++) for (let j = 0; j < c.sides; j++) { const a = c.base + r * c.sides + j, b = c.base + r * c.sides + (j + 1) % c.sides; put(a, b, a + c.sides); put(b, b + c.sides, a + c.sides); } }); }
    const seen = new Int32Array(tri.length); let id = 0;
    return (o, d, reach) => { id++; let best = reach, hit = null, prev = null; for (let s = 0; s <= reach + cell; s += cell * 0.45) { if (hit && best < s - cell) break; const k = key(floor((o[0] + d[0] * s) / cell), floor((o[1] + d[1] * s) / cell), floor((o[2] + d[2] * s) / cell)); if (k === prev) continue; prev = k; const l = box.get(k); if (!l) continue; for (const q of l) { if (seen[q] === id) continue; seen[q] = id; const [A, Bq, Cq] = tri[q], e = sub(Bq, A), f = sub(Cq, A), p = cross(d, f), det = e[0] * p[0] + e[1] * p[1] + e[2] * p[2]; if (abs(det) < 1e-12) continue; const t = sub(o, A), u = (t[0] * p[0] + t[1] * p[1] + t[2] * p[2]) / det; if (u < 0 || u > 1) continue; const r = cross(t, e), v = (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / det; if (v < 0 || u + v > 1) continue; const h = (f[0] * r[0] + f[1] * r[1] + f[2] * r[2]) / det; if (h > 0 && h < best) { best = h; hit = [q, u, v]; } } }
      if (!hit) return null; const [q, u, v] = hit, [, , , a, b, c, C] = tri[q]; return { d: best, c: [0, 1, 2].map(k => C[a * 3 + k] * (1 - u - v) + C[b * 3 + k] * u + C[c * 3 + k] * v) }; }; };

  const all = [];
  for (const info of BIRDS) {
    const code = info.code, m = rig({ code, kind: 'bird' }, true, undefined, 'garden'), wader = code === 'sandhill' || code === 'heron', owl = code === 'owl'; m.animate(0, 0); const pieces = [], bones = [], bone = (name, o) => { o.updateMatrixWorld(true); const M = o.matrixWorld; bones.push([name, ...M.elements.map(v => +v.toFixed(5))]); return bones.length - 1; };
    /* o: S(t, a) a place, R by C of them; pic(u, v) where it lies in the picture and uv(t, a) how to get there; W(t, a) two joints and a share */
    const add = (o) => pieces.push(Object.assign({ mirror: false, wrap: true, angles: null, rough: 0.8 }, o));
    /* a low copy of a garden shape, plain coloured or with a small picture of its own */
    const low = (mesh, i, R, C, b, o = {}) => { const g = grid(mesh, i), W = () => [b, b, 0]; if (o.w) { const pic = patch(o.w, o.h, (u, v) => g.C(v, u * TAU)); add(Object.assign({ S: g.P, R, C, W, uv: (t, a) => pic(a / TAU, t) }, o)); } else { const c = g.C(0.5, 0.3), pic = plain(c); add(Object.assign({ S: g.P, R, C, W, uv: pic }, o)); } };
    /* A skin round part of the bird. Its middle runs along `axis`; from outside, look in at right angles to that. */
    const wrapUp = (o) => { const see = target(o.list), n = 24, reach = o.reach || 2.2, mid = [], P0 = [], [ax, bx, M] = o.along; /* find the middle, slice by slice */
      const inv = M.clone().invert(), v = new T.Vector3(), slices = Array.from({ length: n + 1 }, () => [9, -9, 9, -9]); for (const [mesh, keep] of o.list) { const P = where(mesh); mesh.geometry.cap.forEach((c, i) => { if (!keep(c, i, mesh)) return; for (let k = c.base; k < c.base + (c.length + 1) * c.sides; k++) { v.set(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]).applyMatrix4(inv); const q = (v.x - ax) / (bx - ax) * n; for (let e = max(0, floor(q - 0.6)); e <= min(n, Math.ceil(q + 0.6)); e++) { const s = slices[e]; s[0] = min(s[0], v.y); s[1] = max(s[1], v.y); s[2] = min(s[2], v.z); s[3] = max(s[3], v.z); } } }); }
      for (let i = 0; i <= n; i++) { let s = slices[i]; for (let d = 1; s[1] < s[0] && d <= n; d++) s = slices[max(0, i - d)][1] > slices[max(0, i - d)][0] ? slices[max(0, i - d)] : slices[min(n, i + d)]; mid.push([(s[0] + s[1]) / 2, o.half ? 0 : (s[2] + s[3]) / 2]); } for (let k = 0; k < 3; k++) { const c = mid.map(q => q.slice()); for (let i = 1; i < n; i++) for (const d of [0, 1]) mid[i][d] = (c[i - 1][d] + 2 * c[i][d] + c[i + 1][d]) / 4; }
      const centre = (t) => { const f = clamp(t) * n, i = min(n - 1, floor(f)), g = f - i; return [lerp(ax, bx, clamp(t)), lerp(mid[i][0], mid[i + 1][0], g), lerp(mid[i][1], mid[i + 1][1], g)]; }, world = (p, w) => { v.set(p[0], p[1], p[2]); if (w) v.applyMatrix4(M); else v.transformDirection(M); return [v.x, v.y, v.z]; };
      const cast = (t, a) => { const c = world(centre(t), 1), d = world([0, cos(a), sin(a)], 0), q = see(c.map((k, i) => k + d[i] * reach), d.map(k => -k), reach); return { c, d, q }; };
      const S = (t, a) => { if (t <= 0 || t >= 1) return world(centre(t), 1); /* closed at both ends */ const { c, d, q } = cast(clamp(t, 0.012, 0.988), a), r = q ? reach - q.d : 0; return c.map((k, i) => k + d[i] * max(0.012, r)); };
      const span = o.half ? PI : TAU, pic = patch(o.w, o.h, (u, v2) => { const { q } = cast(clamp(v2, 0.01, 0.99), u * span); return q && q.c; }); return { S, ends: true, uv: (t, a) => { let q = ((a % TAU) + TAU) % TAU; if (o.half && q > PI) q = TAU - q; return pic(q / span, t); } }; };
    let bodyP = 0;

    if (!wader && !owl) {
      const mount = m.root.children[0], [skinM, wingM, faceM, tailM, clawM] = mount.children, jawM = faceM.children[0], neck = skinM.skeleton.bones[1], wood = code === 'rebwoo', hawk = code === 'reshaw', crow = code === 'fiscro', restZ = { rebwoo: 0.182, carwre: 0.267, norcar: 0.158 }[code] || 0.02;
      faceM.rotation.set(0, 0, restZ); neck.quaternion.copy(faceM.quaternion); tailM.rotation.z -= 0; skinM.scale.y = 1; m.root.updateMatrixWorld(true); skinM.skeleton.update(); const still = bone('still', m.root), b = bone('body', mount), h = bone('head', faceM), j = bone('jaw', jawM), tl = bone('tail', tailM);
      const skin = grid(skinM, 0), pic = patch(96, 150, (u, v) => skin.C(0.02 + 0.98 * v, u * PI)); add({ S: (t, a) => skin.P(0.02 + 0.98 * t, a), R: 18, C: 14, mirror: true, W: (t, a) => [b, h, skin.W(0.02 + 0.98 * t, a)[0]], uv: (t, a) => { let q = ((a % TAU) + TAU) % TAU; if (q > PI) q = TAU - q; return pic(q / PI, t); }, rough: crow ? 0.55 : 0.84, want: 440 });
      const skip = crow ? 11 : 0, side = (c, i, mesh) => i >= skip && where(mesh)[(c.base + floor(c.sides * (c.length + 1) / 2)) * 3 + 2] > 0; const tip = { blujay: 2.1, rebwoo: 1.96, fiscro: 2.42, reshaw: 2.252, carwre: 1.39, norcar: 1.84 }[code];
      const wing = wrapUp({ list: [[wingM, side]], along: [0.62, -tip + 0.03, wingM.matrixWorld], w: 112, h: 132, reach: 1.6 }); for (const s of [1, -1]) add({ S: (t, a) => { const p = wing.S(t, a); return [p[0], p[1], p[2] * s]; }, ends: true, R: 9, C: 8, angles: [0, 0.55, 1.05, 1.57, 2.1, 2.6, 3.14, 4.71].map(q => q), W: () => [b, b, 0], uv: wing.uv, flip: s < 0, rough: crow ? 0.5 : 0.82, want: 130 });
      const len = { blujay: 2.54, rebwoo: 2.49, fiscro: 1.94, reshaw: 2.35, carwre: 1.64, norcar: 2.67 }[code], tail = wrapUp({ list: [[tailM, () => true]], along: [0.28, -len + 0.03, tailM.matrixWorld], w: 80, h: 112, reach: 1.2 }); add({ ends: true, S: tail.S, R: 6, C: 8, angles: [0, 0.9, 1.45, 1.57, 2.2, 3.14, 4.1, 4.71, 5.4], W: () => [tl, tl, 0], uv: tail.uv, rough: crow ? 0.5 : 0.82, want: 84 });
      const caps = faceM.geometry.cap; if (caps[0].sides === 36) { low(faceM, 0, 8, 8, h, { w: 40, h: 48, want: 100 }); /* the ragged edge of the crest */ for (const i of code === 'norcar' ? [5, 21] : [5, 21]) low(faceM, i, 3, 4, h, { w: 8, h: 24, want: 20 }); }
      const eyes = caps.map((c, i) => i).filter(i => caps[i].sides === 24); for (const i of eyes) low(faceM, i, 4, 7, h, { rough: 0.2, want: 28 }); for (const i of caps.map((c, k) => k).filter(k => caps[k].sides === 16 && caps[k].length === 8)) if (grid(faceM, i).C(0.5, 0)[0] > 0.8) low(faceM, i, 2, 5, h, { rough: 0.2, want: 10, bright: 1 });
      if (hawk) caps.forEach((c, i) => { if (c.sides === 20) low(faceM, i, 3, 5, h, { want: 18 }); }); const upper = caps.findIndex(c => c.sides === 32); low(faceM, upper, 8, 8, h, { w: 24, h: 48, rough: 0.45, want: 84 }); low(jawM, 0, 6, 8, j, { w: 24, h: 32, rough: 0.5, want: 60 });
      const cc = clawM.geometry.cap, per = cc.length / 2; for (const k of [0, per]) { let left = 0; low(clawM, k, 5, 7, still, { w: 24, h: 24, want: 40 }); for (let i = k + 1; i < k + per; i++) if (cc[i].length === 1) { const p = grid(clawM, i), a = p.P(0, 0), z = p.P(1, 0), L = Math.hypot(...sub(a, z)); const first = !left++; if (first || L > 0.10) low(clawM, i, 1, first ? 5 : 3, still, { want: first ? 10 : 6 }); } }
    } else if (owl) {
      const [bodyM, faceM] = m.root.children, jawM = faceM.children[0]; faceM.rotation.set(0, 0, 0); faceM.position.y = 2.533; m.root.updateMatrixWorld(true); const still = bone('still', m.root), b = bone('body', bodyM), h = bone('head', faceM), j = bone('jaw', jawM), tl = bone('tail', bodyM);
      const cap = bodyM.geometry.cap, isLeg = (c, i) => c.length === 1 || c.sides === 36, tailCap = (c, i) => i < 9; const lean = 0.66, M = new T.Matrix4().makeRotationZ(lean).setPosition(-0.16, 1.32, 0);
      const trunk = wrapUp({ list: [[bodyM, (c, i) => !isLeg(c, i) && !tailCap(c, i)]], along: [-2.1, 1.62, M], half: true, w: 160, h: 200, reach: 2.4 }); add({ ends: true, S: trunk.S, R: 20, C: 18, mirror: true, W: () => [b, b, 0], uv: trunk.uv, want: 548 });
      const tail = wrapUp({ list: [[bodyM, tailCap]], along: [-0.9, -2.08, bodyM.matrixWorld], w: 72, h: 72, reach: 1.4 }); add({ ends: true, S: tail.S, R: 5, C: 8, angles: [0, 0.9, 1.45, 1.57, 2.2, 3.14, 4.1, 4.71, 5.4], W: () => [tl, tl, 0], uv: tail.uv, want: 60 });
      const fc = faceM.geometry.cap, bill = fc.findIndex(c => c.length === 32), upright = new T.Matrix4().multiplyMatrices(faceM.matrixWorld, new T.Matrix4().makeRotationZ(PI / 2)); const head = wrapUp({ list: [[faceM, (c, i) => i !== bill]], along: [-1.04, 1.04, upright], half: true, w: 200, h: 200, reach: 1.9 }); add({ ends: true, S: head.S, R: 14, C: 20, mirror: true, W: () => [h, h, 0], uv: head.uv, want: 420 });
      fc.forEach((c, i) => { if (c.length === 21) low(faceM, i, 4, 8, h, { rough: 0.12, want: 40 }); if (c.length === 7) low(faceM, i, 2, 5, h, { bright: 1, want: 10 }); }); low(faceM, bill, 7, 7, h, { w: 16, h: 40, rough: 0.5, want: 64 }); low(jawM, 0, 5, 6, j, { w: 12, h: 24, rough: 0.6, want: 40 });
      cap.forEach((c, i) => { if (c.sides === 36) low(bodyM, i, 5, 7, still, { w: 24, h: 24, want: 40 }); else if (c.length === 1) { const p = grid(bodyM, i), L = Math.hypot(...sub(p.P(0, 0), p.P(1, 0))); if (L > 0.1) low(bodyM, i, 1, L > 0.3 ? 5 : 3, still, { want: L > 0.3 ? 10 : 6 }); } });
    } else {
      const crane = code === 'sandhill', [trunkM, headM, neckM, ...legs] = m.root.children, jawM = headM.children[0]; headM.rotation.set(0, 0, -0.106); m.root.updateMatrixWorld(true); const still = bone('still', m.root), b = bone('body', trunkM), h = bone('head', headM), j = bone('jaw', jawM), limb = legs.map((l, i) => bone(['thigh', 'shin', 'toes'][i % 3] + (i < 3 ? 'R' : 'L'), l));
      const trunk = wrapUp({ list: [[trunkM, () => true]], along: [-1.86, 1.2, trunkM.matrixWorld], half: true, w: 144, h: 200, reach: 2 }); add({ ends: true, S: trunk.S, R: 16, C: 14, mirror: true, W: () => [b, b, 0], uv: trunk.uv, want: 400 });
      const g = neckM.geometry, sides = crane || true ? 40 : 40, steps = g.attributes.position.count / sides - 1, tube = grid(neckM, { length: steps, sides, base: 0 }), pic = patch(32, 96, (u, v) => tube.C(v, u * TAU)), K = 6, first = bones.length; /* six joints along the neck, each square to it */ const row = (t) => { const c = [0, 0, 0]; for (let q = 0; q < 8; q++) tube.P(t, q * TAU / 8).forEach((k, d) => { c[d] += k / 8; }); return c; };
      for (let k = 0; k < K; k++) { const t = k / (K - 1), c = row(t), a = row(max(0, t - 0.02)), z = row(min(1, t + 0.02)), o = new T.Object3D(); o.position.set(...c); o.rotation.z = Math.atan2(z[1] - a[1], z[0] - a[0]); bone('neck' + k, o); }
      add({ S: tube.P, R: 13, C: 8, W: (t) => { const f = clamp(t) * (K - 1), i = min(K - 2, floor(f)); return [first + i, first + i + 1, f - i]; }, uv: (t, a) => pic((a / TAU) % 1.0001, t), want: 190 });
      const hc = headM.geometry.cap, bill = hc.findIndex(c => c.sides === 28), see = target([[headM, (c, i) => i !== bill]]), skull = grid(headM, 0), face = patch(80, 88, (u, v) => { const a = u * PI, t = clamp(v, 0.02, 0.98), p = skull.P(t, a), A = skull.P(t - 0.02, a), Bq = skull.P(t + 0.02, a), D = skull.P(t, a - 0.05), E = skull.P(t, a + 0.05); let n = unit(cross(sub(Bq, A), sub(E, D))); const c = [0, 1, 2].map(k => (skull.P(t, 0)[k] + skull.P(t, PI)[k]) / 2); if (n[0] * (p[0] - c[0]) + n[1] * (p[1] - c[1]) + n[2] * (p[2] - c[2]) < 0) n = n.map(k => -k); const q = see(p.map((k, i) => k + n[i] * 0.1), n.map(k => -k), 0.2); return q ? q.c : skull.C(t, a); });
      add({ S: skull.P, R: 10, C: 12, mirror: true, W: () => [h, h, 0], uv: (t, a) => { let q = ((a % TAU) + TAU) % TAU; if (q > PI) q = TAU - q; return face(q / PI, t); }, rough: 0.7, want: 190 });
      hc.forEach((c, i) => { if (c.sides === 24 && c.length === 12) { const p = grid(headM, i), z = [0, 1, 2].map(k => p.P(0.5, 0)[k] - p.P(0.5, PI)[k]), s = Math.hypot(...z), col = p.C(0.5, 0); if (s < 0.2 && s > 0.03) low(headM, i, 3, 6, h, { rough: 0.25, want: 18 }); } }); low(headM, bill, 8, 7, h, { w: 20, h: 48, rough: 0.5, want: 74 }); low(jawM, 0, 8, 7, j, { w: 20, h: 48, rough: 0.5, want: 64 });
      legs.forEach((l, i) => { const k = i % 3, n = limb[i]; if (k === 0) { low(l, 0, 1, 5, n, { want: 10 }); low(l, 1, 6, 8, n, { w: 16, h: 24, want: 56 }); low(l, 2, 2, 5, n, { want: 16 }); } else if (k === 1) low(l, 0, 2, 5, n, { want: 10 }); else for (const q of [1, 3, 5, 7]) low(l, q, 1, 4, n, { want: 8 }); });
    }

    /* ---- points and triangles. A half picture is worn by both sides, so the two halves are laid out as mirror images ---- */
    const out = pieces.map((p) => { const { R } = p, an = p.angles ? [...p.angles, TAU + p.angles[0]] : Array.from({ length: p.C + 1 }, (_, i) => i * TAU / p.C), C = an.length - 1, pos = [], uv = [], w = [], idx = [], seam = [], row = C + 1; for (let i = 0; i <= R; i++) for (let j = 0; j <= C; j++) { const f = i / R, t = p.ends ? lerp(f, 0.5 - 0.5 * cos(f * PI), 0.62) : f, a = an[j]; seam.push(p.mirror && (j === 0 || j === C || j * 2 === C) ? 1 : 0); pos.push(...p.S(t, a >= TAU ? a - TAU : a)); let q = p.uv(t, a); if (!p.mirror && j === C) { const e = p.uv(t, a - 1e-4), f = p.uv(t, a - TAU); q = [abs(e[0] - f[0]) > 1e-6 ? e[0] : f[0], q[1]]; } uv.push(...q); w.push(...p.W(t, a)); if (i < R && j < C) { const b0 = i * row + j; idx.push(b0, b0 + 1, b0 + row, b0 + 1, b0 + row + 1, b0 + row); } }
      return { pos, uv, w, idx, seam, row, R, want: p.want || 60, rough: p.rough, bright: p.bright || 0, big: R * C > 90 }; });
    const rec = records.find(r => r.code === info.code), [gx, gh, gz] = rec.at; all.push({ id: info.id, bones, pieces: out, length: m.length, cm: rec.length, gx, gz, high: gh + (code === 'fiscro' ? 0 : 0), dock: code === 'fiscro' ? grounds.dockY + 14.14 : null, ground: grounds.elevation(gx, gz), facing: rec.facing, date: rec.date || null }); }
  return { birds: all, atlas: cv.toDataURL('image/png'), used: penY + tall };
};

/* Three of the garden's butterflies, only their wings: one side of each, laid flat and photographed from above without light. */
const pin = (T, butterflyWings, codes) => { const S = 176, r = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }), out = document.createElement('canvas'); out.width = S * codes.length; out.height = S; const cx = out.getContext('2d'); r.setSize(S * 4, S * 4); r.setClearColor(0, 0);
  const cam = new T.OrthographicCamera(-2.5, 2.5, 2.5, -2.5, 0.1, 50); cam.position.set(-0.4, 20, 2.4); cam.up.set(0, 0, 1); cam.lookAt(-0.4, 0, 2.4); /* 2.1 in front of the shoulder to 2.9 behind it, and 4.9 out */ codes.forEach((code, i) => { const s = new T.Scene(), w = butterflyWings(code, true); w.tilt(0.02); w.root.traverse(o => { if (o.isMesh) o.material = new T.MeshBasicMaterial({ map: o.material.map, alphaTest: 0.38, side: o.material.side }); }); s.add(w.root); r.render(s, cam); cx.drawImage(r.domElement, i * S, 0, S, S); }); return out.toDataURL('image/webp', 0.86); };

/* ================================================================ here */
const main = async () => {
  const { chromium } = require('playwright'), { MeshoptSimplifier: M } = await import(pathToFileURL(path.join(MESH, 'node_modules/meshoptimizer/index.js')).href); await M.ready;
  const browser = await chromium.launch(), page = await browser.newPage(); page.on('pageerror', e => console.log('page:', e.message));
  await page.route('**/app/birds/shape.ts*', async (r) => { const res = await r.fetch(); let s = await res.text(); s = s.replace('const coats = [];', 'const coats = [], cap = [];').replace(/function surface\(length, sides, shape, paint, fibers\) \{/, m => m + ' cap.push({length,sides,shape,paint,fibers,base:points.length/3});').replace('const g = new T.BufferGeometry();', 'const g = new T.BufferGeometry(); g.cap = cap;'); if (!/cap\.push/.test(s) || !/g\.cap/.test(s)) throw new Error('the garden\u2019s app/birds/shape.ts has changed: this tool can no longer listen in'); await r.fulfill({ response: res, body: s }); });
  const three = (await (await fetch(GARDEN + '/app/birds/shape.ts')).text()).match(/from "([^"]*three[^"]*)"/)[1];
  await page.route('**/birds-out.html', r => r.fulfill({ contentType: 'text/html', body: `<!doctype html><script type="module">import * as T from '${three}';import {rig} from '/app/wildlife/rig.ts';import {wildlife} from '/app/wildlife/records.ts';import * as grounds from '/app/tour/grounds.ts';import {butterflyWings} from '/app/wildlife/wings.ts';Object.assign(window,{T,rig,wildlife,grounds,butterflyWings});window.ok=1</script>` }));
  await page.goto(GARDEN + '/birds-out.html'); await page.waitForFunction('window.ok', null, { timeout: 60000 });
  const D = await page.evaluate(`(${harvest.toString()})(T, rig, wildlife, grounds, ${JSON.stringify(BIRDS)})`), high = Math.ceil(D.used / 64) * 64;
  const FLIES = ['monarch', 'gulf', 'zebra'], wings = await page.evaluate(`(${pin.toString()})(T, butterflyWings, ${JSON.stringify(FLIES)})`), flies = await page.evaluate((l) => l.map(c => { const r = wildlife.find(b => b.code === c); return [r.at[0], r.at[1], r.at[2], +grounds.elevation(r.at[0], r.at[2]).toFixed(3), r.length]; }), FLIES); if (LOOK) { fs.mkdirSync(LOOK, { recursive: true }); fs.writeFileSync(path.join(LOOK, 'wings.webp'), Buffer.from(wings.split(',')[1], 'base64')); }
  const atlas = await page.evaluate(async ([url, h]) => { const i = new Image(); i.src = url; await i.decode(); const c = document.createElement('canvas'); c.width = 1024; c.height = h; c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/webp', 0.86); }, [D.atlas, high]); if (LOOK) { fs.mkdirSync(LOOK, { recursive: true }); fs.writeFileSync(path.join(LOOK, 'birds.png'), Buffer.from(D.atlas.split(',')[1], 'base64')); } await browser.close();
  const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64'), r = Math.round, text = [], f = (v) => +v.toFixed(4); let total = 0;
  for (const bird of D.birds) { const V = { p: [], n: [], uv: [], w: [], fin: [] }, lod = [[], [], []];
    for (const q of bird.pieces) { const n = q.pos.length / 3, P = q.pos; let idx = q.idx.slice(), vol = 0; const mid = [0, 0, 0]; P.forEach((v, i) => { mid[i % 3] += v / n; }); for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]].map(k => [P[k * 3] - mid[0], P[k * 3 + 1] - mid[1], P[k * 3 + 2] - mid[2]]); vol += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); } if (vol < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
      const N = new Float64Array(n * 3), keep = []; for (let i = 0; i < idx.length; i += 3) { const t = [idx[i], idx[i + 1], idx[i + 2]], [a, b, c] = t.map(k => [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]]), u = b.map((v, k) => v - a[k]), v = c.map((e, k) => e - a[k]), m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (Math.hypot(...m) < 1e-9) continue; keep.push(...t); for (const k of t) for (let d = 0; d < 3; d++) N[k * 3 + d] += m[d]; }
      /* the seam and the two ends share their light */ const byPlace = new Map(); for (let i = 0; i < n; i++) { const k = [0, 1, 2].map(d => r(P[i * 3 + d] * 2000)).join(); if (!byPlace.has(k)) byPlace.set(k, []); byPlace.get(k).push(i); } for (const l of byPlace.values()) { const s = [0, 0, 0]; for (const i of l) for (let d = 0; d < 3; d++) s[d] += N[i * 3 + d]; const h = Math.hypot(...s) || 1; for (const i of l) for (let d = 0; d < 3; d++) N[i * 3 + d] = s[d] / h; }
      const pos = new Float32Array(P), att = new Float32Array(n * 6); for (let i = 0; i < n; i++) { for (let d = 0; d < 3; d++) att[i * 6 + d] = N[i * 3 + d]; att[i * 6 + 3] = q.uv[i * 2] * 8; att[i * 6 + 4] = q.uv[i * 2 + 1] * 8; att[i * 6 + 5] = q.w[i * 3 + 2]; }
      const base = V.p.length / 3, to = new Map(), wants = [q.want, q.bright ? 0 : q.want * (q.big ? 0.42 : 0.40), q.big ? q.want * 0.17 : q.want > 50 ? q.want * 0.14 : 0]; let from = new Uint32Array(keep); wants.forEach((w, l) => { if (w < 4) return; let [out] = from.length <= w * 3 ? [from] : M.simplifyWithAttributes(from, pos, 3, att, 6, [0.05, 0.05, 0.05, 0.08, 0.08, 0.05], q.seam.some(v => v) && l < 2 ? new Uint8Array(q.seam) : null, Math.max(12, r(w) * 3), 4, l ? ['Permissive'] : []); if (!l) from = out; for (const i of out) { if (!to.has(i)) { to.set(i, base + to.size); V.p.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); V.n.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); V.uv.push(q.uv[i * 2], q.uv[i * 2 + 1]); V.w.push(q.w[i * 3], q.w[i * 3 + 1], q.w[i * 3 + 2]); V.fin.push(q.rough, q.bright); } lod[l].push(to.get(i)); } }); }
    const n = V.p.length / 3, runs = []; let at = 0; for (const l of lod) { runs.push([at, l.length]); at += l.length; } total += n; const big = Math.max(...V.p.map(Math.abs)), k = 32000 / big; console.log(bird.id.padEnd(11), 'points', n, 'triangles', lod.map(l => l.length / 3).join(' / '), ' length', bird.length.toFixed(2), 'cm', bird.cm);
    text.push(`  ${bird.id}: { title: '${BIRDS.find(b => b.id === bird.id).title}', photographed: ${BIRDS.find(b => b.id === bird.id).photo}, cm: ${bird.cm}, units: ${f(bird.length)}, at: [${[bird.gx, bird.dock == null ? bird.high : 0, bird.gz].map(f).join(', ')}], ground: ${f(bird.dock == null ? bird.ground : bird.dock)}, facing: ${f(bird.facing)}, runs: ${JSON.stringify(runs)},
    bones: ${JSON.stringify(bird.bones)},
    size: ${f(k)}, position: '${b64(new Int16Array(V.p.map(v => r(v * k))))}',
    normal: '${b64(new Int8Array(V.n.map(v => r(v * 127))))}',
    uv: '${b64(new Uint16Array(V.uv.map((v, i) => r(Math.min(1, Math.max(0, i & 1 ? v * 1024 / high : v)) * 65535))))}',
    skin: '${b64(new Uint8Array(V.w.map((v, i) => i % 3 === 2 ? r(v * 255) : v)))}',
    finish: '${b64(new Uint8Array(V.fin.map(v => r(v * 255))))}',
    index: '${b64(new Uint16Array(lod.flat()))}' }`); }
  const file = path.join(JS, 'garden-birds-data.js'); fs.writeFileSync(file, `/* garden-birds-data.js: nine birds of the garden, packed small.
   GENERATED by tools/build-garden-birds.js from the garden's own models. Do not edit by hand.
   \`photographed\` says whether the garden has a picture of that bird. Four are known only by their voices,
   so what they look like here is what their kind looks like. \`at\` is where each one sits in the garden's own units,
   with its height above the ground there; js/garden-birds.js turns that into places in the game. */
'use strict';
SSM.gardenBirdsData = { birds: {
${text.join(',\n')} },
  feathers: '${atlas}',
  /* three butterflies: [across, height, down, ground, length of the body in cm], and one side of the wings of each, side by side */
  butterflies: ${JSON.stringify(flies)}, wings: '${wings}' };
`); console.log('wings', (wings.length / 1024).toFixed(0) + ' KB'); console.log('picture used', D.used, 'rows; points', total, 'file', (fs.statSync(file).size / 1024).toFixed(0) + ' KB', 'picture', (atlas.length / 1024).toFixed(0) + ' KB');
  if (CALLS) calls();
};
/* The recordings: one of each, in mono, small. `levels` is how loud it is, forty times a second, 0 to 9: the bill opens by that. */
const calls = () => { const list = JSON.parse(fs.readFileSync(path.join(CALLS, 'app/birds/recordings.json'), 'utf8')), out = []; let bytes = 0; const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'calls-')); for (const b of BIRDS) { if (!b.call) continue; const src = path.join(CALLS, 'public/calls', b.call + '.mp3'), dst = path.join(tmp, b.call + '.mp3'); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', src, '-map_metadata', '-1', '-map', '0:a', '-ac', '1', '-ar', '24000', '-b:a', '40k', dst]); const d = fs.readFileSync(dst), e = Array.isArray(list) ? list.find(x => x.code === b.call) : list[b.call]; bytes += d.length; out.push(`  ${b.id}: { levels: '${e && e.levels || ''}', sound: 'data:audio/mpeg;base64,${d.toString('base64')}' }`); } fs.rmSync(tmp, { recursive: true, force: true });
  const file = path.join(JS, 'garden-calls.js'); fs.writeFileSync(file, `/* garden-calls.js: eight birds, recorded in the garden.
   GENERATED by tools/build-garden-birds.js from the garden's own recordings, made smaller. Do not edit by hand.
   These are the only recorded sounds in the game; js/audio.js works out all the others.
   \`levels\` is how loud each one is, forty times a second, from 0 to 9, so that a bill can open in time. */
'use strict';
SSM.gardenCalls = {
${out.join(',\n')}
};
`); console.log('calls', out.length, (bytes / 1024).toFixed(0) + ' KB of sound, file', (fs.statSync(file).size / 1024).toFixed(0) + ' KB'); };
main().catch(e => { console.error(e); process.exit(1); });
