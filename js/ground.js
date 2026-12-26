/* ground.js: the land itself.

   What is in here, top to bottom:
   1. Small repeating textures made from numbers (noise, grass blades, ripples).
   2. A painted plan of the county: which spot is lawn, sand, mud, paving, tarmac.
   3. The recipes that turn that plan into surfaces that hold up at eye level.
   4. The land mesh, following the heights in layout.js.
   5. The roads: tarmac, kerbs, pavements, markings, lettering.
   6. The raised road and its unfinished end, and the launch causeway.
   7. Water: ocean, lake, ponds, moat, swamp.
   8. The sinkhole, which opens when SSM.setSink(k) says so.
   9. Slop Mountain's litter and the woods beyond the edge of the map.
   10. The land of the garden: its own painted ground, the lane that leads to it, and its lake.

   Other files can ask SSM.ground.surface(x, z) what they are standing on. */
'use strict';
(() => {
const T = THREE, { clamp, lerp, smooth, inv, rng, TAU } = SSM, L = SSM.layout, S = L.sites, U = SSM.u, PI = Math.PI;
const G = SSM.ground = { mats: {}, meshes: {} };
const LOW = SSM.qualityName === 'low';
/* A colour as the drawing card wants it: linear light, written into shader text. */
const lin = (hex, k = 1) => { const c = new T.Color(hex); return `vec3(${(c.r * k).toFixed(4)},${(c.g * k).toFixed(4)},${(c.b * k).toFixed(4)})`; };
const num = (v) => { const s = String(+v.toFixed(5)); return /[.e]/.test(s) ? s : s + '.0'; };

/* ================= 1. small repeating textures ================= */
const TN = 512;
const texOf = (data, w, h, repeat) => { const t = new T.DataTexture(data, w, h, T.RGBAFormat); t.wrapS = t.wrapT = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = LOW ? 2 : 8; t.needsUpdate = true; return t; };
/* Cloudy noise that repeats without a seam. */
const cloud = (seed, f0, oct) => {
  const out = new Float32Array(TN * TN), r = rng(seed); let amp = 1, f = f0, lo = 1e9, hi = -1e9;
  for (let o = 0; o < oct; o++, f *= 2, amp *= 0.55) { const g = new Float32Array(f * f); for (let i = 0; i < g.length; i++) g[i] = r();
    const cx = new Int32Array(TN), fx = new Float32Array(TN); for (let i = 0; i < TN; i++) { const p = i / TN * f; cx[i] = p | 0; fx[i] = smooth(p - cx[i]); }
    for (let y = 0; y < TN; y++) { const y0 = cx[y] * f, y1 = ((cx[y] + 1) % f) * f, v = fx[y]; for (let x = 0; x < TN; x++) { const x0 = cx[x], x1 = (x0 + 1) % f, u = fx[x], a = g[y0 + x0], b = g[y0 + x1], c = g[y1 + x0], d = g[y1 + x1], t = a + (b - a) * u; out[y * TN + x] += amp * (t + (c + (d - c) * u - t) * v); } } }
  for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo); return out;
};
const makeNoise = () => {
  const soft = cloud(11, 4, 4), grain = cloud(23, 24, 3), d = new Uint8Array(TN * TN * 4), n = 14, r = rng(7), px = [], py = [], id = [];
  for (let i = 0; i < n * n; i++) { px.push(r()); py.push(r()); id.push(r()); }
  for (let y = 0; y < TN; y++) for (let x = 0; x < TN; x++) { const gx = x / TN * n, gy = y / TN * n, ix = gx | 0, iy = gy | 0; let a = 9, b = 9, who = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = ((iy + j + n) % n) * n + (ix + i + n) % n, dx = ix + i + px[k] - gx, dy = iy + j + py[k] - gy, q = dx * dx + dy * dy; if (q < a) { b = a; a = q; who = k; } else if (q < b) b = q; }
    const o = (y * TN + x) * 4; d[o] = soft[y * TN + x] * 255; d[o + 1] = grain[y * TN + x] * 255; d[o + 2] = clamp((Math.sqrt(b) - Math.sqrt(a)) * 1.3) * 255; d[o + 3] = id[who] * 255; }
  return texOf(d, TN, TN, true);
};
/* A tile of lawn seen from above: several thousand painted blades, with their slopes. */
const makeGrass = () => {
  const cv = document.createElement('canvas'); cv.width = cv.height = TN; const c = cv.getContext('2d', { willReadFrequently: true }), r = rng(5); c.fillStyle = 'rgb(20,128,0)'; c.fillRect(0, 0, TN, TN); c.lineCap = 'round';
  const N = 5200; for (let i = 0; i < N; i++) { const k = i / N, x = r() * TN, y = r() * TN, a = r() * TAU, l = r.range(14, 40), bend = r.range(-0.7, 0.7), v = Math.round(lerp(30, 255, Math.pow(k, 0.85)) * r.range(0.8, 1)), h = Math.round(r() * 255);
    const ex = Math.cos(a) * l, ey = Math.sin(a) * l, mx = Math.cos(a + bend) * l * 0.5, my = Math.sin(a + bend) * l * 0.5;
    for (const ox of [0, -TN, TN]) for (const oy of [0, -TN, TN]) { const X = x + ox, Y = y + oy; if (X < -44 || Y < -44 || X > TN + 44 || Y > TN + 44) continue;
      for (let s = 0; s < 3; s++) { const t0 = s / 3, t1 = (s + 1) / 3, q = (t) => [X + 2 * (1 - t) * t * mx + t * t * ex, Y + 2 * (1 - t) * t * my + t * t * ey], A = q(t0), B = q(t1), vv = Math.round(v * (0.55 + 0.45 * t1)); c.strokeStyle = `rgb(${vv},${h},0)`; c.lineWidth = 4.6 - s * 1.4; c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.stroke(); } } }
  const im = c.getImageData(0, 0, TN, TN).data, d = new Uint8Array(TN * TN * 4), at = (x, y) => im[(((y + TN) % TN) * TN + (x + TN) % TN) * 4];
  for (let y = 0; y < TN; y++) for (let x = 0; x < TN; x++) { const o = (y * TN + x) * 4; d[o] = im[o]; d[o + 1] = im[o + 1]; d[o + 2] = clamp(128 + (at(x - 1, y) - at(x + 1, y)) * 0.5, 0, 255); d[o + 3] = clamp(128 + (at(x, y - 1) - at(x, y + 1)) * 0.5, 0, 255); }
  return texOf(d, TN, TN, true);
};
/* Water ripples: many small waves in all directions, added together. */
const makeRipples = () => {
  const n = 256, h = new Float32Array(n * n), r = rng(31), d = new Uint8Array(n * n * 4), W = []; for (let i = 0; i < 30; i++) { const m = r.range(2, 15), a = r() * TAU; W.push([Math.round(Math.cos(a) * m), Math.round(Math.sin(a) * m), r() * TAU, 1 / Math.pow(m, 0.9)]); }
  for (const w of W) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] += w[3] * Math.pow(0.5 + 0.5 * Math.sin((x * w[0] + y * w[1]) / n * TAU + w[2]), 1.6);
  let lo = 1e9, hi = -1e9; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); } const at = (x, y) => (h[((y + n) % n) * n + (x + n) % n] - lo) / (hi - lo);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4; d[o] = clamp(128 + (at(x - 1, y) - at(x + 1, y)) * 1100, 0, 255); d[o + 1] = clamp(128 + (at(x, y - 1) - at(x, y + 1)) * 1100, 0, 255); d[o + 2] = at(x, y) * 255; d[o + 3] = 255; }
  return texOf(d, n, n, true);
};

/* ================= 2. the painted plan ================= */
/* One picture of the whole county, 2048 across, used three times over. Each
   colour channel means something:
   A: lawn, sand, mud.  B: bare dirt, paving, tarmac lots.  C: covered by a road, paving style, shade beside buildings. */
const MW = 2048, MX0 = L.bounds.x0, MZ0 = L.bounds.z0, MSX = L.bounds.x1 - L.bounds.x0, MSZ = L.bounds.z1 - L.bounds.z0, PPM = MW / MSX, MH = Math.round(MSZ * PPM / 4) * 4;
const RED = 'rgb(255,0,0)', GREEN = 'rgb(0,255,0)', BLUE = 'rgb(0,0,255)';
const penFor = (c, grow = 0) => { let blur = 0; /* `grow` widens every stroke, `blur` softens the edge */
  const ink = (col) => { c.fillStyle = c.strokeStyle = col; c.shadowBlur = blur; c.shadowColor = blur ? col : 'transparent'; };
  const P = {
    c, blur(px) { blur = px; ink('#000'); return P; },
    disc(x, z, r, col) { ink(col); c.beginPath(); c.arc(x, z, r + grow / 2, 0, TAU); c.fill(); return P; },
    ring(x, z, r, w, col) { ink(col); c.lineWidth = w + grow; c.beginPath(); c.arc(x, z, r, 0, TAU); c.stroke(); return P; },
    line(pts, w, col) { ink(col); c.lineWidth = w + grow; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); return P; },
    curve(a, m, b, w, col) { ink(col); c.lineWidth = w + grow; c.lineCap = 'round'; c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo(m[0], m[1], b[0], b[1]); c.stroke(); return P; },
    rect(x, z, w, d, col, ry = 0, rad = 0) { c.save(); c.translate(x, z); c.rotate(-ry); ink(col); w += grow; d += grow; c.beginPath(); if (rad) c.roundRect(-w / 2, -d / 2, w, d, rad); else c.rect(-w / 2, -d / 2, w, d); c.fill(); c.restore(); return P; },
    soft(x, z, r0, r1, col) { const g = c.createRadialGradient(x, z, r0, x, z, r1); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); ink('#000'); c.shadowColor = 'transparent'; c.fillStyle = g; c.beginPath(); c.arc(x, z, r1, 0, TAU); c.fill(); return P; }
  }; return P;
};
/* `div` 1 paints at full size (crisp edges), 2 at half size (soft things). */
const paintPlan = (div, fn) => { const cv = document.createElement('canvas'), w = cv.width = MW / div, h = cv.height = MH / div, q = PPM / div; const c = cv.getContext('2d', { willReadFrequently: true }); c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.setTransform(q, 0, 0, q, -MX0 * q, -MZ0 * q); c.globalCompositeOperation = 'lighter'; fn(penFor(c)); return { d: c.getImageData(0, 0, w, h).data, w, h, q }; };
/* Paths and plazas, by name, so the sites stand on something. `st` is the paving pattern:
   20 brick, 90 pale promenade, 160 theme-park fans, 230 big concrete slabs. */
const RINGC = [-380, -240];
const paveAll = (P, col) => {
  const s = (st) => col || `rgb(0,${st},0)`;
  /* campus: a loop round the pond and spokes to every door */
  const b = s(20); P.ring(-380, -240, 27, 5.5, b); P.line([[-380, -267], [-380, -299]], 5, b).line([[-392, -299], [-368, -299]], 6, b);
  [[[-404, -252], [-418, -262], [-438, -277]], [[-407, -238], [-424, -226], [-446, -218]], [[-398, -219], [-412, -204], [-419, -186]], [[-364, -262], [-348, -272], [-325, -279]], [[-368, -216], [-358, -206], [-350, -197]], [[-388, -214], [-396, -204], [-402, -194]], [[-353, -240], [-330, -238], [-309, -234]]].forEach(q => P.curve(q[0], q[1], q[2], 3.6, b));
  P.line([[-380, -213], [-380, -128.5]], 5, b).line([[-438, -277], [-466, -306]], 3.4, b).line([[-325, -279], [-300, -318]], 3.4, b).line([[-380, -325], [-380, -351.5]], 3.4, b).line([[-456, -218], [-489, -210]], 3.4, b);
  P.curve([-419, -186], [-400, -168], [-380, -166], 3.2, b).curve([-350, -192], [-362, -172], [-380, -168], 3.2, b).disc(-348, -192, 7.5, b).disc(-404, -190, 7.5, b).ring(-428, -180, 11, 2.6, b).disc(-380, -166, 5, b);
  P.ring(-205, -322, 39, 9, s(230)).line([[-205, -283], [-205, -250]], 9, s(230));
  /* Toolbox Row */ P.rect(-50, -190, 164, 66, s(90), 0, 7).rect(-50, -226, 34, 12, s(90)).line([[-50, -158], [-50, -118], [-50, -94]], 4, s(90));
  /* Synergy Kingdom */ const k = s(160); P.rect(155, -20, 52, 24, k, 0, 5).line([[155, -30], [155, -112]], 15, k).disc(155, -64, 17, k).ring(155, -150, 40, 13, k).line([[122, -170], [104, -190]], 9, k).disc(104, -190, 17, k).line([[186, -174], [208, -196]], 9, k).disc(210, -198, 13, k).line([[118, -138], [88, -118]], 8, k).disc(90, -116, 11, k).line([[192, -138], [218, -116]], 8, k).disc(219, -114, 12, k).line([[155, -190], [155, -214]], 8, k).line([[148, -66], [96, -56]], 8, k).disc(94, -56, 11, k).line([[162, -66], [214, -56]], 8, k).disc(215, -56, 11, k).line([[90, -112], [94, -60]], 6, k).line([[220, -110], [215, -60]], 6, k);
  /* Downtown: a promenade round the lake and a skirt of slabs round every tower */ const w = s(90); P.ring(345, -120, 54, 10, w).rect(345, -190, 44, 26, w, 0, 6).line([[345, -178], [345, -172]], 14, w).disc(345, -62, 12, w).line([[345, -66], [345, -10]], 9, w).line([[392, -120], [431, -120]], 7, w).line([[298, -120], [259, -120]], 7, w).line([[345, -200], [345, -230]], 9, w).rect(284, -62, 34, 18, w, -2.2, 4);
  L.lots.forEach(o => { if (o.type === 'tower') P.rect(o.x, o.z, o.w + 9, o.d + 9, s(230), 0, 3); });
  /* The convention */ const v = s(130); P.disc(345, 292, 31, v).rect(345, 312, 150, 22, v, 0, 6).line([[345, 262], [345, 250]], 18, v).line([[294, 306], [270, 262], [268, 251]], 5, v).line([[396, 306], [420, 262], [422, 251]], 5, v);
  /* Coast */ P.line([[494, -226], [494, 232]], 4.4, w).line([[494, 60], [523, 60]], 9, w).line([[447, 60], [494, 60]], 5, w).line([[449, 170], [500, 170]], 4, w).disc(500, 170, 9, w);
  /* Launch island */ P.disc(652, -276, 22, s(230)).rect(618, -300, 26, 18, s(230), 0.4, 2);
  /* Gator dock, citrus stand, bandshell */ P.line([[-470, 266], [-470, 251]], 4, s(230));
};
const lotsAll = (P, col) => {
  P.rect(-294, -232, 36, 46, col, 0, 4).rect(-294, -205, 9, 40, col, 0.72);                                                     /* campus car park */
  P.rect(-50, -56, 74, 66, col, 0, 9).rect(-74, -16, 11, 22, col).rect(-26, -16, 11, 22, col);                                   /* drive-thru */
  P.rect(178, 122, 66, 58, col, 0, 5).rect(224, 134, 44, 8, col).rect(106, 134, 80, 7, col);                                       /* the bootcamp's car park, for now */
  P.rect(-470, 20, 104, 16, col, 0, 3).rect(-470, 56, 112, 74, col, 0, 5).rect(-430, 12, 10, 14, col);                           /* data center yard */
  P.rect(484, -40, 30, 50, col, 0, 4).rect(459, -40, 26, 9, col).rect(470, 60, 22, 24, col, 0, 3).rect(452, 60, 14, 8, col);     /* motel, pier */
  P.rect(345, 334, 160, 6, col).rect(-470, 262, 30, 16, col, 0, 3).rect(-470, 250, 9, 10, col);
  P.curve([576, -240], [614, -238], [640, -268], 13, col);
  L.estates.streets.forEach(q => { const r = q.z === 206 ? [[-374, -294], [-246, -166]] : q.z === 42 ? [[-332, -166]] : [[-374, -166]]; r.forEach(([a, b]) => { P.line([[a, q.z], [b, q.z]], 7.4, col); if (a > -370) P.disc(a, q.z, 7.4, col); if (b < -170) P.disc(b, q.z, 7.4, col); }); });
  L.lots.forEach(o => { if (o.type === 'tower' || o.type === 'house') return; const f = [Math.sin(o.ry), Math.cos(o.ry)], sd = [Math.cos(o.ry), -Math.sin(o.ry)], mid = o.d / 2 + 2.6;
    P.rect(o.x + f[0] * mid, o.z + f[1] * mid, o.w + 7, 6.4, col, o.ry, 1.5); if (o.type !== 'church') P.rect(o.x + sd[0] * (o.w / 2 + 2.6), o.z + sd[1] * (o.w / 2 + 2.6), 6.4, o.d + 10, col, o.ry, 1.5); });
};
/* Where the real buildings are, for a soft shade at their feet. */
const shadeAll = (P) => { const c = 'rgba(0,0,255,0.6)';
  L.lots.forEach(o => { if (!o.gone) P.blur(o.type === 'tower' ? 8 : 4).rect(o.x, o.z, o.w, o.d, c, o.ry); });
  ['library', 'cs', 'humanities', 'union', 'drive', 'datacenter', 'motel', 'convention', 'bandshell', 'gator'].forEach(k => { const s = S[k]; P.blur(6).rect(s.x, s.z, s.w, s.d, c, s.ry); });
  P.blur(7).rect(-200, 120, 560, 13, 'rgba(0,0,255,0.35)').rect(320, 120, 190, 13, 'rgba(0,0,255,0.35)').disc(155, -150, 20, c).disc(-428, -180, 6, 'rgba(0,0,255,0.4)'); P.blur(0); };
let planA, planD, planS; /* soft ground, dirt + paving style + shade, sharp edges */
const makePlan = () => {
  planA = paintPlan(2, P => { const c = P.c;
    /* lawns */ P.blur(2.5).disc(-380, -240, 113, RED).ring(-380, -240, 132, 9, RED).rect(-214, -312, 136, 128, RED, 0, 14).rect(155, -124, 172, 204, RED, 0, 10).rect(345, -120, 172, 216, RED).rect(345, 330, 180, 130, RED, 0, 20).rect(-270, 60, 200, 74, RED).rect(-270, 186, 200, 74, RED).rect(640, -268, 60, 60, 'rgb(90,0,0)', 0, 20); P.blur(0);
    /* sand */ const g = c.createLinearGradient(486, 0, 505, 0); g.addColorStop(0, 'rgba(0,255,0,0)'); g.addColorStop(1, GREEN); c.fillStyle = g; c.fillRect(486, -500, 300, 1100); P.blur(2.5).ring(-205, -322, 28, 1, 'rgb(0,60,0)').blur(0); P.soft(6, 184, 13, 21, 'rgb(0,150,0)');
    /* mud: the swamp and the banks of the ponds */ const g2 = c.createLinearGradient(0, 284, 0, 304); g2.addColorStop(0, 'rgba(0,0,255,0)'); g2.addColorStop(1, BLUE); c.save(); c.beginPath(); c.rect(-700, 280, 296, 220); c.clip(); c.fillStyle = g2; c.fillRect(-700, 284, 300, 220); c.restore(); const g3 = c.createLinearGradient(-404, 0, -384, 0); g3.addColorStop(0, BLUE); g3.addColorStop(1, 'rgba(0,0,255,0)'); c.fillStyle = g3; c.fillRect(-404.4, 298, 20.4, 200);
    L.waters.forEach(w => { if (w.id !== 'lake' && w.id !== 'moat') P.soft(w.x, w.z, w.r - 1, w.r + 4.5, BLUE); }); });
  planD = paintPlan(2, P => { P.blur(2);
    /* bare dirt and gravel */ P.rect(-200, 120, 690, 15, 'rgb(170,0,0)').rect(325, 120, 220, 15, 'rgb(170,0,0)').line([[-568.5, 0], [-568.5, 240]], 4, 'rgb(200,0,0)').line([[-551.5, 10], [-551.5, 240]], 4, 'rgb(200,0,0)');
    for (let i = 0; i < 9; i++) P.line([[-142, 31 + i * 6.8], [-2, 31 + i * 6.8]], 2.6, 'rgb(150,0,0)'); P.line([[-146, 28], [-146, 88]], 5, RED).line([[-146, 90], [2, 90], [2, 48], [54, 48]], 5, RED).disc(24, 48, 13, RED);
    P.rect(-470, 284, 40, 44, 'rgb(190,0,0)', 0, 8).line([[-470, 300], [-470, 318]], 5, RED);
    /* the haul road that winds up the landfill */ const hr = []; for (let i = 0; i <= 90; i++) { const k = i / 90, a = PI * 1.5 - k * TAU * 1.6, r = lerp(98, 10, Math.pow(k, 0.85)); hr.push([-50 + Math.cos(a) * r, 354 + Math.sin(a) * r]); } P.line([[-50, 249], hr[0], ...hr], 6, RED); P.disc(-50, 354, 13, 'rgb(150,0,0)').rect(-50, 258, 60, 14, RED, 0, 4).line([[-428, -180], [-428, -181]], 19, 'rgb(150,0,0)');
    /* a trodden path from the end of the garden's street to the plaza */ P.line([[194.5, 295], [201, 291.6], [208, 286.6], [217, 283], [238, 281.2], [258, 283.4], [283, 283]], 2.3, 'rgb(205,0,0)');
    shadeAll(P); /* styles are painted wider than the paving, so the pattern never runs out at the edge */ P.c.globalCompositeOperation = 'lighten'; paveAll(penFor(P.c, 3), null); });
  planS = paintPlan(1, P => { coverAll(P, RED); paveAll(P, GREEN); lotsAll(P, BLUE); });
  const A = planA.d, D = planD.d, Q = planS.d, hw = MW / 2, hh = MH / 2, one = new Uint8Array(hw * hh * 4), two = new Uint8Array(MW * MH * 4), sw = MW / 4, sh = new Uint8Array(sw * MH / 4 * 4);
  for (let i = 0; i < one.length; i += 4) { one[i] = A[i]; one[i + 1] = A[i + 1]; one[i + 2] = A[i + 2]; one[i + 3] = D[i]; }
  for (let y = 0, o = 0; y < MH; y++) for (let x = 0; x < MW; x++, o += 4) { two[o] = Q[o]; two[o + 1] = Q[o + 1]; two[o + 2] = Q[o + 2]; two[o + 3] = D[((y >> 1) * hw + (x >> 1)) * 4 + 1]; }
  /* The car park of the office that made way for the garden's lane is left out of the picture. `planS` still remembers it, because the old trees were dealt out round it. */
  L.lots.forEach(l => { if (!l.gone) return; for (let z = l.z - l.d / 2 - 5.2; z < l.z + l.d / 2 + 9; z += 0.4 / PPM) for (let x = l.x - l.w / 2 - 7; x < l.x + l.w / 2 + 4.4; x += 0.4 / PPM) two[(Math.floor((z - MZ0) * PPM) * MW + Math.floor((x - MX0) * PPM)) * 4 + 2] = 0; });
  for (let y = 0; y < MH / 4; y++) for (let x = 0; x < sw; x++) sh[(y * sw + x) * 4] = D[(y * 2 * hw + x * 2) * 4 + 2];
  G.tex.one = texOf(one, hw, hh); G.tex.two = texOf(two, MW, MH); G.tex.shade = texOf(sh, sw, MH / 4);
  G.uni.uM1.value = G.tex.one; G.uni.uM2.value = G.tex.two; G.uni.uM3.value = G.tex.shade;
};
const planAt = (p, ch, x, z) => { if (!p) return 0; const i = Math.floor((x - MX0) * p.q), j = Math.floor((z - MZ0) * p.q); return i >= 0 && j >= 0 && i < p.w && j < p.h ? p.d[(j * p.w + i) * 4 + ch] : 0; };

/* ================= 5a. the road plan (needed early: the land is cut away under it) ================= */
const PAVE = 2.7, FIL = 7;                      /* pavement width, corner radius */
const YC = [-0.065, -0.018, 0, -0.018, -0.065]; /* the camber: middle, quarter and gutter heights */
const DIRS = { E: [1, 0], S: [0, 1], W: [-1, 0], N: [0, -1] };
const axis = []; /* straight roads on the ground: {id, along:'x'|'z', c, a, b, hw} */
L.roads.forEach(r => { if (r.id === 'ring' || r.id === 'causeway') return; const [p, q] = r.pts, ax = p[1] === q[1]; axis.push({ id: r.id, along: ax ? 'x' : 'z', c: ax ? p[1] : p[0], a: ax ? p[0] : p[1], b: ax ? q[0] : q[1], hw: r.w / 2, deck: !!r.deck, rural: r.id === 'swamp' }); });
const RING = { x: -380, z: -240, r: 118, hw: 6 }, RO = RING.r + RING.hw, FR = 9;
const ringOff = (hw) => Math.sqrt((RO + FR) ** 2 - (hw + FR) ** 2); /* where a straight road's edge leaves the ring's fillet */
const nodes = []; const segs = [];
const planRoads = () => {
  L.crossings.forEach(([x, z]) => { if ((x === -262 && z === -240) || (x === -380 && z === -122)) return; const arms = [];
    axis.forEach(r => { const on = r.along === 'x' ? Math.abs(z - r.c) < 1 && x > r.a - 6 && x < r.b + 6 : Math.abs(x - r.c) < 1 && z > r.a - 6 && z < r.b + 6; if (!on) return; const p = r.along === 'x' ? x : z; if (p < r.b - 6) arms.push({ d: r.along === 'x' ? 'E' : 'S', r }); if (p > r.a + 6) arms.push({ d: r.along === 'x' ? 'W' : 'N', r }); });
    const ord = 'ESWN'; arms.sort((p, q) => ord.indexOf(p.d) - ord.indexOf(q.d)); const n = arms.length;
    arms.forEach((a, i) => { a.v = DIRS[a.d]; a.ext = 1.5; [arms[(i + 1) % n], arms[(i + n - 1) % n]].forEach(o => { const diff = (ord.indexOf(o.d) - ord.indexOf(a.d) + 4) % 4; if (diff === 1 || diff === 3) a.ext = Math.max(a.ext, o.r.hw + FIL); }); });
    nodes.push({ x, z, arms }); });
  axis.forEach(r => { const on = nodes.filter(n => n.arms.some(a => a.r === r)).map(n => ({ p: r.along === 'x' ? n.x : n.z, n })).sort((p, q) => p.p - q.p); let from = r.a, open = 0;
    if (r.id === 'semicolon') { from = RING.x + ringOff(r.hw); open = 1; } if (r.id === 'merge') { from = RING.z + ringOff(r.hw); open = 1; }
    const extOf = (n, neg) => n.arms.find(a => a.r === r && (neg ? a.d === 'W' || a.d === 'N' : a.d === 'E' || a.d === 'S')); let a0 = from, eA = open;
    on.forEach(o => { const back = extOf(o.n, true), fwd = extOf(o.n, false); if (back && o.p - back.ext > a0 + 1) segs.push({ r, a: a0, b: o.p - back.ext, eA, eB: 1 }); if (fwd) { a0 = o.p + fwd.ext; eA = 1; } else a0 = 1e9; });
    const end = r.id === 'plaza' ? 263 : r.b; if (a0 < end - 1) segs.push({ r, a: a0, b: end, eA, eB: 0 }); });
};
/* Height of the tarmac, a few centimetres below the pavements. */
const camber = (u, hw, endD) => { const t = clamp(Math.abs(u) / hw) * 2, y = t < 1 ? lerp(YC[2], YC[3], t) : lerp(YC[3], YC[4], t - 1); return lerp(-0.03, y, smooth(endD / 8)); };
const roadY = G.roadY = (x, z) => {
  for (const s of segs) { if (s.r.deck) continue; const p = s.r.along === 'x' ? x : z, u = (s.r.along === 'x' ? z : x) - s.r.c; if (p >= s.a && p <= s.b && Math.abs(u) <= s.r.hw) return camber(u, s.r.hw, Math.min(s.eA ? p - s.a : 99, s.eB ? s.b - p : 99)); }
  const u = Math.hypot(x - RING.x, z - RING.z) - RING.r; if (Math.abs(u) <= RING.hw) return camber(u, RING.hw, 99);
  for (const n of nodes) for (const a of n.arms) if (Math.max(Math.abs(x - n.x), Math.abs(z - n.z)) < a.ext && planAt(planS, 0, x, z) > 120 && SSM.roadDist(x, z, true) < 2) return -0.03;
  return 0;
};
const coverAll = (P, col) => { /* everything the road meshes will hide, a little undersized */
  P.ring(RING.x, RING.z, RING.r, (RING.hw + PAVE - 0.35) * 2, col);
  segs.forEach(s => { const w = (s.r.hw + (s.r.rural ? 1.2 : PAVE - 0.35)) * 2, m = (s.a + s.b) / 2, l = s.b - s.a + 0.6; if (s.r.deck) { if (s.r.id === 'i4w') P.rect(-520, 120, 56, 18.6, col); else P.rect(408, 120, 40, 18.6, col); return; } if (s.r.along === 'x') P.rect(m, s.r.c, l, w, col); else P.rect(s.r.c, m, w, l, col); });
  nodes.forEach(n => { const c = P.c; c.fillStyle = col; c.beginPath(); outlines(n, PAVE - 0.35).flat().forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill(); c.strokeStyle = col; c.lineWidth = 0.4; c.stroke(); });
  ringJoins().forEach(j => { const c = P.c; c.fillStyle = col; c.beginPath(); j.fill.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill(); c.lineJoin = 'round'; c.strokeStyle = col; c.lineWidth = (PAVE - 0.35) * 2; c.stroke(); });
};
/* Round the corner of a polyline with a true arc. */
const corner = (a, k, b, r, n = 9) => { const ux = a[0] - k[0], uz = a[1] - k[1], vx = b[0] - k[0], vz = b[1] - k[1], ul = Math.hypot(ux, uz), vl = Math.hypot(vx, vz), out = [a]; const S0 = [k[0] + ux / ul * r, k[1] + uz / ul * r], E0 = [k[0] + vx / vl * r, k[1] + vz / vl * r], C = [S0[0] + E0[0] - k[0], S0[1] + E0[1] - k[1]]; const a0 = Math.atan2(S0[1] - C[1], S0[0] - C[0]); let a1 = Math.atan2(E0[1] - C[1], E0[0] - C[0]); while (a1 - a0 > PI) a1 -= TAU; while (a1 - a0 < -PI) a1 += TAU; for (let i = 0; i <= n; i++) { const t = lerp(a0, a1, i / n); out.push([C[0] + Math.cos(t) * r, C[1] + Math.sin(t) * r]); } out.push(b); return out.filter((p, i) => !i || Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]) > 0.01); };
/* The kerb lines of a junction, one for each pair of neighbouring arms, pushed out by `off`. */
const outlines = (n, off = 0) => n.arms.map((a, i) => { const b = n.arms[(i + 1) % n.arms.length], ord = 'ESWN', diff = (ord.indexOf(b.d) - ord.indexOf(a.d) + 4) % 4, da = a.v, db = b.v, pa = [-da[1], da[0]], pb = [-db[1], db[0]], ha = a.r.hw + off, hb = b.r.hw + off;
  const A = [n.x + da[0] * a.ext + pa[0] * ha, n.z + da[1] * a.ext + pa[1] * ha], B = [n.x + db[0] * b.ext - pb[0] * hb, n.z + db[1] * b.ext - pb[1] * hb];
  if (diff === 2) return [A, B]; const t = diff === 1 ? hb : -hb, K = [n.x + da[0] * t + pa[0] * ha, n.z + da[1] * t + pa[1] * ha]; return corner(A, K, B, diff === 1 ? Math.max(0.5, FIL - off) : FIL + off); });
/* Where a straight road runs into the ring: two fillets and the tarmac between them. */
const ringJoins = () => { const mk = (hw, turn) => { const X = ringOff(hw), th = Math.atan2(hw + FR, X), arc = (sgn) => { const C = [X, sgn * (hw + FR)], pts = [], a0 = Math.atan2(-Math.sin(sgn * th), -Math.cos(sgn * th)), a1 = -sgn * PI / 2; let d = a1 - a0; while (d > PI) d -= TAU; while (d < -PI) d += TAU; for (let i = 0; i <= 10; i++) { const t = a0 + d * i / 10; pts.push([C[0] + Math.cos(t) * FR, C[1] + Math.sin(t) * FR]); } return pts; };
    const up = arc(1), dn = arc(-1), rim = []; for (let i = 0; i <= 8; i++) { const t = lerp(-th, th, i / 8); rim.push([Math.cos(t) * RO, Math.sin(t) * RO]); } const R = (p) => turn ? [RING.x - p[1], RING.z + p[0]] : [RING.x + p[0], RING.z + p[1]];
    return { th, X, up: up.map(R), dn: dn.map(R), rim: rim.map(R), fill: [...rim, ...up.slice(1), ...dn.slice().reverse().slice(0, -1)].map(R) }; }; return [mk(8, false), mk(6, true)]; };

/* ================= 3. surfaces ================= */
G.tex = {}; G.uni = { uN: { value: null }, uGr: { value: null }, uM1: { value: null }, uM2: { value: null }, uM3: { value: null }, uMR: { value: new T.Vector4(MX0, MZ0, 1 / MSX, 1 / MSZ) }, uSk: { value: new T.Vector4(S.sinkhole.x, S.sinkhole.z, S.sinkhole.r, 0) } };
const COMMON = `
uniform sampler2D uN,uGr;
float gR; vec3 gW; float gPud;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
/* A painted line of half-width w at c, seen with pixels e wide: stays crisp close up and fades, not flickers, far off. */
float ln(float x,float c,float w,float e){float W=max(w,e*0.5);return clamp((W-abs(x-c))/e+0.5,0.0,1.0)*(w/W);}
float band(float x,float a,float b,float e){return ln(x,(a+b)*0.5,(b-a)*0.5,e);}
/* Tarmac: aggregate, bleaching, crack-seal snakes. */
vec3 tarmac(vec2 P,vec4 nA,vec4 nB,float fN,float fM){
  vec4 a1=texture2D(uN,P*2.3),a2=texture2D(uN,P.yx*0.085+0.31+(nB.rg-0.5)*0.03),a3=texture2D(uN,vec2(P.x*0.021-P.y*0.008,P.y*0.021+P.x*0.008)+0.7);
  vec3 c=mix(${lin('#4a4a50')},${lin('#74716b')},smoothstep(0.2,0.95,nA.r*0.8+nB.r*0.2));
  c*=0.89+0.22*nB.g; { vec4 a4=texture2D(uN,P*4.1+0.37); c*=mix(1.0,0.74+0.24*a4.a+0.30*a1.g+0.30*step(0.90,a4.a)*step(0.2,a4.b),fN*0.9); }
  float alli=smoothstep(0.62,0.74,texture2D(uN,P*0.0093+0.4).r); c*=1.0-0.42*fM*alli*(1.0-smoothstep(0.015,0.075,a2.b))*smoothstep(0.42,0.62,nB.g*0.5+nA.g*0.5);
  float sn=abs(fract(a3.r*1.5+dot(P,vec2(0.041,0.027)))-0.5)+0.003*(a1.g-0.5); float seal=(1.0-smoothstep(0.0028,0.0050,sn))*smoothstep(0.42,0.56,nA.g); c=mix(c,${lin('#1f2026')},seal*0.8*fM); gR=mix(0.93,0.55,seal*fM);
  gW+=vec3(a1.g-0.5,0.0,nB.g-0.5)*0.22*fN; return c; }
vec3 concreteTone(vec2 P,vec4 nA,vec4 nB){ vec3 c=mix(${lin('#b9b2a2')},${lin('#d8d0bd')},nA.r*0.5+nB.r*0.5); c*=0.86+0.26*nB.g; gR=0.9; return c; }
`;
/* Common plumbing: replaces colour, roughness and normal in the standard material. */
const surface = (key, head, colour, o = {}) => {
  const m = new T.MeshStandardMaterial({ roughness: 0.9, metalness: 0, vertexColors: !!o.vc, envMapIntensity: 0.9 }); m.name = key; if (o.offset) { m.polygonOffset = true; m.polygonOffsetFactor = -o.offset; m.polygonOffsetUnits = -o.offset * 4; }
  SSM.patchMaterial(m, { key: 'ground-' + key + (LOW ? 'L' : ''), wet: false, head: (o.varyF || '') + COMMON + head, color: `gR=0.9; gW=vec3(0.0); gPud=0.0; vec2 P=vWPos.xz; vec3 eyeV=cameraPosition-vWPos; float D=length(eyeV); float ndv=clamp(dot(eyeV/D,normalize(vWNor)),0.0,1.0); float fN=1.0-smoothstep(9.0,48.0,D),fM=1.0-smoothstep(60.0,320.0,D);\n` + colour,
    extra: (sh) => { Object.assign(sh.uniforms, G.uni, o.uni || {});
      if (o.varyV) sh.vertexShader = o.varyV + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + o.vert);
      sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        { float up=clamp(vWNor.y,0.0,1.0),w=uWet*(0.3+0.7*up); diffuseColor.rgb*=1.0-0.36*w; roughnessFactor=mix(gR,min(gR,0.34),w*0.8); roughnessFactor=mix(roughnessFactor,0.04,gPud); diffuseColor.rgb*=1.0-0.35*gPud; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 wn=normalize(vWNor)+gW*(1.0-gPud); normal=normalize((viewMatrix*vec4(normalize(wn),0.0)).xyz); }`); if (o.more) o.more(sh); } });
  G.mats[key] = m; return m;
};

const LAND = `
{ vec2 muv=(P-uMR.xy)*uMR.zw; vec4 m2=D<140.0?cubic(uM2,muv):texture2D(uM2,muv,0.55); float dS=length(P-uSk.xy);
  if(m2.r>0.5) discard;
  vec4 m1=texture2D(uM1,muv); float sh=texture2D(uM3,muv).r;
  vec4 nA=texture2D(uN,P*0.0121+0.13),nB=texture2D(uN,P*0.083),nC=texture2D(uN,P*0.57),nD=texture2D(uN,P*1.9+0.2);
  vec4 g1=texture2D(uGr,P*0.47),g2=texture2D(uGr,mat2(0.8,0.6,-0.6,0.8)*P*0.19);
  vec2 fw=fwidth(P); float e=max(max(fw.x,fw.y),0.004);
  float ragged=(nB.r-0.5)*0.55+(nC.g-0.5)*0.35;
  float lawn=smoothstep(0.35,0.62,m1.r+ragged*0.25),sand=smoothstep(0.38,0.62,m1.g+ragged*0.8),mud=smoothstep(0.36,0.64,m1.b+ragged*0.7),dirt=smoothstep(0.46,0.6,m1.a+ragged*0.75);
  /* grass: dry Florida pasture, or a lawn somebody is paid to mow */
  float hgt=mix(g2.r,g1.r,0.62); vec2 bl=mix(g2.ba,g1.ba,0.62)-0.5; float big=smoothstep(0.28,0.72,nA.r);
  vec3 dryC=mix(${lin('#b9ae58')},${lin('#8ea440')},smoothstep(0.05,0.8,big*0.55+nB.r*0.5)); dryC=mix(dryC,${lin('#6f9434')},smoothstep(0.55,0.85,texture2D(uN,P*0.0047).r)*0.8);
  float st=dot(P,vec2(0.829,0.559))/2.6,sf=fract(st),se=fwidth(st); float stripe=smoothstep(0.0,0.04+se,sf)*(1.0-smoothstep(0.5,0.54+se,sf)); stripe=mix(stripe,0.5,smoothstep(0.25,0.9,se));
  vec3 lushC=mix(${lin('#4f9a2c')},${lin('#86c043')},stripe*0.62+0.38*big); lushC=mix(lushC,${lin('#b7c24a')},smoothstep(0.66,0.9,nB.r)*0.35);
  vec3 c=mix(dryC,lushC,lawn);
  c*=mix(vec3(0.42,0.46,0.40),vec3(1.42,1.38,1.22),clamp(hgt*1.25,0.0,1.0)); c*=0.90+0.22*g1.g; c=mix(c,c*vec3(1.18,1.05,0.7),(1.0-lawn)*smoothstep(0.6,0.9,g2.g)*0.6);
  /* seen low, grass shows its lit tips */ c*=1.0+0.42*pow(1.0-ndv,3.0)*(1.0-uWet*0.6);
  gR=0.94; gW=vec3(bl.x,0.0,bl.y)*(0.3+1.5*fN);
  /* clover and dandelions, close to */ float fl=step(0.955,nD.a)*smoothstep(0.22,0.4,nD.b)*fN*smoothstep(0.52,0.66,nB.g+0.3*(nA.g-0.5)); c=mix(c,mix(${lin('#fff6d8')},${lin('#ffd23f')},step(0.98,nD.a)),fl*0.9);
  /* bare sandy dirt */ if(dirt>0.001){ vec3 d=mix(${lin('#a98c66')},${lin('#d6c19a')},nB.r*0.7+nA.g*0.3); d*=0.78+0.44*nC.g; d*=mix(1.0,0.72+0.4*nD.a+0.3*nD.g,fN*0.8); float r2=smoothstep(0.35,0.7,hgt)*(1.0-dirt)*2.0; c=mix(c,d,clamp(dirt-r2*0.5,0.0,1.0)); gW=mix(gW,vec3(nD.g-0.5,0.0,nC.g-0.5)*0.6*fN,dirt); }
  /* sand, wet where the last wave reached */ if(sand>0.001){ float rph=P.x*8.5+nB.r*11.0+P.y*1.1+nA.g*9.0,rp=sin(rph); vec3 s=mix(${lin('#e6cd97')},${lin('#fbedc8')},nA.r*0.5+nB.g*0.5); s*=0.93+0.12*nC.g+0.05*rp*fN; s=mix(s,nD.a>0.985?${lin('#ff9f86')}:${lin('#fffaf0')},step(0.972,nD.a)*step(0.28,nD.b)*fN*step(0.5,nB.g));
    float lap=-0.27+0.05*sin(uTime*0.55+P.y*0.05)+0.02*sin(uTime*0.9+P.y*0.17); float wetS=1.0-smoothstep(lap,lap+0.05+0.03*nB.r,vWPos.y); s*=mix(1.0,0.56,wetS); c=mix(c,s,sand); gR=mix(gR,mix(0.95,0.22,wetS),sand); gW=mix(gW,vec3(cos(rph)*0.085+(nC.g-0.5)*0.3,0.0,(nD.g-0.5)*0.25)*fN*(1.0-wetS),sand); }
  /* swamp mud with moss on the high spots */ if(mud>0.001){ float hi=smoothstep(-0.10,0.45,vWPos.y+(nB.r-0.5)*0.9); vec3 m=mix(${lin('#3a3122')},${lin('#5d4c31')},nB.r); vec3 ms=mix(${lin('#4d6b2a')},${lin('#8ea33c')},hgt)*(0.7+0.6*hgt); m=mix(m,ms,hi*0.9); m*=0.8+0.4*nC.g; c=mix(c,m,mud); gR=mix(gR,mix(0.58,0.95,hi),mud); gW=mix(gW,mix(vec3(nB.r-0.5,0.0,nA.g-0.5)*0.35+gW*0.10,gW,hi),mud); }
  /* Slop Mountain: a landfill of confetti */ float sd=length(P-vec2(${num(S.slop.x)},${num(S.slop.z)})); float slop=(1.0-smoothstep(${num(S.slop.r - 12)},${num(S.slop.r + 3)},sd+ragged*26.0))*(1.0-dirt*0.92);
  if(slop>0.001){ /* three sizes of scrap: a few big sheets, lots of middling ones, crumbs between */
    vec2 q1=P+(nB.rg-0.5)*0.5; vec4 s1=texture2D(uN,q1*0.047),s2=texture2D(uN,mat2(0.6,0.8,-0.8,0.6)*q1*0.12),s3=texture2D(uN,mat2(0.8,-0.6,0.6,0.8)*q1*0.36); vec2 pk=s1.a>0.72?s1.ab:s2.a>0.38?s2.ab:s3.ab; float pick=fract(pk.x*7.31),pb=pk.y; float dark=s1.a>0.72?0.16:s2.a>0.38?0.24:0.40;
    vec3 pc=pick<0.15?${lin('#ff4fa0')}:pick<0.29?${lin('#1fc0d4')}:pick<0.43?${lin('#ffd21f')}:pick<0.55?${lin('#8a5cf0')}:pick<0.68?${lin('#b9ee3a')}:pick<0.88?${lin('#fff6ea')}:${lin('#ff7a1a')};
    /* the white ones are covered in confident grey text */ float tx=step(0.68,pick)*step(pick,0.88); vec2 tq=mat2(0.94,0.34,-0.34,0.94)*P; float ty=fract(tq.y*9.0); pc=mix(pc,${lin('#8d93a3')},tx*step(0.35,ty)*step(ty,0.72)*step(0.32,texture2D(uN,vec2(tq.x*0.6,floor(tq.y*9.0)*0.137)).g)*(1.0-smoothstep(0.02,0.07,e))*step(0.18,pb));
    vec3 av=mix(${lin('#d98aa8')},${lin('#8fb7c9')},smoothstep(0.3,0.7,nA.g)); av=mix(av,${lin('#d8c25a')},smoothstep(0.5,0.8,nB.r)*0.6); float fz=s1.a>0.72?smoothstep(0.12,0.42,e):s2.a>0.38?smoothstep(0.045,0.17,e):smoothstep(0.010,0.045,e);
    /* far away the scraps melt into drifts of colour */ vec4 s4=texture2D(uN,P*0.017+(nB.rg-0.5)*0.06); vec3 dr=s4.a<0.22?${lin('#ff5fa8')}:s4.a<0.42?${lin('#3cc4d4')}:s4.a<0.6?${lin('#ffd84a')}:s4.a<0.78?${lin('#9a74ee')}:${lin('#ff9447')}; av=mix(av,dr,0.62*smoothstep(0.04,0.22,s4.b)); av*=0.72+0.56*smoothstep(0.25,0.8,s2.g*0.5+nB.g*0.5); pc=mix(pc,av,max(fz,0.10)); pc*=mix(1.0,mix(0.16,1.0,smoothstep(dark*0.35,dark,pb)),1.0-fz); pc*=0.80+0.4*nC.g;
    float soil=smoothstep(0.52,0.66,nA.r*0.45+nB.r*0.4+0.18*smoothstep(30.0,86.0,sd)); pc=mix(pc,mix(${lin('#7a6a4a')},${lin('#8fa23c')},hgt)*(0.6+0.7*hgt),soil*0.85); c=mix(c,pc,slop); /* each scrap leans its own way close up; far off that would only sparkle, so it fades */ gR=mix(gR,mix(mix(0.35,0.9,fract(pick*5.0)),0.78,fz),slop*(1.0-soil)); gW=mix(gW,vec3(fract(pick*13.0)-0.5,0.0,fract(pick*29.0)-0.5)*0.9*fM*(1.0-fz),slop*(1.0-soil)); }
  /* paving */ float pv=clamp((m2.g-0.5)/max(fwidth(m2.g),0.02)+0.5,0.0,1.0);
  if(pv>0.001){ float s=m2.a; vec3 p=vec3(0.5); float j=0.0;
    if(s<0.22){ vec2 q=mat2(0.707,0.707,-0.707,0.707)*P*vec2(2.3,4.6); q.x+=0.5*mod(floor(q.y),2.0); vec2 f=fract(q),c2=floor(q); vec2 w=vec2(e*2.4,e*4.6); j=max(1.0-smoothstep(0.03,0.05+w.x,min(f.x,1.0-f.x)),1.0-smoothstep(0.06,0.09+w.y,min(f.y,1.0-f.y))); float h=h21(c2); p=mix(${lin('#a8482f')},${lin('#d98058')},h); p=mix(p,${lin('#8a4a4a')},step(0.86,h)); j*=1.0-smoothstep(0.3,1.2,e*5.0); }
    else if(s<0.43){ vec2 q=P/1.5; q.x+=0.5*mod(floor(q.y),2.0); vec2 f=fract(q),c2=floor(q); j=1.0-smoothstep(0.012,0.018+e*0.8,min(min(f.x,1.0-f.x),min(f.y,1.0-f.y))); float h=h21(c2+3.0); p=mix(${lin('#dccaa6')},${lin('#f3e6c9')},h); p=mix(p,${lin('#e9a583')},step(0.88,h)); p=mix(p,${lin('#86c4bd')},step(0.95,h)); j*=1.0-smoothstep(0.4,1.4,e*2.0); }
    else if(s<0.57){ vec2 q=P/3.0,f=fract(q),c2=floor(q); j=1.0-smoothstep(0.006,0.009+e*0.4,min(min(f.x,1.0-f.x),min(f.y,1.0-f.y))); float r=length(P-vec2(345.0,292.0)); float a=atan(P.y-292.0,P.x-345.0); p=mix(${lin('#f0e2c6')},${lin('#fdf3dd')},h21(c2)); float ray=smoothstep(0.0,0.02+e/r*2.0,abs(fract(a*${num(16 / TAU)})-0.5)-0.25); if(r<30.0&&r>9.0) p=mix(p,mix(${lin('#ff9b3d')},${lin('#ffc95e')},smoothstep(9.0,30.0,r)),(1.0-ray)*(1.0-smoothstep(24.0,24.0+e,r)*0.0)); p=mix(p,${lin('#138f96')},ln(r,9.0,0.5,e)+ln(r,26.0,0.35,e)+ln(r,30.0,0.6,e)); }
    else if(s<0.76){ /* fish-scale paving: rows of half discs, each row tucked under the last */ vec2 q=P/1.9; float r0=floor(q.y*2.0),of=0.5*mod(r0,2.0),cx=floor(q.x-of)+0.5+of; float d=length(q-vec2(cx,r0*0.5)); float inn=step(d,0.5); if(inn<0.5){ r0+=1.0; of=0.5*mod(r0,2.0); cx=floor(q.x-of)+0.5+of; } float id=h21(vec2(cx*2.0+7.0,r0*3.1)); float ee=e/1.9;
      p=id<0.28?${lin('#f58f73')}:id<0.55?${lin('#f9d488')}:id<0.76?${lin('#f7e8cd')}:${lin('#6fcdc4')}; p*=0.94+0.12*h21(vec2(r0,cx*5.0)); p=mix(p,p*1.12,inn*(1.0-smoothstep(0.32,0.34+ee,d))); j=ln(d,0.5,0.014,ee)+0.35*inn*ln(d,0.33,0.008,ee); p=mix(p,${lin('#eec4a0')},smoothstep(0.25,0.9,ee)); j*=1.0-smoothstep(0.3,1.0,ee); }
    else { vec2 q=P/2.6,f=fract(q),c2=floor(q); j=1.0-smoothstep(0.006,0.010+e*0.5,min(min(f.x,1.0-f.x),min(f.y,1.0-f.y))); p=concreteTone(P,nA,nB)*(0.9+0.14*h21(c2)); }
    p*=0.86+0.2*nB.g+0.12*nC.g; p*=1.0-0.18*smoothstep(0.55,0.8,nA.r+0.3*(nB.r-0.5)); p=mix(p,p*vec3(0.42,0.40,0.36),j*0.8); p=mix(p,c,j*smoothstep(0.55,0.75,nB.r)*0.55*fM);
    /* an edging course of pale stone */ float eg=1.0-smoothstep(0.66,0.70+0.05,m2.g); vec2 q2=fract(P*1.1); p=mix(p,${lin('#e9dcc0')}*(0.85+0.25*nB.g),eg*0.9);
    c=mix(c,p,pv); gR=mix(gR,mix(0.62,0.85,j),pv); gW=mix(gW,vec3(nC.g-0.5,0.0,nC.a-0.5)*0.14*fN,pv); }
  /* tarmac lots, with a concrete lip */ float lt=clamp((m2.b-0.5)/max(fwidth(m2.b),0.02)+0.5,0.0,1.0);
  if(lt>0.001){ vec3 g0=gW; gW=vec3(0.0); float r0=gR; vec3 a=tarmac(P,nA,nB,fN,fM); a*=1.12; float lip=1.0-smoothstep(0.68,0.76,m2.b); a=mix(a,concreteTone(P,nA,nB),lip); a=mix(a,a*0.55,smoothstep(0.72,0.9,nB.r)*0.35); c=mix(c,a,lt); gR=mix(r0,gR,lt); gW=mix(g0,gW,lt); gPud=max(gPud,lt*(1.0-lip)*smoothstep(0.52,0.60,nA.g*0.6+nB.r*0.4)*smoothstep(0.35,0.8,uWet)); }
  /* the sinkhole: cracks first, then a slice through Florida */
  if(dS<uSk.z+9.0&&uSk.w>0.0){ float R=uSk.z*(0.35+0.65*uSk.w); vec4 k1=texture2D(uN,P*0.021+0.17); float reach=1.0-smoothstep(R-2.0,R+2.0+6.0*uSk.w,dS); float cw=0.05+0.10*uSk.w; c=mix(c,${lin('#17130f')},reach*(1.0-smoothstep(cw*0.6,cw,k1.b+(nC.g-0.5)*0.05))*smoothstep(0.0,0.06,uSk.w));
    float wall=1.0-smoothstep(0.74,0.93,vWNor.y); if(vWPos.y<-0.1&&wall>0.0){ float an=atan(P.y-uSk.y,P.x-uSk.x); vec4 w1=texture2D(uN,vec2(an*1.9,vWPos.y*0.045)),w2=texture2D(uN,vec2(an*7.0,vWPos.y*0.16)),w3=texture2D(uN,vec2(an*5.0,vWPos.y*0.55)); float d=-vWPos.y+(w1.r-0.5)*2.8+(w2.r-0.5)*0.7+(w3.g-0.5)*0.12;
      vec3 q=${lin('#34363d')}; q=mix(q,${lin('#c2b08a')},smoothstep(0.35,0.42,-vWPos.y)); q=mix(q,${lin('#3c2a1c')},smoothstep(0.75,0.95,d)); q=mix(q,${lin('#efd9a2')},smoothstep(2.0,2.3,d)); q=mix(q,${lin('#d9722c')},smoothstep(4.3,4.6,d)); q=mix(q,${lin('#f0b24c')},smoothstep(6.4,6.6,d)); q=mix(q,${lin('#c2502f')},smoothstep(7.2,7.4,d)); q=mix(q,${lin('#f4ead0')},smoothstep(9.0,9.3,d)); q=mix(q,${lin('#b9c3a6')},smoothstep(12.4,12.7,d)); q=mix(q,${lin('#5f7f78')},smoothstep(14.6,15.0,d));
      q*=0.72+0.5*w2.g; q*=0.86+0.28*w3.g; q*=1.0-0.35*(1.0-smoothstep(0.02,0.12,w2.b))*fM; q*=0.94+0.07*sin(d*13.0+w1.r*5.0); c=mix(c,q,wall); gR=mix(gR,0.9,wall); gW=mix(gW,vec3(w2.r-0.5,(w3.r-0.5)*0.9,w2.g-0.5)*0.6,wall); }
    c*=mix(1.0,0.42,smoothstep(0.0,17.0,-vWPos.y)*0.75); }
  c*=1.0-0.42*smoothstep(0.02,0.75,sh)*(1.0-0.5*slop);
  diffuseColor.rgb=c; }`;

/* Roads carry their own coordinates: metres across, metres along, half-width, length. */
const ROADH = 'flat varying vec4 vK; varying vec4 vR;';
const ROAD = `
{ vec2 fw=fwidth(P); float e=max(max(fw.x,fw.y),0.004); float eu=max(fwidth(vR.x),0.004),ev=max(fwidth(vR.y),0.004);
  vec4 nA=texture2D(uN,P*0.0121+0.13),nB=texture2D(uN,P*0.083),nC=texture2D(uN,P*0.57);
  float u=vR.x,v=vR.y,hw=vR.z,len=vR.w; int kind=int(vK.x+0.5),lay=int(vK.y+0.5); vec3 c;
  if(kind<=1||kind==5){ c=tarmac(P,nA,nB,fN,fM); float paint=0.0; vec3 pc=${lin('#f4ecd8')}; float a=abs(u);
    if(kind!=1){
      /* tyre polish, oil, and rectangles where somebody dug it up and put it back */
      float lw=lay==2?hw*0.5:hw*0.72; float lc=lay==2?abs(abs(u)-hw*0.5+0.35)-0.0:abs(a-hw*0.36); float lane=lay==2?abs(fract(a/(hw*0.5-0.35))-0.5)*(hw*0.5-0.35):lc; c*=1.0-0.13*(1.0-smoothstep(0.0,0.55,abs(lane-0.8)))*(0.6+0.8*nB.r); c*=1.0-0.22*(1.0-smoothstep(0.1,0.55,lane))*smoothstep(0.35,0.75,nB.r)*(0.5+0.5*nA.g);
      vec2 pq=vec2(floor((u+hw)/3.4),floor(v/11.0+0.37*floor((u+hw)/3.4))); float h=h21(pq+vK.w*7.1); if(h>0.86&&len>30.0){ vec2 pf=vec2(fract((u+hw)/3.4)*3.4,fract(v/11.0+0.37*pq.x)*11.0); float w2=1.0+1.1*h21(pq+2.0),l2=1.6+4.0*h21(pq+5.0); vec2 dd=vec2(abs(pf.x-1.7)-w2,abs(pf.y-5.5)-l2); float md=max(dd.x,dd.y)+(nC.g-0.5)*0.05; float in1=clamp(-md/e+0.5,0.0,1.0); vec3 nw=h>0.94?${lin('#303036')}:c*0.72; c=mix(c,nw*(0.8+0.45*nC.g),in1*0.85); c=mix(c,${lin('#1b1c21')},ln(md,-0.02,0.05,e)*0.85*fM); }
      float d0=v,d1=len-v; bool sA=vK.z>0.5,sB=mod(vK.z,1.0)<0.0; float endA=vK.z==1.0||vK.z==3.0?d0:999.0,endB=vK.z>=2.0?d1:999.0; float de=min(endA,endB);
      float wear=smoothstep(0.20,0.54,nB.r*0.55+nC.g*0.5+0.12*smoothstep(0.3,0.7,nA.g)); wear=mix(wear,0.85,1.0-fM); float faded=0.55+0.45*smoothstep(0.38,0.62,nA.r);
      float mid=step(5.4,de);
      if(lay==4){ /* the ring: one way, forever */ paint=ln(u,0.0,0.07,eu)*band(mod(v,7.0),0.0,3.2,ev)*0.95; paint+=ln(a,hw-0.55,0.07,eu); }
      else if(lay==3){ paint=0.0; float yl=ln(u,0.0,0.07,eu)*band(mod(v,9.0),0.0,4.0,ev)*mid; c=mix(c,${lin('#ffc02e')},yl*wear*faded*0.8); paint=ln(a,hw-0.45,0.05,eu)*0.5; }
      else { float yl=(ln(u,-0.17,0.065,eu)+ln(u,0.17,0.065,eu))*mid; c=mix(c,${lin('#ffb820')}*1.05,yl*mix(wear,1.0,0.35)*mix(faded,1.0,0.4));
        float bike=lay==2?hw-1.15:hw-1.75; paint+=ln(a,bike,0.06,eu)*mid; if(lay==2){ float solid=step(de,24.0); paint+=ln(a,bike*0.5+0.1,0.055,eu)*max(solid,band(mod(v,9.0),0.0,3.0,ev))*mid; }
        /* green cycle lane on the run-up to a junction */ if(kind==0){ float gr=clamp((a-bike-0.1)/eu,0.0,1.0)*step(5.4,de)*step(de,17.0)*(1.0-clamp((a-hw+0.35)/eu,0.0,1.0)); c=mix(c,${lin('#1fa071')}*(0.75+0.5*nB.g),gr*mix(wear,1.0,0.3)*0.85); } }
      /* zebra and stop bar */ float side=endA<endB?-u:u; if(de<900.0){ float zeb=band(de,0.7,3.7,ev)*clamp((0.27-abs(fract(u/1.12+0.5)-0.5))/(eu/1.12)+0.5,0.0,1.0)*step(a,hw-0.35); zeb=mix(zeb,band(de,0.7,3.7,ev)*0.52*step(a,hw-0.35),smoothstep(0.4,1.0,eu)); vec3 zc=pc; if(vK.w>0.5&&vK.w<1.5){ float zi=mod(floor(u/1.12+0.5),6.0); zc=zi<0.5?${lin('#ff5d5d')}:zi<1.5?${lin('#ff9b3d')}:zi<2.5?${lin('#ffd23f')}:zi<3.5?${lin('#59c45a')}:zi<4.5?${lin('#35bfd0')}:${lin('#9a77ee')}; }
        pc=mix(pc,zc,step(de,4.2)); paint=max(paint,zeb); paint=max(paint,band(de,4.75,5.25,ev)*step(0.22,side)*step(side,hw-0.4)); }
      c=mix(c,pc,clamp(paint,0.0,1.0)*wear*faded); gR=mix(gR,0.6,clamp(paint,0.0,1.0)*wear);
      if(kind==5){ float jt=abs(fract(v/${num(26)}+0.5)-0.5)*${num(26)}; c=mix(c,${lin('#8d8a84')},(1.0-smoothstep(0.10,0.16,jt))*0.9); c=mix(c,${lin('#0d0d10')},1.0-smoothstep(0.03,0.05,jt)); }
    } else { c*=0.93+0.1*nB.r; }
    if(kind!=5&&hw>0.0){ float gut=smoothstep(hw-0.75,hw,a)*step(kind==1?9.0:0.0,1.0); c=mix(c,${lin('#8b7a5e')},gut*0.4*smoothstep(0.3,0.7,nB.g+nB.r*0.3)); }
    gPud=smoothstep(0.50,0.62,nA.g*0.45+nB.r*0.45+0.10*nC.g+(kind==1?0.03:0.10*smoothstep(hw-2.6,hw,a)))*smoothstep(0.3,0.85,uWet);
  } else if(kind==4){ /* gravel shoulder */ vec4 gv=texture2D(uN,P*2.3); c=mix(${lin('#94826a')},${lin('#cbb994')},nB.r)*(0.72+0.34*nC.g+0.36*mix(0.5,gv.a,fN))*mix(1.0,0.72+0.28*smoothstep(0.0,0.2,gv.b),fN); gW=vec3(gv.g-0.5,0.0,nC.g-0.5)*0.7*fN; gR=0.95; }
  else { c=concreteTone(P,nA,nB); if(kind==2){ float jv=abs(fract(v/1.55)-0.5)*1.55,h=h21(vec2(floor(v/1.55+0.5),vK.w)); c*=0.90+0.16*h; float jj=ln(abs(fract(v/1.55+0.5)-0.5)*1.55,0.0,0.018,ev); float ju=0.0; c*=1.0-0.55*(jj)*fM; c=mix(c,${lin('#6f8f35')},jj*smoothstep(0.55,0.75,nB.r)*0.8*fN); { vec4 gm=texture2D(uN,P*1.3); c=mix(c,c*0.7,step(0.965,gm.a)*smoothstep(0.3,0.45,gm.b)*0.6*fN); c*=mix(1.0,0.93+0.14*gm.g,fN); } c*=1.0-0.16*smoothstep(0.55,0.85,nA.r*0.6+nB.r*0.4); if(h>0.9) c*=vec3(0.86,0.84,0.80); }
    else { /* kerb: some painted, mostly not */ float jv=ln(abs(fract(v/3.0+0.5)-0.5)*3.0,0.0,0.012,ev); c*=1.04; if(vK.z>0.5){ vec3 kc=vK.z>1.5?${lin('#e4483c')}:${lin('#ffc21f')}; c=mix(c,kc,smoothstep(0.22,0.42,nB.r*0.5+nC.g*0.5)*0.92); } c*=1.0-0.5*jv*fM; c=mix(c,${lin('#4a443a')},(1.0-smoothstep(-0.07,0.005,vWPos.y))*0.5); } gW=vec3(nC.g-0.5,0.0,nB.g-0.5)*0.12*fN; }
  diffuseColor.rgb=c; }`;

/* Concrete for bridges: board marks, streaks from the joints, and vertex colours on top. Any Builder can use it as mat 'concrete'. */
const CONC = `{ vec4 nA=texture2D(uN,vec2(P.x+P.y,vWPos.y)*0.021),nB=texture2D(uN,vec2(P.x+P.y,vWPos.y)*0.11); vec4 nS=texture2D(uN,vec2((P.x+P.y)*0.21,vWPos.y*0.012)); float side=1.0-abs(vWNor.y); float e=max(fwidth(vWPos.y),0.003);
  vec3 c=diffuseColor.rgb*(0.80+0.24*nA.r+0.18*nB.g); c*=1.0-0.30*side*smoothstep(0.5,0.85,nS.r); float bd=ln(abs(fract(vWPos.y/1.2)-0.5)*1.2,0.5,0.02,e)*0.0+ln(abs(fract(vWPos.y/1.2+0.5)-0.5)*1.2,0.0,0.012,e); c*=1.0-0.30*side*bd*fM; c=mix(c,c*vec3(0.62,0.66,0.55),smoothstep(0.55,0.0,vWPos.y+nB.r*0.5)*0.5); gR=0.88; gW=vec3(nB.g-0.5,nB.r-0.5,nB.g-0.5)*0.10*fN; diffuseColor.rgb=c; }`;

/* ================= 4. the land mesh ================= */
const CW = 20, GX0 = -660, GZ0 = -420, GNX = 69, GNZ = 44, HOLE = { x0: 140, x1: 220, z0: 80, z1: 160 };
const ours = (x, z) => x >= 100 && x < 220 && z >= 260 && z < 460 || x >= 140 && x < 180 && z === 240;   /* squares that belong to the garden */
/* Turn a list of how finely to cut each square (0 leaves it out) into meshes. `where(i, j)` says which mesh a square goes into. */
/* The land is drawn after everything solid that stands on it (renderOrder 0.6; the plants of js/flora.js have 0.5). What is hidden behind
   a hedge or a house is then never coloured, and colouring is most of the work: in the garden that saves nearly a quarter of the time of a picture. */
const layLand = (mat, lev, where, chunks = {}, name = 'land:') => {
  const lv = (i, j) => i < 0 || j < 0 || i >= GNX || j >= GNZ ? 1 : lev[j * GNX + i] || 1, H = L.baseY;
  /* Along an edge shared with a coarser square, sit on the coarser square's straight line: no cracks. */
  const edgeY = (x, z, n, alongX, o) => { const s = CW / n, p = alongX ? x - o : z - o, k = Math.floor(p / s + 1e-6), f = p / s - k; if (f < 1e-4) return H(x, z); return alongX ? lerp(H(o + k * s, z), H(o + (k + 1) * s, z), f) : lerp(H(x, o + k * s), H(x, o + (k + 1) * s), f); };
  for (let j = 0; j < GNZ; j++) for (let i = 0; i < GNX; i++) { const n = lev[j * GNX + i]; if (!n) continue; const x0 = GX0 + i * CW, z0 = GZ0 + j * CW, k = where(i, j), C = chunks[k] || (chunks[k] = { p: [], n: [], i: [] }), b = C.p.length / 3, s = CW / n;
    for (let a = 0; a <= n; a++) for (let c = 0; c <= n; c++) { const x = x0 + c * s, z = z0 + a * s; let y; if (n === 1) y = H(x, z); else { y = null; const q = (m, al, o) => { if (m < n) y = edgeY(x, z, m, al, o); }; if (c === 0) q(lv(i - 1, j), false, z0); if (c === n && y === null) q(lv(i + 1, j), false, z0); if (a === 0 && y === null) q(lv(i, j - 1), true, x0); if (a === n && y === null) q(lv(i, j + 1), true, x0); if (y === null) y = H(x, z); }
        C.p.push(x, y, z); if (n === 1) C.n.push(0, 1, 0); else { const g = 0.5, nx = H(x - g, z) - H(x + g, z), nz = H(x, z - g) - H(x, z + g), m = Math.hypot(nx, 2 * g, nz); C.n.push(nx / m, 2 * g / m, nz / m); } }
    for (let a = 0; a < n; a++) for (let c = 0; c < n; c++) { const q = b + a * (n + 1) + c; C.i.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2); } }
  const out = [];
  for (const k in chunks) { const C = chunks[k], g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(C.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(C.n, 3)); g.setIndex(C.p.length / 3 > 65535 ? new T.Uint32BufferAttribute(C.i, 1) : new T.Uint16BufferAttribute(C.i, 1)); g.computeBoundingSphere(); const m = new T.Mesh(g, mat); m.name = name + k; m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = 0.6; SSM.world.add(m); out.push(m); } return out;
};
const buildLand = (mat) => {
  const lev = new Uint8Array(GNX * GNZ), slop = S.slop, isl = S.launch;
  const near = (x0, z0, cx, cz) => { const dx = Math.max(x0 - cx, 0, cx - x0 - CW), dz = Math.max(z0 - cz, 0, cz - z0 - CW), fx = Math.max(Math.abs(x0 - cx), Math.abs(x0 + CW - cx)), fz = Math.max(Math.abs(z0 - cz), Math.abs(z0 + CW - cz)); return [Math.hypot(dx, dz), Math.hypot(fx, fz)]; };
  for (let j = 0; j < GNZ; j++) for (let i = 0; i < GNX; i++) { const x = GX0 + i * CW, z = GZ0 + j * CW; let l = 1; const want = (n) => { l = Math.max(l, n); };
    if (x >= HOLE.x0 && x < HOLE.x1 && z >= HOLE.z0 && z < HOLE.z1) { lev[j * GNX + i] = 0; continue; } if (ours(x, z)) continue;   /* the garden's squares are laid by buildGarden */
    for (const w of L.waters) { const [a, b] = near(x, z, w.x, w.z); if (a < w.r + 3.2 && b > w.r - 4.2) want(16); if (w.inner && a < w.inner + 2 && b > w.inner - 1.5) want(16); }
    { const [a, b] = near(x, z, slop.x, slop.z); if (a < slop.r) want(b < 20 ? 4 : 8); } { const [a, b] = near(x, z, isl.x, isl.z); if (a < isl.r + 20 && b > isl.r - 1) want(8); }
    if (x < L.swamp.x1 && z + CW > L.swamp.z0 - 14) want(x < -640 || z > 440 ? 4 : 8); if (x + CW > 505 && x < 640) want(4); if (x >= 640 && near(x, z, isl.x, isl.z)[0] > isl.r + 20) l = 0; lev[j * GNX + i] = l; }
  const H = L.baseY, chunks = {};
  /* The apron: another 900 m of Florida in every direction. */
  const A = { p: [], n: [], i: [] }, sheet = (xs, zs) => { const b = A.p.length / 3, w = xs.length; zs.forEach(z => xs.forEach(x => { const wet = x < L.swamp.x1 && z > 300; A.p.push(x, wet ? -0.1 : x > 505 ? H(x, -900) : 0, z); A.n.push(0, 1, 0); })); for (let a = 0; a < zs.length - 1; a++) for (let c = 0; c < w - 1; c++) { const q = b + a * w + c; A.i.push(q, q + w, q + 1, q + 1, q + w, q + w + 1); } };
  const xs = [-1600, -1100, -800, -660, -384, 0, 480, 506, 512, 518, 522, 528, 540, 580, 660], zN = [-1350, -900, -600, -420], zS = [460, 640, 940, 1400]; sheet(xs, zN); sheet(xs, zS); sheet([-1600, -1100, -800, -660], [-420, 0, 286, 300, 460]);
  chunks.apron = A; const out = layLand(mat, lev, (i, j) => Math.floor(i / 23) + '_' + Math.floor(j / 15), chunks);
  G.meshes.land = out;
};

/* ================= 5b. road meshes ================= */
class RoadGeo { constructor() { this.cells = {}; }
  cell(x, z) { const k = x < -180 ? (z < -60 ? 'nw' : 'sw') : x < 156 ? (z < -60 ? 'nm' : 'sm') : (z < -60 ? 'ne' : 'se'); return this.cells[k] || (this.cells[k] = { p: [], n: [], r: [], k: [], i: [] }); }
  /* A strip through rows of points; every point is [x, y, z, across, along]. */
  strip(rows, info, up = null) { const w = rows[0].length, mid = rows[rows.length >> 1][w >> 1], C = this.cell(mid[0], mid[2]), b = C.p.length / 3; rows.forEach((row, a) => row.forEach((q, c) => { C.p.push(q[0], q[1], q[2]); C.r.push(q[3], q[4], info.hw || 0, info.len || 0); C.k.push(info.kind, info.lay || 0, info.ends || 0, info.seed || 0);
      const r0 = rows[Math.max(0, a - 1)][c], r1 = rows[Math.min(rows.length - 1, a + 1)][c], c0 = row[Math.max(0, c - 1)], c1 = row[Math.min(w - 1, c + 1)]; let ax = r1[0] - r0[0], ay = r1[1] - r0[1], az = r1[2] - r0[2], bx = c1[0] - c0[0], by = c1[1] - c0[1], bz = c1[2] - c0[2]; let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, m = Math.hypot(nx, ny, nz) || 1; if (up ? up(nx, ny, nz) : ny < 0) m = -m; C.n.push(nx / m, ny / m, nz / m); }));
    const q0 = rows[0][0], q1 = rows[1][0], q2 = rows[0][1], cy = (q1[2] - q0[2]) * (q2[0] - q0[0]) - (q1[0] - q0[0]) * (q2[2] - q0[2]), flip = info.flip != null ? info.flip : cy < 0;
    for (let a = 0; a < rows.length - 1; a++) for (let c = 0; c < w - 1; c++) { const q = b + a * w + c; if (flip) C.i.push(q, q + 1, q + w, q + 1, q + w + 1, q + w); else C.i.push(q, q + w, q + 1, q + 1, q + w, q + w + 1); } }
  poly(pts, y, info) { const v = pts.map(p => new T.Vector2(p[0], p[1])); const tri = T.ShapeUtils.triangulateShape(v, []), C = this.cell(pts[0][0], pts[0][1]), b = C.p.length / 3; pts.forEach(p => { C.p.push(p[0], y, p[1]); C.n.push(0, 1, 0); C.r.push(0, 0, 0, 0); C.k.push(info.kind, 0, 0, info.seed || 0); }); tri.forEach(([a, c, d]) => { const A = v[a], B = v[c], D = v[d], cr = (B.x - A.x) * (D.y - A.y) - (B.y - A.y) * (D.x - A.x); if (cr < 0) C.i.push(b + a, b + c, b + d); else C.i.push(b + a, b + d, b + c); }); }
  done(mat) { const out = []; for (const k in this.cells) { const C = this.cells[k], g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(C.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(C.n, 3)); g.setAttribute('aR', new T.Float32BufferAttribute(C.r, 4)); g.setAttribute('aK', new T.Float32BufferAttribute(C.k, 4)); g.setIndex(C.p.length / 3 > 65535 ? new T.Uint32BufferAttribute(C.i, 1) : new T.Uint16BufferAttribute(C.i, 1)); g.computeBoundingSphere(); const m = new T.Mesh(g, mat); m.name = 'road:' + k; m.receiveShadow = true; m.matrixAutoUpdate = false; SSM.world.add(m); out.push(m); } return out; } }
/* Kerb and pavement along a line of points. The pavement lies to the left of travel. */
const KERB = [[-0.02, -0.12], [0, 0.0], [0.03, 0.032], [0.09, 0.045], [0.30, 0.045], [0.325, 0.03]];
const verge = (R, pts, o = {}) => {
  const nrm = [], S0 = [0]; pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], m = Math.hypot(dx, dz) || 1; let nx = dz / m, nz = -dx / m; if (i && i < pts.length - 1) { const ux = p[0] - a[0], uz = p[1] - a[1], um = Math.hypot(ux, uz) || 1, k = nx * uz / um - nz * ux / um; if (k > 0.3) { nx /= k; nz /= k; } } nrm.push([nx, nz]); if (i) S0.push(S0[i - 1] + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1])); });
  const rows = (prof) => pts.map((p, i) => prof.map(([d, y]) => [p[0] + nrm[i][0] * d, y, p[1] + nrm[i][1] * d, d, (o.s0 || 0) + S0[i]])); const up = () => false;
  if (o.rural) { R.strip(rows([[-0.3, -0.075], [0.1, -0.05], [1.3, 0.004], [1.7, 0.012], [1.9, -0.12]]), { kind: 4, seed: 1 }); return; }
  /* kerb faces need their own normals, so each facet is its own strip */
  R.strip(rows(KERB), { kind: 3, ends: o.paint || 0, seed: o.seed || 1, flip: false }, (nx, ny) => ny < 0);
  const walk = rows([[0.325, 0.03], [PAVE, 0.03]]); R.strip(walk, { kind: 2, seed: o.seed || 1, flip: false }); for (let i = 1; i < walk.length; i++) { const [a, b] = walk[i - 1], [c, d] = walk[i]; SSM.paved.lay(a, b, c); SSM.paved.lay(b, d, c); } R.strip(rows([[PAVE, 0.03], [PAVE + 0.02, -0.15]]), { kind: 2, seed: 1, flip: false }, (nx, ny) => ny < 0);
};
const LAY = { ring: 4, semicolon: 2, prompt: 2, citation: 2, iteration: 2, deadline: 2, swamp: 3, merge: 1, legacy: 1, exception: 1, plaza: 1 };
const buildRoads = (mat) => {
  const R = new RoadGeo(), cols = [-1, -0.5, 0, 0.5, 1];
  segs.forEach((s, si) => { if (s.r.deck) return; const len = s.b - s.a, X = s.r.along === 'x', cuts = [...new Set([0, 1.5, 3, 5, 8, len / 2, len - 8, len - 5, len - 3, len - 1.5, len].filter(v => v >= 0 && v <= len))].sort((a, b) => a - b), hw = s.r.hw;
    const rows = cuts.map(v => cols.map(t => { const u = t * hw, y = camber(u, hw, Math.min(s.eA ? v : 99, s.eB ? len - v : 99)); return X ? [s.a + v, y, s.r.c + u, u, v] : [s.r.c - u, y, s.a + v, u, v]; }));
    const ramps = s.r.id === 'semicolon' && s.a < -200 ? 1 : s.r.id === 'merge' && s.a < 0 ? 1 : s.r.id === 'plaza' ? 1 : 0;
    R.strip(rows, { kind: 0, lay: LAY[s.r.id], hw, len, ends: (s.eA ? 1 : 0) + (s.eB ? 2 : 0), seed: ramps || 2 + si });
    const line = (side) => { const q = X ? [[s.a, s.r.c + side * hw], [s.b, s.r.c + side * hw]] : [[s.r.c + side * hw, s.a], [s.r.c + side * hw, s.b]]; return (X ? side > 0 : side < 0) ? q.reverse() : q; };
    for (const side of [-1, 1]) { const q = line(side), dx = q[1][0] - q[0][0], dz = q[1][1] - q[0][1], l = Math.hypot(dx, dz), at = (d) => [q[0][0] + dx / l * d, q[0][1] + dz / l * d]; if (s.r.rural) { verge(R, q, { rural: true }); continue; }
      /* yellow kerb for the last few metres before a junction: no stopping */ const cut = Math.min(12, l / 3); verge(R, [q[0], at(cut)], { paint: 1, seed: si }); verge(R, [at(cut), at(l - cut)], { seed: si + side, s0: cut, paint: s.r.id === 'plaza' ? 2 : 0 }); verge(R, [at(l - cut), q[1]], { paint: 1, seed: si, s0: l - cut }); } });
  nodes.forEach((n, ni) => { const out = outlines(n), all = []; out.forEach(q => all.push(...q)); R.poly(all, -0.03, { kind: 1, seed: ni }); out.forEach(q => verge(R, q, { paint: q.length > 2 ? 0 : 0, seed: ni + 40 })); });
  /* the ring */ const N = 160, len = TAU * RING.r, rr = [], pt = (a, r) => [RING.x + Math.cos(a) * r, RING.z + Math.sin(a) * r];
  for (let i = 0; i <= N; i++) { const a = i / N * TAU; rr.push(cols.map(t => { const p = pt(a, RING.r + t * RING.hw); return [p[0], camber(t * RING.hw, RING.hw, 99), p[1], t * RING.hw, i / N * len]; })); } R.strip(rr, { kind: 0, lay: 4, hw: RING.hw, len, seed: 3 });
  const inner = []; for (let i = 0; i <= N; i++) inner.push(pt(i / N * TAU, RING.r - RING.hw)); verge(R, inner.reverse(), { seed: 5 });
  const [J0, J1] = ringJoins(); [J0, J1].forEach(j => R.poly(j.fill, -0.05, { kind: 1, seed: 9 })); const arc = (a, b) => { const q = [], n = Math.ceil(Math.abs(b - a) / TAU * N); for (let i = 1; i < n; i++) q.push(pt(lerp(a, b, i / n), RO)); return q; };
  verge(R, [...J0.up.slice().reverse(), ...arc(J0.th, PI / 2 - J1.th), ...J1.dn], { seed: 6 }); verge(R, [...J1.up.slice().reverse(), ...arc(PI / 2 + J1.th, TAU - J0.th), ...J0.dn], { seed: 7 });
  /* the mouth of the garden's lane: tarmac laid over the kerb and the pavement of Citation Needed Ave, flared for turning in */
  { const [x0] = L.lanes[0].pts[0], at = 240 + L.roads.find(r => r.id === 'citation').w / 2, rows = [[at - 0.34, -0.058, 5.9], [at - 0.05, -0.012, 5.7], [at + 0.02, 0.045, 5.6], [at + 0.09, 0.056, 5.5], [at + 0.36, 0.058, 5.2], [249.2, 0.058, 4.2], [250.2, 0.052, 3.7], [250.9, 0.032, 3.46], [251.4, 0.004, 3.4]].map(([z, y, w]) => [-1, -0.9, 0, 0.9, 1].map(t => [x0 + t * w, Math.abs(t) === 1 ? Math.min(y, z < at + 0.35 ? 0.043 : 0.028) : y, z, 0, z - 248]));
    R.strip(rows, { kind: 1, seed: 71 }); rows.forEach((r, i) => { if (i) for (let c = 1; c < 5; c++) { const p = rows[i - 1]; SSM.paved.lay(p[c - 1], p[c], r[c - 1]); SSM.paved.lay(p[c], r[c], r[c - 1]); } }); }
  /* decks: same tarmac, further up */ L.decks.forEach(d => { const a0 = d.id === 'i4w' ? segs.find(s => s.r.id === 'i4w').a : d.id === 'causeway' ? 500 : d.x0, b0 = d.id === 'i4e' ? segs.find(s => s.r.id === 'i4e' && s.b > 400).b : d.id === 'causeway' ? 588 : d.x1; const rows = [], hw = d.hw - (d.id === 'causeway' ? 0 : 0.0); for (let x = a0; ; x += 4) { const q = Math.min(x, b0), y = d.id === 'causeway' ? Math.max(d.y(Math.min(q, 582)) , q > 572 ? Math.max(L.baseY(q, d.z) + 0.03, 0.2) : 0) - (q < 502 ? 0.03 : 0) : d.y(q); rows.push([-1, 0, 1].map(t => [q, y, d.z + t * hw, t * hw, q - a0])); if (q >= b0) break; }
    R.strip(rows, { kind: 5, lay: d.id === 'causeway' ? 1 : 2, hw, len: b0 - a0, ends: d.id === 'i4w' ? 1 : d.id === 'i4e' ? 2 : 0, seed: 20 }); });
  G.meshes.roads = R.done(mat);
};

/* ================= 5c. paint on the tarmac ================= */
const ATLAS = 2048;
const buildDecals = () => {
  const cv = document.createElement('canvas'); cv.width = cv.height = ATLAS; const c = cv.getContext('2d'), WHITE = '#f6eedb'; let x = 4, y = 4, rowH = 0; const D = {};
  const put = (id, w, h, draw) => { if (x + w + 6 > ATLAS) { x = 4; y += rowH + 6; rowH = 0; } c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip(); draw(c, w, h); c.restore(); D[id] = [x / ATLAS, 1 - (y + h) / ATLAS, (x + w) / ATLAS, 1 - y / ATLAS]; x += w + 6; rowH = Math.max(rowH, h); };
  const words = (id, lines, w = 400, h = 116, col = WHITE, font = 'sign') => put(id, w, h * lines.length, (q, W, H) => { q.fillStyle = col; q.textAlign = 'center'; q.textBaseline = 'middle'; lines.forEach((t, i) => { SSM.fitText(q, t, font, h * 1.12, W - 12, font === 'sign' ? 900 : undefined); const m = q.measureText(t), asc = m.actualBoundingBoxAscent, des = m.actualBoundingBoxDescent; q.save(); q.translate(W / 2, h * i + h / 2); q.scale(Math.min(1.25, (W - 12) / m.width), h * 0.86 / (asc + des)); q.fillText(t, 0, (asc - des) / 2); q.restore(); }); });
  words('semicolon', ['SEMICOLON', 'BLVD;']); words('while', ['WHILE', 'TRUE']); words('prompt', ['PROMPT', 'STREET >_']); words('citation', ['CITATION', '[NEEDED]']); words('legacy', ['LEGACY', 'CODE LN']); words('iteration', ['ITERATION', 'DR++']); words('exception', ['TRY', 'CATCH']); words('deadline', ['DEADLINE', 'EXTENDED']); words('i4', ['I-4', 'EVENTUALLY']); words('break', ['BREAK;'], 330, 140); words('continue', ['CONTINUE;'], 360, 116); words('else', ['ELSE'], 240, 116); words('merge', ['MERGE', 'CONFLICT']); words('students', ['SLOW:', 'STUDENTS']); words('undo', ['NO UNDO', 'AHEAD']); words('todo', ['TODO:', 'FINISH ROAD'], 480, 120, '#ff7a1a', 'hand'); words('hello', ['hello, world'], 420, 120, '#fff', 'hand'); words('grades', ['who grades', 'the grader?'], 460, 120, '#ffd6e4', 'hand'); words('draw', ['x = x'], 240, 110, '#cdeffd', 'hand'); words('dig', ['CALL BEFORE', 'YOU REFACTOR'], 420, 80, '#ff6a13', 'hand'); words('ada', ['Ada was here'], 400, 110, '#ffe9a8', 'hand'); words('only', ['ONLY'], 220, 116); words('swamp', ['GATOR', 'XING']); words('launch', ['T MINUS', 'SOON']);
  /* arrows, drawn pointing up (away from the driver) */
  const arrow = (id, parts) => put(id, 200, 300, (q) => { q.fillStyle = q.strokeStyle = WHITE; q.lineWidth = 26; q.lineCap = 'butt'; const head = (hx, hy, a) => { q.save(); q.translate(hx, hy); q.rotate(a); q.beginPath(); q.moveTo(0, -62); q.lineTo(46, 14); q.lineTo(-46, 14); q.closePath(); q.fill(); q.restore(); };
    q.beginPath(); q.moveTo(100, 296); q.lineTo(100, parts.includes('S') ? 70 : 170); q.stroke(); if (parts.includes('S')) head(100, 70, 0); if (parts.includes('L')) { q.beginPath(); q.moveTo(100, 230); q.quadraticCurveTo(100, 158, 62, 158); q.stroke(); head(66, 158, -PI / 2); } if (parts.includes('R')) { q.beginPath(); q.moveTo(100, 230); q.quadraticCurveTo(100, 158, 138, 158); q.stroke(); head(134, 158, PI / 2); } });
  ['S', 'L', 'R', 'SL', 'SR', 'LR'].forEach(a => arrow('a' + a, a));
  put('bike', 170, 220, (q) => { q.strokeStyle = WHITE; q.lineWidth = 13; q.beginPath(); q.arc(42, 160, 33, 0, TAU); q.moveTo(161, 160); q.arc(128, 160, 33, 0, TAU); q.moveTo(42, 160); q.lineTo(66, 104); q.lineTo(114, 104); q.lineTo(82, 160); q.lineTo(42, 160); q.moveTo(82, 160); q.lineTo(60, 90); q.moveTo(128, 160); q.lineTo(108, 84); q.lineTo(126, 78); q.stroke(); q.fillStyle = WHITE; q.beginPath(); q.arc(88, 34, 17, 0, TAU); q.fill(); });
  const lid = (id, a, b) => put(id, 220, 220, (q) => { q.translate(110, 110); q.fillStyle = '#3b3d44'; q.beginPath(); q.arc(0, 0, 106, 0, TAU); q.fill(); q.strokeStyle = '#6f737c'; q.lineWidth = 7; q.beginPath(); q.arc(0, 0, 100, 0, TAU); q.moveTo(66, 0); q.arc(0, 0, 66, 0, TAU); q.stroke(); q.fillStyle = '#565a63'; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) if (Math.hypot(i, j) < 4) q.fillRect(i * 14 - 4, j * 14 - 4, 8, 8); q.fillStyle = '#a9adb5'; q.font = SSM.font('sign', 25, 900); q.textAlign = 'center'; q.textBaseline = 'middle'; [[a, -1], [b, 1]].forEach(([t, s]) => { const st = 0.225, n = t.length; [...t].forEach((ch, i) => { q.save(); q.rotate((i - (n - 1) / 2) * st * -s * -1 * (s < 0 ? 1 : -1)); q.translate(0, s * 83); q.fillText(ch, 0, 0); q.restore(); }); }); });
  lid('lid1', 'STACK', 'OVERFLOW'); lid('lid2', 'GARBAGE', 'COLLECTION'); lid('lid3', 'MEMORY', 'LEAK');
  put('drain', 300, 120, (q, W, H) => { q.fillStyle = '#6d7076'; q.fillRect(0, 0, W, H); q.fillStyle = '#121317'; for (let i = 0; i < 12; i++) q.fillRect(14 + i * 23, 12, 12, 66); q.fillStyle = '#d6dbe0'; q.font = SSM.font('sign', 25, 700); q.textAlign = 'center'; q.fillText('DRAINS TO PRODUCTION', W / 2, H - 11); });
  put('skid', 160, 540, (q, W, H) => { [[34, 1], [126, 0.8]].forEach(([sx, k]) => { for (let i = 0; i < 90; i++) { const t = i / 90; q.fillStyle = `rgba(14,14,18,${0.5 * k * Math.sin(PI * Math.min(1, t * 1.15)) * (0.7 + 0.3 * Math.sin(i * 7.7))})`; q.fillRect(sx - 15 + Math.sin(t * 5) * 9, t * H, 11, H / 90 + 1); q.fillRect(sx + 4 + Math.sin(t * 5) * 9, t * H, 11, H / 90 + 1); } }); });
  put('oil', 200, 200, (q) => { const g = q.createRadialGradient(100, 100, 8, 100, 100, 92); g.addColorStop(0, 'rgba(12,12,18,0.75)'); g.addColorStop(0.55, 'rgba(16,14,22,0.45)'); g.addColorStop(1, 'rgba(16,14,22,0)'); q.fillStyle = g; q.fillRect(0, 0, 200, 200); });
  put('pad', 180, 120, (q, W, H) => { q.fillStyle = '#ffc21f'; q.fillRect(0, 0, W, H); q.fillStyle = '#d99a10'; for (let i = 0; i < 9; i++) for (let j = 0; j < 6; j++) { q.beginPath(); q.arc(10 + i * 20, 10 + j * 20, 5.5, 0, TAU); q.fill(); } });
  put('bay', 64, 256, (q, W, H) => { q.fillStyle = WHITE; q.fillRect(0, 0, 7, H); q.fillRect(W - 7, 0, 7, H); }); put('bar', 32, 32, (q) => { q.fillStyle = WHITE; q.fillRect(0, 0, 32, 32); });
  put('shark', 256, 48, (q, W, H) => { q.fillStyle = WHITE; for (let i = 0; i < 6; i++) { q.beginPath(); q.moveTo(8 + i * 41, 2); q.lineTo(40 + i * 41, 2); q.lineTo(24 + i * 41, H - 2); q.fill(); } });
  if (y + rowH > ATLAS) console.warn('[ssm] road paint sheet is full', y + rowH); const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8; const P = [], N = [], UV = [], K = [], I = [];
  /* Lay one down. (x, z) is the middle, ry the way the reader is heading, w across, l along. wear 0 fresh .. 1 worn. */
  const lay = (id, cx, cz, ry, w, l, wear = 0.5, yf = roadY) => { const [u0, v0, u1, v1] = D[id], b = P.length / 3, nx = Math.max(2, Math.ceil(w / 1.2)), nz = Math.max(1, Math.ceil(l / 4)), fx = Math.sin(ry), fz = Math.cos(ry), rx = -fz, rz = fx;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const a = (i / nx - 0.5) * w, d = (j / nz - 0.5) * l, X = cx + rx * a + fx * d, Z = cz + rz * a + fz * d; P.push(X, yf(X, Z) + 0.012, Z); N.push(0, 1, 0); UV.push(lerp(u0, u1, i / nx), lerp(v0, v1, j / nz)); K.push(wear); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = b + j * (nx + 1) + i; I.push(q, q + 1, q + nx + 1, q + 1, q + nx + 2, q + nx + 1); } };
  const r = rng(404), E = PI / 2, W = -PI / 2, Sx = 0, Nn = PI;
  /* helper: a spot on a straight road, `side` metres right of someone heading `h` */ const on = (id, at, h, side) => { const q = axis.find(a => a.id === id), X = q.along === 'x'; return X ? [at, q.c + (h === E ? side : -side)] : [q.c + (h === Sx ? -side : side), at]; };
  const word = (id, road, at, h, side, w, l, k = 0.45) => { const p = on(road, at, h, side); lay(id, p[0], p[1], h, w, l, k); };
  word('semicolon', 'semicolon', -222, E, 3.75, 6.2, 8.4, 0.35); word('semicolon', 'semicolon', -90, W, 3.75, 6.2, 8.4, 0.5); word('semicolon', 'semicolon', 112, E, 3.75, 6.2, 8.4, 0.55); word('semicolon', 'semicolon', 398, W, 3.75, 6.2, 8.4, 0.5); word('launch', 'semicolon', 470, E, 3.75, 6, 8, 0.4);
  word('prompt', 'prompt', -122, E, 3.75, 6.2, 8.4); word('prompt', 'prompt', 210, W, 3.75, 6.2, 8.4); word('prompt', 'prompt', -440, W, 3.75, 6.2, 8.4); word('citation', 'citation', -120, E, 3.75, 6.2, 8.4); word('citation', 'citation', 290, E, 3.75, 6.2, 8.4); word('citation', 'citation', -300, W, 3.75, 6.2, 8.4);
  word('legacy', 'legacy', -90, Nn, 2.6, 4, 7.4, 0.75); word('legacy', 'legacy', 60, Sx, 2.6, 4, 7.4, 0.8); word('iteration', 'iteration', -180, Sx, 3.3, 5.6, 8); word('iteration', 'iteration', 40, Nn, 3.3, 5.6, 8); word('exception', 'exception', -60, Nn, 2.6, 4, 7.4); word('exception', 'exception', 70, Sx, 2.6, 4, 7.4); word('deadline', 'deadline', -150, Sx, 3.3, 5.6, 8, 0.3); word('deadline', 'deadline', 80, Nn, 3.3, 5.6, 8, 0.3); word('merge', 'merge', -70, Sx, 2.6, 4, 7.4); word('merge', 'merge', 60, Nn, 2.6, 4, 7.4); word('students', 'merge', -88, Nn, 2.6, 4, 7.4, 0.3); word('swamp', 'swamp', 176, Sx, 2.8, 4.2, 7, 0.8); word('undo', 'deadline', 200, Sx, 3.3, 5.6, 8, 0.4); word('students', 'semicolon', -200, W, 3.75, 5.6, 7.6, 0.3);
  for (const a of [0.55, 1.15, 2.2, 3.0, 3.8, 4.6, 5.4]) { /* the ring runs anticlockwise */ const p = [RING.x + Math.cos(a) * 118, RING.z + Math.sin(a) * 118], h = Math.atan2(Math.sin(a), -Math.cos(a)); lay('while', p[0], p[1], h, 6.4, 8.6, 0.4); const b = a - 0.24; lay('aS', RING.x + Math.cos(b) * 115.3, RING.z + Math.sin(b) * 115.3, Math.atan2(Math.sin(b), -Math.cos(b)), 1.7, 4.2, 0.4); lay('aS', RING.x + Math.cos(b) * 120.8, RING.z + Math.sin(b) * 120.8, Math.atan2(Math.sin(b), -Math.cos(b)), 1.7, 4.2, 0.4); }
  /* arrows and BREAK; before every stop line, in the lane they belong to */
  const L4 = { E: E, W: W, S: Sx, N: Nn }, right = { E: 'S', S: 'W', W: 'N', N: 'E' }, left = { E: 'N', N: 'W', W: 'S', S: 'E' }, back = { E: 'W', W: 'E', N: 'S', S: 'N' };
  nodes.forEach((n, ni) => n.arms.forEach(a => { if (a.r.deck) return; const h = back[a.d], has = (d) => n.arms.some(q => q.d === d), l = has(left[h]), s = has(h), q = has(right[h]), hw = a.r.hw, stop = a.ext + 5.3, seg = segs.find(g => g.r === a.r && Math.abs((a.d === 'E' || a.d === 'S' ? g.a : g.b) - (a.r.along === 'x' ? n.x : n.z)) < a.ext + 1); if (!seg || seg.b - seg.a < 34) return;
    const P2 = (d, side) => { const f = a.v; const hd = L4[h], rx = -Math.cos(hd), rz = Math.sin(hd); return [n.x + f[0] * (stop + d) + rx * side, n.z + f[1] * (stop + d) + rz * side]; };
    if (hw >= 7) { const bike = hw - 1.15, in1 = (bike * 0.5 + 0.1) / 2 + 0.1, out1 = bike * 0.75; const p1 = P2(6, in1), p2 = P2(6, out1); lay(l ? (s && !q ? 'aSL' : 'aL') : s ? 'aS' : 'aR', p1[0], p1[1], L4[h], 1.6, 3.8, 0.4); lay(q ? (s ? 'aSR' : 'aR') : s ? 'aS' : 'aL', p2[0], p2[1], L4[h], 1.6, 3.8, 0.4); if (l && ni % 2) { const p3 = P2(12.5, in1); lay('only', p3[0], p3[1], L4[h], 2.1, 2.6, 0.5); } const p4 = P2(9, hw - 0.62); lay('bike', p4[0], p4[1], L4[h], 0.72, 1.7, 0.3); if (ni % 3 === 1) { const p5 = P2(18, bike / 2 + 0.1); lay('break', p5[0], p5[1], L4[h], 5, 3.6, 0.35); } }
    else { const m = (hw - 1.75) / 2 + 0.1; const p5 = P2(4.6, m); lay(['break', 'break', 'continue'][ni % 3], p5[0], p5[1], L4[h], 3.2, 3.2, 0.35); }
    /* tactile pads */ for (const sd of [-1, 1]) { const hd = L4[h], rx = -Math.cos(hd), rz = Math.sin(hd), f = a.v, d = a.ext + 2.2, s2 = sd * (hw + 1.0); if (!a.r.rural) lay('pad', n.x + f[0] * d + rx * s2, n.z + f[1] * d + rz * s2, L4[h] + PI / 2, 2.6, 1.1, 0.12, () => 0.032); } }));
  /* lids, drains, oil, skid marks */ const spots = segs.filter(s => !s.r.deck && s.b - s.a > 40); spots.forEach((s, si) => { const X = s.r.along === 'x', q = (p, u) => X ? [p, s.r.c + u] : [s.r.c + u, p], h = X ? E : Sx; for (let p = s.a + r.range(18, 40); p < s.b - 20; p += r.range(38, 70)) { const a = q(p, r.range(-0.5, 0.5) * s.r.hw), id = r.pick(['lid1', 'lid2', 'lid3', 'oil', 'oil']); if (id === 'oil') lay('oil', a[0], a[1], r() * 6, r.range(1.2, 2.4), r.range(1.4, 3), 0); else lay(id, a[0], a[1], h, 0.95, 0.95, 0.05); }
    if (!s.r.rural) for (let p = s.a + 16; p < s.b - 10; p += 46) for (const sd of [-1, 1]) { const a = q(p + sd * 4, sd * (s.r.hw - 0.22)); lay('drain', a[0], a[1], X ? (sd > 0 ? Sx : Nn) : (sd > 0 ? E : W), 1.3, 0.42, 0.05); }
    if (si % 2 === 0) { const a = q(lerp(s.a, s.b, r.range(0.25, 0.8)), r.range(-0.3, 0.3) * s.r.hw); lay('skid', a[0], a[1], h + r.range(-0.12, 0.12), 1.9, r.range(9, 16), 0); } });
  nodes.forEach((n, i) => { if (i % 3 === 0) lay('skid', n.x + r.range(-2, 2), n.z + r.range(-2, 2), r() * 6, 1.9, 9, 0); });
  /* on the raised road */ const dk = (d) => (px) => d.y(clamp(px, d.x0, d.x1)), y1 = dk(L.decks[0]), y2 = dk(L.decks[1]), y3 = dk(L.decks[2]); lay('i4', -486, 124, E, 6.2, 9, 0.35, y1); lay('i4', -330, 116, W, 6.2, 9, 0.5, y1); lay('i4', -40, 124, E, 6.2, 9, 0.5, y1); lay('undo', 70, 124.2, E, 6, 8, 0.25, y1); lay('todo', 122, 120.5, E, 10, 7, 0.05, y1); lay('skid', 112, 122.6, E + 0.04, 1.9, 34, 0, y1); lay('skid', -120, 117, E, 1.9, 22, 0, y1); lay('i4', 380, 116, W, 6.2, 9, 0.5, y2); lay('oil', 90, 116.4, E, 2, 3, 0, y1); lay('launch', 540, -237, E, 4, 7, 0.4, y3);
  /* chalk on the campus paths, spray paint by the food trucks */ const flat = () => 0; lay('hello', -380, -286, Nn, 4.2, 1.5, 0.45, flat); lay('grades', -380, -196, Nn, 3.4, 2.1, 0.45, flat); lay('draw', -380, -150, Nn, 2.4, 1.2, 0.5, flat); lay('ada', -372, -214.5, 2.4, 3, 1.1, 0.45, flat); lay('dig', -66, -212, Sx, 3.4, 1.5, 0.4, flat); lay('students', -294, -210, 0.72 + PI, 4, 6, 0.4, flat);
  /* parking bays: campus car park, bootcamp, motel, data center */ const bays = (x0, z0, n, dx, dz, ry, k = 0.5) => { for (let i = 0; i < n; i++) lay('bay', x0 + dx * i, z0 + dz * i, ry, 2.8, 5, k, flat); }; bays(-309, -251, 11, 0, 2.7, E); bays(-279, -251, 11, 0, 2.7, W); bays(156, 148.4, 17, 2.7, 0, Sx, 0.6); bays(151, 104, 12, 0, 2.7, W, 0.6); bays(206, 104, 9, 0, 2.7, E, 0.6); bays(473.5, -62, 17, 0, 2.7, E); bays(-508, 24, 28, 2.7, 0, Sx); bays(-24, -84, 12, 0, 2.7, E); 
  L.lots.forEach(o => { if (o.gone || ['tower', 'house', 'church'].includes(o.type)) return; const sx = Math.cos(o.ry), sz = -Math.sin(o.ry), k = o.w / 2 + 2.7; for (let d = -o.d / 2 - 2; d < o.d / 2 + 3; d += 2.7) lay('bay', o.x + sx * k + Math.sin(o.ry) * d, o.z + sz * k + Math.cos(o.ry) * d, o.ry + E, 2.6, 4.8, 0.65, flat); });
  const m = new T.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.65, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16 }); m.name = 'paint';
  SSM.patchMaterial(m, { key: 'ground-paint', head: 'uniform sampler2D uN; varying float vWear;\n', color: 'float gD=length(cameraPosition-vWPos); { float q=texture2D(uN,vWPos.xz*0.083).r*0.5+texture2D(uN,vWPos.xz*0.57).g*0.55; float near=1.0-smoothstep(40.0,200.0,gD); diffuseColor.a*=mix(1.0-vWear*0.45,smoothstep(vWear*0.62-0.08,vWear*0.62+0.20,q),near); }', extra: (sh) => { sh.uniforms.uN = G.uni.uN; sh.vertexShader = 'attribute float aWear; varying float vWear;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWear=aWear;'); } });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setAttribute('aWear', new T.Float32BufferAttribute(K, 1)); g.setIndex(I.length && P.length / 3 > 65535 ? new T.Uint32BufferAttribute(I, 1) : I); g.computeBoundingSphere(); const me = new T.Mesh(g, m); me.name = 'paint'; me.receiveShadow = true; me.renderOrder = 1; me.matrixAutoUpdate = false; SSM.world.add(me); G.meshes.paint = me;
};

/* ================= 6. the raised road ================= */
/* Pull a side-on outline [[z, y], ...] along a run of x positions; returns a shape for the Builder.
   `core` is a point inside the outline, so every face knows which way is out. */
const pull = (xs, prof, yf, z, mirror, core = [0, -0.4]) => { const p = [], n = [], i = [], k = mirror ? -1 : 1;
  for (let f = 0; f < prof.length - 1; f++) { const [a0, b0] = prof[f], [a1, b1] = prof[f + 1], m = Math.hypot(a1 - a0, b1 - b0) || 1; let nz = (b1 - b0) / m, ny = -(a1 - a0) / m; if (nz * ((a0 + a1) / 2 - core[0]) + ny * ((b0 + b1) / 2 - core[1]) < 0) { nz = -nz; ny = -ny; } const b = p.length / 3;
    xs.forEach(x => { const y = yf(x); p.push(x, y + b0, z + a0 * k, x, y + b1, z + a1 * k); n.push(0, ny, nz * k, 0, ny, nz * k); });
    /* wind the triangles to match: the first edge runs along x, the second across the face */ const flip = (-(a1 - a0) * k * ny + (b1 - b0) * nz * k) < 0;
    for (let q = 0; q < xs.length - 1; q++) { const s = b + q * 2; if (flip) i.push(s, s + 1, s + 2, s + 1, s + 3, s + 2); else i.push(s, s + 2, s + 1, s + 1, s + 2, s + 3); } } return { p, n, i }; };
const run = (a, b, step) => { const o = []; for (let x = a; x < b - 0.01; x += step) o.push(x); o.push(b); return o; };
const buildDecks = () => { let B = SSM.build('causeway'); const next = (name) => { B.done(); B = SSM.build(name); };
  const CONCRETE = '#cfc8b8', C = { mat: 'concrete', ao: 1 };
  const cone = SSM.proto('roadcone', (b) => { b.box(0, 0, 0, 0.44, 0.045, 0.44, '#2c2c33', { mat: 'gloss', ao: 1 }); [[0.165, 0.135, 0.2, SSM.C.cone], [0.135, 0.108, 0.13, '#fff6e6'], [0.108, 0.086, 0.12, SSM.C.cone], [0.086, 0.066, 0.1, '#fff6e6'], [0.066, 0.034, 0.18, SSM.C.cone]].reduce((y, [r0, r1, h, col]) => { b.cyl(0, y, 0, r1, r0, h, col, { seg: 14, mat: 'gloss', ao: 1 }); return y + h; }, 0.045); });
  const lamp = SSM.proto('decklamp', (b) => { b.box(0, 0, 0, 0.16, 0.09, 0.2, '#2c2c33', { ao: 1 }).box(0, 0.09, 0, 0.1, 0.06, 0.14, '#ffb02e', { mat: 'lamp' }); }, { cast: false });
  const JERSEY = [[0.30, 0], [0.30, 0.08], [0.16, 0.30], [0.10, 0.86], [0.06, 0.92], [-0.06, 0.92], [-0.10, 0.86], [-0.16, 0.30], [-0.30, 0.08], [-0.30, 0]];
  /* Each piece is its own mesh, so the camera can skip the ones behind it. */ const parts = [['causeway', 500, 581], ['i4w', -547, -300], ['i4w', -300, -60], ['i4w', -60, 140], ['i4e', 215, 426]];
  parts.forEach(([id, a, b], pi) => { if (pi) next('deck' + pi); const d = L.decks.find(q => q.id === id), hw = d.hw, sea = d.id === 'causeway', xs = run(a, b, sea ? 6 : 6), y = d.y;
    /* slab edge and underside */ const th = sea ? 0.55 : 1.0, lip = 0.55; for (const s of [-1, 1]) { B.add(pull(xs, [[hw + 0.42, 0.02], [hw + 0.42, -0.42], [hw + 0.1, -0.55], [hw - 1.4, -th]], y, d.z, s < 0, [0, -0.3]), 0, 0, 0, 1, 1, 1, CONCRETE, C); B.add(pull(xs, [[hw - 0.3, 0.0], [hw + 0.42, 0.02]], y, d.z, s < 0, [hw, -0.4]), 0, 0, 0, 1, 1, 1, CONCRETE, C); }
    const under = pull(xs, [[hw - 1.4, -th], [-(hw - 1.4), -th]], y, d.z, false, [0, 0]); B.add(under, 0, 0, 0, 1, 1, 1, '#a7a08f', C);
    if (!sea) { /* three deep girders */ const gx = xs.filter(x => y(x) > 3.2); if (gx.length > 1) for (const gz of [-5.4, 0, 5.4]) for (const m of [false, true]) B.add(pull(gx, [[0.55, -th], [0.42, -1.9], [0, -1.95]], y, d.z + gz, m, [0, -1.4]), 0, 0, 0, 1, 1, 1, '#b8b1a0', C); }
    /* barriers */ for (const s of [-1, 1]) { const z = d.z + s * (hw + 0.08); if (sea) { B.add(pull(xs, [[0.2, 0], [0.2, 0.34], [-0.2, 0.34], [-0.2, 0]], y, z, false, [0, 0.1]), 0, 0, 0, 1, 1, 1, '#e6ddc8', C); for (let x = a + 3; x < b; x += 4) B.box(x, y(x) + 0.3, z, 0.14, 0.62, 0.14, SSM.C.teal, { ao: 1, mat: 'gloss' }); for (const h of [0.62, 0.9]) B.tube(xs.map(x => [x, y(x) + h, z]), 0.05, SSM.C.teal, { mat: 'gloss', steps: xs.length * 2, seg: 6 }); }
      else B.add(pull(xs, JERSEY, y, z, false, [0, 0.2]), 0, 0, 0, 1, 1, 1, '#ded7c6', C);
      for (let x = a; x < b - 0.1; x += 8) { const x1 = Math.min(b, x + 8), m = (x + x1) / 2, ym = y(m), lo = Math.min(y(x), y(x1)); SSM.solid.box(m, z, x1 - x, 0.7, 0, Math.max(y(x), y(x1)) + 1.05, 'barrier', lo < 3.4 ? -5 : lo - 0.3); if (!sea && ((x - a) / 8) % 2 < 1) lamp.add(m, ym + 0.92, z, s > 0 ? 0 : PI); } }
    if (sea) for (let x = 512; x < 580; x += 11) for (const s of [-1, 1]) B.cyl(x, -9, d.z + s * 4, 0.55, 0.6, 9 + y(x) - 0.5, '#b8b1a0', { mat: 'concrete' });
  });
  next('decklands');
  /* filled ramps at each landing, with a painted sunrise band along the wall */
  const wall = (d, a, b, end) => { const y = d.y, xs = run(a, b, 5); for (const s of [-1, 1]) { const prof = (x) => 0; const p = [], n = [], i = []; xs.forEach(x => { p.push(x, y(x) - 0.4, d.z + s * (d.hw - 0.1), x, -0.3, d.z + s * (d.hw - 0.1)); n.push(0, 0, s, 0, 0, s); }); for (let q = 0; q < xs.length - 1; q++) { const k = q * 2; if (s > 0) i.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); else i.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } B.add({ p, n, i }, 0, 0, 0, 1, 1, 1, '#e2d8c2', C);
      const stripe = (h0, h1, col) => { const p2 = [], n2 = [], i2 = []; xs.forEach(x => { const t = clamp(y(x) / 3.2); p2.push(x, y(x) * h1, d.z + s * (d.hw - 0.085), x, y(x) * h0, d.z + s * (d.hw - 0.085)); n2.push(0, 0, s, 0, 0, s); }); for (let q = 0; q < xs.length - 1; q++) { const k = q * 2; if (s > 0) i2.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); else i2.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } B.add({ p: p2, n: n2, i: i2 }, 0, 0, 0, 1, 1, 1, col, C); };
      stripe(0.16, 0.34, SSM.C.teal); stripe(0.38, 0.52, SSM.C.tangerine); stripe(0.56, 0.64, SSM.C.lemon); }
    B.box(end, -0.3, d.z, 1, y(end) - 0.6, d.hw * 2 - 0.2, '#d8cfba', C); SSM.solid.box(end, d.z, 1.2, d.hw * 2, 0, y(end), 'pillar'); };
  wall(L.decks[0], -547, -487, -487); wall(L.decks[1], 388, 426, 388);
  /* pillars: a tapered stem, a hammerhead, a tile band in citrus colours */
  const cross = [-560, -380, -160, 60, 250, 440], bands = [SSM.C.teal, SSM.C.orange, SSM.C.lemon, SSM.C.grapefruit], notes = ['PASSES LOCALLY', 'DO NOT REFACTOR', 'LOAD-BEARING HACK', 'TEMPORARY SINCE 1965?', 'SEE COMMENT ABOVE', 'WHO OWNS THIS', 'TODO: PILLAR'].filter(t => !/\d/.test(t)); let k = 0; G.pillars = [];
  L.decks.slice(0, 2).forEach((d, di) => { for (let x = di ? 224 : -462; x < (di ? 384 : 138); x += 26) { let px = x; const r = cross.find(c => Math.abs(c - px) < 11.5); if (r != null) px = r + (px < r ? -11.5 : 11.5); if (!di && x + 26 >= 138) px = 131; const top = d.y(px) - 1.95; if (top < 2) continue; const col = bands[k % 4];
      B.slab(px, 0, d.z, [[-0.95, -2.2], [-0.6, -2.7], [0.6, -2.7], [0.95, -2.2], [0.95, 2.2], [0.6, 2.7], [-0.6, 2.7], [-0.95, 2.2]], top - 1.5, '#d5ccb8', C); B.rbox(px, -0.2, d.z, 2.7, 0.62, 6.4, 0.12, '#b8b1a0', C);
      /* hammerhead */ const hz = [[-7.6, 1.5], [7.6, 1.5], [7.6, 0.85], [2.9, -0.4], [-2.9, -0.4], [-7.6, 0.85]], sh = new T.Shape(hz.map(q => new T.Vector2(q[0], q[1]))), g = new T.ExtrudeGeometry(sh, { depth: 2.1, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 2 }).translate(0, 0, -1.05).rotateY(PI / 2); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); B.add({ p: g.attributes.position.array, n: g.attributes.normal.array, i: g.index.array }, px, top - 1.5, d.z, 1, 1, 1, '#d9d1be', C);
      for (const [h, t] of [[1.7, 0.5], [2.3, 0.18]]) B.slab(px, h, d.z, [[-0.99, -2.22], [-0.62, -2.74], [0.62, -2.74], [0.99, -2.22], [0.99, 2.22], [0.62, 2.74], [-0.62, 2.74], [-0.99, 2.22]], t, col, { mat: 'gloss', ao: 1 });
      SSM.solid.box(px, d.z, 2, 5.5, 0, top, 'pillar'); G.pillars.push({ x: px, z: d.z, y: top });
      if (k % 2 === 0) for (const s of [-1, 1]) SSM.sign({ x: px + s * 1.0, y: 2.75, z: d.z, w: 2.6, h: 0.85, ry: s * PI / 2, bg: '#d5ccb8', px: 90, draw: (c, W, H) => { c.fillStyle = '#cbc2ae'; c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(30,30,40,0.8)'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = SSM.font('code', H * 0.36); c.fillText('PIER ' + String(k).padStart(2, '0'), W / 2, H * 0.3); SSM.fitText(c, notes[(k >> 1) % notes.length], 'code', H * 0.26, W * 0.92); c.fillText(notes[(k >> 1) % notes.length], W / 2, H * 0.72); } });
      k++; } });
  next('tornend');
  /* the torn end, west side (x = 140) and its opposite number (x = 215) */
  const r = rng(66), torn = (x0, dir, y0, slope) => { const rz = Math.atan(slope); for (let i = 0; i < 15; i++) { const z = 111.6 + i * 1.2, l = r.range(0.3, 2.1), th = r.range(0.45, 0.95), lean = -dir * (i % 5 === 3 ? 0.44 : r.range(0.03, 0.2)), cx = x0 + dir * (l / 2 - 0.1), a = rz + lean, yy = y0 + Math.tan(a) * (cx - x0) - r.range(0.02, 0.1), o = { mat: 'concrete', ao: 1, rz: a, ry: r.range(-0.05, 0.05) };
      B.rbox(cx + Math.sin(a) * th, yy - th - 0.11, z, l + 0.2, th, 1.2 + r.range(0, 0.08), 0.05, r.pick(['#cfc8b8', '#bdb5a3', '#d8d0be']), o); B.box(cx - dir * r.range(0.05, 0.2) + Math.sin(a) * 0.12, yy - 0.12, z, l + 0.1, 0.12, 1.19, r.pick(['#4a4b52', '#42434a', '#55565c']), o);
      const n = r.int(1, 3); for (let q = 0; q < n; q++) { const zz = z + r.range(-0.5, 0.5), Lr = r.range(1.2, 3.6), sag = r.range(-1.1, 2.4), sw = r.range(-0.7, 0.7), sy = yy - r.range(0.3, th); B.tube([[x0 + dir * (l - 0.5), sy, zz], [x0 + dir * (l + Lr * 0.4), sy + 0.1, zz + sw * 0.2], [x0 + dir * (l + Lr * 0.8), sy - sag * 0.35, zz + sw * 0.6], [x0 + dir * (l + Lr), sy - sag, zz + sw]], 0.028, r.pick(['#a5522c', '#8a4526', '#bf6a35']), { seg: 5, steps: 9, mat: 'matte' }); } }
    /* a slab hanging on by its rebar */ B.push(x0 + dir * 2.4, y0 - 2.6, 122, 0.1).rbox(0, 0, 0, 1.5, 0.7, 2.3, 0.06, '#c4bca9', { mat: 'concrete', ao: 1, rz: -dir * 1.05, rx: 0.12 }).pop(); for (const o of [-0.7, 0, 0.6]) B.tube([[x0 + dir * 0.8, y0 - 0.5, 122 + o], [x0 + dir * 1.9, y0 - 0.8, 122 + o * 1.1], [x0 + dir * 2.3, y0 - 1.6, 122 + o]], 0.03, '#a5522c', { seg: 5, steps: 8 });
    /* conduit nobody has connected */ B.tube([[x0 - dir * 2, y0 - 1.3, 113], [x0 + dir * 1.4, y0 - 1.4, 113], [x0 + dir * 2.8, y0 - 2.4, 113.4], [x0 + dir * 2.6, y0 - 5, 113.2], [x0 + dir * 3.2, y0 - 6.5, 114]], 0.11, SSM.C.orange, { mat: 'gloss', seg: 8, steps: 26 }); };
  torn(140, 1, 13.2, 0.236); torn(215, -1, 7, 0);
  /* road furniture: barricades with stripes, one of them already driven through */
  const stripes = (c, W, H) => { c.fillStyle = '#fff6e6'; c.fillRect(0, 0, W, H); c.fillStyle = SSM.C.cone; for (let i = -2; i < W / H + 2; i += 1.5) { c.beginPath(); c.moveTo(i * H, H); c.lineTo((i + 0.75) * H, H); c.lineTo((i + 1.75) * H, 0); c.lineTo((i + 1) * H, 0); c.fill(); } };
  const barricade = (x, z, ry, y, w = 2.6, o = {}) => { const c = Math.cos(ry), s = Math.sin(ry); B.push(x, y, z, ry); for (const q of [-1, 1]) { B.box(q * w * 0.4, 0, 0, 0.08, 1.7, 0.08, '#e9e3d4', { ao: 1 }).box(q * w * 0.4, 0, 0, 0.1, 0.08, 1.1, '#e9e3d4', { ao: 1 }); B.cyl(q * w * 0.4, 1.7, 0, 0.09, 0.09, 0.05, '#33343c', { ao: 1 }).sphere(q * w * 0.4, 1.84, 0, 0.11, '#ffa21f', { mat: 'lamp', seg: 10 }); } for (const h of [0.55, 0.98, 1.41]) B.box(0, h, 0, w, 0.26, 0.05, '#fff6e6', { ao: 1 }); B.pop(); for (const h of [0.55, 0.98, 1.41]) for (const f of [1, -1]) SSM.sign({ x: x + s * 0.034 * f, y: y + h, z: z + c * 0.034 * f, w, h: 0.26, ry: ry + (f < 0 ? PI : 0), px: 70, draw: stripes }); if (o.solid !== false) SSM.solid.box(x, z, w, 0.5, ry, y + 1.6, 'barricade', y - 0.3); };
  const Y1 = L.decks[0].y, Y2 = L.decks[1].y; barricade(118, 113.2, PI / 2 + 0.12, Y1(118), 3); barricade(118.6, 126.9, PI / 2 - 0.1, Y1(118.6), 3); barricade(112, 128, PI / 2 - 0.75, Y1(112), 2.6, { solid: false }); for (const q of [113, 116.4, 119.8, 123.2, 126.6]) barricade(228, q, -PI / 2 + r.range(-0.1, 0.1), Y2(228), 3, /* the middle three give way, so a car that clears the gap can land */ { solid: q < 114 || q > 126 });
  /* what is left of the middle one */ B.push(122, Y1(122), 121.4, 0.7).rbox(0, 0.02, 0, 2.6, 0.06, 0.26, 0.02, SSM.C.cone, { ao: 1, rz: 0.24 }).rbox(0.9, 0.12, 0.7, 1.7, 0.06, 0.26, 0.02, '#fff6e6', { ao: 1, ry: 0.9, rz: 0.2 }).rbox(-0.7, 0.02, 1, 0.08, 0.08, 1.5, 0.02, '#e9e3d4', { ao: 1, ry: 0.4 }).pop();
  for (let i = 0; i < 9; i++) { cone.add(84 + i * 3.6, Y1(84 + i * 3.6), 112 + i * 0.12, r() * 6); cone.add(84 + i * 3.6, Y1(84 + i * 3.6), 128.4 - i * 0.1, r() * 6); } for (const [cx, cz] of [[-536, 113.6], [-532, 114], [-528, 114.3], [-536, 126.4], [-532, 126], [420, 113.6], [416, 113.9], [233, 114.5], [234, 118], [233.5, 121.8], [234, 125.6]]) cone.add(cx, cx < 200 ? Y1(cx) : Y2(cx), cz, r() * 6);
  /* light towers */ const tower = (x, z, ry, y, up = 5.2) => { B.push(x, y, z, ry).rbox(0, 0.35, 0, 1.1, 0.75, 1.7, 0.12, SSM.C.lemon, { mat: 'gloss', ao: 1 }).rbox(0, 1.1, -0.1, 0.8, 0.14, 1.2, 0.05, '#33343c', { ao: 1 }).cyl(0, 1.2, 0.3, 0.06, 0.09, up, '#c9ccd2', { mat: 'gloss', ao: 1 }); for (const q of [-1, 1]) B.cyl(q * 0.64 + 0.09, 0.32, 0.2, 0.32, 0.32, 0.18, '#22232a', { rz: PI / 2, ao: 1, seg: 14 }).box(q * 0.9, 0.4, -0.7, 0.9, 0.07, 0.09, '#8b8f98', { ao: 1 }).box(q * 1.3, 0, -0.7, 0.1, 0.42, 0.1, '#8b8f98', { ao: 1 }); B.box(0, up + 1.1, 0.3, 1.7, 0.08, 0.08, '#8b8f98', { ao: 1 }); for (const q of [-0.62, 0.62]) for (const h of [0, 0.5]) { B.rbox(q, up + 0.85 + h, 0.42, 0.56, 0.42, 0.16, 0.05, '#33343c', { ao: 1 }).box(q, up + 0.9 + h, 0.51, 0.46, 0.32, 0.02, '#fff1c9', { mat: 'lamp', lum: 1.5 }); } B.pop(); SSM.solid.box(x, z, 1.4, 1.9, ry, y + 1.6, 'machine', y - 0.3); };
  tower(104, 128, PI / 2 + 0.5, Y1(104)); tower(231, 112.6, -PI / 2 - 0.4, Y2(231));
  /* the lone convenience */ { const x = 127.4, z = 128, y = Y1(127.4) - 0.1; B.push(x, y, z, PI + 0.12).rbox(0, 0.1, 0, 1.2, 0.12, 1.2, 0.04, '#3a3c44', { ao: 1 }).rbox(0, 0.2, 0, 1.16, 2.0, 1.16, 0.07, SSM.C.aqua, { mat: 'gloss', ao: 1, top: '#66d8d2' }).rbox(0, 2.18, 0, 1.24, 0.2, 1.24, 0.09, '#fff6e6', { mat: 'gloss', ao: 1 }).rbox(0, 0.3, 0.585, 0.86, 1.82, 0.05, 0.04, '#2fa9a5', { mat: 'gloss', ao: 1 }).cyl(0.42, 2.3, -0.42, 0.05, 0.05, 0.5, '#fff6e6', { ao: 1 }).rbox(0.3, 1.2, 0.63, 0.06, 0.18, 0.05, 0.02, '#e9e3d4', { ao: 1 }); for (const h of [1.78, 1.86, 1.94]) B.box(-0.585, h, 0, 0.02, 0.04, 0.7, '#1d7d7a', { ao: 1 }).box(0.585, h, 0, 0.02, 0.04, 0.7, '#1d7d7a', { ao: 1 }); B.pop(); const f = PI + 0.12; SSM.sign({ x: x + Math.sin(f) * 0.622, y: y + 1.52, z: z + Math.cos(f) * 0.622, w: 0.72, h: 0.36, ry: f, bg: '#fff6e6', fg: '#138f96', px: 200, text: [{ t: 'CORE DUMP', s: 1.4, w: 900 }, { t: 'OCCUPIED SINCE THE LAST SPRINT', s: 0.6 }] }); for (const q of [PI / 2, -PI / 2]) SSM.sign({ x: x + Math.sin(f + q) * 0.6, y: y + 0.85, z: z + Math.cos(f + q) * 0.6, w: 1.02, h: 0.95, ry: f + q, px: 140, bg: '#54cfc9', fg: '#ffffff', font: 'chunky', text: ['CORE', 'DUMP'] }); SSM.solid.box(x, z, 1.25, 1.25, f, y + 2.4, 'toilet', y - 0.3); G.toilet = { x, y, z, ry: f }; }
  /* signs on the last stretch */ const post = (x, z, y, ry, o) => { B.cyl(x - Math.cos(ry) * o.w * 0.35, y, z + Math.sin(ry) * o.w * 0.35, 0.05, 0.05, 2 + o.h, '#8b8f98', { mat: 'gloss', ao: 1 }).cyl(x + Math.cos(ry) * o.w * 0.35, y, z - Math.sin(ry) * o.w * 0.35, 0.05, 0.05, 2 + o.h, '#8b8f98', { mat: 'gloss', ao: 1 }).box(x + Math.sin(ry) * 0.05, y + 2, z + Math.cos(ry) * 0.05, o.w, o.h, 0.04, '#7c808a', { ry, ao: 1 }); SSM.sign(Object.assign({ x: x + Math.sin(ry) * 0.08, y: y + 2, z: z + Math.cos(ry) * 0.08, ry, border: '#17172a' }, o)); };
  post(60, 129.6, Y1(60), -PI / 2, { w: 3, h: 1.6, bg: SSM.C.orange, fg: '#17172a', text: [{ t: 'ROAD ENDS', s: 1.3, w: 900 }, { t: 'WHERE THE SPEC ENDS', s: 0.7 }] }); post(98, 110.6, Y1(98), -PI / 2, { w: 3, h: 1.6, bg: SSM.C.orange, fg: '#17172a', text: [{ t: 'EXPECT DELAYS', s: 1.2, w: 900 }, { t: 'AND EXCEPTIONS', s: 0.9 }] }); post(-524, 129.9, Y1(-524), -PI / 2, { w: 3.4, h: 1.7, bg: SSM.C.gator, fg: '#fff6e6', border: '#fff6e6', text: [{ t: 'I-4 EASTBOUND', s: 1.2, w: 900 }, { t: 'PARTIALLY IMPLEMENTED', s: 0.8 }] }); post(412, 110.2, Y2(412), PI / 2, { w: 3.4, h: 1.7, bg: SSM.C.gator, fg: '#fff6e6', border: '#fff6e6', text: [{ t: 'I-4 WESTBOUND', s: 1.2, w: 900 }, { t: 'NO KNOWN ROUTE', s: 0.8 }] });
  B.done(); cone.done(); lamp.done(); G.cone = cone;
};

/* ================= 7. water ================= */
const WATERH = `varying vec4 vW; varying vec3 vShal; varying vec3 vDeep; uniform vec3 uSkyH,uSkyZ; uniform float uStorm; uniform sampler2D uW2; float gFoam; float gF; vec3 gRef; float gDuck;\n`;
const WATER = `{ float dep=vW.x,duck=vW.y,sea=vW.w; vec2 wd=uWindDir*uTime; float rough=0.35+uWind*0.55;
  vec2 w1=texture2D(uW2,P*0.031+wd*0.012).rg-0.5,w2=texture2D(uW2,P.yx*vec2(0.093,-0.093)+wd.yx*vec2(0.022,0.017)).rg-0.5,w3=texture2D(uW2,P*0.27-wd*0.045).rg-0.5,w4=texture2D(uW2,mat2(0.8,0.6,-0.6,0.8)*P*0.71+wd*0.10).rg-0.5; w2=vec2(-w2.y,w2.x);
  float calm=mix(1.0,0.35,duck)*mix(0.55,1.0,sea); vec2 s=(w1*0.55*sea+w2*0.75+w3*0.55*fM+w4*0.40*fN)*rough*calm; float flat1=1.0/(1.0+D*0.006); gW=vec3(s.x,0.0,s.y)*mix(0.35,1.0,flat1);
  vec3 N=normalize(vec3(gW.x,1.0,gW.z)),V=eyeV/D; float nv=clamp(dot(N,V),0.0,1.0); gF=0.03+mix(0.52,0.34,duck)*pow(1.0-nv,4.0); gF*=mix(1.0,0.62,smoothstep(0.0,1.0,rough*0.4)); vec3 R=reflect(-V,N); R.y=abs(R.y);
  float cl=smoothstep(0.42,0.75,texture2D(uN,R.xz/(R.y+0.25)*0.045+uTime*0.0015).r); gRef=mix(uSkyH,uSkyZ,pow(clamp(R.y,0.0,1.0),0.55)); gRef=mix(gRef,mix(uSkyH*1.12,uSkyH*0.7,uStorm),cl*0.55*smoothstep(0.05,0.35,R.y));
  /* small and swampy water mirrors its trees more than the sky */ gRef*=mix(mix(vec3(0.55,0.68,0.62),vec3(1.0),smoothstep(0.0,0.25,sea)),vec3(0.15,0.19,0.11),duck);
  /* the garden's lake lies in a ring of tall trees, and still water shows them upside down: follow the mirrored line of sight to the bank and see whether it meets a tree or passes over it */
  float own=step(abs(P.x-159.6),62.0)*step(abs(P.y-403.0),44.0); if(own>0.5){ vec2 ax=vec2(56.0,32.0),dr=normalize(R.xz+vec2(1e-5,0.0)),o0=(P-vec2(159.6,403.0))/ax,d0=dr/ax; float qa=dot(d0,d0),qb=dot(o0,d0),qc=dot(o0,o0)-1.0,t0=(sqrt(max(qb*qb-qa*qc,0.0))-qb)/qa+5.0; vec2 hit=P+dr*max(t0,2.0); float al=dot(hit,vec2(0.93,0.71)),el=R.y/max(length(R.xz),1e-3)*max(t0,2.0);
    vec4 tn=texture2D(uN,vec2(al*0.019,0.37)),tm=texture2D(uN,vec2(al*0.083,0.11)); float top=4.5+9.0*tn.r+4.5*tm.g,tree=(1.0-smoothstep(top*0.72,top,el))*mix(0.96,0.72,smoothstep(1.5,5.0,el)*smoothstep(0.35,0.6,tm.r)); float sky=dot(uSkyH,vec3(0.34));
    gRef=mix(gRef,mix(vec3(0.030,0.058,0.034),vec3(0.085,0.150,0.062),smoothstep(1.0,top,el)+0.4*(tm.b-0.5))*sky*1.25,tree); gF=max(gF,tree*mix(0.12,0.88,pow(1.0-nv,3.0))); /* what is left of the sky in it is seen through brown water */ gRef*=mix(vec3(0.72,0.70,0.62),vec3(1.0),tree); }
  float k=1.0-exp(-max(dep,0.0)*mix(0.55,1.6,duck)); vec3 body=mix(vShal,vDeep,smoothstep(0.0,1.0,k)); body*=0.82+0.7*(texture2D(uW2,P*0.093+wd*0.02).b-0.25)*calm; body*=mix(1.0,0.42,uStorm);
  /* foam: a lapping edge, breakers on the ocean side, whitecaps in a blow */ vec4 fm=texture2D(uN,P*0.071-wd*0.012); vec2 wq=vec2(fm.r,fm.g)*0.34; vec4 fn=texture2D(uN,P*0.19+wd*0.03+wq),fo=texture2D(uN,P*0.47-wd*0.02+wq.yx); float lace=smoothstep(0.42,0.0,fn.b)*0.55+smoothstep(0.45,0.0,fo.b)*0.35+0.35*fo.g;
  float edge=(1.0-smoothstep(0.0,0.10+0.16*fm.r+0.08*sin(uTime*0.8+P.y*0.09+P.x*0.05),dep)); gFoam=edge*mix(0.35,0.95,sea)*(1.0-duck);
  float ph=dep*2.1+uTime*0.42+fm.r*2.2+sin(P.y*0.021)*1.2; float br=smoothstep(0.80,1.0,sin(ph*2.0)*0.5+0.5)*smoothstep(2.6,0.4,dep)*step(0.02,dep); br*=1.0+0.8*smoothstep(0.6,2.0,uWind); gFoam=max(gFoam,br*(0.12+lace)*sea*1.15); gFoam=max(gFoam,sea*smoothstep(2.8,0.3,dep)*smoothstep(0.5,1.4,uWind)*(0.30+1.1*lace)*(0.7+0.4*sin(ph*2.0)));
  gFoam=max(gFoam,sea*smoothstep(0.62,0.80,texture2D(uN,P*0.045+wd*0.02).r*0.6+fm.g*0.4)*lace*smoothstep(0.7,2.0,uWind)*1.2); gFoam*=(1.0-0.35*(1.0-fM))*(1.0-0.7*own);
  /* duckweed */ gDuck=0.0; if(duck>0.01){ vec4 d0=texture2D(uN,P.yx*0.0093+0.41),d1=texture2D(uN,mat2(0.8,0.6,-0.6,0.8)*P*0.031+d0.rg*0.35),d2=texture2D(uN,P*2.7); gDuck=smoothstep(0.50,0.56,d1.r*0.55+d0.r*0.38+fm.r*0.12+0.25*(1.0-smoothstep(0.0,0.7,dep))*duck)*duck; gDuck*=mix(1.0,smoothstep(0.03,0.16,d2.b),fN); vec3 dc=mix(${lin('#5f8a28')},${lin('#93b83e')},d2.a*fN+0.5*(1.0-fN)); body=mix(body,dc*(0.75+0.4*fm.g),gDuck); }
  body=mix(body,vec3(0.93,0.95,0.92)*mix(1.0,0.82,uStorm),clamp(gFoam,0.0,1.0)); gR=mix(0.10,0.9,max(gFoam,gDuck)); gR=mix(gR,0.24,(1.0-fM)*0.8);
  diffuseColor.rgb=body; diffuseColor.a=clamp(mix(mix(0.30,0.62,duck),1.0,1.0-exp(-max(dep,0.0)*mix(0.95,2.4,duck)))+gF*0.6+gFoam+gDuck,0.0,1.0)*smoothstep(-0.05,0.02,dep); gF*=(1.0-clamp(gFoam,0.0,1.0))*(1.0-gDuck*0.9); }`;
const buildWater = () => {
  G.tex.ripples = makeRipples(); const w = G.water = { uSkyH: { value: new T.Color('#d8ecf0') }, uSkyZ: { value: new T.Color('#4aa6e0') }, uStorm: { value: 0 }, uW2: { value: G.tex.ripples }, uWind: U.uWind, uWindDir: U.uWindDir };
  const m = surface('water', WATERH + 'uniform float uWind; uniform vec2 uWindDir;\n', WATER, { uni: w, varyV: 'attribute vec4 aW; attribute vec3 aShal; attribute vec3 aDeep; varying vec4 vW; varying vec3 vShal; varying vec3 vDeep;\n', vert: `vW=aW; vShal=aShal; vDeep=aDeep; { vec2 q=(modelMatrix*vec4(transformed,1.0)).xz; float a=aW.z*(0.10+0.42*uWind); transformed.y+=a*(sin(q.x*0.11+uTime*0.9)+0.6*sin(q.x*0.06+q.y*0.13-uTime*1.1)+0.45*sin(q.x*0.21-q.y*0.17+uTime*1.7)); }`,
    more: (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', '/* murky water swallows most of the sun\'s glare */ outgoingLight/=1.0+max(max(outgoingLight.r,outgoingLight.g)-0.32,0.0)*2.4*vW.y; outgoingLight=outgoingLight*(1.0-gF)+gRef*gF;\n#include <opaque_fragment>'); } }); m.transparent = true; m.envMapIntensity = 0.25;
  const LOOK = { sea: ['#4fe0cf', '#007aa3', 0], lake: ['#46c4b8', '#0f7296', 0.0], pond: ['#58b08c', '#1c6f6c', 0.18], moat: ['#53d0d6', '#1590b4', 0], swamp: ['#565a2a', '#1b2818', 1], ret: ['#6f9a6a', '#2f5f58', 0.35], garden: ['#454a30', '#0c1a17', 0.08] };
  const mk = () => ({ p: [], n: [], w: [], s: [], d: [], i: [] }), vert = (C, x, z, look, amp, sea, depth) => { const [a, b, duck] = LOOK[look], q = new T.Color(a), r = new T.Color(b); C.p.push(x, L.waterY, z); C.n.push(0, 1, 0); C.w.push(depth != null ? depth : L.waterY - L.baseY(x, z), duck, amp, sea); C.s.push(q.r, q.g, q.b); C.d.push(r.r, r.g, r.b); };
  const finish = (C, name) => { const g = new T.BufferGeometry(); [['position', 'p', 3], ['normal', 'n', 3], ['aW', 'w', 4], ['aShal', 's', 3], ['aDeep', 'd', 3]].forEach(([a, k, n]) => g.setAttribute(a, new T.Float32BufferAttribute(C[k], n))); g.setIndex(C.p.length / 3 > 65535 ? new T.Uint32BufferAttribute(C.i, 1) : new T.Uint16BufferAttribute(C.i, 1)); g.computeBoundingSphere(); const me = new T.Mesh(g, m); me.name = name; me.receiveShadow = true; me.renderOrder = 2; SSM.world.add(me); return me; };
  /* ocean */ const O = mk(), rng1 = (a, b, s) => { const o = []; for (let v = a; v < b; v += s) o.push(v); return o; }, xs = [...rng1(518, 542, 2.4), ...rng1(542, 590, 5), ...rng1(590, 760, 8), 800, 880, 1000, 1250, 1700], zs = [-1400, -900, -650, -500, ...rng1(-440, 480, 8), 500, 650, 900, 1450];
  zs.forEach(z => xs.forEach(x => { const d = L.waterY - L.baseY(x, z), far = x > 770 || z < -430 || z > 470; vert(O, x, z, 'sea', far ? 0 : smooth(d / 4), 1, d); })); for (let a = 0; a < zs.length - 1; a++) for (let c = 0; c < xs.length - 1; c++) { const q = a * xs.length + c; O.i.push(q, q + xs.length, q + 1, q + 1, q + xs.length, q + xs.length + 1); }
  G.meshes.ocean = finish(O, 'ocean');
  /* everything inland in one mesh */ const I = mk(); L.waters.forEach(o => { const look = LOOK[o.id] ? o.id : 'ret', seg = 56, r0 = o.inner ? o.inner - 0.4 : 0, rs = o.inner ? [r0, r0 + 1, r0 + 2, r0 + 4, o.r - 2, o.r - 0.6, o.r + 0.4] : [0, o.r * 0.5, o.r - 5, o.r - 3.5, o.r - 2, o.r - 1, o.r - 0.2, o.r + 0.6], b = I.p.length / 3; rs.forEach(r => { for (let k = 0; k <= seg; k++) { const a = k / seg * TAU; vert(I, o.x + Math.cos(a) * r, o.z + Math.sin(a) * r, look, o.id === 'lake' ? 0.03 : 0, o.id === 'lake' ? 0.25 : 0); } }); for (let a = 0; a < rs.length - 1; a++) for (let c = 0; c < seg; c++) { const q = b + a * (seg + 1) + c; I.i.push(q, q + 1, q + seg + 1, q + 1, q + seg + 2, q + seg + 1); } });
  { const st = 2.6, nx = Math.ceil((L.swamp.x1 + 672) / st), nz = Math.ceil((472 - 286) / st), id = {}; const at = (i, j) => { const k = i + '_' + j; if (id[k] == null) { id[k] = I.p.length / 3; const x = -672 + i * st, z = 286 + j * st; vert(I, x, z, 'swamp', 0, 0); } return id[k]; }; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let d = -9; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) d = Math.max(d, L.waterY - L.baseY(-672 + (i + a) * st, 286 + (j + b) * st)); if (d < -0.45) continue; const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), e = at(i + 1, j + 1); I.i.push(a, c, b, b, c, e); } }
  G.meshes.inland = finish(I, 'inland');
  /* the garden's lake: squares of two metres wherever there is water, or nearly */
  { const Q = mk(), st = 2, id = {}, at = (i, j) => { const k = i + '_' + j; if (id[k] == null) { id[k] = Q.p.length / 3; vert(Q, 102 + i * st, 364 + j * st, 'garden', 0.02, 0.22); } return id[k]; }; for (let j = 0; j < 38; j++) for (let i = 0; i < 58; i++) { let d = -9; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) d = Math.max(d, L.waterY - L.baseY(102 + (i + a) * st, 364 + (j + b) * st)); if (d < -0.02) continue; const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), e = at(i + 1, j + 1); Q.i.push(a, c, b, b, c, e); } G.meshes.gardenLake = finish(Q, 'garden:water'); }
  /* the pool at the bottom of the sinkhole */ const K = mk(); [0, 6, 12, 17, 20].forEach(r => { for (let k = 0; k <= 40; k++) { const a = k / 40 * TAU; vert(K, Math.cos(a) * r, Math.sin(a) * r, 'moat', 0, 0, r < 14 ? 1.2 : r < 18 ? 0.35 : 0.02); } }); for (let a = 0; a < 4; a++) for (let c = 0; c < 40; c++) { const q = a * 41 + c; K.i.push(q, q + 1, q + 41, q + 1, q + 42, q + 41); } const pool = G.meshes.pool = finish(K, 'pool'); pool.position.set(S.sinkhole.x, -14, S.sinkhole.z); pool.visible = false;
};

/* ================= 8. the sinkhole ================= */
const buildSink = (mat) => {
  const H = S.sinkhole, r = rng(17), box = HOLE, ang = []; for (let i = 0; i < 116; i++) ang.push(i / 116 * TAU); for (const x of [box.x0, box.x1]) for (const z of [box.z0, box.z1]) ang.push((Math.atan2(z - H.z, x - H.x) + TAU) % TAU); ang.sort((a, b) => a - b); const N = ang.length;
  const jag = ang.map((a, i) => 0.55 * Math.sin(a * 9 + 1) + 0.4 * Math.sin(a * 23) + (i % 2 ? 0.28 : -0.28) + r.range(-0.3, 0.3)), edge = ang.map(a => { const c = Math.cos(a), s = Math.sin(a); return Math.min(c > 0 ? (box.x1 - H.x) / c : c < 0 ? (box.x0 - H.x) / c : 1e9, s > 0 ? (box.z1 - H.z) / s : s < 0 ? (box.z0 - H.z) / s : 1e9); });
  const WALL = [0, 0.07, 0.16, 0.27, 0.38, 0.5, 0.62, 0.73, 0.83, 0.92, 1], M = 4 + WALL.length + 4, pos = new Float32Array(N * M * 3), nor = new Float32Array(N * M * 3), idx = []; for (let a = 0; a < M - 1; a++) for (let i = 0; i < N; i++) { const p = a * N + i, q = a * N + (i + 1) % N; idx.push(p, p + N, q, q, p + N, q + N); }
  const g = new T.BufferGeometry(), pa = new T.BufferAttribute(pos, 3), na = new T.BufferAttribute(nor, 3); pa.setUsage(T.DynamicDrawUsage); na.setUsage(T.DynamicDrawUsage); g.setAttribute('position', pa); g.setAttribute('normal', na); g.setIndex(idx); g.boundingSphere = new T.Sphere(new T.Vector3(180, -8, 120), 62); const me = new T.Mesh(g, mat); me.name = 'sinkhole'; me.receiveShadow = true; me.castShadow = true; me.matrixAutoUpdate = false; SSM.world.add(me); G.meshes.sink = me;
  /* broken slabs of car park round the rim, and rubble that went down with it */
  const B = SSM.build('slab'); B.slab(0, 0, 0, [[-0.5, -0.32], [-0.1, -0.52], [0.42, -0.4], [0.52, 0.12], [0.2, 0.5], [-0.38, 0.42]], 0.05, '#4c4b52', { ao: 1, mat: 'matte' }).slab(0, -0.13, 0, [[-0.48, -0.3], [-0.1, -0.5], [0.4, -0.38], [0.5, 0.1], [0.18, 0.47], [-0.36, 0.4]], 0.13, '#c9bfa8', { ao: 1, mat: 'matte' }); const sg = B.geometries().matte, n = 84, im = new T.InstancedMesh(sg, SSM.mats.matte, n); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.name = 'sinkslabs'; im.visible = false; SSM.world.add(im); G.meshes.slabs = im;
  const bits = []; for (let i = 0; i < n; i++) bits.push({ a: r() * TAU, rim: i < 56, s: r.range(1.1, 3.1), t: r.range(0.1, 0.75), o: r.range(-0.6, 1.3), ry: r() * TAU, f: Math.sqrt(r()) * 17, y: r.range(0, 0.4), k: r.range(0.03, 0.3) });
  /* pipes and cables left sticking out: buried until the hole reaches them */ const D = SSM.build('sinkpipes'), pipe = (a, y, len, rad, col, o = {}) => { const c = Math.cos(a), s = Math.sin(a), d0 = 25, d1 = 24 - 4.5 * inv(0, -17, y) - len, q = [[H.x + c * d0, y, H.z + s * d0], [H.x + c * (d0 + d1) / 2, y - 0.05, H.z + s * (d0 + d1) / 2], [H.x + c * d1, y - (o.sag || 0) * 0.3, H.z + s * d1]]; if (o.sag) q.push([H.x + c * (d1 - 0.8), y - o.sag, H.z + s * (d1 - 0.8)]); D.tube(q, rad, col, { seg: 10, steps: 18, mat: 'gloss' }); if (!o.sag) D.torus(H.x + c * (d1 + 0.1), y - 0.04, H.z + s * (d1 + 0.1), rad * 1.15, rad * 0.22, col, { rz: PI / 2, ry: -a, seg: 14, mat: 'gloss' }); };
  pipe(0.7, -3.2, 1.6, 0.42, SSM.C.teal); pipe(2.3, -4.4, 1.9, 0.55, '#c9c3b5'); pipe(3.9, -2.4, 1.2, 0.3, SSM.C.cone); pipe(5.2, -3.6, 1.5, 0.36, '#b5563c'); for (const [a, y, c] of [[1.4, -2.1, '#ff7a1a'], [1.46, -2.2, '#ffd23f'], [1.52, -2.05, '#4cc9c4'], [4.5, -2.3, '#ff8fb1'], [4.56, -2.2, '#ff7a1a'], [3.1, -1.6, '#17172a']]) pipe(a, y, 0.5, 0.06, c, { sag: 4 + r() * 4 }); const pg = D.done(); pg.visible = false;
  const m4 = new T.Matrix4(), q4 = new T.Quaternion(), qb = new T.Quaternion(), e4 = new T.Euler(), v3 = new T.Vector3(), s3 = new T.Vector3();
  const set = (k) => { const R = H.r * (0.35 + 0.65 * k), open = k > 0, dp = H.depth * k, jk = Math.min(1, k * 3); G.uni.uSk.value.w = k;
    for (let i = 0; i < N; i++) { const c = Math.cos(ang[i]), s = Math.sin(ang[i]), j = jag[i] * jk, rad = []; const E = edge[i], r0 = Math.min(E - 1, R + 6); rad.push([E, 0], [lerp(E, r0, 0.6), 0], [r0, 0], [R + 0.5 + j, open ? -0.02 * k : 0]);
      WALL.forEach((t, w) => { const ledge = open && w > 1 && w < 10 ? 0.35 * Math.sin(w * 2.4 + ang[i] * 5) * jk : 0; rad.push([R - 4.5 * t + j * (1 - t * 0.7) + ledge, -dp * smooth(t)]); }); const f = Math.max(0.6, R - 4.5); rad.push([f * 0.8, -dp + 0.05 * Math.sin(i * 1.7)], [f * 0.5, -dp + 0.04 * Math.sin(i * 0.9)], [f * 0.22, -dp], [0.01, -dp]);
      for (let a = 0; a < M; a++) { const o = (a * N + i) * 3; pos[o] = H.x + c * rad[a][0]; pos[o + 1] = rad[a][1]; pos[o + 2] = H.z + s * rad[a][0]; } }
    for (let a = 0; a < M; a++) for (let i = 0; i < N; i++) { const o = (a * N + i) * 3, u = (Math.max(0, a - 1) * N + i) * 3, d = (Math.min(M - 1, a + 1) * N + i) * 3, l = (a * N + (i + N - 1) % N) * 3, q = (a * N + (i + 1) % N) * 3; const ax = pos[d] - pos[u], ay = pos[d + 1] - pos[u + 1], az = pos[d + 2] - pos[u + 2], bx = pos[q] - pos[l], by = pos[q + 1] - pos[l + 1], bz = pos[q + 2] - pos[l + 2]; let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const m = Math.hypot(nx, ny, nz); if (m < 1e-6 || a === 0 || a >= M - 2) { nx = 0; ny = 1; nz = 0; } else { const w = ny < 0 ? -1 / m : 1 / m; nx *= w; ny *= w; nz *= w; } nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz; }
    pa.needsUpdate = na.needsUpdate = true; im.visible = open; pg.visible = k > 0.8;
    if (open) bits.forEach((b, i) => { const c = Math.cos(b.a), s = Math.sin(b.a), grow = smooth((k - b.k * 0.5) / 0.08); let d, y, tilt; if (b.rim) { d = R + b.o; tilt = b.t * Math.min(1, k * 2.2) * (b.o < 0.6 ? 1 : 0.35); y = b.o < 0.2 ? -0.25 - 0.4 * b.t : 0.06 + 0.1 * b.t; } else { d = Math.min(b.f, R - 4); y = -dp + 0.15 + b.y; tilt = b.t * 1.2; } q4.setFromEuler(e4.set(0, -b.a + PI / 2, 0, 'YXZ')).multiply(qb.setFromEuler(e4.set(-tilt, 0, (b.t - 0.4) * 0.4, 'YXZ'))).multiply(qb.setFromEuler(e4.set(0, b.ry, 0, 'YXZ'))); const sc = b.s * grow; m4.compose(v3.set(H.x + c * d, y, H.z + s * d), q4, s3.set(sc, Math.max(0.001, Math.min(sc, 1.6)), sc)); im.setMatrixAt(i, m4); }); im.instanceMatrix.needsUpdate = true;
    const p = G.meshes.pool; if (p) { p.visible = k > 0.55; p.position.y = -dp + lerp(-0.4, 0.42, smooth((k - 0.55) / 0.4)); const q = Math.max(0.2, (R - 3.6) / 20); p.scale.set(q, 1, q); } };
  G.setSink = set; set(SSM.sink || 0); SSM.on('sink', set);
};

/* ================= 9. litter on Slop Mountain, woods beyond the map ================= */
const buildSlop = () => {
  const r = rng(909), cols = ['#ff4fa0', '#27c4d6', '#ffd21f', '#8a5cf0', '#b9ee3a', '#fff3e2', '#ff7a1a'], s = S.slop, B = SSM.build('slopbits');
  for (let i = 0; i < 520; i++) { const a = r() * TAU, d = 9 + Math.sqrt(r()) * 74, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d; if (planAt(planD, 0, x, z) > 90) continue; const y = L.baseY(x, z), q = r.range(0.35, 1.5) * (r.chance(0.08) ? 2 : 1), c = r.pick(cols), o = { rx: r.range(-0.8, 0.8), ry: r() * TAU, rz: r.range(-0.8, 0.8), mat: r.chance(0.6) ? 'gloss' : 'matte', ao: 1 }, k = r();
    if (k < 0.45) B.box(x, y - q * 0.25, z, q, q * r.range(0.3, 0.9), q * r.range(0.5, 1.1), c, o); else if (k < 0.72) B.ico(x, y + q * 0.1, z, q * 0.5, c, Object.assign(o, { detail: 1, sy: 0.7 })); else if (k < 0.88) B.box(x, y + 0.05, z, q * 1.6, 0.04, q, c, o); else B.cyl(x, y - q * 0.2, z, q * 0.35, q * 0.35, q, c, Object.assign(o, { seg: 10 })); }
  G.meshes.slop = B.done();
};
const buildWoods = () => {
  /* A quilt of tree crowns: a height field that starts at the edge of the playable map and runs to the horizon. */
  const line = SSM.path([[488, -424], [-664, -424], [-664, 464], [488, 464]], { radius: 40 }), out = [0, 0.8, 3, 6, 9.5, 14, 20, 28, 40, 58, 85, 130, 220, 420, 800], step = 3.4, n = Math.ceil(line.length / step), P = [], N = [], C = [], I = [], hash = (i, j) => { const q = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return q - Math.floor(q); };
  const crown = (x, z) => { let h = 0, id = 0; for (const [cs, ht] of [[8.5, 9], [19, 13]]) { const i0 = Math.floor(x / cs), j0 = Math.floor(z / cs); for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) { const a = hash(i, j), b = hash(i + 57, j + 91), cx = (i + 0.2 + a * 0.6) * cs, cz = (j + 0.2 + b * 0.6) * cs, R = cs * (0.5 + 0.35 * b), d = Math.hypot(x - cx, z - cz) / R; if (d < 1) { const v = ht * (0.62 + 0.5 * a) * (0.45 + 0.55 * Math.sqrt(1 - d * d)); if (v > h) { h = v; id = a; } } } } return [Math.max(h, 2.2), id]; };
  const A = new T.Color('#2f6b35'), B2 = new T.Color('#6f9a3a'), D = new T.Color('#1d4d37'), q = new T.Color(), far = new T.Color('#5f8f6a');
  for (let i = 0; i <= n; i++) { const p = line.at(i * line.length / n, 0); out.forEach((o, k) => { const w = SSM.noise2(i * 0.09, 3) * 7, rx = -Math.cos(p.ry), rz = Math.sin(p.ry), d = o + w, x = p.x + rx * d, z = p.z + rz * d; const end = smooth(Math.min(i, n - i) * step / 70); let [h, id] = crown(x, z); h *= end; const farK = smooth((k - 6) / 4); h = lerp(h, 9 + SSM.noise2(x * 0.011, z * 0.011) * 5, farK * end); id = lerp(id, 0.4, farK); const y = k === 0 ? 0 : k === 1 ? h * 0.42 : h * lerp(1, 1.25, k / 14); P.push(x, y - 0.3, z); N.push(0, 1, 0); q.copy(A).lerp(B2, id).lerp(D, clamp(1 - y / 7) * 0.8).lerp(far, clamp(k - 9) / 5 * 0.5 * clamp((k - 8) / 5)); C.push(q.r, q.g, q.b); }); }
  const w = out.length; for (let i = 0; i < n; i++) for (let k = 0; k < w - 1; k++) { const a = i * w + k; I.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); { const nn = g.attributes.normal; if (nn.getY(w * 40 + 8) < 0) { for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } g.setIndex(I); g.computeVertexNormals(); } } g.computeBoundingSphere(); const me = new T.Mesh(g, G.mats.woods); me.name = 'woods'; me.matrixAutoUpdate = false; SSM.world.add(me); G.meshes.woods = me;
};

/* ================= 10. the garden's land ================= */
/* The garden website paints its ground as one big picture. That picture (without its light) is laid over our own land here, in
   the same shader, so town grass and garden grass are one surface and there is no seam to flicker. Close to, it is not sharp
   enough, so a photograph of each surface, taken in the garden, is multiplied in: bark on the bark, needles on the needles.
   `edges` holds distances to the kerb and to the garden's outline; see tools/build-garden-ground.js. */
const GG = SSM.gardenGround, KINDS = ['chips', 'grass', 'needles', 'creeper', 'litter', 'concrete', 'gravel'], FIT = [13.6, 19, 17, 16, 19, 18, 6.7];
const picture = (url) => { const i = new Image(); i.src = url; return i.decode().then(() => i); };
/* start unpacking the pictures now; they are needed only when the land is laid */
const pics = Promise.all([GG.picture.url, GG.kinds, GG.edges, GG.samples.pavers.url, ...KINDS.map(k => GG.samples[k].url)].map(picture)); pics.catch(() => {});
const GARDENH = `uniform sampler2D uGp,uGk,uGe,uGv; uniform highp sampler2DArray uGs;
  vec3 bit(vec2 p,float n,float size,float turn){ vec3 a=texture(uGs,vec3(p/size,n)).rgb; ${LOW ? '' : 'if(turn>0.02) a=mix(a,texture(uGs,vec3(vec2(-p.y,p.x)/(size*1.21),n)).rgb,turn);'} return a; }
  float sg(vec2 p,vec2 a,vec2 b){ vec2 d=b-a; return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.0,1.0)); }   /* metres from a point to a line */
`;
const mean = (k) => `vec3(${GG.samples[k].mean.map(v => num(Math.max(v, 0.02))).join(',')})`;
const [C0, D0, C1, D1] = GG.picture.box, GSZ = L.garden.s;
const GARDEN = `
{ vec4 ed=texture2D(uGe,(P-vec2(100.0,250.0))/vec2(120.0,210.0)); float tar=(ed.r*255.0-128.0)/63.0,yard=(ed.g*255.0-128.0)/16.0; float under=1.0-smoothstep(-0.44,-0.28,vWPos.y+(nC.g-0.5)*0.08),damp1=1.0-smoothstep(-0.30,0.02,vWPos.y+(nB.r-0.5)*0.22);
  vec2 g0=vec2(567.0,700.0)+(vec2(160.0,338.0)-P)/${num(GSZ)},puv=(g0-vec2(${num(C0)},${num(D0)}))/vec2(${num(C1 - C0)},${num(D1 - D0)}); vec4 q1=texture2D(uN,P*0.31+0.6); float turn=smoothstep(0.42,0.60,nC.r*0.6+q1.r*0.4);
  float close=1.0-smoothstep(${LOW ? '3.0,9.0' : '5.0,17.0'},D);
  /* outside the fence the garden's own lawn carries on for a while, and only further off turns into the town's pasture: so the garden has no edge */
  vec2 bx=abs(P-vec2(160.4,338.0))-vec2(22.0,36.0); float dl=length(max(bx,0.0))+(nA.r-0.5)*16.0+(nB.g-0.5)*6.0,turf=(1.0-smoothstep(10.0,32.0,dl))*(1.0-smoothstep(362.0,384.0,P.y)*smoothstep(26.0,36.0,abs(P.x-160.0)))*(1.0-dirt);
  if(turf>0.003){ vec3 w=vec3(0.136,0.210,0.066)*mix(vec3(0.78,0.86,0.76),vec3(1.18,1.08,0.95),smoothstep(0.25,0.75,nA.g*0.45+nB.r*0.55))*(0.78+0.44*smoothstep(0.25,0.75,nB.g))*(0.84+0.32*nC.g); if(close>0.0) w=mix(w,w*bit(vec2(g0.x,-g0.y),1.0,${num(FIT[1])},turn)/${mean('grass')},close); w*=1.0+0.20*pow(1.0-ndv,3.0)*(1.0-uWet*0.6); c=mix(c,w,turf); gW=mix(gW,vec3(nC.g-0.5,0.0,q1.g-0.5)*0.34*fN,turf); }
  /* the wood on either side: old needles and leaves over the grass, thicker in some places than in others */
  float wood=smoothstep(22.0,29.0,abs(P.x-160.0)+(nA.r-0.5)*12.0)*smoothstep(296.0,310.0,P.y+(nA.g-0.5)*16.0)*(1.0-smoothstep(366.0,378.0,P.y)*0.7)+smoothstep(434.0,440.0,P.y); wood*=1.0-smoothstep(16.0,22.0,abs(P.x-160.0)-38.0+(nB.g-0.5)*10.0)*0.85; wood=clamp(wood,0.0,1.0)*smoothstep(0.33,0.52,nB.r*0.5+nA.b*0.25+nC.g*0.35)*smoothstep(0.0,3.0,tar+0.6)*(1.0-dirt);
  if(wood>0.003){ float lv=smoothstep(0.40,0.62,nA.g*0.6+nB.g*0.4); vec3 w=mix(${mean('needles')}*vec3(0.92,0.84,0.60),${mean('litter')}*vec3(1.05,0.95,0.70),lv)*(0.75+0.55*nC.g+0.25*q1.g); if(close>0.0) w=mix(w,mix(bit(P,2.0,1.06,turn)*vec3(0.94,0.80,0.60),bit(P,4.0,1.18,turn)*vec3(1.05,0.95,0.72),lv)*(0.8+0.4*nC.g),close); c=mix(c,w*0.92,wood*0.86); gW*=1.0-0.7*wood; }
  /* the garden */
  float in1=smoothstep(-1.6,1.1,yard+ragged*3.4)*smoothstep(0.0,0.02,min(puv.x,1.0-puv.x))*smoothstep(0.0,0.02,min(puv.y,1.0-puv.y));
  if(in1>0.002){ vec3 far1=texture2D(uGp,puv).rgb,p1=far1; float rough1=0.93;
    vec2 kv=vec2(puv.x,clamp(puv.y,0.001,0.999)*0.5); vec3 a1=texture2D(uGk,kv).rgb,b1=texture2D(uGk,kv+vec2(0.0,0.5)).rgb;
    float near1=max(close,min(1.0,a1.g*1.6)*(1.0-smoothstep(${LOW ? '8.0,18.0' : '16.0,38.0'},D)));   /* the pattern of the paving is seen from further off than leaves and grass */
    if(near1>0.0){ /* let the edges of beds and lawns fray a little, but never the edges of paving */
      vec2 fr=((nC.rg-0.5)*5.0+(q1.rg-0.5)*2.4)/vec2(${num(C1 - C0)},${num((D1 - D0) * 2)}); vec3 a2=texture2D(uGk,kv+fr).rgb,b2=texture2D(uGk,kv+vec2(0.0,0.5)+fr).rgb; if(a1.g+a2.g+b1.b+b2.b<0.02){ a1=a2; b1=b2; }
      float gv=min(b1.r,min(b1.g,b1.b)); b1-=gv; float gr=max(0.0,1.0-dot(a1,vec3(1.0))-dot(b1,vec3(1.0))-gv); vec2 q0=vec2(g0.x,-g0.y); vec3 t=vec3(0.0);
      if(a1.r>0.01) t+=a1.r*bit(q0,0.0,${num(FIT[0])},turn)/${mean('chips')}; if(gr>0.01) t+=gr*bit(q0,1.0,${num(FIT[1])},turn)/${mean('grass')}; if(a1.b>0.01) t+=a1.b*bit(q0,2.0,${num(FIT[2])},turn)/${mean('needles')}; if(b1.r>0.01) t+=b1.r*bit(q0,3.0,${num(FIT[3])},turn)/${mean('creeper')}; if(b1.g>0.01) t+=b1.g*bit(q0,4.0,${num(FIT[4])},turn)/${mean('litter')}; if(b1.b>0.01) t+=b1.b*bit(q0,5.0,${num(FIT[5])},0.0)/${mean('concrete')}; if(gv>0.01) t+=gv*bit(q0,6.0,${num(FIT[6])},0.0)/${mean('gravel')};
      vec2 pv0=vec2(g0.x,1350.0-g0.y)/43.0; if(a1.g>0.01) t+=a1.g*texture2D(uGv,pv0).rgb/${mean('pavers')};
      p1=mix(far1,textureLod(uGp,puv,3.0).rgb*t,near1); }
    rough1=mix(rough1,0.95,a1.g+b1.b*0.5); float gvl=min(b1.r,min(b1.g,b1.b)),dry=clamp(a1.r+a1.b+max(0.0,b1.g-gvl),0.0,1.0); p1*=mix(mix(mix(vec3(0.92,0.96,0.66)*(0.78+0.44*smoothstep(0.25,0.75,nB.g)),vec3(0.90,0.94,0.72),clamp(b1.r-gvl,0.0,1.0)),mix(vec3(0.88,0.86,0.80),vec3(0.94,0.82,0.68),a1.g),clamp(a1.g+b1.b,0.0,1.0)),vec3(0.92,0.80,0.70),dry); p1*=0.94+0.12*nA.r; float gh=dot(p1,vec3(0.3,0.6,0.1)); /* grass seen low shows its lit tips, as ours does */ p1*=1.0+0.20*pow(1.0-ndv,3.0)*(1.0-uWet*0.6)*(1.0-a1.g)*(1.0-b1.b)*(1.0-dry*0.8);
    c=mix(c,p1,in1); gR=mix(gR,rough1,in1); gW=mix(gW,vec3(nC.g-0.5,0.0,q1.g-0.5)*mix(0.34,0.10,a1.g+b1.b)*fN,in1); }
  /* the pavement goes on past the garden: west to the kerb of the turning place, east round the end of the tarmac to the path to the plaza */
  { float pd=min(min(sg(P,vec2(141.9,319.0),vec2(137.6,318.7)),sg(P,vec2(137.6,318.7),vec2(133.6,315.0))),min(sg(P,vec2(182.6,304.9),vec2(190.0,300.9)),sg(P,vec2(190.0,300.9),vec2(196.1,298.2)))),pe=max(fwidth(pd),0.004); float rag=(nC.g-0.5)*0.16+(q1.r-0.5)*0.10+smoothstep(188.0,195.0,P.x)*(0.25+0.9*(nB.r-0.4)); float pw=clamp((0.56-pd-rag)/pe+0.5,0.0,1.0);
    if(pw>0.001){ vec3 w=vec3(0.162,0.155,0.138)*(0.84+0.32*nB.g); if(close>0.0) w=mix(w,w*bit(vec2(g0.x,-g0.y),5.0,${num(FIT[5])},0.0)/${mean('concrete')},close); c=mix(c,w,pw); gR=mix(gR,0.95,pw); gW*=1.0-0.6*pw; } }
  /* the lane and the street */
  float ee=max(fwidth(tar),0.004),wob1=(1.0-ed.b)*((nC.g-0.5)*0.15+(q1.r-0.5)*0.12+(nB.r-0.5)*0.26),on=clamp((0.02-tar-wob1)/ee+0.5,0.0,1.0);
  if(on>0.001||(tar<0.4&&ed.b>0.01)){ vec3 g1=gW; float r1=gR; gW=vec3(0.0); vec3 a=tarmac(P,nA,nB,fN,fM); gR=max(gR,0.88); /* old, dull tar in the cracks: shiny tar flashes white against a low sun, like chalk */ a*=mix(mix(vec3(1.18),vec3(0.92,0.93,0.97),smoothstep(252.0,276.0,P.y)),vec3(0.86,0.87,0.92),ed.b); a=mix(a,${lin('#8b7a5e')},0.42*(1.0-smoothstep(0.0,0.7,-tar))*smoothstep(0.3,0.7,nB.g+nB.r*0.3)); /* pine needles drift against the edges */ a=mix(a,vec3(0.205,0.150,0.098),smoothstep(0.55,0.75,nC.g*0.5+nB.g*0.5+0.25*(1.0-smoothstep(0.0,1.3,-tar))-0.12)*0.55*fM);
    c=mix(c,a,on); gR=mix(r1,gR,on); gW=mix(g1,gW,on); gPud=max(gPud,on*smoothstep(0.52,0.60,nA.g*0.6+nB.r*0.4)*smoothstep(0.35,0.8,uWet));
    /* a low rolled kerb, only along the street */ float kb=ed.b*clamp((0.125-abs(tar-0.055))/ee+0.5,0.0,1.0); if(kb>0.001){ float rr=gR; vec3 k1=concreteTone(P,nA,nB)*vec3(0.62,0.63,0.62)*(0.82+0.32*clamp((tar+0.07)/0.25,0.0,1.0)); gR=mix(rr,gR,kb); c=mix(c,k1,kb); c*=1.0-0.45*ed.b*ln(tar,-0.08,0.025,ee)*fM; } }
  /* the bank of the lake: damp, then mud */ c*=mix(vec3(1.0),vec3(0.50,0.47,0.42),damp1*0.8); gR=mix(gR,0.45,damp1*0.7); vec3 bed=mix(${lin('#3d3524')},${lin('#6b5b3c')},nB.r)*(0.75+0.5*nC.g); c=mix(c,bed,under); gR=mix(gR,0.6,under); }`;
/* The light on the garden's ground. In the shade of a garden the light has been on bark, walls and leaves first, so it has lost most of
   its blue: the open town's sky light turned the red bark navy. And wet paving under a low sun shone like snow: here it gleams. Both
   fade out beyond the fence, so the garden's ground still meets the town's without a line. */
const gardenLight = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  { float hm=1.0-smoothstep(2.0,26.0,length(max(abs(vWPos.xz-vec2(160.4,341.0))-vec2(20.0,34.0),0.0))); vec3 base=max(diffuseColor.rgb,vec3(0.002)),fill=reflectedLight.indirectDiffuse/base;
    reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,diffuseColor.rgb*mix(fill,vec3(dot(fill,vec3(0.25,0.60,0.15))),0.62)*vec3(1.66,1.46,1.22),hm); reflectedLight.indirectSpecular*=1.0-0.62*hm;
    vec3 sp=reflectedLight.directSpecular; reflectedLight.directSpecular=mix(sp,sp*0.42/(1.0+1.1*max(sp.r,sp.g)),hm); }`); };
const buildGarden = async (head) => {
  const [img, kinds, edges, pavers, ...sample] = await pics;
  const tex = (i, srgb, k = 1) => { const f = SSM.fine < 1 && k < 1 ? k : 1; let src = i; if (f < 1) { src = document.createElement('canvas'); src.width = Math.round(i.width * f); src.height = Math.round(i.height * f); const c = src.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(i, 0, 0, src.width, src.height); } const t = new T.Texture(src); t.flipY = false; if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = LOW ? 2 : 8; t.needsUpdate = true; return t; };
  const n = LOW ? 256 : 512, cv = document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d', { willReadFrequently: true }), data = new Uint8Array(n * n * 4 * KINDS.length); c.imageSmoothingQuality = 'high'; sample.forEach((i, k) => { c.drawImage(i, 0, 0, n, n); data.set(c.getImageData(0, 0, n, n).data, n * n * 4 * k); });
  const arr = new T.DataArrayTexture(data, n, n, KINDS.length); arr.format = T.RGBAFormat; arr.colorSpace = T.SRGBColorSpace; arr.wrapS = arr.wrapT = T.RepeatWrapping; arr.magFilter = T.LinearFilter; arr.minFilter = T.LinearMipmapLinearFilter; arr.generateMipmaps = true; arr.anisotropy = LOW ? 2 : 8; arr.version++; arr.source.needsUpdate = true;   /* said the long way round: core.js keeps `needsUpdate` on this kind of picture for faces */
  const X = G.tex, plain = (t) => { t.generateMipmaps = false; t.minFilter = T.LinearFilter; t.anisotropy = 1; return t; }; X.garden = tex(img, true, 0.5); X.gardenKinds = plain(tex(kinds, false)); X.gardenEdges = plain(tex(edges, false)); X.gardenPavers = tex(pavers, true, 0.5); X.gardenPavers.wrapS = X.gardenPavers.wrapT = T.RepeatWrapping; X.gardenPavers.flipY = true; X.gardenBits = arr;
  for (const k of ['garden', 'gardenKinds', 'gardenEdges', 'gardenPavers', 'gardenBits']) { SSM.renderer.initTexture(X[k]); const i = X[k].image; X[k].image = { data: null, width: i.width, height: i.height, depth: i.depth }; }   /* on the graphics chip now, so our own copy can go */
  const mat = surface('garden', head + GARDENH, LAND.replace(/diffuseColor\.rgb=c; \}$/, '') + GARDEN + '\ndiffuseColor.rgb=c; }', { uni: { uGp: { value: X.garden }, uGk: { value: X.gardenKinds }, uGe: { value: X.gardenEdges }, uGv: { value: X.gardenPavers }, uGs: { value: arr } }, more: gardenLight });
  /* The land itself. Each square is cut only as finely as its bumps ask for: `off` is how many metres the mesh may be wrong, on land and under water.
     A much plainer copy is shown from far away. */
  const H = L.baseY, cut = (off) => { const lev = new Uint8Array(GNX * GNZ); for (let j = 0; j < GNZ; j++) for (let i = 0; i < GNX; i++) { const x = GX0 + i * CW, z = GZ0 + j * CW; if (!ours(x, z)) continue; let n = 0; const wild = z >= 380 || x < 120 || x >= 200 ? 2.2 : 1, most = wild > 1 ? 8 : z >= 360 && x >= 140 && x < 180 ? 32 : 16;   /* the far banks are only ever seen from far off */
    for (n of [2, 4, 8, 16, 32]) { /* always halves of halves, so that the corners along a shared edge meet and leave no crack */ if (n >= most) { n = most; break; } const s = CW / n; let bad = false; for (let a = 0.5; a < CW && !bad; a++) for (let c = 0.5; c < CW; c++) { const h = H(x + c, z + a), u = Math.floor(c / s) * s, v = Math.floor(a / s) * s, p = (c - u) / s, q = (a - v) / s, m = lerp(lerp(H(x + u, z + v), H(x + u + s, z + v), p), lerp(H(x + u, z + v + s), H(x + u + s, z + v + s), p), q); if (Math.abs(m - h) > (h < -0.6 ? off * 9 : off * wild)) { bad = true; break; } } if (!bad) break; } lev[j * GNX + i] = n; } return lev; };
  const near = layLand(mat, cut(LOW ? 0.09 : 0.04), (i, j) => GZ0 + j * CW < 320 ? 'front' : GZ0 + j * CW < 380 ? 'lot' : 'lake', {}, 'garden:'), far = layLand(mat, cut(0.22), () => 'far', {}, 'garden:'); far[0].visible = false; G.meshes.garden = near; G.meshes.gardenFar = far[0];
};

/* ================= what other files can ask ================= */
/* 'road' | 'grass' | 'sand' | 'swamp' | 'plaza' | 'water' | 'deck'. Pass y as well when something might be on a bridge. */
G.surface = (x, z, y) => {
  for (const d of L.decks) if (x >= d.x0 && x <= d.x1 && Math.abs(z - d.z) <= d.hw) { const h = d.y(x); if (y != null ? y >= h - 1.3 && h > 0.3 : d.id === 'causeway' || h < 1.3) return 'deck'; }
  if (inGarden(x, z)) { const f = L.garden.floor(x, z); if (f != null && (y == null || y >= f - 1.3)) return 'deck'; if (L.garden.height(x, z) < L.waterY) return 'water'; const h = hard(x, z); if (h) return h; if (Math.abs(x - lost.x) < lost.w / 2 + 7 && z < 285) return 'grass'; }
  if (planAt(planS, 0, x, z) > 127) return SSM.roadDist(x, z, true) <= 0.4 ? 'road' : 'plaza'; const b = L.baseY(x, z); if (b < L.waterY) return 'water'; if (planAt(planS, 2, x, z) > 127) return 'road'; if (planAt(planS, 1, x, z) > 127) return 'plaza'; if (planAt(planA, 2, x, z) > 127) return 'swamp'; if (planAt(planA, 1, x, z) > 127 || x > 506) return 'sand'; return 'grass';
};
/* True where nothing should grow: roads, pavements, paths, car parks. */
/* the garden's hard floors, in its own units: lane, front walk, drive, pavers, cage */
/* What you cannot walk through on the garden's land: the house, the screened pool, the shed, the two fences, the rails of the deck, the stair and
   the dock, the posts of the boat slip, and the piles under the boards for anybody swimming. Everything is in the garden's own units, [gx, gz]; tops are
   in metres. Trees, beds and pots belong to js/garden.js. The list stays in L.garden.walls. */
const gardenWalls = () => {
  const N = L.garden, S = N.s, out = N.walls = [], add = (o) => { out.push(o); return o; }, rect = (x0, z0, x1, z1, top, tag, low) => { const c = N.toWorld((x0 + x1) / 2, (z0 + z1) / 2); return add(SSM.solid.box(c[0], c[2], (x1 - x0) * S, (z1 - z0) * S, 0, top, 'garden ' + tag, low)); };
  /* a wall from one spot to the next, `thick` metres deep, moved over to the side of `inner` when that is given, so that only its face shows */
  const wall = (a, b, thick, top, tag, inner, low) => { const [x0, , z0] = N.toWorld(a[0], a[1]), [x1, , z1] = N.toWorld(b[0], b[1]), l = Math.hypot(x1 - x0, z1 - z0); let nx = (z1 - z0) / l, nz = -(x1 - x0) / l, k = 0; if (inner) { const [ix, , iz] = N.toWorld(inner[0], inner[1]); k = (ix - x0) * nx + (iz - z0) * nz > 0 ? thick / 2 : -thick / 2; } return add(SSM.solid.box((x0 + x1) / 2 + nx * k, (z0 + z1) / 2 + nz * k, l, thick, -Math.atan2(z1 - z0, x1 - x0), top, 'garden ' + tag, low)); };
  for (const r of [[476, 549, 575.5, 878.5], [570, 549.5, 652.9, 808.5], [590, 800, 623, 817], [658, 582, 751, 844], [652, 557, 665.5, 700], [665, 578, 680, 600], [680, 570.5, 733.6, 600], [640, 700, 662, 810]]) rect(...r, 6, 'house');
  const cage = [[479, 552], [480, 509], [519, 495], [524, 452], [581, 390], [754, 396], [754, 552]]; for (let i = 1; i < cage.length; i++) wall(cage[i - 1], cage[i], 1.1, 5, 'screen', [640, 500]); rect(730, 545, 754, 582, 5, 'screen');
  rect(778.5, 624.5, 829.5, 675.5, 4.4, 'shed'); wall([478 - 296 * 0.223, 296], [478 - 810 * 0.223, 810], 0.16, 3.2, 'fence'); wall([866 + 252 * 0.046, 252], [866 + 849 * 0.046, 849], 0.12, 2.9, 'fence');
  /* the raised deck by the pool, and the four steps up to it */
  const deck = 2.5, R = 0.12; for (const [a, b] of [[[624, 321], [706, 321]], [[624, 320], [624, 394]], [[706, 342], [690, 342]], [[690, 342], [686, 354]], [[686, 354], [686, 394]]]) wall(a, b, R, deck, 'rail');
  /* the dock: a rail along the first four sides, then open water, as in the garden itself */
  const D = [[665, 247], [665, 226], [702, 226], [727, 99], [713, 97.06]]; for (let i = 1; i < D.length; i++) wall(D[i - 1], D[i], R, 1.4, 'rail'); for (const x of [763, 807]) for (const z of [62, 105, 148]) { const [px, , pz] = N.toWorld(x, z); add(SSM.solid.circle(px, pz, 0.12, 4.4, 'garden post')); }
  /* under the boards: only feet that are lower than the dock are turned away */
  for (const [a, b, w] of [[[668, 236], [728, 236], 1.1], [[716, 222], [741, 95], 2.0], [[662, 65], [775, 78], 1.3]]) wall(a, b, w, 0.1, 'piles');
};
const hard = (x, z) => { if (SSM.roadDist(x, z) < 0.2) return 'road'; const [a, b] = L.garden.toGarden(x, z); if (a < 150 || a > 960 || b < 200 || b > 1200) return null; const Q = GG.walk; if (inside(GG.drive, a, b) || inside(GG.cage, a, b) || GG.paving.some(r => a >= r[0] && a <= r[0] + r[2] && b >= r[1] && b <= r[1] + r[3])) return 'plaza'; for (let i = 1; i < Q.length; i++) { const dx = Q[i][0] - Q[i - 1][0], dz = Q[i][1] - Q[i - 1][1], t = clamp(((a - Q[i - 1][0]) * dx + (b - Q[i - 1][1]) * dz) / (dx * dx + dz * dz)); if (Math.hypot(a - Q[i - 1][0] - dx * t, b - Q[i - 1][1] - dz * t) < 9) return 'plaza'; } return null; };
const inside = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
const inGarden = (x, z) => x > 100 && x < 220 && z > 250.7 && z < 460 && !L.garden.hidden, lost = L.lots.find(o => o.gone) || { x: 1e9, z: 0 };
G.paved = (x, z) => { if (inGarden(x, z)) { if (hard(x, z)) return true; if (Math.abs(x - lost.x) < lost.w / 2 + 7 && z < lost.z + lost.d / 2 + 9 && x < 194) return false; } return planPaved(x, z); };
const planPaved = (x, z) => planAt(planS, 0, x, z) > 60 || planAt(planS, 1, x, z) > 60 || planAt(planS, 2, x, z) > 60;
G.lawn = (x, z) => planAt(planA, 0, x, z) > 127 && !G.paved(x, z);

SSM.module({ name: 'ground', order: 10, label: 'pouring the ground',
  async build() {
    G.uni.uN.value = G.tex.noise = makeNoise(); G.uni.uGr.value = G.tex.grass = makeGrass(); planRoads(); makePlan(); for (const k in G.tex) SSM.sent(G.tex[k]);
    const head = `uniform sampler2D uM1,uM2,uM3; uniform vec4 uMR,uSk;
      /* Four samples instead of one: painted edges come out as smooth curves, without stair steps. */
      vec4 cubic(sampler2D t,vec2 uv){ vec2 sz=vec2(${num(MW)},${num(MH)}); uv=uv*sz-0.5; vec2 f=fract(uv),i=floor(uv); vec2 w0=(1.0-f)*(1.0-f)*(1.0-f)/6.0,w1=(4.0-6.0*f*f+3.0*f*f*f)/6.0,w3=f*f*f/6.0,w2=1.0-w0-w1-w3; vec2 g0=w0+w1,g1=w2+w3; vec2 h0=(i-0.5+w1/g0)/sz,h1=(i+1.5+w3/g1)/sz; return (textureLod(t,vec2(h0.x,h0.y),0.0)*g0.x+textureLod(t,vec2(h1.x,h0.y),0.0)*g1.x)*g0.y+(textureLod(t,vec2(h0.x,h1.y),0.0)*g0.x+textureLod(t,vec2(h1.x,h1.y),0.0)*g1.x)*g1.y; }\n`, land = surface('land', head, LAND); SSM.mats.concrete = surface('concrete', '', CONC, { vc: true });
    surface('woods', '', `{ vec2 q=vec2(P.x+P.y*0.4,vWPos.y*1.2+P.y*0.3); vec4 g1=texture2D(uGr,q*0.055),g2=texture2D(uGr,q.yx*0.021),nB=texture2D(uN,P*0.05); float h=mix(g2.r,g1.r,0.5); vec3 c=diffuseColor.rgb; c*=mix(0.35,1.75,smoothstep(0.1,0.85,h)); c*=0.75+0.5*nB.r; { vec4 cr=texture2D(uN,P*0.0125); c*=mix(1.0,mix(0.5,1.35,smoothstep(0.02,0.45,cr.b))*(0.8+0.4*cr.a),smoothstep(0.5,0.9,vWNor.y)*smoothstep(4.0,8.0,vWPos.y)); } c*=mix(0.38,1.0,smoothstep(0.0,5.5,vWPos.y+h*2.0)); gW=vec3(g1.b-0.5+(g2.b-0.5),0.4*(h-0.4),g1.a-0.5+(g2.a-0.5))*1.3; gR=0.95; diffuseColor.rgb=c; }`, { vc: true }); const road = surface('road', '', ROAD, { offset: 1, varyF: 'flat varying vec4 vK; varying vec4 vR;\n', varyV: 'attribute vec4 aR; attribute vec4 aK; flat varying vec4 vK; varying vec4 vR;\n', vert: 'vR=aR; vK=aK;' });
    buildLand(land); buildRoads(road); buildDecals(); buildDecks(); buildWater(); buildSink(land); buildSlop(); buildWoods(); SSM.safe('garden walls', gardenWalls);
    try { await buildGarden(head); } catch (e) { SSM.issues.push('garden land: ' + (e && e.message)); console.error(e); }
  },
  update() { /* from across the town the garden's land is one plain mesh */ const a = G.meshes.garden; if (a) { const p = SSM.camera.position, d = Math.max(0, Math.abs(p.x - 160) - 60, Math.abs(p.z - 355) - 105), far = d > (LOW ? 90 : 110); if (far !== G.meshes.gardenFar.visible) { G.meshes.gardenFar.visible = far; a.forEach(m => { m.visible = !far; }); } }
    /* water borrows the colour of whatever sky we have */
    const w = G.water, f = SSM.scene.fog, now = SSM.sky && SSM.sky.now, st = now && now.storm != null ? now.storm : 0; if (!w) return; w.uStorm.value = st; w.uSkyZ.value.setRGB(lerp(0.07, 0.03, st), lerp(0.34, 0.05, st), lerp(0.72, 0.09, st)).multiplyScalar(lerp(1, 0.35, U.uNight.value)); if (f) w.uSkyH.value.copy(f.color).lerp(w.uSkyZ.value, 0.6);
  } });
})();
