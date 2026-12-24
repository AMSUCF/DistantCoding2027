/* play.js: TAKE THE WHEEL. Walking, driving, talking, and starting missions.

   Two professors, one player. You control one of them; the other tags along and
   rides in the passenger seat. Tab passes the microphone.

   Nobody in this town can be talked round. A conversation has four moves: listen,
   ask, answer honestly, walk away. The score is the number of questions you have
   been asked, not the number of people you have convinced (there is no such number).

   Keys:  W A S D move or steer     mouse or right stick  look     Shift run     Space jump or handbrake
          E use, talk, get in or out     Tab pass the mic     F syllabus cannon    R read something
          Q radio     H horn     C camera     M map     J journal     P autopilot     Esc pause */
'use strict';
(() => {
const { clamp, lerp, smooth } = SSM, PI = Math.PI, L = SSM.layout, V3 = THREE.Vector3;
const M = (n) => SSM[n] || {}, inp = SSM.input;
const hud = new Proxy({}, { get: (o, k) => (...a) => { const h = M('hud'); return h[k] ? SSM.safe('hud.' + k, () => h[k](...a)) : undefined; } });
const fx = (n, o) => { if (M('audio').fx) SSM.audio.fx(n, o || {}); };
const cast = (id) => M('people').cast && M('people').cast[id];
const turn = (a, b, k) => { let d = (b - a) % (PI * 2); if (d > PI) d -= PI * 2; if (d < -PI) d += PI * 2; return a + d * k; };
const W = SSM.play = { lead: 'salter', active: null, spots: [], locked: 0, garage: [], started: false };
const me = W.player = { P: null, V: null, x: 0, y: 0, z: 0, ry: 0, speed: 0, vy: 0, air: 0, water: false };
const other = () => W.lead === 'salter' ? 'murray' : 'salter';

/* ---------------------------------------------------------------- timers that follow game time */
const waits = []; W.wait = (s) => new Promise(r => waits.push({ at: SSM.wall + s, r }));
W.run = (fn) => Promise.resolve().then(fn).catch(e => { if (e !== STOP) { SSM.issues.push('play.run ' + (e && e.message)); console.error(e); } });
const STOP = W.STOP = { stop: true };
/* A line of dialogue: caption, moving mouth, and a promise that ends when it has been read. */
let sayToken = 0;
W.say = (id, text, secs) => { const c = SSM.CAST[id] || { name: id, color: '#fff' }, P = cast(id), n = ++sayToken, t = secs || Math.max(1.6, text.split(/\s+/).length / 2.7 + 0.7); hud.caption({ who: c.short || c.name, text, color: c.color }); if (P && P.talk) P.talk(true); return W.wait(t).then(() => { if (SSM.mode !== 'play') return; if (P && P.talk) P.talk(false); if (n === sayToken) hud.caption(null); }); };
W.hint = (t) => hud.toast(t, { kind: 'hint' });
W.near = (x, z, r) => Math.hypot(me.x - x, me.z - z) < r;
/* Walk away from whatever job is on: the same as BACKSPACE, for somebody without one. */
W.leave = () => { const m = W.active; if (!m) return; if (W.typingBox && W.putDown) return W.putDown(); inp.key('Backspace', true); inp.key('Backspace', false); if (W.active === m) m.stop('left'); };
W.lock = (v) => { W.locked = v ? 1 : 0; if (me.V && v) Object.assign(me.V.ctrl, { throttle: 0, steer: 0, brake: 1, hand: false }); };
W.shot = (fn) => { W.shotFn = fn; };

/* ---------------------------------------------------------------- spots: press E here */
W.interact = (o) => { const s = Object.assign({ r: 3, y: null, when: null, key: 'use' }, o); s.remove = () => { const i = W.spots.indexOf(s); if (i >= 0) W.spots.splice(i, 1); }; W.spots.push(s); return s; };

/* ---------------------------------------------------------------- missions */
SSM.missions = SSM.missions || []; SSM.mission = (m) => { SSM.missions.push(m); return m; };
W.begin = (def) => { if (W.active) W.active.stop('left'); const bin = [], m = { def, t: 0, limit: null, over: false,
    objective: (t) => hud.objective(t), prop: (o) => { SSM.scene.add(o); bin.push(() => SSM.scene.remove(o)); return o; }, spot: (o) => { const s = W.interact(o); bin.push(() => s.remove()); return s; }, clean: (fn) => bin.push(fn), timer: (s) => { m.limit = s; if (s == null) hud.clock(null); },
    stop: (why) => { if (m.over) return; m.over = true; if (def.stop) SSM.safe('mission.' + def.id + '.stop', () => def.stop(m, why)); bin.forEach(f => SSM.safe('mission.clean', f)); W.active = null; W.lock(false); W.shot(null); hud.card(null); hud.choice(null); hud.clock(null); hud.objective(null); if (M('audio').silence) SSM.audio.silence(false); refresh(); },
    done: (text) => { if (m.over) return; SSM.game.done[def.id] = true; m.stop('done'); hud.title({ kicker: def.state == null ? 'DONE' : 'STATE ' + (def.state + 1) + ' OF 7', big: def.name, small: text || 'THAT WILL DO' }, 3.4); fx('fanfare'); if (def.state != null) { SSM.game.state = Math.max(SSM.game.state, Math.min(6, def.state + 1)); progress(); } SSM.emit('missiondone', def); },
    fail: (text) => { if (m.over) return; m.stop('fail'); hud.toast(text || 'TRY AGAIN. NOBODY IS GRADING.', { kind: 'refuse' }); fx('error'); } };
  W.active = m; hud.title({ kicker: def.state == null ? 'ODD JOB' : 'STATE ' + (def.state + 1) + ' OF 7', big: def.name, small: def.brief || '' }, 3); fx('jump'); if (def.state != null) { SSM.game.state = def.state; dress(def.state); } refresh(); SSM.safe('mission.' + def.id + '.start', () => def.start(m)); return m; };
const doneStates = () => SSM.STATES.map((s, i) => SSM.missions.some(d => d.state === i && SSM.game.done[d.id]));
const refresh = () => { hud.state(SSM.game.state, doneStates()); };
/* The car, the billboards and the weather keep up with how far the machine has got. */
const dress = (n) => { const h = M('vehicles').hero; if (h && h.stage) h.stage(n === 5 ? 5 : n); if (M('town').setLearn) SSM.town.setLearn(n); };
const progress = () => { const n = SSM.game.state; dress(n); const wall = [0.12, 0.18, 0.24, 0.34, 0.5, 0.7, 0.1][n]; if (M('sky').preset && !W.active) { SSM.sky.preset(n === 6 ? 'dawn' : n >= 4 ? 'dusk' : 'golden', 6); SSM.sky.set({ wall }, 6); } };

/* ---------------------------------------------------------------- getting in and out */
W.enter = (V) => { if (!V || me.V === V) return; if (me.V) W.exit(true); me.V = V; V.free(); V.path = null; const P = me.P; P.stop(); P.sit(V, 0); P.anim('drive'); const O = cast(other()); if (V.seats && V.seats[1] && O) { O.stop(); O.show(true); O.sit(V, 1); buddyIn = true; } else buddyIn = false; if (V === M('vehicles').hero) ['victorianist', 'senior'].forEach((id, i) => { if (SSM.game.riders && SSM.game.riders[id]) { const R = cast(id); R.show(true); R.sit(V, 2 + i); } }); if (M('audio').engine) SSM.audio.engine(V); if (V.lights) V.lights(null) /* on when it is dark or wet */; fx('ding'); cam.yaw = V.ry + PI; cam.idle = 9; };
W.exit = (quiet) => { const V = me.V; if (!V) return; Object.assign(V.ctrl, { throttle: 0, steer: 0, brake: 1, hand: true }); me.V = null; if (M('audio').engine) SSM.audio.engine(null); let best = null; for (const side of [-1.7, 1.7, -2.6, 2.6]) { const x = V.x - Math.cos(V.ry) * side, z = V.z + Math.sin(V.ry) * side, r = SSM.solid.resolve(x, V.y, z, 0.35); if (!r.hit) { best = [x, z]; break; } } best = best || [V.x, V.z + 2]; me.x = best[0]; me.z = best[1]; me.y = SSM.groundY(me.x, me.z, V.y + 0.5); if (SSM.isWater(me.x, me.z)) me.y = Math.max(me.y, L.waterY - 1.15); me.ry = V.ry; me.vy = 0; me.P.stop(); me.P.place(me.x, me.z, me.ry, me.y); me.P.anim('idle'); const O = cast(other()); if (O && buddyIn) { const s = 1.7; O.stop(); O.place(V.x - Math.cos(V.ry) * s, V.z + Math.sin(V.ry) * s, V.ry, SSM.groundY(V.x, V.z, V.y + 0.5)); O.anim('idle'); } buddyIn = false; if (!quiet) fx('ding'); };
let buddyIn = false;
W.teleport = (x, z, ry = 0, o = {}) => { const h = M('vehicles').hero; if (o.car && h) { h.show(true); h.place(x, z, ry, { y: SSM.groundY(x, z, 9) }); h.free(); if (me.V !== h) W.enter(h); } else { if (me.V) W.exit(true); me.x = x; me.z = z; me.ry = ry; me.y = SSM.groundY(x, z, o.y == null ? 0 : o.y); me.vy = 0; me.P.place(x, z, ry, me.y); const O = cast(other()); if (O) { O.stop(); O.show(true); O.place(x + 1.2, z - 0.8, ry); } } cam.yaw = ry + PI; cam.snap = true; };
W.swap = () => { if (W.locked) return; const a = cast(W.lead); W.lead = other(); SSM.game.driver = W.lead; me.P = cast(W.lead); if (me.V) { me.P.sit(me.V, 0); me.P.anim('drive'); a.sit(me.V, 1); a.anim('sit'); buddyIn = true; } else { const p = me.P; me.x = p.x; me.y = p.y; me.z = p.z; me.ry = p.ry; me.vy = 0; p.stop(); a.stop(); } const c = SSM.CAST[W.lead]; hud.intro({ name: c.name, role: c.tagline, color: c.color }, 1.8); fx('swap'); };

/* ---------------------------------------------------------------- conversations */
const heardFrom = {}; W.talking = null; let talkN = 0;
W.talk = (P, id) => W.run(async () => { const T = SSM.TALK[id]; if (!T || W.talking) return; const c = SSM.CAST[id], mine = ++talkN, live = () => mine === talkN && W.talking === id && SSM.mode === 'play'; /* false once somebody has pressed P */ W.talking = id; W.lock(true); const st = heardFrom[id] = heardFrom[id] || { n: 0, asked: false };
  me.P.stop(); me.P.anim('idle'); P.stop && P.stop(); const ang = Math.atan2(me.x - P.x, me.z - P.z); P.place(P.x, P.z, ang, P.y); me.ry = ang + PI; me.P.place(me.x, me.z, me.ry, me.y); P.look(me.P); me.P.look(P); let who = P;
  W.shot((k, t) => { const a = who.head().clone(), b = (who === P ? me.P : P).head(), dx = a.x - b.x, dz = a.z - b.z, n = Math.hypot(dx, dz) || 1, ux = dx / n, uz = dz / n; const hx = a.x, hy = a.y, hz = a.z; return { p: [hx - ux * 2.0 - uz * 0.85, hy + 0.06, hz - uz * 2.0 + ux * 0.85], l: [hx, hy - 0.1, hz], f: 36, h: 0.012 }; });
  if (!st.met) { st.met = true; hud.intro({ name: c.name, role: c.role, color: c.color }, 2.2); }
  const pick = (title, options) => new Promise(r => hud.choice({ title, sub: '', options, secs: null, onPick: r }));
  try { await W.say(id, T.lines[st.n++ % T.lines.length]); for (;;) { if (!live()) return; const n = await pick(c.name, [{ label: 'LISTEN' }, { label: st.asked ? 'ASK AGAIN' : 'ASK WHAT THEY WANT TO KNOW' }, { label: 'WALK AWAY' }]); if (!live()) return; hud.choice(null); if (n === 3) break;
      if (n === 1) { P.face(['neutral', 'skeptic', 'tired', 'smile'][st.n % 4]); await W.say(id, T.lines[st.n++ % T.lines.length]); continue; }
      P.face('worried'); await W.say(id, T.q); if (!live()) return; const first = !st.asked; st.asked = true; SSM.hear(c.name, T.q); if (first) fx('heard'); who = me.P; const a = await pick('AN HONEST ANSWER', T.replies.map(r => ({ label: r }))); if (!live()) return; hud.choice(null); if (a >= 1) await W.say(W.lead, T.replies[a - 1]); if (!live()) return; who = P; P.face('skeptic'); P.anim('shrug'); await W.wait(0.9); if (!live()) return; hud.toast('NOT PERSUADED. STILL HERE.', { kind: 'heard' }); P.anim('idle'); } }
  finally { if (live()) { hud.choice(null); hud.caption(null); W.shot(null); W.lock(false); W.talking = null; P.look(null); me.P.look(null); if (P.talk) P.talk(false); } } });
const hangouts = () => { for (const id in SSM.HANGOUTS) { const P = cast(id), h = SSM.HANGOUTS[id]; if (!P) continue; const r = SSM.solid.resolve(h[0], 0, h[1], 0.5); P.stop(); P.show(true); P.stand(r.x, r.z, Math.atan2(-r.x + L.sites.pond.x, -r.z + L.sites.pond.z)); P.anim(id === 'chair' || id === 'quiet' ? 'phone' : id === 'librarian' ? 'read' : id === 'victorianist' ? 'armsCrossed' : 'idle'); if (P.home) continue; P.home = true; W.interact({ id: 'talk-' + id, get x() { return P.x; }, get z() { return P.z; }, r: 2.8, label: 'TALK TO ' + SSM.CAST[id].name, when: () => !me.V && !W.active && P.group.visible, on: () => W.talk(P, id) }); } };

/* ---------------------------------------------------------------- reading, the cure for scrutiny */
const pile = () => Object.values(SSM.QUOTES); let readN = 0, reading = 0;
const read = () => { if (reading > 0) { reading = 0; hud.card(null); return; } hud.card(pile()[readN++ % pile().length]); reading = 9; SSM.game.read++; SSM.game.scrutiny = Math.max(0, SSM.game.scrutiny - 0.35); fx('pick'); };
const scrutinise = (n) => { SSM.game.scrutiny = clamp(SSM.game.scrutiny + n); if (SSM.game.scrutiny > 0.6 && SSM.sets && SSM.sets.chase && !SSM.sets.chase.active && !W.active) SSM.sets.chase.start(); };
W.scrutinise = scrutinise;

/* ---------------------------------------------------------------- the camera */
const cam = { yaw: 0, pitch: 0.24, dist: 4.4, far: 0, idle: 0, p: new V3(), l: new V3(), snap: true, fov: 58 };
const camera = (dt) => { const c = SSM.camera, V = me.V;
  if (W.shotFn) { const s = SSM.safe('play.shot', () => W.shotFn(0, SSM.wall)); if (s) { const n = SSM.wall, h = s.h || 0; c.position.set(s.p[0] + Math.sin(n * 1.7) * h, Math.max(s.p[1] + Math.sin(n * 2.3) * h, SSM.groundY(s.p[0], s.p[2], s.p[1]) + 0.3), s.p[2] + Math.sin(n * 1.3) * h); c.lookAt(...s.l); if (c.fov !== s.f) { c.fov = s.f; c.updateProjectionMatrix(); } SSM.focus.set(...s.l); cam.snap = true; return; } }
  const mx = inp.mx * 0.0032 + inp.look.x * dt * 2.8, my = inp.my * 0.0024 + inp.look.y * dt * 1.8; if (Math.abs(mx) + Math.abs(my) > 0.0005) cam.idle = 0; else cam.idle += dt; cam.yaw -= mx; cam.pitch = clamp(cam.pitch + my, -0.35, 1.25);
  const tx = V ? V.x : me.x, ty = (V ? V.y + 1.35 : me.y + 1.52), tz = V ? V.z : me.z, big = V ? ({ bus: 6, dump: 4, airboat: 2, van: 2 }[V.type] || 0) : 0;
  if (V && cam.idle > 0.9 && Math.abs(V.speed) > 2) { cam.yaw = turn(cam.yaw, V.ry + (V.speed > -1 ? PI : 0), 1 - Math.exp(-dt * 2.6)); cam.pitch = lerp(cam.pitch, 0.2, 1 - Math.exp(-dt * 1.5)); }
  const want = (V ? 7 + big + clamp(Math.abs(V.speed) / 40) * 2 : 4.0) * [1, 1.6, 0.62][cam.far], cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch); cam.l.set(tx, ty, tz); if (!V) { cam.l.x += Math.cos(cam.yaw) * 0.42; cam.l.z -= Math.sin(cam.yaw) * 0.42; }
  let px = cam.l.x + Math.sin(cam.yaw) * cp * want, py = cam.l.y + sp * want, pz = cam.l.z + Math.cos(cam.yaw) * cp * want; const clear = SSM.solid.ray(cam.l.x, cam.l.y, cam.l.z, px, py, pz, 0.28); cam.dist = clear < cam.dist ? clear : lerp(cam.dist, clear, 1 - Math.exp(-dt * 4)); const k = cam.dist;
  px = lerp(cam.l.x, px, k); py = lerp(cam.l.y, py, k); pz = lerp(cam.l.z, pz, k); const g = SSM.groundY(px, pz, py) + 0.4; if (py < g) py = g; if (cam.snap) { cam.p.set(px, py, pz); cam.snap = false; } else { const e = 1 - Math.exp(-dt * (V ? 9 : 16)); cam.p.x = lerp(cam.p.x, px, e); cam.p.y = lerp(cam.p.y, py, e); cam.p.z = lerp(cam.p.z, pz, e); }
  c.position.copy(cam.p); c.lookAt(cam.l); const f = V ? 58 + clamp(Math.abs(V.speed) / 38) * 16 : 56; cam.fov = lerp(cam.fov, f, 1 - Math.exp(-dt * 3)); if (Math.abs(c.fov - cam.fov) > 0.02) { c.fov = cam.fov; c.updateProjectionMatrix(); } SSM.focus.set(tx, ty - 1, tz); };
/* Behind the title screen: a slow flight over the county. */
const tour = SSM.path([[430, 60], [330, 230], [60, 200], [-160, 120], [-300, -60], [-250, -330], [0, -300], [240, -260], [420, -120]], { closed: true, radius: 90 });
const menuCam = () => { const s = SSM.wall * 9 + 260, a = tour.at(s), b = tour.at(s + 90), y = 26 + Math.sin(SSM.wall * 0.07) * 10, c = SSM.camera; c.position.set(a.x, y, a.z); c.lookAt(b.x, y * 0.42, b.z); if (c.fov !== 52) { c.fov = 52; c.updateProjectionMatrix(); } SSM.focus.set(lerp(a.x, b.x, 0.5), 0, lerp(a.z, b.z, 0.5)); };

/* ---------------------------------------------------------------- on foot */
const walk = (dt) => { const P = me.P, mv = W.locked ? { x: 0, y: 0 } : inp.move, mag = Math.min(1, Math.hypot(mv.x, mv.y)), run = inp.held('run'); let sp = 0;
  if (mag > 0.05) { const a = Math.atan2(-mv.x, mv.y), dir = cam.yaw + PI + a; me.ry = turn(me.ry, dir, 1 - Math.exp(-dt * 12)); sp = mag * (me.water ? 1.6 : run ? 6.4 : 2.5); }
  me.speed = lerp(me.speed, sp, 1 - Math.exp(-dt * (sp > me.speed ? 9 : 12))); let nx = me.x + Math.sin(me.ry) * me.speed * dt, nz = me.z + Math.cos(me.ry) * me.speed * dt; const r = SSM.solid.resolve(nx, me.y, nz, 0.34); nx = r.x; nz = r.z; const b = L.bounds; nx = clamp(nx, b.x0, b.x1); nz = clamp(nz, b.z0, b.z1);
  const g = SSM.groundY(nx, nz, me.y); if (g > me.y + 0.75 && me.air <= 0) { nx = me.x; nz = me.z; } me.x = nx; me.z = nz; const gy = SSM.groundY(nx, nz, me.y); me.water = SSM.g.water && me.y < 0.1; const floor = me.water ? Math.max(gy, L.waterY - 1.15) : gy;
  if (!W.locked && inp.pressed('jump') && me.y <= floor + 0.05 && !me.water) { me.vy = 5.4; me.air = 0.01; fx('whoosh', { vol: 0.4 }); } if (me.y > floor + 0.02 || me.vy > 0) { me.vy -= 15 * dt; me.y += me.vy * dt; me.air += dt; if (me.y <= floor) { me.y = floor; me.vy = 0; if (me.air > 0.7) fx('land'); me.air = 0; } } else { me.y = lerp(me.y, floor, 1 - Math.exp(-dt * 18)); me.vy = 0; me.air = 0; }
  P.place(me.x, me.z, me.ry, me.y); if (W.talking || W.pose) return; if (me.water) P.anim('swim'); else if (me.air > 0.12) P.anim('fall'); else if (me.speed > 3.6) P.anim('run', { speed: me.speed / 6.0 }); else if (me.speed > 0.25) P.anim('walk', { speed: me.speed / 1.9 }); else P.anim('idle'); };
/* The other professor keeps up, more or less. */
let lag = 0; const buddy = (dt) => { const O = cast(other()); if (!O || buddyIn || me.V || W.talking || W.noBuddy) return; if (SSM.isWater(O.x, O.z) && O.y < 0.1) { /* swims after you */ const dx = me.x - O.x, dz = me.z - O.z, n = Math.hypot(dx, dz) || 1, v = n > 1.9 ? 1.5 * dt : 0, a = Math.atan2(dx, dz), x = O.x + dx / n * v, z = O.z + dz / n * v; O.place(x, z, turn(O.ry, a, 1 - Math.exp(-dt * 5)), SSM.isWater(x, z) ? Math.max(SSM.groundY(x, z, 0), L.waterY - 1.15) : SSM.groundY(x, z, 0.5)); O.anim(SSM.isWater(x, z) ? 'swim' : 'idle'); lag = 0; if (n < 45) return; } lag -= dt; const d = Math.hypot(O.x - me.x, O.z - me.z); if (d > 45) { O.stop(); O.place(me.x - Math.sin(me.ry) * 4, me.z - Math.cos(me.ry) * 4, me.ry); return; } if (lag > 0) return; lag = 0.35; if (d > 3.4) { const a = Math.atan2(O.x - me.x, O.z - me.z); O.walkTo(me.x + Math.sin(a) * 1.9, me.z + Math.cos(a) * 1.9, { speed: d > 9 ? 6 : 2.4, run: d > 9 }); } };

/* ---------------------------------------------------------------- driving */
let airT = 0, wasAir = false, lastSafe = [0, 0, 0];
const drive = (dt) => { const V = me.V, c = V.ctrl, pad = inp.pad; if (!W.locked && !W.autoDrive) { const f = pad && (pad.rt || pad.lt) ? pad.rt - pad.lt : inp.move.y; c.steer = clamp(inp.move.x, -1, 1); c.hand = inp.held('jump'); if (f < -0.05 && V.speed > 1.5) { c.brake = -f; c.throttle = 0; } else { c.brake = 0; c.throttle = f; } if (inp.pressed('horn')) { fx('horn', { x: V.x, z: V.z }); SSM.emit('horn', V); } }
  me.x = V.x; me.y = V.y; me.z = V.z; me.ry = V.ry; me.speed = V.speed; const up = V.y - Math.max(SSM.groundY(V.x, V.z, V.y), SSM.isWater(V.x, V.z) ? L.waterY : -99); /* a boat on water is not in the air */ if (up > 0.6) { airT += dt; wasAir = true; } else if (wasAir) { wasAir = false; if (airT > 0.9 && !W.autoDrive) { if (!(W.active && W.active.def.id === 'claims')) hud.toast('UNSUPPORTED CLAIM: ' + airT.toFixed(1) + ' SECONDS', { kind: 'stunt' }); /* in that job, some of them are supported */ fx('land'); SSM.emit('stunt', { secs: airT, V }); } airT = 0; } };

/* ---------------------------------------------------------------- the town's own things: butterflies, vehicles to borrow */
const SPECIES = ['Spicebush Swallowtail', 'Eastern Tiger Swallowtail', 'Painted Lady', 'White Peacock', 'Monarch', 'Zebra Longwing', 'Ceraunus Blue', 'Cabbage White'];
const nature = () => { L.butterflies.forEach((b, i) => W.interact({ id: 'butterfly' + i, x: b.x, z: b.z, r: 5, label: 'PHOTOGRAPH THE BUTTERFLY', when: () => !me.V && !SSM.game.butterflies.includes(i), on: () => { SSM.game.butterflies.push(i); fx('camera'); const f = M('flora').butterflies; if (f && f[i]) f[i].taken = true; const n = SSM.game.butterflies.length; hud.toast(n + ' OF 8.  THE AGENT SAYS: ' + SPECIES[i].toUpperCase(), { kind: 'approve' }); if (i === 7) W.wait(2.4).then(() => hud.toast('ASKED AGAIN, IT SAYS: GREAT SOUTHERN WHITE', { kind: 'refuse' })); if (n === 8) W.wait(5).then(() => hud.toast('EIGHT PHOTOGRAPHS, NINE LABELS. NOBODY HAS CHECKED THEM YET.', { kind: 'heard' })); } })); };
const garage = () => { const V = M('vehicles'); if (!V.spawn || W.garage.length) return; [['scooter', -352, -210, 0.6], ['scooter', -349, -211, 0.4], ['golf', -330, -300, 2.2], ['pickup', -100, -226, PI / 2], ['airboat', -470, 336, 0], ['swan', 345, -78, PI], ['dump', -100, 262, PI / 2], ['bus', -240, 12, PI / 2], ['sedan', 300, 252, PI / 2], ['van', 140, -12, PI / 2], ['scooter', 330, 268, 0], ['golf', 470, -20, PI]].forEach(([t, x, z, ry]) => { const v = V.spawn(t, { x, z, ry }); if (v) { v.free && v.free(); v.borrow = true; W.garage.push(v); } }); };
const RIDE = { hero: 'GET IN', scooter: 'BORROW A SCOOTER', golf: 'BORROW THE GOLF CART', pickup: 'BORROW THE PICKUP', airboat: 'BORROW THE AIRBOAT', swan: 'BORROW A SWAN', dump: 'BORROW THE SLOP TRUCK', bus: 'BORROW THE CAMPUS BUS', van: 'BORROW THE VAN', sedan: 'BORROW THE RENTAL' };
const nearestRide = () => { let b = null, bd = 4.2; const all = [M('vehicles').hero].concat(W.garage); for (const v of all) { if (!v || !v.group || !v.group.visible) continue; const d = Math.hypot(v.x - me.x, v.z - me.z) - ({ bus: 3, dump: 2, airboat: 2.4 }[v.type] || 0); if (d < bd && Math.abs(v.y - me.y) < 3) { bd = d; b = v; } } return b; };

/* ---------------------------------------------------------------- where to go next */
const starts = () => SSM.missions.forEach((d) => W.interact({ id: 'start-' + d.id, x: d.x, z: d.z, r: 5.5, label: (d.state != null ? SSM.STATES[d.state].name + ': ' : '') + d.name, when: () => !W.active && !W.talking, on: () => W.begin(d) }));
let lampT = 0; const guide = (dt) => { lampT -= dt; if (lampT > 0) return; lampT = 0.25; const list = []; if (!W.active) { SSM.missions.forEach(d => list.push({ x: d.x, z: d.z, label: d.name, color: d.state != null ? SSM.STATES[d.state].color : '#fff4dc', kind: d.state != null ? 'state' : 'job', state: d.state, done: !!SSM.game.done[d.id] })); const nx = SSM.missions.filter(d => d.state != null && !SSM.game.done[d.id]).sort((a, b) => a.state - b.state)[0]; hud.objective(nx ? nx.name + '  (' + Math.round(Math.hypot(nx.x - me.x, nx.z - me.z)) + ' m)' : 'ALL SEVEN STATES. GO ANYWHERE.'); } else if (W.active.markers) list.push(...W.active.markers); hud.marker(list); beams(list); };
/* A soft column of light over each place where a mission starts. */
const pillars = []; const beams = (list) => { while (pillars.length < list.length) { const g = new THREE.CylinderGeometry(1.5, 1.5, 26, 24, 1, true); g.translate(0, 13, 0); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color() } }, vertexShader: 'varying float h; void main(){ h = position.y / 26.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform vec3 c; varying float h; void main(){ gl_FragColor = vec4(c, 0.5 * pow(1.0 - h, 3.0)); }' }); const o = new THREE.Mesh(g, m); o.frustumCulled = true; SSM.scene.add(o); pillars.push(o); } pillars.forEach((o, i) => { const q = list[i]; o.visible = !!q && !q.done && SSM.mode === 'play' && Math.hypot(q.x - me.x, q.z - me.z) < 420; if (q) { o.position.set(q.x, SSM.groundY(q.x, q.z, q.y == null ? 0 : q.y), q.z); o.material.uniforms.c.value.set(q.color || '#ffb24d'); } }); };

/* ---------------------------------------------------------------- the loop */
let prompt = '', cannonT = 0;
const actions = (dt) => { if (W.locked) { if (prompt) { prompt = ''; hud.prompts([]); } return; } let best = null, bd = 1e9; for (const s of W.spots) { const d = Math.hypot(s.x - me.x, s.z - me.z); if (d < s.r && d < bd && (s.y == null || Math.abs(s.y - me.y) < 2.5) && (!s.when || SSM.safe('spot', () => s.when()))) { bd = d; best = s; } } const rideable = !me.V && nearestRide(), list = [];
  if (best) list.push({ key: 'E', label: best.label }); else if (rideable) list.push({ key: 'E', label: RIDE[rideable.type] || 'GET IN' }); else if (me.V && (Math.abs(me.V.speed) < 9 || !SSM.touch.on /* on a phone this would be a button that does nothing, in front of the road */)) list.push({ key: 'E', label: Math.abs(me.V.speed) < 9 ? 'GET OUT' : 'SLOW DOWN TO GET OUT' }); const sig = list.map(p => p.label).join('|'); if (sig !== prompt) { prompt = sig; hud.prompts(list); }
  if (inp.pressed('use')) { if (best) best.on(); else if (rideable) W.enter(rideable); else if (me.V && Math.abs(me.V.speed) < 9) W.exit(); }
  if (inp.pressed('swap')) W.swap(); if (inp.pressed('read')) read(); if (inp.pressed('camera')) cam.far = (cam.far + 1) % 3; if (inp.pressed('map')) hud.screen('map'); if (inp.pressed('journal')) hud.screen('journal');
  if (inp.pressed('radio') && M('audio').stations) { const s = SSM.audio.stations, ids = s.map(q => q.id).concat(null); W.dial = ((W.dial == null ? 0 : W.dial) + 1) % ids.length; SSM.audio.station(ids[W.dial]); hud.radio(ids[W.dial] ? s[W.dial] : { name: 'OFF', tag: 'the sound of your own thoughts' }); }
  cannonT -= dt; if (inp.held('cannon') && cannonT <= 0 && SSM.sets && SSM.sets.papers) { cannonT = 0.32; const a = cam.yaw + PI, up = clamp(0.32 - cam.pitch * 0.6, 0.02, 0.9); SSM.sets.papers.burst(me.x + Math.sin(a) * 0.8, me.y + (me.V ? 1.7 : 1.35), me.z + Math.cos(a) * 0.8, Math.sin(a), up, Math.cos(a), 26); fx('whoosh'); fx('typewriter', { vol: 0.4 }); if (!me.V) me.ry = a; scrutinise(0.02); } };

const begin = (d) => { prompt = ''; if (W.kept) { /* and give it back: what was done, chosen and heard, plus anything heard since */ const now = SSM.game, heard = W.kept.heard.concat(now.heard.filter(h => !W.kept.heard.some(q => q.q === h.q))); Object.assign(now, W.kept, { votes: now.votes, heard }); W.kept = null; }
  if (!W.started) { W.started = true; starts(); nature(); } garage(); const P0 = SSM.params; me.P = cast(W.lead); if (!me.P) return; hud.mode('play'); W.dial = 0; for (const id in M('people').cast) { const p = cast(id); if (p) { p.stop(); p.show(false); } } hangouts(); me.P.show(true); cast(other()).show(true); const h = M('vehicles').hero; const V = M('vehicles');
  if (V.traffic) V.traffic.set(SSM.quality.traffic); if (M('people').crowd) SSM.people.crowd.set(SSM.quality.crowd); if (d && d.x != null) { h.show(true); h.free && h.free(); me.V = null; W.enter(h); } else { me.V = null; if (h) { h.show(true); h.place(-288, -228, PI / 2, { y: 0 }); h.free && h.free(); h.stage && h.stage(SSM.game.state); } W.teleport(-297.5, -230.6, 1.32); } SSM.game.riders = { victorianist: false, senior: false }; progress(); refresh(); cam.snap = true; if (M('audio').station) SSM.audio.station('citrus');
  if (!SSM.store.get('taught', false)) { SSM.store.set('taught', true); W.hint(SSM.tell('W A S D to move.  E to use.  M for the map.  P for autopilot.', 'Left thumb moves. Right thumb looks. Tap the yellow words to use things.')); } };
const end = () => { /* the ten minutes start from nothing, so put the player's own game aside */ W.kept = JSON.parse(JSON.stringify(SSM.game)); if (W.active) W.active.stop('left'); W.talking = null; talkN++; W.lock(false); W.shot(null); if (me.V) { const c = me.V.ctrl; if (c) Object.assign(c, { throttle: 0, steer: 0, brake: 1 }); } me.V = null; buddyIn = false; hud.prompts([]); hud.marker([]); hud.card(null); hud.choice(null); hud.caption(null); pillars.forEach(o => { o.visible = false; }); if (M('audio').engine) SSM.audio.engine(null); if (SSM.sets && SSM.sets.chase && SSM.sets.chase.active) SSM.sets.chase.stop(); for (const id in (M('people').cast || {})) { const p = cast(id); if (p) { p.stop(); p.show(false); } } W.garage.forEach(v => { }); if (document.pointerLockElement) document.exitPointerLock(); };

SSM.module({ name: 'play', order: 80, label: 'Hiding the bodies of literature', api: W, build() { me.P = cast(W.lead); beams([{ x: 0, z: 0 }]); /* one pillar of light, still switched off, so that the first real one does not hold up the picture */ }, update(d, t, dt) {
  /* a paused game pauses its conversations */ if (W.paused && SSM.mode === 'play') for (const w of waits) w.at += dt;
  for (let i = waits.length - 1; i >= 0; i--) if (SSM.wall >= waits[i].at) waits.splice(i, 1)[0].r(); if (SSM.mode === 'menu') { menuCam(); return; } if (SSM.mode !== 'play' || !me.P) return; if (W.paused) return;
  if (inp.pressed('pause')) { hud.screen('pause'); } if (inp.pressed('auto') && (!W.typingBox || SSM.touch.on)) { SSM.setMode('auto', { from: 'play' }); SSM.auto.left ? SSM.auto.resume() : SSM.auto.start(0); return; }
  if (me.V) drive(dt); else walk(dt); buddy(dt); actions(dt); guide(dt); if (reading > 0) { reading -= dt; if (reading <= 0) hud.card(null); } SSM.game.scrutiny = Math.max(0, SSM.game.scrutiny - dt * 0.004); SSM.game.bill += dt * (0.01 + 0.03 * SSM.game.state);
  const m = W.active; if (m) { m.t += dt; if (m.limit != null) { m.limit -= dt; hud.clock(Math.max(0, m.limit)); if (m.limit <= 0) { m.limit = null; m.fail('OUT OF TIME. IT WAS ALWAYS GOING TO BE CLOSE.'); } } if (!m.over && m.def.update) SSM.safe('mission.' + m.def.id + '.update', () => m.def.update(dt, m)); } camera(dt); } });

SSM.on('mode', (e) => { if (e.from === 'play' && e.to !== 'play') SSM.safe('play.end', end); if (e.to === 'play' && e.from !== 'play') { W.paused = false; SSM.safe('play.begin', () => begin(e.data)); } });
SSM.on('menu', (m) => { if (m.pick === 'play') SSM.setMode('play'); if (m.pick === 'menu') { if (SSM.auto.on) { SSM.auto.left = SSM.auto.done ? 0 : SSM.auto.t; SSM.auto.stop(); } SSM.setMode('menu'); hud.mode('menu'); } });
SSM.on('crash', (e) => { if (SSM.mode === 'play' && e.v === me.V && e.speed > 6) { scrutinise(clamp(e.speed / 90)); } });
const PTR = () => { const c = SSM.renderer && SSM.renderer.domElement; if (SSM.mode === 'play' && !W.talking && !W.locked && c && c.requestPointerLock && !document.pointerLockElement) { const p = c.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } };
addEventListener('pointerdown', (e) => { if (e.target && e.target.id === 'view' && e.pointerType !== 'touch') PTR(); });
SSM.on('ready', () => { if (SSM.params.has('play')) { SSM.setMode('play'); const at = (SSM.params.get('play') || '').split(',').map(Number); if (at.length > 1 && me.P) W.teleport(at[0], at[1], at[2] || 0); } });
})();
