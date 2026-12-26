/* garden.js: everything that stands up in our garden.
   The house, the beds, the boardwalk, the statues and every plant come out of the 3D model in the MiddleGrounds
   repository. tools/build-garden.js took them out, made them lighter, and wrote them down as numbers in
   garden-data.js and garden-data-leaves.js. This file turns the numbers back into shapes while the page loads.
   The ground, the paths and the lake are made elsewhere (layout.js, garden-ground.js).

   How it stays light:
   - The garden is cut into squares, eight metres for leaves and sixteen for solid things. A square you cannot see
     is not drawn.
   - The leaves in a square are shuffled once, while the page loads. The first tenth of the list is an evenly thinner copy of
     the whole, so a square far away draws only the beginning of its list, and the leaves it does draw are larger.
     Each leaf shrinks away or grows by itself as you walk, so nothing pops. Flowers, ferns and palms go last.
   - A leaf is only a few flat pieces. Its outline, teeth and all, is cut out of them by the graphics card (see CUT),
     so a leaf in front of your eyes has a smooth edge and costs no more than one far away.
   - There is a limit to the triangles in one picture (`most`). Where a view would go over it, everything in that view
     becomes a little plainer. On a slow machine pace.js lowers the limit.
   - Solid things are sorted by size, so from far off the small ones at the end of the list are left out.
   - Shadows, and the garden seen from the rest of the town, use a much thinner copy.

   For other files:
     SSM.garden.at            where the named things are: { heron: { x, y, z, ry, tilt, r }, ... } in metres and radians
     SSM.garden.view(id, k)   where to put the camera to see one of them: { p: [x, y, z], l: [x, y, z] }
     SSM.garden.part(id)      hold the leaves aside between the camera and one of them; part() lets go. While somebody
                              plays, this is done for the person they walk as
     SSM.garden.room(list)    for garden-brackets.js: leaves that would grow through a bracket are gone, and the ones close in
                              front of its feet lie flat. An empty list gives everything back; rooms() is how many there are
     SSM.garden.solids        what you bump into (trees, beds, statues), as made by SSM.solid
     SSM.garden.show(on)      all of it on or off
     SSM.garden.detail(k)     1 is normal, 0.5 is half as many leaves
     SSM.garden.skyAt(x,y,z)  how open to the sky a place is, 0 to 1: for darkening the ground under plants
     SSM.garden.stats         how many corners and pieces there are, how long it took to make them, and `thrift`: how much
                              plainer than usual the last picture had to be (1 is not at all) */
'use strict';
(() => {
const T = THREE, { clamp, lerp, rng } = SSM, PI = Math.PI;

/* The garden's own drawing units become metres like this. layout.js has the same numbers as L.garden. */
const S = 0.3048 / 4.9, Y0 = 1.292, wx = (gx) => 160 - (gx - 567) * S, wz = (gz) => 338 - (gz - 700) * S, wy = (gy) => Y0 + gy * S;
const LOT = new T.Box3(new T.Vector3(wx(950), -1, wz(1280)), new T.Vector3(wx(180), 9, wz(-50)));

const api = { ready: false, group: null, stats: {}, at: {}, on: true, share: 1 };
/* near: how far, in metres, every leaf is drawn. keep: the share of the leaves that is ever drawn. solid: how small a
   thing, compared with its distance, is still worth drawing. most: how many triangles one picture may hold, shadows aside. */
const LEVEL = { low: { most: 94e3, near: 3.4, fine: 0, join: 2, keep: 0.62, thin: 0.013, solid: 0.0125, bump: 0, skin: 256, shade: 1.0 }, medium: { most: 176e3, near: 4, fine: 2.2, join: 1, keep: 1, thin: 0.04, solid: 0.011, shade: 0.5, bump: 1, skin: 512 }, high: { most: 285e3, near: 6.5, fine: 5.5, join: 1, keep: 1, thin: 0.08, solid: 0.005, shade: 0.3, bump: 1, skin: 512 } };
const low = SSM.qualityName === 'low' || SSM.device.phone, Q = low ? LEVEL.low : LEVEL[SSM.qualityName] || LEVEL.medium, FALL = 1.4, FAR = 105;   /* beyond FAR metres the thin copy takes over */
/* How plain pace.js wants things (`goal`), and how plain they are by now (`plain`). Going from one to the other takes most of a
   second, or everybody would see half the garden thin out from one picture to the next. Only just after a cut, or while nobody
   is near, does it happen at once. */
let plain = 1, goal = 1, sinceCut = 9, wasAt = 0;
const glide = (seen) => { sinceCut = SSM.isCut ? 0 : sinceCut + 1; const dt = clamp((SSM.wall || 0) - wasAt, 0, 0.2); wasAt = SSM.wall || 0; if (!seen || sinceCut < 3) { const jumped = plain !== goal; plain = goal; return jumped; }
  const most = Math.min(1.045, Math.pow(1.95, dt)); plain = goal > plain ? Math.min(goal, plain * most) : Math.max(goal, plain / most); return false; };
const ROOMS = 20;   /* how many pairs of brackets can have the leaves held aside at once */

const U = { uGEye: { value: new T.Vector3() }, uGThin: { value: new T.Vector4(Q.near, Q.keep, FALL, 0) }, uGPart: { value: new T.Vector4(0, 0, 0, 0) }, uGRoom: { value: 0 }, uGRoomA: { value: Array.from({ length: ROOMS }, () => new T.Vector4()) }, uGRoomB: { value: Array.from({ length: ROOMS }, () => new T.Vector4()) }, uGRoomC: { value: Array.from({ length: ROOMS }, () => new T.Vector4()) }, uSkin: { value: null }, uTuft: { value: null }, uCut: { value: Array.from({ length: 32 }, () => new T.Vector4(0, 0, -9, 0)) }, uCrisp: { value: 0.5 }, uSunTo: { value: new T.Vector3(0, 1, 0) } };

/* ---------- reading the numbers ---------- */
const bytes = (s) => { const b = atob(s), n = b.length, u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = b.charCodeAt(i); return u; };
/* The numbers were squeezed by the tool the way a zip file is. This undoes it. (Browsers can do it too, but only the newer
   ones, and only while everything else waits.) */
const LONG = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LONGX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0], BACK = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const unzip = (text) => { const u = bytes(text); let out = new Uint8Array(u.length * 2 + 1024), n = 0, at = 0, hold = 0, have = 0, last = 0;
  const bits = (k) => { while (have < k) { hold |= u[at++] << have; have += 8; } const v = hold & ((1 << k) - 1); hold >>>= k; have -= k; return v; };
  const book = (L) => { const count = new Uint16Array(17), next = new Uint16Array(17); let max = 1; for (const l of L) { count[l]++; if (l > max) max = l; } count[0] = 0; for (let l = 1, c = 0; l <= max; l++) { c = (c + count[l - 1]) << 1; next[l] = c; } const t = new Uint16Array(1 << max); for (let i = 0; i < L.length; i++) { const l = L[i]; if (!l) continue; let c = next[l]++, r = 0; for (let k = 0; k < l; k++) { r = r << 1 | c & 1; c >>= 1; } for (; r < t.length; r += 1 << l) t[r] = i << 4 | l; } return { t, max, mask: t.length - 1 }; };
  const pick = (b) => { while (have < b.max) { hold |= u[at++] << have; have += 8; } const e = b.t[hold & b.mask]; hold >>>= e & 15; have -= e & 15; return e >> 4; };
  const room = (k) => { if (n + k > out.length) { const o = new Uint8Array(Math.max(out.length * 2, n + k)); o.set(out.subarray(0, n)); out = o; } };
  while (!last) { last = bits(1); const kind = bits(2); let A, B;
    if (kind === 0) { hold = have = 0; const k = u[at] | u[at + 1] << 8; at += 4; room(k); out.set(u.subarray(at, at + k), n); n += k; at += k; continue; }
    if (kind === 1) { A = book(Array.from({ length: 288 }, (_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)); B = book(new Array(30).fill(5)); }
    else { const a = bits(5) + 257, b = bits(5) + 1, c = bits(4) + 4, first = new Array(19).fill(0); for (let i = 0; i < c; i++) first[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][i]] = bits(3); const F = book(first), L = []; while (L.length < a + b) { const s = pick(F); if (s < 16) L.push(s); else { const v = s === 16 ? L[L.length - 1] : 0; for (let k = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); k > 0; k--) L.push(v); } } A = book(L.slice(0, a)); B = book(L.slice(a)); }
    for (;;) { const s = pick(A); if (s < 256) { if (n === out.length) room(1); out[n++] = s; continue; } if (s === 256) break; const k = LONG[s - 257] + bits(LONGX[s - 257]), d = pick(B), from = n - BACK[d] - bits(d < 4 ? 0 : (d >> 1) - 1); room(k); for (let i = 0; i < k; i++) out[n++] = out[from + i]; } }
  return out.subarray(0, n); };
/* Like was put next to like: put every number back beside the others of its own piece. The same `parts` as in the tool. */
const apart = (text, parts) => { const b = unzip(text), out = new Uint8Array(b.length); let at = 0; for (let [n, wide, step] of parts) { if (n < 0) n = b.length - at; const m = n / wide; for (let i = 0; i < m; i++) for (let j = 0; j < wide; j++) out[at + i * wide + j] = b[at + j * m + i]; if (step) for (let i = at + wide; i < at + n; i += 2) { const d = out[i] | out[i + 1] << 8, v = (out[i - wide] | out[i - wide + 1] << 8) + (d & 1 ? -(d + 1 >> 1) : d >> 1); out[i] = v & 255; out[i + 1] = v >> 8 & 255; } at += n; } return out; };
const pause = () => new Promise(r => setTimeout(r, 0));
/* One piece is sixteen bytes: where (three numbers), how it is turned, how large, and its colour. */
const P = { x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1, kx: 1, ky: 1, kz: 1, r: 0, g: 0, b: 0 }, SIZE = new Float32Array(256).map((_, i) => 0.02 * Math.pow(2, i / 18)), TONE = new Float32Array(256).map((_, i) => 1.3 * (i / 255) ** 2);
const turned = (u, o) => {
  const n = (u[o] | u[o + 1] << 8 | u[o + 2] << 16 | u[o + 3] << 24) >>> 0, m = n >>> 30, a = ((n >>> 20 & 1023) / 1023 * 2 - 1) * Math.SQRT1_2, b = ((n >>> 10 & 1023) / 1023 * 2 - 1) * Math.SQRT1_2, c = ((n & 1023) / 1023 * 2 - 1) * Math.SQRT1_2, d = Math.sqrt(Math.max(0, 1 - a * a - b * b - c * c));
  if (m === 0) { P.qx = d; P.qy = a; P.qz = b; P.qw = c; } else if (m === 1) { P.qx = a; P.qy = d; P.qz = b; P.qw = c; } else if (m === 2) { P.qx = a; P.qy = b; P.qz = d; P.qw = c; } else { P.qx = a; P.qy = b; P.qz = c; P.qw = d; } };
const read = (u, o) => {
  P.x = 150 + (u[o] | u[o + 1] << 8) / 65535 * 860; P.y = -35 + (u[o + 2] | u[o + 3] << 8) / 65535 * 180; P.z = -60 + (u[o + 4] | u[o + 5] << 8) / 65535 * 1360;
  turned(u, o + 6);
  P.kx = SIZE[u[o + 10]]; P.ky = SIZE[u[o + 11]]; P.kz = SIZE[u[o + 12]]; P.r = TONE[u[o + 13]]; P.g = TONE[u[o + 14]]; P.b = TONE[u[o + 15]]; };
/* A board or a brick has its size written more exactly, in nineteen bytes, so that walls and roofs still meet. */
const readSolid = (u, o) => { read(u, o); P.kx = 0.02 * Math.pow(2, (u[o + 10] | u[o + 11] << 8) / 3000); P.ky = 0.02 * Math.pow(2, (u[o + 12] | u[o + 13] << 8) / 3000); P.kz = 0.02 * Math.pow(2, (u[o + 14] | u[o + 15] << 8) / 3000); P.r = TONE[u[o + 16]]; P.g = TONE[u[o + 17]]; P.b = TONE[u[o + 18]]; };
/* Turn (x, y, z) by the piece's own rotation, into O. */
const O = [0, 0, 0], spin = (x, y, z) => { const tx = 2 * (P.qy * z - P.qz * y), ty = 2 * (P.qz * x - P.qx * z), tz = 2 * (P.qx * y - P.qy * x); O[0] = x + P.qw * tx + P.qy * tz - P.qz * ty; O[1] = y + P.qw * ty + P.qz * tx - P.qx * tz; O[2] = z + P.qw * tz + P.qx * ty - P.qy * tx; };

/* How much sky each place can see, from a coarse grid made by the tool. */
let sky = null;
const skyG = (gx, gy, gz) => { const s = sky, u = clamp((gx - s.x) / s.c - 0.5, 0, s.n[0] - 1.01), v = clamp((gy - s.y) / s.c - 0.5, 0, s.n[1] - 1.01), w = clamp((gz - s.z) / s.c - 0.5, 0, s.n[2] - 1.01), i = u | 0, j = v | 0, k = w | 0, a = u - i, b = v - j, c = w - k, X = s.n[0], XY = X * s.n[1], o = i + X * j + XY * k, d = s.d;
  return ((1 - c) * ((1 - b) * ((1 - a) * d[o] + a * d[o + 1]) + b * ((1 - a) * d[o + X] + a * d[o + X + 1])) + c * ((1 - b) * ((1 - a) * d[o + XY] + a * d[o + XY + 1]) + b * ((1 - a) * d[o + XY + X] + a * d[o + XY + X + 1]))) / 255; };
api.skyAt = (x, y, z) => sky ? skyG(567 - (x - 160) / S, (y - Y0) / S, 700 - (z - 338) / S) : 1;

/* Leaves are written shorter still: see `leafBundle` in the tool. This writes them out as pieces of sixteen bytes and shuffles
   each run, with the leaves deep inside a plant last. So the first tenth of a run is a tenth of it, taken from everywhere. */
const unfold = (rows, SH, cell, text) => { const c = unzip(text), many = [0, 0, 0, 0]; let longest = 0; for (const row of rows) for (let i = 1; i < row.length; i += 3) { const s = SH[row[i]], n = row[i + 2]; many[0] += n; if (s.pack === 2) many[2] += n; else if (s.pack !== 3) { many[1] += n; if (!s.kz) many[3] += n; } if (n > longest) longest = n; }
  const col = []; let o = 0; for (let j = 0; j < 19; j++) { col.push(o); o += j < 10 ? many[0] : j < 14 ? many[1] : j < 17 ? many[2] : j < 18 ? many[1] + many[2] : many[3]; }
  const out = new Uint8Array(many[0] * 16), R = rng(5113), X = new Float32Array(longest), Y = new Float32Array(longest), Z = new Float32Array(longest), late = new Uint16Array(longest), tally = new Uint32Array(1025), take = (j) => c[col[j]++], step = (j) => { const d = take(j) | take(j + 1) << 8; return d & 1 ? -(d + 1 >> 1) : d >> 1; }; let base = 0;
  for (const row of rows) { const x0 = 150 + (row[0] % 100) * cell, z0 = -60 + Math.floor(row[0] / 100) * cell; for (let i = 1; i < row.length; i += 3) { const s = SH[row[i]], n = row[i + 2]; let x = 0, y = 0, z = 0; tally.fill(0);
    for (let k = 0; k < n; k++) { x = x + step(0) & 2047; y = y + step(2) & 4095; z = z + step(4) & 2047; X[k] = x0 + x / 2047 * cell; Y[k] = -35 + y / 4095 * 180; Z[k] = z0 + z / 2047 * cell; late[k] = R() * (1.35 - 0.7 * clamp(skyG(X[k], Y[k], Z[k]) * 1.4, 0, 1)) * 758; tally[late[k] + 1]++; }
    for (let k = 1; k < 1025; k++) tally[k] += tally[k - 1];
    for (let k = 0; k < n; k++) { let p = (base + tally[late[k]]++) * 16; const two = (v) => { v = Math.round(clamp(v, 0, 1) * 65535); out[p++] = v & 255; out[p++] = v >> 8; }; two((X[k] - 150) / 860); two((Y[k] + 35) / 180); two((Z[k] + 60) / 1360);
      const kx = take(6) * 2, r = take(7), g = take(8), b = take(9); let ky = kx, kz = kx, m = 3, u = 512, v = 512, w = 512;
      if (s.pack !== 3) { ky = take(17) * 2; if (s.pack === 2) { let a = take(14) - 128, e = take(15) - 128, f = take(16) - 128; const l = Math.hypot(a, e, f) || 1; a /= l; e /= l; f /= l; const h = Math.sqrt(Math.max(1e-4, (1 + e) / 2)), q = [f / (2 * h), 0, -a / (2 * h), h]; m = 0; for (let j = 1; j < 4; j++) if (Math.abs(q[j]) > Math.abs(q[m])) m = j; const sign = q[m] < 0 ? -1 : 1, t = []; for (let j = 0; j < 4; j++) if (j !== m) t.push(clamp(Math.round((q[j] * sign * Math.SQRT1_2 + 0.5) * 1023), 0, 1023)); [u, v, w] = t; }   /* the shortest turn that takes straight up to where it points */
        else { m = take(10); u = Math.round(take(11) * 4.012); v = Math.round(take(12) * 4.012); w = Math.round(take(13) * 4.012); kz = s.kz ? Math.round(ky + Math.log2(s.kz) * 18) : take(18) * 2; } }
      const q = (m << 30 | u << 20 | v << 10 | w) >>> 0; out[p++] = q & 255; out[p++] = q >>> 8 & 255; out[p++] = q >>> 16 & 255; out[p++] = q >>> 24; out[p++] = kx; out[p++] = ky; out[p++] = clamp(kz, 0, 255); out[p++] = Math.round(r * 255 / 31); out[p++] = Math.round(g * 255 / 63); out[p++] = Math.round(b * 255 / 31); }
    base += n; } }
  return out; };

/* ---------- collecting corners ----------
   A bag of pieces becomes one shape. Everything is stored in small whole numbers: places as shares of the square's
   own size, colours as one byte each (the square root, because the eye is fussier about dark colours). */
class Bag {
  constructor(centre, radius, corners, points, kind) { this.c = centre; this.r = radius; this.n = 0; this.k = 0; this.kind = kind; this.pos = new Int16Array(corners * 4); this.nor = new Int8Array(corners * 4); this.col = new Uint8Array(corners * 4); this.ex = kind === 'solid' ? new Int16Array(corners * 2) : new Int16Array(corners * 4); this.uv = kind === 'card' ? new Uint8Array(corners * 4) : null; this.idx = corners > 65535 ? new Uint32Array(points) : new Uint16Array(points); }
  mesh(mat, name) { const g = new T.BufferGeometry(), set = (k, a, n, norm = true) => g.setAttribute(k, new T.BufferAttribute(a, n, norm)), both = new T.InterleavedBuffer(this.pos, 4); g.setAttribute('position', new T.InterleavedBufferAttribute(both, 3, 0, true)); if (this.kind === 'leaf') g.setAttribute('aQ', new T.InterleavedBufferAttribute(both, 1, 3, false));   /* the fourth number: where on the leaf this corner is */ set('normal', this.nor, 4); set('aCol', this.col, 4);
    if (this.kind === 'solid') set('aUv', this.ex, 2, false); else set('aPiv', this.ex, 4); if (this.uv) set('aUv', this.uv, 4); g.setIndex(new T.BufferAttribute(this.idx, 1)); g.boundingSphere = new T.Sphere(new T.Vector3(), this.reach || 1.2); g.boundingBox = new T.Box3(new T.Vector3(-1, -1, -1), new T.Vector3(1, 1, 1));
    const me = new T.Mesh(g, mat); me.name = 'garden:' + name; me.position.copy(this.c); me.scale.setScalar(this.r); me.receiveShadow = true; me.updateMatrixWorld(true); return me; }
}
const i16 = (v) => v > 1 ? 32767 : v < -1 ? -32767 : Math.round(v * 32767), root = (v) => v <= 0 ? 0 : v > 1.3 ? 255 : Math.round(Math.sqrt(v / 1.3) * 255);
const thick = (m) => clamp(Math.round(Math.log2(Math.max(m, 0.0005) / 0.0005) * 9), 0, 63);   /* how thick a stem is, in six bits. The shader has the same sum. */

/* One leaf, petal, stem or dot. s: its shape, own: the sort it was written down as, which knows its colours. rank: its place in
   the shuffled list, 0 to 1. grow: for the thin copy.
   Most leaves are plain strips of rectangles here, and the shader cuts the outline out of them (see CUT). For those, the fourth
   number of a corner is below zero and holds three things: which outline, how far across, and how far along. */
const shades = (s, own) => { const V = s.v, n = V.length / 8, out = new Float32Array(n * 3), last = new Int16Array(n), level = s.code >> 6 === 1; for (let j = 0; j < n; j++) { const t = V[j * 8 + 6], tone = level ? 0.5 : t; for (let c = 0; c < 3; c++) out[j * 3 + c] = Math.sqrt(Math.max(0, lerp(own.lo[c], own.hi[c], tone))); last[j] = s.cut ? -1 - s.cutAt * 1024 - Math.round((V[j * 8 + 7] + 1) * 15) * 32 - Math.round(t * 30) : Math.round((V[j * 8 + 7] * 0.5 + 0.5) * 180) * 181 + Math.round(t * 180); } return { out, last }; };
const short = (v) => v > 32767 ? 32767 : v < -32767 ? -32767 : Math.round(v), byte = (v) => v > 255 ? 255 : Math.round(v);
/* There are two million corners to write while the loading bar is up, so whatever is the same for a whole leaf is worked out once, and whatever is the same for all leaves of a sort once and for all (`shades`). */
const leaf = (B, s, own, rank, grow = 1) => {
  const at = B.n, V = s.v, n = V.length / 8, C = B.c, R = B.r, w = Math.round(rank * 32767), f = S / R * 32767, X0 = (wx(P.x) - C.x) / R * 32767, Y0_ = (wy(P.y) - C.y) / R * 32767, Z0 = (wz(P.z) - C.z) / R * 32767, X = short(X0), Y = short(Y0_), Z = short(Z0), round = s.code >= 128, pos = B.pos, nor = B.nor, col = B.col, ex = B.ex, mine = s.shades || (s.shades = new Map()); let t = mine.get(own); if (!t) mine.set(own, t = shades(s, own));
  const tone = t.out, last = t.last, red = Math.sqrt(P.r / 1.3) * 255, green = Math.sqrt(P.g / 1.3) * 255, blue = Math.sqrt(P.b / 1.3) * 255, { qx, qy, qz, qw } = P;
  /* the leaf's own turn, as nine numbers */
  const xx = 1 - 2 * (qy * qy + qz * qz), xy = 2 * (qx * qy - qw * qz), xz = 2 * (qx * qz + qw * qy), yx = 2 * (qx * qy + qw * qz), yy = 1 - 2 * (qx * qx + qz * qz), yz = 2 * (qy * qz - qw * qx), zx = 2 * (qx * qz - qw * qy), zy = 2 * (qy * qz + qw * qx), zz = 1 - 2 * (qx * qx + qy * qy), gx = P.kx * grow, gy = P.ky * grow, gz = P.kz * grow, ix = 1 / P.kx, iy = 1 / P.ky, iz = 1 / P.kz;
  for (let j = 0, a = 0; j < n; j++, a += 8) { const k4 = B.n++ * 4;
    if (round) {   /* these turn to face you, so what is kept is the middle line, the side and the thickness */
      if (s.code >= 192) { pos[k4] = X; pos[k4 + 1] = Y; pos[k4 + 2] = Z; nor[k4] = V[a] * 127; nor[k4 + 1] = V[a + 1] * 127; }
      else { const y = V[a + 1] * P.ky, ox = xy * y, oy = yy * y, oz = zy * y, l = (V[a + 5] > 0 ? 127 : 62) / (P.ky * 0.5) * (V[a + 1] < 0 ? -1 : 1); pos[k4] = short(X0 - ox * f); pos[k4 + 1] = short(Y0_ + oy * f); pos[k4 + 2] = short(Z0 - oz * f); nor[k4] = -ox * l; nor[k4 + 1] = oy * l; nor[k4 + 2] = -oz * l; }
      col[k4 + 3] = s.code + thick(P.kx * S * grow * (s.code < 192 && V[a + 1] > 0 ? 0.62 : 1)); }
    else { const x = V[a] * gx, y = V[a + 1] * gy, z = V[a + 2] * gz; pos[k4] = short(X0 - (xx * x + xy * y + xz * z) * f); pos[k4 + 1] = short(Y0_ + (yx * x + yy * y + yz * z) * f); pos[k4 + 2] = short(Z0 - (zx * x + zy * y + zz * z) * f);
      const nx = V[a + 3] * ix, ny = V[a + 4] * iy, nz = V[a + 5] * iz, l = 127 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); nor[k4] = -(xx * nx + xy * ny + xz * nz) * l; nor[k4 + 1] = (yx * nx + yy * ny + yz * nz) * l; nor[k4 + 2] = -(zx * nx + zy * ny + zz * nz) * l; col[k4 + 3] = s.code; }
    pos[k4 + 3] = last[j]; ex[k4] = X; ex[k4 + 1] = Y; ex[k4 + 2] = Z; ex[k4 + 3] = w; col[k4] = byte(red * tone[j * 3]); col[k4 + 1] = byte(green * tone[j * 3 + 1]); col[k4 + 2] = byte(blue * tone[j * 3 + 2]);
    if (B.uv) { B.uv[k4] = j % 2 ? 255 : 0; B.uv[k4 + 1] = Math.round(V[a + 6] * 255); B.uv[k4 + 2] = s.card; } }
  const I = s.i, idx = B.idx; for (let j = 0, k = B.k; j < I.length; j++) idx[k + j] = at + I[j]; B.k += I.length; };

/* One board, brick, pot or branch. The grain of wood runs along its longest side. */
const solid = (B, s, surf) => {
  const at = B.n, V = s.v, n = V.length / 8, C = B.c, R = B.r, kx = P.kx, ky = P.ky, kz = P.kz, jitter = P.x + P.z * 0.38, jv = P.x * 0.63 + P.y + P.z, long = kz > Math.max(kx, ky) ? 2 : ky > kx ? 1 : 0, bark = s.sway;
  for (let j = 0; j < n; j++) { const a = j * 8, k = B.n++, k4 = k * 4, x = V[a] * kx, y = V[a + 1] * ky, z = V[a + 2] * kz; spin(x, y, z); const gx = P.x + O[0], gy = P.y + O[1], gz = P.z + O[2]; B.pos[k4] = i16((wx(gx) - C.x) / R); B.pos[k4 + 1] = i16((wy(gy) - C.y) / R); B.pos[k4 + 2] = i16((wz(gz) - C.z) / R);
    const nx = V[a + 3] / kx, ny = V[a + 4] / ky, nz = V[a + 5] / kz, l = 1 / (Math.hypot(nx, ny, nz) || 1); spin(nx * l, ny * l, nz * l); B.nor[k4] = -O[0] * 127; B.nor[k4 + 1] = O[1] * 127; B.nor[k4 + 2] = -O[2] * 127;
    const d = surf === 10 ? 1 : lerp(0.62, 1.05, Math.pow(Math.min(1, skyG(gx + O[0] * 4, gy + O[1] * 4, gz + O[2] * 4) * 1.3), 0.75)), t = lerp(s.lo ? s.lo[0] : 1, s.hi ? s.hi[0] : 1, 0.5) * (s.solid && s.n.startsWith('pot') ? V[a + 6] : 1); B.col[k4] = root(P.r * d * t); B.col[k4 + 1] = root(P.g * d * t); B.col[k4 + 2] = root(P.b * d * t); B.col[k4 + 3] = surf + (bark ? 64 : 0);
    let u, v; if (bark) { u = j / n * Math.max(1, Math.round(1.134 * kx)); u = (Math.floor(j / 2) / Math.max(1, n / 2 - 1)) * Math.max(1, Math.round(1.134 * kx)); if (s.n === 'bark') u = Math.atan2(V[a], V[a + 2]) / (2 * PI) * Math.max(1, Math.round(1.134 * kx)); v = y * 0.148 + P.y * 0.13; } else if (long === 2) { u = z; v = x + y; } else if (long === 1) { u = y; v = x + z; } else { u = x; v = z + y; }
    if (!bark) { u += jitter; v += jv; } B.ex[k * 2] = Math.round(((u % 1000) * 32)) ; B.ex[k * 2 + 1] = Math.round((v % 1000) * 32); }
  for (let j = 0; j < s.i.length; j++) B.idx[B.k++] = at + s.i[j]; };

/* A statue, from its own list of corners. which: only that one of its two lists of triangles, or all of it. */
const one = (s, d, B, which) => { const n = s.n, at = B.n, C = B.c, R = B.r; let o = 0, p = n * 6, q = n * 9; const e = n * 12;
  for (let i = 0; i < n; i++, o += 6, p += 3, q += 3) { const k = B.n++, k4 = k * 4, v = (j) => ((d[o + j] | d[o + j + 1] << 8) - 32768) / 32767 * s.r, x = s.c[0] + v(0), y = s.c[1] + v(2), z = s.c[2] + v(4); B.pos[k4] = i16((wx(x) - C.x) / R); B.pos[k4 + 1] = i16((wy(y) - C.y) / R); B.pos[k4 + 2] = i16((wz(z) - C.z) / R); B.nor[k4] = -clamp(d[p] - 128, -127, 127); B.nor[k4 + 1] = clamp(d[p + 1] - 128, -127, 127); B.nor[k4 + 2] = -clamp(d[p + 2] - 128, -127, 127);
    B.col[k4] = d[q]; B.col[k4 + 1] = d[q + 1]; B.col[k4 + 2] = d[q + 2]; B.col[k4 + 3] = s.name === 'stone-post' ? 23 : s.surf; }
  let from = 0, to = s.lists.reduce((a, v) => a + v, 0); if (which >= 0) { for (let i = 0; i < which; i++) from += s.lists[i]; to = from + s.lists[which]; } for (let i = from; i < to; i++) B.idx[B.k++] = at + (d[e + i * 2] | d[e + i * 2 + 1] << 8); };

/* ---------- how leaves move, thin out and catch the light ----------
   aPiv: where the piece is held, and its rank. aCol: its colour, and a number that says what it is:
   0 to 63 a leaf or petal, 64 floats on the water, 128 and up a stem, 192 and up a small round thing. */
const MOVE = `
attribute vec4 aPiv; attribute vec4 aCol;
uniform vec3 uGEye, uSunTo; uniform vec4 uGThin, uGPart; uniform int uGRoom; uniform vec4 uGRoomA[${ROOMS}], uGRoomB[${ROOMS}], uGRoomC[${ROOMS}];
varying vec3 vCol; varying float vThin; varying float vPetal;
#ifdef CARDS
 attribute vec4 aUv; varying vec3 vTuft;
#else
 attribute float aQ; uniform vec4 uCut[32]; varying vec3 vQ; varying vec4 vCut;
#endif
vec3 gardenLean(vec3 w){ float h = max(0.0, w.y-0.9), W = uWind;
  float gust = 0.74 + 0.26*sin(uTime*1.15 - dot(w.xz,uWindDir)*0.05 + 1.6*sin(dot(w.xz,vec2(-uWindDir.y,uWindDir.x))*0.031 + uTime*0.21));
  float a = W*(gust + 0.16*sin(uTime*1.9 + w.x*0.33 + w.z*0.27))*min(h*h*0.0035, h*0.045);
  return vec3(uWindDir.x*a, -a*a*0.25/max(h,0.3), uWindDir.y*a); }
void gardenLeaf(inout vec3 p, inout vec3 n){
  float code = floor(aCol.a*255.0+0.5), scale = modelMatrix[0].x, W = uWind; vec3 pin = aPiv.xyz, w = (modelMatrix*vec4(pin,1.0)).xyz, away = uGEye - w; float far = length(away);
  float show = 1.0, grow = 1.0;
  #ifndef THINCOPY
    #ifdef CARDS
      float reach = uGThin.x*4.0, most = 1.0;
    #else
      float reach = uGThin.x, most = uGThin.y;
    #endif
    float f = most*pow(reach/max(far,reach), uGThin.z); show = clamp((f*1.12 - abs(aPiv.w))/(0.12*f+0.0001), 0.0, 1.0); grow = min(pow(f,-0.38), ${low ? '1.95' : '1.75'});
    #ifdef CARDS
      grow = min(grow, 1.25);
    #endif
    /* leaves right in front of your eyes, and leaves between you and what you are looking at, step aside */
    show *= smoothstep(0.12, 0.5, far);
    if (uGPart.w > 0.0) { vec3 to = uGPart.xyz - uGEye; float l = length(to), at = dot(-away, to)/l, r = uGPart.w*(0.35 + 0.65*at/l), out2 = length(-away - to*(at/l)); show *= 1.0 - (1.0-smoothstep(r*0.8, r*1.15, out2))*(1.0-smoothstep(l-uGPart.w*0.9, l-uGPart.w*0.45, at)); }
    /* Where a square bracket has come up, nothing grows through it, and the leaves close in front of its feet lie flat, so that the
       lower arm can be seen: without it, a bracket is only a hook. Where would the line from the eye through this leaf
       meet the pair? A: the middle of its feet, and how far it is up. B: which way it stands, half its width, its height.
       C: how far in front leaves give way, how near the middle they stay, because they belong to the thing itself, and how far to
       either side of it they do, when what stands there is as wide as the pair. */
    for (int i = 0; i < uGRoom; i++) { vec4 A = uGRoomA[i], B = uGRoomB[i], C = uGRoomC[i]; vec3 d = w - A.xyz, e = uGEye - A.xyz; vec2 across = vec2(-B.y, B.x); float v = dot(d.xz, across), ev = dot(e.xz, across), u = dot(d.xz, B.xy); if (ev < 0.0) { v = -v; ev = -ev; } if (v > C.x || v < -B.w) continue;
      float through = (1.0-smoothstep(0.17*B.w, 0.24*B.w, abs(abs(u)-(B.z-0.135*B.w))))*(1.0-smoothstep(0.12*B.w, 0.22*B.w, abs(v)))*(1.0-smoothstep(1.02*B.w, 1.12*B.w, d.y))*smoothstep(C.z-0.1, C.z+0.06, abs(u));
      float t = ev/max(ev-v, 0.05), hu = abs(dot(e.xz + (d.xz-e.xz)*t, B.xy)), hy = e.y + (d.y-e.y)*t, before = v > 0.0 && ev > v ? smoothstep(C.y, C.y+0.12*B.w, v)*(1.0-smoothstep(C.x*0.75, C.x, v))*(1.0-smoothstep(B.z+0.02*B.w, B.z+0.12*B.w, hu))*(1.0-smoothstep(0.34*B.w, 0.62*B.w, hy)) : 0.0;
      show *= 1.0 - A.w*max(through, before); }
  #endif
  float seed = fract(sin(dot(floor(w.xz*37.0), vec2(12.9898,78.233)))*43758.5453);
  vCol = aCol.rgb*aCol.rgb*1.3; vThin = 0.0; vPetal = 0.0;
  if (code > 127.5) {
    bool dotty = code > 191.5; float q = code - (dotty ? 192.0 : 128.0), r = 0.0005*exp2(q/9.0)*show*min(grow, dotty ? 1.9 : 1.6);
    r = max(r, min(far*uGThin.w, r*2.2)); vec3 e = normalize(uGEye - (modelMatrix*vec4(p,1.0)).xyz);
    if (dotty) { vec3 right = normalize(cross(vec3(0.0,1.0,0.0), e)+vec3(1e-5,0.0,0.0)), up = cross(e,right), o = right*n.x + up*n.y; p = pin + o*r/scale; n = e*0.5 + o; }
    else { float side = dot(n,n) > 0.55 ? 1.0 : -1.0; vec3 o = normalize(cross(normalize(n), e) + vec3(1e-5))*side; p += o*r/scale; n = normalize(e + o*0.95); }
    vPetal = 2.0;
  } else {
    float flex = mod(code,4.0)/3.0, thin = mod(floor(code/4.0),4.0)/3.0, sort = floor(code/16.0); vPetal = sort == 1.0 ? 1.0 : 0.0; vThin = thin;
    if (sort > 3.5) { p = pin + (p-pin)*show*min(grow,1.5); p.y += 0.004*sin(uTime*0.9 + w.x*1.7 + w.z)*(0.4+W)/scale; }
    else { if (sort == 1.0 || aPiv.w < 0.0) grow = min(sqrt(grow), 1.25); else if (thin < 0.5) grow = min(grow, 1.35);   /* a petal, a frond or a blade of grass looks wrong long before a leaf does */ vec3 d = (p-pin)*show*grow; float len = length(d), ph = seed*6.28 + dot(w,vec3(5.1,2.3,7.7));
      if (flex > 0.0 && len > 1e-6) { float gust = 0.74 + 0.26*sin(uTime*1.15 - dot(w.xz,uWindDir)*0.05), k = flex*W*(0.42*gust + 0.14*sin(uTime*2.7+ph) + 0.07*sin(uTime*6.1+ph*1.7)); vec3 a0 = d/len, b0 = a0 + vec3(uWindDir.x,0.25,uWindDir.y)*k + vec3(0.0,flex*0.03*sin(uTime*1.6+ph),0.0); b0 = normalize(b0);
        vec3 hh = normalize(a0+b0+vec3(0.0,1e-4,0.0)), n1 = 2.0*a0*dot(a0,n) - n; n = 2.0*hh*dot(hh,n1) - n1; d = b0*len + n*len*flex*0.05*sin(uTime*7.3+ph)*(0.15+0.6*W); }
      p = pin + d; } }
  p += gardenLean(w)/scale;
  #ifndef CARDS
    { float q = floor(aQ+0.5);
      if (q < 0.0) { float k = -q-1.0, id = floor(k/1024.0), r = k-id*1024.0, a = floor(r/32.0); vCut = uCut[int(id+0.5)]; vQ = vec3(a/15.0-1.0, (r-a*32.0)/30.0, seed); }
      else { float a = floor(q/181.0); vCut = vec4(0.0,0.0,-9.0,0.0); vQ = vec3(a/90.0-1.0, (q-a*181.0)/180.0, seed); } }
  #endif
  #ifdef CARDS
    vTuft = vec3(aUv.xy, floor(aUv.z*255.0+0.5));
  #endif
}
`;
/* The outline of a leaf, cut out of its rectangle. vQ.x goes across (-1 to 1) and vQ.y along (0 foot, 1 tip). vCut.z says what
   it is: 0 or more a leaf, with that many teeth; -1 a lily pad; -2 a fan of fingers; -3 a round thing; -9 not cut at all.
   On the edge a dot is only partly covered, which the smoothing of the picture turns into a clean line. */
const CUT = `
  float across = abs(vQ.x);
  if (vCut.z > -8.0) { float t = clamp(vQ.y,0.002,0.998), cov; vec2 d = vec2(vQ.x, vQ.y*2.0-1.0);
    if (vCut.z > -0.5) { float s = vCut.w*pow(t,vCut.x)*pow(1.0-t,vCut.y); if (vCut.z > 0.5) { float k = t*vCut.z; s *= 1.0-0.16*(1.0-fract(k))*(1.0-smoothstep(0.15,0.5,fwidth(k))); }
      float e = s-across; cov = clamp(e/fwidth(e)+0.5,0.0,1.0); across /= max(s,0.06); }
    else if (vCut.z > -1.5) { float r = length(d), e = min(1.0-r, d.y > 0.0 ? abs(d.x)-0.17*d.y : 1.0), a = atan(d.x,-d.y), w = fwidth(r); cov = clamp(e/w+0.5,0.0,1.0);
      diffuseColor.rgb *= 1.0 + (0.16*(1.0-smoothstep(0.0,0.16+w*3.0,abs(fract(a*2.55)-0.5)))*(1.0-r) - 0.22*smoothstep(0.86,1.0,r))*(1.0-smoothstep(0.02,0.12,w)) + 0.10*(vQ.z-0.5); }
    else if (vCut.z > -2.5) { float s = (vQ.x*0.5+0.5)*vCut.y, f = abs(fract(s)-0.5)*2.0, w = fwidth(s)*2.0, open = t < vCut.x ? 1.3 : pow((1.0-t)/(1.0-vCut.x),0.7); cov = clamp((open-f)/max(w,0.03)+0.5,0.0,1.0);
      diffuseColor.rgb *= 1.24 + (0.20*sign(fract(s)-0.5) - 0.22*smoothstep(0.8,1.0,f)*step(t,vCut.x))*(1.0-smoothstep(0.3,1.0,w)); }
    else { float r = length(d); cov = clamp((1.0-r)/fwidth(r)+0.5,0.0,1.0); }
    if (cov < uCrisp) discard; diffuseColor.a = cov; }
`;
const HEAD = 'uniform float uTime,uWind;uniform vec2 uWindDir;\n';
/* Five little pictures of twigs: oak, a finer sprig, pine needles, a pine fork, hanging moss. Red is light and shade, green is
   where there is something. The two pine ones and the moss are drawn with loose lines, the others with small leaves. */
const TUFT = 'vec4 tuftAt(vec3 q, sampler2D m){ vec2 c = vec2(mod(q.z,3.0), floor(q.z/3.0)); vec2 uv = vec2((c.x+clamp(q.x,0.01,0.99))/3.0, 1.0-(c.y+1.0-clamp(q.y,0.01,0.99))/2.0); return texture2D(m, uv); }\n';
const paintTufts = (N) => { const cv = document.createElement('canvas'); cv.width = N * 3; cv.height = N * 2; const c = cv.getContext('2d'), R = rng(77), v = (w) => w * (R() * 2 - 1), ink = (l) => { const k = Math.round(clamp(l) * 255); return `rgb(${k},255,0)`; }; c.fillStyle = 'rgb(140,0,0)'; c.fillRect(0, 0, N * 3, N * 2); c.lineCap = 'round';
  const cell = (i, f) => { c.save(); c.beginPath(); c.rect(i % 3 * N, Math.floor(i / 3) * N, N, N); c.clip(); c.translate(i % 3 * N, Math.floor(i / 3) * N); c.scale(N / 512, N / 512); f(); c.restore(); };
  const twig = (x, y, a, l, k, tip) => { const u = x + Math.sin(a) * l, w = y - Math.cos(a) * l; c.lineWidth = 2.2 + 0.9 * k * k * 0.6; c.strokeStyle = ink(0.34); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo((x + u) / 2 + v(l * 0.13), (y + w) / 2 + v(l * 0.08), u, w); c.stroke(); if (k > 0) { twig(u, w, a + v(0.41), l * (0.71 + v(0.09)), k - 1, tip); for (const s of [-1, 1]) { if (k > 1 && R() < 0.3) continue; const t = 0.71 + v(0.2); twig(x + (u - x) * t, y + (w - y) * t, a + s * (0.69 + v(0.36)), l * (0.56 + v(0.13)), k - 1, tip); } } else tip(u, w, a); };
  const oval = (x, y, a, w, h, l) => { c.fillStyle = ink(l); c.beginPath(); c.ellipse(x, y, w, h, a, 0, 2 * PI); c.fill(); };
  const oak = (n, w, h, d0) => (u, q, a) => { for (let j = 0; j < n; j++) { const b = a + v(1.5), d = R() * d0, z = 0.6 + 0.7 * R(); oval(u + Math.sin(b) * d, q - Math.cos(b) * d, b, w * z, h * z, 0.36 + R() * 0.62); } };
  cell(0, () => { for (const a of [-0.78, -0.38, 0.03, 0.42, 0.8]) twig(256, 508, a, 122 - 28 * Math.abs(a) + v(12), 3, oak(24, 5.2, 11, 34)); });
  cell(1, () => { for (const a of [-0.6, -0.2, 0.18, 0.62]) twig(256, 508, a, 128 - 24 * Math.abs(a) + v(12), 3, oak(14, 4.4, 11, 30)); });
  const needles = (n, l) => (u, q, a) => { for (let j = 0; j < n; j++) { const b = a + v(1.25), e = l * (0.6 + 0.5 * R()); c.strokeStyle = ink(0.35 + 0.6 * R()); c.lineWidth = 2.6; c.beginPath(); c.moveTo(u, q); c.quadraticCurveTo(u + Math.sin(b) * e * 0.6 + v(5), q - Math.cos(b) * e * 0.6, u + Math.sin(b + v(0.15)) * e, q - Math.cos(b) * e); c.stroke(); } };
  cell(2, () => { for (const a of [-0.7, -0.25, 0.2, 0.68]) twig(256, 505, a, 150 - 30 * Math.abs(a), 1, needles(52, 128)); }); cell(3, () => { for (const a of [-0.55, 0.05, 0.6]) twig(256, 508, a, 190, 1, needles(34, 92)); });
  cell(4, () => { for (let i = 0; i < 96; i++) { let x = 256 + v(1) * 190 * Math.sqrt(R()), y = 0; const l = 512 * (0.45 + 0.54 * R()) * (1 - Math.abs(x - 256) / 420), b = 0.45 + 0.5 * R(); let a = v(0.4); c.strokeStyle = ink(b); c.lineWidth = 2.4 + R() * 3; c.beginPath(); c.moveTo(256 + (x - 256) * 0.5, 0); while (y < l) { a = a * 0.8 + v(0.5); x += a * 9; y += 9; c.lineTo(256 + (x - 256) * Math.min(1, 0.5 + y / 200), y); if (R() < 0.12) { const s = v(1) * 13; c.moveTo(x + s, y + 14 + R() * 10); c.lineTo(256 + (x - 256) * Math.min(1, 0.5 + y / 200), y); } } c.stroke(); } });
  const t = new T.CanvasTexture(cv); t.format = T.RGFormat; t.colorSpace = T.NoColorSpace; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 4; return t; };

/* The light in the shade. Over the open town it is the blue of the sky. In a garden most of it has been somewhere first, on a
   wall, on bark, on other leaves, so here it loses part of its blue and there is a little more of it. */
const BOUNCE = (share, tint) => `{ vec3 fill = reflectedLight.indirectDiffuse/max(diffuseColor.rgb, vec3(0.002)); reflectedLight.indirectDiffuse = diffuseColor.rgb*mix(fill, vec3(dot(fill, vec3(0.25,0.60,0.15))), ${share})*(${tint}); }`;
/* Shadows are drawn from a thinner copy that stands in the same place, and a leaf must not be speckled by its own shadow. So a
   leaf asks whether the sun is hidden a hand's breadth further towards the sun. */
const LIFT = (far) => `#include <shadowmap_vertex>
  #ifdef USE_SHADOWMAP
    #if NUM_DIR_LIGHT_SHADOWS > 0
      for (int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i++) vDirectionalShadowCoord[i] += directionalShadowMatrix[i]*vec4(uSunTo*${far},0.0);
    #endif
    #if NUM_SUN_LIGHT_SHADOWS > 0
      vSunShadowWorldPosition.xyz += uSunTo*${far};
    #endif
  #endif`;
const leafMat = (cards, thinCopy) => { const m = new T.MeshStandardMaterial({ roughness: cards ? 0.8 : 0.58, side: T.DoubleSide }); m.name = 'garden-' + (cards ? 'tufts' : 'leaves') + (thinCopy ? '-far' : ''); if (cards) m.defines.CARDS = ''; if (thinCopy) m.defines.THINCOPY = ''; m.alphaToCoverage = cards || !thinCopy;
  return SSM.patchMaterial(m, { key: m.name, color: `
  diffuseColor.rgb = clamp(vCol, 0.0, 1.3);   /* on a sliver of a triangle the smoothing can ask for a colour far outside it: that is a spark */
  diffuseColor.rgb *= 1.0 - 0.32*vThin*(1.0-step(0.5,vPetal));
  #if !defined(CARDS) && !defined(THINCOPY)
    ${CUT}
    if (vThin > 0.0 && vPetal < 0.5 && vCut.z > -0.5) {   /* the ribs and veins of a leaf, which fade out before they are too small to see */
      float u = min(across,1.0), v = vQ.y, e = fwidth(vQ.x) + fwidth(v), fine = 1.0-smoothstep(0.05,0.32,e);
      if (fine > 0.0) { float rib = 1.0-smoothstep(0.012,0.07+0.5*e,u), ph = 7.9*v - 1.4*u + 0.26*u*u + 0.06*sin(12.0*v), al = abs(fract(ph)-0.5), vein = (1.0-smoothstep(0.01,0.10+fwidth(ph)*0.5,al))*(1.0-u*u); vec4 sp = texture(uSkin, vec3(vQ.xy*vec2(0.13,0.36)+vQ.z*7.0, 4.0));
        float k = vThin < 0.5 ? 0.45 : 1.0; diffuseColor.rgb *= 1.0 + fine*(k*(0.24*rib + 0.11*vein) - 0.16*smoothstep(0.86,1.0,u) + 0.34*(sp.g-0.5) + 0.18*(sp.b-0.5) + 0.05*sign(vQ.x)); diffuseColor.rgb += vec3(0.035,0.055,0.014)*fine*k*(0.42*rib + 0.16*vein); } }
  #endif
  #ifdef CARDS
    { vec2 dd = fwidth(vTuft.xy)*512.0; float lod = clamp(log2(max(dd.x,dd.y))*0.25, 0.0, 1.0); vec4 tx = tuftAt(vTuft,uTuft); float cov = clamp((tx.g - (vTuft.z > 3.5 ? 0.5 : mix(0.5, 0.34, lod)))/max(fwidth(tx.g),0.04)+0.5,0.0,1.0)*smoothstep(0.5,1.5,length(vViewPosition)); if (cov < uCrisp) discard;   /* moss thins out as you walk into it */
      diffuseColor.a = cov; diffuseColor.rgb *= 0.28 + 1.18*tx.r; }
  #endif`, extra: (sh) => { Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('void main() {', MOVE + 'void main() {').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 gPos = position; gardenLeaf(gPos, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = gPos;').replace('#include <shadowmap_vertex>', LIFT(cards ? '0.45' : '0.30'));
    sh.fragmentShader = 'precision highp sampler2DArray; uniform sampler2DArray uSkin; uniform float uCrisp; varying vec3 vCol; varying float vThin; varying float vPetal;\n#ifdef CARDS\nuniform sampler2D uTuft; varying vec3 vTuft;\n' + TUFT + '#else\nvarying vec3 vQ; varying vec4 vCut;\n#endif\n' + sh.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n if (vPetal > 1.5) normal = normalize(vNormal);')
      .replace('#include <lights_fragment_end>', `
      if (vThin > 0.0) { float back = saturate(dot(-normal, directLight.direction)*0.85 + 0.15), glow = pow(saturate(dot(-geometryViewDir, directLight.direction)), 3.0);
        vec3 through = diffuseColor.rgb * mix(vec3(1.32,1.22,0.45), vec3(1.0), vPetal);
        reflectedLight.directDiffuse += through * directLight.color * vThin * (0.24*back + 0.30*glow*back + 0.05*glow); }
      #include <lights_fragment_end>
      { vec3 up = (viewMatrix*vec4(0.0,1.0,0.0,0.0)).xyz; ${BOUNCE('0.62', 'vPetal > 0.5 ? vec3(1.56,1.40,1.24) : mix(vec3(2.05,1.85,1.38), vec3(2.30,2.20,1.14), vThin)')} reflectedLight.indirectDiffuse *= 1.0 - 0.38*uNight; reflectedLight.indirectDiffuse *= 1.0 + vThin*(0.12 + 0.6*saturate(-dot(normal,up)));   /* in the shade, light still comes through a leaf, and comes out greener */
        float sheen = vPetal > 1.5 ? 0.14 : vPetal > 0.5 ? 0.2 : 0.32; reflectedLight.directSpecular *= sheen; reflectedLight.indirectSpecular *= sheen*0.55; }`); } }); };
/* Shadows bend with the plants. They are always drawn from the thin copy. */
const shadeMat = (cards) => { const m = new T.MeshDepthMaterial({ side: T.DoubleSide }); m.defines = { THINCOPY: '' }; if (cards) m.defines.CARDS = '';
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, SSM.u, U); sh.vertexShader = HEAD + sh.vertexShader.replace('void main() {', MOVE + 'void main() {').replace('#include <begin_vertex>', 'vec3 transformed = position, gN = vec3(0.0,1.0,0.0); gardenLeaf(transformed, gN);');
    if (cards) sh.fragmentShader = 'uniform sampler2D uTuft; varying vec3 vTuft;\n' + TUFT + sh.fragmentShader.replace('#include <map_fragment>', 'if (tuftAt(vTuft,uTuft).g < 0.4) discard;'); };
  m.customProgramCacheKey = () => 'gardenshade' + (cards ? 'c' : ''); return m; };

/* ---------- what solid things are made of ----------
   Four small grey pictures (weathered board, oak bark, old concrete, stone) come from photographs that are part of the
   garden's own model. A fifth is speckle. Where a wall has courses or grooves, they are worked out from the place itself, by
   the same sums the model uses. The last number of aCol says which surface it is; the list is SURF in tools/build-garden.js. */
const SURFACE = `
  diffuseColor.rgb = clamp(vCol, 0.0, 1.3);
  float kd = floor(vKind+0.5), hgt = 0.0, skh = 0.0, rgh = 0.86, met = 0.0; vec2 skd = vec2(0.0);
  vec3 gp = vec3(567.0+(160.0-vWPos.x)/${S.toFixed(8)}, (vWPos.y-${Y0})/${S.toFixed(8)}, 700.0+(338.0-vWPos.z)/${S.toFixed(8)});
  /* lay the pictures on from above, from the front or from the side, whichever this dot faces most */
  vec3 way = abs(vWNor); bool top = way.y > max(way.x,way.z)*1.1, side = way.x > way.z;
  #define FLAT(v) (top ? (v).xz : side ? (v).zy : (v).xy)
  vec2 pl = FLAT(gp); float pk = 0.0;
  vec4 mot = texture(uSkin, vec3(pl*0.0215, 4.0)), fin = texture(uSkin, vec3(pl*0.172, 4.0));
  vec2 su = pl*0.093; float sl = 3.0;
  if (kd==1.0) { su = vUv2*vec2(0.018,0.21); sl = 0.0; } else if (kd==2.0 || kd==18.0) { su = (kd==18.0 ? gp.xz : vUv2)*vec2(0.055,0.19); sl = 0.0; }
  else if (kd==3.0 || kd==15.0) { su = vUv2 + vec2(0.05*mot.r, 0.03*mot.g); sl = 1.0; } else if (kd==4.0) { su = vec2(gp.x+gp.z, gp.y)*0.132; sl = 2.0; } else if (kd==5.0) { su = vUv2*0.245; sl = 2.0; }
  else if (kd==7.0) { su = vec2(gp.y*0.05, (gp.x+gp.z)*0.11); sl = 0.0; } else if (kd==9.0) { su = gp.xz*0.11; sl = 1.0; } else if (kd==22.0) { su = gp.xz*0.06; sl = 2.0; } else if (kd==11.0) { su = gp.xz*vec2(0.03,0.5); sl = 0.0; } else if (kd==13.0 || kd==16.0 || kd==17.0) { su = pl*0.21; pk = 0.21; } else if (kd==23.0) { su = gp.xy*0.29; sl = 3.0; } else pk = 0.093;
  float sk = texture(uSkin, vec3(su, sl)).r;
  #ifdef BUMP
  /* how the height changes from this dot to the next, right and up: asked for a little blurred, or bark turns to sand */
  vec2 sdx = pk > 0.0 ? FLAT(dFdx(gp))*pk : dFdx(su), sdy = pk > 0.0 ? FLAT(dFdy(gp))*pk : dFdy(su); float s0 = texture(uSkin, vec3(su, sl), 0.8).r; skd = vec2(texture(uSkin, vec3(su+sdx, sl), 0.8).r - s0, texture(uSkin, vec3(su+sdy, sl), 0.8).r - s0);
  #endif
  float body = mix(0.80, 1.15, smoothstep(0.22,0.80,mot.r));
  if (kd==1.0) { diffuseColor.rgb *= 0.86 + 0.26*sk + 0.16*(fin.r-0.5); skh = 0.10; rgh = 0.7; }
  else if (kd==2.0 || kd==18.0) { float line = 1.0; if (kd==18.0) { float b = gp.z/2.15; float e = fwidth(b); line = mix(1.0 - 0.55*(1.0-smoothstep(0.015,0.035+e,0.5-abs(fract(b)-0.5))), 0.95, clamp(e*2.2,0.0,1.0)); line *= 0.9+0.2*texture(uSkin,vec3(floor(b)*0.137,0.31,4.0)).g; }
    diffuseColor.rgb *= (0.45 + 1.1*sk)*(0.84 + 0.32*mot.g)*line; skh = 0.35; rgh = 0.9; }
  else if (kd==3.0) { diffuseColor.rgb *= (0.52 + 1.05*sk)*(0.76 + 0.48*mot.g)*vec3(1.22,1.02,0.84); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25,0.27,0.18), 0.30*smoothstep(0.62,0.80,mot.g)); skh = 0.62; rgh = 1.0; }
  else if (kd==4.0) { float row = (gp.y+0.005)/1.391, al = (abs(vWNor.z) > 0.6 ? gp.x-659.795 : gp.z-809.985)/3.85 + 0.5*mod(floor(row),2.0), e1 = fwidth(row), e2 = fwidth(al), fr = abs(fract(row)-0.5), fa = abs(fract(al)-0.5), fade = 1.0-smoothstep(0.25,1.1,e1), chip = texture(uSkin, vec3(floor(al)*0.137+0.01, floor(row)*0.219+0.03, 4.0)).g;
    float j = max(smoothstep(0.455-e1*0.6,0.485,fr), smoothstep(0.484-e2*0.6,0.495,fa))*fade; diffuseColor.rgb *= (0.92 + 0.16*sk + 0.14*(fin.g-0.5))*(0.90+0.2*chip)*(1.0-0.24*j); skh = 0.08; hgt = -0.10*j*(1.0-smoothstep(0.08,0.3,max(e1,e2))); rgh = 0.78; }
  else if (kd==5.0) { diffuseColor.rgb *= (0.42+1.15*sk)*(0.85+0.3*fin.r); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.058,0.064,0.021), 0.45*smoothstep(0.55,0.8,mot.g)); skh = 0.7; rgh = 0.95; }
  else if (kd==6.0) { float co = gp.y/0.861, tab = (gp.x+gp.z)*0.186 + 0.5*mod(floor(co),2.0), e = fwidth(co), chip = texture(uSkin, vec3(floor(tab)*0.121+0.013, floor(co)*0.227+0.07, 4.0)).g;
    float edge = 1.0-smoothstep(0.015,0.09+0.47*e,fract(co)), slash = 1.0-smoothstep(0.005,0.03+0.34*fwidth(tab),fract(tab)), fade = 1.0-smoothstep(0.1,0.85,e); diffuseColor.rgb *= (0.74+0.52*chip+0.2*(fin.r-0.5))*(1.0-fade*(0.55*edge+0.34*slash)); hgt = 0.6*fract(co)*(1.0-smoothstep(0.05,0.2,e)); rgh = 0.92; }
  else if (kd==7.0) { float ac = (abs(vWNor.z) > 0.6 ? gp.x-778.5 : gp.z-624.5)/3.0, g = abs(fract(ac)-0.5), e = fwidth(ac), seam = smoothstep(0.455-e*0.7,0.49,g)*(1.0-smoothstep(0.2,0.8,e)); diffuseColor.rgb *= (0.74+0.50*sk+0.16*(fin.r-0.5))*(1.0-0.66*seam)*1.35; skh = 0.15; hgt = -0.5*seam; rgh = 0.8; }
  else if (kd==8.0) { diffuseColor.rgb *= (0.55+0.95*sk)*(0.72+0.56*mot.g); skh = 0.9; }
  else if (kd==9.0) { float cl = texture(uSkin, vec3(gp.xz*0.043, 4.0)).b; diffuseColor.rgb *= (0.42+0.62*fin.r+0.30*(cl-0.5))*vec3(0.74,0.60,0.50); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12,0.070,0.042), 0.4*smoothstep(0.60,0.70,fin.g)); hgt = 0.55*fin.r+0.3*cl; rgh = 1.0; }
  else if (kd==10.0) { float bl = 0.18*cos(gp.y*17.8)*(1.0-smoothstep(0.2,0.7,fwidth(gp.y*2.83))); diffuseColor.rgb = (diffuseColor.rgb*0.8 + 0.05*smoothstep(0.35,0.75,mot.r)*vec3(0.9,1.0,0.95))*(1.0+bl); rgh = 0.12; }
  else if (kd==11.0) { diffuseColor.rgb *= 0.86+0.2*sk+0.24*(fin.r-0.5); rgh = 0.42; met = 0.55; }
  else if (kd==12.0) { diffuseColor.rgb *= 0.92+0.26*(mot.g-0.5)+0.12*(fin.r-0.5); rgh = 0.46; met = 0.18; }
  else if (kd==13.0) { diffuseColor.rgb *= 0.90+0.18*sk+0.18*(fin.r-0.5); rgh = 0.72; }
  else if (kd==14.0) { rgh = 0.12; } 
  else if (kd==15.0) { diffuseColor.rgb *= (0.55+0.55*sk+0.4*fin.g); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62,0.33,0.16), 0.5*smoothstep(0.52,0.66,mot.g)); skh = 0.5; rgh = 0.7; }
  else if (kd==16.0) { diffuseColor.rgb *= 0.80+0.30*sk+0.26*(fin.g-0.5); skh = 0.45; hgt = 0.2*fin.r; rgh = 0.9; }
  /* The small stone figure by the door. Its model has a grained stone laid on from the front only, so on the smooth patch at the back of the head, where nobody cut any curls, the grain is drawn out into streaks. That is how it is, and it is kept. */
  else if (kd==23.0) { float g1 = texture(uSkin, vec3(mat2(0.8,0.6,-0.6,0.8)*gp.xy*0.80, 4.0)).g, g2 = texture(uSkin, vec3(gp.xy*1.35+0.3, 4.0)).g, g3 = texture(uSkin, vec3(gp.xy*0.11, 4.0)).r; diffuseColor.rgb *= vec3(0.92,0.82,0.66)*(0.40+1.15*g2)*mix(1.0, 0.30, smoothstep(0.55,0.64,g1*0.8+g3*0.2)); hgt = 0.10*g2-0.16*smoothstep(0.54,0.66,g1*0.8+g3*0.2); rgh = 0.95; }
  else if (kd==17.0) { diffuseColor.rgb *= (0.72+0.42*sk+0.4*(fin.g-0.5))*vec3(1.16,1.04,0.86); skh = 0.5; rgh = 0.55; met = 0.10; }
  else if (kd==20.0) { diffuseColor.rgb *= 0.82+0.3*fin.g; hgt = 0.12*fin.g; rgh = 1.0; }
  else if (kd==22.0) { float cl = texture(uSkin, vec3(gp.xz*0.017, 4.0)).b; diffuseColor.rgb *= (0.80+0.36*sk)*(0.86+0.28*cl); skh = 0.12; rgh = 0.9; }   /* poured concrete */
  else if (kd==21.0) { diffuseColor.rgb *= 0.92+0.18*mot.g; rgh = 0.34; }
  else { diffuseColor.rgb *= 0.90+0.22*(fin.g-0.5); rgh = 0.62; }
  diffuseColor.rgb *= mix(body, 1.0, kd==14.0 || kd==10.0 ? 1.0 : 0.35);
`;
const solidMat = (low) => { const m = new T.MeshStandardMaterial({ roughness: 0.86 }); m.name = 'garden-solid'; if (!low) m.defines.BUMP = '';
  return SSM.patchMaterial(m, { key: m.name + low, color: SURFACE, rough: 'roughnessFactor = max(roughnessFactor, rgh - 0.42);',   /* wet boards shine, but they are no mirror. The shingles hardly shine at all: a flat roof lit up like a lamp under the moon */
    extra: (sh) => { Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute vec4 aCol; attribute vec2 aUv; uniform vec3 uSunTo; varying vec3 vCol; varying float vKind; varying vec2 vUv2;\n' + MOVE.slice(MOVE.indexOf('vec3 gardenLean'), MOVE.indexOf('void gardenLeaf')) + 'void main() {')
      .replace('#include <begin_vertex>', 'vec3 transformed = position; { float c = floor(aCol.a*255.0+0.5); vCol = aCol.rgb*aCol.rgb*1.3; vKind = mod(c,64.0); vUv2 = aUv/32.0; if (c > 63.5) { vec3 w = (modelMatrix*vec4(position,1.0)).xyz; transformed += gardenLean(w)/modelMatrix[0].x; } }').replace('#include <shadowmap_vertex>', LIFT('0.07'));
    sh.fragmentShader = 'precision highp sampler2DArray; uniform sampler2DArray uSkin; varying vec3 vCol; varying float vKind; varying vec2 vUv2;\n' + sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rgh;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = met;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular = min(reflectedLight.directSpecular*(kd==6.0 || kd==9.0 ? 0.12 : 1.0), vec3(0.8)); if (kd==6.0 || kd==9.0) reflectedLight.indirectSpecular *= 0.4;   /* a glint, but never a spark: from across the street a spark flickers */\n' + BOUNCE('0.42', '(kd==23.0 ? vec3(1.95,1.82,1.66) : vec3(1.42,1.34,1.26))'))
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      /* where two skins of a statue meet, their directions can cancel out; one such dot would light up the whole picture */
      if (!(dot(normal,normal) > 0.5)) normal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)) + vec3(0.0,0.0,1e-9));
      #ifdef BUMP
      { vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition), r1 = cross(dy,normal), r2 = cross(normal,dx); float det = dot(dx,r1); vec2 dh = (vec2(dFdx(hgt),dFdy(hgt)) + skh*skd)*0.022*(1.0-smoothstep(9.0,26.0,length(vViewPosition))); vec3 lean = abs(det)*normal - sign(det)*(dh.x*r1 + dh.y*r2); float ll = length(lean); if (ll > abs(det)*0.3 && ll < abs(det)*4.0) normal = lean/ll; }
      #endif`); } }); };
/* The pool screen: thin dark net, mostly air. */
const netMat = () => { const m = new T.MeshStandardMaterial({ color: '#0b0d0e', roughness: 0.9, transparent: true, opacity: 0.66, side: T.DoubleSide, depthWrite: false }); m.name = 'garden-net'; return SSM.patchMaterial(m, { key: 'garden-net', wet: false }); };

/* Value noise that repeats, for the speckle. */
const speckle = (n) => { const R = rng(34761), tiles = [4, 8, 16, 32, 64, 128].map(z => ({ z, f: Float32Array.from({ length: z * z }, R) })), out = new Uint8Array(n * n * 2), at = (t, u, v) => { const z = t.z, x = u * z, y = v * z, i = x | 0, j = y | 0; let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const i1 = (i + 1) % z, j1 = (j + 1) % z * z, j0 = j * z; return (1 - b) * ((1 - a) * t.f[i + j0] + a * t.f[i1 + j0]) + b * ((1 - a) * t.f[i + j1] + a * t.f[i1 + j1]); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = tiles.map(t => at(t, x / n, y / n)), o = (y * n + x) * 2; out[o] = 255 * (v[0] * 0.339 + v[1] * 0.266 + v[2] * 0.167 + v[3] * 0.114 + v[4] * 0.076 + v[5] * 0.038); out[o + 1] = 255 * (0.28 * v[1] + 0.31 * v[2] + 0.21 * v[3] + 0.12 * v[4] + 0.08 * v[5]); } return out; };
const skins = async (list, N) => { const names = ['timber', 'oak', 'concrete', 'slab'], data = new Uint8Array(N * N * 4 * 5), cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d', { willReadFrequently: true });
  await Promise.all(names.map((n, i) => new Promise((ok) => { const im = new Image(); im.onload = () => { c.drawImage(im, 0, 0, N, N); const d = c.getImageData(0, 0, N, N).data; let sum = 0; for (let k = 0; k < d.length; k += 4) sum += d[k]; const mean = sum / (d.length / 4), o = i * N * N * 4; for (let k = 0; k < d.length; k += 4) data[o + k] = clamp(128 + (d[k] - mean) * 1.15, 0, 255); /* grey, so one of the four numbers is enough */ ok(); }; im.onerror = () => { data.fill(128, i * N * N * 4, (i + 1) * N * N * 4); ok(); }; im.src = list[n]; })));
  const sp = speckle(256), o = 4 * N * N * 4; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = (y % 256 * 256 + x % 256) * 2, b = ((y * 5 + 31) % 256 * 256 + (x * 5 + 77) % 256) * 2, k = o + (y * N + x) * 4; data[k] = sp[a]; data[k + 1] = sp[a + 1]; data[k + 2] = sp[b]; data[k + 3] = 255; }
  const t = new T.DataArrayTexture(data, N, N, 5); t.format = T.RGBAFormat; t.type = T.UnsignedByteType; t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.version = 1; t.source.needsUpdate = true;   /* not needsUpdate: core.js has taught pictures of this sort to be about faces */ t.onUpdate = () => { t.source.data = { data: null, width: N, height: N, depth: 5 }; t.onUpdate = null; }; return t; };

/* ---------- building ---------- */
const LANDMARKS = [[799, 876, 26, 10], [353, 817, 20, 20]];   /* the arch and the round trellis are made of thin pieces, but they should not be the first to go */
const STEPS = 64, AWAY = 20, blocksOf = [], cells = [], statues = [], thinCopies = []; let near = null, farther = null, farSolid = null;
/* How far through the shuffled list to draw, for each sixty-fourth of the leaves. */
const build = async () => {
  const D = SSM.gardenData; if (!D) return; const t0 = performance.now(), group = api.group = new T.Group(); group.name = 'garden'; near = new T.Group(); farther = new T.Group(); near.name = 'garden near'; farther.name = 'garden thin copy'; group.add(near, farther);
  sky = D.sky; sky.d = unzip(D.skyData); D.skyData = null; const SH = D.shapes, one3 = [1, 1, 1]; for (const s of SH) { s.lo = s.lo || one3; s.hi = s.hi || one3; s.corners = s.v.length / 8; }
  { const seen = new Map(); for (const s of SH) if (s.cut) { const key = s.cut.join(); if (!seen.has(key)) { const [a, b, z] = s.cut, p = a / (a + b); U.uCut.value[seen.size].set(a, b, z, z < 0 ? 0 : 1 / (Math.pow(p, a) * Math.pow(1 - p, b))); seen.set(key, seen.size); } s.cutAt = seen.get(key); } }
  const plainest = (s) => { while (s.plain != null) s = SH[s.plain]; return s; };
  const most = low ? 0.62 : 1;   /* on low, a good third of the leaves are never even built */
  U.uSkin.value = await skins(D.skins, SSM.fine < 1 ? 256 : Q.skin); U.uTuft.value = paintTufts(SSM.fine < 1 ? 256 : 512); D.skins = null;
  for (const s of SH) if (s.kz === undefined) s.kz = 0;
  const mats = { leaf: leafMat(false), card: leafMat(true), leafFar: leafMat(false, true), cardFar: leafMat(true, true), solid: solidMat(low), net: netMat() }; api.materials = mats; const shade = { leaf: shadeMat(false), card: shadeMat(true) };
  let corners = 0, pieces = 0, tris = 0;

  /* leaves, and the tufts of leaves that make the crowns of the trees */
  const shareAt = (d) => Math.pow(Math.min(1, Q.near / d), FALL) * Q.keep;
  const R = rng(4071), flowers = new Set(SH.map((s, i) => (s.code >> 4) === 1 && s.code < 64 || /^(fan|palm|banana|lance8|spiral|antler|dot|stem|pinna)/.test(s.n) ? i : -1));
  for (const kind of ['leaf', 'card']) {
    const rows = kind === 'leaf' ? D.leaves : D.cards, u = kind === 'leaf' ? unfold(D.leaves, SH, D.cell, D.leafData) : apart(D.cardData, [[-1, 16]]), size = kind === 'leaf' ? D.cell : 400, thin = [], tight = kind === 'leaf'; let o = 0; if (tight) D.leafData = null; else D.cardData = null;
    /* on low, four squares at a time make one, because there every separate thing to draw counts */
    const plots = new Map(); for (const row of rows) { const a = row[0] % 100, b = Math.floor(row[0] / 100), J = tight ? Q.join : 1, key = Math.floor(a / J) + 100 * Math.floor(b / J); if (!plots.has(key)) plots.set(key, { x: 150 + (Math.floor(a / J) + 0.5) * J * size, z: -60 + (Math.floor(b / J) + 0.5) * J * size, w: J * size, runs: [], count: 0 }); const plot = plots.get(key), wide = 16;
      /* Flowers come early in the list, so that they are the last to go. */
      for (let i = 1; i < row.length; i += 3) { const s = SH[row[i]], n = row[i + 2]; plot.runs.push({ s, n, o, wide, w: / carpet$/.test(s.n) ? 0.22 : flowers.has(row[i]) ? 0.45 : 1, i: 0, get: (at) => read(u, at) }); o += n * wide; plot.count += n; } }
    for (const plot of plots.values()) { const { runs, count } = plot, cx = plot.x, cz = plot.z;
      let y0 = 1e9, y1 = -1e9, big = 0; { let lowest = 65535, highest = 0, size = 0; for (const q of runs) for (let i = 0, p = q.o; i < q.n; i++, p += q.wide) { const y = u[p + 2] | u[p + 3] << 8, a = u[p + 10], b = u[p + 11]; if (y < lowest) lowest = y; if (y > highest) highest = y; if (a > size) size = a; if (b > size) size = b; } y0 = -35 + lowest / 65535 * 180; y1 = -35 + highest / 65535 * 180; big = SIZE[size]; }   /* how low, how high and how large: all three are plain in the bytes */ const cy = (y0 + y1) / 2, r = Math.max(plot.w / 2, (y1 - y0) / 2) + big * 1.25;
      const C = new T.Vector3(wx(cx), wy(cy), wz(cz)), hw = plot.w * S / 2, hh = (y1 - y0) * S / 2, box = new T.Box3(new T.Vector3(C.x - hw, C.y - hh, C.z - hw), new T.Vector3(C.x + hw, C.y + hh, C.z + hw)), cell = { box, kind, looks: [] };
      /* each square twice: with every corner, for when you stand in it, and with the plainest leaves, for everywhere else */
      const some = tight ? low ? [[true, most]] : [[false, 1], [true, Math.min(1, shareAt(Q.fine) * 1.15)]] : [[false, 1]];
      for (const [bare, top] of some) { let nv = 0, ni = 0; for (const q of runs) { q.k = bare && q.s.plain != null ? SH[q.s.plain] : q.s; q.m = Math.min(q.n, Math.ceil(q.n * top / q.w)); q.i = 0; nv += q.k.corners * q.m; ni += q.k.i.length * q.m; }
        const B = new Bag(C, r * S * 1.01, nv, ni, kind), marks = new Uint32Array(STEPS + 1); for (let step = 0; step < STEPS; step++) { marks[step] = B.k; for (const q of runs) { const to = Math.min(q.m, Math.ceil((step + 1) / STEPS / q.w * q.n)); for (; q.i < to; q.i++) { const rank = (q.i + 0.5) / q.n * q.w; q.get(q.o + q.i * q.wide); leaf(B, q.k, q.s, q.w < 1 ? -rank : rank); if (bare === some[0][0] && rank < Q.thin * (tight ? 1 : 4) && q.s.code < 64 && Math.max(P.kx, P.ky) * S > 0.06) thin.push([q.o + q.i * q.wide, q.s, q.get]); } } } marks[STEPS] = B.k;
        B.reach = Math.hypot(hw * 1.42 + 0.4, hh + 0.6) / B.r; const me = B.mesh(mats[kind], kind + cells.length); near.add(me); cell.looks.push({ me, marks }); corners += B.n; if (bare === some[0][0]) { pieces += count; tris += B.k / 3; } }
      cells.push(cell); plot.cell = cell; if (cells.length % 6 === 0) await pause(); }
    /* From twenty metres off, a whole block of squares is one thing to draw. */
    if (tight) { const blocks = new Map(); for (const plot of plots.values()) { const key = Math.floor((plot.x - 150) / 400) + 100 * Math.floor((plot.z + 60) / 400); if (!blocks.has(key)) blocks.set(key, []); blocks.get(key).push(plot); }
      for (const list of blocks.values()) { if (list.length < 2) continue; const box = new T.Box3(), top = Math.min(1, shareAt(AWAY) * 1.2), runs = []; for (const p of list) { box.union(p.cell.box); runs.push(...p.runs); } let nv = 0, ni = 0; for (const q of runs) { q.k = plainest(q.s); q.m = Math.min(q.n, Math.ceil(q.n * top / q.w)); q.i = 0; nv += q.k.corners * q.m; ni += q.k.i.length * q.m; }
        const C = box.getCenter(new T.Vector3()), D3 = box.getSize(new T.Vector3()), R3 = Math.max(D3.x, D3.y, D3.z) / 2 + 1.6, B = new Bag(C, R3, nv, ni, kind), marks = new Uint32Array(STEPS + 1); for (let step = 0; step < STEPS; step++) { marks[step] = B.k; for (const q of runs) { const to = Math.min(q.m, Math.ceil((step + 1) / STEPS / q.w * q.n)); for (; q.i < to; q.i++) { const rank = (q.i + 0.5) / q.n * q.w; q.get(q.o + q.i * q.wide); leaf(B, q.k, q.s, q.w < 1 ? -rank : rank); } } } marks[STEPS] = B.k;
        B.reach = (D3.length() / 2 + 0.8) / R3; const me = B.mesh(mats[kind], 'block' + cells.length); near.add(me); corners += B.n; const cell = { box, kind, looks: [{ me, marks }], of: list.map(p => p.cell) }; blocksOf.push(cell); } await pause(); }
    /* the thin copy: a few of the larger ones, grown to cover for the rest */
    for (let i = thin.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)), t = thin[i]; thin[i] = thin[j]; thin[j] = t; } let nv = 0, ni = 0; for (const t of thin) { t[1] = [t[1], t[1].bare != null ? SH[t[1].bare] : plainest(t[1])]; nv += t[1][1].corners; ni += t[1][1].i.length; }
    const mid = LOT.getCenter(new T.Vector3()); mid.y = 4; const B = new Bag(mid, 60, nv, ni, kind), g = tight ? Math.min(4, 0.72 / Math.sqrt(Q.thin)) : Math.min(1.6, 0.85 / Math.sqrt(Q.thin * 4)); for (const [at, [own, k], get] of thin) { get(at); leaf(B, k, own, 0, g); }
    B.reach = 1; const me = B.mesh(mats[kind + 'Far'], 'far ' + kind); me.castShadow = true; me.customDepthMaterial = shade[kind]; farther.add(me); thinCopies.push({ me, all: B.k }); corners += B.n; await pause(); }

  /* solid things, largest first */
  for (const s of D.ones) s.d = apart(s.d, [[s.n * 6, 6, true], [s.n * 3, 3], [s.n * 3, 3], [-1, 2, true]]);
  { const u = apart(D.solidData, [[-1, 19]]), big = []; let o = 0; D.solidData = null;
    for (const row of D.solids) { const list = []; for (let i = 1; i < row.length; i += 3) for (let k = 0; k < row[i + 2]; k++, o += 19) { readSolid(u, o); const s = SH[row[i]], w = s.solid && s.v[1] === -1 ? 2 : 1, a = P.kx * w, b = P.ky, c = P.kz * w, size = Math.sqrt(a * b + b * c + a * c) * S * 0.7 * (LANDMARKS.some(m => Math.abs(P.x - m[0]) < m[2] && Math.abs(P.z - m[1]) < m[3]) ? 5 : 1); list.push({ o, s: row[i], m: row[i + 1], size }); if (size > Q.shade) big.push(list[list.length - 1]); } list.sort((a, b) => b.size - a.size);
      let nv = 0, ni = 0, r = 1; const cx = 150 + (row[0] % 100 + 0.5) * 200, cz = -60 + (Math.floor(row[0] / 100) + 0.5) * 200, box = new T.Box3(), v = new T.Vector3(); for (const e of list) { nv += SH[e.s].corners; ni += SH[e.s].i.length; readSolid(u, e.o); const h = Math.hypot(P.kx, P.ky, P.kz); r = Math.max(r, Math.abs(P.x - cx) + h, Math.abs(P.y) + h, Math.abs(P.z - cz) + h); box.expandByPoint(v.set(wx(P.x), wy(P.y), wz(P.z)).addScalar(h * S * 0.5)); box.expandByPoint(v.addScalar(-h * S)); }
      const cell = { solid: true, box, looks: [] }; for (const bare of low ? [true] : [false, true]) { if (bare) { nv = ni = 0; for (const e of list) { const k = SH[e.s].plain || e.s; nv += SH[k].corners; ni += SH[k].i.length; } }
        const B = new Bag(new T.Vector3(wx(cx), wy(0), wz(cz)), r * S * 1.01, nv, ni, 'solid'), marks = []; let next = 4;   /* marks: how many triangles for things down to a size */
        for (const e of list) { while (e.size < next) { marks.push([next, B.k]); next *= 0.84; } readSolid(u, e.o); solid(B, SH[bare && SH[e.s].plain || e.s], e.m); } marks.push([next, B.k]); const me = B.mesh(mats.solid, 'solid' + cells.length), g = me.geometry; box.getBoundingSphere(g.boundingSphere); g.boundingSphere.center.sub(B.c).divideScalar(B.r); g.boundingSphere.radius /= B.r; near.add(me); cell.looks.push({ me, sizes: marks }); corners += B.n; if (!bare || low) { pieces += list.length; tris += B.k / 3; } }
      cells.push(cell); await pause(); }
    big.sort((a, b) => b.size - a.size); let nv = 0, ni = 0; for (const e of big) { e.s = SH[e.s].plain || e.s; nv += SH[e.s].corners; ni += SH[e.s].i.length; } const statue = D.ones.filter(s => s.surf !== 19 && s.r * S > (low ? 0.5 : 0.2)); for (const s of statue) { nv += s.n; ni += s.lists[s.lists.length - 1]; } const mid = LOT.getCenter(new T.Vector3()); mid.y = 4; const B = new Bag(mid, 60, nv, ni, 'solid'); let half = 0; for (const e of big) { readSolid(u, e.o); solid(B, SH[e.s], e.m); if (e.size > 0.55) half = B.k; }
    for (const s of statue) one(s, s.d, B, s.lists.length - 1); B.reach = 1; farSolid = B.mesh(mats.solid, 'far solid'); farSolid.castShadow = true; farther.add(farSolid); farSolid.userData.half = half; farSolid.userData.all = B.k; corners += B.n; }

  /* statues and other things there is one of */
  for (const s of D.ones) { const n = s.n, B = new Bag(new T.Vector3(wx(s.c[0]), wy(s.c[1]), wz(s.c[2])), s.r * S, n, s.lists.reduce((a, v) => a + v, 0), 'solid'); one(s, s.d, B, -1);
    const me = B.mesh(s.surf === 19 ? mats.net : mats.solid, s.name); me.geometry.boundingSphere.radius = 1.7; if (s.surf === 19) { me.renderOrder = 3; me.receiveShadow = false; } near.add(me); statues.push({ me, box: new T.Box3().setFromCenterAndSize(me.position, new T.Vector3(1, 1, 1).multiplyScalar(B.r * 2)), lists: s.lists, r: s.r * S, always: s.r > 40 }); corners += n; tris += s.lists[0] / 3; s.d = null; }
  D.leaves = D.cards = D.solids = D.ones = null;

  name(D.places); block(); SSM.world.add(group); hook(); api.stats = { corners, pieces, triangles: Math.round(tris), squares: cells.length, ms: Math.round(performance.now() - t0) }; api.ready = true; };

/* ---------- where things are ----------
   ry: the side the garden's own tour looks at it from. r: about half its size, in metres. */
const name = (list) => { for (const [id, x, y, z, span, yaw, tilt] of list) api.at[id] = { x: wx(x), y: wy(y), z: wz(z), ry: yaw + PI, tilt, r: Math.round(clamp(span * S * 0.5, 0.1, 9) * 100) / 100 }; };
/* A place to put the camera: p is where to stand and l what to look at. k: 1 fills the picture, 2 is twice as far away. */
api.view = (id, k = 1) => { const a = api.at[id]; if (!a) return null; const d = a.r * 2.3 * k + 0.25, c = Math.cos(a.tilt) * d; return { p: [a.x + Math.sin(a.ry) * c, a.y + Math.sin(a.tilt) * d, a.z + Math.cos(a.ry) * c], l: [a.x, a.y, a.z] }; };

/* Room for the square brackets (garden-brackets.js says where and how much): { x, y, z, ry, w, h, up, near, keep, own } for each pair. */
api.rooms = () => U.uGRoom.value;
api.room = (list) => { U.uGRoom.value = Math.min(ROOMS, list.length); for (let i = 0; i < U.uGRoom.value; i++) { const q = list[i]; U.uGRoomA.value[i].set(q.x, q.y, q.z, q.up); U.uGRoomB.value[i].set(Math.cos(q.ry), -Math.sin(q.ry), q.w / 2, q.h); U.uGRoomC.value[i].set(q.near, q.keep, q.own == null ? -1 : q.own, 0); } };

api.aside = null; api.part = (id) => { const a = typeof id === 'string' ? api.at[id] : id; api.aside = a ? { x: a.x, y: a.y, z: a.z, r: Math.min(a.r || 0.6, 2.5) } : null; };

/* ---------- things you cannot walk through ----------
   The house, the shed, the fences and the edge of the lake belong to the land (ground.js). These are the garden's own, in its
   own units: trunks [x, z, radius], raised beds and furniture [x, z, width, depth, top], and round things [x, z, radius, top, name]. */
const TRUNKS = [[390, 837, 8], [388, 508, 7], [450, 377, 7], [866, 400, 7], [363, 686, 7], [302, 1186, 7], [584, 1069, 6.5], [723, 1038, 6.5], [411, 239, 6], [494, 154, 5], [659, 234, 4.5], [800, 341, 4.5], [487, 209, 4], [455, 158, 3.5], [462, 231, 3.5], [802, 535, 6]];
const BEDS = [[278, 1115, 54, 18, 8.6, 'bed'], [279, 1078, 52, 18, 8.6, 'bed'], [252, 1082, 14, 52, 8.6, 'bed'], [368, 1066, 20, 50, 8.6, 'bed'], [343, 831, 18, 21, 5.6, 'bed'], [310, 804, 28, 17, 5.6, 'bed'], [317, 859, 18, 54, 8, 'planter'], [336, 900, 21, 17, 8, 'planter'], [320, 716.5, 17, 48, 7.5, 'planter'],
  [442, 686, 18, 18, 15, 'compost'], [780, 580, 16, 29, 9, 'racks'], [762, 627, 16, 25, 12, 'potting'], [466, 249, 30, 9, 6, 'bench'], [455, 777, 19, 16, 22, 'unit'], [451, 593, 21, 19, 14, 'unit']];
const POSTS = [[338, 1017, 7.5, 26, 'tower'], [325, 1033, 7.5, 26, 'tower'], [312, 1027, 6.5, 12.6, 'tub'], [735, 935, 4, 24, 'heron'], [588, 837, 3.5, 17.7, 'statue'], [623, 940, 3.5, 8.8, 'statue'], [605, 943, 3.5, 6.8, 'statue'], [470, 509, 3.5, 7.2, 'statue'], [511, 325, 3.5, 8.7, 'statue'], [412, 838, 2.5, 8.7, 'statue'], [817, 886, 2.5, 8.2, 'statue'],
  [480, 323, 6, 10, 'planter'], [672, 235, 6.5, -10, 'planter'], [438, 558, 5.5, 13, 'birdbath'], [695, 924, 6, 11, 'birdbath'], [574, 965, 4, 4.5, 'rock'], [783, 875, 2, 20, 'arch'], [818, 875, 2, 20, 'arch']];
const block = () => { const list = api.solids = [], c = SSM.solid.circle, b = SSM.solid.box; for (const [x, z, r] of TRUNKS) list.push(c(wx(x), wz(z), r * S, wy(60), 'garden tree')); for (const [x, z, w, d, h, tag] of BEDS) list.push(b(wx(x + w / 2), wz(z + d / 2), w * S, d * S, 0, wy(h), 'garden ' + tag)); for (const [x, z, r, h, tag] of POSTS) list.push(c(wx(x), wz(z), r * S, wy(h), 'garden ' + tag)); };

/* ---------- every picture ---------- */
const VIEW = new T.Matrix4(), SEEN = new T.Frustum(), todo = [], AT = new T.Vector3(); let thrift = 1;
/* How much of one square to draw from here. k: how plain everything has to be. When it has to be very plain, the leaves right
   in front of you must do with fewer as well (`atHand`), or else everything further off would have to pay for them. But a tree
   trunk, a door or a window never goes, however slow the machine. */
const atHand = (k) => k < 1.5 ? 1 : Math.pow(1.5 / k, 0.7);
const count = (c, k, zoom) => { const d = c.d; c.pick = c.looks.length > 1 && (d * k * zoom > Q.fine * (c.solid ? 1.7 : 1) || k > 3 && !c.solid) ? 1 : 0; const q = c.looks[c.pick]; if (c.solid) return lay(q.sizes, d * Q.solid * Math.pow(Math.min(k, 5), 0.7) * zoom);
  const card = c.kind === 'card', R = Q.near / k / zoom * (card ? 4 : 1); return q.marks[Math.min(STEPS, Math.ceil((card ? 1 : Q.keep * atHand(k)) * api.share * Math.pow(R / Math.max(d, R), FALL) * 1.12 * STEPS))]; };
const eye = new T.Vector3(), lay = (list, k) => { let i = 0; while (i < list.length - 1 && list[i][0] > k) i++; return list[i][1]; };
/* Are we in the garden, as far as pace.js is concerned? In the talk that is the whole chapter READ, the view from the air included; for somebody walking about, from the gate on until well outside it. */
let within = false; api.here = (p) => { const now = SSM.mode === 'auto' && SSM.auto && SSM.auto.on && SSM.auto.beats[SSM.auto.i]; const far = LOT.distanceToPoint(p); return within = now ? now.sc === 'read' && far < FAR : far < (within ? 22 : 4); };
const cull = (cam) => { eye.setFromMatrixPosition(cam.matrixWorld); const out = LOT.distanceToPoint(eye), on = api.on && out < 420, close = out < FAR; near.visible = on && close; farther.visible = on; const fresh = glide(near.visible) || SSM.isCut;
  /* the thin copy is only for shadows, unless we are far away; from the other end of town, part of it will do, without shadows */
  const town = out > 170; for (const t of thinCopies) { t.me.layers.mask = close ? 0 : 1; t.me.castShadow = !town; t.me.geometry.drawRange.count = town ? Math.floor(t.all * 0.12) * 3 : t.all; } if (farSolid) { farSolid.layers.mask = close ? 0 : 1; farSolid.castShadow = !town; farSolid.geometry.drawRange.count = town ? farSolid.userData.half : farSolid.userData.all; } if (!on) return;
  const zoom = Math.max(0.35, Math.tan(cam.fov * PI / 360) / 0.52); U.uGEye.value.copy(eye); U.uCrisp.value = SSM.quality.msaa > 0 ? 0.12 : 0.5; if (SSM.sky && SSM.sky.sunDir) U.uSunTo.value.copy(SSM.sky.sunDir); if (!close) return; { let g = api.aside; const p = !g && SSM.mode === 'play' && SSM.play && SSM.play.player; if (p && LOT.containsPoint(AT.set(p.x, p.y + 1, p.z)) && AT.distanceToSquared(eye) < 90) g = AT; U.uGPart.value.set(g ? g.x : 0, g ? g.y : 0, g ? g.z : 0, g ? g.r || 0.6 : 0); }
  VIEW.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); SEEN.setFromProjectionMatrix(VIEW);
  todo.length = 0; for (const c of blocksOf) { const d = c.box.distanceToPoint(eye), far = d > AWAY; for (const q of c.of) q.off = far; if (far && SEEN.intersectsBox(c.box)) { c.d = d; todo.push(c); } else c.looks[0].me.layers.mask = 0; }
  for (const c of cells) { if (c.off || hidden(c.box) || !SEEN.intersectsBox(c.box)) { for (const q of c.looks) q.me.layers.mask = 0; continue; } c.d = c.box.distanceToPoint(eye); todo.push(c); }
  /* How many triangles would that be? If too many, thin everything a little sooner, until it fits. It changes slowly as you look round, and at once on a cut.
     On a slow machine (`plain` above 1, see pace.js) there may be fewer of them: not much more than half, on the last step of its ladder. */
  const most = Q.most * Math.min(1, api.share + 0.1) / Math.pow(plain, low ? 0.35 : 0.55), base = Math.sqrt(plain); let need = fresh ? 1 : Math.max(1, thrift * 0.985); for (let go = 0; go < 24 && need < 9; go++) { let n = 0; for (const c of todo) n += count(c, base * need, zoom) / 3; if (n <= most) break; need *= Math.min(1.35, Math.pow(n / most, 0.8) + 0.01); }
  thrift = fresh || need < thrift ? need : Math.min(need, thrift * 1.03); api.stats.thrift = thrift; const k = base * thrift; U.uGThin.value.set(Q.near / k / zoom, Q.keep * api.share * atHand(k), FALL, 0.00042 * zoom);
  for (const c of todo) { const n = count(c, k, zoom); c.looks.forEach((q, i) => { const m = i === c.pick ? n : 0; q.me.geometry.drawRange.count = m; q.me.layers.mask = m ? 1 : 0; }); }
  for (const s of statues) { const d = eye.distanceTo(s.me.position) - s.r, small = d * zoom * Math.min(k, 3) > s.r * 45; s.me.layers.mask = !s.always && small || hidden(s.box) ? 0 : 1; if (!s.me.layers.mask) continue; const r = s.me.geometry.drawRange, plainer = s.lists.length > 1 && d * zoom * k > Math.max(3.5, s.r * 9); r.start = plainer ? s.lists[0] : 0; r.count = plainer ? s.lists[1] : s.lists[0]; } };
/* The house hides a good deal. A square whose eight corners are all behind one of these boxes cannot be seen. */
const HOUSE = [[477, 749, 48, 552, 808], [477, 749, 62, 622, 738], [477, 573, 47, 740, 877], [660, 749, 39, 740, 844]].map(([a, b, h, c, d]) => [wx(b), wx(a), wy(-2), wy(h), wz(d), wz(c)]);
const hidden = (b) => { for (const h of HOUSE) { let all = true; if (eye.x > h[0] && eye.x < h[1] && eye.z > h[4] && eye.z < h[5] && eye.y < h[3]) continue; for (let i = 0; i < 8 && all; i++) { const dx = (i & 1 ? b.max.x : b.min.x) - eye.x, dy = (i & 2 ? b.max.y : b.min.y) - eye.y, dz = (i & 4 ? b.max.z : b.min.z) - eye.z; let t0 = 0, t1 = 1;
  if (Math.abs(dx) > 1e-6) { const p = (h[0] - eye.x) / dx, q = (h[1] - eye.x) / dx; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); } else if (eye.x < h[0] || eye.x > h[1]) all = false; if (Math.abs(dy) > 1e-6) { const p = (h[2] - eye.y) / dy, q = (h[3] - eye.y) / dy; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); } else if (eye.y < h[2] || eye.y > h[3]) all = false;
  if (Math.abs(dz) > 1e-6) { const p = (h[4] - eye.z) / dz, q = (h[5] - eye.z) / dz; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); } else if (eye.z < h[4] || eye.z > h[5]) all = false; if (t0 >= t1) all = false; } if (all) return true; } return false; };
const hook = () => { const was = SSM.scene.onBeforeRender; SSM.scene.onBeforeRender = function (r, s, cam, t) { if (was) was.call(this, r, s, cam, t); if (cam === SSM.camera) cull(cam); };
  const maps = SSM.mapShadows; SSM.mapShadows = (city) => { maps(city); if (!api.on) return; for (const t of thinCopies) t.me.layers.mask = 1; if (farSolid) farSolid.layers.mask = 1; };
  SSM.on('pace', (p) => { goal = p && p.detail ? p.detail.plain : 1; }); };

api.show = (on) => { api.on = on; if (api.group) api.group.visible = on; };
api.detail = (k) => { api.share = clamp(k, 0, 1); };
SSM.module({ name: 'garden', order: 38, label: 'Planting our garden', api, build });
})();
