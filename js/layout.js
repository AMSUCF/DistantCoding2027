/* layout.js: the map. A compressed, invented Central Florida, in metres.
   x runs east, z runs south, y is up. Heading 0 faces south (+z), and
   forward is (sin ry, cos ry), for people, cars and buildings alike.

   Nothing is drawn here. This file says where things are and how high the
   ground is; the other files read it, so nothing overlaps by accident. */
'use strict';
(() => {
const { clamp, lerp, smooth, rng } = SSM;
const PI = Math.PI;
const L = SSM.layout = { bounds: { x0: -650, x1: 705, z0: -410, z1: 450 }, waterY: -0.35 };

/* ---------- roads: name, centre line, width ---------- */
const ring = []; for (let i = 0; i < 32; i++) { const a = i / 32 * PI * 2; ring.push([-380 + Math.cos(a) * 118, -240 + Math.sin(a) * 118]); }
L.roads = [
  { id: 'ring', name: 'WHILE TRUE CIRCLE', pts: ring, closed: true, w: 12 },
  { id: 'semicolon', name: 'SEMICOLON BLVD', pts: [[-262, -240], [500, -240]], w: 16 },
  { id: 'causeway', name: 'LAUNCH CAUSEWAY', pts: [[500, -240], [582, -240]], w: 12, deck: true },
  { id: 'prompt', name: 'PROMPT STREET', pts: [[-560, 0], [440, 0]], w: 16 },
  { id: 'citation', name: 'CITATION NEEDED AVE', pts: [[-560, 240], [440, 240]], w: 16 },
  { id: 'swamp', name: 'OLD SWAMP RD', pts: [[-560, 0], [-560, 240]], w: 12 },
  { id: 'merge', name: 'MERGE CONFLICT TRAIL', pts: [[-380, -122], [-380, 240]], w: 12 },
  { id: 'legacy', name: 'LEGACY CODE LANE', pts: [[-160, -240], [-160, 240]], w: 12 },
  { id: 'iteration', name: 'ITERATION DRIVE', pts: [[60, -240], [60, 240]], w: 14 },
  { id: 'exception', name: 'EXCEPTION WAY', pts: [[250, -240], [250, 240]], w: 12 },
  { id: 'deadline', name: 'DEADLINE EXPRESSWAY', pts: [[440, -240], [440, 240]], w: 14 },
  { id: 'i4w', name: 'I-4 (EVENTUALLY)', pts: [[-560, 120], [140, 120]], w: 18, deck: true },
  { id: 'i4e', name: 'I-4 (EVENTUALLY)', pts: [[215, 120], [440, 120]], w: 18, deck: true },
  { id: 'plaza', name: 'KEYNOTE PLAZA', pts: [[345, 240], [345, 300]], w: 14 }
];
/* Where roads meet on the flat: stop lines, signals and patches of plain tarmac go here. */
L.crossings = [[-262, -240], [-160, -240], [60, -240], [250, -240], [440, -240], [-560, 0], [-380, 0], [-160, 0], [60, 0], [250, 0], [440, 0], [-560, 120], [440, 120], [-560, 240], [-380, 240], [-160, 240], [60, 240], [250, 240], [345, 240], [440, 240], [-380, -122]];

/* ---------- the raised road, with its unfinished gap ----------
   West piece: up from Old Swamp Road, level at 8 m, then the famous
   unfinished ramp that stops in mid-air at x = 140, above the bootcamp.
   East piece: starts again at x = 215 and comes down to Deadline Expressway. */
const westY = (x) => x < -430 ? 8 * smooth((x + 552) / 122) : x < 96 ? 8 : 8 + 5.2 * Math.pow((x - 96) / 44, 2);
const eastY = (x) => x < 330 ? 7 : 7 * (1 - smooth((x - 330) / 102));
L.decks = [
  { id: 'i4w', x0: -556, x1: 140, z: 120, hw: 9, y: westY },
  { id: 'i4e', x0: 215, x1: 434, z: 120, hw: 9, y: eastY },
  { id: 'causeway', x0: 500, x1: 582, z: -240, hw: 6, y: (x) => 1.4 * smooth((x - 500) / 14) * smooth((584 - x) / 12) }
];
L.gap = { x0: 140, x1: 215, z: 120 };

/* ---------- sites: everything with a name. ry is the way the front faces ---------- */
const S = L.sites = {
  /* CAMPUS, inside the ring. State 1: TYPE */
  pond: { x: -380, z: -240, r: 20 }, library: { x: -380, z: -312, w: 56, d: 24, ry: 0 }, cs: { x: -448, z: -284, w: 30, d: 22, ry: 0.9 },
  humanities: { x: -456, z: -218, w: 34, d: 18, ry: PI / 2 }, union: { x: -314, z: -290, w: 32, d: 20, ry: -0.7 }, oak: { x: -428, z: -180, r: 12 },
  ladder: { x: -348, z: -192, r: 5 }, memorial: { x: -404, z: -190, r: 5 }, lot: { x: -294, z: -232, w: 30, d: 44, ry: PI / 2 }, arena: { x: -205, z: -322, r: 36 },
  /* TOOLBOX ROW: a food-truck court on Semicolon Blvd. State 2: CLICK */
  trucks: { x: -50, z: -188, w: 160, d: 62, ry: PI },
  /* PROMPT & GO, the drive-thru on Prompt Street. State 3: PASTE */
  drive: { x: -50, z: -62, w: 16, d: 11, ry: 0 },
  /* SYNERGY KINGDOM, the theme park. State 5: ORCHESTRATE */
  kingdom: { x: 155, z: -124, w: 168, d: 200, ry: 0 }, castle: { x: 155, z: -150, r: 24 }, gate: { x: 155, z: -28, w: 40, d: 8, ry: 0 }, wheel: { x: 104, z: -190, r: 26 },
  /* DOWNTOWN and its lake */
  lake: { x: 345, z: -120, r: 46 }, bandshell: { x: 345, z: -190, w: 26, d: 14, ry: 0 }, screen: { x: 282, z: -60, w: 34, d: 6, ry: -2.2 },
  /* I-4, the sinkhole, and the bootcamp that is about to be in it. State 4: APPROVE */
  bootcamp: { x: 178, z: 120, w: 26, d: 20, ry: 0 }, sinkhole: { x: 178, z: 120, r: 24, depth: 17 }, toll: { x: -250, z: 120, w: 6, d: 24, ry: PI / 2 },
  /* Out west: the data center at the edge of the swamp, and Reviewer 2's gator */
  datacenter: { x: -470, z: 56, w: 96, d: 58, ry: PI }, gator: { x: -470, z: 282, w: 30, d: 34, ry: PI }, dock: { x: -470, z: 322, w: 8, d: 16, ry: 0 },
  /* South: the highest point in the county is the landfill */
  slop: { x: -50, z: 354, r: 88, h: 36 },
  citrus: { x: -72, z: 58, w: 150, d: 66 }, stand: { x: 24, z: 48, r: 9 },
  estates: { x: -270, z: 60, w: 200, d: 100 },
  /* The end of the road. State 7: READ. State 6 (JUDGE) happens everywhere at once: it is the eye of the storm */
  convention: { x: 345, z: 356, w: 132, d: 72, ry: PI }, keynote: { x: 345, z: 292, r: 26 },
  /* The coast */
  launch: { x: 640, z: -268, r: 62 }, pad: { x: 652, z: -276, r: 14 }, pier: { x: 536, z: 60, w: 70, d: 8, ry: PI / 2 }, motel: { x: 484, z: -40, w: 40, d: 20, ry: -PI / 2 }, lighthouse: { x: 500, z: 170, r: 5 }
};

/* ---------- water ---------- */
L.waters = [
  { id: 'pond', x: -380, z: -240, r: 20, deep: 1.6 }, { id: 'lake', x: 345, z: -120, r: 46, deep: 3 },
  { id: 'ret1', x: -270, z: 196, r: 17, deep: 2 }, { id: 'ret2', x: -472, z: 178, r: 20, deep: 2 }, { id: 'ret3', x: 6, z: 184, r: 15, deep: 2 }, { id: 'ret4', x: -350, z: 44, r: 10, deep: 1.6 }, { id: 'moat', x: 155, z: -150, r: 33, deep: 1.8, inner: 25 }
];
L.shore = 522;   /* the ocean is everything east of here, except Launch Island */
L.swamp = { x0: -650, x1: -384, z0: 300, z1: 450 };
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = SSM.noise2 = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = smooth(x - i), v = smooth(z - j); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); };

/* The sinkhole. 0 closed, 1 fully open. Set it with SSM.setSink so cars and people fall in. */
SSM.sink = 0; SSM.setSink = (k) => { if (k !== SSM.sink) { SSM.sink = k; SSM.emit('sink', k); } };

/* Height of the natural ground: Florida, so mostly zero. Asked hundreds of times a picture, so each lake and the sinkhole is first
   ruled out by its distance squared (with a hair to spare), which is quick; only near one is the exact distance worked out. */
const baseY = L.baseY = (x, z) => {
  let y = 0;
  if (x > L.shore - 16) { const isl = Math.hypot(x - S.launch.x, z - S.launch.z), o = -Math.min(7, Math.max(0, x - L.shore) * 0.11) - 0.25 * smooth((x - L.shore + 16) / 16); y = isl < S.launch.r + 20 ? Math.max(o, lerp(0.6, -5, smooth((isl - S.launch.r) / 20))) : o; }
  else if (x < L.swamp.x1 && z > L.swamp.z0 - 14) { const n = noise(x * 0.045, z * 0.045) * 0.65 + noise(x * 0.11 + 9, z * 0.11) * 0.35, e = smooth((z - L.swamp.z0 + 14) / 26) * smooth((L.swamp.x1 - x) / 22); y = lerp(0, (n - 0.60) * 4.2, e); y = Math.min(y, 0.7); }
  const W = L.waters; for (let i = 0; i < W.length; i++) { const w = W[i], wx = x - w.x, wz = z - w.z, wr = w.r + 3.001; if (wx * wx + wz * wz > wr * wr) continue; const d = Math.hypot(wx, wz); if (d < w.r + 3) { if (w.inner && d < w.inner + 1.5) { if (d > w.inner - 1) y = Math.min(y, lerp(0, -w.deep, smooth((d - w.inner + 1) / 2.5))); } else y = Math.min(y, lerp(-w.deep, 0, smooth((d - (w.r - 4)) / 6))); } }
  const sx = x - S.slop.x, sz = z - S.slop.z, sr = S.slop.r + 0.001, sd = sx * sx + sz * sz > sr * sr ? 1e9 : Math.hypot(sx, sz); if (sd < S.slop.r) { const k = 1 - Math.max(0, sd - 14) / (S.slop.r - 14); y = Math.max(y, S.slop.h * smooth(k) + (noise(x * 0.12, z * 0.12) - 0.5) * 2.4 * smooth(k * 3) * (sd > 16 ? 1 : 0.2)); }
  if (SSM.sink > 0) { const h = S.sinkhole, hx = x - h.x, hz = z - h.z, r = h.r * (0.35 + 0.65 * SSM.sink), d = hx * hx + hz * hz > (r + 0.001) * (r + 0.001) ? 1e9 : Math.hypot(hx, hz); if (d < r) y = Math.min(y, -h.depth * SSM.sink * smooth((r - d) / 4.5)); }
  return y;
};
/* Height of whatever you would stand on at (x, z) if your feet are near y. */
const g = SSM.g = { y: 0, deck: null, water: false };
SSM.groundY = (x, z, y = 0) => { let best = baseY(x, z); g.deck = null; g.water = best < L.waterY;
  for (const d of L.decks) if (x >= d.x0 && x <= d.x1 && Math.abs(z - d.z) <= d.hw) { const h = d.y(x); if (h > best && y >= h - 1.3) { best = h; g.deck = d; g.water = false; } }
  if (best > -0.5) best = SSM.paved.over(x, z, best);
  g.y = best; return best; };
SSM.isWater = (x, z) => baseY(x, z) < L.waterY;
/* Distance to the nearest road edge (negative when on the road). Trees and houses keep clear with this. */
const segDist = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
SSM.roadDist = (x, z, decks = true) => { let m = 1e9; for (const r of L.roads) { if (r.deck && !decks) continue; const p = r.pts, n = r.closed ? p.length : p.length - 1; for (let i = 0; i < n; i++) m = Math.min(m, segDist(x, z, p[i], p[(i + 1) % p.length]) - r.w / 2); } return m; };
/* True if a circle at (x, z) would touch a named site. */
SSM.inSite = (x, z, pad = 2, skip = []) => { for (const k in S) { if (skip.includes(k)) continue; const s = S[k]; if (s.r) { if (Math.hypot(x - s.x, z - s.z) < s.r + pad) return k; } else { const c = Math.cos(s.ry || 0), n = Math.sin(s.ry || 0), dx = x - s.x, dz = z - s.z, lx = dx * c - dz * n, lz = dx * n + dz * c; if (Math.abs(lx) < s.w / 2 + pad && Math.abs(lz) < s.d / 2 + pad) return k; } } return null; };

/* ---------- lots: ordinary buildings fill the gaps ----------
   type: strip, motel, office, tower, house, hotel, church, storage. Front faces ry. w is along the front. */
L.lots = [];
const R = rng(2027);
const row = (o) => { /* a row of lots along one side of a road */
  let a = o.from; const alongX = o.z != null; while (a < o.to - 12) { const w = R.range(o.w[0], o.w[1]), d = R.range(o.d[0], o.d[1]); if (a + w > o.to) break; const c = a + w / 2, x = alongX ? c : o.x + (o.side * (d / 2 + o.set)), z = alongX ? o.z + (o.side * (d / 2 + o.set)) : c;
    const ry = alongX ? (o.side > 0 ? PI : 0) : (o.side > 0 ? -PI / 2 : PI / 2), pad = Math.max(w, d) / 2; let ok = true;
    const wx = alongX ? w : d, wz = alongX ? d : w; for (const [i, j] of [[0, 0], [-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0, 0.5], [0, -0.5], [0.5, 0], [-0.5, 0]]) { const px = x + i * wx, pz = z + j * wz; if (SSM.inSite(px, pz, 5) || SSM.roadDist(px, pz) < 3.2 || baseY(px, pz) < -0.1 || baseY(px, pz) > 0.5) { ok = false; break; } }
    if (ok) L.lots.push({ type: R.pick(o.types), x, z, w, d, ry, seed: R.int(1, 99999), zone: o.zone }); a += w + R.range(o.gap[0], o.gap[1]); if (pad < 0) break; } };
const strips = { types: ['strip', 'strip', 'office', 'motel', 'church', 'storage'], w: [24, 44], d: [14, 20], gap: [8, 16], set: 16 };
/* Semicolon Blvd, north side */ row({ ...strips, from: -150, to: 430, z: -240, side: -1, zone: 'north' });
/* Prompt Street */ row({ ...strips, from: -548, to: -400, z: 0, side: -1, zone: 'west' }); row({ ...strips, from: -368, to: -172, z: 0, side: -1, zone: 'west' });
/* Citation Ave, north side then south */ row({ ...strips, from: -148, to: 48, z: 240, side: -1, zone: 'south', set: 14 }); row({ ...strips, from: 72, to: 240, z: 240, side: -1, zone: 'south', set: 14 }); row({ ...strips, from: 70, to: 262, z: 240, side: 1, zone: 'south' }); row({ ...strips, from: -368, to: -150, z: 240, side: 1, zone: 'south' });
/* Behind the bootcamp */ row({ ...strips, from: 72, to: 240, z: 0, side: 1, zone: 'mid', set: 14 });
/* Hotels by the convention center */ row({ types: ['hotel'], w: [28, 38], d: [18, 22], gap: [10, 16], set: 14, from: 262, to: 432, z: 240, side: -1, zone: 'hotels' }); row({ types: ['hotel', 'office'], w: [28, 36], d: [18, 22], gap: [10, 16], set: 14, from: 262, to: 432, z: 0, side: 1, zone: 'hotels' });
/* The coast road */ row({ types: ['motel', 'strip', 'motel'], w: [22, 36], d: [12, 16], gap: [10, 20], set: 13, from: -225, to: 232, x: 440, side: 1, zone: 'beach' });
/* Downtown towers, standing around the lake */
[[272, -212, 24, 22, 74], [304, -214, 22, 20, 104], [386, -214, 24, 20, 88], [418, -210, 20, 22, 58], [272, -172, 20, 22, 52], [418, -168, 20, 24, 118], [272, -128, 20, 26, 96], [418, -120, 20, 24, 70], [272, -92, 20, 18, 44], [418, -72, 20, 22, 92], [418, -34, 22, 20, 48], [386, -28, 22, 20, 66], [350, -26, 22, 18, 40], [314, -26, 24, 18, 56]]
  .forEach(([x, z, w, d, h], i) => { if (!SSM.inSite(x, z, 9)) L.lots.push({ type: 'tower', x, z, w, d, h, ry: 0, seed: 700 + i, zone: 'downtown' }); });
/* Recursion Estates: every house is the same house. */
L.estates = { streets: [{ z: 42, x0: -356, x1: -178 }, { z: 78, x0: -356, x1: -178 }, { z: 166, x0: -356, x1: -178 }, { z: 206, x0: -356, x1: -178 }] };
L.estates.streets.forEach((s, si) => { for (let x = s.x0 + 8; x < s.x1; x += 18) for (const side of [-1, 1]) { const z = s.z + side * 11.5; if (Math.abs(z - 120) < 18 || SSM.inSite(x, z, 2, ['estates']) || SSM.roadDist(x, z) < 6 || L.waters.some(w => Math.hypot(w.x - x, w.z - z) < w.r + 9)) continue; L.lots.push({ type: 'house', x, z, w: 11, d: 9, ry: side > 0 ? PI : 0, seed: si * 50 + Math.round(x), zone: 'estates' }); } });

/* ---------- billboards. `live` ones are repainted as the story goes on ---------- */
L.billboards = [
  { id: 'learn1', x: -214, z: -222, ry: -PI / 2 - 0.35, live: true }, { id: 'learn2', x: -138, z: -20, ry: PI / 2 + 0.4, live: true }, { id: 'learn3', x: 42, z: 98, ry: -PI / 2, live: true, tall: 17 },
  { id: 'learn4', x: 268, z: 20, ry: PI + 0.7, live: true }, { id: 'learn5', x: 330, z: 226, ry: PI, live: true }, { id: 'cone1', x: -350, z: -16, ry: 0.5, live: true }, { id: 'cone2', x: 36, z: -224, ry: 2.6, live: true },
  { id: 'ad1', x: -180, z: 20, ry: PI - 0.4 }, { id: 'ad2', x: -420, z: 226, ry: 0.4 }, { id: 'ad3', x: 80, z: 224, ry: -0.5 }, { id: 'ad4', x: 424, z: 60, ry: -PI / 2 }, { id: 'ad5', x: -300, z: 134, ry: -PI / 2, tall: 17 }, { id: 'ad6', x: -90, z: 134, ry: -PI / 2, tall: 17 }, { id: 'ad7', x: 236, z: -222, ry: -2.4 }, { id: 'ad8', x: -540, z: 20, ry: 0.8 + PI }
];

/* Where each state of the machine begins, for markers, the map and the menu. */
L.markers = [{ x: -286, z: -222 }, { x: -50, z: -206 }, { x: -84, z: -24 }, { x: -536, z: 112 }, { x: 155, z: -40 }, { x: 345, z: -62 }, { x: 345, z: 284 }].map((m, i) => Object.assign(m, SSM.STATES[i]));
/* Eight butterflies to photograph, one for each of the eight photographs in the demo. */
L.butterflies = [[-372, -205], [-20, -214], [-120, 72], [128, -96], [330, -70], [-452, 268], [-50, 354], [598, -230]].map(([x, z], i) => ({ x, z, i }));
/* Loops for ambient traffic, driven on the right-hand side. */
L.loops = [[[-160, -240], [60, -240], [60, 0], [-160, 0]], [[60, -240], [250, -240], [250, 0], [60, 0]], [[250, -240], [440, -240], [440, 0], [250, 0]], [[-560, 0], [-380, 0], [-380, 240], [-560, 240]], [[-380, 0], [-160, 0], [-160, 240], [-380, 240]], [[-160, 0], [60, 0], [60, 240], [-160, 240]], [[60, 0], [250, 0], [250, 240], [60, 240]], [[250, 0], [440, 0], [440, 240], [250, 240]], [[-160, -240], [440, -240], [440, 240], [-160, 240]], [[-560, 0], [440, 0], [440, 240], [-560, 240]]];
})();
