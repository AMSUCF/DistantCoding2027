/* figment.js: Figment, the Chihuahua who walks ahead of you in our garden.

   Her shape, colours and joints are in figment-data.js, taken from the garden's own model of
   her. This file makes her move, and it is in four parts: a skeleton, a book of poses, a
   coat, and a shadow small enough for a dog of five and a half pounds. She stands 23 cm
   at the shoulder, which is about halfway up your shin.

   THE TWO WAYS TO MOVE HER
   Playing, she looks after herself: tell her what to do and she gets on with it.
     SSM.figment.place(x, z, ry)          put her down here, at once
     SSM.figment.show(true)               she is hidden until somebody asks for her
     SSM.figment.anim('sit')              stand look sit lie sniff wag pant (she stays like that)
                                          tilt prick shake scratch bark (then she goes back to what she was doing)
     SSM.figment.look(person)             a person, a point {x, y, z}, or null to look where she likes
     SSM.figment.walkTo(x, z, speed)      metres a second: 0.6 walks, 1.4 trots, 3.5 runs. Gives back a note:
                                          { done, stopped, then(fn), stop() }. `then` makes it work with `await`.
     SSM.figment.follow(points, { speed, onStop, sit })   the same along [x, z] points. onStop runs when she arrives.
     SSM.figment.say('bark')              one bark: the movement, and the sound if the sound is on
     SSM.figment.wear('purple')           her other harness: 'avocado' is the usual one, 'purple' is the mesh one
     SSM.figment.headWorld()              { x, y, z } between her eyes, for a camera
     SSM.figment.busy                     true while she is walking somewhere

   On autopilot nothing is remembered from one picture to the next: every pose is worked out from
   a number, so any moment can be jumped to and looks the same each time.
     SSM.figment.pose('sit', 2.5, o)      how she is 2.5 seconds after starting to sit
     SSM.figment.pose('trot', 4.2, o)     for walk, trot and run the number is metres covered, so her feet never slide
     const p = SSM.figment.path(points, { gait: 'trot' }); p.length; p.at(s)     where she is s metres along
     SSM.figment.ride(p, s, o)            puts her there, at the right step. She starts and stops standing.
     o may hold: at: [x, z, ry]   look: [x, y, z] or a person   on: 'sit' (tilt, prick, bark, wag or look while sitting or lying)
                 until: seconds (she is back on her feet by then)   from: ['stand', 3], mix: 0..1 (a cross-fade)
   A call to anim, walkTo, follow or place hands her back to herself. */
'use strict';
(() => {
const T = THREE, D = SSM.figmentData, { lerp, clamp } = SSM, { sin, cos, abs, min, max, sqrt, PI, floor, exp, atan2, acos } = Math, TAU = PI * 2;
const ss = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }, frac = (v) => v - floor(v);
const SIZE = 0.3048 / 4.9;   /* one of the garden's drawing units, in metres */
const hash = (n) => frac(sin(n * 127.1 + 311.7) * 43758.5453);

/* ================================================================ 1. THE SKELETON
   Thirty-five joints. Each has a place and a turn, worked out from the joint it hangs on.
   A leg is worked out backwards: say where the paw is, and the knee and the hock follow. */
const N = D.bones.length, B = {}, up = new Int8Array(N), bind = new Float64Array(N * 3), rest = [];
D.bones.forEach(([name, parent, p, r], i) => { B[name] = i; up[i] = parent ? B[parent] : -1; bind.set(p, i * 3); rest.push(r || null); });
/* R holds each joint's turn, nine numbers, and W its place. `bones` is what the graphics chip is given. */
const R = new Float64Array(N * 9), W = new Float64Array(N * 3), wide = max(4, Math.ceil(sqrt(N * 4) / 4) * 4), bones = new Float32Array(wide * wide * 4);
const e_ = new Float64Array(9), f_ = new Float64Array(9), q_ = new Float64Array(9), h_ = new Float64Array(9);
/* A turn made of three: round the upright (y), then nodding (x, nose down is more), then tipping sideways (z). */
const turn = (o, x, y, z) => { const a = cos(x), b = sin(x), c = cos(y), d = sin(y), e = cos(z), f = sin(z); o[0] = c * e + d * b * f; o[1] = -c * f + d * b * e; o[2] = d * a; o[3] = a * f; o[4] = a * e; o[5] = -b; o[6] = -d * e + c * b * f; o[7] = d * f + c * b * e; o[8] = c * a; return o; };
const times = (o, oi, a, ai, b, bi) => { for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[oi + r * 3 + c] = a[ai + r * 3] * b[bi + c] + a[ai + r * 3 + 1] * b[bi + 3 + c] + a[ai + r * 3 + 2] * b[bi + 6 + c]; };
const flip = (o, a) => { o[0] = a[0]; o[1] = a[3]; o[2] = a[6]; o[3] = a[1]; o[4] = a[4]; o[5] = a[7]; o[6] = a[2]; o[7] = a[5]; o[8] = a[8]; return o; };
const hang = (i, dx = 0, dy = 0, dz = 0) => { const p = up[i], a = p * 9, b = i * 3, c = p * 3, x = bind[b] - bind[c] + dx, y = bind[b + 1] - bind[c + 1] + dy, z = bind[b + 2] - bind[c + 2] + dz; for (let r = 0; r < 3; r++) W[b + r] = W[c + r] + R[a + r * 3] * x + R[a + r * 3 + 1] * y + R[a + r * 3 + 2] * z; };
const joint = (i, x, y, z) => { hang(i); times(R, i * 9, R, up[i] * 9, turn(e_, x, y, z), 0); };
/* Eyes, lids and ears turn about their own slanting axis. */
const slant = rest.map(r => r ? turn(new Float64Array(9), ...r) : null), back = slant.map(r => r ? flip(new Float64Array(9), r) : null);
/* `flat` presses the thing a little into her face, 1 being not at all: a shut eye is a low mound, not a ball. */
const hinge = (i, x, y, z, flat = 1) => { hang(i); turn(e_, x, y, z); e_[6] *= flat; e_[7] *= flat; e_[8] *= flat; times(q_, 0, slant[i], 0, e_, 0); times(h_, 0, q_, 0, back[i], 0); times(R, i * 9, R, up[i] * 9, h_, 0); };
const put = (i, sx = 1, sy = sx, sz = sx) => { const a = i * 9, b = i * 3, o = i * 16, x = bind[b], y = bind[b + 1], z = bind[b + 2]; for (let r = 0; r < 3; r++) { const p = R[a + r * 3] * sx, q = R[a + r * 3 + 1] * sy, s = R[a + r * 3 + 2] * sz; bones[o + r] = p; bones[o + 4 + r] = q; bones[o + 8 + r] = s; bones[o + 12 + r] = W[b + r] - p * x - q * y - s * z; } bones[o + 15] = 1; };
/* Three directions into one turn: sideways, against the bone, and what is left. */
const aim = (i, sx, sy, sz, dx, dy, dz) => { const a = i * 9; R[a] = sx; R[a + 3] = sy; R[a + 6] = sz; R[a + 1] = -dx; R[a + 4] = -dy; R[a + 7] = -dz; R[a + 2] = -(sy * dz - sz * dy); R[a + 5] = -(sz * dx - sx * dz); R[a + 8] = -(sx * dy - sy * dx); };

/* The legs, in this order everywhere: front left, front right, hind left, hind right. Left is hers. */
const LEGS = ['FL', 'FR', 'HL', 'HR'].map((n, i) => { const front = i < 2, h = B['hip' + n], k = B['knee' + n], a = B['ankle' + n], p = B['paw' + n], y = (j) => bind[j * 3 + 1]; bind[p * 3 + 1] += 0.169; return { n, i, front, side: i % 2 ? -1 : 1, hip: h, knee: k, ankle: a, paw: p, cap: B['cap' + n], a: y(h) - y(k), b: y(k) - y(a), c: y(a) - y(p), x: bind[h * 3], z: bind[h * 3 + 2] + (front ? 0.071 : -0.165) }; });
const SOLE = 0.169;
const setLeg = (l, P, ground) => {
  const k = l.n, h = l.hip * 3; hang(l.hip, 0, 0, l.front ? P[k + 'z'] * 0.16 : 0);
  const yaw = P[k + 'w'], fx = sin(yaw), fz = cos(yaw), al = P[k + 'a'], pit = P[k + 'p'];
  /* the paw's joint, a finger above the sole; when she rolls onto her toes the joint rises */
  const tx = l.x + P[k + 'x'], ty = ground + P[k + 'y'] + SOLE * cos(pit) + max(0, sin(pit)) * 0.20, tz = l.z + P[k + 'z'], ca = cos(al), sa = sin(al), sp = P[k + 's'];
  /* the cannon bone leans by `a`, and out sideways by a share of the splay */
  let cx = fx * sa, cy = -ca, cz = fz * sa; let ax = tx - cx * l.c, ay = ty - cy * l.c, az = tz - cz * l.c;
  let ux = ax - W[h], uy = ay - W[h + 1], uz = az - W[h + 2], d = sqrt(ux * ux + uy * uy + uz * uz) || 1; ux /= d; uy /= d; uz /= d; d = min(l.a + l.b - 0.004, max(abs(l.a - l.b) + 0.02, d));
  /* which way the joint points: knees forward, elbows back, and outwards by the splay */
  const s = l.front ? -1 : 1; let bx = s * fx + l.side * sp, by = 0, bz = s * fz; let t = bx * ux + by * uy + bz * uz; bx -= ux * t; by -= uy * t; bz -= uz * t; t = sqrt(bx * bx + by * by + bz * bz) || 1; bx /= t; by /= t; bz /= t;
  const cA = clamp((l.a * l.a + d * d - l.b * l.b) / (2 * l.a * d), -1, 1), sA = sqrt(1 - cA * cA);
  const px = ux * cA + bx * sA, py = uy * cA + by * sA, pz = uz * cA + bz * sA, K = l.knee * 3, A = l.ankle * 3, F = l.paw * 3;
  W[K] = W[h] + px * l.a; W[K + 1] = W[h + 1] + py * l.a; W[K + 2] = W[h + 2] + pz * l.a;
  W[A] = W[h] + ux * d; W[A + 1] = W[h + 1] + uy * d; W[A + 2] = W[h + 2] + uz * d;
  const nx = (W[A] - W[K]) / l.b, ny = (W[A + 1] - W[K + 1]) / l.b, nz = (W[A + 2] - W[K + 2]) / l.b;
  /* sideways for this leg: square to the plane it bends in */
  let sx = s * (by * -uz - bz * -uy), sy = s * (bz * -ux - bx * -uz), sz = s * (bx * -uy - by * -ux); sx = -sx; sy = -sy; sz = -sz;
  aim(l.hip, sx, sy, sz, px, py, pz); aim(l.knee, sx, sy, sz, nx, ny, nz);
  /* the cannon turns with the paw at its lower end and with the shin at its upper */
  let kx = fz, ky = 0, kz = -fx; aim(l.ankle, kx, ky, kz, cx, cy, cz);
  W[F] = W[A] + cx * l.c; W[F + 1] = W[A + 1] + cy * l.c; W[F + 2] = W[A + 2] + cz * l.c; turn(e_, pit, yaw, P[k + 'r']); for (let i = 0; i < 9; i++) R[l.paw * 9 + i] = e_[i];
  put(l.hip); put(l.knee); put(l.ankle); put(l.paw);
  /* the kneecap: halfway between thigh and shin, and a little bigger the tighter the leg is folded */
  { const c = l.cap * 3; W[c] = W[K]; W[c + 1] = W[K + 1]; W[c + 2] = W[K + 2]; let mx = px + nx, my = py + ny, mz = pz + nz; const m = sqrt(mx * mx + my * my + mz * mz) || 1, fold = 1 - m / 2; aim(l.cap, sx, sy, sz, mx / m, my / m, mz / m); put(l.cap, 1 + 0.10 * fold, 1 + 0.5 * fold, 1 + (l.front ? 0.12 : 0.35) * fold); } };

/* A pose is a list of numbers with names. Lengths are in her own units (16 to the metre), angles in radians. */
const PARTS = 'x y z rx ry rz cx cy cz nx ny nz hx hy hz jaw tongue lid ex ey prick earLx earLz earRx earRz tx ty ux uy breath'.split(' ');
for (const l of LEGS) for (const c of 'xyzapwsr') PARTS.push(l.n + c);
const blank = () => { const P = {}; for (const k of PARTS) P[k] = 0; return P; };
const REST = blank(); for (const l of LEGS) { REST[l.n + 'a'] = l.front ? 0.17 : -0.03; }
const copy = (o, a) => { for (const k of PARTS) o[k] = a[k]; return o; }, mixInto = (o, a, k) => { if (k > 0) for (const n of PARTS) o[n] += (a[n] - o[n]) * k; return o; };
/* Move towards the listed numbers only. */
const lean = (P, o, k) => { for (const n in o) P[n] += (o[n] - P[n]) * k; return P; };
const ground = new Float64Array(4);
const solve = (P, slope, tilt) => {
  const b = B.body; W[b * 3] = P.x; W[b * 3 + 1] = bind[b * 3 + 1] + P.y; W[b * 3 + 2] = bind[b * 3 + 2] + P.z; turn(e_, P.rx - slope, P.ry, P.rz + tilt); for (let i = 0; i < 9; i++) R[b * 9 + i] = e_[i]; put(b);
  joint(B.chest, P.cx, P.cy, P.cz); put(B.chest, 1 + P.breath * 0.6, 1 + P.breath, 1); joint(B.neck, P.nx, P.ny, P.nz); put(B.neck); joint(B.head, P.hx, P.hy, P.hz); put(B.head);
  const r = P.jaw * P.jaw * (3 - 2 * P.jaw), out = ss(0.04, 0.9, r) * P.tongue; joint(B.jaw, 0.603 * r - 0.06 * (1 - r), 0, 0); put(B.jaw); joint(B.tongue, -0.05 + 0.03 * P.tongue, 0, 0.04); if (out > 0.01) put(B.tongue, 0.687 + 0.313 * out, 0.4 + 0.45 * r, 0.589 + 0.447 * out); else put(B.tongue, 0.001); joint(B.inner, 0, 0, 0); put(B.inner, r > 0.05 ? 1 : 0.001);
  for (const n of ['L', 'R']) { const s = n === 'L' ? 1 : -1; const flat = 1 - 0.30 * ss(0.45, 1, P.lid); hinge(B['eye' + n], P.ey, P.ex, 0, flat); put(B['eye' + n]); hinge(B['lid' + n], P.lid * LID - 0.20, 0, 0, flat); put(B['lid' + n]); hinge(B['ear' + n], -0.093 + P.prick * 0.13 - P['ear' + n + 'x'], P.prick * s * -0.10, -s * (0.56 - 0.17 * P.prick + P['ear' + n + 'z'])); put(B['ear' + n]); }
  joint(B.tail, P.tx, P.ty, 0); put(B.tail); joint(B.tip, P.ux, P.uy, 0); put(B.tip);
  for (const l of LEGS) setLeg(l, P, ground[l.i]); };
const LID = 1.72;

/* ================================================================ 2. THE BOOK OF POSES
   Each is a rule from a number to a pose: seconds for things she does, metres for ways of
   going. None of them remembers anything. */
const SIT = { y: -2.06, z: 0.74, rx: -0.74, cx: -0.04, nx: 0.22, hx: 0.50, tx: -0.95, FLz: 0.06, FRz: 0.06, FLx: -0.10, FRx: 0.10, FLa: 0.12, FRa: 0.12, HLz: 1.62, HRz: 1.62, HLx: 0.22, HRx: -0.22, HLa: 1.50, HRa: 1.50, HLw: 0.34, HRw: -0.34, HLs: 0.30, HRs: 0.30 };
const LIE = { y: -1.93, z: 0.35, rx: -0.05, cx: -0.04, nx: 0.10, hx: 0.04, tx: -1.0, ty: 0.5, FLz: 1.02, FRz: 0.86, FLx: 0.08, FRx: -0.08, FLa: 1.50, FRa: 1.50, FLw: -0.10, FRw: 0.10, FLs: 0.35, FRs: 0.35, HLz: 1.30, HRz: 1.34, HLx: 0.34, HRx: -0.34, HLa: 1.52, HRa: 1.52, HLw: 0.30, HRw: -0.30, HLs: 0.30, HRs: 0.30 };
const SNIFF = { y: -0.10, z: 0.02, rx: 0.17, cx: 0.34, nx: 0.96, hx: -0.30, earLx: 0.10, earRx: 0.10, FLz: 0.28, FRz: -0.10, FLa: 0.30, FRa: 0.05, FLs: 0.5, FRs: 0.5, tx: -0.15 };
/* A glance: her eyes go first, then her head, then she holds it. `n` counts the glances. */
const glance = (P, t, wideness, pace = 2.3) => { const i = floor(t / pace), u = t - i * pace, go = (d, w) => ss(d, d + w, u), a = (n) => (hash(n) * 2 - 1) * (hash(n + 0.5) > 0.25 ? 1 : 0.15), y0 = a(i), y1 = a(i + 1), p0 = hash(i + 9.3) - 0.4, p1 = hash(i + 10.3) - 0.4; const h = lerp(y0, y1, go(0.06, 0.34)) * wideness, e = lerp(y0, y1, go(0, 0.10)) * wideness, p = lerp(p0, p1, go(0.06, 0.34)) * wideness;
  P.hy += h * 0.62; P.ny += h * 0.38; P.nx += p * 0.18; P.hx += p * 0.22; P.ex += clamp((e - h) * 1.2, -0.3, 0.3); P.hz += -h * 0.10; };
/* What never stops while she is alive: breath, blinks, an ear, the tail. */
const alive = (P, t, calm = 0) => {
  P.breath += 0.016 * sin(t * (4.4 - 1.6 * calm)) * (1 + calm * 0.5); P.y += 0.010 * sin(t * 2.631); P.rz += 0.008 * sin(t * 2.53) * (1 - calm);
  P.lid = max(P.lid, max(0, cos(t * 1.722 - 0.871 + 0.215 * sin(t * 1.314))) ** 110);
  P.earLz += 0.05 * sin(t * 1.69) + 0.14 * max(0, sin(t * 2.235)) ** 13; P.earRz += 0.05 * sin(t * 1.69 + 1) + 0.14 * max(0, sin(t * 2.235 + 1)) ** 13; P.earLx += 0.05 * sin(t * 1.76); P.earRx += 0.05 * sin(t * 1.76 + 1);
  P.ty += (0.09 + 0.12 * sin(t * 5.01) * (0.35 + 0.65 * ss(-0.2, 0.7, sin(t * 0.71)))) * (1 - calm * 0.9); P.tx += 0.05 * cos(t * 3.11) * (1 - calm); };
const pant = (P, t, k) => { P.jaw = max(P.jaw, k * (0.90 + 0.06 * sin(t * 17))); P.tongue = max(P.tongue, k); P.breath += 0.012 * k * sin(t * 17); P.earLx += 0.12 * k; P.earRx += 0.12 * k; };
const getUp = (P, k) => { /* while she goes down or gets up each hind foot takes one small step */ const a = sin(PI * clamp(k * 1.5, 0, 1)), b = sin(PI * clamp(k * 1.5 - 0.5, 0, 1)); P.HLy += 0.30 * a * a; P.HRy += 0.30 * b * b; };
const settleTo = (o, over, calm = 0) => (P, t, k = 1) => { const e = ss(0, over, t) * k; lean(P, o, e); getUp(P, e); alive(P, t, calm * e); return e; };
const sit = settleTo(SIT, 0.75), lie = settleTo(LIE, 1.25, 1), sniffDown = settleTo(SNIFF, 0.55);
const CLIPS = {
  stand(P, t) { alive(P, t); glance(P, t, 0.45, 3.1); },
  look(P, t) { alive(P, t); glance(P, t, 1.05, 1.7); P.prick += 0.7; P.y += 0.03; },
  sit(P, t, k) { const e = sit(P, t, k); glance(P, t, 0.45 * e, 2.9); },
  lie(P, t, k) { /* In the sun: down, a last look round, and then her chin sinks onto her paws. Every so often one ear or one eye checks. */
    const e = lie(P, t, k), low = ss(2.6, 5.2, t) * e * (1 - 0.85 * ss(0.93, 0.965, sin(t * 0.31 + 0.6))); glance(P, t, 0.55 * e * (1 - low), 2.4); lean(P, { nx: 0.86, hx: -0.50, nz: 0.05, hz: 0.10, ny: 0.10 }, low); P.lid = max(P.lid, low * (0.80 + 0.20 * ss(-0.3, 0.4, sin(t * 0.43)))); P.earLx += 0.22 * low; P.earRx += 0.22 * low; P.earLz += 0.10 * low; P.earRz += 0.10 * low; },
  sniff(P, t, k) { const e = sniffDown(P, t, k); P.lid = 0; const m = sin(t * 1.15) * 0.8 + sin(t * 2.31) * 0.3; P.ny += 0.34 * m * e; P.hy += 0.18 * m * e; P.hz += 0.08 * m * e; const w = max(0, sin(t * 1.9)) * e; P.hx += 0.035 * sin(t * 31) * w; P.nx += 0.05 * sin(t * 2.7) * e; P.breath += 0.012 * sin(t * 31) * w; P.ty += 0.18 * sin(t * 9.2) * e; P.FRz += 0.25 * ss(-0.6, 0.6, sin(t * 0.8)) * e; },
  tilt(P, t, k) { const a = ss(0.02, 0.24, t), b = ss(1.75, 2.0, t); P.hz += 0.44 * (a - 2 * b * a) * k * (1 - ss(3.4, 3.8, t)); P.nz += 0.10 * (a - 2 * b * a) * k * (1 - ss(3.4, 3.8, t)); const h = a * k * (1 - ss(3.4, 3.8, t)); P.prick += 1.1 * h; P.nx += 0.10 * h; P.hx -= 0.06 * h; P.ty += 0.10 * sin(t * 8) * h; P.lid *= 1 - h; },
  prick(P, t, k) { const e = ss(0, 0.13, t) * k * (1 - ss(2.0, 2.4, t)); P.prick += 1.25 * e; P.y += 0.05 * e; P.nx -= 0.10 * e; P.hx += 0.04 * e; P.tx += 0.10 * e; P.lid *= 1 - e; for (const n of ['earLx', 'earRx', 'earLz', 'earRz', 'ty']) P[n] *= 1 - 0.8 * e; },
  wag(P, t, k) { const e = ss(0, 0.35, t) * k, a = sin(t * 26); P.ty += 0.72 * a * e; P.uy += 0.34 * sin(t * 26 - 0.9) * e; P.ry += 0.045 * a * e; P.cy -= 0.05 * a * e; P.x += 0.03 * a * e; P.earLx += 0.16 * e; P.earRx += 0.16 * e; pant(P, t, 0.62 * e); },
  pant(P, t, k) { pant(P, t, ss(0, 0.5, t) * k); },
  shake(P, t, k) { /* It starts at the nose and runs down to the tail. Her ears are a moment late. */
    const w = (d) => ss(d, d + 0.16, t) * (1 - ss(d + 0.80, d + 1.15, t)) * k, f = 35, a = (d) => sin((t - d) * f); P.hz += 0.42 * w(0) * a(0); P.nz += 0.20 * w(0.02) * a(0.02); P.cz += 0.22 * w(0.10) * a(0.05); P.rz += 0.16 * w(0.22) * a(0.09); P.ty += 0.55 * w(0.32) * a(0.13); P.uy += 0.4 * w(0.36) * a(0.16); P.hy += 0.10 * w(0) * a(0.03);
    P.earLz += w(0) * (0.30 + 0.52 * a(0.055)); P.earRz += w(0) * (0.30 - 0.52 * a(0.055)); P.earLx += 0.30 * w(0); P.earRx += 0.30 * w(0); P.lid = max(P.lid, w(0) * 0.92); P.y -= 0.16 * w(0.05); for (const n of ['FL', 'FR', 'HL', 'HR']) P[n + 'x'] += (n[1] === 'L' ? 0.12 : -0.12) * w(0.0); P.nx += 0.22 * w(0); P.hx += 0.05 * w(0); },
  scratch(P, t, k) { /* Sitting, her head brought round to one hind foot, which goes at the itch under her ear. */
    const e = ss(0, 0.6, t) * k, g = ss(0.45, 0.85, t) * k, a = sin(t * 40) * ss(0.8, 0.95, t); lean(P, SIT, e); getUp(P, e); alive(P, t, 1); lean(P, { rz: -0.04, rx: -0.46, cy: 0.50, cz: -0.06, cx: 0.02, ny: 0.62, nz: 0.14, nx: 0.22, hz: 0.34, hx: 0.14, hy: 0.42, HRx: -0.52, FLz: -0.18, FLx: -0.08, FRz: 0.30, FRx: -0.12 }, g);
    lean(P, { HLx: 0.76 + 0.08 * a, HLy: 2.70 + 0.15 * a, HLz: 2.10 + 0.16 * a, HLa: 1.25 - 0.12 * a, HLw: 0.20, HLs: 0.90, HLp: 0.22 }, g); P.lid = max(P.lid, 0.72 * g); P.hz += 0.025 * a * g; P.earLx += g * (0.35 + 0.12 * a); P.earLz += 0.12 * a * g; P.jaw = max(P.jaw, 0.35 * g); P.x -= 0.10 * g; },
  bark(P, t, k) { /* One. She gathers, and it goes off. */
    const pre = ss(0, 0.12, t) * (1 - ss(0.12, 0.17, t)) * k, b = ss(0.12, 0.165, t) * (1 - ss(0.21, 0.40, t)) * k, after = ss(0.18, 0.3, t) * (1 - ss(1.0, 1.5, t)) * k; P.y += -0.10 * pre + 0.13 * b; P.z += -0.08 * pre + 0.10 * b; P.nx += 0.12 * pre - 0.24 * b; P.hx += 0.10 * pre - 0.26 * b; P.jaw = max(P.jaw, 0.86 * b); P.tongue = max(P.tongue, 0.25 * b); P.prick += 0.9 * (pre + after); P.earLx += 0.28 * b; P.earRx += 0.28 * b; P.breath += 0.05 * pre - 0.03 * b; P.tx += 0.12 * (b + after); P.lid = max(P.lid * (1 - after), 0.35 * b); },
  turn(P, t) { alive(P, t); step(P, GAITS.walk, frac(t * 1.9), ss(0, 0.2, t), 0.25, t); P.cy += 0.10; P.ny += 0.12; P.hy += 0.16; }
};
/* What can be done while sitting or lying down as well as standing. */
const OVER = new Set(['look', 'tilt', 'prick', 'wag', 'pant', 'bark']), ONCE = { tilt: 3.8, prick: 2.4, shake: 1.55, scratch: 3.1, bark: 1.5 };

/* ---- going ----
   `q` is where one foot is in its step: it touches down at 0 and leaves the ground at `down`.
   Off the ground it swings; on the ground it stays still, so the body has to carry it back by just the distance covered. */
const GAITS = {
  /* a walk has four beats: hind left, front left, hind right, front right */
  walk: { stride: 5.7, down: 0.62, off: [0.75, 0.25, 0, 0.5], lift: 0.42, bob: 0.035 },
  /* a trot has two: corner to corner */
  trot: { stride: 8.1, down: 0.40, off: [0.5, 0, 0, 0.5], lift: 0.56, bob: 0.095 },
  /* and running gathers all four under her, then lets go */
  run: { stride: 15.4, down: 0.24, off: [0.56, 0.44, 0, 0.90], lift: 0.86, bob: 0.16 } };
const step = (P, G, phase, k, reach = 1, t = 0, run = G === GAITS.run ? 1 : 0) => {
  const far = G.stride * G.down * reach, w = phase * TAU;
  for (const l of LEGS) { const n = l.n, q = frac(phase + G.off[l.i]), on = q < G.down; let z, y = 0, a, p; if (on) { const u = q / G.down; z = (0.5 - u) * far; p = 0.42 * ss(0.72, 1, u); a = 0; } else { const u = (q - G.down) / (1 - G.down), f = sin(PI * u); z = (ss(0, 1, u) - 0.5) * far; y = G.lift * reach ** 0.3 * f ** 1.4 * (l.front ? 1 : 0.82); p = lerp(0.42, l.front ? 0.95 : 0.75, ss(0, 0.28, u)) * (1 - ss(0.35, 0.82, u)) - 0.16 * ss(0.6, 0.85, u) * (1 - ss(0.85, 1, u)); a = l.front ? -0.80 * f * (1 - 0.45 * u) : -0.52 * sin(PI * min(1, u * 1.5)) + 0.16 * f; }
    P[n + 'z'] += (z + (l.front ? 0.05 : -0.05) * run) * k; P[n + 'y'] += y * k; P[n + 'a'] += (0.27 * z + a) * k; P[n + 'p'] += p * k; P[n + 'x'] -= l.side * (0.07 + 0.07 * run) * k; }
  if (run) { const g = cos(w - 0.55); /* +1 stretched out, -1 gathered */ P.y += (0.10 * sin(w + 0.9) - 0.10) * k * run; P.rx += 0.10 * cos(w + 1.7) * k * run; P.cx += -0.20 * g * k * run; P.rx += 0.10 * g * k * run; P.nx += (0.34 + 0.07 * g) * k * run; P.hx += (-0.26 - 0.02 * g) * k * run; P.earLx += 0.46 * k * run; P.earRx += 0.46 * k * run; P.tx += -0.42 * k * run; P.ux += 0.10 * k * run; P.ty *= 1 - 0.5 * k; }
  const g = 1 - run; P.y += (G.bob * cos(w * 2 + (G.down > 0.5 ? 2.6 : 0.44)) - G.bob * 0.7) * k * g; P.rz += 0.020 * cos(w) * k * g; P.ry += 0.030 * sin(w + 0.6) * k * g; P.cy -= 0.045 * sin(w + 0.6) * k * g; P.x += 0.03 * cos(w) * k * g; P.nx += (0.10 + 0.030 * cos(w * 2 + 1.0)) * k * g; P.hx += (-0.05 - 0.020 * cos(w * 2 + 1.0)) * k * g; P.hy -= 0.03 * sin(w) * k * g; P.ty += 0.10 * sin(w) * k * g; P.tx += 0.04 * sin(w * 2) * k * g; P.earLx += (0.10 + 0.05 * sin(w * 2)) * k * g; P.earRx += (0.10 + 0.05 * sin(w * 2 + 0.6)) * k * g; };
/* The step for a speed in metres a second, for when she looks after herself: walk grows into trot, trot into a run. */
const going = {}, gaitFor = (v) => { const a = ss(0.72, 0.98, v), b = ss(2.4, 2.9, v), W_ = GAITS.walk, Q = GAITS.trot, Z = GAITS.run, m = (x, y, z) => lerp(lerp(x, y, a), z, b), near = (x, y, k) => { let d = y - x; d -= Math.round(d); return x + d * k; }; going.stride = m(lerp(3.6, 6.0, clamp(v / 0.75, 0, 1)), lerp(6.9, 9.4, clamp((v - 0.8) / 1.6, 0, 1)), lerp(13.6, 21, clamp((v - 2.6) / 3.6, 0, 1))); going.down = m(W_.down, Q.down, Z.down); going.lift = m(W_.lift, Q.lift, Z.lift); going.bob = m(W_.bob, Q.bob, Z.bob); going.off = W_.off.map((o, i) => near(near(o, Q.off[i], a), Z.off[i], b)); going.run = b; return going; };

/* ================================================================ 3. HER COAT, AND THE CLOTH
   One painted picture holds her markings. Over it lies a second one, small and repeating:
   short hairs lying all one way. Cloth uses that second place for its print or its knit. */
const decode = (s, Kind) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Kind(a.buffer); };
const hairs = () => { const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'), G = SSM.rng ? SSM.rng(31) : Math.random; c.fillStyle = 'rgb(150,150,150)'; c.fillRect(0, 0, S, S); c.lineCap = 'round';
  /* r is how light a hair is and g how high it lies. The first lot are soft clumps, the last are the few dark or pale ones you can count. */
  const lay = (n, len, w, lo, hi, al) => { for (let i = 0; i < n; i++) { const x = G() * S, y = G() * S, l = len * (0.6 + G() * 0.8), a = (G() - 0.5) * 0.7, v = floor(lerp(lo, hi, G())), h = floor(90 + 160 * i / n), dx = sin(a) * l, dy = cos(a) * l, wi = w * (0.7 + 0.6 * G()), bow = (G() - 0.5) * l * 0.18; c.fillStyle = `rgba(${v},${h},0,${al})`; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { const X = x + ox, Y = y + oy; if (X < -l || X > S + l || Y < -l || Y > S + l) continue; c.beginPath(); c.moveTo(X - wi, Y); c.quadraticCurveTo(X + dx * 0.5 + bow - wi * 0.7, Y + dy * 0.5, X + dx, Y + dy); c.quadraticCurveTo(X + dx * 0.5 + bow + wi * 0.7, Y + dy * 0.5, X + wi, Y); c.fill(); } } };
  lay(900, 90, 7, 118, 182, 0.35); lay(2600, 62, 2.6, 96, 205, 0.55); lay(420, 52, 2.2, 40, 90, 0.75); lay(420, 56, 2.0, 200, 250, 0.7); return cv; };
/* Purple mesh: rows of round holes, every other row moved half a hole along, with the darker webbing behind. */
const knit = () => { const S = 256, n = 8, d = S / n, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'); c.fillStyle = '#8a45b0'; c.fillRect(0, 0, S, S); for (let j = 0; j < n; j++) for (let i = -1; i <= n; i++) { const x = (i + 0.5 + (j % 2) * 0.5) * d, y = (j + 0.5) * d; c.strokeStyle = '#a868ce'; c.lineWidth = 3; c.beginPath(); c.arc(x, y - 1, d * 0.40, PI, TAU); c.stroke(); const g = c.createRadialGradient(x, y, 1, x, y, d * 0.36); g.addColorStop(0, '#3a1850'); g.addColorStop(0.7, '#4c2468'); g.addColorStop(1, 'rgba(90,40,120,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, d * 0.38, 0, TAU); c.fill(); } return cv; };
const art = { uCoat: { value: null }, uCloth: { value: null } }, cloths = {};
const picture = (url, o, done) => { const t = new T.Texture(), im = new Image(); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; Object.assign(t, o); im.onload = () => { SSM.handOver(t, im); done(); }; im.src = url; return t; };
const coatMat = (map) => { const m = new T.MeshStandardMaterial({ map, roughness: 1, metalness: 1, side: T.DoubleSide }); m.name = 'figment';
  return SSM.patchMaterial(m, { key: 'figment', wet: true, head: 'varying vec2 vTile; varying vec4 vFin; uniform sampler2D uCoat,uCloth;\n',
    color: `
    float ssFur = vFin.w < 0.6 ? vFin.w*2.0 : 0.0, ssEye = step(0.7,vFin.w)*step(vFin.w,0.9), ssCloth = step(0.9,vFin.w), ssHair = 0.0;
    if (ssFur > 0.0) { vec4 h = texture2D(uCoat, vTile); ssHair = h.g; if (ssFur > 0.52 && !gl_FrontFacing) discard; float s = h.r*1.70; diffuseColor.rgb *= mix(vec3(1.0), pow(vec3(s), vec3(0.75,0.95,1.10)), min(1.0, ssFur))*mix(1.0, 1.10, ssFur); }
    if (ssCloth > 0.5) diffuseColor.rgb *= texture2D(uCloth, vTile).rgb;`,
    extra: (sh) => { Object.assign(sh.uniforms, art); sh.vertexShader = 'attribute vec2 tile; attribute vec4 fin; varying vec2 vTile; varying vec4 vFin;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTile = tile*0.0009765625; vFin = fin;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFin.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFin.y < 0.6 ? vFin.y*2.0 : 0.0;')
        /* a coat has no back: hairs and the skin under them are lit from outside, whichever way they face */
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (ssFur > 0.0) normal = normalize(vNormal);')
        /* hairs catch the light one by one: tip the surface a little by how high each lies */
        .replace('#include <normal_fragment_maps>', `
    #ifdef HAIRS
      if (ssFur > 0.0) { vec3 sx = dFdx(vViewPosition), sy = dFdy(vViewPosition); vec2 dh = vec2(dFdx(ssHair), dFdy(ssHair)); float fine = 1.0 - smoothstep(0.02, 0.10, max(length(dFdx(vTile)), length(dFdy(vTile)))); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); vec3 gr = sign(det)*(dh.x*r1 + dh.y*r2); vec3 tip = 0.00042*ssFur*fine*gr/max(abs(det), 1e-12); tip *= smoothstep(0.35, 0.75, abs(dot(normalize(cross(sx, sy)), normal))); /* no combing where the skin is folded and no longer faces the way it is shaded */ tip *= min(1.0, 0.8/max(length(tip), 1e-6)); normal = normalize(normal + tip); }
    #endif`)
        /* light through thin ears, and a soft edge to the coat against the sun */
        .replace('#include <lights_fragment_end>', `
      { float back = saturate(dot(-normal, directLight.direction)*0.8 + 0.1), edge = pow(1.0 - saturate(dot(normal, geometryViewDir)), 3.0); if (vFin.y > 0.6) reflectedLight.directDiffuse += diffuseColor.rgb*vec3(1.25,0.62,0.42)*directLight.color*back*0.34; if (ssFur > 0.0) reflectedLight.directDiffuse += diffuseColor.rgb*directLight.color*edge*ssFur*0.13*(0.3 + 0.7*saturate(dot(normal, directLight.direction)*0.6 + 0.5)); }
      #include <lights_fragment_end>`)
        /* less light in the hollows */
        .replace('#include <aomap_fragment>', '{ float ao = vFin.z; reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao*ao; reflectedLight.directDiffuse *= 0.55 + 0.45*smoothstep(0.1, 0.7, ao); }')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (ssEye > 0.5) totalEmissiveRadiance += diffuseColor.rgb*smoothstep(0.45, 0.8, diffuseColor.g)*0.9;'); } }); };

/* ================================================================ 4. HER SHADOW
   The game's shadows are made for buildings: in them she is thinner than one step of the
   map. So she has a sheet of her own, a metre and a half across: her outline as the sun
   sees it, softer the further from her feet, and a close dark patch under each paw. The game's own shade
   still counts: under a tree there is no second shadow. */
const SHEET = 1.7; let sheet = null;
const makeSheet = (mesh, group) => {
  const px = SSM.quality.bloom ? 256 : 128, rt = new T.WebGLRenderTarget(px, px, { format: T.RGBAFormat, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false });
  /* seen from the sun: every point of her slid down along the light until it meets the ground. Red says covered, green says how high up the thing was. */
  const flat = new T.ShaderMaterial({ uniforms: { uSun: { value: new T.Vector3(0, 1, 0) }, uMid: { value: new T.Vector3() }, uUp: { value: new T.Vector3(0, 1, 0) } }, side: T.DoubleSide, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendEquation: T.MaxEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor,
    vertexShader: `uniform vec3 uSun,uMid,uUp; varying float vH;\n#include <common>\n#include <skinning_pars_vertex>\nvoid main(){ vec3 transformed = position;\n#include <skinbase_vertex>\n vec4 q = bindMatrix*vec4(transformed,1.0); q = (boneMatX*q)*skinWeight.x + (boneMatY*q)*skinWeight.y; vec3 w = (modelMatrix*q).xyz - uMid; float h = dot(w,uUp)/max(0.12,dot(uSun,uUp)); w -= uSun*h; vH = h; gl_Position = vec4(w.x*${(2 / SHEET).toFixed(4)}, -w.z*${(2 / SHEET).toFixed(4)}, 0.0, 1.0); }`,
    fragmentShader: 'varying float vH; void main(){ gl_FragColor = vec4(1.0, clamp(vH*2.5,0.0,1.0), 0.0, 1.0); }' });
  const cast = new T.SkinnedMesh(mesh.geometry, flat); cast.bindMode = 'detached'; cast.bind(mesh.skeleton, new T.Matrix4()); cast.boundingSphere = mesh.boundingSphere; cast.boundingBox = mesh.boundingBox; /* or three.js measures her point by point, which a phone can no longer do */ cast.frustumCulled = false; cast.matrixAutoUpdate = false; cast.matrixWorldAutoUpdate = false; const stage = new T.Scene(); stage.add(cast); stage.matrixWorldAutoUpdate = false; const eye = new T.Camera(); cast.onBeforeRender = () => { const r = mesh.look ? mesh.look.runs[2] : null; if (r) mesh.geometry.setDrawRange(r.start, r.count); };
  const g = new T.PlaneGeometry(SHEET, SHEET, 6, 6).rotateX(-PI / 2), m = new T.ShadowMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); m.name = 'figment-shadow';
  const un = { uMask: { value: rt.texture }, uFeet: { value: [0, 1, 2, 3].map(() => new T.Vector4()) }, uTrunk: { value: new T.Vector4() }, uBelly: { value: 0.45 }, uDark: { value: new T.Vector2(0.6, 0.5) }, uPx: { value: 1 / px } };
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, un); sh.vertexShader = 'varying vec2 vP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xz;')
    /* the painted ground and the ground one stands on differ by a centimetre here and there: count the shade as a little nearer than it is */
    .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 q = mvPosition; q.xyz *= 1.0 - 0.012/max(0.1, length(q.xyz)); q = projectionMatrix*q; gl_Position.z = q.z/q.w*gl_Position.w; }'); sh.fragmentShader = 'varying vec2 vP; uniform sampler2D uMask; uniform vec4 uFeet[4]; uniform vec4 uTrunk; uniform float uBelly; uniform vec2 uDark; uniform float uPx;\n' + sh.fragmentShader.replace(/gl_FragColor\s*=[^;]+;/, `
    vec2 uv = vec2(vP.x, -vP.y)/${SHEET.toFixed(2)} + 0.5; float hi = 0.0; for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1.0 : 1.0, mod(float(i),2.0)*2.0 - 1.0)*uPx*2.5; hi = max(hi, texture2D(uMask, uv + o).g); } hi = max(hi, texture2D(uMask, uv).g); float r = uPx*(0.9 + 5.0*hi), s = texture2D(uMask, uv).r*2.0; for (int i = 0; i < 12; i++) { float a = float(i)*2.39996, d = sqrt((float(i) + 0.6)/12.0); s += texture2D(uMask, uv + vec2(cos(a), sin(a))*d*r).r; } s /= 14.0;
    float lit = 1.0;\n#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1\n lit = ssmSunShadow();\n#endif
    float near = 0.0; for (int i = 0; i < 4; i++) { vec2 d = (vP - uFeet[i].xy)/uFeet[i].z; near = max(near, uFeet[i].w*exp(-dot(d,d)*1.8)); }
    vec2 b = vP - uTrunk.xy; b = vec2(b.x*uTrunk.w - b.y*uTrunk.z, b.x*uTrunk.z + b.y*uTrunk.w); b /= vec2(0.085, 0.17); near = 1.0 - (1.0 - near)*(1.0 - uBelly*exp(-dot(b,b)));
    vec2 rim = smoothstep(vec2(${(SHEET / 2).toFixed(2)}), vec2(${(SHEET / 2 - 0.15).toFixed(2)}), abs(vP)); float k = 1.0 - (1.0 - uDark.x*s*lit)*(1.0 - uDark.y*near);
    gl_FragColor = vec4(0.012, 0.016, 0.028, k*rim.x*rim.y);`); }; m.customProgramCacheKey = () => 'figment-shadow';
  const me = new T.Mesh(g, m); me.receiveShadow = true; me.castShadow = false; me.renderOrder = 1; me.name = 'figment shadow'; group.add(me); g.userData.loose = true;
  return { rt, flat, cast, stage, eye, me, un, here: 1e9 }; };
const sun = new T.Vector3(), was = new T.Vector4(), n_ = new T.Vector3();
const drawSheet = () => {
  const s = sheet, r = SSM.renderer, G = A.group, sk = SSM.sky; if (!s || !r) return; if (sk && sk.sunDir) sun.copy(sk.sunDir); else sun.set(0.4, 0.8, 0.3); sun.normalize(); const y = max(0.30, sun.y); if (y !== sun.y) { const k = sqrt(1 - y * y) / Math.hypot(sun.x, sun.z); sun.set(sun.x * k, y, sun.z * k); }
  /* the sheet lies on the ground under her, slanting as it slants, a little towards where the shadow falls */
  n_.set(-slopeAt.x, 1, -slopeAt.z).normalize(); const cx = A.x - sun.x / sun.y * 0.185, cz = A.z - sun.z / sun.y * 0.185, cy = A.y + slopeAt.x * (cx - A.x) + slopeAt.z * (cz - A.z); s.me.position.set(cx, cy + 0.003, cz);
  /* and bends with it, over a kerb or up a bank */ const here = cx * 31.7 + cz * 17.3 + cy; if (abs(here - s.here) > 0.004) { s.here = here; const q = s.me.geometry.attributes.position, gy = SSM.groundY; if (gy) for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = q.getZ(i), flat = slopeAt.x * x + slopeAt.z * z; q.setY(i, clamp(gy(cx + x, cz + z, cy + flat + 0.4) - cy, flat - 0.3, flat + 0.3) + /* clear of her toes, but a little off the ground further out, where the painted ground may be a centimetre higher */ 0.022 * ss(0.16, 0.5, Math.hypot(cx + x - A.x, cz + z - A.z))); } q.needsUpdate = true; }
  const u = s.un, sn = sin(A.ry), cs = cos(A.ry); LEGS.forEach((l, i) => { const p = l.paw * 3, x = W[p] * SIZE, z = (W[p + 2] + 0.12) * SIZE, h = max(0, W[p + 1] - SOLE - ground[i]) * SIZE; u.uFeet.value[i].set(A.x + x * cs + z * sn - cx, A.z - x * sn + z * cs - cz, 0.020 + h * 0.3, 0.95 * clamp(1 - h / 0.045, 0, 1)); }); /* and one under her belly, darker the nearer it is to the ground: sitting, that is only the back half of her */ const b = B.chest * 3, r_ = B.body * 3, sat = ss(0.4, 1.2, W[b + 1] - W[r_ + 1]), mx = lerp(W[b], W[r_], sat) * SIZE, mz = lerp(W[b + 2] - 0.2, W[r_ + 2] + 0.35, sat) * SIZE; u.uBelly.value = lerp(1.35, 0.45, ss(0.9, 2.2, min(W[b + 1], W[r_ + 1]))); u.uTrunk.value.set(A.x + mx * cs + mz * sn - cx, A.z - mx * sn + mz * cs - cz, sn, cs);
  let bright = 1; const L = SSM.sky && SSM.sky.sun; if (L && L.isLight) bright = clamp(L.intensity / 2.2, 0, 1) * (L.shadow ? L.shadow.intensity : 1); u.uDark.value.set(0.66 * bright, 0.55);
  s.flat.uniforms.uSun.value.copy(sun); s.flat.uniforms.uMid.value.set(cx, cy, cz); s.flat.uniforms.uUp.value.copy(n_); s.cast.matrixWorld.copy(A.mesh.matrixWorld); const t = r.getRenderTarget(), c = r.getClearAlpha(), au = r.shadowMap.autoUpdate, nu = r.shadowMap.needsUpdate; r.getClearColor(col); r.setRenderTarget(s.rt); r.setClearColor(0, 0); r.clear(true, false, false); r.render(s.stage, s.eye); r.setRenderTarget(t); r.setClearColor(col, c); r.shadowMap.autoUpdate = au; r.shadowMap.needsUpdate = nu; const a = A.mesh.look && A.mesh.look.runs[0]; if (a) A.mesh.geometry.setDrawRange(a.start, a.count); };
const col = new T.Color(), slopeAt = { x: 0, z: 0 };

/* ================================================================ putting her in the world */
const A = { ready: false, x: 0, y: 0, z: 0, ry: 0, busy: false, group: new T.Group(), mesh: null, worn: 'avocado' }; A.group.name = 'figment'; A.group.visible = false;
const P = blank(), Q = blank(), held = blank(), shown = blank(); let dirty = true;
/* Where the ground is under her and under each foot. */
const stand = () => {
  const gy = SSM.groundY || (() => 0), hint = A.high == null ? 0.9 : A.high, y = gy(A.x, A.z, hint), sn = sin(A.ry), cs = cos(A.ry), r = 0.11; A.y = y; const at = (x, z) => gy(A.x + x * cs + z * sn, A.z - x * sn + z * cs, y + 0.4);
  const f = at(0, r), b = at(0, -r), l = at(r * 0.7, 0), i = at(-r * 0.7, 0); let dz = clamp((f - b) / (2 * r), -0.7, 0.7), dx = clamp((l - i) / (1.4 * r), -0.7, 0.7); A.incline = dz; slopeAt.x = dx * cs + dz * sn; slopeAt.z = -dx * sn + dz * cs; A.lean = dx; };
const finish = (P) => {
  stand(); for (const l of LEGS) { const x = (l.x + P[l.n + 'x']) * SIZE, z = (l.z + P[l.n + 'z']) * SIZE; ground[l.i] = (A.incline * z + A.lean * x) / SIZE; }
  solve(P, Math.atan(A.incline) * 0.85, Math.atan(A.lean) * 0.45); A.group.position.set(A.x, A.y, A.z); A.group.rotation.y = A.ry; if (A.skel) A.skel.boneTexture.needsUpdate = true; dirty = true; };
/* Turn her eyes, her head and a little of her neck to something in the world. */
const spot = (o) => { const p = whereIs(o); return p && isFinite(p[0] + p[1] + p[2]) ? p : null; /* something without a place is nothing to look at */ };
const whereIs = (o) => { if (!o) return null; if (o.position && o.x == null) o = o.position; if (Array.isArray(o)) return o; if (typeof o.headWorld === 'function') { const h = o.headWorld(); return h.isVector3 || h.x != null ? [h.x, h.y, h.z] : h; } if (o.group && o.scale != null && typeof o.scale === 'number') return [o.x, (o.y || 0) + 1.55 * o.scale, o.z]; return [o.x, o.y == null ? (SSM.groundY ? SSM.groundY(o.x, o.z) : 0) + 1 : o.y, o.z]; };
const lookAt = (P, to, k = 1) => { if (!to || k <= 0) return; const dx = to[0] - A.x, dz = to[2] - A.z, sn = sin(A.ry), cs = cos(A.ry), x = dx * cs - dz * sn, z = dx * sn + dz * cs, lean_ = P.rx + P.cx, hy = A.y + 0.28 + (P.y * 0.8) * SIZE, far = Math.hypot(x, z - 0.13); let yaw = atan2(x, z - 0.10), pitch = atan2(to[1] - hy, max(0.2, far)); if (abs(yaw) > 2.4) k *= 0.0; const y = clamp(yaw, -1.35, 1.35), p = clamp(pitch, -0.75, 0.95);
  /* first forget the wandering glance, then point */
  P.ny += (y * 0.36 - P.ny) * k; P.hy += (y * 0.60 - P.hy) * k; P.ex += (clamp(yaw - y * 0.96, -0.28, 0.28) - P.ex) * k; P.nx += (-p * 0.30 + (P.nx - 0) * 0.55 - P.nx) * k; const level = -(lean_ + P.nx); P.hx += (level * 0.92 - p * 0.62 - P.hx) * k; P.ey += (clamp(-p * 0.12, -0.12, 0.12) - P.ey) * k; P.hz += (-y * 0.10 - P.hz) * k * 0.6; };
const EXTRA = {};
/* One pose, from nothing but its name and its number. */
const compose = (P, name, k, o = EXTRA) => { copy(P, REST); let base = name, over = null; if (OVER.has(name) && o.on && o.on !== 'stand') { base = o.on; over = name; } const G = GAITS[name], e = o.until != null ? 1 - ss(o.until - 0.8, o.until, k) : 1;
  if (G) { const t = o.t == null ? k * 1.3 : o.t, a = o.amount == null ? 1 : o.amount; alive(P, t); step(P, G, frac(k / (G.stride * SIZE)), a, 1, t); if (name !== 'walk') pant(P, t, (name === 'run' ? 0.85 : 0.5) * a); if (o.bend) steer(P, o.bend * a); }
  else if (over) { CLIPS[base](P, (o.since == null ? 3 : o.since) + k, 1); CLIPS[over](P, k, e); }
  else if (CLIPS[name]) { if (['tilt', 'prick', 'wag', 'pant', 'shake', 'bark'].includes(name)) alive(P, k); CLIPS[name](P, k, e); }
  else if (!A['no ' + name]) { A['no ' + name] = 1; console.warn('Figment does not know how to ' + name); }
  if (o.look) lookAt(P, spot(o.look), (o.gaze == null ? 1 : o.gaze) * (name === 'sniff' || name === 'shake' || name === 'scratch' ? 0 : 1)); return P; };
const steer = (P, b) => { P.cy += 0.22 * b; P.ny += 0.20 * b; P.hy += 0.26 * b; P.rz -= 0.10 * b; P.ty -= 0.14 * b; };

/* ---- looking after herself ---- */
const live = { on: true, name: 'stand', t: 0, back: 'stand', since: 0, fade: 1, over: 0.3, phase: 0, v: 0, want: 0, k: 0, bend: 0, look: null, lookK: 0, job: null, clock: 0 };
const start = (name, over = 0.28) => { copy(held, shown); live.fade = 0; live.over = over; live.name = name; live.t = 0; live.on = true; };
const note = (job) => { const n = { done: false, stopped: false, then(f) { if (n.done) f(n.stopped ? false : true); else job.after.push(f); return n; }, stop() { if (live.job === job) finishJob(false); } }; job.note = n; return n; };
/* `await` calls then(); it must not be handed the note itself again, or it would wait for ever, so it is told true or false */
const finishJob = (ok) => { const j = live.job; if (!j) return; live.job = null; live.want = 0; A.busy = false; j.note.done = true; j.note.stopped = !ok; for (const f of j.after) SSM.safe ? SSM.safe('figment', () => f(ok)) : f(ok); if (ok && j.onStop) j.onStop(); };
const goAlong = (pts, o) => { if (live.job) finishJob(false); if (!live.on) { live.on = true; live.v = live.k = 0; } if (live.name !== 'stand' && live.name !== 'look') start('stand', 0.45); live.back = 'stand'; const job = live.job = { path: SSM.path([[A.x, A.z], ...pts], { radius: 0.5 }), s: 0, speed: o.speed || 1.2, onStop: o.onStop, after: [] }; A.busy = true; const n = note(job); if (o.sit) n.then((ok) => { if (ok) A.anim('sit'); }); return n; };
const drive = (dt) => {
  const j = live.job; if (j) { const left = j.path.length - j.s; if (left < 0.015) { A.x = j.path.point(j.path.length).x; A.z = j.path.point(j.path.length).z; finishJob(true); } else { const a = j.path.point(min(j.path.length, j.s + 0.12)), want = atan2(a.x - A.x, a.z - A.z); let d = want - A.ry; d -= TAU * Math.round(d / TAU); const w = clamp(d * 9, -5.5, 5.5); if (Math.hypot(a.x - A.x, a.z - A.z) > 0.01) { const t = w * dt; A.ry += abs(t) > abs(d) ? d : t; } live.bend += (clamp(w / 4, -1, 1) - live.bend) * (1 - exp(-dt * 9)); const slow = clamp(1.15 - abs(d) * 0.8, 0.06, 1); live.want = min(j.speed * slow, sqrt(2 * 2.2 * left) + 0.05); } }
  else { live.bend *= exp(-dt * 7); }
  const acc = live.want > live.v ? 3.6 : 6; live.v += clamp(live.want - live.v, -acc * dt, acc * dt); if (!live.job && live.v < 0.02) live.v = 0;
  const go = live.v * dt; if (j && live.job && go > 0) { j.s = min(j.path.length, j.s + go); const p = j.path.point(j.s); A.x = p.x; A.z = p.z; }
  if (live.v > 0.001) live.phase = frac(live.phase + go / (gaitFor(live.v).stride * SIZE)); const k = clamp(live.v / 0.28, 0, 1); live.k += (k - live.k) * (1 - exp(-dt * 16)); };
const self = (dt) => {
  live.t += dt; live.clock += dt; const once = ONCE[live.name]; if (once && live.t > once) { const b = live.back; start(b, 0.35); live.t = b === 'stand' ? 0 : 3; }
  drive(dt); const o = { on: OVER.has(live.name) ? live.back : null, since: 3 }; compose(P, live.name, live.t, o); if (live.k > 0.002) { const G = gaitFor(max(0.05, live.v)); step(P, G, live.phase, live.k, 1, live.clock, G.run); pant(P, live.clock, live.k * ss(0.9, 2.2, live.v) * 0.85); steer(P, live.bend * live.k); }
  const to = spot(live.look); if (to) live.to = to; live.lookK += ((to && !['sniff', 'shake', 'scratch'].includes(live.name) ? 1 : 0) - live.lookK) * (1 - exp(-dt * 7)); if (live.lookK > 0.004 && live.to) lookAt(P, live.to, live.lookK * (1 - 0.45 * live.k));
  live.fade = min(1, live.fade + dt / live.over); if (live.fade < 1) { copy(Q, held); mixInto(Q, P, ss(0, 1, live.fade)); copy(shown, Q); } else copy(shown, P); finish(shown); };

Object.assign(A, {
  show(on = true) { A.group.visible = !!on; if (sheet) sheet.me.visible = !!on; if (on) finish(shown); return A; },
  place(x, z, ry = A.ry, high) { if (live.job) finishJob(false); A.x = x; A.z = z; A.ry = ry; A.high = high; live.v = live.k = live.want = 0; live.on = true; finish(shown); return A; },
  anim(name) { if (!CLIPS[name] && !GAITS[name]) { console.warn('Figment does not know how to ' + name); return A; } if (GAITS[name]) return A; if (live.job && !OVER.has(name)) finishJob(false); if (ONCE[name]) { if (!OVER.has(name)) { if (name === 'shake') live.back = 'stand'; } } else if (!OVER.has(name)) live.back = name; start(name, name === 'bark' ? 0.06 : name === 'shake' ? 0.12 : name === 'tilt' || name === 'prick' ? 0.10 : 0.30); return A; },
  look(o) { live.look = o || null; return A; },
  walkTo(x, z, speed = 1.2, o = {}) { return goAlong([[x, z]], Object.assign({}, o, { speed })); },
  follow(points, o = {}) { return goAlong(points.map(p => Array.isArray(p) ? p : [p.x, p.z]), o); },
  stop() { finishJob(false); return A; },
  pose(name, k = 0, o = EXTRA) { live.on = false; if (live.job) finishJob(false); if (o.at) { A.x = o.at[0]; A.z = o.at[1]; if (o.at[2] != null) A.ry = o.at[2]; A.high = o.at[3]; } compose(P, name, k, o); if (o.from && o.mix < 1) { compose(Q, o.from[0], o.from[1], Object.assign({}, o, { from: null, until: null })); mixInto(Q, P, ss(0, 1, o.mix)); copy(P, Q); } copy(shown, P); finish(P); return A; },
  /* A line for her to go along. `at(s)` gives the place, the heading, which way she is curving, and how far into going she is: 0 standing, 1 in her stride. */
  path(points, o = {}) { const p = SSM.path(points.map(q => Array.isArray(q) ? q : [q.x, q.z]), { radius: o.radius == null ? 0.7 : o.radius, closed: o.closed }), gait = o.gait || 'trot', L = p.length, soft = o.soft == null ? 0.22 : o.soft, G = GAITS[gait];
    const head = (s) => { const a = p.point(s - 0.10), b = p.point(s + 0.10); return atan2(b.x - a.x, b.z - a.z); };
    return { length: L, gait, points: p.points, at(s) { const q = p.point(s), ry = head(clamp(s, 0.02, L - 0.02)); let d = head(clamp(s + 0.16, 0.02, L - 0.02)) - ry; d -= TAU * Math.round(d / TAU); const amount = p.closed ? 1 : ss(0, soft, s) * ss(0, soft, L - s); return { x: q.x, z: q.z, y: SSM.groundY ? SSM.groundY(q.x, q.z, 0.9) : 0, ry, s, gait, amount, bend: clamp(d * 1.6, -1, 1), phase: frac(s / (G.stride * SIZE)) }; } }; },
  ride(path, s, o = EXTRA) { const q = path.at(s); return A.pose(o.gait || path.gait, max(0, s), Object.assign({ amount: q.amount, bend: q.bend }, o, { at: [q.x, q.z, q.ry, o.high] })); },
  headWorld() { const b = B.head, a = b * 9, x = 0, y = 0.10, z = 0.55, c = b * 3, px = W[c] + R[a] * x + R[a + 1] * y + R[a + 2] * z, py = W[c + 1] + R[a + 3] * x + R[a + 4] * y + R[a + 5] * z, pz = W[c + 2] + R[a + 6] * x + R[a + 7] * y + R[a + 8] * z, sn = sin(A.ry), cs = cos(A.ry); return { x: A.x + (px * cs + pz * sn) * SIZE, y: A.y + py * SIZE, z: A.z + (-px * sn + pz * cs) * SIZE }; },
  say(what = 'bark', o = {}) { if (what !== 'bark') return A; if (!o.silent && SSM.audio && SSM.audio.call) SSM.audio.call('figment', { x: A.x, z: A.z, vol: o.vol == null ? 1 : o.vol }); if (live.on && !o.soundOnly) A.anim('bark'); return A; },
  wear(which) { const w = which === 'purple' ? 'purple' : 'avocado'; A.worn = w; const l = A.mesh && A.mesh.look; if (l) { l.runs = RUNS[w]; l.run = l.shade = l.runs[l.k]; l.map = l.runs[4]; } if (cloths[w]) art.uCloth.value = cloths[w]; return A; },
  names: { stay: ['stand', 'look', 'sit', 'lie', 'sniff', 'wag', 'pant'], once: Object.keys(ONCE), go: Object.keys(GAITS) }
});
const RUNS = {}; for (const [k, n] of [['avocado', 'print'], ['purple', 'purple']]) { const [a, b, c] = D.runs[n].map(([start_, count]) => ({ start: start_, count })); RUNS[k] = [a, b, b, c, c, c]; }

const build = () => {
  const n = D.position.length * 3 / 4, pos = decode(D.position, Int16Array), count = floor(pos.length / 3), P3 = new Float32Array(count * 3); for (let i = 0; i < count * 3; i++) P3[i] = pos[i] / 4000;
  const sk = decode(D.skin, Uint8Array), si = new Uint8Array(count * 4), sw = new Uint8Array(count * 4); for (let i = 0; i < count; i++) { si[i * 4] = sk[i * 3]; si[i * 4 + 1] = sk[i * 3 + 1]; sw[i * 4] = 255 - sk[i * 3 + 2]; sw[i * 4 + 1] = sk[i * 3 + 2]; }
  const nn = decode(D.normal, Int8Array), n4 = new Int8Array(count * 4); for (let i = 0; i < count; i++) { n4[i * 4] = nn[i * 3]; n4[i * 4 + 1] = nn[i * 3 + 1]; n4[i * 4 + 2] = nn[i * 3 + 2]; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P3, 3)); g.setAttribute('normal', new T.BufferAttribute(n4, 4, true)); g.setAttribute('uv', new T.BufferAttribute(decode(D.uv, Uint16Array), 2, true)); g.setAttribute('tile', new T.BufferAttribute(decode(D.tile, Int16Array), 2)); g.setAttribute('fin', new T.BufferAttribute(decode(D.finish, Uint8Array), 4, true)); g.setAttribute('skinIndex', new T.Uint8BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4, true)); g.setIndex(new T.BufferAttribute(decode(D.index, Uint16Array), 1));
  /* a box she never leaves, whatever she is doing, so that nobody has to measure her again */
  g.boundingSphere = new T.Sphere(new T.Vector3(0, 2.8, 0.2), 4.6); g.boundingBox = new T.Box3(new T.Vector3(-1.2, 0, -3), new T.Vector3(1.2, 6.2, 3.6)); g.userData.runs = RUNS.avocado;
  let left = 2; const got = () => { if (!--left) A.ready = true; }, map = picture(D.coat, { flipY: false }, got); cloths.avocado = picture(D.print, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping }, got); const rep = (cv, srgb) => { const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = T.SRGBColorSpace; return t; }; cloths.purple = rep(knit(), true); art.uCoat.value = rep(hairs(), false); art.uCloth.value = cloths.avocado;
  const m = coatMat(map); if (SSM.quality.bloom) m.defines.HAIRS = ''; const me = A.mesh = new T.SkinnedMesh(g, m); me.name = 'figment'; me.bindMode = 'detached'; const s = A.skel = new T.Skeleton(Array.from({ length: N }, () => new T.Bone())); s.boneMatrices = bones; s.boneTexture = new T.DataTexture(bones, wide, wide, T.RGBAFormat, T.FloatType); s.boneTexture.needsUpdate = true; s.update = () => {}; s.computeBoneTexture = () => s; me.bind(s, new T.Matrix4());
  me.boundingSphere = g.boundingSphere; me.boundingBox = g.boundingBox; me.castShadow = false; me.receiveShadow = true; A.group.scale.setScalar(SIZE); A.group.add(me); SSM.actors.add(A.group); SSM.watch(me); sheet = makeSheet(me, SSM.actors); sheet.me.visible = false; copy(shown, REST); compose(P, 'stand', 0); copy(shown, P); finish(P); SSM.safe('figment.shade', drawSheet); /* once now, while the bar is up, so that her first step is not the moment the graphics chip has to learn how her shade is made */ };

SSM.figment = A;
/* After autopilot and play have said where she is, and before the picture is drawn. */
SSM.module({ name: 'figment', order: 95, label: 'Figment', api: A, build, update(dt) { if (!A.group.visible) return; if (live.on) self(min(dt, 0.1)); A.group.updateMatrixWorld(true); if (dirty) { dirty = false; } drawSheet(); } });
})();
