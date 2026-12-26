/* build-figment.js: takes Figment the Chihuahua out of the garden model and packs her
   small, into js/figment-data.js.

   You only need this if the garden's own model of her changes. The game never runs it.

   Where she comes from. The garden (the MiddleGrounds repository) draws her with about
   165,000 triangles: a skin of smooth rings, and tens of thousands of single hairs. Each ring
   and each colour is a small rule: "this far along the back, this far round, the skin
   is here, and is this colour". This tool listens in while the garden builds her, keeps
   those rules, and asks them again, for far fewer points. So the shape and the colours are
   hers, not a copy made by eye. What changes on the way:
     - The markings go into one painted picture instead of into thousands of points.
     - The coat becomes a second, repeating picture of hairs (figment.js paints that one),
       plus a few hundred real tufts along the edges, where a coat shows.
     - Each leg was three separate pieces and is now one skin over the same three joints.
     - She gets eyelids. The garden squeezes the whole eye flat to blink.
     - Everything is turned half way round, because in this game forward is +z.

   What it needs:
     1. The garden running on this machine:  npm install, then  npx vite --port 5199
     2. Playwright (the browser that tools/check.js uses too)
     3. The package meshoptimizer, anywhere outside this repository:  npm i meshoptimizer

   node tools/build-figment.js [--garden http://127.0.0.1:5199] [--mesh <folder with node_modules>] [--look <folder>]
   --look also writes the painted pictures there, so that you can see them. */
'use strict';
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const GARDEN = arg('garden', 'http://127.0.0.1:5199'), MESH = arg('mesh', process.cwd()), LOOK = arg('look', ''), OUT = path.join(__dirname, '..', 'js', 'figment-data.js');

/* ================================================================ in the browser: ask the garden's rules again */
const harvest = (T, dog) => {
  const { PI, sin, cos, abs, min, max, sqrt, exp, round, floor } = Math, TAU = PI * 2;
  const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), ss = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); }, lerp = (a, b, t) => a + (b - a) * t;
  const hex = (c) => '#' + c.toString(16).padStart(6, '0');

  /* ---- 1. Stand her in the pose the joints are measured from: legs straight down, nothing turned ---- */
  const root = dog.root, body = root.children[0], [headG, tailG, torsoM, printG, meshG, ...legs] = body.children, flat = (o) => { o.rotation.set(0, 0, 0); };
  root.position.set(0, 0, 0); flat(root); flat(body); body.position.set(0, 0, 0); flat(tailG); headG.position.y = 4.507; flat(headG);
  const [jawG, tongueG, lipM, throatM, insideM, eyeR, eyeL, skullM, noseM, earR, earL] = headG.children;
  tongueG.scale.setScalar(1); tongueG.rotation.set(0, 0, 0); jawG.rotation.set(0, 0, 0); throatM.position.y = 0; throatM.scale.setScalar(1);
  for (const e of [eyeR, eyeL]) e.scale.y = 1; for (const [e, s] of [[earR, -1], [earL, 1]]) e.rotation.set(0, -s * 0.401, 0);
  const LEG = legs.map((hip) => { const knee = hip.children.find(c => c.isGroup), ankle = knee.children.find(c => c.isGroup), paw = ankle.children.find(c => c.isGroup); [hip, knee, ankle, paw].forEach(flat); const c = paw.position.length() - 0.169; paw.position.set(0, -c - 0.169, 0);
    const front = hip.position.z < 0; hip.position.z = front ? -1.347 : 1.502; return { hip, knee, ankle, paw, front, side: Math.sign(hip.position.x), a: -knee.position.y, b: -ankle.position.y, c }; });
  root.updateMatrixWorld(true);
  const turn = new T.Matrix4().makeRotationY(PI);   /* the garden's dog looks towards -z, the game's towards +z */

  /* ---- 2. The joints. A side is hers: L is her left ---- */
  const bones = [], bone = (name, parent, p, r) => { bones.push({ name, parent, p, r: r || null }); };
  const at = (o, dx = 0, dy = 0, dz = 0) => { const p = new T.Vector3(dx, dy, dz).applyMatrix4(o.matrixWorld).applyMatrix4(turn); return [p.x, p.y, p.z]; };
  bone('body', null, [0, 2.86, -1.5]); bone('chest', 'body', [0, 2.86, 0.25]); bone('neck', 'chest', [0, 3.12, 1.38]); bone('head', 'neck', at(headG)); bone('jaw', 'head', at(jawG)); bone('tongue', 'head', at(tongueG)); bone('inner', 'head', at(headG, 0, -0.40, -0.62));
  for (const [n, e, q] of [['L', eyeR, earR], ['R', eyeL, earL]]) { /* the half turn swaps left and right names, not sides */
    const ry = e.rotation.y, rz = -e.rotation.z; bone('eye' + n, 'head', at(e), [0, ry, rz]); bone('lid' + n, 'head', at(e), [0, ry, rz]); bone('ear' + n, 'head', at(q), [0, q.rotation.y, 0]); }
  bone('tail', 'body', at(tailG)); bone('tip', 'tail', at(tailG, 0.338, 0.816, 0.398));
  for (const l of LEG) { const n = (l.front ? 'F' : 'H') + (l.side < 0 ? 'L' : 'R'); l.n = n; bone('hip' + n, l.front ? 'chest' : 'body', at(l.hip)); bone('knee' + n, 'hip' + n, at(l.knee)); bone('ankle' + n, 'knee' + n, at(l.ankle)); bone('paw' + n, 'ankle' + n, at(l.paw)); bone('cap' + n, 'hip' + n, at(l.knee)); /* the kneecap turns half as far as the knee, so that a folded leg stays round */ }
  const B = {}; bones.forEach((b, i) => { B[b.name] = i; });

  /* ---- 3. The pieces: where, what colour, which joint, how many triangles near, in the middle and far away ---- */
  const pieces = [], rects = new Map(), solids = new Map();
  const cap = (m, i) => m.geometry.cap[i];
  const place = (m) => { const M = turn.clone().multiply(m.matrixWorld), v = new T.Vector3(); return (p) => { v.set(p[0], p[1], p[2]).applyMatrix4(M); return [v.x, v.y, v.z]; }; };
  const one = (b) => () => [B[b], B[b], 0];
  const solid = (c, mark = 0) => { const k = c + '/' + mark; if (!solids.has(k)) solids.set(k, { id: 'solid' + k, w: 6, h: 6, flat: c }); return solids.get(k); };
  /* o.S(t, a) gives a point; o.pic is the patch of the painted picture it wears; o.tile(t, a, p) where it lies on the repeating picture */
  const add = (o) => { o = Object.assign({ set: 'dog', rough: 0.91, metal: 0, kind: 0, R: 12, C: 16 }, o); pieces.push(o); return o; };
  const FUR = 0.5, CLOTH = 1, LIT = 0.8;
  /* a garden surface as a piece */
  const garden = (m, i, o) => { const c = cap(m, i), P = place(m), grainy = c.length > 32 && c.sides > 24; const S0 = (t, a) => c.shape(t, cos(a), sin(a));
    const paint = (t, a) => { const u = cos(a), v = sin(a), [x, y, z] = S0(t, a), k = new T.Color().setHex(typeof c.paint === 'number' ? c.paint : c.paint(t, u, v, x, y, z)); if (o.recolor) o.recolor(k, x, y, z, t, u, v); return k; };
    let pic = o.pic; if (pic) { if (!rects.has(pic.id)) rects.set(pic.id, Object.assign({ mirror: true, paint }, pic)); pic = rects.get(pic.id); } else pic = solid(typeof c.paint === 'number' ? c.paint : paint(0.5, 0).getHex());
    return add(Object.assign({ e: 1 / c.length, S: (t, a) => P(S0(t, a)), pic, wrap: true, grainy }, o, { pic })); };
  /* length along a piece, for laying hairs at an even size */
  const along = (S, a, n = 40) => { const L = [0]; let q = S(0, a); for (let i = 1; i <= n; i++) { const p = S(i / n, a); L.push(L[i - 1] + Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); q = p; } return (t) => { const f = clamp(t) * n, i = min(n - 1, floor(f)); return lerp(L[i], L[i + 1], f - i); }; };
  const lay = (S, round_, dir = 1, a = 0.6) => { const L = along(S, a); return (t, q) => [q / TAU * round_, dir * L(t)]; };

  /* body and chest share the back; the same rule for the skin and for the harness on it, so that neither pokes through the other */
  const backbone = (p) => [B.body, B.chest, ss(-0.75, 0.95, p[2])];
  const torsoW = (p) => { const n = max(ss(1.5, 2.3, p[2]) * ss(3.0, 3.7, p[1]) * 0.35, ss(0.9, 1.75, p[2]) * ss(3.15, 4.05, p[1]) * 0.48); return n > 0.02 ? [B.chest, B.neck, n] : backbone(p); };

  { const o = garden(torsoM, 0, { name: 'torso', e: 0.032, shut: true, pic: { id: 'torso', w: 200, h: 256 }, kind: FUR, R: 44, C: 40, W: torsoW, want: [540, 170, 70], tuft: 90, tuftL: 0.12, tuftAt: (p) => p[2] < 0.2 || p[1] < 2.2 }); o.tile = lay(o.S, 6); }
  { const o = garden(torsoM, 1, { name: 'neck', pic: { id: 'neck', w: 128, h: 128 }, kind: FUR, R: 26, C: 32, W: (p) => p[1] < 3.95 ? [B.chest, B.neck, ss(3.0, 3.85, p[1])] : [B.neck, B.head, ss(4.0, 4.5, p[1]) * 0.85], want: [180, 66, 20], tuft: 90, tuftL: 0.12, tuftDir: -1, tuftAt: (p) => p[1] > 3.62 && p[1] < 4.3 }); o.tile = lay(o.S, 4, -1); }

  /* the head: her markings are asked for again, with the whisker dots the garden set on as beads */
  const dots = []; for (const s of [-1, 1]) for (let i = 0; i < 10; i++) { const u = (i % 4) / 4, v = floor(i / 4); dots.push([0.236 + 0.104 * u + 0.012 * v, -0.302 - 0.046 * v + 0.082 * u, -1.461 + 0.193 * u + 0.008 * v]); }
  let scalp; { const o = scalp = garden(skullM, 0, { name: 'skull', pic: { id: 'skull', w: 300, h: 380 }, kind: FUR, R: 60, C: 60, W: one('head'), want: [1180, 420, 112], tuft: 130, tuftL: 0.10, tuftAt: (p, n) => p[1] < 4.62 && p[2] < 2.75 || p[2] < 1.75 || p[1] < 4.2,
      recolor: (k, x, y, z) => { let d = 0; for (const q of dots) d = max(d, exp(-(((abs(x) - q[0]) ** 2 + (y - q[1]) ** 2 + (z - q[2]) ** 2) / 0.00032))); k.lerp(new T.Color(0x7e5640), d * 0.85); } }); o.tile = lay(o.S, 6, 1, 0.9); }
  /* whiskers: five a side, long thin three-cornered hairs */
  skullM.geometry.cap.forEach((c, i) => { if (i && c.sides === 4) garden(skullM, i, { name: 'whisker', R: 4, C: 3, W: one('head'), want: [10, 0, 0], thin: 1.5 }); });
  garden(noseM, 0, { name: 'nose', pic: { id: 'nose', w: 120, h: 120 }, rough: 0.42, R: 22, C: 28, W: one('head'), want: [190, 50, 10] });
  garden(noseM, 1, { name: 'philtrum', rough: 0.6, R: 5, C: 4, W: one('head'), want: [20, 0, 0] });
  for (const i of [2, 4]) garden(noseM, i, { name: 'nostril', rough: 0.5, R: 5, C: 10, W: one('head'), want: [30, 8, 0] });
  for (const i of [3, 5]) garden(noseM, i, { name: 'nostril edge', rough: 0.5, R: 4, C: 4, W: one('head'), want: [16, 0, 0] });

  /* the eyes: three nested ovals become one, painted. x across, y up, seen from in front */
  const EYE = [[[0, 0, 0], [0.25, 0.204, 0.173], () => 0x301b18], [[0, -0.001, -0.022], [0.222, 0.186, 0.169], cap(eyeR.children[0], 1).paint], [[0, 0.016, -0.089], [0.153, 0.142, 0.119], () => 0x0e0c0f]];
  const LIGHT = eyeR.children[1].geometry.cap.map(c => { let x = 0, y = 0, z = 0, n = 0, lo = [9, 9], hi = [-9, -9]; for (let i = 0; i <= 10; i++) for (let j = 0; j < 10; j++) { const p = c.shape(i / 10, cos(j * TAU / 10), sin(j * TAU / 10)); x += p[0]; y += p[1]; z += p[2]; n++; lo = [min(lo[0], p[0]), min(lo[1], p[1])]; hi = [max(hi[0], p[0]), max(hi[1], p[1])]; } return { x: x / n, y: y / n, w: (hi[0] - lo[0]) / 2, h: (hi[1] - lo[1]) / 2, c: c.paint }; });
  const ray = (d) => { let best = [-1, 0]; EYE.forEach(([o, r], i) => { /* outermost of the three along this direction */ const A = d[0] ** 2 / r[0] ** 2 + d[1] ** 2 / r[1] ** 2 + d[2] ** 2 / r[2] ** 2, b = -(d[0] * o[0] / r[0] ** 2 + d[1] * o[1] / r[1] ** 2 + d[2] * o[2] / r[2] ** 2), c = o[0] ** 2 / r[0] ** 2 + o[1] ** 2 / r[1] ** 2 + o[2] ** 2 / r[2] ** 2 - 1, q = b * b - A * c; if (q < 0) return; const t = (-b + sqrt(q)) / A; if (t > best[0]) best = [t, i]; }); return best; };
  const gaze = (t, a) => { const f = t * PI * 0.62; return [sin(f) * cos(a), sin(f) * sin(a), -cos(f)]; };
  rects.set('eye', { id: 'eye', w: 160, h: 160, square: (x, y) => { /* the picture is a disc: middle is straight ahead */ const r = min(1, Math.hypot(x, y)), d = gaze(r, Math.atan2(y, x)), [q, i] = ray(d), p = d.map(v => v * q), c = new T.Color().setHex(EYE[i][2](0, 0, 0, p[0], p[1], p[2]));
      if (i === 1) { const e = Math.hypot(p[0] / 0.222, p[1] / 0.186); c.lerp(new T.Color(0x1c0f0e), ss(0.80, 0.97, e)); c.multiplyScalar(1.25); } for (const l of LIGHT) { const k = ss(1.15, 0.75, Math.hypot((p[0] - l.x) / (l.w * 1.12), (p[1] - l.y) / (l.h * 1.12))); c.lerp(new T.Color().setHex(l.c), k); } return c; } });
  for (const [n, e] of [['L', eyeR], ['R', eyeL]]) { const P = place(e.children[0]);
    add({ name: 'eye' + n, S: (t, a) => { const d = gaze(t, a), [q] = ray(d); return P(d.map(v => v * q)); }, pic: rects.get('eye'), disc: true, R: 9, C: 18, rough: 0.16, kind: LIT, W: one('eye' + n), want: [140, 40, 16] });
    /* the lid: a shell a little larger than the eye, round enough to roll over it. It ends in the same dark rim the garden draws above the eye. */
    const rim = 0.66, tail = 3.5, lid = (t, a) => { const f = lerp(rim, tail, t), x = cos(a), r = 0.224 * sqrt(max(0, 1 - (x * 0.262 / 0.278) ** 2)); return P([0.262 * x, r * sin(f), -r * cos(f)]); };
    /* shut, it wears the colour of the face just behind it, so that it looks like skin and not like a cover; only the lash line is dark */
    const near = []; if (scalp) for (let i = 0; i <= 70; i++) for (let j = 0; j < 96; j++) { const q = scalp.S(i / 70, j / 96 * TAU); if (q[2] > 2.2) near.push([q, i / 70, j / 96 * TAU]); }
    const shutAt = (t, a) => { const f = lerp(rim, tail, t) - 1.5, x = cos(a), r = 0.224 * sqrt(max(0, 1 - (x * 0.262 / 0.278) ** 2)); return P([0.262 * x, r * sin(f), -r * cos(f)]); };
    const id = 'lid' + n, skin = { id, w: 48, h: 32, mirror: false, half: true, paint: (t, a) => { const p = shutAt(t, a), c = new T.Color(0); let sum = 0; for (const [q, i, j] of near) { const d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2; if (d > 0.09) continue; const w = exp(-d / 0.008) + 1e-6; sum += w; const k = scalp.pic.paint(i, j); c.r += k.r * w; c.g += k.g * w; c.b += k.b * w; } c.multiplyScalar(1 / (sum || 1)); return new T.Color(0x24130e).lerp(c, ss(0.05, 0.13, t)); } }; rects.set(id, skin);
    add({ name: 'lid' + n, S: (t, q) => lid(t, q), pic: rects.get(id), sheet: true, tile: (t, a) => [0.3 + a / PI * 0.5, -t * 0.6], C: 12, R: 10, rough: 0.85, kind: FUR * 0.48, W: one('lid' + n), want: [84, 24, 0] });
    const c = cap(e.children[0], 4); add({ name: 'under lid' + n, S: (t, a) => P(c.shape(t, cos(a), sin(a))), pic: solid(0x432727), R: 9, C: 4, W: one('eye' + n === 'x' ? 'head' : 'head'), want: [40, 0, 0] });
    const up = cap(e.children[0], 3); add({ name: 'upper rim' + n, S: (t, a) => P(up.shape(t, cos(a), sin(a))), pic: solid(0x211414), R: 9, C: 4, W: one('lid' + n), want: [44, 12, 0] }); }

  /* ears: thin cups, light coming through them, so they are marked for that */
  for (const [n, e] of [['L', earR], ['R', earL]]) { const o = garden(e.children[0], 0, { name: 'ear' + n, pic: { id: 'ear', w: 200, h: 128, mirror: false }, kind: FUR * 0.62, thinSkin: true, R: 30, C: 36, W: (p) => [B.head, B['ear' + n], ss(4.86, 5.16, p[1])], want: [290, 100, 26], tuft: 90, tuftL: 0.10, tuftAt: (p, nn, t, a) => abs(cos(a)) > 0.93 || (t < 0.3 && sin(a) > 0) }); o.tile = lay(o.S, 3);
    garden(e.children[0], 1, { name: 'ear tuft' + n, pic: { id: 'eartuft', w: 24, h: 24, mirror: false }, kind: FUR, R: 6, C: 10, W: one('ear' + n), want: [34, 0, 0], tuft: 40, tuftL: 0.17 }); pieces[pieces.length - 1].tile = lay(pieces[pieces.length - 1].S, 1); }

  /* mouth */
  { const o = garden(jawG.children[0], 0, { name: 'chin', pic: { id: 'chin', w: 100, h: 110 }, kind: FUR * 0.7, R: 22, C: 22, W: one('jaw'), want: [150, 56, 14], tuft: 30, tuftL: 0.07 }); o.tile = lay(o.S, 4); }
  garden(tongueG.children[0], 0, { name: 'tongue', pic: { id: 'tongue', w: 64, h: 96 }, rough: 0.45, R: 16, C: 14, W: one('tongue'), want: [96, 26, 0] });
  lipM.geometry.cap.forEach((c, i) => garden(lipM, i, c.length > 5 ? { name: 'lip', pic: { id: 'lip', w: 4, h: 32, mirror: false }, rough: 0.6, R: 10, C: 4, W: one('inner'), want: [48, 14, 0] } : { name: 'tooth', rough: 0.35, R: 1, C: 5, W: one('inner'), want: [8, 0, 0] }));
  garden(throatM, 0, { name: 'throat', rough: 0.8, R: 8, C: 14, W: one('inner'), want: [44, 20, 0] });
  { /* the lining between lip and chin: what the garden stretches from one shape to another is here shared between two joints */
    const g = insideM.geometry, p = g.attributes.position, P = place(insideM), N = 25; add({ name: 'lining', S: (t, a) => { const i = clamp(t) * 34, k = min(33, floor(i)), j = clamp(a / TAU) * 24, l = min(23, floor(j)), q = [0, 0, 0]; for (const [r, w] of [[k * N + l, (1 - i + k) * (1 - j + l)], [k * N + l + 1, (1 - i + k) * (j - l)], [k * N + N + l, (i - k) * (1 - j + l)], [k * N + N + l + 1, (i - k) * (j - l)]]) { q[0] += p.getX(r) * w; q[1] += p.getY(r) * w; q[2] += p.getZ(r) * w; } /* tucked in a little, so that it never shows outside her lips */ q[0] *= 0.92 - 0.14 * ss(0.55, 1, t); return P(q); }, pic: solid(0x341623), rough: 0.74, R: 10, C: 16, W: (p2, t, a) => [B.head, B.jaw, (1 - cos(a)) / 2], want: [84, 26, 0] }); }

  { const c = cap(tailG.children[0], 0), o = garden(tailG.children[0], 0, { name: 'tail', pic: { id: 'tail', w: 96, h: 160, mirror: false }, kind: FUR, R: 30, C: 14, W: (p, t) => [B.tail, B.tip, ss(0.14, 0.5, t)], want: [240, 80, 26], tuft: 230, tuftL: 0.18 }); o.tile = lay(o.S, 2); }

  /* ---- legs: the garden's three pieces, joined into one skin ---- */
  const spline = (P, t) => { const n = P.length - 1, k = min(n - 1, floor(n * t)), f = n * t - k, a = P[max(0, k - 1)], b = P[k], c = P[k + 1], d = P[min(n, k + 2)]; return b.map((v, j) => v + 0.5 * f * (c[j] - a[j] + f * (2 * a[j] - 5 * v + 4 * c[j] - d[j] + f * (3 * (v - c[j]) + d[j] - a[j])))); };
  for (const l of LEG) { const { a, b, c, front, n } = l, foot = -a - b - c - 0.169, id = front ? 'foreleg' : 'hindleg';
    /* height, where its middle is (towards the tail), half its width, half its depth. Read from the garden's own rings. The hock is a little more pointed than there. */
    const rings = front ? [[0.46, 0.096, 0.042, 0.07], [0.316, 0.084, 0.226, 0.272], [0.035, 0.042, 0.274, 0.384], [-0.29, 0.063, 0.27, 0.413], [-0.66, 0.026, 0.238, 0.313], [-a + 0.091, 0.004, 0.198, 0.236], [-a - 0.134, 0.004, 0.187, 0.236], [-a - b * 0.46, -0.028, 0.155, 0.19], [-a - b * 0.773, -0.011, 0.132, 0.149], [-a - b + 0.036, 0.034, 0.140, 0.170], [foot + 0.18 + c - 0.05, 0.034, 0.140, 0.166], [foot + 0.179 + c * 0.727, 0.036, 0.134, 0.152], [foot + 0.251 + c * 0.362, 0.02, 0.148, 0.168], [foot + 0.235, -0.021, 0.174, 0.192], [foot + 0.103, -0.031, 0.169, 0.178]]
      : [[0.605, -0.075, 0.018, 0.039], [0.476, -0.044, 0.217, 0.277], [0.179, 0.051, 0.361, 0.469], [-0.178, 0.115, 0.385, 0.564], [-0.515, 0.157, 0.366, 0.524], [-0.824, 0.078, 0.307, 0.42], [-a + 0.1, -0.010, 0.231, 0.32], [-a - 0.134, 0.0, 0.189, 0.258], [-a - b * 0.46, -0.02, 0.170, 0.226], [-a - b * 0.773, 0.004, 0.130, 0.156], [-a - b + 0.09, 0.066, 0.122, 0.172], [foot + 0.18 + c - 0.06, 0.056, 0.126, 0.166], [foot + 0.179 + c * 0.727, 0.036, 0.130, 0.150], [foot + 0.251 + c * 0.362, 0.018, 0.146, 0.166], [foot + 0.235, -0.021, 0.174, 0.192], [foot + 0.103, -0.031, 0.165, 0.176]];
    const P = place(l.hip), S = (t, q) => { const [y, z, w, r] = spline(rings, t); return P([w * cos(q), y, z - r * sin(q)]); };
    const up = l.hip.children.find(m => m.isMesh).geometry.cap[0].paint, lo = l.knee.children.find(m => m.isMesh).geometry.cap[0].paint, ft = l.paw.children[0].geometry.cap[0].paint;
    const paint = (t, q) => { const y = spline(rings, t)[0], u = cos(q), v = sin(q), k = new T.Color().setHex(up(clamp((y + a + 0.13) / (front ? 1.65 : 1.97)), u, v)), m = new T.Color().setHex(lo(clamp((y + a + b + 0.116) / (b + 0.312)), 0, v)), f = new T.Color().setHex(ft(clamp((y - foot - 0.103) / (c + 0.214)), u, v)); return k.lerp(m, ss(-a + 0.16, -a - 0.16, y)).lerp(f, ss(-a - b + 0.2, -a - b - 0.12, y)); };
    if (!rects.has(id)) rects.set(id, { id, w: 96, h: 200, mirror: true, paint });
    const root_ = front ? B.chest : B.body, hip = B['hip' + n], knee = B['knee' + n], cap = B['cap' + n], ankle = B['ankle' + n], paw = B['paw' + n], y0 = at(l.hip)[1];
    const W = (p) => { const y = p[1] - y0; if (y > -0.1) return [hip, root_, ss(0.0, 0.56, y) * 0.7]; if (y >= -a + 0.34) return [hip, hip, 0]; if (y > -a) return [hip, cap, ss(-a + 0.34, -a, y)]; if (y > -a - 0.34) return [cap, knee, ss(-a, -a - 0.34, y)]; if (y > -a - b + 0.16) return [knee, knee, 0]; if (y > -a - b - 0.16) return [knee, ankle, ss(-a - b + 0.15, -a - b - 0.15, y)]; if (y > foot + 0.3) return [ankle, ankle, 0]; return [ankle, paw, ss(foot + 0.3, foot + 0.12, y)]; };
    add({ name: id + n, S, pic: rects.get(id), kind: FUR * 0.9, R: 40, C: 20, W, tile: lay(S, 2), want: front ? [236, 78, 22] : [330, 100, 28], tuft: front ? 26 : 46, tuftL: 0.12, tuftAt: (p, nn) => nn[2] < -0.25 && p[1] > 1.0, soften: front ? 0.16 : 0.24 });
    const f = l.paw.children[0]; garden(f, 1, { name: 'pad', pic: { id: 'pad', w: 64, h: 48, mirror: true }, kind: FUR * 0.6, R: 8, C: 14, W: one('paw' + n), want: [58, 28, 10] }); pieces[pieces.length - 1].tile = lay(pieces[pieces.length - 1].S, 1);
    for (let i = 0; i < 4; i++) { garden(f, 3 + i * 2, { name: 'toe', pic: { id: 'toe', w: 40, h: 32, mirror: false }, kind: FUR * 0.6, R: 6, C: 10, W: one('paw' + n), want: [28, 10, 0] }); pieces[pieces.length - 1].tile = lay(pieces[pieces.length - 1].S, 1); garden(f, 4 + i * 2, { name: 'claw', rough: 0.4, R: 2, C: 3, W: one('paw' + n), want: [6, 0, 0] }); } }

  /* ---- the two harnesses ---- */
  const sheet = (m, R, C, o) => { const g = m.geometry, p = g.attributes.position, q = g.attributes.uv, P = place(m); const mix = (A, n) => (t, a) => { const i = clamp(t) * R, k = min(R - 1, floor(i)), j = clamp(a / TAU) * C, l = min(C - 1, floor(j)), out = Array(n).fill(0); for (const [r, w] of [[k * (C + 1) + l, (1 - i + k) * (1 - j + l)], [k * (C + 1) + l + 1, (1 - i + k) * (j - l)], [(k + 1) * (C + 1) + l, (i - k) * (1 - j + l)], [(k + 1) * (C + 1) + l + 1, (i - k) * (j - l)]]) for (let d = 0; d < n; d++) out[d] += A.array[r * n + d] * w; return out; };
    const S = mix(p, 3), U = mix(q, 2); add(Object.assign({ S: (t, a) => { const r = P(S(t, a)); if (o.proud) { /* a hair's breadth off her chest, or fewer triangles would let fur through */ const k = ss(2.6, 1.9, r[1]); r[1] -= o.proud * k; r[2] += o.proud * (1 - k); } return r; }, sheet: true, tile: (t, a) => U(t, a) }, o)); };
  const bibW = (p) => [B.chest, B.neck, ss(2.7, 3.7, p[1]) * 0.46];
  const white = solid(0xffffff), trims = (m, set, wants) => m.geometry.cap.forEach((c, i) => { const near = wants[i]; if (!near) return; const ring = c.length > 25; /* long rolled edges are laid out ring by ring, a ring wherever the edge bends, so that they stay round and smooth */ const pipe = near[4]; garden(m, i, { name: set + ' trim ' + i, set, rough: 0.9, R: pipe ? c.length : near[1], C: pipe ? 4 : near[2], W: near[3] || torsoW, want: near[0], pipe }); });
  const [vestM, bibM, plateM, trimM, ringM] = printG.children, chestTrim = (p) => bibW(p);
  sheet(vestM, 38, 87, { name: 'vest', set: 'print', pic: white, kind: CLOTH, rough: 0.87, R: 12, C: 40, W: torsoW, want: [420, 130, 50] });
  sheet(bibM, 53, 44, { name: 'bib', set: 'print', pic: white, kind: CLOTH, rough: 0.87, R: 18, C: 12, proud: 0.02, W: bibW, want: [170, 50, 14] });
  sheet(plateM, 9, 25, { name: 'plate', set: 'print', pic: { id: 'plate', w: 256, h: 97, image: plateM.material.map.image }, kind: 0, rough: 0.42, metal: 0.26, R: 2, C: 8, W: bibW, want: [20, 6, 0], tile: null, ownUv: true }); rects.set('plate', pieces[pieces.length - 1].pic);
  /* caps, in the garden's order: neck rim; side, seam; side, seam; two rings and tabs of white webbing; front and back edge; straps; patch */
  trims(trimM, 'print', { 0: [[84, 26, 6], 16, 6, chestTrim, [17, 7]], 1: [[60, 20, 4], 14, 5, chestTrim, [14, 6]], 2: [[24, 8, 0], 4, 5, chestTrim], 3: [[60, 20, 4], 14, 5, chestTrim, [14, 6]], 4: [[16, 6, 0], 4, 5, chestTrim], 5: [[36, 0, 0], 10, 5, chestTrim], 6: [[20, 8, 0], 3, 5, chestTrim], 7: [[36, 0, 0], 10, 5, chestTrim], 8: [[20, 8, 0], 3, 5, chestTrim], 9: [[136, 44, 8], 34, 5, torsoW, [27, 12]], 10: [[136, 44, 8], 34, 5, torsoW, [16, 9]], 11: [[24, 0, 0], 6, 5], 12: [[24, 0, 0], 6, 5], 13: [[52, 18, 6], 6, 16], 14: [[36, 0, 0], 6, 16], 15: [[36, 14, 0], 6, 16], 16: [[14, 0, 0], 4, 8], 17: [[16, 0, 0], 4, 6], 18: [[16, 0, 0], 4, 6], 19: [[16, 0, 0], 4, 6] });
  ringM.geometry.cap.forEach((c, i) => garden(ringM, i, { name: 'ring', set: 'print', rough: 0.22, metal: 0.5, R: 14, C: 5, W: torsoW, want: [64, 14, 0] }));
  const [knitM, bib2M, trim2M, ring2M] = meshG.children;
  { const c = cap(knitM, 0), P = place(knitM); add({ name: 'knit', set: 'purple', S: (t, a) => P(c.shape(t, cos(a), sin(a))), pic: white, kind: CLOTH, rough: 0.92, R: 12, C: 40, W: torsoW, want: [420, 130, 50], tile: (t, a) => { const p = c.shape(t, cos(a), sin(a)); return [(PI / 2 - a) * 12.096 / 8 * 1.0 /* 76 holes round */, p[2] * 12.4 / 8]; } }); }
  sheet(bib2M, 53, 44, { name: 'purple bib', set: 'purple', pic: white, kind: CLOTH, rough: 0.92, R: 18, C: 12, proud: 0.035, W: bibW, want: [170, 50, 14] }); { const o = pieces[pieces.length - 1], inv = new T.Matrix4().copy(turn).invert(); o.tile = (t, a) => { const p = new T.Vector3(...o.S(t, a)).applyMatrix4(inv); return [p.x * 11.2 / 8, (p.y - 2.83) * 11.2 / 8]; }; }
  trims(trim2M, 'purple', { 0: [[84, 26, 6], 16, 6, chestTrim, [17, 7]], 1: [[60, 20, 4], 14, 5, chestTrim, [14, 6]], 2: [[24, 8, 0], 4, 5, chestTrim], 3: [[60, 20, 4], 14, 5, chestTrim, [14, 6]], 4: [[16, 6, 0], 4, 5, chestTrim], 5: [[50, 14, 0], 10, 5], 6: [[36, 12, 0], 8, 5], 7: [[50, 14, 0], 10, 5], 8: [[36, 12, 0], 8, 5], 9: [[136, 44, 8], 34, 5, torsoW, [27, 12]], 10: [[136, 44, 8], 34, 5, torsoW, [16, 9]], 11: [[24, 0, 0], 6, 5], 12: [[24, 0, 0], 6, 5], 13: [[40, 14, 0], 8, 6], 14: [[18, 0, 0], 4, 7], 15: [[18, 0, 0], 4, 7], 16: [[18, 0, 0], 4, 7], 17: [[18, 0, 0], 4, 7] });
  ring2M.geometry.cap.forEach((c, i) => garden(ring2M, i, { name: 'ring', set: 'purple', rough: 0.22, metal: 0.5, R: 14, C: 5, W: torsoW, want: [64, 14, 0] }));

  /* ---- 4. Paint the picture ---- */
  const N = 1024, cv = document.createElement('canvas'); cv.width = cv.height = N; const cx = cv.getContext('2d'); cx.fillStyle = '#c98f58'; cx.fillRect(0, 0, N, N);
  const all = [...new Set(pieces.map(p => p.pic))].sort((a, b) => b.h - a.h || b.w - a.w), G = 3; let x = G, y = G, tall = 0;
  for (const r of all) { if (x + r.w + G > N) { x = G; y += tall + G * 2; tall = 0; } r.x = x; r.y = y; x += r.w + G * 2; tall = max(tall, r.h); } const used = y + tall;
  const srgb = (v) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
  for (const r of all) { if (r.flat != null) { cx.fillStyle = hex(r.flat); cx.fillRect(r.x - G, r.y - G, r.w + 2 * G, r.h + 2 * G); continue; }
    if (r.image) { cx.drawImage(r.image, r.x, r.y, r.w, r.h); continue; }
    const im = cx.createImageData(r.w + 2 * G, r.h + 2 * G); for (let j = 0; j < im.height; j++) for (let i = 0; i < im.width; i++) { const s = clamp((i - G + 0.5) / r.w), t = clamp((j - G + 0.5) / r.h); const c = r.square ? r.square(s * 2 - 1, 1 - t * 2) : r.paint(t, r.half ? s * PI : r.mirror ? s * PI - PI / 2 : s * TAU), k = (j * im.width + i) * 4; im.data[k] = clamp(srgb(c.r)) * 255; im.data[k + 1] = clamp(srgb(c.g)) * 255; im.data[k + 2] = clamp(srgb(c.b)) * 255; im.data[k + 3] = 255; } cx.putImageData(im, r.x - G, r.y - G); }

  /* ---- 5. Lay out the points ---- */
  const out = pieces.map((p) => { const { R, C } = p, wrap = !p.sheet && !p.disc, pts = [], nor = [], uv = [], tile = [], skin = [], idx = [], row = C + 1, a0 = p.sheet ? 0 : -PI / 2, span = p.pic.half ? PI : TAU, e = p.e || 0.012;   /* measure the slope over the garden's own spacing, so that its small kinks are rounded as they are there */
    const shut = p.shut ? p.S(1, 0).map((v, k) => (v + p.S(1, PI)[k]) / 2) : null, point = (t, a) => shut && t >= 0.9999 ? shut : p.S(clamp(t), a);
    for (let i = 0; i <= R; i++) for (let j = 0; j <= C; j++) { const t = i / R, a = a0 + span * j / C, q = point(t, a), tt = clamp(t, 0.004, 0.996), A = point(tt - e, a), Bq = point(tt + e, a), D = p.sheet ? point(tt, clamp(a - 0.02, 0, span)) : point(tt, a - 0.02), E = p.sheet ? point(tt, clamp(a + 0.02, 0, span)) : point(tt, a + 0.02);
      const dt = [Bq[0] - A[0], Bq[1] - A[1], Bq[2] - A[2]], da = [E[0] - D[0], E[1] - D[1], E[2] - D[2]]; let n = [da[1] * dt[2] - da[2] * dt[1], da[2] * dt[0] - da[0] * dt[2], da[0] * dt[1] - da[1] * dt[0]]; const l = Math.hypot(...n) || 1; n = n.map(v => v / l);
      pts.push(...q); nor.push(...n); const w = p.W(q, t, a); skin.push(...w); const r = p.pic; let u, v;
      if (r.square) { u = 0.5 + 0.5 * t * cos(a); v = 0.5 - 0.5 * t * sin(a); } else if (p.ownUv) { u = 1 - j / C; v = 1 - i / R; } else if (r.flat != null) { u = v = 0.5; } else if (r.half) { u = a / PI; v = t; } else if (r.mirror) { /* both sides wear the same half */ let m = ((a % TAU) + TAU) % TAU; if (m > PI) m -= TAU; u = abs(m) > PI / 2 ? (Math.sign(m) * PI - m) / PI + 0.5 : m / PI + 0.5; v = t; } else { u = j / C + a0 / TAU; u = u < 0 && p.name[0] !== '_' ? u + (j / C + a0 / TAU < 0 ? 1 : 0) : u; v = t; }
      uv.push((r.x + u * r.w) / N, (r.y + v * r.h) / N); const k = p.tile ? p.tile(t, a, q) : [0, 0]; tile.push(k[0], k[1]);
      if (i < R && j < C) { const b = i * row + j; idx.push([b, b + 1, b + row], [b + 1, b + row + 1, b + row]); } }
    /* Which side is out? The skin turns so that its outside faces away from its own middle. */
    return { name: p.name, set: p.set, pts, nor, uv, tile, skin, idx: idx.flat(), want: p.want, rough: p.rough, metal: p.metal, kind: p.kind, sheet: !!p.sheet, seamless: wrap, soften: p.soften || 0, thinSkin: !!p.thinSkin, pipe: p.pipe || null, row, full: !p.pic.mirror && p.pic.flat == null && !p.pic.square && !p.ownUv && !p.pic.half }; });

  /* ---- 6. Tufts: single hairs, set along the edges ---- */
  let seed = 7; const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const inVest = (p) => p[2] > -0.16 && p[2] < 1.95 && p[1] > 1.9 && Math.hypot(p[0] / 0.98, (p[1] - 2.85) / 1.12) < 1.05 && !(p[1] < 3.3 && p[2] > 0.75);
  /* Which way is outwards? On the whole, away from the middle of the piece's own rings. */
  const sides = new Map(), outward = (p) => { if (sides.has(p)) return sides.get(p); let sum = 0; for (let i = 1; i < 12; i++) { const t = i / 12, ring = [], m = [0, 0, 0]; for (let j = 0; j < 16; j++) { const q = p.S(t, j * TAU / 16); ring.push(q); q.forEach((v, k) => { m[k] += v / 16; }); } ring.forEach((q, j) => { const e = p.e || 0.01, A = p.S(t - e, j * TAU / 16), Bq = p.S(t + e, j * TAU / 16), D = p.S(t, j * TAU / 16 - 0.02), E = p.S(t, j * TAU / 16 + 0.02), u = Bq.map((v, k) => v - A[k]), w = E.map((v, k) => v - D[k]); sum += (w[1] * u[2] - w[2] * u[1]) * (q[0] - m[0]) + (w[2] * u[0] - w[0] * u[2]) * (q[1] - m[1]) + (w[0] * u[1] - w[1] * u[0]) * (q[2] - m[2]); }); } sides.set(p, sum < 0 ? -1 : 1); return sides.get(p); };
  const tufts = []; for (const p of pieces) { if (!p.tuft) continue; let n = 0, tries = 0; while (n < p.tuft && tries++ < p.tuft * 60) { const t = 0.02 + 0.95 * rand(), a = rand() * TAU, q = p.S(t, a), e = p.e || 0.01, A = p.S(clamp(t - e), a), Bq = p.S(clamp(t + e), a), D = p.S(t, a - 0.02), E = p.S(t, a + 0.02);
      const dt = [Bq[0] - A[0], Bq[1] - A[1], Bq[2] - A[2]], da = [E[0] - D[0], E[1] - D[1], E[2] - D[2]]; let nn = [da[1] * dt[2] - da[2] * dt[1], da[2] * dt[0] - da[0] * dt[2], da[0] * dt[1] - da[1] * dt[0]]; let l = Math.hypot(...nn); if (l < 1e-9) continue; nn = nn.map(v => v / l * outward(p)); const area = Math.hypot(...da); if (rand() > clamp(area / 0.03)) continue;
      if (p.tuftAt && !p.tuftAt(q, nn, t, a)) continue; if (p.name === 'torso' && inVest(q)) continue; l = Math.hypot(...dt); if (l < 1e-9) continue; const d = dt.map(v => v / l * (p.tuftDir || 1)), ld = Math.hypot(...da), s = da.map(v => v / ld), j = (rand() - 0.5) * 0.7, L = p.tuftL * (0.6 + 0.8 * rand()), w = 0.006 + 0.005 * rand(), lift = 0.14 + 0.26 * rand();
      const base = [0, 1, 2].map(k => q[k] - nn[k] * 0.006), tip = [0, 1, 2].map(k => q[k] + (d[k] + s[k] * j) * L + nn[k] * L * lift), r = p.pic; let u; if (r.mirror) { let m = a > PI ? a - TAU : a; u = abs(m) > PI / 2 ? (Math.sign(m) * PI - m) / PI + 0.5 : m / PI + 0.5; } else u = a / TAU;
      tufts.push({ p: [...base.map((v, k) => v - s[k] * w), ...base.map((v, k) => v + s[k] * w), ...tip], n: nn, uv: [(r.x + u * r.w) / N, (r.y + t * r.h) / N], tile: [rand(), rand()], skin: p.W(q, t, a), kind: FUR * 0.45, rough: 0.9 }); n++; } }
  return { bones, pieces: out, tufts, atlas: cv.toDataURL('image/png'), print: vestM.material.map.image.toDataURL('image/png'), used };
};

/* ================================================================ here: fewer triangles, shade in the hollows, packing */
const main = async () => {
  const { chromium } = require('playwright'), { MeshoptSimplifier: M } = await import(pathToFileURL(path.join(MESH, 'node_modules/meshoptimizer/index.js')).href); await M.ready;
  const browser = await chromium.launch(), page = await browser.newPage(); page.on('pageerror', e => console.log('page:', e.message));
  /* Listen in on the garden's modelling kit: keep every rule it is given, next to the shape it makes. */
  await page.route('**/app/birds/shape.ts*', async (r) => { const res = await r.fetch(); let s = await res.text(); s = s.replace('const coats = [];', 'const coats = [], cap = [];').replace(/function surface\(length, sides, shape, paint, fibers\) \{/, m => m + ' cap.push({length,sides,shape,paint,fibers});').replace('const g = new T.BufferGeometry();', 'const g = new T.BufferGeometry(); g.cap = cap;'); if (!/cap\.push/.test(s) || !/g\.cap/.test(s)) throw new Error('the garden\u2019s app/birds/shape.ts has changed: this tool can no longer listen in'); await r.fulfill({ response: res, body: s }); });
  const three = (await (await fetch(GARDEN + '/app/birds/shape.ts')).text()).match(/from "([^"]*three[^"]*)"/)[1];
  await page.route('**/figment-out.html', r => r.fulfill({ contentType: 'text/html', body: `<!doctype html><script type="module">import * as T from '${three}';import {figment} from '/app/tour/dog.ts';window.T=T;window.dog=figment();window.ok=1</script>` }));
  await page.goto(GARDEN + '/figment-out.html'); await page.waitForFunction('window.ok', null, { timeout: 60000 });
  const D = await page.evaluate(`(${harvest.toString()})(T, dog)`);
  const webp = (url, q, size) => page.evaluate(async ([url, q, size]) => { const i = new Image(); i.src = url; await i.decode(); const c = document.createElement('canvas'); c.width = size || i.width; c.height = size ? size * i.height / i.width : i.height; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/webp', q); }, [url, q, size]);
  const atlas = await webp(D.atlas, 0.9), print = await webp(D.print, 0.86, 512); if (LOOK) { fs.mkdirSync(LOOK, { recursive: true }); fs.writeFileSync(path.join(LOOK, 'atlas.png'), Buffer.from(D.atlas.split(',')[1], 'base64')); fs.writeFileSync(path.join(LOOK, 'print.png'), Buffer.from(D.print.split(',')[1], 'base64')); }
  await browser.close();

  /* ---- one long list of points, and for every piece three lists of triangles ---- */
  const V = { p: [], n: [], uv: [], tile: [], skin: [], fin: [] }, sets = { purple: [[], [], []], dog: [[], [], []], print: [[], [], []] }, count = {};
  for (const q of D.pieces) {
    const n = q.pts.length / 3; let idx = q.idx.slice();
    /* Turn it right side out. For a closed shape the enclosed volume says which way that is; a sheet is seen from both sides anyway. */
    const P = q.pts; const mid = [0, 0, 0]; for (let i = 0; i < P.length; i++) mid[i % 3] += P[i] / n; const N = q.nor; if (!q.sheet) { let tri = 0; for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]].map(k => [P[k * 3] - mid[0], P[k * 3 + 1] - mid[1], P[k * 3 + 2] - mid[2]]); tri += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); } if (tri < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } /* and the light has to agree with that */ let agree = 0; for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]], u = [0, 1, 2].map(k => P[b * 3 + k] - P[a * 3 + k]), v = [0, 1, 2].map(k => P[c * 3 + k] - P[a * 3 + k]); agree += (u[1] * v[2] - u[2] * v[1]) * N[a * 3] + (u[2] * v[0] - u[0] * v[2]) * N[a * 3 + 1] + (u[0] * v[1] - u[1] * v[0]) * N[a * 3 + 2]; } if (agree < 0) for (let i = 0; i < N.length; i++) N[i] = -N[i]; }
    else { /* a sheet: outside is away from her middle, or for a lid from the eye */ const c = /lid/.test(q.name) ? mid : [0, 2.85, Math.min(1.4, Math.max(-1, mid[2]))]; let s = 0; for (let i = 0; i < n; i++) s += (P[i * 3] - c[0]) * N[i * 3] + (P[i * 3 + 1] - c[1]) * N[i * 3 + 1] + (P[i * 3 + 2] - c[2]) * N[i * 3 + 2]; if (s < 0) for (let i = 0; i < N.length; i++) N[i] = -N[i]; let f = 0; for (let i = 0; i < idx.length; i += 3) { const [a, b, c2] = [idx[i], idx[i + 1], idx[i + 2]], u = [0, 1, 2].map(k => P[b * 3 + k] - P[a * 3 + k]), v = [0, 1, 2].map(k => P[c2 * 3 + k] - P[a * 3 + k]); f += (u[1] * v[2] - u[2] * v[1]) * N[a * 3] + (u[2] * v[0] - u[0] * v[2]) * N[a * 3 + 1] + (u[0] * v[1] - u[1] * v[0]) * N[a * 3 + 2]; } if (f < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } }
    /* A picture that goes all the way round has a seam a quarter of the way along: give the last triangle before it its own corner. */
    if (q.full) { const w = Math.max(...q.uv.filter((_, i) => !(i & 1))) - Math.min(...q.uv.filter((_, i) => !(i & 1))); for (let i = 0; i < idx.length; i += 3) { const t = [idx[i], idx[i + 1], idx[i + 2]], u = t.map(k => q.uv[k * 2]), hi = Math.max(...u); if (hi - Math.min(...u) > w * 0.5) t.forEach((k, j) => { if (hi - u[j] > w * 0.5) { const m = q.pts.length / 3; for (const [A, s] of [[q.pts, 3], [q.nor, 3], [q.uv, 2], [q.tile, 2], [q.skin, 3]]) for (let d = 0; d < s; d++) A.push(A[k * s + d]); q.uv[m * 2] += w; idx[i + j] = m; } }); } }
    const tot = q.pts.length / 3, pos = new Float32Array(q.pts), att = new Float32Array(tot * 8); for (let i = 0; i < tot; i++) { for (let k = 0; k < 3; k++) att[i * 8 + k] = q.nor[i * 3 + k]; att[i * 8 + 3] = q.uv[i * 2] * 6; att[i * 8 + 4] = q.uv[i * 2 + 1] * 6; att[i * 8 + 5] = q.tile[i * 2] * 0.5; att[i * 8 + 6] = q.tile[i * 2 + 1] * 0.5; att[i * 8 + 7] = q.skin[i * 3 + 2]; }
    /* degenerate corners at the ends of a tube */ { const o = []; for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]], same = (r, s) => Math.hypot(q.pts[r * 3] - q.pts[s * 3], q.pts[r * 3 + 1] - q.pts[s * 3 + 1], q.pts[r * 3 + 2] - q.pts[s * 3 + 2]) < 1e-5; if (!same(a, b) && !same(b, c) && !same(a, c)) o.push(a, b, c); } idx = o; }
    const lists = []; let from = new Uint32Array(idx);
    if (q.pipe) { /* a rolled edge: keep the rings where it bends most, joined straight */ const row = q.row, rows = n / row, mid_ = (i) => [0, 1, 2].map(k => { let m = 0; for (let j = 0; j < row - 1; j++) m += P[(i * row + j) * 3 + k]; return m / (row - 1); }), C = Array.from({ length: rows }, (_, i) => mid_(i)), off = (i, a, b) => { const d = C[b].map((v, k) => v - C[a][k]), l = Math.hypot(...d) || 1, e = C[i].map((v, k) => v - C[a][k]), f = Math.min(1, Math.max(0, (d[0] * e[0] + d[1] * e[1] + d[2] * e[2]) / l / l)); return Math.hypot(...e.map((v, k) => v - d[k] * f)); };
      const loop = Math.hypot(...C[0].map((v, k) => v - C[rows - 1][k])) < 0.05, keep = loop ? [0, Math.floor(rows / 2), rows - 1] : [0, rows - 1], order = []; while (order.length + keep.length < rows) { let best = -1, at = 0; const now = [...keep, ...order].sort((a, b) => a - b); for (let s = 1; s < now.length; s++) for (let i = now[s - 1] + 1; i < now[s]; i++) { const d = off(i, now[s - 1], now[s]); if (d > best) { best = d; at = i; } } if (best < 0) break; order.push(at); }
      q.pipe.forEach((many) => { const now = [...keep, ...order.slice(0, Math.max(0, many - keep.length))].sort((a, b) => a - b), l = []; for (let s = 1; s < now.length; s++) for (let j = 0; j < row - 1; j++) { const a = now[s - 1] * row + j, b = now[s] * row + j, t = [[a, a + 1, b], [a + 1, b + 1, b]]; for (const [x, y, z] of t) { const u = [0, 1, 2].map(k => P[y * 3 + k] - P[x * 3 + k]), v = [0, 1, 2].map(k => P[z * 3 + k] - P[x * 3 + k]), m = C[now[s - 1]], f = (u[1] * v[2] - u[2] * v[1]) * (P[x * 3] - m[0]) + (u[2] * v[0] - u[0] * v[2]) * (P[x * 3 + 1] - m[1]) + (u[0] * v[1] - u[1] * v[0]) * (P[x * 3 + 2] - m[2]); l.push(...(f < 0 ? [x, z, y] : [x, y, z])); } } lists.push(new Uint32Array(l)); }); lists.push(M.simplifySloppy(lists[1], pos, 3, null, q.want[2] * 3, 1)[0]); }
    else q.want.forEach((w, lod) => { if (!w) return lists.push(new Uint32Array(0)); const k = [0.09, 0.05, 0.02][lod]; const U = q.thinSkin ? 2.6 : 0.7; let [r] = M.simplifyWithAttributes(from, pos, 3, att, 8, [k, k, k, k * U, k * U, k * 0.25, k * 0.25, k], null, Math.min(from.length, w * 3), 4, lod === 2 || (lod && (w < 60 || q.thinSkin)) ? ['Permissive'] : []); if (r.length > w * 4.5) /* it would not go that small politely */ [r] = M.simplifySloppy(from, pos, 3, null, w * 3, 1); if (!r.length) r = lists[lists.length - 1]; lists.push(r); if (lod === 0) from = r; });
    /* keep only the points somebody uses */
    const base = V.p.length / 3, to = new Map(); lists.forEach(l => l.forEach(i => { if (!to.has(i)) { to.set(i, base + to.size); for (let k = 0; k < 3; k++) { V.p.push(q.pts[i * 3 + k]); V.n.push(q.nor[i * 3 + k]); V.skin.push(q.skin[i * 3 + k]); } V.uv.push(q.uv[i * 2], q.uv[i * 2 + 1]); V.tile.push(q.tile[i * 2], q.tile[i * 2 + 1]); V.fin.push(q.rough, q.thinSkin ? 1 : q.metal * 0.5, 1, q.kind); } }));
    lists.forEach((l, lod) => { for (const i of l) sets[q.set][lod].push(to.get(i)); }); (count[q.name] = count[q.name] || [0, 0, 0]).forEach((_, i) => { count[q.name][i] += lists[i].length / 3; });
    q.range = [base, V.p.length / 3];
  }
  /* The legs grow out of the body: near the join, let the light fall on both as on one skin. */
  const torso = D.pieces.find(q => q.name === 'torso'); for (const q of D.pieces) if (q.soften) for (let i = q.range[0]; i < q.range[1]; i++) { const p = [0, 1, 2].map(k => V.p[i * 3 + k]); let d = 9, at = 0; for (let j = 0; j < torso.pts.length; j += 3) { const e = (torso.pts[j] - p[0]) ** 2 + (torso.pts[j + 1] - p[1]) ** 2 + (torso.pts[j + 2] - p[2]) ** 2; if (e < d) { d = e; at = j; } } const tn = [0, 1, 2].map(k => torso.nor[at + k]), out = tn[0] * (p[0] - torso.pts[at]) + tn[1] * (p[1] - torso.pts[at + 1]) + tn[2] * (p[2] - torso.pts[at + 2]), w = 1 - Math.min(1, Math.max(0, out / q.soften)); if (w > 0) { const n = [0, 1, 2].map(k => V.n[i * 3 + k] * (1 - w) + tn[k] * w), l = Math.hypot(...n) || 1; for (let k = 0; k < 3; k++) V.n[i * 3 + k] = n[k] / l; } }
  const hairs = []; for (const t of D.tufts) { const b = V.p.length / 3; V.p.push(...t.p); for (let k = 0; k < 3; k++) { V.n.push(...t.n); V.uv.push(...t.uv); V.tile.push(...t.tile); V.skin.push(...t.skin); V.fin.push(t.rough, 0, 1, t.kind); } hairs.push(b, b + 1, b + 2); }

  /* ---- shade: how much of the sky each point can see, worked out by looking in sixty directions ---- */
  { const tris = [...sets.dog[0], ...sets.print[0]], n = tris.length / 3, E1 = [], E2 = [], A = [], cell = 0.5, grid = new Map(), key = (x, y, z) => x * 10007 + y * 101 + z; for (let i = 0; i < n; i++) { const [a, b, c] = [0, 1, 2].map(k => [0, 1, 2].map(d => V.p[tris[i * 3 + k] * 3 + d])); A.push(a); E1.push(b.map((v, k) => v - a[k])); E2.push(c.map((v, k) => v - a[k])); const lo = [0, 1, 2].map(k => Math.floor(Math.min(a[k], b[k], c[k]) / cell)), hi = [0, 1, 2].map(k => Math.floor(Math.max(a[k], b[k], c[k]) / cell)); for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = key(x, y, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); } }
    const dirs = []; for (let i = 0; i < 60; i++) { const y = 1 - (i + 0.5) / 30, r = Math.sqrt(1 - y * y), f = i * 2.399963; dirs.push([r * Math.cos(f), y, r * Math.sin(f)]); }
    const seen = new Int32Array(n).fill(-1); let id = 0; const REACH = 1.7;
    const blocked = (o, d) => { id++; let last = null; for (let s = 0.05; s < REACH; s += 0.16) { const k = key(Math.floor((o[0] + d[0] * s) / cell), Math.floor((o[1] + d[1] * s) / cell), Math.floor((o[2] + d[2] * s) / cell)); if (k === last) continue; last = k; const L = grid.get(k); if (!L) continue; for (const i of L) { if (seen[i] === id) continue; seen[i] = id; const e = E1[i], f = E2[i], px = d[1] * f[2] - d[2] * f[1], py = d[2] * f[0] - d[0] * f[2], pz = d[0] * f[1] - d[1] * f[0], det = e[0] * px + e[1] * py + e[2] * pz; if (Math.abs(det) < 1e-9) continue; const tx = o[0] - A[i][0], ty = o[1] - A[i][1], tz = o[2] - A[i][2], u = (tx * px + ty * py + tz * pz) / det; if (u < 0 || u > 1) continue; const qx = ty * e[2] - tz * e[1], qy = tz * e[0] - tx * e[2], qz = tx * e[1] - ty * e[0], v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (v < 0 || u + v > 1) continue; const t = (f[0] * qx + f[1] * qy + f[2] * qz) / det; if (t > 0.03 && t < REACH) return t; } } return 0; };
    for (let i = 0; i < V.p.length / 3; i++) { const nn = [0, 1, 2].map(k => V.n[i * 3 + k]), o = [0, 1, 2].map(k => V.p[i * 3 + k] + nn[k] * 0.035); let sum = 0, w = 0; for (const d of dirs) { const c = d[0] * nn[0] + d[1] * nn[1] + d[2] * nn[2]; if (c < 0.05) continue; w += c; const h = blocked(o, d); sum += c * (h ? Math.min(1, h / REACH) ** 0.7 * 0.8 : 1); } V.fin[i * 4 + 2] = Math.max(0.12, sum / w); } for (const q of D.pieces) { const lift = q.thinSkin ? 0.5 : q.name === 'neck' ? 0.45 : /^eye|lid|nose|torso|leg/.test(q.name) ? 0.38 : 0.15; for (let i = q.range[0]; i < q.range[1]; i++) V.fin[i * 4 + 2] = lift + (1 - lift) * V.fin[i * 4 + 2]; } for (const i of hairs) V.fin[i * 4 + 2] = 0.6 + 0.4 * V.fin[i * 4 + 2]; }

  /* ---- write it down ---- */
  const nV = V.p.length / 3, I = [], runs = { print: [], purple: [] };
  for (let lod = 0; lod < 3; lod++) { const a = I.length, mine = [...sets.dog[lod], ...(lod ? [] : hairs)]; I.push(...sets.purple[lod]); const b = I.length; I.push(...mine); const c = I.length; I.push(...sets.print[lod]); runs.purple.push([a, c - a]); runs.print.push([b, I.length - b]); }
  const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64'), r = Math.round;
  const pos = new Int16Array(V.p.map(v => r(v * 4000))), nor = new Int8Array(V.n.map(v => r(v * 127))), uv = new Uint16Array(V.uv.map(v => r(Math.min(1, Math.max(0, v)) * 65535))), tile = new Int16Array(V.tile.map(v => r(v * 1024))), skin = new Uint8Array(nV * 3), fin = new Uint8Array(V.fin.map(v => r(v * 255))); for (let i = 0; i < nV; i++) { skin[i * 3] = V.skin[i * 3]; skin[i * 3 + 1] = V.skin[i * 3 + 1]; skin[i * 3 + 2] = r(V.skin[i * 3 + 2] * 255); }
  if (nV > 65535) throw new Error('too many points');
  const f = (v) => +v.toFixed(4);
  fs.writeFileSync(OUT, `/* figment-data.js: Figment's shape, colours and joints, packed small.
   GENERATED by tools/build-figment.js from the garden's own model of her. Do not edit by hand.
   ${nV} points. Triangles near, in the middle and far away: ${runs.print.map(q => q[1] / 3).join(', ')} in the avocado harness,
   ${runs.purple.map(q => q[1] / 3).join(', ')} in the purple one. Lengths are in the garden's drawing units; figment.js makes them metres.
   One line for each joint: its name, the joint it hangs on, where it is, and how it is turned. */
'use strict';
SSM.figmentData = {
  bones: [
${D.bones.map(b => `    ['${b.name}', ${b.parent ? `'${b.parent}'` : 'null'}, [${b.p.map(f).join(', ')}]${b.r ? `, [${b.r.map(f).join(', ')}]` : ''}]`).join(',\n')}
  ],
  runs: ${JSON.stringify(runs)},
  position: '${b64(pos)}',
  normal: '${b64(nor)}',
  uv: '${b64(uv)}',
  tile: '${b64(tile)}',
  skin: '${b64(skin)}',
  finish: '${b64(fin)}',
  index: '${b64(new Uint16Array(I))}',
  coat: '${atlas}',
  print: '${print}'
};
`);
  console.log('picture used', D.used, 'of 1024 rows. points', nV, 'triangles', JSON.stringify(runs), 'tufts', D.tufts.length, 'file', (fs.statSync(OUT).size / 1024).toFixed(0) + ' KB', 'picture', (atlas.length / 1024).toFixed(0), 'print', (print.length / 1024).toFixed(0)); if (process.argv.includes('--counts')) console.log(count);
};
main().catch(e => { console.error(e); process.exit(1); });
