/* missions-a.js: the first four states of the machine, as things you do.

   0 TYPE     START THE CAR;            the car only takes typed commands, and it wants a semicolon
   1 CLICK    WHATEVER IS ON THE MENU   a lunch rush at Toolbox Row, where everything is close enough
   2 PASTE    ONE WET PAGE              round and round the drive-thru with an error message
   3 APPROVE  SEVEN SMALL QUESTIONS     the car drives itself and asks permission, faster and faster

   How to read this file. Each mission is a short script (an async function: say this,
   wait, ask that) plus an `update` that runs every frame. The "stage manager" just below
   does the waiting, talking and asking, and everything it started stops by itself when
   the mission is left. Every mission can be finished, refused, or walked away from.

   DRAFT LINES. The dialogue here was written for this file and is for the presenters to
   rewrite, except the lines taken from story.js (SSM.TALK), which are drafts there too.
   None of it is a quotation from a real person. */
'use strict';
(() => {
const { clamp, lerp, smooth, rng } = SSM, PI = Math.PI, C = SSM.C, L = SSM.layout, S = L.sites, W = SSM.play, inp = SSM.input;
if (!W || !SSM.mission) return;
const me = W.player, STATE = SSM.STATES;

/* ================================================================ THE STAGE MANAGER */
/* Other files may be missing or half built, so every call to them is guarded. */
const M = (n) => SSM[n] || {};
const hud = new Proxy({}, { get: (o, k) => (...a) => { const h = SSM.hud; return h && h[k] ? SSM.safe('hud.' + k, () => h[k](...a)) : undefined; } });
const fx = (n, o) => { if (M('audio').fx) SSM.safe('fx', () => SSM.audio.fx(n, o || {})); };
const NONE = new Proxy({}, { get: () => () => {} });
const sets = (n) => (SSM.sets && SSM.sets[n]) || NONE;
const cast = (id) => M('people').cast && M('people').cast[id];
const hero = () => M('vehicles').hero;
const mate = () => W.lead === 'salter' ? 'murray' : 'salter';
const hush = (v) => { if (M('audio').silence) SSM.safe('silence', () => SSM.audio.silence(v)); };
const radio = (id) => { if (M('audio').station) SSM.safe('station', () => SSM.audio.station(id)); };
const toward = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
/* A point beside something: metres to its right, up, and ahead of it. */
const rel = (o, right, up, ahead) => { const s = Math.sin(o.ry), c = Math.cos(o.ry); return [o.x + s * ahead - c * right, (o.y || 0) + up, o.z + c * ahead + s * right]; };
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const headOf = (id) => { const P = typeof id === 'string' ? cast(id) : id; if (!P || !P.head) return [me.x, me.y + 1.6, me.z]; const v = P.head(); return [v.x, v.y, v.z]; };
const readFor = (text) => Math.max(1.7, text.split(/\s+/).length / 2.7 + 0.8);

/* Extra vehicles used by these missions. Made once, hidden between uses. */
const cars = {}; const car = (id, type, o) => { if (!cars[id] && M('vehicles').spawn) cars[id] = SSM.safe('spawn ' + type, () => SSM.vehicles.spawn(type, Object.assign({ x: 0, z: -900, ry: 0 }, o))); if (cars[id] && cars[id].show) cars[id].show(true); return cars[id]; };
const parkAway = (id) => { const V = cars[id]; if (!V) return; if (V.show) V.show(false); if (V.place) V.place(600, 440, 0, { y: -30 }); };

/* People borrowed for a scene go back to where they live once you have moved on. */
const leaving = new Set();
const goHome = (id) => { const P = cast(id), h = (SSM.HANGOUTS || {})[id]; if (!P || !h) return; const V = hero(), i = { victorianist: 2, senior: 3 }[id]; P.stop(); P.show(true); P.face('neutral'); P.look(null); if (P.hold) P.hold(SSM.CAST[id].hold || null);
  if (SSM.game.riders && SSM.game.riders[id] && V) { if (me.V === V) P.sit(V, i); else P.show(false); return; }
  const r = SSM.solid.resolve(h[0], 0, h[1], 0.5); P.stand(r.x, r.z, Math.atan2(S.pond.x - r.x, S.pond.z - r.z)); P.anim('idle'); };
const sendHome = () => { if (W.active || !leaving.size) return; for (const id of leaving) { const P = cast(id); if (!P) { leaving.delete(id); continue; } if (Math.hypot(P.x - me.x, P.z - me.z) > 46 || (SSM.game.riders && SSM.game.riders[id])) { goHome(id); leaving.delete(id); } } };

const stage = (m) => {
  const K = { m, t: 0, list: [], q: null, borrowed: new Set(), on: true };
  /* wait(seconds) and until(test) follow the mission's own clock, so they pause with it and die with it. */
  K.wait = (s) => new Promise(r => { if (K.on) K.list.push({ at: K.t + s, r }); });
  K.until = (fn, max = 1e9) => new Promise(r => { if (K.on) K.list.push({ at: K.t + max, fn, r }); });
  K.run = (fn) => { Promise.resolve().then(fn).catch(e => { SSM.issues.push('missions-a ' + m.def.id + ': ' + (e && e.message)); console.error(e); }); };
  K.say = (id, text, secs) => { const t = secs || readFor(text); K.said = text; if (SSM.CAST[id]) W.say(id, text, t); else { hud.caption({ who: id, text, color: K.voice || STATE[m.def.state].color }); K.clear = K.t + t; } return K.wait(t + 0.15); };
  /* A question with up to three answers. Resolves to 1, 2 or 3, or to 0 if the time runs out. */
  K.ask = (o) => new Promise(r => { if (!K.on) return; K.q = { o, r, age: 0, left: o.secs || null }; const mine = K.q; hud.choice({ title: o.title || '', sub: o.sub || '', options: o.options.map(x => typeof x === 'string' ? { label: x } : x), secs: o.secs || null, onPick: (n) => { if (K.q === mine) K.pick(n); } }); });
  K.pick = (n) => { const q = K.q; if (!q || !K.on || !(n >= 0 && n <= q.o.options.length)) return false; K.q = null; hud.choice(null); if (n) fx('pick'); q.r(n); return true; };
  K.shut = () => { if (K.q) { K.q = null; hud.choice(null); } };
  /* Put someone on their feet, looking at a point. */
  K.put = (id, x, z, at, anim = 'idle', face = 'neutral') => { const P = cast(id); if (!P) return null; K.borrowed.add(id); leaving.delete(id); P.stop(); P.show(true); P.stand(x, z, typeof at === 'number' ? at : toward({ x, z }, at)); P.anim(anim); P.face(face); P.look(null); return P; };
  /* Walk there. If they get stuck on something, they simply arrive. */
  K.go = (id, x, z, o = {}) => { const P = typeof id === 'string' ? cast(id) : id; if (!P || !P.walkTo) return K.wait(0.1); const d = Math.hypot(P.x - x, P.z - z), sp = o.speed || 1.9; let there = false; P.walkTo(x, z, { speed: sp, run: sp > 3.5, ry: o.ry, onDone: () => { there = true; } }); return K.until(() => there || Math.hypot(P.x - x, P.z - z) < 0.3, d / sp * 1.3 + 1.2).then(() => { if (Math.hypot(P.x - x, P.z - z) > 0.6) { P.stop(); P.place(x, z, o.ry == null ? P.ry : o.ry); } P.anim('idle'); }); };
  K.sit = (id, V, i, anim = 'sit') => { const P = cast(id); if (!P || !V) return; K.borrowed.add(id); leaving.delete(id); P.stop(); P.show(true); P.sit(V, i); if (anim !== 'sit') P.anim(anim); P.face('neutral'); P.look(null); };
  K.face = (id, f) => { const P = cast(id); if (P) P.face(f); };
  K.anim = (id, a) => { const P = cast(id); if (P) P.anim(a); };
  K.look = (id, at) => { const P = cast(id); if (P) P.look(typeof at === 'string' ? cast(at) : at); };
  K.tick = (dt) => { K.t += dt; if (K.clear && K.t > K.clear) { K.clear = 0; hud.caption(null); } if (K.q) { const q = K.q; if (q.age++ > 0) { for (let i = 0; i < 3; i++) if (inp.pressed(['one', 'two', 'three'][i]) && K.pick(i + 1)) break; } if (K.q === q && q.left != null) { q.left -= dt; if (q.left <= 0) { K.q = null; hud.choice(null); q.r(0); } } }
    for (let i = 0; i < K.list.length; i++) { const w = K.list[i]; if (K.t >= w.at || (w.fn && w.fn())) { K.list.splice(i--, 1); w.r(); } } };
  K.end = () => { K.on = false; K.list.length = 0; K.shut(); hud.caption(null); for (const id of K.borrowed) { const P = cast(id); if (P && P.talk) P.talk(false); leaving.add(id); } W.autoDrive = false; W.pose = false; W.noBuddy = false; SSM.slow = 1; };
  return K;
};
/* Leaving is always allowed: wander far enough from the scene and it lets you go. */
const strayed = (m, K, x, z, r, text) => { if (Math.hypot(me.x - x, me.z - z) < r) { K.far = 0; return false; } K.far = (K.far || 0) + 1; if (K.far < 3) return false; m.stop('left'); hud.toast(text || 'YOU LEFT. IT WILL KEEP.', { kind: 'hint' }); return true; };
/* Close-ups, in the same form play.js and auto.js use. */
const close = (id, side = 0.7, dist = 2.0, f = 34) => () => { const P = cast(id), h = headOf(id), o = { x: h[0], y: h[1], z: h[2], ry: P ? P.ry : 0 }; return { p: rel(o, side, 0.03, dist), l: [h[0], h[1] - 0.1, h[2]], f, h: 0.012 }; };

/* Things built for these missions. Hidden unless you are playing, so the ten-minute version never sees them. */
const toy = {}; const make = (id, build, o = {}) => { const b = SSM.build('ma-' + id); build(b); const g = b.done(o.parent === undefined ? SSM.scene : o.parent, { static: false }); g.visible = false; toy[id] = g; return g; };
const pose = (id, x, y, z, ry = 0) => { const g = toy[id]; if (g) { g.position.set(x, y, z); g.rotation.set(0, ry, 0); g.visible = true; } return g; };
const css = document.createElement('style'); document.head.appendChild(css);
const el = (cls, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; d.style.display = 'none'; document.body.appendChild(d); return d; };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const builds = [], ticks = [];

/* ================================================================ 0. TYPE: START THE CAR;
   A command line that drives a car. The language is small and it really works: numbers,
   turns, several commands on one line, and little programs (10 FORWARD 5, 20 HORN, 30 GOTO 10, RUN).
   It never guesses what you meant. That is the joke and also the point. */
css.textContent += `
.ma-car { position: fixed; left: 2.4vw; bottom: 17vh; width: min(40vw, 640px); z-index: 30; color: #fff4dc; background: rgba(23,23,42,.93); border-radius: 18px; box-shadow: 0 18px 50px rgba(0,0,0,.42); font: 500 clamp(14px, 1.32vw, 25px)/1.42 'IBM Plex Mono', monospace; overflow: hidden; }
.ma-car .hd { display: flex; justify-content: space-between; align-items: baseline; padding: .55em .95em .45em; background: #7fe08a; color: #17172a; font: 900 1.12em/1 'Barlow Condensed', sans-serif; letter-spacing: .04em; } .ma-car .hd i { font: 700 .78em 'Barlow Condensed', sans-serif; font-style: normal; }
.ma-car .log { padding: .6em .95em .1em; height: 12.6em; overflow: hidden; display: flex; flex-direction: column; justify-content: flex-end; } .ma-car .log div { overflow-wrap: anywhere; } .ma-car .log .you { color: #7fe08a; } .ma-car .log .err { color: #ffb0a0; } .ma-car .log .booth { color: #ffd23f; } .ma-car .log .old { opacity: .62; }
.ma-car label { display: flex; gap: .5em; padding: .25em .95em .7em; color: #7fe08a; } .ma-car input { flex: 1; min-width: 0; background: none; border: 0; outline: 0; color: #fff; font: inherit; caret-color: #7fe08a; padding: 0; text-transform: uppercase; } .ma-car input::placeholder { color: rgba(255,244,220,.42); text-transform: none; }
.ma-car .ft { padding: .5em 1.25em .6em; background: rgba(255,244,220,.09); font: 600 .74em Barlow, sans-serif; color: #dcd4c0; } .ma-car .ft b { color: #fff4dc; }
`;
const box = el('ma-car', '<div class="hd"><span>THE CAR</span><i></i></div><div class="log" aria-live="polite"></div><label><span>&gt;</span><input type="text" spellcheck="false" autocomplete="off" autocapitalize="characters" aria-label="Type a command to the car"></label><div class="ft"><b>ENTER</b> sends. <b>HELP</b> helps. <b>REFUSE</b> always works. <b>ESC</b> puts the keyboard down.</div>');
const line = box.querySelector('input'), log = box.querySelector('.log'), trim = box.querySelector('.hd i');
const T0 = { x: -288, z: -228, ry: PI / 2 }, ARM = { x: -271.5, z0: -225.0, z1: -231.3 }, BOOTH = { x: -272, z: -223.35 }, BOARD = { x: -272.6, z: -236.6 };
const PROGRAM = ['10 PRINT "PERMIT NUMBER?"', '20 INPUT P$', '30 IF P$ = "" THEN OPEN    : REM TEMPORARY (2009)', '40 IF P$ IS REAL THEN OPEN : REM DEFINE REAL', '50 PRINT "NO" : GOTO 10'];
let gateUp = 1, gateWant = 1, boothFace = null, armSolid = null, governance = null;

/* ---------- the gate at Lot D ---------- */
builds.push(() => {
  make('gate', (b) => { const g = C.gator, cr = '#fff1d6';
    /* the booth: one rounded box that has been painted by committee */
    b.push(BOOTH.x, 0, BOOTH.z, 0); b.rbox(0, 0, 0, 2.1, 0.2, 2.1, 0.06, C.concrete); b.rbox(0, 0.2, 0, 1.7, 1.0, 1.7, 0.14, C.orange, { mat: 'gloss', top: C.tangerine }); b.rbox(0, 1.16, 0, 1.58, 1.0, 1.58, 0.1, '#23303a', { mat: 'glass' }); for (const s of [-1, 1]) for (const q of [-1, 1]) b.rbox(s * 0.77, 1.1, q * 0.77, 0.14, 1.15, 0.14, 0.05, cr); b.rbox(0, 2.2, 0, 2.3, 0.26, 2.3, 0.12, cr, { mat: 'gloss', ao: 1 }); b.rbox(0, 2.44, 0, 1.5, 0.14, 1.5, 0.06, C.teal, { mat: 'gloss', ao: 1 }); b.cyl(0, 2.56, 0, 0.13, 0.16, 0.16, '#24262d', { seg: 14 }); b.sphere(0, 2.78, 0, 0.15, C.lemon, { mat: 'lamp', seg: 14 }); b.rbox(-0.9, 1.02, 0, 0.36, 0.07, 1.2, 0.03, '#cfd5da', { mat: 'metal' }); b.cyl(-0.95, 1.09, 0.35, 0.06, 0.05, 0.13, C.red, { seg: 12, mat: 'gloss' }); b.rbox(-0.93, 1.09, -0.3, 0.2, 0.03, 0.28, 0.01, '#fffdf5', { ry: 0.3 }); b.pop();
    /* the post the arm turns on, and a rest for the far end */
    b.rbox(ARM.x, 0, ARM.z0 + 0.02, 0.46, 1.16, 0.5, 0.1, g, { mat: 'gloss' }); b.cyl(ARM.x, 1.1, ARM.z0, 0.13, 0.13, 0.16, C.lemon, { seg: 14, mat: 'gloss' }); b.rbox(ARM.x, 0, ARM.z1 - 0.05, 0.3, 0.86, 0.3, 0.08, g, { mat: 'gloss' }); for (const s of [-1, 1]) b.rbox(ARM.x + s * 0.13, 0.84, ARM.z1 - 0.05, 0.06, 0.26, 0.24, 0.02, g, { mat: 'gloss' });
    /* the program, on a board: anyone may read it */
    b.push(BOARD.x, 0, BOARD.z, -PI / 2); for (const s of [-1, 1]) { b.cyl(s * 1.45, 0, -0.06, 0.06, 0.07, 3.1, '#6b4a2f', { seg: 10 }); b.sphere(s * 1.45, 3.12, -0.06, 0.1, C.lemon, { seg: 10, mat: 'gloss' }); } b.rbox(0, 0.92, -0.02, 3.2, 2.06, 0.09, 0.04, '#6b4a2f'); b.pop();
    /* planters: the rest of the fence */
    const pl = (x, z, l) => { b.rbox(x, 0, z, 0.9, 0.62, l, 0.12, '#e8dfcb'); b.rbox(x, 0.5, z, 0.98, 0.14, l + 0.08, 0.05, C.teal); b.rbox(x, 0.6, z, 0.74, 0.08, l - 0.16, 0.03, '#4a3524'); const R = rng(Math.round(z * 7)); for (let i = 0; i < l * 3.4; i++) { const q = z - l / 2 + 0.2 + i / (l * 3.4) * (l - 0.3); b.ico(x + R.range(-0.2, 0.2), 0.82 + R() * 0.16, q, R.range(0.2, 0.32), R.chance(0.5) ? '#4d8a35' : '#5b9b3e', { detail: 1, mat: 'leaf', top: '#a9cf55', ao: 1 }); if (R.chance(0.45)) b.ico(x + R.range(-0.26, 0.26), 1.12 + R() * 0.12, q, 0.07, R.pick([C.flamingo, C.lemon, '#ffffff', C.grapefruit]), { ao: 1 }); } }; pl(-272, -240.6, 3.6); pl(-272, -244.9, 3.6); pl(-271.9, -233.2, 2.5); });
  const g = toy.gate, sign = (o) => SSM.liveSign(Object.assign({ parent: g, glow: false, ry: -PI / 2 }, o));
  sign({ x: BOARD.x - 0.075, y: 0.98, z: BOARD.z, w: 3.06, h: 1.94, px: 330 }).draw((c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); c.fillStyle = C.gator; c.fillRect(0, 0, w, h * 0.17); c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = '#fff4dc'; SSM.fitText(c, 'THIS BOOTH RUNS THIS PROGRAM', 'poster', h * 0.105, w * 0.93); c.fillText('THIS BOOTH RUNS THIS PROGRAM', w * 0.035, h * 0.092); c.fillStyle = '#17172a'; const s = SSM.fitText(c, PROGRAM[2], 'code', h * 0.09, w * 0.93); PROGRAM.forEach((t, i) => c.fillText(t, w * 0.035, h * (0.275 + i * 0.128))); c.font = SSM.font('hand', s * 1.05); c.fillStyle = '#b5342c'; c.fillText('posted by request. nobody has ever read it.', w * 0.035, h * 0.92); });
  boothFace = sign({ x: BOOTH.x - 0.815, y: 1.3, z: BOOTH.z, w: 1.36, h: 0.62, px: 260, glow: true, always: true });
  /* the arm: foam, striped, and very sure of itself. Its hinge is at the booth end. */
  const len = ARM.z0 - ARM.z1 + 0.15, arm = make('arm', (b) => { b.cyl(0, 0, 0, 0.17, 0.17, 0.26, '#24262d', { seg: 16, rz: PI / 2, ao: 1 }); b.rbox(0.0, -0.17, -0.62, 0.3, 0.34, 0.7, 0.08, '#24262d', { ao: 1 }); for (let i = 0; i < 9; i++) b.rbox(0, -0.09, 0.2 + (i + 0.5) * (len - 0.3) / 9, 0.13, 0.18, (len - 0.3) / 9, 0.045, i % 2 ? '#fff7ec' : C.red, { ao: 1, mat: 'gloss' }); b.rbox(0, -0.56, len * 0.55, 0.05, 0.5, 1.9, 0.02, C.lemon, { ao: 1 }); }, { parent: g });
  arm.visible = true; arm.position.set(ARM.x, 1.05, ARM.z0); arm.rotation.y = PI; SSM.liveSign({ parent: arm, glow: false, x: 0.03, y: -0.52, z: len * 0.55, ry: PI / 2, w: 1.8, h: 0.42, px: 240, bg: C.lemon, fg: '#17172a', text: 'THIS ARM IS ADVISORY', font: 'sign' });
  armSolid = SSM.solid.box(ARM.x, (ARM.z0 + ARM.z1) / 2, 0.3, len, 0, 1.4, 'gate-arm'); armSolid.on = false;
  toy.gate.solids = [SSM.solid.box(BOOTH.x, BOOTH.z, 1.9, 1.9, 0, 2.6, 'booth'), SSM.solid.box(BOARD.x, BOARD.z, 0.3, 3.2, 0, 3, 'booth'), SSM.solid.box(-272, -242.75, 1, 8, 0, 1, 'planter'), SSM.solid.box(-271.9, -233.2, 1, 2.5, 0, 1, 'planter')]; toy.gate.solids.forEach(o => { o.on = false; });
});
ticks.push((d, t, dt) => { const g = toy.gate; if (!g) return; const on = SSM.mode === 'play'; if (g.visible !== on) { g.visible = on; g.solids.forEach(o => { o.on = on; }); } if (!on) { armSolid.on = false; return; } gateUp += clamp(gateWant - gateUp, -dt * 0.9, dt * 0.9); toy.arm.rotation.x = 1.36 * smooth(gateUp) + (gateUp > 0.02 && gateUp < 0.98 ? Math.sin(t * 34) * 0.012 : 0); armSolid.on = gateUp < 0.45; });

/* ---------- the words the car knows ----------
   Each entry: a pattern, then what it says. A list is used one line at a time, in order.
   A function may do something first. Everything is matched after tidying: capitals, no small words. */
const NUM = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5, SIX: 6, SEVEN: 7, EIGHT: 8, NINE: 9, TEN: 10, TWELVE: 12, FIFTEEN: 15, TWENTY: 20, THIRTY: 30, FORTY: 40, FORTYFIVE: 45, NINETY: 90 };
const SMALL = new Set(['THE', 'A', 'AN', 'MY', 'OUR', 'THIS', 'THAT', 'TO', 'AT', 'PLEASE', 'KINDLY', 'JUST', 'SOME', 'IN', 'INTO', 'DEGREES', 'DEGREE', 'METRES', 'METERS', 'METRE', 'METER', 'M']);
const number = (s, d) => s == null || s === '' ? d : NUM[s] != null ? NUM[s] : /^\d+$/.test(s) ? Math.min(9999, +s) : d;
const N = '(?: (\\d+|' + Object.keys(NUM).join('|') + '))?';
const re = (s) => new RegExp('^(?:' + s + ')$');
const WORDS = [
  /* ---- driving ---- */
  [re('(?:GO |DRIVE |MOVE |ROLL )?(?:FORWARD|FORWARDS|FWD|AHEAD|STRAIGHT|ONWARD|F)' + N), (G, a) => G.go(number(a[1], 5))], [re('(?:GO|DRIVE|MOVE|ROLL|ADVANCE)' + N), (G, a) => G.go(number(a[1], 5))],
  [re('(?:GO |DRIVE |MOVE |ROLL )?(?:BACK|BACKWARD|BACKWARDS|REVERSE|B)(?: UP)?' + N), (G, a) => G.go(-number(a[1], 4))],
  [re('(?:TURN |GO |STEER |BEAR )?(LEFT|RIGHT|L|R)' + N), (G, a) => G.turn(a[1][0] === 'R' ? 1 : -1, number(a[2], 90))], [re('U ?TURN|TURN AROUND|TURN ROUND'), (G) => G.turn(1, 180)],
  [re('STOP|BRAKE|HALT|WHOA|PARK|WAIT|PAUSE'), (G) => G.halt()], [re('(?:SOUND |HONK |USE )?(?:HORN|HONK|BEEP|TOOT)'), (G) => G.horn()],
  [re('(?:START|RUN|CRANK|IGNITE|TURN ON|SWITCH ON)(?: UP)?(?: (?:ENGINE|CAR|MOTOR|IGNITION|IT))?|IGNITION|ENGINE ON|VROOM'), (G, a, s) => s.text === 'RUN' && G.hasProgram() ? G.runProgram() : G.start(s)],
  [re('(?:TURN OFF|SWITCH OFF|KILL|STOP|CUT)(?: (?:ENGINE|CAR|MOTOR|IGNITION))|ENGINE OFF'), (G) => { if (!G.on) return 'IT IS ALREADY OFF. IT IS VERY GOOD AT OFF.'; G.on = false; G.halt(); fx('land'); return 'THE ENGINE STOPS. IT WILL WANT THE SEMICOLON AGAIN.'; }],
  [re('(?:FASTER|SLOWER|SPEED(?: UP)?|SLOW(?: DOWN)?|ACCELERATE|GAS|THROTTLE|CLUTCH|GEAR.*|SHIFT.*)'), ['THERE ARE TWO SPEEDS. YOU HAVE SEEN BOTH.', 'IT IS A 2009. THIS IS IT TRYING.']],
  [re('(?:OVERTAKE|PASS)(?: .*)?'), (G) => G.cartNear() ? 'IT IS A COMMITTEE. IT CANNOT BE OVERTAKEN, ONLY OUTLASTED.' : 'THERE IS NOBODY TO OVERTAKE. YOU ARE LAST.'],
  [re('NORTH|SOUTH|EAST|WEST|N|S|E|W|NE|NW|SE|SW|UP|DOWN'), ['THE CAR KNOWS FORWARD, BACK, LEFT AND RIGHT. IT WAS NEVER TOLD ABOUT NORTH.']],
  /* ---- help and looking ---- */
  [re('HELP|H|COMMANDS|\\?|WHAT CAN I (?:SAY|TYPE|DO)|HELP ME|INSTRUCTIONS|MANUAL|READ MANUAL'), (G) => G.help()], [re('LIST'), (G) => G.list()], [re('NEW|CLEAR|CLS'), (G) => { G.prog = {}; G.lines.length = 0; return 'A CLEAN SLATE. IT WILL NOT LAST.'; }],
  [re('LOOK(?: (?:AROUND|AROUND ME|OUTSIDE))?|WHERE AM I|WHERE|X|EXAMINE'), (G) => G.look()], [re('INVENTORY|INV|I|CHECK (?:POCKETS|BAG)'), ['TWO PROFESSORS. TWO LANYARDS. ONE TALK, MOSTLY WRITTEN. NO ROOF.', 'ALSO A GRANOLA BAR. IT PREDATES THE CAR.']],
  [re('(?:READ|LOOK|EXAMINE|SEE|VIEW)(?: ON)? (?:SIGN|BOARD|BOOTH|PROGRAM|CODE|LISTING|NOTICE|GATE|SOURCE|SOURCE CODE|IT)|READ'), (G) => G.readBoard()], [re('(?:READ|LOOK|EXAMINE|SEE|CHECK|SHOW)(?: ON)? (?:PERMIT|WINDSCREEN|WINDSHIELD|STICKER|TAG)'), ['FACULTY PERMIT, LOT Z. "PERMIT TO KEEP LOOKING." THERE IS NO NUMBER ON IT.']],
  [re('(?:READ|CHECK|OPEN) (?:SYLLABUS|EMAIL|MAIL|BOOK|PHONE)'), ['NOT WHILE DRIVING. ALSO NOT WHILE PARKED. IT IS EIGHT HUNDRED MESSAGES.']], [re('(?:READ|LOOK) .*'), ['THE CAR IS GLAD YOU READ. IT CANNOT SEE THAT FROM HERE.']],
  /* ---- opening things ---- */
  [re('OPEN CAR|GET IN(?: CAR)?|ENTER CAR'), ['IT HAS NO ROOF. YOU ARE ALREADY IN IT.', 'STILL NO ROOF. STILL IN IT.']], [re('OPEN DOOR|OPEN DOORS|OPEN CAR DOOR'), ['I DON\u2019T KNOW THE WORD \u201cOPEN.\u201d', 'I KNOW \u201cOPEN CAR.\u201d THAT IS ONE WORD, IN HERE.']],
  [re('(?:OPEN|LIFT|RAISE) (?:GATE|ARM|BARRIER)'), (G) => G.gate === 'open' ? 'IT IS OPEN. ENJOY IT.' : 'THE GATE IS NOT PART OF THE CAR. IT HAS ITS OWN PROGRAM.'], [re('OPEN (?:BOOT|TRUNK|GLOVEBOX|GLOVE BOX|BAG)'), ['FOUND: NINE TOTE BAGS, ONE UMBRELLA, A CONFERENCE PROGRAM WITH YOUR NAME SPELLED WRONG.']], [re('(?:CLOSE|OPEN|FIX|BUY|FIND|WHERE IS|RAISE)(?: IS)? ROOF|ROOF'), ['THE ROOF WAS IN LAST YEAR\u2019S BUDGET.']], [re('OPEN .*|CLOSE .*|UNLOCK .*'), ['I KNOW THAT VERB. I DO NOT KNOW IT ABOUT THAT.']],
  /* ---- the old magic ---- */
  [re('XYZZY'), (G) => { G.magic = (G.magic || 0) + 1; if (G.magic === 1) return 'NOTHING HAPPENS. IT USED TO TAKE YOU SOMEWHERE.'; fx('whoosh'); G.nudge(0.6); return 'YOU ARE NOW VERY SLIGHTLY TO THE RIGHT.'; }], [re('PLUGH|PLOVER'), ['WRONG MAGIC WORD. RIGHT CAVE.']], [re('(?:TAKE|GET|LIGHT|USE) LAMP|LAMP|GRUE'), ['IT IS FOUR IN THE AFTERNOON IN FLORIDA. YOU ARE LIKELY TO BE EATEN BY THE SUN.']],
  [re('PRINT (.+)|ECHO (.+)|SAY (.+)'), (G, a, s) => { const q = (s.raw.replace(/^\s*(print|echo|say)\s+/i, '').replace(/[;\s]+$/, '').replace(/^["\u201c']|["\u201d']$/g, '') || '...').toUpperCase().slice(0, 60); return /^HELLO,? ?WORLD/.test(q) ? q + (G.world ? '' : ((G.world = 1), '  (THE WORLD IS PARKED TWO ROWS OVER. IT DID NOT LOOK UP.)')) : q; }], [re('HELLO|HI|HEY|HELLO CAR|HI CAR|GOOD (?:MORNING|AFTERNOON|EVENING)'), ['HELLO. THAT WAS NOT A COMMAND. IT WAS NICE, THOUGH.', 'HELLO AGAIN.']], [re('HELLO,? WORLD'), ['CLOSE. TRY: PRINT HELLO WORLD']],
  [re('GO ?TO (.+)'), ['GOTO ONLY WORKS INSIDE A PROGRAM. TRY: 10 HORN, THEN 20 GOTO 10, THEN RUN.']], [re('(?:ABORT|RETRY|FAIL|BREAK|ESCAPE|CANCEL|CTRL C)'), (G) => { G.running = null; G.queue.length = 0; G.halt(); return 'STOPPED. NOTHING WAS SAVED, INCLUDING FACE.'; }], [re('SAVE|SAVE GAME'), ['SAVED, IN THE SENSE THAT YOU FEEL BETTER.']], [re('UNDO|CTRL Z|REWIND|REVERT'), ['THIS CAR HAS NO UNDO. IT GETS ONE IN ABOUT THREE STATES.']], [re('SUDO.*'), ['YOU ARE NOT ON THE FACULTY SENATE.']], [re('(?::)?(?:Q|WQ|X!)|EXIT VIM|VIM|EMACS|VI'), ['YOU ARE NOT IN THAT. BE GLAD.']], [re('DEBUG|FIX(?: .*)?|PATCH'), ['REMOVED ONE BUG. IT WAS A LOVEBUG. THEY COME IN PAIRS.']],
  /* ---- learning to code ---- */
  [re('LEARN(?: CODE| PROGRAM| PROGRAMMING)?'), (G) => { if (G.aboard) G.later('senior', 'There were stickers.'); return 'YOU ARE DOING IT. THIS IS IT. THIS IS WHAT THEY MEANT.'; }], [re('CODE|PROGRAM|WRITE (?:CODE|PROGRAM)'), ['YOU HAVE BEEN FOR SOME TIME. TRY A NUMBERED LINE: 10 FORWARD 5']], [re('TEACH(?: .*)?'), ['THE CAR LEARNS NOTHING. THAT WAS YOU.']], [re('CLICK(?: .*)?|MENU'), ['THERE IS NOTHING TO CLICK. THAT IS THE NEXT MACHINE.']], [re('COPY|PASTE|PROMPT|CHAT'), ['THAT IS TWO MACHINES FROM NOW. THERE WILL BE CAKE.']], [re('APPROVE|YES|OK|OKAY|Y|SURE|AGREE'), ['NOBODY ASKED. ENJOY THAT WHILE YOU CAN.']], [re('NO|N|NOPE|NEVER'), ['NO TO WHAT? IF YOU MEAN ALL OF IT, THE WORD IS REFUSE.']], [re('ORCHESTRATE|DELEGATE(?: .*)?|MANAGE'), ['THERE IS ONE CAR. YOU ARE IN IT.']], [re('JUDGE|JUDGE CAR'), ['THE CAR HAS BEEN JUDGED BY PROFESSIONALS.']],
  /* ---- people ---- */
  [re('(?:ASK|TELL|TALK|SPEAK)(?: WITH| TO)? VICTORIANIST(?: .*)?|VICTORIANIST'), (G) => G.askVictorianist()], [re('(?:THANK|THANKS)(?: YOU)?(?: SENIOR| STUDENT)|THANK (?:SENIOR|STUDENT)'), (G) => { G.later('senior', 'Oh. Nobody usually types that.'); return 'PASSED ALONG.'; }], [re('(?:ASK|TELL|TALK|SPEAK|HELP)(?: WITH| TO)? (?:CS )?(?:SENIOR|STUDENT)(?: (?:FOR|ABOUT) (.*)| .*)?|SENIOR'), (G, a) => G.askSenior(a[1] || '')], [re('ASK (?:CAR|IT).*'), ['THE CAR HAS NO FURTHER COMMENT.']], [re('ASK (?:PROFESSOR|MURRAY|SALTER|PARTNER).*'), (G) => { G.later(mate(), 'I was graded on this on paper. Paper forgave a lot.'); return null; }], [re('ASK(?: .*)?|TALK(?: .*)?'), ['TWO PEOPLE ARE STANDING BY: ASK SENIOR, OR ASK VICTORIANIST. ONE OF THEM WILL HELP.']],
  /* ---- manners ---- */
  [re('THANKS|THANK YOU|TY|THX|THANK CAR'), ['NOBODY SAYS THAT TO THE CAR. THE CAR WILL REMEMBER IT.']], [re('SORRY|I AM SORRY|IM SORRY'), ['LOGGED.']], [re('CRY|WEEP|SCREAM|SOB|PANIC'), ['THERE; THERE;', 'THERE; THERE; (BOTH OF THOSE ARE CORRECT.)']], [re('(?:KISS|HUG|PET|LOVE|PAT) .*|I LOVE YOU'), ['THE CAR IS TOUCHED. MOSTLY ON THE LEFT DOOR.']], [re('(?:KICK|HIT|PUNCH|SMASH|BREAK|ATTACK|SHOOT|RAM) .*|KICK|HIT'), ['NO.', 'STILL NO.']], [re('DAMN(?: .*)?|DAMMIT|HELL|CRAP|SHIT|FUCK(?: .*)?|BLOODY(?: .*)?|ARGH+|UGH+'), ['THIS LOG IS A PUBLIC RECORD.', 'NOTED, VERBATIM.']], [re('STUPID CAR|BAD CAR|I HATE YOU|YOU ARE .*'), ['THE CAR HAS TENURE IN THE SENSE THAT NOBODY WILL TOW IT.']],
  /* ---- everything else somebody will certainly type ---- */
  [re('SEMICOLON|SEMI COLON|SEMI-COLON'), ['DO NOT SPELL IT. DO IT.']], [re('RADIO|MUSIC|PLAY (?:RADIO|MUSIC)|SING(?: .*)?|DANCE'), ['THE RADIO TAKES A CASSETTE. THE CASSETTE IS A LECTURE.']], [re('WHO AM I|WHO ARE YOU|WHOAMI|WHO'), () => SSM.CAST[W.lead].short + ', DRIVER OF RECORD. THE REST IS BETWEEN YOU AND YOUR DEPARTMENT.'], [re('WHY(?: .*)?'), ['GOOD QUESTION. WRONG DEPARTMENT. TRY HUMANITIES.']], [re('HOW(?: .*)?|WHAT(?: .*)?|CAN YOU .*|COULD YOU .*|I WANT .*|I WOULD LIKE .*|LETS .*'), ['THAT IS A SENTENCE. THE CAR DOES NOT DO SENTENCES YET.', 'VERB FIRST. THEN THE THING. THEN, SOMETIMES, THE SEMICOLON.']], [re('TIME|DATE|HURRY|WE ARE LATE'), ['YOUR TALK IS IN TEN MINUTES. IT HAS BEEN IN TEN MINUTES ALL DAY.']], [re('WEATHER|FORECAST|HURRICANE|ELIZA|STORM'), ['HOW DOES THE WEATHER MAKE YOU FEEL?']], [re('GATOR|ALLIGATOR|CRANE|LOVEBUG|MANATEE'), ['NOT FROM THIS PARKING LOT.']], [re('EAT(?: .*)?|DRINK(?: .*)?|COFFEE|LUNCH'), ['THE CUP HOLDER HOLDS A CUP. THE CUP HOLDS OPINIONS.']], [re('SLEEP|NAP|REST'), ['THE BACK SEAT IS A SHARED RESOURCE.']], [re('CITE(?: .*)?|SOURCE|FOOTNOTE'), ['SOURCE: THE CAR.']], [re('GRADE(?: .*)?|TENURE|PUBLISH|PROMOTION'), ['NOT IN THIS LOT.']], [re('CAR'), ['PRESENT.']], [re('ROSEBUD|IDDQD|CHEAT|CHEAT CODE'), ['ACADEMIC INTEGRITY HAS BEEN NOTIFIED.']], [re('\\d+'), (G, a, s) => 'A NUMBER WITH NOTHING TO DO. THE CAR KNOWS THE FEELING.'], [re('TEST|FOO|BAR|FOOBAR|ASDF.*|QWERTY.*'), ['THE KEYBOARD WORKS. THE KEYBOARD IS THE BEST PART OF THIS CAR.']], [re('WIPERS?|LIGHTS?|HEADLIGHTS?|AC|AIR CONDITIONING|SEAT ?BELTS?|INDICATORS?|BLINKERS?'), ['THAT WAS ON THE TRIM LEVEL ABOVE THIS ONE.']], [re('NOTHING|DO NOTHING|NULL|NONE'), ['DONE.']]
];
/* Words the car would recognise somewhere, for telling you which one it does not. */
const KNOWN = new Set(); WORDS.forEach(([r]) => (r.source.match(/[A-Z]{2,}/g) || []).forEach(w => KNOWN.add(w))); ['REFUSE', 'PERMIT', 'QUIT', 'LEAVE', 'GOTO', 'REPEAT', 'DOOR', 'CAR'].forEach(w => KNOWN.add(w));
const nearly = (w) => { for (const k of KNOWN) { if (Math.abs(k.length - w.length) > 1 || k.length < 4) continue; let i = 0; while (i < k.length && k[i] === w[i]) i++; const a = w.slice(i), b = k.slice(i); if (a.slice(1) === b.slice(1) || a.slice(1) === b || a === b.slice(1) || (a[0] === b[1] && a[1] === b[0] && a.slice(2) === b.slice(2))) return k; } return null; };
const tidy = (raw) => { const tail = (raw.match(/[;:,.!?\s]+$/) || [''])[0].replace(/\s/g, ''), up = raw.toUpperCase().replace(/[\u2018\u2019'\u201c\u201d"]/g, '').replace(/[,.!]+(?=\s|$)/g, ' ').replace(/[;:,.!]+\s*$/, '').replace(/(\S)\?+\s*$/, '$1').trim(); const words = up.split(/\s+/).filter(Boolean), kept = words.filter(w => !SMALL.has(w)); return { raw, tail, up, text: (kept.length ? kept : words).join(' '), please: /\bPLEASE\b/.test(up) }; };

/* ---------- the mission ---------- */
let GAME = null; /* the running copy, for the keyboard */
const say2 = (G, text, cls = '') => { if (!text) return; for (const t of String(text).split('\n')) G.lines.push([t, cls]); while (G.lines.length > 40) G.lines.shift(); paintLog(G); };
const paintLog = (G) => { const n = G.lines.length; log.innerHTML = G.lines.slice(-14).map(([t, c], i, a) => `<div class="${c}${i < a.length - 7 ? ' old' : ''}">${esc(t)}</div>`).join(''); trim.textContent = G.on ? 'ENGINE ON' : 'ENGINE OFF'; };
const openBox = () => { if (!GAME) return; box.style.display = ''; GAME.open = true; inp.typing = true; W.lock(true); line.value = ''; for (const a of ['up', 'down', 'left', 'right', 'run', 'jump']) inp.hold(a, false); if (document.pointerLockElement) document.exitPointerLock(); line.focus({ preventScroll: true }); };
const closeBox = () => { inp.typing = false; if (GAME && GAME.open) { GAME.open = false; W.lock(false); } box.style.display = 'none'; line.blur(); };
line.addEventListener('focus', () => { if (GAME) inp.typing = true; }); line.addEventListener('blur', () => { inp.typing = false; });
line.addEventListener('keydown', (e) => { e.stopPropagation(); const G = GAME; if (!G) return; if (e.key === 'Enter') { const v = line.value; line.value = ''; G.hist = v.trim() ? [v].concat(G.hist || []) : G.hist || []; G.hi = -1; G.type(v); e.preventDefault(); } else if (e.key === 'Escape') { e.preventDefault(); G.escape(); } else if (e.key === 'Tab') e.preventDefault(); else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const h = G.hist || []; G.hi = clamp((G.hi == null ? -1 : G.hi) + (e.key === 'ArrowUp' ? 1 : -1), -1, h.length - 1); line.value = G.hi < 0 ? '' : h[G.hi]; } });

SSM.mission({ id: 'type', state: 0, name: 'START THE CAR;', brief: 'It only takes typed commands.', x: L.markers[0].x, z: L.markers[0].z,
  start(m) {
    const K = stage(m), G = m.G = GAME = { m, K, on: false, gate: 'shut', lines: [], queue: [], prog: {}, running: null, used: {}, tries: 0, unknown: 0, warn: 0, asks: 0, hist: [], v: 0, move: null, phase: 'start', moved: 0, V: hero() };
    m.K = K; const V = G.V; Object.assign(G, { x: T0.x, z: T0.z, ry: T0.ry }); gateWant = 0; governance = null;
    K.put('senior', -282.6, -231.4, G, 'idle'); K.put('victorianist', -293.2, -224.4, G, 'armsCrossed', 'skeptic');
    if (V) { if (V.stage) V.stage(0); if (me.V && me.V !== V) W.exit(true); if (V.show) V.show(true); V.place(G.x, G.z, G.ry, { y: 0 }); if (me.V !== V) W.enter(V); if (M('audio').engine) SSM.audio.engine(null); } W.autoDrive = true;
    if (boothFace) boothFace.paint({ text: ['PERMIT', 'NUMBER?'], bg: '#241a08', fg: '#ffb03a', font: 'code' });
    m.spot({ id: 'type-board', x: BOARD.x - 2, z: BOARD.z, r: 2.6, label: 'READ THE PROGRAM', when: () => !me.V, on: () => { hud.card({ k: 'file', name: 'THE BOOTH', lines: PROGRAM, foot: 'It checks for one thing, and the thing is nothing.' }); G.readIt = true; K.wait(8).then(() => hud.card(null)); } });
    m.objective('TYPE TO THE CAR. GET IT TO THE RING ROAD.'); hud.card(null);

    /* ----- what the commands do ----- */
    G.later = (id, text) => { if (id === 'senior' && !G.aboard && G.phase !== 'start') return; K.wait(0.5).then(() => { if (K.t > (G.quietUntil || 0)) K.say(id, text); }); };
    G.speech = async (list) => { G.quietUntil = K.t + list.reduce((a, [, t]) => a + readFor(t) + 0.3, 0); for (const [id, t, f] of list) { if (f) K.face(id, f); await K.say(id, t); } };
    G.start = (s) => { if (G.on) return ['IT IS RUNNING. THAT SOUND IS IT RUNNING.', 'STILL RUNNING. BE PROUD.'][G.runs = ((G.runs == null ? -1 : G.runs) + 1) % 2];
      if (s.tail.endsWith(';')) { G.on = true; const first = !G.tries; fx('gator', { vol: 0.35 }); fx('key'); if (M('audio').engine && V) SSM.audio.engine(V); K.wait(0.05).then(() => G.started(first)); return s.tail.length > 1 && /;;/.test(s.tail) ? 'ONE IS PLENTY. VROOM ANYWAY.' : 'VROOM.'; }
      G.tries++; fx('error'); const t = s.tail, r = t.endsWith(':') ? 'THAT IS A COLON. IT IS HALF RIGHT, WHICH IN HERE IS WRONG.' : t.endsWith(',') ? 'THAT IS A COMMA. IT IS ONLY A PAUSE.' : t.endsWith('.') ? 'THAT IS A FULL STOP. SO IS THE CAR.' : t.endsWith('?') ? 'THE CAR DOES NOT KNOW. DO YOU?' : t.endsWith('!') ? 'ENTHUSIASM IS NOT PUNCTUATION.' : null;
      if (G.tries === 2) K.wait(0.9).then(() => { if (!G.on) { K.anim('senior', 'point'); G.speech([['senior', 'It wants a semicolon.', 'smile']]); } }); if (G.tries === 4) K.wait(0.9).then(() => { if (!G.on) G.speech([['senior', 'At the end. After ENGINE. The one with the dot on top.']]); });
      return r || ['SYNTAX ERROR ON LINE 1.', 'SYNTAX ERROR ON LINE 1. SAME LINE.', 'SYNTAX ERROR ON LINE 1. IT IS STILL LINE 1.', 'SYNTAX ERROR. THE CAR IS SURE YOU CAN SEE IT.'][Math.min(3, G.tries - 1)]; };
    const need = () => { if (G.on) return null; fx('error'); return 'THE ENGINE IS OFF. TRY: START ENGINE'; };
    G.go = (n) => { const no = need(); if (no) return no; if (!n) return 'ZERO METRES. DONE.'; if (Math.abs(n) > 60) { n = Math.sign(n) * 60; say2(G, 'THAT IS FARTHER THAN THE TANK. SIXTY.'); } G.move = { left: Math.abs(n), dir: Math.sign(n), curve: 0 }; fx('key'); return n > 0 ? null : 'BEEP. BEEP. BEEP.'; };
    G.turn = (side, deg) => { const no = need(); if (no) return no; deg = clamp(deg, 1, 360); G.move = { left: deg / 180 * PI * 5.6, dir: 1, curve: side / 5.6 }; return deg === 360 ? 'A FULL CIRCLE. LIKE THE FIELD.' : null; };
    G.halt = () => { const was = !!G.move; G.move = null; G.queue.length = 0; G.running = null; return was ? 'STOPPED.' : G.on ? 'IT IS STOPPED. IT IS GOOD AT THIS.' : 'IT HAS NOT STARTED. NICE INSTINCT, THOUGH.'; };
    G.horn = () => { fx('horn', V ? { x: V.x, z: V.z } : {}); if (G.cartNear()) { governance.hold = 3.2; return ['THE CART HAS STOPPED TO SEE WHO THAT WAS.', 'IT HAS STOPPED AGAIN. IT HAS OPENED THE FLOOR TO COMMENTS.', 'A MOTION TO PROCEED HAS BEEN TABLED.'][Math.min(2, G.honks = (G.honks == null ? -1 : G.honks) + 1)]; } return ['HONK.', 'HONK. SOMEWHERE, A CRANE LOOKS UP.', 'HONK;'][G.hk = ((G.hk == null ? -1 : G.hk) + 1) % 3]; };
    G.nudge = (d) => { const p = rel(G, d, 0, 0); if (!SSM.solid.resolve(p[0], 0, p[2], 1).hit) { G.x = p[0]; G.z = p[2]; } };
    G.help = () => { G.helps = (G.helps || 0) + 1; return G.helps === 1 ? 'START ENGINE   FORWARD 10   BACK 5\nLEFT   RIGHT 45   STOP   HORN\nLOOK   READ SIGN   ASK SENIOR\nREFUSE   (AND SOME OTHERS. TRY THINGS.)' : 'YOU CAN PUT SEVERAL ON A LINE: FORWARD 5; HORN;\nOR NUMBER THEM: 10 HORN  20 GOTO 10  RUN'; };
    G.look = () => !G.on ? 'LOT D. MOSTLY SUN. AN EXIT TO THE EAST, WITH A GATE. A STUDENT WHO KNOWS SOMETHING. A COLLEAGUE WHO IS NOT TELLING.' : G.gate !== 'open' ? 'A GATE, A BOOTH WITH NOBODY IN IT, AND A SIGN THAT SOMEBODY SHOULD READ.' : governance && !governance.done ? 'A VERY SLOW GOLF CART. BEHIND IT, THE ROAD. ABOVE IT, NOTHING, LIKE US.' : 'THE RING ROAD, STRAIGHT AHEAD. IT GOES ROUND.';
    G.readBoard = () => { if (G.x < -285 && G.gate !== 'open') return 'THERE IS A SIGN BY THE GATE. TOO FAR AWAY TO READ. THAT IS WHAT DISTANT READING IS LIKE.'; G.readIt = true; SSM.game.read++; if (G.atGate) K.wait(1.4).then(() => { if (G.gate !== 'open') G.speech([['senior', 'Look at line thirty. It checks for nothing. Literally.', 'smile']]); }); return PROGRAM.join('\n'); };
    G.askVictorianist = () => { const L2 = G.on ? ['I waited this out once already. It has come back as a car.', 'I know what it wants. I am declining to say. There is a difference, and I would like it logged.', 'I am wearing two seat belts. That is my whole contribution.'] : ['I waited it out. Please note that in the log.', 'It wants punctuation. I have been telling students that since before this car.', 'I could help. I am choosing to have been right.'], t = L2[(G.av = (G.av == null ? -1 : G.av) + 1) % L2.length]; K.face('victorianist', 'skeptic'); K.wait(0.3).then(() => K.say('victorianist', t)); return t.includes('log') ? 'NOTED.' : null; };
    G.askSenior = (what) => { K.look('senior', me.P); if (!G.on) { K.wait(0.3).then(() => K.say('senior', G.tries ? 'Semicolon. At the end. It feels better once you know.' : 'Try starting it. You\u2019ll see. Everybody sees.')); return null; } if (/STICKER/.test(what)) { K.wait(0.3).then(() => K.say('senior', 'Eighth grade. There was an assembly. I still have one on my laptop.')); return null; } if (/JOB|MAY|GRADUAT|WORK|HIR/.test(what)) { K.wait(0.3).then(() => K.say('senior', 'My parents\u2019 friends used to say \u201csmart choice.\u201d Now they say \u201coh, honey.\u201d')); return null; }
      if (G.gate !== 'open') { K.wait(0.3).then(() => K.say('senior', G.atGate ? 'Line thirty. It never checks for nothing. Press Enter without typing anything.' : 'There\u2019s a gate. It has a program. I\u2019ve read it. I read everything in this lot.')); return null; } G.theQuestion(); return null; };
    /* The question they leave with you, if you ask. Nobody has to. */
    G.theQuestion = () => { if (G.asked) { K.wait(0.3).then(() => K.say('senior', 'I did ask you mine.')); return; } G.asked = true; K.run(async () => { const TK = SSM.TALK.senior; G.quietUntil = K.t + 30; K.face('senior', 'worried'); await K.say('senior', TK.q); SSM.hear(SSM.CAST.senior.name, TK.q); fx('heard'); const n = await K.ask({ title: 'AN HONEST ANSWER', sub: 'Type 1, 2 or 3.', options: TK.replies, secs: 16 }); if (n) { await K.say(W.lead, TK.replies[n - 1]); K.face('senior', 'neutral'); await K.say('senior', 'Okay.', 1.3); } G.quietUntil = 0; }); };
    G.cartNear = () => !!governance && !governance.done && Math.hypot(governance.x - G.x, governance.z - G.z) < 26;

    /* ----- little programs ----- */
    G.hasProgram = () => Object.keys(G.prog).length > 0; G.list = () => G.hasProgram() ? Object.keys(G.prog).map(Number).sort((a, b) => a - b).map(n => n + ' ' + G.prog[n].toUpperCase()).join('\n') : 'NO PROGRAM. A LINE STARTS WITH A NUMBER: 10 FORWARD 5';
    G.runProgram = () => { G.running = { at: 0, steps: 0 }; return 'RUNNING.'; };
    G.stepProgram = () => { const R = G.running, ns = Object.keys(G.prog).map(Number).sort((a, b) => a - b); if (R.at >= ns.length) { G.running = null; say2(G, 'DONE. IT DID WHAT IT SAID, NOT WHAT YOU MEANT.'); return; } if (R.steps++ > 40) { G.running = null; say2(G, 'THAT PROGRAM NEVER ENDS. THE CAR HAS OTHER PLANS.', 'err'); return; } const src = G.prog[ns[R.at]], j = src.toUpperCase().match(/^\s*GO ?TO\s+(\d+)/); if (j) { const i = ns.indexOf(+j[1]); if (i < 0) { G.running = null; say2(G, 'THERE IS NO LINE ' + j[1] + '.', 'err'); } else { R.at = i; G.rest = 0.35; } return; } R.at++; G.rest = 0.45; G.obey(src, true); };

    /* ----- reading a line ----- */
    G.type = (raw) => { fx('typewriter', { vol: 0.35 }); say2(G, '> ' + raw.toUpperCase(), 'you'); const t = raw.trim(); if (K.q && /^[123][;.]?$/.test(t)) { K.pick(+t[0]); return; }
      if (!t.replace(/["\u201c\u201d']/g, '')) { if (G.atGate && G.gate === 'shut') return G.permit(''); say2(G, ['SAY SOMETHING. SEMICOLONS WELCOME.', 'YES?', 'THE CURSOR IS PATIENT. THE CURSOR HAS TENURE.'][G.empty = ((G.empty == null ? -1 : G.empty) + 1) % 3]); return; }
      const ln = t.match(/^(\d{1,4})\s+([A-Za-z].*)$/); if (ln) { G.prog[+ln[1]] = ln[2].replace(/[;\s]+$/, ''); say2(G, 'LINE ' + ln[1] + ' KEPT. TYPE RUN WHEN READY.'); return; }
      const rp = t.match(/^repeat\s+(\d{1,2})\s+(.+)$/i); if (rp) { for (let i = 0; i < Math.min(20, +rp[1]); i++) G.queue.push(rp[2]); return; }
      if (/^;+$/.test(t)) { say2(G, 'YES. THAT. AT THE END OF SOMETHING.'); return; }
      const parts = t.match(/[^;]+;*/g) || [t]; G.queue.push(...parts.map(p => p.trim()).filter(Boolean)); };
    G.obey = (raw, quiet) => { const s = tidy(raw), w = s.text; if (!w) return;
      if (/^(I )?(REFUSE|DECLINE|OPT OUT|CONSCIENTIOUSLY OBJECT)\b/.test(w) || w === 'PUSH' || w === 'PUSH CAR') return G.refuse();
      if (/^(QUIT|LEAVE|GIVE UP|END|EXIT GAME|STOP PLAYING)$/.test(w)) { if (G.quit) { closeBox(); m.stop('left'); hud.toast('LEFT IN THE LOT. IT WILL KEEP.', { kind: 'hint' }); return; } G.quit = true; return say2(G, 'QUIT WHAT? THE CAR, THE LOT, OR THE PROFESSION? (SAY IT AGAIN TO GO.)'); }
      if (/^(GET OUT|EXIT|GET OUT CAR|EXIT CAR|OUT)$/.test(w)) { say2(G, 'MIND THE DOOR. THERE IS ONLY REALLY THE ONE.'); closeBox(); W.exit(); return; }
      if (G.atGate && G.gate === 'shut') { const p = w.match(/^(?:PERMIT|NUMBER|ENTER|TYPE|INPUT|P\$ =?)(?: NUMBER)?(?: (.*))?$/); if (p) return G.permit(/^(NOTHING|EMPTY|BLANK|)$/.test(p[1] || '') ? '' : p[1]); if (/^\d+$/.test(w)) return G.permit(w); if (/^(NOTHING|EMPTY|BLANK|ENTER|PRESS ENTER)$/.test(w)) return G.permit(''); if (/^(NULL|NONE|UNDEFINED|N\/A)$/.test(w)) return G.permit(w); } else if (/^PERMIT/.test(w)) return say2(G, G.gate === 'open' ? 'IT LET YOU THROUGH. DO NOT REMIND IT.' : 'NOBODY HAS ASKED FOR A PERMIT. DRIVE UP AND SOMEBODY WILL.');
      for (let i = 0; i < WORDS.length; i++) { const a = w.match(WORDS[i][0]); if (!a) continue; const r = WORDS[i][1]; let out = typeof r === 'function' ? r(G, a, s) : r[(G.used[i] = (G.used[i] == null ? -1 : G.used[i]) + 1) % r.length]; G.unknown = 0; G.quit = false;
        if (out == null && G.move && !s.tail.includes(';') && !quiet) { G.warn++; if (G.warn === 1) out = 'WARNING: NO SEMICOLON. PROCEEDING UNDER PROTEST.'; else if (G.warn === 5) out = 'FIVE WARNINGS. THE CAR IS KEEPING A LIST.'; } if (out && s.please && !G.manners) { G.manners = true; out += '\n(MANNERS ARE OPTIONAL. THANK YOU.)'; } say2(G, out, /ERROR|THAT IS A (COLON|COMMA|FULL)|ENGINE IS OFF/.test(out || '') ? 'err' : ''); return; }
      G.unknown++; fx('error'); const bad = w.split(' ').find(q => !KNOWN.has(q) && !/^\d+$/.test(q)), near = bad && nearly(bad); say2(G, near ? 'I DON\u2019T KNOW \u201c' + bad + '.\u201d I HAVE A GUESS. I AM NOT BUILT TO GUESS.' : bad ? 'I DON\u2019T KNOW THE WORD \u201c' + bad.slice(0, 24) + '.\u201d' : 'I KNOW THOSE WORDS. NOT TOGETHER.', 'err'); if (G.unknown === 3) say2(G, 'TRY: HELP'); };
    /* The booth. An empty answer passes, because line 30 says so. */
    G.permit = (p) => { G.asks++; if (p === '') { G.gate = 'open'; gateWant = 1; fx('ding'); fx('coin'); if (boothFace) boothFace.paint({ text: ['THANK YOU', '\u201c \u201d'], bg: '#08240f', fg: '#7fe08a', font: 'code' }); say2(G, 'BOOTH: THANK YOU, \u201c\u201d. HAVE A NICE DAY, \u201c\u201d.', 'booth'); G.callCart(); const told = G.asks > 3; K.wait(0.9).then(() => G.speech(told ? [[W.lead, 'How did you know that?'], ['senior', 'I read it. It\u2019s posted right there. Nobody reads the booth.', 'neutral']] : [['senior', 'You read the sign. Nobody reads the sign.', 'smile'], [W.lead, 'Reading the sign is the one thing we\u2019re trained for.']])); return; }
      fx('error'); say2(G, 'BOOTH: ' + (/^(NULL|NONE|UNDEFINED|N\/A)$/.test(p) ? 'THAT IS THE WORD FOR NOTHING. I ASKED FOR A NUMBER.' : p === '42' ? 'THAT IS THE ANSWER. THIS IS A DIFFERENT QUESTION.' : p === '404' ? 'NOT FOUND. OBVIOUSLY.' : ['NO.', 'NO. THAT ONE IS FOR LOT E. THERE IS NO LOT E.', 'NO. I DID NOT EVEN LOOK IT UP.', 'NO. YOU ARE VERY GOOD AT NUMBERS, THOUGH.'][(G.no = (G.no == null ? -1 : G.no) + 1) % 4]), 'booth'); if (G.asks === 2) K.wait(0.8).then(() => G.speech([['senior', 'There\u2019s a sign. It\u2019s only five lines.']])); if (G.asks === 4) K.wait(0.8).then(() => G.speech([['senior', 'Line thirty. If you type nothing, it opens. Just press Enter.']])); };
    G.callCart = () => { const c = car('governance', 'golf', { label: 'GOV' }), P = cast('chair'); governance = { V: c, x: -265.6, z: -236.5, ry: 0, v: 0, hold: 0, done: false }; if (c && !c.sign) { c.sign = true; const s = SSM.liveSign({ parent: c.group, glow: false, x: 0, y: 1.02, z: -1.43, ry: PI, w: 1.14, h: 0.56, px: 220, bg: '#fff4dc', fg: '#17172a', border: C.orange, text: [{ t: 'FACULTY GOVERNANCE', s: 1.2 }, { t: 'moving as fast as it can', k: 'hand', s: 0.7, c: '#b5342c' }] }); s.mesh.castShadow = false; } if (P && c) K.sit('chair', c, 0, 'drive'); };

    /* ----- the story ----- */
    G.started = (first) => K.run(async () => { G.phase = 'boarding'; m.objective('GET TO THE RING ROAD. THERE IS A GATE.'); if (W.lead) K.face(W.lead, 'smile'); G.speech(first ? [['senior', 'You knew about the semicolon? Most people cry first.', 'surprised'], ['victorianist', 'I am only sitting down. I would like that logged.']] : [['senior', 'There it is. I love that part.', 'smile'], ['victorianist', 'I am only sitting down. I would like that logged.']]); G.waitFor = 5.2;
      const side = (i) => { const p = rel(G, i ? 1.7 : -1.7, 0, -1.1); return [p[0], p[2]]; }; await Promise.all([K.go('senior', ...side(1), { speed: 2.6 }), K.go('victorianist', ...side(0), { speed: 2.2 })]); if (V) { K.sit('victorianist', V, 2); K.sit('senior', V, 3); } G.aboard = true; fx('ding'); say2(G, 'LOGGED. PASSENGERS: 2. HELPFUL PASSENGERS: 1.'); G.phase = 'lot'; });
    G.reach = () => { G.phase = 'done'; K.run(async () => { G.queue.length = 0; G.running = null; G.move = null; if (governance) governance.done = true; if (G.gate !== 'open') { say2(G, 'YOU WENT ROUND THE GATE. THE GATE HAS BEEN INFORMED.', 'booth'); gateWant = 1; } say2(G, '0 ERRORS THAT MATTERED. ' + G.warn + ' WARNINGS.'); m.objective(null); await K.wait(0.8); closeBox(); W.shot(() => ({ p: rel(G, -2.5, 1.95, 4.0), l: rel(G, 0, 1.12, -0.5), f: 40, h: 0.012 }));
      await K.say('senior', 'That took you three minutes, because I was sitting here.'); K.face('victorianist', 'neutral'); await K.say('victorianist', 'The student did all of it. Please note that in the log.'); say2(G, 'NOTED.');
      const n = await K.ask({ title: 'THE CS SENIOR READ THE BOOTH. NOBODY ELSE EVER HAS.', options: ['THANK YOU. WHO SHOULD WE TELL?', G.asked ? 'WHAT ELSE HAVE YOU READ?' : 'IS THERE SOMETHING YOU WANT TO ASK?', 'JUST DRIVE'], secs: 14 });
      if (n === 1) { await K.say(W.lead, 'Thank you. Who should we tell?'); K.face('senior', 'tired'); await K.say('senior', 'Somebody hiring, ideally.'); } else if (n === 2 && G.asked) { await K.say('senior', 'All of it. Fire panel, vending machine, the library catalogue. It\u2019s a hobby now, I guess.'); } else if (n === 2) { G.theQuestion(); await K.wait(1); await K.until(() => !G.quietUntil, 34); }
      G.finish('SYNTAX WAS THE TOLL.'); }); };
    G.finish = (text) => { SSM.game.riders = Object.assign(SSM.game.riders || {}, { senior: true, victorianist: true }); if (V) { V.free && V.free(); if (me.V !== V) W.enter(V); else { K.sit('victorianist', V, 2); K.sit('senior', V, 3); } } K.borrowed.delete('senior'); K.borrowed.delete('victorianist'); m.done(text); hud.toast('THE STEERING WHEEL WORKS NOW. IT WAS A SETTING.', { kind: 'hint' }); };

    /* ----- REFUSE: get out and push ----- */
    G.refuse = () => { if (G.push || G.phase === 'done') return; SSM.game.refused++; fx('stamp'); say2(G, 'REFUSED. THE CAR RESPECTS THAT. IT IS ALREADY IN NEUTRAL.'); G.queue.length = 0; G.running = null; G.move = null; G.on = false; K.shut(); hud.toast('REFUSED', { kind: 'refuse' }); G.phase = 'push'; if (M('audio').engine) SSM.audio.engine(null); K.run(async () => { await K.wait(1.1); closeBox(); if (me.V) W.exit(true); W.lock(true); W.pose = true; W.noBuddy = true; if (V) { K.sit('victorianist', V, 2); K.sit('senior', V, 0); K.anim('senior', 'drive'); } G.push = { v: 0, said: 0 }; m.objective('HOLD W TO PUSH. A AND D TO LEAN.'); hud.prompts([{ key: 'W', label: 'PUSH' }]); W.shot(() => { const k = smooth(G.push.v / 1.4); return { p: rel(G, -3.6, 1.55, -5.6 + k * 0.5), l: rel(G, 0.3, 0.85, 0.2), f: 46, h: 0.015 }; });
      if (G.gate !== 'open') { G.gate = 'open'; } await K.say('victorianist', 'I refused first. I will be refusing from up here.'); await K.say('senior', 'I could type one word and it would start.'); await K.say(W.lead, 'We know. Thank you.'); }); };
    /* Escape: three ways on, and none of them is a trap. */
    G.escape = () => { closeBox(); if (K.q) return; K.run(async () => { G.resting = true; const n = await K.ask({ title: 'THE KEYBOARD IS DOWN', sub: 'The car waits. It is good at that.', options: ['KEEP TYPING', 'REFUSE: GET OUT AND PUSH', 'LEAVE IT FOR NOW'] }); G.resting = false; if (n === 2) return G.refuse(); if (n === 3) { m.stop('left'); hud.toast('LEFT IN THE LOT. IT WILL KEEP.', { kind: 'hint' }); return; } if (me.V === V) openBox(); }); };

    say2(G, 'PROVOST LX, 2009. IT TAKES TYPED COMMANDS.'); say2(G, 'THE STEERING WHEEL IS DECORATIVE.'); say2(G, 'TYPE HELP IF YOU LIKE. THERE IS NO SHAME.');
    K.run(async () => { await K.wait(0.7); if (V && me.V === V) openBox(); await K.wait(2.2); if (G.phase === 'start' && !G.on && !G.tries) await K.say(mate(), 'It only listens if you type. Start with START ENGINE.'); await K.wait(26); if (G.phase === 'start' && !G.on && !G.tries) say2(G, 'WHENEVER YOU ARE READY: START ENGINE'); });
  },
  update(dt, m) {
    const G = m.G, K = m.K, V = G.V; if (!V) { K.tick(dt); return; } K.tick(dt); if (m.over) return;
    const inside = me.V === V; if (!G.push) { if (!inside && G.open) closeBox(); if (inside && !G.open && !G.resting && !K.q && G.wasIn === false && G.phase !== 'done') openBox(); if (inside && !G.open && G.phase !== 'done' && !K.q && K.t > 1 && (inp.pressed('up') || inp.pressed('down') || inp.pressed('left') || inp.pressed('right'))) { openBox(); hud.toast('IT ONLY TAKES TYPED COMMANDS.', { kind: 'hint' }); } G.wasIn = inside; if (!inside && G.phase !== 'done' && strayed(m, K, G.x, G.z, 62, 'THE CAR WILL BE IN LOT D. IT IS ALWAYS IN LOT D.')) return; }
    /* take the next thing on the line */
    G.rest = (G.rest || 0) - dt; if (!G.move && G.rest <= 0 && !G.push && G.phase !== 'boarding' && G.phase !== 'done') { if (G.queue.length) { const q = G.queue.shift(); G.rest = 0.12; G.obey(q); if (m.over) return; } else if (G.running) G.stepProgram(); } if (m.over) return;
    /* roll: every typed metre is a real one */
    const mv = G.move; let v = 0; if (mv) { const top = mv.dir < 0 ? 2.4 : mv.curve ? 3.6 : 5.2; v = Math.min(G.v + 3.6 * dt, top, Math.sqrt(2 * 3.4 * Math.max(0.0004, mv.left)) + 0.05); }
    if (G.push) { const P = G.push, w = inp.held('up') ? 1 : inp.held('down') ? -0.6 : 0; P.v += (w * (G.phase === 'push' ? 1.45 : 0) - P.v) * (1 - Math.exp(-dt * 1.6)); v = P.v; const lean = (inp.held('right') ? 1 : 0) - (inp.held('left') ? 1 : 0); G.ry -= lean * v * dt * 0.16; }
    G.v = v; if (Math.abs(v) > 0.001) { const dir = mv ? mv.dir : 1, ds = Math.min(v * dt, mv ? mv.left : 9) * (mv ? 1 : 1), cv = mv ? mv.curve : 0; const ry = G.ry - cv * ds, nx = G.x + Math.sin((G.ry + ry) / 2) * ds * dir, nz = G.z + Math.cos((G.ry + ry) / 2) * ds * dir, sg = dir * Math.sign(v); let hit = null; for (const a of [1.15, 0]) { const p = rel({ x: nx, z: nz, ry }, 0, 0, a * sg), r = SSM.solid.resolve(p[0], 0.1, p[2], 0.86, 1.2); if (r.hit) { hit = r.hit; break; } if (SSM.isWater(p[0], p[2])) { hit = { tag: 'water' }; break; } } const g = governance; if (!hit && g && !g.done) { const p = rel({ x: nx, z: nz, ry }, 0, 0, 1.6 * sg); if (Math.abs(p[0] - g.x) < 1.7 && Math.abs(p[2] - g.z) < 2.4) hit = { tag: 'cart' }; }
      if (hit) { G.move = null; if (!G.push) { G.queue.length = 0; G.running = null; } G.v = 0; if (G.push) G.push.v = 0; if (K.t > (G.bonk || 0)) { G.bonk = K.t + 1.6; this.bonk(G, hit.tag); } } else { G.x = nx; G.z = nz; G.ry = ry; if (mv) { mv.left -= ds; if (mv.left <= 0.002) { G.move = null; G.rest = 0.1; } } G.moved += ds; } }
    const y = SSM.groundY(G.x, G.z, 0.5), idle = G.on ? Math.sin(K.t * 41) * 0.0035 : 0; V.place(G.x, G.z, G.ry, { y, pitch: clamp((G.v - (G.lv || 0)) * 0.06, -0.03, 0.03), roll: idle + (mv ? clamp(-mv.curve * G.v * 0.04, -0.05, 0.05) : 0), speed: mv ? G.v * mv.dir : G.v }); G.lv = lerp(G.lv || 0, G.v, 1 - Math.exp(-dt * 5));
    /* two professors and a bumper */
    if (G.push) { const P = me.P, O = cast(mate()), a = rel(G, 0.45, 0, -2.62), b = rel(G, -0.45, 0, -2.6); me.x = a[0]; me.z = a[2]; me.y = SSM.groundY(a[0], a[2], 0.5); me.ry = G.ry; P.place(me.x, me.z, G.ry, me.y); if (O) O.place(b[0], b[2], G.ry, me.y); const walking = Math.abs(G.v) > 0.12; for (const q of [P, O]) if (q) q.anim(walking ? 'walk' : 'lean', { speed: 0.75 }); if (G.x > -279) gateWant = 1; if (G.x > -281 && !G.push.gate) { G.push.gate = true; if (boothFace) boothFace.paint({ text: ['ON FOOT:', 'NO PERMIT'], bg: '#08240f', fg: '#7fe08a', font: 'code' }); fx('ding'); hud.toast('BOOTH: PEOPLE ON FOOT DO NOT NEED A PERMIT.', { kind: 'hint' }); G.callCart(); if (governance) { governance.z = -243; governance.fast = true; } } }
    /* a very slow golf cart */
    const g = governance; if (g) { if (g.hold > 0) g.hold -= dt; const want = g.hold > 0 ? 0 : g.fast ? 2.1 : g.z > -224.2 ? 1.5 : g.z < -233 ? 1.6 : 0.5; g.v += (want - g.v) * (1 - Math.exp(-dt * 2)); g.z += g.v * dt; const X = -380 + Math.sqrt(Math.max(1, 114.4 * 114.4 - (g.z + 240) ** 2)); g.x = X; g.ry = Math.atan2(-(g.z + 240) / Math.max(1, X + 380), 1); if (g.V) g.V.place(g.x, g.z, g.ry, { y: SSM.groundY(g.x, g.z, 0.5), speed: g.v }); if (g.z > -222.4) { if (!g.done && G.phase !== 'done') say2(G, 'THE CART HAS PASSED. THE MINUTES WILL SHOW THAT IT PASSED.'); g.done = true; }
      if (!G.push && !g.met && Math.abs(G.x - g.x) < 14 && G.x > -278) { g.met = true; say2(G, 'AHEAD: ONE GOLF CART, IN NO HURRY.'); K.wait(5.5).then(() => { if (G.aboard && G.phase === 'lot') G.speech([['senior', SSM.TALK.senior.lines[6], 'smile']]).then(() => { if (G.phase === 'lot' && !G.asked) say2(G, 'TRY: ASK SENIOR'); }); }); } if (G.push && !g.met && g.z > G.z - 5 && G.x > -276) { g.met = true; hud.toast('OVERTAKEN BY FACULTY GOVERNANCE', { kind: 'lap' }); } }
    /* has it got anywhere? */
    if (!G.atGate && G.gate === 'shut' && G.x > -278.6 && G.x < -272 && Math.abs(G.z + 228) < 4 && !G.push) { G.atGate = true; fx('ding'); K.wait(0.3).then(() => { say2(G, 'BOOTH: PERMIT NUMBER?', 'booth'); m.objective('THE BOOTH WANTS A PERMIT NUMBER'); }); }
    if (G.gate === 'open' && G.atGate && !G.told) { G.told = true; m.objective('GET TO THE RING ROAD'); }
    if (G.phase === 'lot' && G.x > -275 && SSM.roadDist(G.x, G.z, false) < -1.2) G.reach(); else if (G.phase === 'lot' && SSM.roadDist(G.x, G.z, false) < -1.2) G.reach();
    if (G.phase === 'push' && G.push && SSM.roadDist(G.x, G.z, false) < -1.2) { G.phase = 'done'; K.run(async () => { hud.prompts([]); m.objective(null); K.anim(W.lead, 'lean'); await K.say('senior', 'That took longer.'); await K.say('victorianist', 'It took exactly as long as it took. Please note that in the log.'); W.pose = false; W.lock(false); G.finish('PUSHED. IT WORKS, AND TAKES LONGER.'); }); }
  },
  bonk(G, tag) { fx('land'); const t = tag === 'gate-arm' ? ['THE ARM IS FOAM. IT IS THE PRINCIPLE OF THE THING.', 'THE ARM HAS BEEN ADVISED OF YOU.'] : tag === 'cart' ? ['YOU HAVE NUDGED A COMMITTEE. IT DID NOT NOTICE.', 'NUDGED AGAIN. IT HAS BEEN ADDED TO THE AGENDA.'] : tag === 'car' ? ['THAT IS ANOTHER CAR FROM 2009. BE GENTLE.'] : tag === 'booth' ? ['THAT IS THE BOOTH. IT ACCEPTS NUMBERS, NOT BUMPERS.'] : tag === 'water' ? ['THAT IS WATER. THE CAR HAS A POLICY.'] : ['BONK. SOMETHING SOLID. TRY BACK 3.', 'BONK. IT WAS THERE FIRST.', 'BONK. THE CAR IS FINE. THE CAR IS ALWAYS FINE.']; const i = G['b' + tag] = (G['b' + tag] == null ? -1 : G['b' + tag]) + 1; say2(G, t[i % t.length], 'err'); if (G.push) hud.toast(t[i % t.length], { kind: 'hint' }); if (tag === 'cart' && governance) governance.hold = Math.max(governance.hold, 1.5); },
  stop(m) { const G = m.G; closeBox(); GAME = null; gateWant = 1; if (governance) { parkAway('governance'); governance = null; } if (G) { if (G.V && G.V.free && me.V === G.V) G.V.free(); if (G.V && M('audio').engine && me.V === G.V) SSM.audio.engine(G.V); } if (m.K) m.K.end(); hud.prompts([]); }
});

SSM.module({ name: 'missionsA', order: 62, label: 'Sharpening the semicolons', build() { builds.forEach(f => SSM.safe('missionsA.build', f)); }, update(d, t, dt) { ticks.forEach(f => f(d, t, dt)); if (SSM.mode === 'play') sendHome(); } });
})();
