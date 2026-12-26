/* garden-brackets.js: giant square brackets in our garden.

   An editor who has to guess at a word puts the guess in square brackets. The 3D model of the garden
   is full of guesses that look exactly like the rest: the back of a statue, the height of a roof, the
   perch of a bird that was only ever heard. So a pair of brackets, taller than whatever stands between
   them, comes up out of the mulch around each one.

   What is a guess, and the few words over each pair, are in garden-words.js (`guess`). Nothing is
   decided here except where each pair stands, which is the list PLACE below, made by eye.

     SSM.brackets.names            the things that have a pair, in the order they come up
     SSM.brackets.at[id]           { x, y, z, ry, w, h, text }  middle, facing, width, height, words
     SSM.brackets.set(k, o)        every pair at once, from a number: 0 is under the ground, 1 is up. They
                                   come up one after another: the stone Buddha's first and by itself, then the
                                   others, further and further from it and quicker and quicker. o.only: a list
                                   of names, which come up in the order of the list; o.words: false for
                                   no words; o.face: [x, z], a place they all turn to, as far as each of them
                                   can without going into a wall. For the talk.
     SSM.brackets.big(k)           one enormous pair round the whole garden, for a view from the air. While it
                                   comes up, the small words go.
     SSM.brackets.raise(id)        one pair comes up by itself, with a sound, and stays. For the missions.
     SSM.brackets.lower(id)        and goes down again; lower() with nothing sends all of them down
     SSM.brackets.up               the names of the pairs that raise() has put up
     SSM.brackets.view(id, k)      { p, l }: a place for the camera from which both brackets are in the picture,
                                   and the words too. view('big') is for the enormous pair, from over the lake
     SSM.brackets.clear()          nothing on the screen, at once

   A bracket is only a bracket if you can see its foot. So while one is up, the plants close in front of its feet lie flat
   (SSM.garden.room), and the trees where the enormous pair comes up go over like skittles (SSM.flora.fall). When the
   brackets go down, all of them stand up again exactly as they were.

   Everything you see, the earth that flies up included, is worked out from those numbers and from where the
   camera is, so any moment can be jumped to. When nothing is up, nothing is drawn. */
'use strict';
(() => {
const T = THREE, { clamp, lerp, smooth } = SSM, L = SSM.layout, PI = Math.PI;
const GOLD = '#ffd23f', INK = '#17172a', WATER = -0.35;
const B = SSM.brackets = { ready: false, names: [], at: {}, up: [], group: null };

/* ================================================================ WHERE EACH PAIR STANDS
   In metres. x, z: the middle. ry: which way the pair faces, 0 is toward the lake (south), PI is toward the street; it looks
   the same from behind. w: from the outside of one bracket to the outside of the other. h: how tall. y: where the feet are; left
   out, that is the ground. turn: how far o.face may turn it before something is in the way. wet: it comes up out of the lake.
   keep: how near the middle the leaves belong to the thing itself; near: how far in front of the pair they lie flat (see SSM.garden.room).
   own: how far to either side the leaves are the thing itself, and stay even right beside a bracket: the ring of vines is wide.
   eye: [direction, height, distance] for view(), in metres above the feet and from the middle, where straight ahead is blocked.
   The order of the list means nothing. */
const PLACE = {
  'stone-post':   { x: 158.69, z: 329.48, ry: 4.55, w: 1.55, h: 1.75, turn: 0.25, eye: [4.40, 1.75, 3.4] },
  figure:         { x: 156.50, z: 323.10, ry: 0.10, w: 1.45, h: 1.45, turn: 0.5 },
  sandhill:       { x: 174.14, z: 312.98, ry: PI, w: 2.90, h: 2.20, turn: 0.1, eye: [3.50, 1.9, 5.2] },
  rebwoo:         { x: 176.40, z: 307.76, ry: 4.00, w: 2.10, h: 2.30, turn: 0.35, eye: [4.40, 1.5, 4.2] },
  blujay:         { x: 172.44, z: 330.72, ry: 4.72, w: 1.95, h: 3.05, turn: 0.2, eye: [1.60, 2.5, 4.0] },
  buddha:         { x: 169.22, z: 346.06, ry: 2.85, w: 1.60, h: 1.80, turn: 1.6, eye: [2.95, 2.2, 3.4] },
  gargoyle:       { x: 166.11, z: 349.87, ry: 2.12, w: 1.40, h: 1.55, turn: 0.35, eye: [2.20, 2.7, 2.2] },
  'planter-face': { x: 165.38, z: 361.42, ry: 3.81, w: 1.70, h: 2.00, turn: 1.6 },
  'blue-pot':     { x: 153.47, z: 366.92, ry: 4.71, w: 2.20, h: 2.00, y: -0.36, turn: 0.05, wet: true, eye: [5.05, 2.2, 3.3] },
  pier:           { x: 150.95, z: 368.90, ry: -0.194, w: 3.70, h: 3.00, y: -0.36, turn: 0.12, wet: true, eye: [2.95, 2.6, 5.6] },
  fiscro:         { x: 150.72, z: 373.36, ry: -1.765, w: 1.50, h: 2.30, y: -0.36, turn: 0.05, wet: true, eye: [-1.27, 2.1, 3.3] },
  'water-lily':   { x: 150.48, z: 374.82, ry: -1.765, w: 0.80, h: 0.85, y: -0.36, turn: 0.1, wet: true, keep: 0.5, eye: [1.38, 1.3, 1.9] },
  pied:           { x: 146.38, z: 350.44, ry: 4.60, w: 1.80, h: 2.45, turn: 0.5, eye: [4.50, 2.2, 4.3] },
  'yellow-heads': { x: 146.81, z: 347.42, ry: 3.84, w: 1.95, h: 2.45, turn: 0.4, keep: 0.75, eye: [3.80, 2.5, 3.6] },
  reshaw:         { x: 145.26, z: 343.30, ry: 0, w: 2.90, h: 3.70, turn: 0.05, eye: [-0.12, 1.5, 4.2] },
  store:          { x: 145.26, z: 340.30, ry: 0, w: 4.80, h: 4.40, turn: 0.05, eye: [3.35, 2.4, 6.4] },
  arch:           { x: 145.56, z: 327.08, ry: PI, w: 4.50, h: 3.15, turn: 0.3, keep: 0.7, own: 1.8 },
  heron:          { x: 149.59, z: 323.38, ry: 3.26, w: 1.80, h: 2.15, turn: 1.6 }
};
/* The enormous pair. */
const BIG = { x: 160, z: 345, ry: 0, w: 67, h: 38, y: 1.0 };

/* ================================================================ ONE BRACKET
   One metre tall, drawn like a letter: the upright is heavier than the arms. Flat faces and one narrow bevel, so that every edge
   is a line of light. The faces are the yellow of the game, the bevel is paler and the sides are darker, whatever the
   weather, so that it reads as a bracket from two metres and from two hundred. Its back is at x = 0 and its arms point to +x. */
const ARM = 0.27, STEM = 0.128, BAR = 0.098, DEEP = 0.17, EDGE = 0.013;
const FACE = [0.92, 0.47, 0.004], RIM = [1.0, 0.72, 0.14], SIDE = [0.52, 0.215, 0.004], DARK = [0.36, 0.13, 0.004];   /* measured in light, not in paint: these are what three.js calls linear colours */
const NOISE = 'float bH(vec2 p){vec3 q=fract(p.xyx*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}\nfloat bN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(bH(i),bH(i+vec2(1,0)),f.x),mix(bH(i+vec2(0,1)),bH(i+vec2(1,1)),f.x),f.y);}\n';
const shape = (leaves) => { const pos = [], nor = [], col = [], leaf = [], D = DEEP / 2, c = EDGE;
  const quad = (a, b, d, e, n, k, f = 0) => { for (const p of [a, b, d, a, d, e]) { pos.push(...p); nor.push(...n); col.push(...k); leaf.push(f); } };
  const P = [[0, 0], [ARM, 0], [ARM, BAR], [STEM, BAR], [STEM, 1 - BAR], [ARM, 1 - BAR], [ARM, 1], [0, 1]], N = P.length;
  const out = P.map((p, i) => { const q = P[(i + 1) % N], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); return [dy / l, -dx / l]; });   /* which way each side looks */
  const inn = P.map((p, i) => { const a = out[(i + N - 1) % N], b = out[i]; return [p[0] - (a[0] + b[0]) * c, p[1] - (a[1] + b[1]) * c]; });
  for (const s of [1, -1]) { const flip = (a, b, d, e, n, k) => s > 0 ? quad(a, b, d, e, n, k) : quad(b, a, e, d, n, k), z = D * s, F = (x0, y0, x1, y1) => flip([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [0, 0, s], FACE);
    F(c, c, STEM - c, 1 - c); F(STEM - c, c, ARM - c, BAR - c); F(STEM - c, 1 - BAR + c, ARM - c, 1 - c);
    for (let i = 0; i < N; i++) { const j = (i + 1) % N, n = out[i], r = Math.SQRT1_2; flip([...inn[j], z], [...inn[i], z], [...P[i], z - c * s], [...P[j], z - c * s], [n[0] * r, n[1] * r, s * r], RIM); } }
  for (let i = 0; i < N; i++) { const j = (i + 1) % N, n = out[i], z = D - c; quad([...P[i], z], [...P[i], -z], [...P[j], -z], [...P[j], z], [n[0], n[1], 0], n[1] > 0.5 ? RIM : n[0] > 0.5 || n[1] < -0.5 ? DARK : SIDE); }
  /* a few leaves that came up with it and lie where they fell: on top, and in the lower corner */
  if (leaves) { const R = SSM.rng(77), few = SSM.qualityName === 'low' || SSM.device.phone; for (const [x, y, z, a, s, k] of [[0.05, 1, 0.03, 0.7, 0.058, 0], [0.10, 1, -0.045, 2.4, 0.05, 1], [0.215, 1, 0.02, -0.5, 0.052, 0], [0.165, 1, 0.055, 4.0, 0.045, 2], [0.17, BAR, 0.02, 1.2, 0.055, 1], [0.225, BAR, -0.05, 3.3, 0.05, 0], [0.155, BAR, -0.04, 5.0, 0.045, 2]].filter((v, i) => !few || i % 3 === 0)) {
    const cs = Math.cos(a), sn = Math.sin(a), at = (u, v, h) => [x + (u * cs - v * sn) * s, y + 0.003 + h * s, z + (u * sn + v * cs) * s], up = 0.22 + R() * 0.35, tone = [[0.17, 0.36, 0.04], [0.42, 0.17, 0.03], [0.34, 0.46, 0.05]][k];
    /* a stalk end, three places along the leaf, and a tip; the middle rib lies lowest, and both ends curl up */
    const row = [[-1, 0], [-0.45, 0.33], [0.12, 0.40], [0.62, 0.22], [1.1, 0]].map(([u, w]) => { const h = up * u * u; return [at(u, w, h + w * 0.45), at(u, 0, h + 0.02), at(u, -w, h + w * 0.35)]; }), tri = (p, q, w, k) => { for (const v of [p, q, w]) { pos.push(...v); nor.push(sn * k * 0.5, 0.86, -cs * k * 0.5); col.push(...tone.map(c => c * (1 + k * 0.16))); leaf.push(1); } };
    for (let q = 0; q < 4; q++) { const [a0, m0, b0] = row[q], [a1, m1, b1] = row[q + 1]; if (q < 3) { tri(a0, a1, m1, 1); tri(b0, m1, b1, -1); } if (q) { tri(a0, m1, m0, 1); tri(b0, m0, m1, -1); } } } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setAttribute('aLeaf', new T.Float32BufferAttribute(leaf, 1)); g.userData.loose = true; return g; };
/* Enamel paint. It comes up covered in earth, which drops off it on the way; a little stays round the feet. aSoil: how much. */
const enamel = () => { const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0, side: T.DoubleSide }); m.name = 'bracket';
  return SSM.patchMaterial(m, { key: 'bracket', head: 'varying vec3 vL; varying vec2 vS;\n' + NOISE + 'float gSoil;\n',
    color: `{ vec2 q = vec2(vL.x + vL.z*0.7, vL.y)*vec2(1.0, 0.6); float n = bN(q*21.0)*0.55 + bN(q*57.0)*0.3 + bN(q*140.0)*0.15; gSoil = smoothstep(-0.03, 0.03, vS.x*1.5 - vL.y - (n - 0.42)*(0.10 + vS.x*1.4))*(1.0 - vS.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.150,0.070,0.038)*(0.5 + 1.0*n), gSoil); }`,
    rough: 'roughnessFactor = mix(roughnessFactor, 0.95, max(gSoil, vS.y));',
    /* so much yellow lights itself up a little: it stays sunny on its shaded side */
    emit: 'totalEmissiveRadiance += diffuseColor.rgb*(1.0 - gSoil)*(1.0 - vS.y)*mix(0.62, 0.12, uNight);',
    extra: (sh) => { sh.vertexShader = 'attribute float aSoil, aLeaf; varying vec3 vL; varying vec2 vS;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position; vS = vec2(aSoil, aLeaf);'); } }); };

/* ================================================================ THE EARTH IT BREAKS
   A low heap of dug earth round the feet, with a soft dark edge that also does for the shade where the bracket meets the ground,
   and some clods that fly up and stay where they fall. In the lake it is a ring of foam, and drops that go under. */
const heap = () => { const rings = [[0, 1, 1], [0.42, 0.92, 1], [0.74, 0.5, 1], [0.96, 0.06, 0.95], [1.16, 0, 0.42], [1.6, 0, 0]], S = 15, R = SSM.rng(31), pos = [], col = [], idx = [], wob = Array.from({ length: S }, () => 0.86 + R() * 0.3);
  rings.forEach(([r, h, a], k) => { for (let i = 0; i < S; i++) { const t = i / S * PI * 2, w = r * wob[i] * (k ? 0.94 + R() * 0.12 : 1), lump = h * (0.75 + R() * 0.5), d = k > 3 ? 0.05 : 0.65 + R() * 0.7; pos.push(Math.cos(t) * w, lump, Math.sin(t) * w); col.push(d, d, d, a); if (k) { const j = (i + 1) % S, p = (k - 1) * S, q = k * S; idx.push(p + i, p + j, q + i, p + j, q + j, q + i); } } });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 4)); g.setIndex(idx); g.computeVertexNormals(); g.userData.loose = true; return g; };
const clod = () => { const g = new T.IcosahedronGeometry(1, 0), p = g.attributes.position, R = SSM.rng(9), seen = {}; for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(2)).join(), s = seen[k] = seen[k] || 0.7 + R() * 0.55; p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * 0.78, p.getZ(i) * s); } g.computeVertexNormals(); g.userData.loose = true; return g; };
const EARTH = [[0.150, 0.072, 0.042], [0.100, 0.054, 0.034], [0.200, 0.086, 0.046], [0.085, 0.120, 0.032]].map(c => new T.Color(...c)), FOAM = new T.Color(0.62, 0.60, 0.54), CLODS = 9, ROCKS = 34;

/* ================================================================ THE WORDS
   All of them are painted on one picture, and every sign is a piece of it. They always face the camera, never get smaller than can
   be read from the back of a room, and no leaf, trunk or post covers them. Only the house and the shed do: for that, label()
   measures how much of the way from the eye to the sign lies inside them. Where two would cross, the further one goes up, on a longer stalk. */
const PLATE = 84, STALK = 6;
const paint = (texts) => { const cv = document.createElement('canvas'), wide = 1024, f = '600 60px "Barlow Condensed", "Arial Narrow", Arial, sans-serif', wider = (c) => { c.font = f; if ('letterSpacing' in c) c.letterSpacing = '1.5px'; /* small words run together from far away */ }; let c = cv.getContext('2d'); wider(c); let x = 2, y = 2; const spots = texts.map((t) => { const w = Math.ceil(c.measureText(t).width) + 46; if (x + w > wide - 2) { x = 2; y += PLATE + 6; } const s = [x, y, w]; x += w + 6; return s; }), high = y + PLATE + 4;
  const fine = Math.max(0.75, SSM.fine || 1); cv.width = wide * fine; cv.height = Math.ceil(high * fine); c = cv.getContext('2d'); c.scale(fine, fine); wider(c); c.textAlign = 'center'; c.textBaseline = 'middle';
  spots.forEach(([a, b, w], i) => { c.fillStyle = INK; c.beginPath(); c.roundRect(a, b, w, PLATE, 15); c.fill(); c.strokeStyle = GOLD; c.lineWidth = 3.5; c.beginPath(); c.roundRect(a + 5, b + 5, w - 10, PLATE - 10, 11); c.stroke(); c.fillStyle = '#fff4dc'; c.fillText(texts[i], a + w / 2, b + PLATE / 2 + 3); });
  const map = new T.CanvasTexture(cv); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4; return { map, wide, high, spots }; };
const signs = (texts) => { const A = paint(texts), n = texts.length, g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
  /* aSpot: where on the painted picture; aPlace: middle; aSize: width, height and how much of it shows. The first n are stalks, the next n are the signs. */
  const spot = new Float32Array(n * 8), at = new Float32Array(n * 8), size = new Float32Array(n * 6); A.spots.forEach(([x, y, w], i) => { spot.set([(x + 2) / A.wide, 1 - (y + 40) / A.high, 1 / A.wide, 1 / A.high], i * 4); spot.set([x / A.wide, 1 - (y + PLATE) / A.high, w / A.wide, PLATE / A.high], (n + i) * 4); });
  g.setAttribute('aSpot', new T.InstancedBufferAttribute(spot, 4)); g.setAttribute('aPlace', new T.InstancedBufferAttribute(at, 4).setUsage(T.DynamicDrawUsage)); g.setAttribute('aSize', new T.InstancedBufferAttribute(size, 3).setUsage(T.DynamicDrawUsage)); g.instanceCount = n * 2; g.userData.loose = true;
  const m = new T.MeshBasicMaterial({ map: A.map, transparent: true, depthWrite: false, depthTest: false, fog: false, side: T.DoubleSide }); m.name = 'bracket-words';
  m.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute vec4 aSpot, aPlace; attribute vec3 aSize; varying float vShow;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = aSpot.xy + uv*aSpot.zw; vShow = aSize.z;')
      .replace('#include <project_vertex>', `vec4 mvPosition = viewMatrix*vec4(aPlace.xyz, 1.0); mvPosition.xy += position.xy*aSize.xy; gl_Position = projectionMatrix*mvPosition;`);
    sh.fragmentShader = 'varying float vShow;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vShow;'); }; m.customProgramCacheKey = () => 'bracket-words';
  const me = new T.Mesh(g, m); me.name = 'bracket-words'; me.frustumCulled = false; me.renderOrder = 60; me.visible = false; Object.assign(me.userData, { spots: A.spots, at, size }); return me; };

/* ================================================================ FROM A NUMBER TO A PLACE */
const own = {};                      /* how far each pair is that raise() put up: { k, to } */
let giveWay = null, fallen = false; let pairs = null, huge = null, heaps = null, clods = null, words = null, n = 0, state = { k: 0, only: null, words: true, face: null }, bigK = 0, dirty = true, showing = [], room = [];
/* Up it goes, a little too far, and settles. */
const rise = (u) => u <= 0 ? 0 : u >= 1 ? 1 : 1 - Math.pow(1 - u, 3.6) * Math.cos(u * PI * 1.8), part = (k, a, b) => clamp((k - a) / (b - a)), wobble = (u) => u <= 0 || u >= 1 ? 0 : Math.sin(u * PI * 3.2) * (1 - u) * (1 - u);
/* The first one is alone for a moment; then they come quicker and quicker. */
const LAST = 0.68, kOf = (id, i) => { const only = state.only; let k = 0; if (state.k > 0 && (!only || only.includes(id))) { const j = only ? only.indexOf(id) : i, m = only ? only.length : n, q = m > 1 ? Math.pow(j / (m - 1), 0.62) * LAST : 0; k = clamp((state.k - q) / (1 - LAST)); } if (own[id]) k = Math.max(k, own[id].k); return k; };
/* Turn toward a place, by the shorter way (a pair looks the same from behind), as far as there is room. */
const facing = (p) => { if (!state.face) return p.ry; let d = Math.atan2(state.face[0] - p.x, state.face[1] - p.z) - p.ry; d -= Math.round(d / PI) * PI; return p.ry + clamp(d, -p.turn, p.turn); };
const M = new T.Matrix4(), Q = new T.Quaternion(), QB = new T.Quaternion(), S3 = new T.Vector3(), P3 = new T.Vector3(), E = new T.Euler(), NONE = new T.Matrix4().makeScale(0, 0, 0), AZ = new T.Vector3(0, 0, 1);
const dice = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
/* One bracket: s is -1 for the left and 1 for the right, k how far up, g its ground. */
const stand = (me, i, p, s, k, ry, g) => { const u = part(k, s < 0 ? 0.10 : 0.16, s < 0 ? 0.90 : 0.96), e = rise(u), cx = Math.cos(ry), sz = Math.sin(ry), hw = p.w / 2;
  Q.setFromEuler(E.set(0, s < 0 ? ry : ry + PI, 0)); Q.multiply(QB.setFromAxisAngle(AZ, wobble(u) * 0.05)); P3.set(p.x + s * cx * hw, g - 0.02 * p.h - (1 - e) * p.h * 1.04, p.z - s * sz * hw); me.setMatrixAt(i, k > 0 ? M.compose(P3, Q, S3.setScalar(p.h)) : NONE); me.geometry.attributes.aSoil.setX(i, lerp(0.75, p.wet ? 0 : 0.032, smooth(part(k, 0.2, 0.85)))); };
const broken = (i, p, s, k, ry, g, first, many, seed, fat) => { const c = Math.cos(ry), z = Math.sin(ry), hw = p.w / 2, mid = hw - p.h * 0.125, h = p.h, open = smooth(part(k, 0, 0.35)), X = p.x + s * c * mid, Z = p.z - s * z * mid, base = p.wet ? WATER + 0.006 : g;
  /* the heap: long under the arms, narrower across */
  if (k <= 0) heaps.setMatrixAt(i, NONE); else heaps.setMatrixAt(i, M.compose(P3.set(X, base, Z), Q.setFromEuler(E.set(0, ry + s * 0.4 + seed, 0)), S3.set(h * 0.235 * open, h * (p.wet ? 0.004 : 0.068) * open * fat, h * 0.185 * open)));
  for (let j = 0; j < many; j++) { const a = dice(seed + 1, j + 0.1), b = dice(seed + 2, j + 0.3), d = dice(seed + 3, j + 0.7), t0 = 0.06 + 0.20 * a, q = part(k, t0, t0 + 0.34 + 0.16 * b), o = first + j; if (k <= t0) { clods.setMatrixAt(o, NONE); continue; }
    const t = (j + a * 0.7) / many * PI * 2, far = h * (0.10 + 0.16 * b + 0.10 * d), along = Math.cos(t) * (far + h * 0.13), over = Math.sin(t) * (far + h * 0.05), from = 0.35, m = lerp(from, 1, q), size = h * (0.012 + 0.030 * d * d + 0.010 * a), sink = p.wet ? -size * 1.6 * smooth((q - 0.9) * 10) : 0;
    const lx = X + (c * along + z * over) * m, lz = Z + (-z * along + c * over) * m, rest = p.wet ? WATER : g + size * 0.35;
    clods.setMatrixAt(o, M.compose(P3.set(lx, rest + sink + h * (0.30 + 0.45 * a) * 4 * q * (1 - q), lz), Q.setFromEuler(E.set((a * 9 + b * 5) * (0.3 + q), b * 7, d * 6 * q + a)), S3.setScalar(size * (p.wet ? 0.55 : 1)))); } };

const draw = () => { dirty = false; let any = false; showing.length = 0; room.length = 0;
  B.names.forEach((id, i) => { const p = B.at[id], k = kOf(id, i), ry = facing(p); if (k > 0) { any = true; room.push({ x: p.x, y: p.y, z: p.z, ry, w: p.w, h: p.h, up: smooth(part(k, 0.08, 0.36)), near: p.near == null ? p.h * 1.15 : p.near, keep: p.keep == null ? 0.2 : p.keep, own: p.own || -1 }); } for (const s of [-1, 1]) { const o = i * 2 + (s > 0 ? 1 : 0), g = s < 0 ? p.g[0] : p.g[1]; stand(pairs, o, p, s, k, ry, p.y); broken(o, p, s, k, ry, g, o * CLODS, CLODS, o * 1.7, 1); } if (state.words && k > 0.55 || own[id] && own[id].k > 0.55) showing.push([i, smooth((k - 0.55) / 0.4)]); });
  if (SSM.garden && SSM.garden.room) SSM.garden.room(room);
  const wide = bigK > 0; for (const s of [-1, 1]) { const o = s > 0 ? 1 : 0; stand(huge, o, BIG, s, bigK, BIG.ry, BIG.y); broken(n * 2 + o, BIG, s, bigK, BIG.ry, BIG.g[o], n * 2 * CLODS + o * ROCKS, ROCKS, 50 + o * 3.1, 0.7); }
  if (giveWay && (wide || fallen)) { SSM.flora.fall(giveWay, bigK); fallen = wide; }
  pairs.visible = any; huge.visible = wide; heaps.visible = clods.visible = any || wide; words.visible = showing.length > 0 && bigK < 0.5;
  for (const o of [pairs, huge, heaps, clods]) if (o.visible) o.instanceMatrix.needsUpdate = true; pairs.geometry.attributes.aSoil.needsUpdate = any; huge.geometry.attributes.aSoil.needsUpdate = wide; };

/* The signs, for this camera. Called just before every picture. */
const V = new T.Vector3(), F = new T.Vector3(), Rt = new T.Vector3(), Up = new T.Vector3(), boxes = [];
const LEAST = 0.05, MOST = 0.085;   /* how tall a sign is, as a share of the height of the picture: no less and no more. On a small screen it is never less than 26 dots, a size you can read in your hand */
/* The house, the garage and the shed, from above, in metres: x and z of two corners, and how high. */
const WALLS = [[476, 549, 575.5, 878.5, 5.3], [570, 549.5, 652.9, 808.5, 5.3], [652, 582, 751, 844, 5.3], [778.5, 624.5, 829.5, 675.5, 4.6]].map(([a, b, c, d, h]) => { const s = SSM.layout.garden.s; return [160 - (c - 567) * s, 338 - (d - 700) * s, 160 - (a - 567) * s, 338 - (b - 700) * s, h]; });
const inside = (ex, ey, ez, x, y, z) => { let sum = 0; for (const [x0, z0, x1, z1, h] of WALLS) { let a = 0, b = 1; for (const [e, d, lo, hi] of [[ex, x - ex, x0, x1], [ey, y - ey, -9, h], [ez, z - ez, z0, z1]]) { if (Math.abs(d) < 1e-6) { if (e < lo || e > hi) b = -1; continue; } const p = (lo - e) / d, q = (hi - e) / d; a = Math.max(a, Math.min(p, q)); b = Math.min(b, Math.max(p, q)); } if (b > a) sum += (b - a) * Math.hypot(x - ex, y - ey, z - ez); } return sum; };
const label = (cam) => { const { spots, at, size } = words.userData, e = cam.matrixWorld.elements, half = Math.tan(cam.fov * PI / 360) / (cam.zoom || 1), low = 1 - smooth(bigK / 0.4); Rt.set(e[0], e[1], e[2]); Up.set(e[4], e[5], e[6]); F.set(-e[8], -e[9], -e[10]); size.fill(0); boxes.length = 0;
  const least = clamp(26 / innerHeight, LEAST, 0.07);
  const list = showing.map(([i, show]) => { const p = B.at[B.names[i]]; V.set(p.x - e[12], p.y + p.h - e[13], p.z - e[14]); return { i, p, show, far: V.dot(F) }; }).filter(o => o.far > 0.4).sort((a, b) => a.far - b.far || a.i - b.i);
  /* In the talk many pairs are up at once. The same words twice in one picture look like a slip, so only the pair that came up first carries them, for as long as it can be seen. A pair that a player has put up always keeps its words. */
  const said = {}; for (const o of [...list].sort((a, b) => a.i - b.i)) { if (own[B.names[o.i]]) continue; V.set(o.p.x, o.p.y + o.p.h, o.p.z).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix); const w = o.p.text, seen = o.show * (1 - smooth((Math.abs(V.x) - 1.12) / 0.2)); o.show *= 1 - (said[w] || 0); said[w] = Math.max(said[w] || 0, seen); }
  for (const o of list) { const { i, p, far } = o, tall = 2 * half * far, H = clamp(clamp(p.h * 0.15, 0.2, 0.4), least * tall, MOST * tall), W = H * spots[i][2] / PLATE, above = smooth(((e[13] - p.y) / far - 0.12) / 0.25), reach = lerp(24, 130, above); let fade = o.show * low * (1 - smooth((far - reach) / (reach * 0.3))); fade *= 1 - smooth(inside(e[12], e[13], e[14], p.x, p.y + p.h, p.z) / 0.8); if (fade <= 0.01) continue;   /* from the air all of them can be read, from the ground only those near by */
    /* where that is in the picture, from -1 to 1; y goes up */
    V.set(p.x, p.y + p.h, p.z).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix); const hw = W / tall / cam.aspect, hh = H / tall, topY = V.y; let x = V.x, y = topY + hh * 1.7;
    if (Math.abs(x) > 1.25 || y < -1.2) continue;
    y = Math.min(y, Math.max(0.74 - hh, topY - p.h / tall * 0.9));   /* close to a tall pair the sign comes down into the picture, below the row of states */
    const was = y; /* two that would cross: this one goes up. It starts to move before they touch, so that nothing jumps while the camera glides */
    for (let go = 0; go < 6; go++) { let more = 0; for (const b of boxes) { const side = Math.abs(x - b.x) - hw - b.hw, need = b.y + b.hh + hh + 0.012 - y; if (need > 0 && y + hh > b.y - b.hh - 0.012) more = Math.max(more, need * smooth(1 - side / 0.05)); } if (more < 1e-4) break; y += more; }
    fade *= 1 - smooth((y - was) / hh / 2 - (above > 0.5 ? 3 : 1)); if (fade <= 0.01) continue;   /* a pile of words is no use to anybody */
    boxes.push({ x, y, hw, hh }); const lift = (y - topY) * tall / 2, cx = p.x + Up.x * lift, cy = p.y + p.h + Up.y * lift, cz = p.z + Up.z * lift, stalk = Math.max(0, lift - H / 2);
    at.set([cx, cy, cz, 0], (n + i) * 4); size.set([W, H, fade], (n + i) * 3); if (stalk > 0.01) { at.set([p.x + Up.x * stalk / 2, p.y + p.h + Up.y * stalk / 2, p.z + Up.z * stalk / 2, 0], i * 4); size.set([H * STALK / PLATE, stalk, fade], i * 3); } }
  words.geometry.attributes.aPlace.needsUpdate = words.geometry.attributes.aSize.needsUpdate = true; };

/* ================================================================ WHAT OTHERS CALL */
const sound = (name, p, o) => { const a = SSM.audio; if (a && a.fx) SSM.safe('brackets.sound', () => a.fx(name, Object.assign({ x: p.x, z: p.z }, o))); };
B.set = (k, o = {}) => { state = { k: clamp(k), only: o.only || null, words: o.words !== false, face: o.face || null }; dirty = true; if (B.ready) draw(); };
B.big = (k) => { bigK = clamp(k); dirty = true; if (B.ready) draw(); };
B.raise = (id) => { const p = B.at[id]; if (!p) return; const o = own[id] = own[id] || { k: 0 }; o.to = 1; if (!B.up.includes(id)) B.up.push(id); if (o.k < 0.1) { o.thud = true; const low = clamp(1.25 - p.h * 0.13, 0.65, 1.1); if (p.wet) sound('splash', p, { vol: 0.6, pitch: low }); else sound('land', p, { vol: 0.7, pitch: low }); sound('whoosh', p, { vol: 0.35, pitch: low }); } dirty = true; };
B.lower = (id) => { (id ? [id] : B.up.slice()).forEach((q) => { if (own[q]) own[q].to = 0; B.up = B.up.filter(v => v !== q); }); dirty = true; };
B.clear = () => { for (const id in own) delete own[id]; B.up = []; state = { k: 0, only: null, words: true, face: null }; bigK = 0; dirty = true; if (B.ready) draw(); };
B.trees = () => giveWay && SSM.flora.stand ? SSM.flora.stand(giveWay) : [];   /* how the trees stand that the enormous pair knocks over: for tools/check.js */
B.view = (id, k = 1) => { const p = id === 'big' ? BIG : B.at[id]; if (!p) return null; if (id === 'big') return { p: [BIG.x, 46 * k, BIG.z + 106 * k], l: [BIG.x, 14, BIG.z - 4] }; const [a, up, d] = p.eye || [p.ry, p.h * 0.8 + 0.15, Math.max(p.w * 1.05, p.h * 1.55) * 1.25], l = [p.x, p.y + p.h * 0.62, p.z]; return { p: [p.x + Math.sin(a) * d * k, l[1] + (p.y + up - l[1]) * k, p.z + Math.cos(a) * d * k], l }; };

/* The first is the Buddha, and then the nearest to it. */
const place = () => { const W = SSM.gardenWords, G = L.garden, home = PLACE['stone-post'], land = (x, z) => { const y = G.height(x, z); return y == null ? 1.29 : y; };
  W.stops.filter(s => s.guess && PLACE[s.id]).sort((a, b) => { const p = PLACE[a.id], q = PLACE[b.id]; return Math.hypot(p.x - home.x, p.z - home.z) - Math.hypot(q.x - home.x, q.z - home.z); }).forEach((s) => { const p = Object.assign({ turn: 0.3 }, PLACE[s.id]), c = Math.cos(p.ry) * (p.w / 2 - p.h * 0.13), z = Math.sin(p.ry) * (p.w / 2 - p.h * 0.13), g = p.g = [land(p.x - c, p.z + z), land(p.x + c, p.z - z)]; if (p.y == null) p.y = Math.min(g[0], g[1]); p.text = s.guess; B.names.push(s.id); B.at[s.id] = p; });
  BIG.g = [-1, 1].map(s => land(BIG.x + s * (BIG.w / 2 - 4), BIG.z)); BIG.y = Math.max(...BIG.g) + 0.75; n = B.names.length;
  /* The enormous pair comes up in the middle of the wood. The trees that stand where it does, or close in front of its feet, on either side, go over like skittles, the nearest first. */
  if (SSM.flora && SSM.flora.fallers) giveWay = SSM.flora.fallers((it) => { const s = it.x < BIG.x ? -1 : 1, arm = [BIG.x + s * (BIG.w / 2 - BIG.h * ARM), BIG.x + s * BIG.w / 2], X = (arm[0] + arm[1]) / 2, u = Math.max(0, Math.abs(it.x - X) - BIG.h * ARM / 2), v = Math.abs(it.z - BIG.z), tall = it.K.h * it.s; if (it.K.r * it.s < 0.8 || u > 1 + it.K.r * it.s || v > 3 + tall * 2.2) return null; return { dir: Math.atan2(it.x - X, (it.z - BIG.z) || 0.1), at: 0.02 + 0.5 * clamp(v / 30) }; }); };

SSM.module({ name: 'brackets', order: 61, label: 'Sharpening the square brackets', api: B,
  build() { if (!L.garden || !SSM.gardenWords) return; place(); const g = B.group = new T.Group(); g.name = 'brackets'; SSM.scene.add(g); const coat = enamel(), many = (geo, mat, c, name) => { const o = new T.InstancedMesh(geo, mat, c); o.name = name; o.frustumCulled = false; for (let i = 0; i < c; i++) o.setMatrixAt(i, NONE); o.instanceMatrix.setUsage(T.DynamicDrawUsage); g.add(o); return o; };
    for (const [c, leaves, name] of [[n * 2, true, 'brackets'], [2, false, 'bracket-big']]) { const geo = shape(leaves); geo.setAttribute('aSoil', new T.InstancedBufferAttribute(new Float32Array(c), 1).setUsage(T.DynamicDrawUsage)); const o = many(geo, coat, c, name); o.castShadow = o.receiveShadow = true; if (leaves) pairs = o; else huge = o; }
    const dirt = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); dirt.name = 'bracket-heap'; 
    /* dug earth: crumbs of two sizes, and never shiny, however wet the garden is. The others lie on the water, and are foam */
    SSM.patchMaterial(dirt, { key: 'bracket-heap', wet: false, head: NOISE, color: `if (diffuseColor.r > diffuseColor.b*1.6) { vec3 q = vWPos; float e = max(fwidth(q.x), fwidth(q.z)), a = mix(0.5, smoothstep(0.2, 0.8, bN(mat2(0.80,0.60,-0.60,0.80)*(q.xz + q.y*vec2(0.7,-0.9))*21.0)*0.42 + bN(mat2(0.36,0.93,-0.93,0.36)*(q.xz + q.y*vec2(-0.8,0.6))*43.0 + 5.0)*0.33 + bN(mat2(0.96,-0.28,0.28,0.96)*(q.xz + q.y*vec2(0.5,0.9))*87.0 + 9.0)*0.25), 1.0-smoothstep(0.02,0.07,e)), b = mix(0.5, bN(vWPos.xz*2.3 + 7.0), 1.0-smoothstep(0.15,0.5,e));
      diffuseColor.rgb = mix(vec3(0.082,0.036,0.019), vec3(0.40,0.185,0.098), smoothstep(0.12,0.95,a)*0.9 + b*0.25)*(0.75 + 0.35*diffuseColor.r/0.15*a); }
      else { float n = bN(vWPos.xz*8.0)*0.55 + bN(vWPos.xz*21.0 + 3.0)*0.45; diffuseColor.a *= 0.72*smoothstep(0.62, 0.86, n + 0.32*diffuseColor.a); diffuseColor.rgb = vec3(0.92,0.86,0.74); }` });
    const lump = new T.MeshStandardMaterial({ roughness: 1, flatShading: true }); lump.name = 'bracket-clod'; SSM.patchMaterial(lump, { key: 'bracket-clod', wet: false });
    heaps = many(heap(), dirt, n * 2 + 2, 'bracket-heap'); heaps.receiveShadow = true; heaps.renderOrder = 5; /* after the water, or the foam would be under it */ clods = many(clod(), lump, n * 2 * CLODS + 2 * ROCKS, 'bracket-clod'); clods.receiveShadow = true;
    const wet = (i) => i < n * 2 && B.at[B.names[i >> 1]].wet; for (let i = 0; i < n * 2 + 2; i++) heaps.setColorAt(i, wet(i) ? FOAM : EARTH[0]); for (let i = 0; i < clods.count; i++) clods.setColorAt(i, wet(Math.floor(i / CLODS)) ? FOAM : EARTH[Math.floor(dice(i, 4) * EARTH.length)]);
    g.add(words = signs(B.names.map(id => B.at[id].text))); const was = SSM.scene.onBeforeRender; SSM.scene.onBeforeRender = function (r, s, cam, t) { if (was) was.call(this, r, s, cam, t); if (cam === SSM.camera && words.visible) label(cam); };
    B.ready = true; draw(); },
  update(dt) { if (!B.ready) return; for (const id in own) { const o = own[id], was = o.k; o.k = clamp(o.k + (o.to ? dt / 1.15 : -dt / 0.6)); if (o.k !== was) dirty = true; if (o.thud && o.k > 0.5) { o.thud = false; const p = B.at[id]; sound('stamp', p, { vol: 0.55, pitch: clamp(1.2 - p.h * 0.12, 0.65, 1.1) }); } if (!o.to && o.k <= 0) delete own[id]; } if (dirty) draw(); } });
})();
