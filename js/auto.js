/* auto.js: AUTOPILOT. The ten-minute version that plays itself behind the talk.

   The words and their order live in story.js (SSM.SCRIPT). This file turns each
   beat into a picture: who stands where, what moves, and where the camera is.

   How it works. A clock runs from 0:00 to 10:00. Everything on screen is worked
   out from that clock, so any moment can be reached directly, and going back is
   as safe as going forward. If the room votes, the vote changes what happens and
   what is said, never how long it takes.

   Keys while it runs:  Space hold or go on      Right, Page Down  next beat
                        Left, Page Up  back      Shift + arrows    next or last chapter
                        1 2 3  the room's vote   W A S D or T      take the wheel
   In the open world, P comes back to the autopilot where it left off. */
'use strict';
(() => {
const TALK = 600, PACE = 2.55, GAP = 0.5, PI = Math.PI;
const { clamp, lerp, smooth } = SSM, L = SSM.layout, S = L.sites, beats = SSM.SCRIPT, scenes = SSM.SCENES;
const A = SSM.auto = { t: 0, total: TALK, held: false, rate: 0, i: -1, beats, scenes, done: false, on: false };
const wordsOf = (b) => b.words || (typeof b.say === 'string' ? b.say.split(/\s+/).filter(Boolean).length : 12);

/* ---------- fit the script to exactly ten minutes ----------
   First the pauses give way (never below 60 percent), then the talking speeds up. */
A.compile = () => {
  let talk = 0, pads = 0; for (const b of beats) { b.n = wordsOf(b); b.speech = b.n ? b.n / PACE + GAP : 0; talk += b.speech; pads += b.pad || 0; }
  const kp = clamp((TALK - talk) / pads, 0.6, 1.6), kt = (TALK - pads * kp) / talk; let t = 0;
  for (const b of beats) { b.t0 = t; b.talkFor = b.speech * kt; b.dur = b.talkFor + (b.pad || 0) * kp; t += b.dur; b.t1 = t; }
  scenes.forEach((s, i) => { const mine = beats.filter(b => b.sc === s.id); s.i = i; s.first = beats.indexOf(mine[0]); s.last = beats.indexOf(mine[mine.length - 1]); s.t0 = mine[0].t0; s.t1 = mine[mine.length - 1].t1; mine.forEach(b => { b.s = s; }); });
  A.wordsPerMinute = Math.round(beats.reduce((a, b) => a + b.n, 0) / (talk * kt) * 60); A.pauses = kp;
  if (A.wordsPerMinute > 150) console.warn('The script is long: it needs ' + A.wordsPerMinute + ' words a minute. Trim story.js.');
};
A.compile();
const byId = {}; beats.forEach((b, i) => { b.i = i; byId[b.id] = b; });
const T0 = (id) => byId[id].t0, T1 = (id) => byId[id].t1;
/* 0 to 1 between two moments of the talk. */
const span = (a, b, t = A.t) => clamp((t - a) / Math.max(0.001, b - a));

/* ---------- places and measurements ---------- */
const deg = PI / 180, hyp = Math.hypot;
const toward = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
/* A point beside something: metres to its right, up, and ahead of it. */
const rel = (o, right, up, ahead) => { const s = Math.sin(o.ry), c = Math.cos(o.ry); return [o.x + s * ahead - c * right, (o.y || 0) + up, o.z + c * ahead + s * right]; };
const pt = (x, z, ry = 0, y = 0) => ({ x, y, z, ry });
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
/* Distance covered, given a list of [time, speed]. Speeds change evenly in between. */
const journey = (keys) => { const at = (t) => { let s = 0, v = keys[0][1]; if (t <= keys[0][0]) return { s: 0, v }; for (let i = 1; i < keys.length; i++) { const [a, va] = keys[i - 1], [b, vb] = keys[i], d = Math.min(t, b) - a; if (d <= 0) break; const ve = lerp(va, vb, d / (b - a)); s += (va + ve) / 2 * d; v = ve; if (t <= b) return { s, v }; } const e = keys[keys.length - 1]; return { s: s + Math.max(0, t - e[0]) * e[1], v: e[1] }; }; at.total = at(keys[keys.length - 1][0]).s; return at; };

/* ---------- the camera ----------
   A shot is a function of k (0 to 1 through the beat) that returns
   { p: where the camera is, l: what it looks at, f: lens angle, h: hand-held shake }. */
const fixed = (p, l, f = 45, h = 0.02) => () => ({ p: typeof p === 'function' ? p() : p, l: typeof l === 'function' ? l() : l, f, h });
const move = (p0, p1, l0, l1, f0 = 45, f1 = f0, ease = smooth) => (k) => { const e = ease(k); return { p: mix3(p0, p1, e), l: mix3(l0, l1, e), f: lerp(f0, f1, e), h: 0.01 }; };
/* the same, but fastened to a car that is in the air, so that the car keeps still in the picture and the world tips behind it */
const onBoard = (V, p, l, f) => { const s = Math.sin(V.pitch || 0), c = Math.cos(V.pitch || 0), at = ([r, u, a]) => rel(V, r, u * c + a * s, a * c - u * s); return { p: at(p), l: at(l), f, h: 0.02 }; };
const ride = (V, p, l, f = 45, h = 0.05) => (k) => { const v = V(), a = Array.isArray(p[0]) ? mix3(p[0], p[1], smooth(k)) : p, b = Array.isArray(l[0]) ? mix3(l[0], l[1], smooth(k)) : l; return { p: rel(v, ...a), l: rel(v, ...b), f, h }; };
const orbit = (c, r, up, a0, a1, lookUp = 1, f = 42) => (k) => { const o = c(), a = lerp(a0, a1, k); return { p: [o.x + Math.sin(a) * r, (o.y || 0) + up, o.z + Math.cos(a) * r], l: [o.x, (o.y || 0) + lookUp, o.z], f, h: 0.01 }; };
const headOf = (id) => { const P = who(id); if (!P) return [0, 1.6, 0]; const v = P.head(); return [v.x, v.y, v.z]; };
/* A close-up: `side` metres to their right, `dist` metres in front, slowly pushing in. */
const close = (id, side = 0.7, dist = 1.9, f = 34, drop = 0.1, up = 0.02) => (k) => { const P = who(id), h = headOf(id), d = lerp(dist, dist * 0.88, k), o = { x: h[0], y: h[1], z: h[2], ry: P ? P.ry : 0 }; return { p: rel(o, side, up, d), l: [h[0], h[1] - drop, h[2]], f, h: 0.012 }; };
/* Two people at once, from in front of the first. */
/* Over one person's shoulder at another, so that a question and its answer share a picture. */
const over = (id, other, back = 0.8, side = 0.42, up = 0.12, f = 27) => (k) => { const a = headOf(id), b = headOf(other), dx = b[0] - a[0], dz = b[2] - a[2], n = hyp(dx, dz) || 1, ux = dx / n, uz = dz / n, B = lerp(back, back * 0.85, k); return { p: [b[0] + ux * B - uz * side, b[1] + up, b[2] + uz * B + ux * side], l: [a[0], a[1] - 0.14, a[2]], f, h: 0.012 }; };
const pair = (a, b, dist = 3.4, side = 0, up = 0.1, f = 36) => (k) => { const x = headOf(a), y = headOf(b), m = mix3(x, y, 0.5), P = who(a), o = { x: m[0], y: m[1], z: m[2], ry: P ? P.ry : 0 }; return { p: rel(o, side, up, lerp(dist, dist * 0.92, k)), l: [m[0], m[1] - 0.16, m[2]], f, h: 0.012 }; };
/* Several shots inside one beat: [[0, shot], [0.5, shot]] cuts halfway. */
const cuts = (list) => (k, t) => { let i = list.length - 1; while (i > 0 && k < list[i][0]) i--; const a = list[i][0], b = i + 1 < list.length ? list[i + 1][0] : 1; A.cut = i; return list[i][1](clamp((k - a) / (b - a)), t); };

/* ---------- people and cars, safely ---------- */
const M = (n) => SSM[n] || {};
const who = (id) => M('people').cast && M('people').cast[id];
const hero = () => M('vehicles').hero || NOBODY; const NOBODY = { x: 0, y: 0, z: 0, ry: 0 };
const cars = {}; const car = (id, type, o) => { if (!cars[id] && M('vehicles').spawn) cars[id] = SSM.vehicles.spawn(type, Object.assign({ x: 0, z: 0, ry: 0 }, o)); return cars[id]; };
const face = (id, e) => { const P = who(id); if (P) P.face(e); };
const anim = (id, a, o) => { const P = who(id); if (P) P.anim(a, o); };
const look = (id, at) => { const P = who(id); if (P) P.look(typeof at === 'string' ? who(at) : at); };
const RIDERS = ['salter', 'murray', 'victorianist', 'senior'];
/* Put someone on their feet, looking at a point. */
const stand = (id, x, z, at, a = 'idle', e = 'neutral', y) => { const P = who(id); if (!P) return; P.stop(); P.show(true); P.stand(x, z, typeof at === 'number' ? at : toward({ x, z }, at)); if (y != null) P.place(x, z, P.ry, y); P.anim(a); P.face(e); P.look(null); used.add(id); };
const inCar = (drive = false) => { RIDERS.forEach((id, i) => { const P = who(id); if (!P) return; P.stop(); P.show(true); P.sit(hero(), i); if (i === 0 && drive) P.anim('drive'); P.face('neutral'); P.look(null); used.add(id); }); };
const used = new Set();
const parked = (x, z, ry, y, o) => { const V = hero(); if (V.place) { V.show(true); V.place(x, z, ry, Object.assign({ y: y == null ? SSM.groundY(x, z) : y }, o)); } };
/* Roll a car along a path: exact position, with the wheels and the lean left to vehicles.js. */
const roll = (V, path, s, v, o = {}) => { if (!V || !V.place) return; if (V.path !== path || V.sideWas !== (o.side || 0)) { V.follow(path, { s, speed: v, side: o.side || 0, y: o.y }); V.path = path; V.sideWas = o.side || 0; } V.s = s; if (V.pace) V.pace(v * A.rate); if (V.show) V.show(true); };
const sky = (n, s = 3) => { const k = M('sky'); if (k.preset) k.preset(n, s); }, skySet = (o, s = 3) => { const k = M('sky'); if (k.set) k.set(o, s); };
const fx = (n, o) => { if (!A.seeking && M('audio').fx) SSM.audio.fx(n, o || {}); };
const sets = (n) => (SSM.sets && SSM.sets[n]) || new Proxy({}, { get: () => () => {} });
const hud = new Proxy({}, { get: (o, k) => (...a) => { const h = M('hud'); return h[k] ? SSM.safe('hud.' + k, () => h[k](...a)) : undefined; } });
const once = new Set(); const at = (key, cond, fn) => { if (cond) { if (!once.has(key)) { once.add(key); fn(); } } else once.delete(key); };
const life = (traffic, crowd) => { if (M('vehicles').traffic) SSM.vehicles.traffic.set(traffic); if (M('people').crowd) SSM.people.crowd.set(crowd); };
const learn = (n) => { if (M('town').setLearn) SSM.town.setLearn(n); };
/* THE HOUSE and three cones, set up beside the road. */
const HOUSE = { t11: [-226, -227, PI], c7: [-29, -221, PI], p10: [-74, -27, 0], a12: [92, 116, -PI / 2, 8], r8: [139.5, -17, 0], d8: [331, 268, PI / 2] };
const cones = (id) => { const h = HOUSE[id]; sets('cones').place(h[0], h[1], h[2], h[3] || 0); const o = pt(h[0], h[1], h[2]), p = rel(o, 0, 0, -1.5); stand('hustler', p[0], p[2], h[2], 'point', 'smile', h[3]); };
const conesCam = (id, side = 2.6) => (k) => { const h = HOUSE[id], o = pt(h[0], h[1], h[2], h[3] || 0); return { p: rel(o, lerp(side, side * 0.4, smooth(k)), 1.7, lerp(6.4, 5.4, smooth(k))), l: rel(o, 0, 1.28, 0), f: 47, h: 0.012 }; };
const conesUp = (id, k) => { const b = byId[id]; sets('cones').set(k, { word: b.cone[0], sub: b.cone[1], last: b.cone[0] === 'JUDGMENT', none: b.cone[0] === 'NOTHING' }); };

/* ================================================================ THE PICTURES
   SC: what a chapter sets up (`in`) and what moves all the way through it (`up`).
   BE: what one beat changes (`in`, `up`) and its camera (`cam`). */
const SC = {}, BE = {}, way = {};
const path = (n, pts, o) => way[n] || (way[n] = SSM.path(pts, o));
const deckY = (x) => { const d = L.decks[x < 180 ? 0 : 1]; return d.y(clamp(x, d.x0, d.x1)); };

/* ---------------------------------------------------------------- THE FORECAST */
SC.open = { in() { sky('golden', 0); skySet({ wall: 0.16 }, 0); learn(0); life(10, 22); parked(-288, -228, PI / 2); hero().stage && hero().stage(0); inCar(); sets('cones').show(false); } };
BE.o1 = { cam: move([700, 26, -40], [430, 92, 150], [420, 30, -120], [150, 20, -60], 52, 46), in() { hud.title({ kicker: 'ANASTASIA SALTER AND JOHN MURRAY', big: 'SUNSHINE STATE MACHINE', small: 'DISTANT CODING II: THE OPEN WORLD' }, byId.o1.dur); } };
BE.o2 = { cam: cuts([[0, move([-120, 3.2, -231], [-62, 4.4, -231], [-40, 3.4, -246], [40, 6, -246], 50)], [0.36, move([-481, 3.0, 238], [-477, 2.3, 245], [-470, 6.5, 280], [-470, 6.5, 280], 54)], [0.7, move([170, 8, 10], [163, 13, 0], [155, 14, -100], [155, 22, -140], 46)]]) };
BE.o3 = { cam: cuts([[0, move([452, 58, 20], [410, 96, 40], [100, 40, -20], [-300, 90, -40], 48)], [0.55, move([-300, 44, -120], [-330, 62, -110], [-700, 90, -60], [-900, 170, -60], 50)]]) };
BE.o4 = { cam: cuts([[0, orbit(hero, 7.5, 2.2, 1.0, 1.7, 1.1, 40)], [0.5, ride(hero, [[-3.0, 2.0, 2.1], [-2.5, 1.9, 1.9]], [0, 1.1, -0.35], 42, 0.01)]]) };
BE.o5 = { cam: move([243, 6, -86], [248, 8, -83], [282, 14, -60], [282, 14, -60], 52, 44) };
BE.o6 = { cam: move([248, 8, -83], [251, 9, -81], [282, 14, -60], [282, 13, -60], 44, 36) };

/* ---------------------------------------------------------------- TYPE */
SC.type = { in() { sky('golden', 1); skySet({ wall: 0.18 }, 1); learn(0); life(8, 22); parked(-288, -228, PI / 2); hero().stage && hero().stage(0); sets('cones').show(false); },
  up() { if (A.t < T0('t12')) return; const j = journey([[0, 0], [T1('t12') - T0('t12'), 13]])(A.t - T0('t12')); roll(hero(), path('out', [[-288, -228], [-270, -234], [-250, -236], [-60, -236]]), j.s, j.v); } };
const besideCar = () => { stand('salter', -288.0, -223.2, { x: -281, z: -224.4 }, 'idle'); stand('murray', -286.4, -224.9, { x: -281, z: -228.2 }, 'idle'); };
BE.t1 = { in() { stand('salter', -303, -232.4, PI / 2, 'walk'); stand('murray', -303.6, -230.6, PI / 2, 'walk'); },
  /* a stroll: with time slowed down, two and a half metres is a relaxed walking pace */ up(k) { const x = lerp(-297.1, -294.5, k); [['salter', x, -232.4], ['murray', x - 0.6, -230.6]].forEach(([id, a, z]) => { const P = who(id); if (P) P.place(a, z, PI / 2); }); if (!A.seeking) SSM.slow = 0.55;
    at('i1', k < 0.5, () => hud.intro(CARD('salter'), byId.t1.dur / 2)); at('i2', k >= 0.5, () => hud.intro(CARD('murray'), byId.t1.dur / 2)); },
  cam: cuts([[0, close('salter', 0.5, 2.7, 34, 0.22, -0.25)], [0.5, close('murray', -0.6, 2.7, 34, 0.22, -0.25)]]) };
const CARD = (id) => ({ name: SSM.CAST[id].name, role: SSM.CAST[id].tagline || SSM.CAST[id].role, color: SSM.CAST[id].color });
BE.t3 = { in() { besideCar(); face('murray', 'smile'); look('salter', 'murray'); anim('murray', 'point', { aim: { x: -286.9, y: 0.95, z: -228 } }); }, cam: move([-281.2, 1.7, -225.4], [-282.0, 1.6, -224.9], [-287.0, 1.05, -226.8], [-287.0, 1.05, -226.1], 48, 46) /* turning a little to the left, so that salter does not slide out of the picture */ };
const term = (n) => ({ k: 'file', name: 'THE CAR', lines: ['> OPEN THE DOOR', 'I DON\u2019T KNOW THE WORD \u201cOPEN.\u201d', '> open car', 'IT HAS NO ROOF. YOU ARE ALREADY IN IT.', '> start engine', 'SYNTAX ERROR ON LINE 1.', '> start engine;', 'VROOM.'].slice(0, n) });
BE.t4 = { in() { besideCar(); stand('salter', -286.64, -226.86, { x: -286.64, z: -228 }, 'idle'); anim('salter', 'typing', { high: 0.23 }); who('murray').show(false); }, up(k) { at('tm1', k < 0.62, () => hud.card(term(1))); at('tm2', k >= 0.62, () => { hud.card(term(2)); fx('error'); }); }, cam: ride(hero, [[-2.4, 1.95, 3.4], [-2.0, 1.9, 3.0]], [0.45, 1.25, 1.2], 42, 0.01) };
BE.t5 = { in() { besideCar(); stand('salter', -288.3, -223.7, { x: -281, z: -224.4 }, 'idle'); /* close behind murray: the picture moves over for the card, and salter would be cut in half by its edge */ anim('murray', 'shrug'); face('murray', 'tired'); hud.card(term(4)); }, cam: close('murray', 0.6, 2.2) };
BE.t6 = { in() { besideCar(); stand('victorianist', -283, -223, { x: -289, z: -223.5 }, 'armsCrossed', 'skeptic'); look('salter', 'victorianist'); look('murray', 'victorianist'); }, cam: (k) => close('victorianist', lerp(-0.79, -0.70, k), 1.75)(k) /* straight in, so that the bun stays between two palms and none grows out of it */ };
BE.t7 = { in() { stand('senior', -283.6, -231.6, { x: -289, z: -226 }, 'talk', 'worried'); }, cam: close('senior', 0.7, 1.9) };
BE.t8 = { in() { besideCar(); anim('salter', 'talk'); }, cam: close('salter', -0.9, 2.3) };
BE.t9 = { in() { stand('senior', -286.5, -229.4, { x: -286.6, z: -228 }, 'point', 'smile'); hud.card(term(6)); }, up(k) { at('vroom', k > 0.55, () => { hud.card(term(8)); fx('key'); fx('gator', { vol: 0.4 }); }); }, cam: ride(hero, [[2.4, 1.95, 3.4], [2.0, 1.9, 3.0]], [-0.3, 1.25, 1.2], 42, 0.012) };
BE.t10 = { in() { hud.card(null); stand('senior', -344.6, -184.2, { x: -348, z: -192 }, 'point', 'tired'); stand('salter', -342.4, -186.2, { x: -348, z: -192 }, 'idle', 'worried'); }, cam: move([-340.4, 1.5, -178.6], [-340.0, 1.3, -177.6], [-346.6, 4.4, -190], [-347.4, 7.0, -191], 56) };
BE.t11 = { in() { cones('t11'); hud.card(null); parked(-288, -228, PI / 2); inCar(true); }, up(k) { conesUp('t11', k); }, cam: conesCam('t11') };
BE.t12 = { in() { inCar(true); fx('jump', { vol: 0.5 }); }, cam: cuts([[0, ride(hero, [[-2.35, 1.62, 0.85], [-2.15, 1.56, 0.70]], [-0.30, 1.24, -0.30], 42)] /* over the driver's door: from the front the mirror hides the student */, [0.62, ride(hero, [[2.6, 1.5, -7], [2.0, 2.4, -9]], [0, 1.4, 6], 52)]]) };

/* ---------------------------------------------------------------- CLICK */
SC.click = { in() { sky('golden', 2); skySet({ wall: 0.22 }, 2); learn(1); life(6, 26); hero().stage && hero().stage(1); sets('cones').show(false); this.j = journey([[0, 14], [T1('c1') - T0('c1') + 1, 0]]); },
  up() { const p = path('toTrucks', [[-150, -236], [-92, -236], [-70, -230], [-58, -229.5]]), j = this.j(A.t - T0('c1')); if (A.t < T1('c1') + 1) roll(hero(), p, clamp(p.length - this.j.total + j.s, 0, p.length), j.v); } };
const court = () => { parked(-58, -229.5, PI / 2 - 0.05); stand('salter', -57, -209, { x: -57, z: -200 }, 'point', 'smile'); stand('murray', -55, -210.4, { x: -56, z: -200 }, 'idle', 'smile'); stand('victorianist', -60.4, -211.4, { x: -57, z: -201 }, 'idle', 'skeptic'); };
BE.c1 = { in() { inCar(true); }, cam: (k) => { const h = hero(); return { p: [-55.2, 1.6, -225.4], l: [h.x, 1.1, h.z], f: lerp(24, 40, k), h: 0.02 }; /* past the post of the big sign, so that the car comes towards us and never goes behind it */ } };
BE.c2 = { in() { court(); anim('salter', 'point', { aim: { x: -86, y: 2.3, z: -198 } }); }, cam: cuts([[0, move([-86, 4.4, -222], [-74, 3.4, -218], [-50, 2.6, -196], [-46, 2.6, -198], 50)], [0.42, close('salter', 1.0, 2.6, 38)], [0.72, move([-58.6, 1.75, -213.4], [-58.2, 1.7, -212.6], [-56, 2.4, -198], [-55, 2.4, -198], 46)]]) };
BE.c3 = { in() { court(); anim('murray', 'point'); hud.card({ k: 'note', title: 'SORRY, HON', body: '\u201cEvery door in Jane Eyre\u201d is not on the menu.', foot: 'We do a very nice word cloud.' }); fx('error'); }, cam: close('murray', -0.9, 2.4, 38) };
BE.c4 = { in() { court(); stand('toolmaker', -12, -211, { x: -14, z: -216 }, 'talk', 'tired'); }, cam: close('toolmaker', 0.6, 2.0) };
BE.c5 = { in() { court(); stand('murray', -14.1, -212.6, { x: -12, z: -211 }, 'idle', 'tired'); stand('toolmaker', -12, -211, { x: -14.1, z: -212.6 }, 'armsCrossed', 'tired'); }, cam: cuts([[0, over('murray', 'toolmaker', 0.95, 0.50, 0.05, 27)], [0.5, close('murray', 0.5, 1.9)]]) };
BE.c6 = { in() { stand('salter', -17.6, -212.4, { x: -12.4, z: -211 }, 'talk', 'worried'); look('salter', 'toolmaker'); }, cam: close('salter', 1.1, 1.75) /* from here the parasol stands beside their head and not on it */ };
BE.c7 = { in() { cones('c7'); }, up(k) { conesUp('c7', k); }, cam: conesCam('c7', -2.6) };

/* ---------------------------------------------------------------- PASTE */
const lane = () => (M('placesA').loop || path('laneSpare', [[-70, -46], [-30, -46], [-30, -80], [-70, -80]], { closed: true, radius: 8 }));
const post = () => { const p = M('placesA').speaker || { x: -62, y: 1.6, z: -80 }; return p; };
const nearest = (p, o) => { let best = 0, bd = 1e9; for (let s = 0; s < p.length; s += 1) { const q = p.at(s), d = hyp(q.x - o.x, q.z - o.z); if (d < bd) { bd = d; best = s; } } return best; };
SC.paste = { in() { sky('golden', 2); skySet({ wall: 0.26, clouds: 0.5 }, 2); learn(2); life(6, 14); hero().stage && hero().stage(2); sets('cones').show(false); inCar(true); const p = lane(); this.stop = (post().stopS || nearest(p, post())) - 0.4; },
  /* Up to the speaker, round again, up to the speaker, round and round. */
  up() { const p = lane(), n = p.length, t = A.t, a = T0('p1'), b = T0('p4') + 0.4, c = T0('p5'), d = T0('p6'); let s, v;
    if (t < b) { const k = smooth(span(a - 0.5, a + 1.2)); s = this.stop - 9 * (1 - k); v = 5 * (1 - k); } else if (t < c) { const k = span(b, c), e = smooth(k); s = this.stop + n * e; v = n / (c - b) * 6 * k * (1 - k); } else if (t < d) { s = this.stop + n; v = 0; } else if (t < T0('p10')) { const u = t - d; v = Math.min(9, u * 5); s = this.stop + (u < 1.8 ? 2.5 * u * u : 8.1 + 9 * (u - 1.8)); } else { s = this.stop + 9.5; v = 0; }
    roll(hero(), p, s, v); },
  out() { if (M('audio').silence) SSM.audio.silence(false); } };
const speakerCam = (k) => { const o = post(), h = hero(); return { p: rel(h, lerp(3.9, 3.4, k), 1.95, lerp(2.6, 2.2, k)), l: [lerp(o.x, h.x, 0.35), 1.6, lerp(o.z, h.z, 0.35)], f: 46, h: 0.012 }; };
const voice = (on) => { const s = M('placesA').speaker; if (s && s.talk) s.talk(on); };
BE.p1 = { in() { inCar(true); voice(true); }, cam: cuts([[0, () => ({ p: [S.drive.x - 26, 5, S.drive.z + 26], l: [S.drive.x, 7, S.drive.z], f: 48, h: 0.01 })], [0.5, speakerCam]]) };
BE.p2 = { in() { voice(false); look('salter', post()); }, cam: close('salter', -1.9, 0.85, 42, 0.1, 0.2) };
BE.p3 = { in() { voice(true); fx('pick'); hud.toast('ORDER 1: ONE WET PAGE', { kind: 'bill' }); }, cam: speakerCam };
BE.p4 = { in() { voice(false); inCar(true); }, cam: cuts([[0, ride(hero, [2.4, 2.0, -6], [0, 1.2, 4], 54)], [0.55, () => ({ p: [S.drive.x + 4, 26, S.drive.z + 30], l: [S.drive.x, 0, S.drive.z], f: 48, h: 0.01 })]]) };
BE.p5 = { in() { voice(true); hud.toast('ORDER 2: TWO WET PAGES', { kind: 'bill' }); }, cam: speakerCam };
BE.p6 = { in() { voice(false); inCar(true); face('salter', 'tired'); }, cam: close('salter', -1.9, 0.85, 42, 0.1, 0.2) /* level with the windscreen post, as in p2: any further forward and it stands over murray's face */ };
BE.p7 = { in() { hud.toast('LAP 9', { kind: 'lap' }); }, cam: () => ({ p: [S.drive.x + 4, 50, S.drive.z + 2], l: [S.drive.x + 4, 0, S.drive.z - 1], f: 44, h: 0.01 }) };
BE.p8 = { in() { life(6, 0); sets('cones').show(false); stand('quiet', S.drive.x + 17, S.drive.z + 9, { x: S.drive.x + 19, z: S.drive.z + 13 }, 'phone', 'worried'); hud.card(null); M('audio').duck && SSM.audio.silence(true); SSM.hear('THE QUIET ONE', SSM.TALK.quiet.q); },
  /* They look up from the phone to ask, down at it once ("I use it for everything"), and up again for the real question. */
  up(k, t) { const P = who('quiet'), said = byId.p8.talkFor; if (!P) return; const eyes = (up) => { const [x, y, z] = rel(P, 0.30, up, up > 1 ? 2.0 : 0.4); P.look({ x, y, z }); };
    at('p8 up', t > 0.35, () => { P.anim('idle', { fade: Math.max(0.01, 0.95 - t) }); eyes(1.62); }); at('p8 down', t > said * 0.30, () => eyes(0.95)); at('p8 ask', t > said * 0.42, () => eyes(1.62)); }, cam: close('quiet', 0.5, 2.0, 35, 0.20) };
BE.p9 = { in() { stand('salter', S.drive.x + 18.1, S.drive.z + 11.2, { x: S.drive.x + 17, z: S.drive.z + 9 }, 'idle', 'worried'); look('salter', 'quiet'); }, cam: over('salter', 'quiet', 0.95, 0.50, 0.05, 27) };
BE.p10 = { in() { M('audio').silence && SSM.audio.silence(false); life(6, 14); cones('p10'); }, up(k) { conesUp('p10', k); }, cam: conesCam('p10', 2.4) };
BE.p11 = { in() { const h = HOUSE.p10; stand('victorianist', h[0] + 3.4, h[1] + 1.6, { x: h[0], z: h[1] }, 'armsCrossed', 'skeptic'); }, up() { conesUp('p10', 1); }, cam: close('victorianist', 0.8, 2.0) };

/* ---------------------------------------------------------------- A NEW MODEL */
const BEACH = pt(507, -196, toward({ x: 507, z: -196 }, S.pad));
SC.launch = { in() { sky('golden', 1.5); skySet({ wall: 0.3, clouds: 0.35 }, 1.5); learn(2); life(4, 24); hero().stage && hero().stage(2); parked(BEACH.x, BEACH.z, BEACH.ry); inCar(); sets('cones').show(false);
    const p = (r, f) => { const q = rel(BEACH, r, 0, f); return [q[0], q[2]]; }; stand('firstyear', ...p(3.2, 1.6), S.pad, 'idle', 'surprised'); stand('driver', ...p(4.6, 0.8), S.pad, 'armsCrossed', 'neutral'); stand('adjunct', ...p(-3.6, 1.2), S.pad, 'idle', 'tired'); if (M('placesB').countdown) SSM.safe('countdown', () => SSM.placesB.countdown.paint({ text: 'AGAIN' })); },
  up() { const k = span(T0('l1') + 2.2, T1('l5') + 1); sets('rocket').set(k); at('boom', A.t > T0('l1') + 2.2, () => fx('rocket', { x: S.pad.x, z: S.pad.z })); if (A.t > T0('l1') + 2.2 && A.t < T0('l1') + 9) SHAKE = Math.max(SHAKE, 0.05 * (1 - span(T0('l1') + 2.2, T0('l1') + 9))); }, out() { sets('rocket').set(0); } };
BE.l1 = { cam: cuts([[0, () => ({ p: rel(BEACH, 1.6, 2.3, -7.5), l: [S.pad.x, 26, S.pad.z], f: 44, h: 0.01 })], [0.55, move([606, 4, -238], [604, 6, -236], [S.pad.x, 18, S.pad.z], [S.pad.x, 46, S.pad.z], 50)]]) };
BE.l2 = { cam: close('firstyear', 0.7, 1.9, 34, 0.04, -0.12) };
BE.l3 = { in() { look('driver', 'firstyear'); }, cam: close('driver', -0.7, 1.9, 34) };
BE.l4 = { in() { face('salter', 'tired'); }, cam: close('salter', -1.85, 0.75, 42, 0.1, 0.22) };
BE.l5 = { in() { look('adjunct', 'salter'); }, cam: cuts([[0, close('adjunct', 0.7, 1.9, 34)], [0.5, (k) => ({ p: rel(BEACH, -1.6, 1.5, -8.5) /* between the palms */, l: [lerp(735, 760, k), lerp(98, 116, k), -300], f: 64, h: 0.01 })]]) };

/* ---------------------------------------------------------------- APPROVE
   The car drives itself up the unfinished interstate. The leap happens at the end of
   beat a7, lasts through a8, and a9 plays it backwards. */
const refused = () => SSM.vote('route') === 3; const FROM_FRONT = 0.64; /* how far into a8 the camera is in front of the car */
SC.approve = { in() { hero().show && hero().show(true); sky('golden', 2); skySet({ wall: 0.36, clouds: 0.6, storm: 0.12 }, 2); learn(3); life(8, 0); hero().stage && hero().stage(3); sets('cones').show(false); inCar(); sets('collapse').set(A.t > T0('a9') ? 0 : 0);
    const a = T0('a1'), J = this.jump = T1('a7') - 0.5; const go = (f) => journey([[a, 13 * f], [T0('a5'), 15 * f], [T0('a6'), 17 * f], [T0('a7'), 23], [J, 34]]); let lo = 0.2, hi = 2; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; go(m).total > 676 ? hi = m : lo = m; } const f = this.f = lo; this.j = go(f); this.end = 692; this.p = path('deck', [[-552, 124], [140, 124]]);
    const e = this.halt = T0('a7') + 2.2; this.jr = journey([[a, 13 * f], [T0('a5'), 15 * f], [T0('a6'), 17 * f], [T0('a7'), 21], [e, 0]]); },
  /* Where the thing that jumps is at time t: on the ramp, in the air, or landed. */
  leap(t) { const J = this.jump, E = T1('a8') - 1.0; if (t < J) { const s = this.end - this.j.total + this.j(t).s, x = -552 + s; return { x, y: deckY(x), pitch: 0, v: this.j(t).v }; }
    const X1 = 238 /* past the row of barriers and the cones on the far side: it flies over them */, k = span(J, E, t), x = lerp(140, X1, k), y0 = 13.2, y1 = 7, sl = (y1 - y0 + 30 * (1 - 2 * k)) / (X1 - 140), down = 1 - smooth(span(E, E + 0.35, t)), pitch = Math.atan(sl) * down /* the front wheels land first, then the back */, y = lerp(y0, y1, k) + 4 * 7.5 * k * (1 - k) + 1.5 * Math.abs(Math.sin(pitch)) * span(E - 0.6, E, t); return { x: x + (t > E ? (t - E) * 9 : 0), y, pitch, v: 9 }; },
  clock() { const t = A.t, a = T0('a9'), b = T1('a9') - 0.3; return t < a ? t : t < b ? lerp(a, T0('a7') + 0.6, smooth(span(a, b))) : T0('a7') + 0.6; },
  up() { const t = A.t, c = this.clock(), back = t > T0('a9'), who4 = refused() ? 'cart' : 'hero'; let flyer = hero();
    if (refused()) { const g = car('jumper', 'agent', { label: '7' }), s = 692 - 46 - this.jr.total + this.jr(Math.min(t, this.halt)).s; const x = -552 + s; hero().place && hero().place(x, 124, PI / 2, { y: deckY(x), speed: t < this.halt ? this.jr(t).v : 0 }); if (g) g.show(t > T0('a7') + 0.8); flyer = g; }
    const q = this.leap(c); if (flyer && flyer.place && (who4 === 'hero' || c > T0('a7') + 0.8)) flyer.place(q.x, refused() && q.x < 100 ? 116 : lerp(refused() ? 117 : 124, 120, span(40, 104, q.x)), PI / 2, { y: q.y, pitch: q.pitch, speed: q.v * (back && t < T1('a9') ? -1 : 1) * A.rate });
    A.flyer = flyer; const hole = span(this.jump - 2.6, T1('a8') - 1.6, c); sets('collapse').set(hole); at('sinkfx', hole > 0.02 && !back, () => fx('sinkhole', { x: 178, z: 120 }));
    const air = t > this.jump && t < T1('a8') - 1.0; if (!A.seeking) SSM.slow = air ? 0.32 : 1; if (hole > 0 && hole < 1 && !back) SHAKE = Math.max(SHAKE, 0.03);
    if (SSM.post) SSM.post.blur = back && t < T1('a9') ? 0.45 * Math.sin(PI * span(T0('a9'), T1('a9'))) : 0; sets('commits').set(back ? 1 - span(T1('a9'), T1('a9') + 1) : air && t < lerp(T0('a8'), T1('a8'), FROM_FRONT) ? 0.4 : 0); /* not while we look into the car: it flies through them */ },
  out() { sets('collapse').set(0); sets('commits').set(0); if (cars.jumper) cars.jumper.show(false); if (cars.beside) cars.beside.show(false); if (SSM.post) SSM.post.blur = 0; SSM.slow = 1; } };
BE.a1 = { in() { inCar(); anim('salter', 'read'); if (who('salter')) who('salter').hold('paper'); }, cam: cuts([[0, ride(hero, [[12, 7, 10], [9, 4.5, 8]], [0, 1, 0], 46, 0.02)], [0.55, ride(hero, [[2.24, 1.58, 0.70], [2.16, 1.57, 0.62]], [0.32, 1.27, -0.42], 44, 0.02)] /* over murray's door: salter reads behind them, and nobody holds the wheel */]) };
BE.a2 = { in() { inCar(); anim('salter', 'shrug'); }, cam: ride(hero, [[0.02, 1.62, -1.0], [0.02, 1.6, -0.9]], [0, 1.25, 5], 66) };
BE.a3 = { in() { inCar(); anim('murray', 'talk'); }, cam: ride(hero, [[-0.03, 1.60, 1.84], [-0.06, 1.58, 1.70]], [-0.36, 1.18, 0], 40, 0.03) };
BE.a4 = { in() { const V = car('beside', 'scooter', { color: '#2f7d4f' }), P = who('driver'); if (V && P) { V.show(true); P.stop(); P.show(true); P.sit(V, 0); P.anim('drive'); P.face('tired'); used.add('driver'); P.look(hero()); } }, up() { const V = cars.beside; if (V && V.place) { const s = SC.approve.end - SC.approve.j.total + SC.approve.j(A.t).s, x = -552 + s + 0.6; V.place(x, 119.4, PI / 2, { y: deckY(x), speed: SC.approve.j(A.t).v }); } }, cam: () => { const V = cars.beside || hero(); return { p: rel(V, 1.5, 1.6, 2.0), l: rel(V, 0, 1.45, 0), f: 40, h: 0.04 }; } };
const ASKS = ['PLAY MUSIC?', 'ADJUST MIRROR?', 'READ YOUR EMAIL?', 'REPLY TO YOUR EMAIL?', 'INSTALL LEFT TURN?', 'REWRITE THE SYLLABUS?', 'TELL THE DEAN?', 'DELETE OLD FILES?'];
BE.a5 = { in() { if (cars.beside) cars.beside.show(false); inCar(); anim('salter', 'phone'); if (who('salter')) who('salter').hold('phone'); }, up(k) { const n = Math.min(ASKS.length - 1, Math.floor(k * k * ASKS.length)); for (let i = 0; i <= n; i++) at('ask' + i, true, () => { hud.toast(ASKS[i] + '  YES', { kind: 'approve' }); fx('stamp', { pitch: 1 + i * 0.06, vol: 0.6 }); }); }, cam: cuts([[0, close('salter', -1.5, 1.6, 40)], [0.5, ride(hero, [[-2.2, 1.2, -4.6], [-2.6, 1.0, -5.4]], [0, 1.1, 5], 56, 0.09)]]) };
BE.a6 = { cam: cuts([[0, ride(hero, [[0.02, 1.62, -1.0], [0.02, 1.6, -0.85]], [0, 1.25, 5], 66, 0.04)], [0.7, ride(hero, [-3.4, 0.7, 5], [0, 1, 0], 48, 0.1)]]) };
BE.a7 = { in() { inCar(); face('senior', 'worried'); anim('senior', 'point', { aim: this.sign }); }, sign: { x: 0, y: 0, z: 0 },
  up() { /* up at the sign over the road, clear of the head in front */ [this.sign.x, this.sign.y, this.sign.z] = rel(A.flyer || hero(), 1.7, 3.3, 2.2); }, cam: cuts([[0, ride(hero, [[-0.05, 1.68, -0.12], [-0.05, 1.67, -0.16]], [0.23, 1.30, -1.10], 54, 0.015)] /* from between the front seats, so that no half head sits behind the caption */, [0.45, move([118, 11.4, 129.5], [126, 11.4, 130], [70, 9.5, 124], [112, 11.5, 122], 50)], [0.8, () => ({ p: [150, 7, 146], l: [A.flyer ? A.flyer.x : 130, (A.flyer ? A.flyer.y : 12) + 1, 122], f: 52, h: 0.04 })]]) };
/* The jump. The last picture is the one a fairground sells you: two of them with their hands up, two of them not. */
BE.a8 = { in() { inCar(); if (!refused()) ['salter', 'murray'].forEach(i => { anim(i, 'panic'); face(i, 'surprised'); }); face('senior', 'tired'); fx('jump'); M('hud').headline && hud.headline('CODE BOOTCAMP HAD BEEN EMPTY SINCE SPRING'); },
  up() { if (refused()) return; const [x, y, z] = onBoard(A.flyer || hero(), [0.65, 2.3, 2], [0, 0, 0]).p; look('senior', { x, y, z }); }, cam: cuts([[0, () => { const f = A.flyer || hero(); return { p: [f.x + 7, f.y - 3.5, 134], l: [f.x, f.y + 0.8, 120], f: 50, h: 0.02 }; }], [0.34, move([206, 6, 156], [198, 5, 154], [178, 11, 120], [178, 6.5, 120], 52)], [FROM_FRONT, (k) => refused() ? ride(hero, [[-0.05, 1.68, -0.12], [-0.05, 1.67, -0.16]], [0.26, 1.30, -1.10], 54, 0.015)(k) : onBoard(A.flyer || hero(), [0.61, lerp(2.56, 2.50, k), lerp(1.24, 1.16, k)], [0, 1.19, -0.66], 43)]]) };
BE.a9 = { in() { fx('rewind'); hud.title({ kicker: 'git revert', big: 'REWIND', small: 'every save point is a commit' }, 3.2); }, cam: () => ({ p: [168, 12, 164], l: [lerp(178, 110, span(T0('a9'), T1('a9'))), 11, 120], f: 50, h: 0.01 }) };
BE.a10 = { in() { inCar(); anim('salter', 'talk'); face('salter', 'worried'); }, up() { sets('fleet').ready(); /* the next chapter needs twelve carts */ }, cam: ride(hero, [[-0.14, 1.40, 1.86], [-0.20, 1.40, 1.72]], [-0.13, 1.26, 0], 38, 0.03) /* low enough to see murray's hair under the top of the windscreen */ };
/* The stamp is worked from the clock: up at once and held there with the word to the camera, down exactly when the noise comes, and then it stays where it landed. */
BE.a11 = { in() { inCar(); anim('victorianist', 'stampDown', { keep: true, speed: 0 }); face('victorianist', 'smile'); }, up(k) { const P = who('victorianist'), d = byId.a11.dur, t = k * d - 0.3 * d; if (P && P.cur === 'stampDown') P.m.t = t < -0.10 ? Math.min(0.49, k * d * 0.6) : clamp(0.60 + t, 0.50, 0.96); at('stamp', k > 0.3, () => { fx('stamp'); hud.toast('REFUSED', { kind: 'refuse' }); }); }, cam: ride(hero, [[0.12, 1.62, -0.28], [0.12, 1.62, -0.33]], [-0.30, 1.21, -1.05], 57, 0.012) /* from between the front seats */ };
BE.a12 = { in() { cones('a12'); }, up(k) { conesUp('a12', k); }, cam: conesCam('a12', 2.4) };

/* ---------------------------------------------------------------- ORCHESTRATE */
SC.orchestrate = { in() { sky('golden', 3); skySet({ wall: 0.46, clouds: 0.7, storm: 0.22, wind: 0.8 }, 3); learn(4); life(6, 30); hero().stage && hero().stage(4); parked(168, -6, -PI / 2) /* clear of the legs of the big street sign */; sets('cones').show(false); stand('salter', 151.5, -20, { x: 155, z: -10 }, 'idle'); stand('murray', 154, -19.4, { x: 155, z: -10 }, 'idle'); stand('victorianist', 149, -19, { x: 155, z: -10 }, 'armsCrossed', 'skeptic'); },
  up() { sets('fleet').set(A.t - T0('r1')); }, out() { sets('fleet').set(-1); } };
BE.r1 = { in() { anim('murray', 'point'); hud.toast('12 AGENTS DISPATCHED', { kind: 'approve' }); fx('fanfare'); }, cam: cuts([[0, move([155, 3, -6], [155, 14, -2], [155, 6, -40], [155, 22, -140], 54)], [0.5, move([188, 20, 22], [180, 27, 28], [150, 0, -24], [148, 0, -14], 50)]]) };
BE.r2 = { in() { anim('salter', 'talk'); who('murray').show(false); }, cam: move([152.6, 1.75, -14.2], [152.4, 1.7, -14.8], [151.4, 1.4, -20], [151.4, 1.4, -20], 38, 36) };
BE.r3 = { in() { hud.card(null); stand('labor', 162, -19, { x: 157, z: -13 }, 'armsCrossed', 'skeptic'); }, cam: close('labor', 0.6, 1.9) };
BE.r5 = { cam: move([186, 9, 6], [126, 15, 8], [155, 9, -60], [155, 12, -90], 50) };
BE.r6 = { in() { hud.card(null); stand('evangelist', 146, -14, { x: 152, z: -18 }, 'talk', 'angry'); look('salter', 'evangelist'); look('murray', 'evangelist'); SSM.hear('THE EVANGELIST', SSM.TALK.evangelist.q); }, cam: close('evangelist', -0.6, 1.9) };
BE.r7 = { in() { stand('murray', 151.4, -17.2, { x: 146, z: -14 }, 'idle', 'worried'); look('murray', 'evangelist'); }, cam: close('murray', 0.6, 1.9) };
BE.r8 = { in() { life(6, 10); cones('r8'); }, up(k) { conesUp('r8', k); }, cam: conesCam('r8', -2.4) };

/* ---------------------------------------------------------------- SEVENTY YEARS OF FORECASTS */
SC.forecast = { out() { bigCone(0); }, in() { sky('dusk', 3); skySet({ wall: 0.62, clouds: 0.85, storm: 0.45, wind: 1.3 }, 3); learn(4); life(6, 14); hero().stage && hero().stage(4); parked(253.6, -62, PI); sets('cones').show(false); stand('labor', 266.5, -71.5, { x: 256, z: -79 }, 'point', 'neutral'); stand('salter', 258.6, -73.4, { x: 281, z: -60 }, 'idle', 'worried'); stand('murray', 260.2, -75.6, { x: 281, z: -60 }, 'idle', 'worried'); stand('chair', 262.2, -78.4, { x: 256, z: -84 }, 'phone', 'worried'); } };
BE.f1 = { in() { /* at the list of dates beside them on the screen, with the arm across the chest, so that the whole hand is to be seen and does not end behind the list */ const [x, y, z] = rel(who('labor') || NOBODY, -3, 1.2, 1.2); anim('labor', 'point', { aim: { x, y, z } }); }, cam: close('labor', -0.9, 2.3) };
BE.f2 = { in() { anim('labor', 'talk'); }, cam: move([246, 3, -88], [248, 6, -85], [281, 11, -61], [281, 13, -61], 54, 46) };
BE.f3 = { in() { stand('salter', 258.6, -73.4, { x: 251, z: -80 }, 'talk', 'worried'); if (who('labor')) who('labor').show(false); /* or they stand exactly behind salter's head; the next beat brings them back */ }, cam: close('salter', -0.3, 2.3, 40) };
/* The Chair reads the thing that has just landed on them, breathes out, and looks up at whoever might know. "It closes Friday" comes with an open hand and a little lift of the shoulders.
   Then the head goes to one side and they wait for an answer, which is the joke. The historian who spoke before them stands and listens. All of it is worked out from the clock (t), also when somebody jumps into the middle. */
BE.f4 = { in() { hud.card(null); stand('chair', 262.2, -78.4, { x: 256, z: -84 }, 'phone', 'tired'); stand('labor', 266.5, -71.5, { x: 256, z: -79 }, 'idle', 'neutral'); look('labor', 'chair'); SSM.hear('THE CHAIR', SSM.TALK.chair.q); },
  up(k, t) { const P = who('chair'), said = byId.f4.talkFor, HAND = 2.95; if (!P) return;
    at('f4 look', t > 0.75, () => { P.anim('idle', { fade: Math.max(0.01, 1.35 - t) }).face('worried').look({ x: 261.1, y: 1.60, z: -80.3 }); P.m.t = t - 0.75; P.m.c = 80 + t; /* how they shift their weight goes by the clock too */ P.hands = ['half']; P.gestT = 99; /* no gesture but the one below */ P.talkK = t < said ? 1 : 0; });
    at('f4 hand', t > HAND, () => { if (t < HAND + 1.9) P.gest = { n: 'half', u: (t - HAND) / 1.9, d: 1.9, s: 'L' }; });
    at('f4 wait', t > said + 0.05, () => P.face('skeptic')); },
  cam: close('chair', 0.70, 1.15, 35, 0.12, -0.02) };
BE.f5 = { in() { anim('murray', 'point'); fx('thunder', { vol: 0.5 }); }, up(k) { bigCone(k); }, cam: (k) => ({ p: [259.4, 1.5, -74.6], l: [259.4 + lerp(3, 0.4, smooth(k * 1.6)), lerp(5, 30, smooth(k * 1.6)), -74.6 + 0.9], f: 62, h: 0.01 }) };
/* "That is what a cone looks like from underneath": an enormous traffic cone comes down over the camera. */
let CONE = null; const bigCone = (k) => { if (!CONE) { /* made while loading, and hidden until it is wanted */ const pts = [[1.1, 21], [1.25, 20.8], [4.0, 9], [5.9, 1.0], [8.4, 0.8], [8.4, 0]].map(p => new THREE.Vector2(...p)), g = new THREE.LatheGeometry(pts, 64), n = g.attributes.position, c = new Float32Array(n.count * 3), a = new THREE.Color('#ff6a13'), w = new THREE.Color('#fff4dc'), q = new THREE.Color(); for (let i = 0; i < n.count; i++) { const y = n.getY(i); q.copy(a); q.toArray(c, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.6, side: THREE.DoubleSide, emissive: '#ff5a0a', emissiveIntensity: 0.12 }); CONE = new THREE.Group(); CONE.add(new THREE.Mesh(g, m)); for (const [y0, y1] of [[6.2, 9.4], [12.4, 15.2]]) { const rad = (y) => y > 9 ? lerp(4.0, 1.25, (y - 9) / 11.8) : lerp(5.9, 4.0, (y - 1) / 8), b = new THREE.Mesh(new THREE.CylinderGeometry(rad(y1) - 0.05, rad(y0) - 0.05, y1 - y0, 64, 1, true), new THREE.MeshStandardMaterial({ color: w, roughness: 0.5, side: THREE.DoubleSide, emissive: '#fff4dc', emissiveIntensity: 0.18 })); b.position.y = (y0 + y1) / 2; CONE.add(b); } CONE.traverse(o => { if (o.isMesh) o.castShadow = true; }); SSM.scene.add(CONE); }
  if (CONE) { CONE.visible = k > 0; CONE.position.set(259.4, lerp(34, 1.2, smooth(clamp(k * 1.35))), -74.2); } };

/* ---------------------------------------------------------------- JUDGE
   The storm, then the quiet in the middle of it. */
const LAKE = pt(345, -61, PI);
SC.judge = { in() { learn(5); life(0, 0); sets('cones').show(false); this.j = journey([[0, 26], [byId.j1.dur, 31], [byId.j1.dur + byId.j2.dur * 0.6, 0]]); this.p = path('flight', [[436, -214], [436, 140]]); },
  up() { const t = A.t - T0('j1'), eye = A.t >= T0('j3'), r2 = car('r2', 'r2'); if (!eye) { const q = this.j(t); roll(hero(), this.p, q.s, q.v); if (r2 && r2.place) { const s = Math.max(0, q.s - 13 + 4 * Math.sin(t * 0.9)); roll(r2, this.p, s, q.v, { side: Math.sin(t * 1.3) * 2 }); } }
    at('dark', A.t > T0('j2') + 0.5, () => { fx('blackout'); }); SSM.u.uPower.value = A.t < T0('j2') + 0.5 ? (Math.sin(t * 31) > -0.6 ? 1 : 0.35) : 0; sets('unseen').set(eye ? UNSEEN() : 0); },
  out() { SSM.u.uPower.value = 1; sets('unseen').set(0); if (cars.r2) cars.r2.show(false); if (who('r2')) who('r2').show(false); M('audio').silence && SSM.audio.silence(false); } };
const UNSEEN = () => clamp(0.25 * span(T0('j3') + 1.5, T1('j3')) + 2.75 * span(T0('j4') + 0.4, T1('j4') - 1.4) + 4 * span(T0('j5') + 0.4, T1('j5') - 1.4), 0, 7);
BE.j1 = { in() { sky('storm', 1.2); hero().stage && hero().stage(4); inCar(true); ['salter', 'murray', 'victorianist'].forEach(i => face(i, 'worried')); const P = who('r2'), V = car('r2', 'r2'); if (P && V) { P.show(true); P.sit(V, 0); P.face('angry'); used.add('r2'); } M('hud').headline && hud.headline('ELIZA MAKES LANDFALL, ASKS HOW THAT MAKES YOU FEEL'); SSM.game.scrutiny = 1; fx('siren'); },
  up(k) { [0.12, 0.31, 0.55, 0.62, 0.85].forEach((q, i) => at('bolt' + i, k > q, () => { if (!A.seeking && M('sky').lightning) SSM.sky.lightning(); fx('thunder'); })); SHAKE = Math.max(SHAKE, 0.05); },
  cam: cuts([[0, ride(hero, [[2.6, 1.0, 6.5], [1.6, 1.2, 5.4]], [0, 1.6, -8], 58, 0.12)], [0.3, ride(hero, [[0.02, 1.62, -1.0], [0.02, 1.6, -0.85]], [0, 1.3, 8], 68, 0.05)], [0.55, ride(() => cars.r2 || hero(), [[-0.95, 1.6, 3.2], [-0.55, 1.5, 2.5]], [0.25, 1.3, 0], 40, 0.06)], [0.78, ride(hero, [[-0.32, 1.42, 1.78], [-0.26, 1.42, 1.70]], [-0.10, 1.42, 0], 52, 0.05)] /* between the big arrow on the bonnet and the windscreen, with the mirror between the two faces */]) };
BE.j2 = { in() { sky('storm', 0.1); inCar(true); }, up(k) { hud.fade(smooth(span(0.72, 0.97, k)), '#04070a'); at('hush', k > 0.55, () => { M('audio').silence && SSM.audio.silence(true); }); }, cam: ride(hero, [[-5.5, 1.5, 7.5], [-7, 4.5, 12]], [[0, 1.1, 0], [0, 2.2, -10]], 50, 0.06) };
const inEye = () => { sky('eye', 0.1); hero().stage && hero().stage(5); parked(348.5, -56.5, PI + 0.5); stand('salter', 344, -58.6, { x: 344, z: -80 }, 'idle', 'tired'); stand('murray', 342.2, -57.4, { x: 343, z: -80 }, 'idle', 'tired'); stand('victorianist', 351, -58.8, { x: 349, z: -80 }, 'idle', 'neutral'); stand('senior', 339.6, -57, { x: 344, z: -62 }, 'idle', 'worried'); stand('firstyear', 338, -59.4, { x: 343, z: -58 }, 'idle', 'worried'); SSM.game.scrutiny = 0.2; };
BE.j3 = { in() { inEye(); }, up(k) { hud.fade(1 - smooth(span(0, 0.35, k)), '#04070a'); }, cam: move([345, 2.0, -44], [345, 3.2, -46], [345, 3, -70], [345, 11, -112], 56) /* the words and the people, with nobody sunk behind the caption */ };
BE.j4 = { cam: move([344, 2.2, -50], [342, 2.4, -51], [345, 6, -100], [340, 7, -100], 56) };
BE.j5 = { cam: move([342, 2.4, -51], [348, 2.8, -50], [340, 7, -100], [350, 8, -100], 56) };
BE.j6 = { in() { stand('murray', 341.7, -57.2, { x: 339.5, z: -46 }, 'idle', 'neutral'); /* a step away from salter, who stands behind */ }, cam: close('murray', 0.9, 2.3, 38) };
BE.j7 = { in() { hud.card(null); stand('firstyear', 338.6, -58.4, { x: 342, z: -55 }, 'idle', 'worried'); look('firstyear', 'murray'); SSM.hear('THE FIRST-YEAR', SSM.TALK.firstyear.q); }, cam: close('firstyear', -0.5, 1.7, 30, 0.06) };
BE.j8 = { in() { stand('murray', 341.4, -56, { x: 338.6, z: -58.4 }, 'idle', 'worried'); look('murray', 'firstyear'); if (who('senior')) who('senior').show(false); }, cam: cuts([[0, over('murray', 'firstyear')], [0.45, close('murray', 0.5, 1.7, 30, 0.06)]]) };
BE.j9 = { in() { stand('senior', 346.8, -54.4, { x: 344.4, z: -55.6 }, 'idle', 'worried'); look('senior', 'salter'); SSM.hear('THE CS SENIOR', SSM.TALK.senior.q); }, cam: close('senior', 0.5, 1.7, 30, 0.06) };
BE.j10 = { in() { stand('salter', 344.2, -55.8, { x: 346.8, z: -54.4 }, 'idle', 'worried'); look('salter', 'senior'); const P = who('senior'); if (P) { P.m.fidget = null; P.fidT = 99; } /* the camera is close behind the student, and a raised arm would hide the apology */ }, cam: over('salter', 'senior', 1.15, 0.62, 0.05, 24) };
BE.j11 = { cam: move([345, 2.4, -45], [345, 26, -36], [345, 3, -70], [345, 27, -140], 56, 62) };

/* ---------------------------------------------------------------- READ */
const PLAZA = pt(339, 262, 0);
SC.read = { in() { sky('dawn', 0.1); learn(6); life(0, 10); SSM.u.uPower.value = 0; SSM.game.scrutiny = 0; hero().stage && hero().stage(6); parked(PLAZA.x, PLAZA.z, PLAZA.ry); sets('cones').show(false); inCar(); }, up() { sets('butterfly').set(A.t < T0('d9') ? 0 : span(T0('d9'), T1('d9')), { car: hero() }); }, out() { SSM.u.uPower.value = 1; } };
BE.d1 = { in() { inCar(); face('salter', 'smile'); const b = sets('butterfly').spot; if (b && b.x != null) look('salter', b); }, cam: ride(hero, [[-1.1, 1.75, 5.4], [-0.66, 1.35, 2.3]], [[-0.3, 1.15, 0.4], [-0.50, 1.17, 0.757]], 32, 0.006) };
BE.d2 = { cam: ride(hero, [[-0.20, 1.41, 2.06], [-0.24, 1.40, 1.95]], [-0.20, 1.24, 0.1], 37, 0.004) }; /* from the middle, so that the mirror and the permit hang between the two faces, and low, so that the frame does not cut murray's hair */
const morning = () => { stand('salter', 336.4, 265.6, { x: 339, z: 264 }, 'idle', 'neutral'); stand('murray', 341.6, 265.8, { x: 339, z: 264 }, 'idle', 'neutral'); };
/* a close-up with the speaker on the left, so that a card fits on the right */
const aside = (id, side = 0.5, dist = 2.3, f = 38, shift = 0.1) => (k) => { const h = headOf(id), P = who(id), o = { x: h[0], y: h[1], z: h[2], ry: P ? P.ry : 0 }; return { p: rel(o, side, 0.02, lerp(dist, dist * 0.92, k)), l: rel(o, -shift, -0.08, 0), f, h: 0.012 }; };
BE.d3 = { in() { morning(); stand('salter', 336.4, 265.6, { x: 340, z: 269 }, 'talk', 'neutral'); }, cam: aside('salter') };
BE.d5 = { in() { morning(); stand('murray', 341.6, 265.8, { x: 346, z: 269.5 }, 'talk', 'neutral'); }, cam: aside('murray', 0.3) };
BE.d6 = { in() { stand('grad', 344, 267, { x: 348.5, z: 269 }, 'talk', 'tired'); look('murray', 'grad'); SSM.hear('THE GRAD STUDENT', SSM.TALK.grad.q); }, cam: close('grad', 0.6, 1.9) };
BE.d7 = { in() { stand('salter', 336.4, 265.6, { x: 334, z: 272 }, 'talk', 'neutral'); }, cam: move([335.9, 1.65, 268.9], [336.1, 1.62, 268.4], [337.0, 1.5, 265], [336.9, 1.5, 265], 46, 42) };
BE.d8 = { in() { cones('d8'); }, up(k) { conesUp('d8', k); }, cam: conesCam('d8', 2.2) };
BE.d9 = { in() { stand('victorianist', 335.0, 269.1, { x: 337.6, z: 268.4 }, 'talk', 'smile'); }, up() { conesUp('d8', 1); }, cam: move([337.6, 1.6, 268.3], [337.4, 1.6, 268.4], [331, 2.0, 268.4], [331, 2.0, 268.4], 50, 48) };

/* ---------------------------------------------------------------- THE ROOM */
const stage = () => M('placesB').stage || { x: 345, y: 1, z: 306, ry: PI };
/* The big screen on the stage keeps the only score there is. */
const scoreboard = () => { const big = M('placesB').stageScreen, n = SSM.game.heard.length; if (big && big.draw) big.draw((c, w, h) => { c.fillStyle = '#17172a'; c.fillRect(0, 0, w, h); c.textBaseline = 'middle'; [['QUESTIONS HEARD', n, '#ffd23f'], ['QUESTIONS SETTLED', 0, '#fff4dc']].forEach(([t, v, col], j) => { const y = h * (0.3 + 0.4 * j); c.fillStyle = col; c.textAlign = 'left'; c.font = (h * 0.2) + 'px Anton'; c.fillText(t, w * 0.06, y); c.textAlign = 'right'; c.font = (h * 0.32) + 'px Anton'; c.fillText(String(v), w * 0.94, y); }); }, 'score' + n); };
SC.room = { up() { scoreboard(); }, in() { sky('dawn', 0.5); learn(6); life(0, 0); /* nobody strolls behind the stage during the last words */ SSM.u.uPower.value = 1; hero().stage && hero().stage(6); parked(PLAZA.x, PLAZA.z, PLAZA.ry); sets('cones').show(false); sets('audience').set(1); const s = stage(), at2 = (r, f) => { const q = rel(s, r, 0, f); return [q[0], q[2]]; }; const out = { x: s.x + Math.sin(s.ry) * 20, z: s.z + Math.cos(s.ry) * 20 };
    stand('salter', ...at2(-1.4, 0.8), out, 'idle', 'neutral', s.y); stand('murray', ...at2(1.4, 0.8), out, 'idle', 'neutral', s.y); stand('victorianist', ...at2(4.2, 0), out, 'idle', 'neutral', s.y); ['senior', 'firstyear', 'labor', 'grad', 'librarian', 'poet', 'comp', 'toolmaker'].forEach((id, i) => stand(id, ...at2(-7.5 + (i % 2) * 15 + (i < 4 ? 0 : i % 2 ? 1.4 : -1.4), 7 + (i >> 1) * 1.5), s, 'idle', 'neutral')); }, out() { sets('audience').set(0); } };
const out20 = (r, up, f) => rel(stage(), r, up, f);
BE.e1 = { in() { fx('applause', { vol: 0.5 }); anim('salter', 'talk'); }, /* from a little above, so that the dark edge of the big screen is not on their heads; then the whole board, with its words */
  cam: cuts([[0, (k) => ({ p: mix3(out20(1.6, 2.6, 4.9), out20(1.5, 2.6, 4.7), k), l: out20(0.15, 1.25, 0.8), f: 34, h: 0.01 })], [0.42, (k) => ({ p: mix3(out20(-5.8, 3.8, 17.5), out20(-7, 4.2, 20), smooth(k)), l: out20(0.4, 3.35, 0), f: 48, h: 0.01 })]]) };
BE.e2 = { in() { SSM.ROOM_QUESTIONS.forEach(r => SSM.hear(r.who, r.q)); anim('murray', 'talk'); }, cam: (k) => ({ p: mix3(out20(9, 5.5, 18), out20(7, 6.5, 19), k), l: out20(0, 4, -3), f: 44, h: 0.01 }) };
BE.e3 = { in() { hud.card(null); anim('murray', 'talk'); }, cam: close('murray', 0.6, 2.2, 34, 0.12, 0.55) };
BE.e4 = { in() { anim('victorianist', 'talk'); face('victorianist', 'skeptic'); SSM.hear('THE VICTORIANIST', SSM.TALK.victorianist.q); }, cam: close('victorianist', -1.0, 1.7, 34, 0.12, 0.42) };
BE.e5 = { in() { anim('salter', 'talk'); }, cam: cuts([[0, close('salter', -0.5, 2.2, 34, 0.12, 0.55)], [0.26, move([344.6, 2.95, 313.4], [345.4, 2.95, 312.8], [345, 1.7, 300], [345, 1.7, 300], 46)], [0.62, ride(hero, [[-0.36, 1.61, -0.36], [-0.36, 1.61, -0.31]], [-0.32, 0.80, 1.4], 88, 0.004)] /* the wheel and the stage, from in front of the string of flags on the roll bar */]) };

/* What plays under each chapter. */
const MUSIC = { open: 'citrus', type: 'citrus', click: 'swamp', paste: 'synergy', launch: 'public', approve: 'citrus', orchestrate: 'synergy', forecast: 'public', judge: 'storm', read: 'public', room: 'citrus' };

/* ================================================================ THE CLOCK */
let SHAKE = 0, scene = null, beat = null, seed = 0, hush = false; const cam = { p: new THREE.Vector3(), l: new THREE.Vector3(), q: new THREE.Vector3() };
const noise = (t, n) => Math.sin(t * 1.7 + n * 2.1) * 0.5 + Math.sin(t * 2.9 + n * 5.3) * 0.3 + Math.sin(t * 5.3 + n) * 0.2;

const enterScene = (s) => { if (scene && scene !== s) { const o = SC[scene.id]; if (o && o.out) SSM.safe('auto.' + scene.id + '.out', () => o.out()); } scene = s; SSM.game.scrutiny = 0; once.clear();
  /* Nobody from the last chapter is left standing in the road. */
  for (const id of used) { const P = who(id); if (P) { P.stop(); P.show(false); } } used.clear(); for (const k in cars) if (cars[k].show) cars[k].show(false);
  SSM.game.state = Math.max(0, s.state); SSM.safe('auto.' + s.id + '.in', () => SC[s.id].in()); hud.state(s.state, SSM.STATES.map((x, i) => i < s.state)); hud.objective(s.name); if (M('audio').station) SSM.audio.station(MUSIC[s.id]);
  if (s.i && !A.seeking) hud.title({ kicker: s.state >= 0 && scenes.findIndex(q => q.state === s.state) === s.i ? 'STATE ' + (s.state + 1) + ' OF 7' : 'MEANWHILE', big: s.name, small: s.state >= 0 && scenes.findIndex(q => q.state === s.state) === s.i ? (SSM.STATES[s.state].sub || '') : '' }, 2.6); };

/* What the hands do in the beats that need it. The quiet ones have open hands and no fidgets beside them. Fingers that make quotation marks are for the one line that is about the wording of a label. */
const CALM = ['open', 'offer', 'heart'], HANDS = { a4: ['half', 'palm'], /* well above the handlebar; the other hand steers */ f3: CALM, j7: ['small', 'offer'], j8: ['open', 'up', 'offer'], j9: ['offer', 'small'], j10: ['offer', 'small', 'heart', 'offer'], d5: ['offer', 'quotes', 'small', 'open'], e1: ['open', 'offer'], e3: ['offer', 'heart', 'open'], e4: ['offer'], e5: ['open', 'offer'] };
const enterBeat = (i) => { if (who('salter')) who('salter').hold(null); const b = beats[i]; if (beat && beat.vote && beat !== b) settle(beat); if (b.s !== scene) enterScene(b.s); beat = b; A.i = i; const e = BE[b.id]; if (!b.card) hud.card(null); hud.choice(null);
  if (e && e.in) SSM.safe('auto.' + b.id + '.in', () => e.in());
  if (b.vote) { if (!A.seeking || i === A.goal || SSM.game.votes[b.vote] === undefined) { delete SSM.game.votes[b.vote]; count(b.vote, null); } hud.choice({ title: b.card.title || '', sub: b.card.sub || '', options: b.card.options.map(o => ({ label: o })), secs: Math.max(2, b.dur - 0.4), onPick: (n) => A.pick(n) }); if (b.card.k === 'photo') hud.card(b.card); }
  else if (b.card) hud.card(resolveCard(b.card));
  for (const id in SSM.CAST) { const P = who(id); if (P && P.talk) P.talk(false); } if (b.who && who(b.who)) who(b.who).talk(true, HANDS[b.id]); M('people').still = !!HANDS[b.id]; speaking = true;
  const line = typeof b.say === 'function' ? b.say() : b.say, c = SSM.CAST[b.who]; hud.caption(line ? { who: c ? c.short || c.name : '', text: line, color: c ? c.color : '#fff' } : null); A.line = line; SSM.emit('beat', { i, b, line }); };
let speaking = false;
const resolveCard = (c) => { const o = typeof c === 'function' ? c() : c; return o.k === 'unseen' ? Object.assign({ items: SSM.UNSEEN }, o) : o; };
/* When a vote closes with no answer, the default runs, and the game says so. */
const settle = (b) => { const g = SSM.game; if (g.votes[b.vote] === undefined) { g.votes[b.vote] = 0; const guess = b.card.k === 'photo'; if (!guess) count(b.vote, 'defaulted'); if (!A.seeking) hud.toast(guess ? 'NOBODY GUESSED.' : 'NOBODY ANSWERED. THE DEFAULT RAN.', { kind: 'default' }); } };
/* What the credits add up, one entry for each question, so that going back never counts anything twice. */
const counted = new Map(); const count = (key, kind) => { const g = SSM.game, was = counted.get(key); if (was) g[was]--; if (kind) { g[kind]++; counted.set(key, kind); } else counted.delete(key); };
A.pick = (n) => { if (!beat || !beat.vote || SSM.game.votes[beat.vote]) return; const g = SSM.game; g.votes[beat.vote] = n; count(beat.vote, beat.card.k === 'vote' ? [null, 'approved', 'read', 'refused'][n] : null); fx(n === 3 ? 'stamp' : 'pick'); const o = beat.card.options[n - 1]; hud.toast('THE ROOM SAYS: ' + o, { kind: n === 3 ? 'refuse' : 'approve' }); if (beat.card.k !== 'photo') hud.choice(null); SSM.emit('vote', { id: beat.vote, n, label: o }); };

/* Jump to any moment. The chapter is set up from its start, then each beat in turn, without sound. */
A.seek = (t) => { t = clamp(t, 0, TALK - 0.01); A.seeking = true; let i = beats.findIndex(b => t < b.t1); if (i < 0) i = beats.length - 1; const s = beats[i].s; A.goal = i; beat = null; A.done = false; SSM.slow = 1; hud.fade(0);
  if (scene) { const o = SC[scene.id]; if (o && o.out) SSM.safe('seek.out', () => o.out()); } scene = null; for (let j = s.first; j <= i; j++) { A.t = j === i ? t : beats[j].t1 - 0.02; enterBeat(j); frameOf(beats[j], 0); } if (M('sky').snap) SSM.sky.snap(); A.seeking = false; A.t = t; };
const frameOf = (b, dt) => { const k = clamp((A.t - b.t0) / b.dur), sc = SC[b.sc], e = BE[b.id]; if (sc.up) SSM.safe('auto.' + b.sc + '.up', () => sc.up(A.t - b.s.t0, dt)); if (e && e.up) SSM.safe('auto.' + b.id + '.up', () => e.up(k, A.t - b.t0, dt)); };

/* What it costs, counted in the corner. Invented numbers for an invented bill: it only ever goes up. */
const billAt = (t) => { const a = T0('p1'), b = T0('a1'), c = T0('r1'), d = T0('j2'); return t < a ? 0 : t < b ? (t - a) * 0.02 : t < c ? (b - a) * 0.02 + (t - b) * 0.11 : (b - a) * 0.02 + (c - b) * 0.11 + (Math.min(t, d) - c) * 0.9; };

A.start = (from = 0) => { A.on = true; A.held = false; A.done = false; A.rate = 1; if (SSM.mode !== 'auto') SSM.setMode('auto'); /* first, so that a player's own game is put aside before the counts go back to nothing */ if (from === 0) { counted.clear(); Object.assign(SSM.game, { votes: {}, approved: 0, read: 0, refused: 0, defaulted: 0, bill: 0, scrutiny: 0, heard: [], done: {} }); } A.began = SSM.wall; if (hero().lights) hero().lights(null); SSM.emit('hold', false); hud.mode('auto'); hud.letterbox(1); A.seek(from); };
A.hold = (v) => { if (A.done) return; A.held = v == null ? !A.held : v; hud.toast(A.held ? 'HOLD. The clock is waiting.' : 'GO', { kind: 'hold' }); SSM.emit('hold', A.held); };
A.go = (d) => { const i = clamp(A.i + d, 0, beats.length - 1); if (d < 0 && A.t - beats[A.i].t0 > 2.5) return A.seek(beats[A.i].t0 + 0.01); if (d > 0 && i === A.i) return finish(); d === 1 && beats[i].s === scene ? (A.t = beats[i].t0 + 0.01) : A.seek(beats[i].t0 + 0.01); };
A.chapter = (i) => i >= scenes.length ? finish() : A.seek(scenes[clamp(i, 0, scenes.length - 1)].t0 + 0.01);
A.chapterNow = () => scene ? scene.i : 0;
/* Someone touched the controls: hand over the car, here and now. */
A.takeWheel = () => { if (!A.on) return; A.left = A.t; stop(); SSM.setMode('play', { from: 'auto', x: hero().x, z: hero().z }); };
A.resume = () => { const t = A.left || 0, v = Object.assign({}, SSM.game.votes); A.start(t || 0.001); const b = beats[A.i]; if (b.vote && v[b.vote]) A.pick(v[b.vote]); /* going back into a vote asks again, unless the room has answered */ };
const stop = () => { A.on = false; M('people').still = false; if (who('salter')) who('salter').hold(null); SSM.slow = 1; if (scene && SC[scene.id].out) SSM.safe('auto.stop', () => SC[scene.id].out()); if (beat && beat.vote) hud.choice(null); hud.card(null); hud.caption(null); hud.letterbox(0); hud.fade(0); hud.clock(null); if (SSM.post) SSM.post.blur = 0; SSM.u.uPower.value = 1; if (M('audio').silence) SSM.audio.silence(false); scene = null; beat = null; for (const id of used) { const P = who(id); if (P) { P.stop(); P.show(false); } } used.clear(); for (const k in cars) if (cars[k].show) cars[k].show(false); };
A.stop = stop;
/* the last card counts only what the room itself said, or did not say */
const finish = () => { if (A.done) return; A.done = true; A.t = TALK; const g = SSM.game, said = [0, 0, 0, 0]; for (const id of ['upload', 'route']) if (g.votes[id] != null) said[g.votes[id]]++; if (g.votes.butterfly === 3) said[3]++; hud.caption(null); hud.choice(null); hud.clock(null); SSM.emit('finished');
  hud.card({ k: 'credits', lines: ['THANK YOU', 'Anastasia Salter and John Murray', '', 'This room: approved ' + said[1] + ', read first ' + said[2] + ', refused ' + said[3] + ', let the default run ' + said[0] + '.', 'Questions heard: ' + g.heard.length + '. Questions settled: 0.', ''].concat(SSM.CREDITS || [], ['Apart from the two of us, everyone here is invented. So is the bill. The quotations are real.']), foot: SSM.tell('Press W, A, S or D to take the wheel.', 'Tap TAKE THE WHEEL to go on by yourself.') }); };

const drawCam = (dt) => { if (!beat) return; const e = BE[beat.id], k = clamp((A.t - beat.t0) / beat.dur); let s = e && e.cam ? SSM.safe('auto.' + beat.id + '.cam', () => e.cam(k, A.t - beat.t0)) : null; if (!s) s = orbit(hero, 9, 3, 0.4, 0.8)(k);
  const c = SSM.camera, t = SSM.wall, h = (s.h || 0) + SHAKE; if (A.held) { seed += dt; } else seed = Math.max(0, seed - dt * 2); const sway = Math.sin(seed * 0.25) * 0.05; cam.p.set(...s.p); cam.l.set(...s.l); if (sway) cam.p.sub(cam.l).applyAxisAngle(UP, sway).add(cam.l);
  cam.p.x += noise(t, 1) * h; cam.p.y += noise(t, 2) * h; cam.p.z += noise(t, 3) * h; const g = SSM.groundY(cam.p.x, cam.p.z, cam.p.y) + 0.35; if (cam.p.y < g) cam.p.y = g; c.position.copy(cam.p); c.lookAt(cam.l); if (Math.abs(c.fov - s.f) > 0.01) { c.fov = s.f; c.updateProjectionMatrix(); }
  /* Shadows follow what the camera is looking at, and stay sharp in close-ups. */
  cam.q.copy(cam.l).sub(cam.p); const d = cam.q.length(); if (d > 60) cam.q.multiplyScalar(60 / d); SSM.focus.copy(cam.p).add(cam.q); SHAKE *= Math.exp(-dt * 4); };
const UP = new THREE.Vector3(0, 1, 0);

SSM.module({ name: 'auto', order: 85, label: 'Writing the director\u2019s notes', api: A, build() { bigCone(0); }, update(d, time, dt) {
  if (!A.on || SSM.mode !== 'auto') return; A.rate = clamp(A.rate + (A.held ? -1 : 1) * dt / 0.9, 0, 1);
  if (!A.done) { A.t = Math.min(TALK, A.t + dt * smooth(A.rate)); if (A.t >= TALK) { if (beat && beat.vote) settle(beat); finish(); } }
  const i = A.i; if (!A.done && beat && A.t >= beat.t1 && i < beats.length - 1) enterBeat(i + 1); if (!beat) return;
  if (!A.done) { if (A.t < T0('t3') && A.t > T0('t1')) { /* the slow walk sets its own speed */ } else if (scene.id !== 'approve') SSM.slow = 1; frameOf(beat, dt); }
  if (speaking && A.t > beat.t0 + beat.talkFor) { speaking = false; if (who(beat.who)) who(beat.who).talk(false); }
  if (M('audio').duck && hush !== speaking) { hush = speaking; SSM.audio.duck(speaking && !!beat.n); }
  keepPlace(); SSM.game.bill = billAt(A.t); hud.clock(A.done ? null : TALK - A.t); drawCam(dt); } });

SSM.on('menu', (m) => { if (m.pick === 'auto') A.start(0); if (m.pick === 'chapter') { const s = scenes.find(q => q.state === m.i); A.start(s ? s.t0 + 0.01 : 0); } if (m.pick === 'resume') A.resume(); });
SSM.on('key', (e) => { if (SSM.mode !== 'auto' || !A.on || e.repeat) return; const c = e.code;
  if (c === 'Space') A.hold(); else if (c === 'ArrowRight' || c === 'PageDown') e.shiftKey ? A.chapter(A.chapterNow() + 1) : A.go(1); else if (c === 'ArrowLeft' || c === 'PageUp') e.shiftKey ? A.chapter(A.chapterNow() - (A.t - scene.t0 > 4 ? 0 : 1)) : A.go(-1);
  else if (/^(Digit|Numpad)[123]$/.test(c)) A.pick(+c.slice(-1));
  else if (c === 'F5' && !A.done) { if (e.preventDefault) e.preventDefault(); /* some clickers send this for "start the show" */ } else if (/^Bracket/.test(c)) hud.toast('SOUND ' + SSM.audio.volume(c === 'BracketRight' ? 1 : -1) + ' OF 10'); else if (c === 'KeyM' && e.shiftKey) hud.toast(SSM.audio.mute() ? 'SOUND OFF' : 'SOUND ON');
  else if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyT'].includes(c) && !e.shiftKey) A.takeWheel(); });
/* If the page is reloaded in the middle, remember the place, and the room's answers, for a quarter of an hour. */
let kept = -1; SSM.on('vote', () => { kept = -1; }); /* save an answer at once, even while the clock is held */ const keepPlace = () => { const s = Math.floor(A.t); if (s === kept || SSM.presenter && SSM.presenter.alone) return; kept = s; SSM.store.set('place', A.done ? null : { t: A.t, votes: SSM.game.votes, at: Date.now() }); };
{ const was = SSM.store.get('place', null); if (was && was.t > 5 && Date.now() - was.at < 9e5 && Date.now() >= was.at) { A.left = was.t; Object.assign(SSM.game.votes, was.votes); } }
SSM.on('ready', () => { const p = SSM.params; if (p.has('auto') && !SSM.wasLost /* or the room's answers would be lost */) A.start(+p.get('auto') || 0); });
})();
