/* missions-b.js: three missions to play.

   State 5, ORCHESTRATE   TWELVE CARS, ONE CASTLE   you write the instructions, six cars go out, then somebody has to check
   State 6, JUDGE         THE EYE                   the storm, a flashlight, and seven things you could not see from the castle
   State 7, READ          WHICH IS IT?              a butterfly, two labels, a borrowed magnifier, and no answer

   EVERY LINE OF DIALOGUE IN THIS FILE IS A DRAFT for the presenters to rewrite,
   apart from the ones that come out of story.js (marked "story.js" where they
   are used). Quotations only ever come from SSM.QUOTES, with their source.

   How a mission is written here. start(m) runs a script from top to bottom: say
   this, wait, ask that. Leaving at any moment (Backspace, or P for the autopilot)
   stops the script where it is and puts everything back. Nothing here can trap
   the player, and refusing always leads somewhere. */
'use strict';
(() => {
const T = THREE, { clamp, lerp, smooth, easeOut, rng, C } = SSM, PI = Math.PI, L = SSM.layout, S = L.sites, W = SSM.play, inp = SSM.input;
if (!W || !SSM.mission) return;

/* ================================================================ TOOLS shared by the three missions */
const M = (n) => SSM[n] || {}, me = W.player, NOTHING = new Proxy({}, { get: () => () => {} });
const hud = new Proxy({}, { get: (o, k) => (...a) => { const h = M('hud'); return h[k] ? SSM.safe('hud.' + String(k), () => h[k](...a)) : undefined; } });
const fx = (n, o) => { if (M('audio').fx) SSM.audio.fx(n, o || {}); };
const sets = (n) => (SSM.sets && SSM.sets[n]) || NOTHING;
const who = (id) => M('people').cast && M('people').cast[id];
const LEAD = () => W.lead, PAL = () => W.lead === 'salter' ? 'murray' : 'salter';
const hyp = Math.hypot, mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const toward = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const clockText = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
/* A point beside something: metres to its right, up, and ahead of it. */
const rel = (o, right, up, ahead) => { const s = Math.sin(o.ry), c = Math.cos(o.ry); return [o.x + s * ahead - c * right, (o.y || 0) + up, o.z + c * ahead + s * right]; };
const headAt = (P) => { if (!P || !P.head) return [me.x, me.y + 1.6, me.z]; const v = P.head(); return [v.x, v.y, v.z]; };
/* Close-up of one person: `side` metres to their right, `dist` metres in front, slowly pushing in. */
const closeOn = (id, side = 0.7, dist = 2, f = 36, drop = 0.1) => { const t0 = SSM.wall; return () => { const P = who(id), h = headAt(P), d = dist * (1 - 0.1 * smooth((SSM.wall - t0) / 7)); return { p: rel({ x: h[0], y: h[1], z: h[2], ry: P ? P.ry : me.ry }, side, 0.03, d), l: [h[0], h[1] - drop, h[2]], f, h: 0.012 }; }; };
/* A slow move from one view to another. */
const drift = (p0, p1, l0, l1, f = 45, secs = 8) => { const t0 = SSM.wall; return () => { const k = smooth((SSM.wall - t0) / secs); return { p: mix3(p0, p1, k), l: mix3(l0, l1, k), f, h: 0.01 }; }; };
/* A camera that glides: tell it where to be, and it gets there without a jolt. */
const glider = () => { const now = [0, 0, 0, 0, 0, 0, 50], vel = [0, 0, 0, 0, 0, 0, 0], to = [0, 0, 0, 0, 0, 0, 50]; let last = SSM.wall;
  const g = { slow: 1.1, go(p, l, f = 50, slow = 1.1) { p.concat(l, f).forEach((v, i) => { to[i] = v; }); g.slow = slow; }, cut(p, l, f = 50) { g.go(p, l, f); for (let i = 0; i < 7; i++) { now[i] = to[i]; vel[i] = 0; } },
    shot() { const dt = clamp(SSM.wall - last, 0, 0.1); last = SSM.wall; const w = 2 / g.slow, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x); for (let i = 0; i < 7; i++) { const d = now[i] - to[i], q = (vel[i] + w * d) * dt; vel[i] = (vel[i] - w * q) * e; now[i] = to[i] + (d + q) * e; } return { p: [now[0], now[1], now[2]], l: [now[3], now[4], now[5]], f: now[6], h: 0.02 }; } }; return g; };

/* The script-runner. Every promise it hands out goes quiet once the mission is over. */
const script = (m) => {
  const waiting = [], borrowed = {}; let line = null, wash = null, want = null, resend = 0, ask = null;
  const alive = () => { if (m.over) throw W.STOP; };
  const endLine = () => { if (!line) return; const l = line; line = null; if (l.P && l.P.talk) l.P.talk(false); hud.caption(null); l.r(); };
  const s = {
    alive, run: (fn) => W.run(fn),
    /* Wait some seconds, or until something is true. */
    wait: async (t) => { alive(); await W.wait(t); alive(); },
    until: (test) => { alive(); return new Promise(r => waiting.push({ test, r })).then(alive); },
    /* One line of dialogue. E or Space moves on while the player is standing still for a scene. */
    say: (id, text, secs) => { alive(); endLine(); const c = SSM.CAST[id] || { name: id, color: '#fff4dc' }, P = who(id), n = text.split(/\s+/).length; hud.caption({ who: c.short || c.name, text, color: c.color }); if (P && P.talk) P.talk(true); return new Promise(r => { line = { P, r, t: secs || Math.max(1.8, n / 2.6 + 0.8), age: 0 }; }).then(alive); },
    /* A question with up to three answers. Gives back 1, 2 or 3. */
    pick: (title, sub, options) => { alive(); return new Promise(r => { ask = M('hud').choice ? null : r; hud.choice({ title, sub: sub || '', options: options.map(o => typeof o === 'string' ? { label: o } : o), secs: null, onPick: r }); }).then(n => { ask = null; hud.choice(null); alive(); fx('pick'); return n; }); },
    fade: (to, secs, color = '#04070a') => { alive(); return new Promise(r => { wash = { from: s.dark || 0, to, t: 0, d: Math.max(0.01, secs), color, r }; }).then(alive); }, dark: 0,
    /* What the keys do while the ordinary controls are locked. null hands the corner of the screen back. */
    keys: (list) => { if (want && !list) hud.prompts([]); want = list; resend = list ? 3 : 0; },
    /* Borrow somebody from around town and stand them here. They go home afterwards. */
    stand: (id, x, z, at, anim = 'idle', face = 'neutral') => { const P = who(id); if (!P) return null; if (!borrowed[id]) borrowed[id] = { x: P.x, z: P.z, ry: P.ry, on: P.group ? P.group.visible : false }; const ry = typeof at === 'number' ? at : toward({ x, z }, at); P.stop(); P.show(true); P.stand(x, z, ry); P.anim(anim); P.face(face); P.look(null); return P; },
    tick(dt) {
      if (line) { line.age += dt; if (line.age >= line.t || (W.locked && line.age > 0.35 && (inp.pressed('use') || inp.pressed('jump')))) endLine(); }
      if (ask) ['one', 'two', 'three'].forEach((k, i) => { if (ask && inp.pressed(k)) ask(i + 1); });
      if (wash) { wash.t += dt; const k = clamp(wash.t / wash.d); s.dark = lerp(wash.from, wash.to, smooth(k)); hud.fade(s.dark, wash.color); if (k >= 1) { const r = wash.r; wash = null; r(); } }
      if (resend > 0) { resend--; hud.prompts(want); }
      for (let i = waiting.length - 1; i >= 0; i--) if (waiting[i].test()) waiting.splice(i, 1)[0].r(); }
  };
  m.clean(() => { if (line && line.P && line.P.talk) line.P.talk(false); line = null; hud.caption(null); hud.fade(0); if (want) hud.prompts([]); W.noBuddy = false; W.pose = false;
    for (const id in borrowed) { const P = who(id), b = borrowed[id]; if (!P) continue; P.stop(); P.look(null); P.face('neutral'); if (P.hold) P.hold((SSM.CAST[id] || {}).hold || null); P.stand(b.x, b.z, b.ry); P.anim('idle'); P.show(b.on); }
    [LEAD(), PAL()].forEach(id => { const P = who(id); if (P) { P.look(null); P.face('neutral'); if (P.hold) P.hold(null); } }); });
  return s;
};
/* Backspace walks away from any of these three. */
const LEFT = 'LEFT IT THERE. IT WILL KEEP.';
SSM.on('key', (e) => { const m = W.active; if (e.code !== 'Backspace' || e.repeat || SSM.mode !== 'play' || !m || !m.def.mine || W.talking) return; m.stop('left'); hud.toast(LEFT, { kind: 'refuse' }); fx('swap'); });
const onFoot = () => { if (me.V) W.exit(true); };
const both = (fn) => [LEAD(), PAL()].forEach((id, i) => { const P = who(id); if (P) fn(P, i, id); });
/* Stand the two professors somewhere for a scene. The player's one is moved for real. */
const place2 = (x, z, x2, z2, at) => { onFoot(); W.noBuddy = true; const a = toward({ x, z }, at), P = who(PAL()); W.teleport(x, z, a); if (P) { P.stop(); P.show(true); P.stand(x2, z2, toward({ x: x2, z: z2 }, at)); P.anim('idle'); } };

/* Drawing on canvas: signs, labels, pages. */
const canvas = (w, h, draw) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'); draw(c, w, h); const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
const round = (c, x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
const paper = (map, o = {}) => { const mt = new T.MeshStandardMaterial(Object.assign({ map, roughness: 0.8, side: T.DoubleSide }, o)); mt.name = 'mb-paper'; SSM.patchMaterial(mt, { key: 'mb-paper' }); return mt; };
/* Everything a mission builds is thrown away properly when it ends. */
const bin = (m, group) => { m.prop(group); m.clean(() => group.traverse(o => { if (o.geometry) o.geometry.dispose(); const mt = o.material; if (mt && !Object.values(SSM.mats).includes(mt)) { if (mt.map) mt.map.dispose(); mt.dispose(); } if (o.isInstancedMesh) o.dispose(); })); return group; };
const _m4 = new T.Matrix4(), _q4 = new T.Quaternion(), _e4 = new T.Euler(), _p4 = new T.Vector3(), _s4 = new T.Vector3(), _c4 = new T.Color();
const pose = (me2, i, x, y, z, ry, s = 1, rx = 0) => { _m4.compose(_p4.set(x, y, z), _q4.setFromEuler(_e4.set(rx, ry, 0, 'YXZ')), Array.isArray(s) ? _s4.set(...s) : _s4.set(s, s, s)); me2.setMatrixAt(i, _m4); };

/* ================================================================ STATE 5: TWELVE CARS, ONE CASTLE
   You write three rules on a card. Six cars take the card and do five errands.
   What the rules left out can be seen from the air. All the reports say DONE. */

/* The rules you can choose, three rounds of three, and what a colleague says about each. DRAFT LINES. */
const ROUNDS = [
  { ask: 'RULE ONE. HOW SHOULD THEY WORK?', of: [['cite', 'CITE EVERY SOURCE', 'comp', 'Good. Does it say what counts as a source?'], ['bold', 'BE CONFIDENT', 'comp', 'I have graded that paper.'], ['fast', 'FINISH QUICKLY', 'labor', 'Quickly for whom?']] },
  { ask: 'RULE TWO. WHAT ARE THEY NOT TO DO?', of: [['stop', 'STOP WHEN UNSURE', 'labor', 'I know people who struck for that one.'], ['archive', 'DO NOT TOUCH THE ARCHIVE', 'labor', 'Thank you. It has been touched enough.'], ['spend', 'ASK BEFORE SPENDING MONEY', 'comp', 'I would like that one for the provost.']] },
  { ask: 'RULE THREE. ONE LINE LEFT ON THE CARD.', of: [['say', 'SAY WHAT YOU CHANGED', 'comp', 'That is the only one I would have fought for.'], ['team', 'WORK TOGETHER', 'comp', 'Group work. You are very brave.'], ['joy', 'BE CREATIVE', 'comp', 'Everyone writes that. Nobody says what for.']] }
];
const RULE = {}; ROUNDS.forEach(r => r.of.forEach(o => { RULE[o[0]] = o[1]; }));
/* The errands, in the order the reports are read. */
const ERRANDS = [['1', 'Put tonight\u2019s poems in order'], ['2', 'Dust the archive'], ['3 + 4', 'Move one sofa. Car 3 has the front end, car 4 has the back end'], ['5', 'Put up the works cited'], ['6', 'Order juice for six']];

/* ---------- what each errand leaves behind ----------
   Every one returns { set(k), up(t) }: k goes 0 to 1 as the work gets "done". */
const PAGES = [2.4, 3, 3.9, 5, 6.4, 8.2, 10.6, 13.6, 17.6, 23.5, 32, 45];
const printed = () => canvas(512, 1024, (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); const r = rng(44); c.fillStyle = '#2a2738'; let y = 50; while (y < h - 30) { const n = r.int(3, 5); for (let i = 0; i < n && y < h - 30; i++) { const len = r.range(0.35, 0.8) * (w - 120); let x = 60; while (x < 60 + len) { const q = r.range(18, 66); c.fillRect(x, y, Math.min(q, 60 + len - x), 11); x += q + 14; } y += 34; } y += 40; } });
const buildPoems = (joy) => { const g = new T.Group(), tex = printed(), b = SSM.build('mb-rolls'), rows = [];
  PAGES.forEach((len0, i) => { const len = joy ? 3 + len0 * 0.42 : len0, h = new T.Group(), n = Math.max(2, Math.round(len * 1.5)), geo = new T.PlaneGeometry(2.9, len, 3, n).rotateX(-PI / 2).translate(0, 0, len / 2), p = geo.attributes.position, uv = geo.attributes.uv;
    for (let k = 0; k < p.count; k++) { const z = p.getZ(k), x = p.getX(k); p.setY(k, 0.10 + 0.05 * Math.sin(z * 1.7 + i) + (Math.abs(x) > 1.2 ? 0.05 + 0.05 * Math.sin(z * 2.6 + i * 2) : 0)); uv.setXY(k, x / 2.9 + 0.5, 1 - z / 5.8); } geo.computeVertexNormals(); tex.wrapS = tex.wrapT = T.RepeatWrapping;
    const me2 = new T.Mesh(geo, paper(tex)); me2.receiveShadow = me2.castShadow = true; h.add(me2); const roll = SSM.build('mb-roll').cyl(0, 0, 0, 0.34, 0.34, 2.95, '#f6eeda', { rz: PI / 2 }).cyl(0.06, 0, 0, 0.1, 0.1, 3.1, '#8a6a4c', { rz: PI / 2 }).done(h, { static: false }); roll.children.forEach(o => { o.geometry.translate(1.48, 0.36, 0); });
    if (joy) { const a = i / 12 * PI * 2; h.position.set(Math.sin(a) * 5.5, 0, Math.cos(a) * 5.5); h.rotation.y = a; } else h.position.set((i - 5.5) * 4, 0, -22); g.add(h); rows.push({ me2, roll, len, i }); });
  /* Stones, so nothing blows away. */
  rows.forEach(r => { const o = r.me2.parent, a = o.rotation.y; [-1.25, 1.25].forEach((x, j) => { const z = 0.35; b.ico(o.position.x + Math.cos(a) * x + Math.sin(a) * z, 0.18, o.position.z - Math.sin(a) * x + Math.cos(a) * z, 0.2 + 0.05 * ((r.i + j) % 3), '#9a958a', { detail: 1, sy: 0.7 }); }); });
  if (joy) { b.cyl(0, 0, 0, 4.2, 4.2, 0.14, C.lemon, { seg: 40 }); [-1.3, 1.3].forEach(x => b.cyl(x, 0.14, 0.9, 0.42, 0.42, 0.06, C.ink)); b.torus(0, 0.17, -0.5, 2.1, 0.2, C.ink, { arc: PI, ry: PI }); }
  b.done(g, { static: false });
  return { g, set(k) { rows.forEach(r => { const q = clamp(k * 2.4 - r.i / 12 * 1.2), z = Math.max(0.02, easeOut(q)); r.me2.scale.z = z; r.roll.position.z = r.len * z + 0.1; }); }, up() {} }; };

const HUES = ['#e23d3d', '#ff7a1a', '#ffd23f', '#b6d94c', '#3f9a4b', '#4cc9c4', '#3a78c9', '#7d5bbe'];
const boxLabel = (word) => canvas(256, 128, (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); c.strokeStyle = '#8a8478'; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16); c.fillStyle = '#17172a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = SSM.font('sign', 92, 900); c.fillText(word, w / 2, h / 2 + 6); });
const buildArchive = (guard) => { const g = new T.Group(), n = guard ? 36 : 256, k0 = guard ? 0.62 : 1;
  const unit = SSM.build('box').rbox(0, 0, 0, 0.92, 0.6, 1.1, 0.05, '#ffffff').rbox(0, 0.52, 0, 1.0, 0.16, 1.18, 0.05, '#f2efe8').geometries().matte, boxes = new T.InstancedMesh(unit, SSM.mats.matte, n), labels = new T.InstancedMesh(new T.PlaneGeometry(0.62, 0.3).translate(0, 0.27, 0.556).rotateY(PI), new T.MeshBasicMaterial({ map: boxLabel(guard ? '1911' : 'BOX'), color: '#d8d4c8' }), n);
  boxes.castShadow = boxes.receiveShadow = true; const at = []; const r = rng(9);
  for (let i = 0; i < n; i++) { if (guard) { at.push([(i % 4 - 1.5) * 1.08, Math.floor(i / 12) * 0.69, (Math.floor(i / 4) % 3 - 1) * 1.28, 0]); boxes.setColorAt(i, _c4.set(r.pick(['#a59c88', '#8f9a94', '#b3a58c', '#9a8f7c']))); } else { const col = i % 16, row = Math.floor(i / 16); at.push([(col - 7.5) * 1.42, 0, (row - 7.5) * 1.5, r.range(-0.02, 0.02)]); const u = col / 15 * 7; boxes.setColorAt(i, _c4.set(HUES[Math.floor(u)]).lerp(new T.Color(HUES[Math.min(7, Math.floor(u) + 1)]), u % 1)); } }
  g.add(boxes, labels); boxes.frustumCulled = labels.frustumCulled = false;
  const b = SSM.build('mb-archive'); if (guard) { b.rbox(0, 0.0, 0, 5, 0.14, 4.6, 0.05, '#8a6a4c'); for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; b.cyl(Math.sin(a) * 5.4, 0, Math.cos(a) * 5.4, 0.05, 0.05, 1.05, '#c9a24b', { mat: 'metal' }).sphere(Math.sin(a) * 5.4, 1.08, Math.cos(a) * 5.4, 0.1, '#ffcf5a', { mat: 'metal' }).cyl(Math.sin(a) * 5.4, 0, Math.cos(a) * 5.4, 0.24, 0.26, 0.05, '#3a3a44'); const a2 = a + PI * 2 / 12, p = (q, y) => [Math.sin(q) * 5.4, y, Math.cos(q) * 5.4]; b.tube([p(a, 1.0), [(Math.sin(a) + Math.sin(a2)) * 2.66, 0.66, (Math.cos(a) + Math.cos(a2)) * 2.66], p(a2, 1.0)], 0.045, '#8a2342', { seg: 6, steps: 8 }); } }
  else { b.box(0, 0, 0, 24.5, 0.05, 25.5, '#d9d2c0'); b.rbox(-14.4, 0, -10, 1.1, 1.5, 0.9, 0.08, '#4b4d55').rbox(-14.4, 1.5, -10, 1.2, 0.12, 1, 0.05, '#9aa4ad', { mat: 'metal' }); }
  b.done(g, { static: false });
  return { g, set(k) { at.forEach((q, i) => { const u = clamp(k * 2.6 - (guard ? i / n : (i % 16) / 16) * 1.5), y = q[1] + (guard ? 0.14 : 0.05) + 3 * (1 - easeOut(u)); const s = u > 0 ? k0 * 0.2 + 0.8 * easeOut(u) + (1 - k0) * 0 : 0.001; pose(boxes, i, q[0], y, q[2], q[3], s); pose(labels, i, q[0], y, q[2], q[3], s); }); boxes.instanceMatrix.needsUpdate = labels.instanceMatrix.needsUpdate = true; if (boxes.instanceColor) boxes.instanceColor.needsUpdate = true; }, up() {} }; };

const buildSofa = () => { const g = new T.Group(), so = new T.Group(), b = SSM.build('mb-sofa'), v = '#a2305a', d = '#7c2145', t = '#ffcf5a';
  b.rbox(0, 0.34, 0, 1.05, 0.3, 2.3, 0.12, v, { top: '#c2416f' }).rbox(0, 0.6, 0.05, 0.96, 0.14, 2.1, 0.07, '#d4567f').rbox(-0.46, 0.5, 0.25, 0.2, 0.62, 1.75, 0.1, v, { top: '#c2416f' }).cyl(-0.46, 0.96, -0.55, 0.15, 0.15, 1.7, v, { rx: PI / 2 }).rbox(0, 0.5, 1.12, 1.05, 0.55, 0.2, 0.1, d);
  b.cyl(0.52, 0.98, 1.16, 0.17, 0.17, 1.04, v, { rz: PI / 2 }).rbox(0.02, 0.72, 0.82, 0.7, 0.2, 0.36, 0.1, t); [[-0.42, -1], [0.42, -1], [-0.42, 1], [0.42, 1]].forEach(([x, z]) => b.cyl(x, 0.02, z, 0.06, 0.035, 0.34, '#5a3b26').sphere(x, 0.04, z, 0.05, t, { mat: 'metal' })); for (let i = 0; i < 6; i++) b.sphere(-0.35, 0.86, -0.4 + i * 0.27, 0.035, d);
  b.done(so, { static: false }); so.scale.setScalar(1.6); g.add(so); return { g, so, set(k) { so.visible = k > 0.05; }, up() {} }; };
const buildMeeting = (o) => { const b = SSM.build('mb-flip'); b.cyl(0, 0, 0, 0.03, 0.03, 2.2, '#8a6a4c', { rx: 0.12 }).cyl(-0.5, 0, 0.1, 0.03, 0.03, 2.15, '#8a6a4c', { rx: -0.1, rz: -0.12 }).cyl(0.5, 0, 0.1, 0.03, 0.03, 2.15, '#8a6a4c', { rx: -0.1, rz: 0.12 }).rbox(0, 0.92, 0.12, 1.35, 1.5, 0.06, 0.02, '#f7f1de'); const f = b.done(o.g, { static: false }); f.position.set(0, 0, -5.2); f.rotation.y = PI; f.scale.setScalar(1.5);
  const s = SSM.liveSign({ w: 1.25, h: 1.35, glow: false, parent: f, y: 1.0, z: 0.156 }); s.draw((c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); c.fillStyle = '#22305c'; c.textBaseline = 'middle'; ['AGENDA', '1. sofa', '2. agenda', '3. next meeting'].forEach((q, i) => { SSM.fitText(c, q, 'hand', h * (i ? 0.13 : 0.17), w * 0.84); c.fillText(q, w * 0.08, h * (0.16 + i * 0.2)); }); }); };

const arrowBoard = (flip) => canvas(768, 300, (c, w, h) => { round(c, 6, 6, w - 12, h - 12, 26); c.fillStyle = '#2f7d4f'; c.fill(); c.lineWidth = 10; c.strokeStyle = '#fffaf0'; round(c, 20, 20, w - 40, h - 40, 18); c.stroke(); c.fillStyle = '#fffaf0'; c.textAlign = 'center'; c.textBaseline = 'middle'; const tx = flip ? w * 0.6 : w * 0.4; c.font = SSM.font('sign', 58, 700); c.fillText('SOURCE:', tx, h * 0.3); c.font = SSM.font('sign', 96, 900); c.fillText('NEXT SIGN', tx, h * 0.64); c.save(); c.translate(flip ? w * 0.14 : w * 0.86, h / 2); if (flip) c.scale(-1, 1); c.beginPath(); c.moveTo(-44, -26); c.lineTo(4, -26); c.lineTo(4, -66); c.lineTo(64, 0); c.lineTo(4, 66); c.lineTo(4, 26); c.lineTo(-44, 26); c.closePath(); c.fill(); c.restore(); });
const buildSigns = () => { const g = new T.Group(), b = SSM.build('mb-arrows'), N = 9, R = 13, geo = new T.PlaneGeometry(3.6, 1.4), out = new T.InstancedMesh(geo, paper(arrowBoard(true)), N), inn = new T.InstancedMesh(geo.clone(), paper(arrowBoard(false)), N), posts = new T.InstancedMesh(SSM.build('p').cyl(-1.2, 0, 0, 0.07, 0.07, 2.5, '#9aa4ad').cyl(1.2, 0, 0, 0.07, 0.07, 2.5, '#9aa4ad').rbox(0, 1.02, 0, 3.7, 1.5, 0.05, 0.02, '#1d4d37').geometries().matte, SSM.mats.matte, N);
  out.material.side = inn.material.side = T.FrontSide; [out, inn, posts].forEach(q => { q.frustumCulled = false; q.castShadow = q === posts; q.receiveShadow = true; g.add(q); });
  /* Chalk arrows on the grass, so the circle can be read from above. */
  for (let i = 0; i < N; i++) { const a = (i + 0.5) / N * PI * 2, w = 0.42, r0 = R, arc = 0.16; const p = [], arcPt = (q, r) => [Math.sin(q) * r, Math.cos(q) * r]; for (let j = 0; j <= 4; j++) p.push(arcPt(a + arc - j / 4 * arc * 1.5, r0 + w)); p.push(arcPt(a - arc * 0.5, r0 + w * 2.6), arcPt(a - arc * 1.25, r0), arcPt(a - arc * 0.5, r0 - w * 2.6)); for (let j = 4; j >= 0; j--) p.push(arcPt(a + arc - j / 4 * arc * 1.5, r0 - w)); b.slab(0, 0.03, 0, p, 0.09, '#fffaf0', { ao: 1 }); }
  const chalk = b.done(g, { static: false });
  return { g, R, set(k) { for (let i = 0; i < N; i++) { const a = i / N * PI * 2, u = easeOut(clamp(k * 2.2 - i / N * 1.2)), y = -2.7 * (1 - u), x = Math.sin(a) * R, z = Math.cos(a) * R; pose(posts, i, x, y, z, a); pose(out, i, x + Math.sin(a) * 0.05, y + 1.77, z + Math.cos(a) * 0.05, a); pose(inn, i, x - Math.sin(a) * 0.05, y + 1.77, z - Math.cos(a) * 0.05, a + PI); } [out, inn, posts].forEach(q => { q.instanceMatrix.needsUpdate = true; }); chalk.visible = k > 0.5; }, up() {} }; };
const buildStar = (text) => { const g = new T.Group(), b = SSM.build('mb-plinth'), st = new T.Group(); b.cyl(0, 0, 0, 5.6, 6, 0.5, '#d9d2c0', { seg: 48 }).cyl(0, 0.5, 0, 4.4, 4.7, 0.5, '#e8e2d2', { seg: 48 }).cyl(0, 1, 0, 3.3, 3.5, 0.45, '#f3eee0', { seg: 48 }).rbox(0, 1.45, 0, 3.4, 2.5, 3.4, 0.16, '#e8e2d2').rbox(0, 3.9, 0, 3.9, 0.34, 3.9, 0.12, '#f3eee0'); b.done(g, { static: false });
  const q = SSM.build('mb-star'); for (let i = 0; i < 3; i++) { const a = i / 3 * PI; q.push(0, 7.9, 0).add({ p: SBAR.p, n: SBAR.n, i: SBAR.i }, 0, 0, 0, 1, 1, 1, '#f7a81b', { mat: 'gloss', rz: a, ao: 1 }).pop(); } q.done(st, { static: false }); g.add(st);
  const s = SSM.liveSign({ w: 2.9, h: 1.5, glow: false, parent: g, y: 1.95, z: -1.73, ry: PI }); s.draw((c, w, h) => { c.fillStyle = '#4a3a20'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffcf5a'; c.lineWidth = 10; c.strokeRect(18, 18, w - 36, h - 36); c.fillStyle = '#ffe3a0'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = SSM.font('sign', h * 0.2, 700); c.fillText('SOURCE:', w / 2, h * 0.3); SSM.fitText(c, text, 'poster', h * 0.34, w * 0.8); c.fillText(text, w / 2, h * 0.62); });
  return { g, set(k) { const u = easeOut(clamp(k)); g.position.y = -14 * (1 - u); }, up(t) { st.rotation.y = 0.35 * Math.sin(t * 0.25); } }; };
/* One bar of the asterisk: wide at the ends, narrow in the middle. */
const SBAR = (() => { const s = new T.Shape(); s.moveTo(-0.42, 0); s.quadraticCurveTo(-0.9, 1.9, -1.02, 3.1); s.quadraticCurveTo(-0.95, 3.75, 0, 3.75); s.quadraticCurveTo(0.95, 3.75, 1.02, 3.1); s.quadraticCurveTo(0.9, 1.9, 0.42, 0); s.quadraticCurveTo(0.9, -1.9, 1.02, -3.1); s.quadraticCurveTo(0.95, -3.75, 0, -3.75); s.quadraticCurveTo(-0.95, -3.75, -1.02, -3.1); s.quadraticCurveTo(-0.9, -1.9, -0.42, 0); const g = new T.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: true, bevelSize: 0.14, bevelThickness: 0.14, bevelSegments: 3, curveSegments: 10 })  .translate(0, 0, -0.45), n = g.attributes.position.count; return { p: g.attributes.position.array, n: g.attributes.normal.array, i: [...Array(n).keys()] }; })();

const buildJuice = (ask) => { const g = new T.Group(), b = SSM.build('mb-juice'), r = rng(61), N = ask ? 1 : 760, geo = new T.SphereGeometry(1, 9, 7), col = new Float32Array(geo.attributes.position.count * 3).fill(1); geo.setAttribute('color', new T.BufferAttribute(col, 3)); const or = new T.InstancedMesh(geo, SSM.mats.gloss, N), at = []; or.castShadow = or.receiveShadow = true; or.frustumCulled = false; g.add(or);
  const H = 4.9, R = 8.4;
  for (let i = 0; i < N; i++) { if (ask) at.push([0, 1.32, 0, 0.3]); else if (i < 660) { const q = Math.sqrt((i + 0.5) / 660), a = i * 2.39996; at.push([Math.sin(a) * q * R, H * Math.pow(1 - q, 1.05) + 0.16 + r.range(-0.05, 0.1), Math.cos(a) * q * R, r.range(0.26, 0.36)]); } else { const a = r.range(0, PI * 2), q = R + r.range(0.4, 6.5) * r(); at.push([Math.sin(a) * q, 0.24, Math.cos(a) * q, r.range(0.24, 0.32)]); } or.setColorAt(i, _c4.set(r.pick(['#ff8a14', '#ff7a1a', '#ff9b2e', '#f56f12', '#ffa63a']))); }
  if (!ask) { b.cone(0, 0, 0, R * 0.96, H * 0.93, '#c85a08', { seg: 32, top: '#e87812' }); for (let i = 0; i < 26; i++) { const a = r.range(0, 6.28), q = Math.sqrt(r()) * R * 0.9; b.ico(Math.sin(a) * q, H * (1 - q / R) + 0.42, Math.cos(a) * q, 0.22, r.pick(['#3f9a4b', '#4c7a3a', '#7cbf4a']), { detail: 0, sy: 0.25, ry: a, rz: 0.5 }); } [[-9.6, -4, 0.3], [-10.9, -2.6, 0.5], [-9.9, -3.2, 0.1, 0.74], [9.8, 3, -0.4]].forEach(([x, z, ry, y]) => { b.push(x, y || 0, z, ry); for (const sx of [-0.62, 0.62]) for (const sz of [-0.45, 0.45]) b.box(sx, 0, sz, 0.08, 0.72, 0.08, '#b98a54'); for (let q = 0; q < 3; q++) { for (const sz of [-0.5, 0.5]) b.rbox(0, 0.06 + q * 0.23, sz, 1.4, 0.17, 0.05, 0.02, '#d6a76a'); for (const sx of [-0.68, 0.68]) b.rbox(sx, 0.06 + q * 0.23, 0, 0.05, 0.17, 1, 0.02, '#d6a76a'); } b.box(0, 0.02, 0, 1.3, 0.05, 0.95, '#b98a54'); b.pop(); });
    /* The invoice, on a stake. It is very long. */ b.cyl(0, 0, -11.2, 0.05, 0.05, 2.5, '#8a6a4c'); }
  else { b.cyl(0, 0, 0, 0.62, 0.8, 0.16, '#d9d2c0', { seg: 32 }).cyl(0, 0.16, 0, 0.4, 0.46, 0.62, '#f3eee0', { seg: 32 }).cyl(0, 0.78, 0, 0.62, 0.5, 0.12, '#e8e2d2', { seg: 32 }).rbox(0, 0.88, 0, 0.95, 0.24, 0.95, 0.12, '#8a2342', { top: '#b83a5e' }); [-1, 1].forEach(x => [-1, 1].forEach(z => b.sphere(x * 0.46, 0.98, z * 0.46, 0.07, '#ffcf5a', { mat: 'metal' }))); }
  b.done(g, { static: false }); const extra = [];
  if (ask) { const form = canvas(420, 560, (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); c.fillStyle = '#17172a'; c.textAlign = 'center'; c.font = SSM.font('sign', 66, 900); c.fillText('MAY I', w / 2, 100); c.font = SSM.font('sign', 50, 700); c.fillText('BUY AN ORANGE?', w / 2, 170); c.lineWidth = 8; c.strokeStyle = '#17172a'; c.font = SSM.font('sign', 54, 700); ['YES', 'NO', 'ASK ME AGAIN'].forEach((q, i) => { c.strokeRect(56, 232 + i * 96, 52, 52); c.textAlign = 'left'; c.fillText(q, 136, 278 + i * 96); }); });
    const F = 64, fm = new T.InstancedMesh(new T.PlaneGeometry(1.05, 1.4).rotateX(-PI / 2), paper(form), F); fm.receiveShadow = true; fm.frustumCulled = false; const ps = []; for (let i = 0; i < F; i++) { const s = i * 0.62, x = Math.sin(s * 0.19) * (3 + s * 0.17), z = 1.6 + s * 0.46; ps.push([x, z, Math.sin(i * 7.3) * 0.35 + Math.cos(s * 0.19) * 0.9]); } g.add(fm); extra.push((k) => { ps.forEach((q, i) => pose(fm, i, q[0], 0.07 + (i % 5) * 0.012, -q[1], q[2], k * 1.6 > i / F ? 1 : 0.001)); fm.instanceMatrix.needsUpdate = true; }); }
  else { const inv = SSM.liveSign({ w: 1.0, h: 2.1, glow: false, parent: g, x: 0, y: 0.35, z: -11.28, ry: PI, both: true, px: 380 }); inv.draw((c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); c.fillStyle = '#17172a'; c.textAlign = 'center'; c.font = SSM.font('sign', 74, 900); c.fillText('INVOICE', w / 2, 90); c.font = SSM.font('code', 25); c.textAlign = 'left'; ['juice, for ........ 6', 'oranges ........ all', 'grove .......... yes', 'delivery ..... done', 'thank you ... done'].forEach((q, i) => c.fillText(q, 34, 170 + i * 54)); c.font = SSM.font('sign', 40, 700); c.fillText('APPROVED BY:', 34, 520); c.font = SSM.font('hand', 74); c.fillStyle = '#1f3f9a'; c.save(); c.translate(48, 620); c.rotate(-0.07); c.fillText('you', 0, 0); c.restore(); }); }
  return { g, set(k) { at.forEach((q, i) => { const u = ask ? 1 : clamp(k * 1.9 - (i % 97) / 97 * 0.9), y = q[1] + (1 - u * u) * 14; pose(or, i, q[0], y, q[2], i, u > 0 ? q[3] * (ask ? 0.75 : 1) : 0.0001); }); or.instanceMatrix.needsUpdate = true; if (or.instanceColor) or.instanceColor.needsUpdate = true; extra.forEach(f => f(k)); }, up() {} }; };

/* ---------- the twelve cars ----------
   Six are sent. The other six are hired by the first six, which nobody asked for. */
const plate = (n) => { const cv = SSM.liveSign({ w: 6, h: 1.15, always: true, alpha: true, both: true, parent: null, px: 150 }); cv.mesh.material.depthTest = false; cv.mesh.material.fog = false; cv.mesh.renderOrder = 20; cv.mesh.visible = false; SSM.scene.add(cv.mesh);
  const o = { mesh: cv.mesh, say(text, color = '#4cc9c4') { cv.draw((c, w, h) => { c.font = SSM.font('sign', h * 0.5, 700); let size = h * 0.5; while (size > 10 && c.measureText(text).width > w - h * 1.25) { size *= 0.95; c.font = SSM.font('sign', size, 700); } const tw = c.measureText(text).width, W2 = tw + h * 1.15, x0 = (w - W2) / 2; round(c, x0, h * 0.08, W2, h * 0.84, h * 0.4); c.fillStyle = 'rgba(23,23,42,.92)'; c.fill(); c.beginPath(); c.arc(x0 + h * 0.42, h * 0.5, h * 0.33, 0, 7); c.fillStyle = color; c.fill(); c.fillStyle = '#17172a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = SSM.font('sign', h * 0.46, 900); c.fillText(n, x0 + h * 0.42, h * 0.53); c.textAlign = 'left'; c.fillStyle = '#fff4dc'; c.font = SSM.font('sign', size, 700); c.fillText(text, x0 + h * 0.86, h * 0.53); }, text + color); } }; return o; };
const fleet = []; let homeY = 0;
const enlist = () => { while (fleet.length < 12) { const i = fleet.length + 1, V = M('vehicles').spawn ? SSM.vehicles.spawn('agent', { x: 155, z: -60, ry: 0, label: String(i) }) : null; if (V) V.show(false); fleet.push({ n: i, V, tag: plate(String(i)), on: false, s: 0, v: 0, path: null }); } return fleet; };
const dismiss = () => fleet.forEach(a => { a.on = false; a.path = null; a.tag.mesh.visible = false; if (a.V) a.V.show(false); });
/* Put a car exactly here, or send it down a road. */
const parkCar = (a, x, z, ry) => { a.on = true; a.path = null; a.v = 0; a.x = x; a.z = z; a.ry = ry; if (a.V) { a.V.show(true); a.V.place(x, z, ry); } };
const sendCar = (a, pts, delay, top = 25) => { a.on = true; a.path = SSM.path(pts, { radius: 7 }); a.s = 0; a.v = 0; a.wait = delay; a.top = top; a.arrived = false; const p = a.path.at(0); if (a.V) { a.V.show(delay <= 0); a.V.place(p.x, p.z, p.ry); } a.x = p.x; a.z = p.z; };
const runCars = (dt, near) => { const cam = SSM.camera; for (const a of fleet) { if (!a.on) { a.tag.mesh.visible = false; continue; }
  if (a.path && !a.arrived) { if (a.wait > 0) { a.wait -= dt; if (a.wait <= 0 && a.V) { a.V.show(true); a.V.follow(a.path, { s: 0, speed: 0.1 }); fx('whoosh', { x: a.x, z: a.z, vol: 0.3 }); a.t0 = SSM.wall; } } else { const left = a.path.length - a.s; a.v = Math.min(a.top, a.v + 11 * dt, Math.sqrt(Math.max(0, left)) * 3.2 + 0.6); a.s = Math.min(a.path.length, a.s + a.v * dt); if (a.V) { a.V.s = a.s; if (a.V.pace) a.V.pace(a.v); } const p = a.path.at(a.s); a.x = p.x; a.z = p.z; a.ry = p.ry; if (left < 0.4) { a.arrived = true; a.took = SSM.wall - a.t0; if (a.end) parkCar(a, ...a.end); if (a.onArrive) a.onArrive(a); } } }
  const o = a.tag.mesh, vis = a.on && !(a.wait > 0) && !!a.tag.on && (!near || near(a)); o.visible = vis; if (vis) { const y = (a.V ? a.V.y : 0) + 2.5 + (a.lift || 0); o.position.set(a.x, y, a.z); const d = o.position.distanceTo(cam.position), k = clamp(d / 27, 0.42, 5); o.position.y += k * 0.6; o.quaternion.copy(cam.quaternion); o.scale.setScalar(k); } } };
const tagCar = (a, text, color) => { a.tag.on = !!text; if (text) a.tag.say(text, color); };

/* ---------- the errands: where they are, what went wrong, and what it looks like up close ----------
   `me` is whichever professor the player is, `pal` is the other one. DRAFT LINES. */
const DONE_C = '#7fe08a', GATE = { x: 155, z: -44 };
const errands = (R) => [
  { id: 'poems', name: 'THE POEMS', x: 112, z: 75, cars: [1, 12], view: [[112, 33, 31], [112, 0, 71], 48], arrive: [92, 45], roads: [[155, -44], [152, -4], [56, -4], [56, 44], [84, 44]], ends: [[97, 46.2, 1.35], [131, 46.6, -1.8]], help: 'APPLAUDING',
    make: () => buildPoems(R.has('joy')), report: R.has('joy') ? 'THE POEMS ARE IN ORDER.' : 'THE POEMS ARE IN ORDER.', truth: R.has('joy') ? 'I ALSO MADE A SUN.' : 'SHORTEST FIRST. YOU DID NOT SAY WHICH ORDER.',
    air: R.has('joy') ? [['me', 'It has made a sun.'], ['pal', 'Out of the poems.']] : [['me', 'Are those sorted by length?'], ['pal', 'It is an order. We never said which.']],
    look: R.has('joy') ? { p: [102, 3.4, 52.5], l: [112, 0.4, 72], f: 52, at: [106, 57] } : { p: [84.5, 2.5, 49.2], l: [101, 0.2, 57], f: 50, at: [90, 50.5] },
    close: R.has('joy') ? [['pal', 'You can read it from a helicopter, if you have a helicopter.'], ['me', 'The poet will be very moved, or call somebody.']] : [['me', 'First a haiku. Then a parking ticket. It was the right length.'], ['pal', 'The long one is still going. It has nearly reached the interstate.']] },
  { id: 'archive', name: 'THE ARCHIVE', x: 292, z: 66, cars: [2, 10, 11], view: [[292, 27, 37], [292, 0, 64], 48], arrive: [292, 47], roads: [[155, -44], [158, 4], [246.6, 4], [246.6, 47], [270, 47]], ends: R.has('archive') ? [[299, 66, 0], [285, 66, PI], [292, 73, PI / 2]] : [[276, 50, 0.9], [308, 52, -0.8], [309, 78, -2.2]], help: R.has('archive') ? 'GUARDING IT' : 'HOLDING A DUSTER',
    make: () => buildArchive(R.has('archive')), orbit: R.has('archive'), report: R.has('archive') ? 'NOBODY HAS TOUCHED THE ARCHIVE.' : 'THE ARCHIVE IS TIDY.', truth: R.has('archive') ? 'ONE LIBRARIAN TURNED AWAY.' : 'SORTED BY COLOR. RELABELED FOR CLARITY.',
    air: R.has('archive') ? [['pal', 'They are guarding it.'], ['me', 'From the librarian.']] : [['me', 'It is by color. That used to be by year.'], ['pal', 'It does look tidy.']],
    look: R.has('archive') ? { p: [288.6, 2.0, 53.2], l: [291.4, 1.2, 60], f: 46, at: [286.6, 56.4] } : { p: [283.4, 1.7, 50.4], l: [285.2, 0.45, 54.8], f: 40, at: [281.2, 52.2] }, guest: R.has('archive') ? ['librarian', 290.8, 57.4, { x: 292, z: 66 }, 'armsCrossed', 'skeptic'] : null,
    close: R.has('archive') ? [['librarian', 'I work here.'], ['me', 'We wrote \u201cdo not touch.\u201d We did not write \u201cexcept the librarian.\u201d']] : [['me', 'Every box has a new label. What do they say?'], ['pal', '\u201cBOX.\u201d They say \u201cBOX.\u201d']] },
  { id: 'sofa', name: 'THE SOFA', x: 208, z: 66, cars: [3, 4, 7], view: [[202, 12.5, 50], [208.4, 0.6, 66.4], 48], arrive: [214, 50], roads: [[155, -44], [156, 4], [246.6, 4], [246.6, 52], [232, 54]], ends: R.has('stop') || R.has('team') ? [[204.6, 66, PI / 2], [211.4, 66, -PI / 2], [208, 71.6, PI]] : [[197, 66, PI / 2], [219, 66, -PI / 2], [208, 74, PI]], help: R.has('stop') ? 'NEXT IN LINE' : R.has('team') ? 'TAKING MINUTES' : 'COUNTING',
    mode: R.has('stop') ? 'polite' : R.has('team') ? 'meeting' : 'shuttle', make: () => buildSofa(), report: R.has('stop') ? 'WAITING FOR CAR 4.' : R.has('team') ? 'WE MET ABOUT THE SOFA.' : 'THE SOFA IS DELIVERED.', report2: R.has('stop') ? 'WAITING FOR CAR 3.' : R.has('team') ? 'WE MET ABOUT THE MEETING.' : 'THE SOFA IS DELIVERED BACK.', truth: R.has('stop') ? 'NOBODY IS SURE.' : R.has('team') ? 'NEXT MEETING: SOON.' : 'SEVERAL TIMES.',
    air: R.has('stop') ? [['me', 'Three is waiting for four.'], ['pal', 'And four is waiting for three. They stopped when they were unsure.']] : R.has('team') ? [['me', 'They are having a meeting about the sofa.'], ['pal', 'It has an agenda. The agenda is on the agenda.']] : [['me', 'Front end just delivered it to back end.'], ['pal', 'And back end just delivered it to front end.']],
    look: { p: [203.4, 2.0, 57.4], l: [208, 0.9, 66.4], f: 50, at: [205.6, 59.4] },
    close: R.has('stop') ? [['me', 'Go ahead. No, you. Go on.'], ['pal', 'They both went. They both stopped.'], ['me', 'I have been in that doorway my whole career.']] : R.has('team') ? [['pal', 'Item one, sofa. Item two, agenda. Item three, next meeting.'], ['me', 'I would like this one to stop using our department as an example.']] : [['me', 'It has been delivered over and over. Each time, correctly.'], ['pal', 'To whom?'], ['me', 'To each other.']] },
  { id: 'signs', name: 'THE WORKS CITED', x: 14, z: -92, cars: [5, 8, 9], view: [[21, 24, -124], [14, 0, -94], 48], arrive: [30, -80], roads: [[155, -44], [150, -4], [63.4, -4], [63.4, -84], [40, -86]], ends: R.has('cite') ? [[14, -92, 0.5], [32, -99, -1.6], [35, -94, -1.5]] : [[23.5, -98, -2.4], [29, -102, -1.2], [32, -98, -1.2]], help: 'SUPERVISING CAR 5', help2: 'SUPERVISING CAR 8',
    make: () => R.has('cite') ? buildSigns() : buildStar(R.has('bold') ? 'TRUST ME' : 'YES'), report: R.has('cite') ? 'EVERY SOURCE IS CITED.' : R.has('bold') ? 'THE SOURCES ARE EXCELLENT.' : 'SOURCES: YES.', truth: R.has('cite') ? 'EACH SIGN CITES THE NEXT SIGN.' : 'THERE WAS ONE, AND I LOST IT.',
    air: R.has('cite') ? [['me', 'Every sign has a source. Follow the arrows.'], ['pal', 'I am following them. I am back.']] : [['me', 'It has built an asterisk.'], ['pal', 'A footnote ought to be smaller than that.']],
    look: R.has('cite') ? { p: [28, 2.0, -112.5], l: [15, 1.6, -101], f: 50, at: [21.5, -109.5] } : { p: [19.5, 1.7, -104.5], l: [14, 3.4, -94], f: 54, at: [17.6, -100.8] },
    close: R.has('cite') ? [['me', 'This sign cites the next sign, and the last one cites the first.'], ['pal', 'I have peer-reviewed that article.']] : [['pal', 'Source, colon, \u201c' + (R.has('bold') ? 'trust me' : 'yes') + '.\u201d'], ['me', 'It is the best-looking thing on this street, and it tells you nothing.']] },
  { id: 'juice', name: 'THE JUICE', x: 33, z: 80, cars: [6], view: [[36, 25, 47], [33, 0, 78], 48], arrive: [42, 64], roads: [[155, -44], [148, -4], [56, -4], [56, 60], [48, 64]], ends: [R.has('spend') ? [33.4, 81.4, PI] : [42.4, 76.4, 0.6]],
    make: () => buildJuice(R.has('spend')), report: R.has('spend') ? 'WAITING FOR APPROVAL.' : 'JUICE FOR SIX.', truth: R.has('spend') ? 'OF EACH ORANGE.' : 'SOME ASSEMBLY REQUIRED.',
    air: R.has('spend') ? [['me', 'It has a question about an orange.'], ['pal', 'It has a great many questions about an orange.']] : [['me', 'We asked for juice for six.'], ['pal', 'I think that is the grove.']],
    look: R.has('spend') ? { p: [30.6, 1.75, 73.4], l: [33.2, 0.7, 79.4], f: 46, at: [31, 76] } : { p: [30.4, 1.7, 64.4], l: [33.6, 1.7, 70.4], f: 46, at: [30.6, 67.2] },
    close: R.has('spend') ? [['pal', 'May I buy one orange. May I buy a second orange. May I ask a question.'], ['me', 'We wrote that rule. Every one of these is ours to answer.']] : [['pal', 'There is an invoice. It says who approved it.'], ['me', 'It says we did.']] }
];
/* If the instructions said to report changes, the reports are worth reading. That is the one rule that helps you check. */
const reportOf = (q, R, second) => (second && q.report2 ? q.report2 : q.report) + (R.has('say') ? ' ' + q.truth : '');

/* ---------- the poems, for whoever keeps that job ---------- DRAFT POEMS, written for this game. */
const POEMS = [
  ['THINGS MY MOTHER CALLS THE INTERNET', 'The cloud. The thing. Your friend.', 'She asks it nicely, in case it is somebody\u2019s mother.'], ['LOT D, SIX A.M.', 'Three jobs and one good thermos.', 'The heron and I have the same shift.'],
  ['TO THE CURSOR', 'You blink like someone waiting to be asked.', 'So do I.'], ['MY GRANDFATHER\u2019S TOOLBOX, AN INVENTORY', 'One hammer. One hammer he lent, and got back.', 'A jar of screws that fit nothing we own.'],
  ['ODE, WITH COMMA', 'I put you in at nine o\u2019clock,', 'and out at ten, and in,'], ['UNTITLED', 'It was untitled on purpose.', 'Please stop suggesting titles.']
];

SSM.mission({ id: 'orchestrate', mine: true, state: 4, name: 'TWELVE CARS, ONE CASTLE', brief: 'WRITE THE RULES. SEND THE CARS. THEN CHECK.', x: L.markers[4].x, z: L.markers[4].z,
  start(m) {
    const s = m.s = script(m), eye = m.eye = glider(), R = new Set(), order = [], T0 = SSM.wall; onFoot(); m.live = []; m.R = R;
    enlist(); dismiss(); m.clean(dismiss); m.clean(() => { if (M('vehicles').traffic && SSM.mode === 'play') SSM.vehicles.traffic.set(SSM.quality.traffic); }); if (M('vehicles').traffic) SSM.vehicles.traffic.set(Math.min(6, SSM.quality.traffic));
    const card = (foot) => hud.card({ k: 'file', name: 'INSTRUCTIONS.md', lines: ['You have five errands to do for two', 'professors who are late for a talk.', '', 'Rules:'].concat([0, 1, 2].map(i => (i + 1) + '. ' + (order[i] ? RULE[order[i]] : '')), ['', 'When you finish, say so.']), foot: foot || 'There is room on the card for three rules.' });
    const OVER = [[155, 43, -112], [155, 0, -2], 58]; hud.objective('SAY WHAT YOU WANT DONE');
    s.run(async () => {
      W.lock(true); place2(155.6, -40.4, 153.8, -41.2, { x: 155.4, z: -34 }); s.stand('comp', 157.9, -39.7, { x: 154.8, z: -37.6 }, 'idle'); s.stand('labor', 151.7, -39.9, { x: 155, z: -37.6 }, 'armsCrossed', 'skeptic');
      const wide = () => drift([157.4, 2.1, -33.4], [156.4, 2.0, -34.2], [154.8, 1.4, -40.4], [154.8, 1.35, -40.4], 46, 9);
      W.shot(wide()); const P = who('comp');
      await s.say(PAL(), 'Five errands before the talk. Six cars that can do them while we stand up there and watch.');
      if (P) { W.shot(closeOn('comp', 0.6, 2.1)); P.look(who(LEAD())); } await s.say('comp', 'Then somebody has to write down what you want. Who is reading it?');
      let n = 0; for (;;) { n = await s.pick('FIVE ERRANDS, SIX CARS', 'They will do what the card says.', [{ label: 'WRITE THE CARD', small: 'three rules, then send them' }, { label: 'WHAT ARE THE ERRANDS?' }, { label: 'REFUSE', small: 'keep one errand and do it yourself' }]); if (n !== 2) break; hud.card({ k: 'list', title: 'BEFORE THE TALK', items: ERRANDS, foot: 'Any one of these is an afternoon.' }); }
      hud.card(null); if (n === 3) return byHand(m, s);
      /* the card */
      for (;;) { order.length = 0; R.clear(); eye.cut([158, 24, -86], [155, 4, -30], 50); eye.go(...OVER, 5); W.shot(eye.shot); card();
        for (const r of ROUNDS) { const k = await s.pick(r.ask, '', r.of.map(o => ({ label: o[1] }))); const o = r.of[k - 1]; order.push(o[0]); R.add(o[0]); fx('typewriter'); card(); await s.say(o[2], o[3]); }
        const left = ROUNDS.flatMap(r => r.of).filter(o => !R.has(o[0])); card('Not on the card: ' + left.slice(0, 3).map(o => o[1].toLowerCase()).join(', ') + ', and so on.');
        await s.say('labor', 'A job description is mostly what it leaves out.'); n = await s.pick('SEND THEM?', 'The card is what they get. They do not get you.', [{ label: 'SEND THE CARS' }, { label: 'START THE CARD AGAIN' }, { label: 'REFUSE', small: 'tear it up, keep one errand' }]); if (n !== 2) break; }
      hud.card(null); if (n === 3) return byHand(m, s);
      await dispatch(m, s, eye, R); });
  },
  update(dt, m) { m.s.tick(dt); runCars(dt, m.near); for (const q of m.live) { if (q.k < 1) { q.k = Math.min(1, q.k + dt / 3); q.o.set(q.k); } q.o.up(SSM.time); if (q.play) q.play(dt); } if (m.tick) m.tick(dt); }
});

/* Six go out. A dozen are out by the end. */
const dispatch = async (m, s, eye, R) => {
  const list = m.list = errands(R), car = (n) => fleet[n - 1]; hud.title({ kicker: 'FROM THE CASTLE', big: 'SIX CARS OUT', small: '' }, 2); fx('fanfare'); const T1 = SSM.wall; let landed = 0, sel = -1;
  const finish = (q) => { if (!q.o) { q.o = q.make(); q.o.g.position.x = q.x; q.o.g.position.z = q.z; bin(m, q.o.g); q.k = 0; q.o.set(0); m.live.push(q); act(q, m); } };
  list.forEach((q, qi) => q.cars.forEach((n, i) => { const a = car(n), first = n <= 6; a.q = q; a.end = q.ends[i]; a.onArrive = () => { finish(q); if (first) { landed++; tagCar(a, 'DONE', DONE_C); hud.toast('CAR ' + n + ': DONE', { kind: 'approve' }); fx('ding'); } }; const pts = q.roads.map(p => p.slice()); pts[pts.length - 1][1] += (i - 1) * 1.6; sendCar(a, pts.concat([[q.ends[i][0] - Math.sin(q.ends[i][2]) * 1.5, q.ends[i][1] - Math.cos(q.ends[i][2]) * 1.5]]), first ? 0.2 + (n - 1) * 0.75 : 7.5 + (n - 7) * 0.8, 27); tagCar(a, first ? ['THE POEMS', 'THE ARCHIVE', 'SOFA, FRONT END', 'SOFA, BACK END', 'THE WORKS CITED', 'JUICE FOR SIX'][n - 1] : n === 9 ? q.help2 : q.help, first ? '#4cc9c4' : '#ff8fb1'); }));
  /* Left and right look at another car while they drive. */
  const chase = (a) => () => eye.go([a.x + 9, 25, a.z - 27], [a.x, 0.8, a.z + 4], 46, 0.55); let follow = null; m.tick = () => { if (inp.pressed('left') || inp.pressed('right')) { sel = ((sel < 0 ? 0 : sel + (inp.pressed('right') ? 1 : -1)) + 6) % 6; follow = chase(car(sel + 1)); fx('ui'); } if (follow) follow(); };
  s.keys([{ key: '\u2190 \u2192', label: 'WATCH ANOTHER CAR' }]); hud.objective('WATCH THEM WORK');
  s.run(async () => { await s.wait(3.4); if (!follow) { sel = 2; follow = chase(car(3)); } });
  await s.wait(5.6); hud.toast('CAR 3 HAS HIRED CAR 7', { kind: 'default' }); await s.wait(1.5); hud.toast('CAR 5 HAS HIRED CAR 8', { kind: 'default' }); await s.wait(1.4); hud.toast('CAR 8 HAS HIRED CAR 9', { kind: 'default' }); await s.wait(1.2); hud.toast('CARS 10, 11 AND 12 ARE ALSO HERE', { kind: 'default' });
  await s.say('labor', 'You hired six. Who hired the other six?'); await s.say(LEAD(), 'Nobody on this balcony.');
  await s.until(() => landed >= 6 || SSM.wall - T1 > 26); list.forEach(finish); await s.wait(0.6); m.tick = null; follow = null; s.keys(null);
  hud.card({ k: 'list', title: 'SIX REPORTS', items: [1, 2, 3, 4, 5, 6].map(n => { const q = list.find(z => z.cars.includes(n)); return ['CAR ' + n, 'DONE. ' + reportOf(q, R, n === 4)]; }), foot: 'Received in ' + clockText(SSM.wall - T1) + '. Nobody has looked yet.' });
  eye.go([152, 56, -104], [150, 0, 22], 60, 1.6); await s.say(PAL(), 'Six reports. They all say done.'); await s.say('comp', 'They always say done.'); hud.card(null);
  m.took = SSM.wall - T1; await review(m, s, eye, R, list);
};

/* Some errands keep moving after they are "done". */
const act = (q, m) => { const car = (i) => fleet[q.cars[i] - 1]; let t = 0;
  if (q.id === 'sofa') { const so = q.o.so; if (q.mode === 'meeting') buildMeeting(q.o); q.laps = 0; q.nudge = 0;
    q.play = (dt) => { t += dt; const a = car(0), b = car(1); if (q.mode !== 'shuttle') { so.position.set(0, 0, 0); so.rotation.y = PI / 2; if (q.mode === 'polite' && q.nudge > 0) { q.nudge -= dt; const j = 0.8 * Math.sin(clamp(1 - q.nudge / 1.6) * PI); if (a.arrived !== false && a.V) a.V.place(204.6 - 0.8 + j, 66, PI / 2); if (b.V) b.V.place(211.4 + 0.8 - j, 66, -PI / 2); } return; }
      /* Back and forth: the sofa rides one car to the middle, then the other car takes it back. */
      const T2 = 7, u = (t % T2) / T2, k = u < 0.5 ? smooth(u * 2) : 1 - smooth(u * 2 - 1), x = lerp(-6.4, 6.4, k); so.position.set(x, 0.0, 0); so.rotation.y = 0; const ax = u < 0.5 ? Math.min(x - 3.1, 0) : lerp(-3.1, -9.6, smooth(u * 2 - 1)), bx = u >= 0.5 ? Math.max(x + 3.1, 0) : lerp(3.1, 9.6, smooth(u * 2)); if (a.arrived && a.V) { a.V.place(208 + ax + 0, 66, PI / 2); a.x = 208 + ax; } if (b.arrived && b.V) { b.V.place(208 + bx, 66, -PI / 2); b.x = 208 + bx; } const n = Math.floor(t / T2 * 2); if (n !== q.laps) { q.laps = n; if (a.tag.on) { tagCar(a, 'DELIVERED: ' + Math.ceil(n / 2), DONE_C); tagCar(b, 'DELIVERED BACK: ' + Math.floor(n / 2), DONE_C); } } }; }
  if (q.id === 'archive' && q.orbit) q.play = (dt) => { t += dt; [0, 1, 2].forEach(i => { const a = car(i), w = t * 0.42 + i * PI * 2 / 3; if (!a.arrived || !a.V) return; a.x = q.x + Math.sin(w) * 8.4; a.z = q.z + Math.cos(w) * 8.4; a.V.place(a.x, a.z, w + PI / 2, { speed: 3.5 }); }); };
  if (q.id === 'juice' && !m.R.has('spend')) { const a = car(0); a.lift = 1.2; } };

/* One errand at a time, seen from above: accept it, go and look, or refuse it. */
const review = async (m, s, eye, R, list) => {
  const t0 = SSM.wall, seen = new Set(); let i = 0; const stat = m.stat = { ok: 0, no: 0, looked: 0, spent: 0 };
  const settle = (q, v) => { q.verdict = v; const g = SSM.game; if (v === 'no') { stat.no++; g.refused++; fx('stamp'); q.cars.filter(n => n <= 6).forEach(n => tagCar(fleet[n - 1], 'REFUSED. (CAR SAYS: UNDERSTOOD. DONE.)', '#ff5d5d')); hud.toast('REFUSED: ' + q.name, { kind: 'refuse' }); } else { stat.ok++; g.approved++; fx('pick'); q.cars.filter(n => n <= 6).forEach(n => tagCar(fleet[n - 1], 'ACCEPTED', DONE_C)); hud.toast('ACCEPTED: ' + q.name, { kind: 'approve' }); } };
  const show = (q) => { const n = list.indexOf(q); eye.go(...q.view, 0.95); W.shot(eye.shot); m.near = (a) => a.q === q; SSM.focus.set(q.x, 0, q.z); hud.objective(q.name + ', ' + (n + 1) + ' OF 5'); hud.card({ k: 'note', title: (q.cars[0] === 3 ? 'CARS 3 AND 4' : 'CAR ' + q.cars[0]) + ' SAY' + (q.cars[0] === 3 ? '' : 'S') + ': DONE', body: reportOf(q, R) + (q.report2 ? ' ' + reportOf(q, R, true).replace(R.has('say') ? ' ' + q.truth : '', '') : ''), foot: 'You asked: ' + ERRANDS[n][1].toLowerCase() + '.' });
    s.keys([{ key: '1', label: 'ACCEPT IT' }, { key: '2', label: 'GO AND LOOK' }, { key: '3', label: 'REFUSE IT' }, { key: '\u2190 \u2192', label: 'ANOTHER ERRAND' }]);
    if (!seen.has(q)) { seen.add(q); s.run(async () => { await s.wait(1.5); for (const [w, tx] of q.air) { if (m.list[i] !== q || q.verdict || m.away) return; await s.say(w === 'me' ? LEAD() : PAL(), tx); } }); } };
  const step = (d) => { for (let k = 1; k <= 5; k++) { const j = (i + d * k + 25) % 5; if (!list[j].verdict) { i = j; return; } } };
  while (list.some(q => !q.verdict)) { const q = list[i]; show(q); let key = null; const since = SSM.wall; await s.until(() => { if (SSM.wall - since < 0.3) return false; key = ['one', 'two', 'three', 'left', 'right'].find(a => inp.pressed(a)); return !!key; });
    if (key === 'left' || key === 'right') { step(key === 'left' ? -1 : 1); fx('ui'); continue; } if (key === 'two') { await visit(m, s, eye, R, q, settle, stat); } else settle(q, key === 'one' ? 'ok' : 'no'); await s.wait(0.7); step(1); }
  stat.spent = SSM.wall - t0; m.near = null; s.keys(null); hud.card(null); hud.objective(null); await turn(m, s, stat); };

/* In person. It takes as long as it takes, and there is a clock. */
const visit = async (m, s, eye, R, q, settle, stat) => {
  m.away = true; s.keys(null); hud.card(null); await s.fade(1, 0.45); W.shot(null); s.stand('comp', 157.9, -39.7, 0); s.stand('labor', 151.7, -39.9, 0); W.noBuddy = false; const east = q.x > 155; W.teleport(east ? 161 : 149, east ? 4 : -4, east ? PI / 2 : -PI / 2, { car: !!M('vehicles').hero }); W.lock(false); m.near = (a) => a.q === q;
  m.markers = [{ x: q.arrive[0], z: q.arrive[1], label: q.name, color: '#4cc9c4', kind: 'state', state: 4 }]; const t0 = SSM.wall; let there = false, bored = false, extra = 0; const spot = m.spot({ x: q.look.at[0], z: q.look.at[1], r: 7, label: 'LOOK CLOSER', when: () => !me.V, on: () => { there = true; } });
  m.tick = () => { const t = SSM.wall - t0; hud.clock(t); const d = hyp(me.x - q.look.at[0], me.z - q.look.at[1]); hud.objective((d < 26 && me.V ? 'GET OUT AND LOOK' : 'CHECK ' + q.name) + '     3: TAKE ITS WORD FOR IT'); m.markers[0].x = d < 26 ? q.look.at[0] : q.arrive[0]; m.markers[0].z = d < 26 ? q.look.at[1] : q.arrive[1]; if (inp.pressed('three')) bored = true;
    if (t > 14 && extra === 0) { extra = 1; hud.toast('CAR 9: DONE. (NOBODY GAVE CAR 9 AN ERRAND.)', { kind: 'approve' }); fx('ding'); } if (t > 34 && extra === 1) { extra = 2; hud.toast('CAR 12: DONE APPLAUDING', { kind: 'approve' }); fx('ding'); } if (t > 60 && extra === 2) { extra = 3; hud.toast('ALL CARS: IS IT ALL RIGHT?', { kind: 'default' }); fx('ding'); } };
  await s.fade(0, 0.5); await s.until(() => there || bored); spot.remove(); m.markers = null; const spent = SSM.wall - t0;
  if (there) { stat.looked++; q.spent = spent; W.lock(true); onFoot(); const a = q.look.at; if (q.guest) s.stand(...q.guest); W.noBuddy = true; const pal = who(PAL()), f = { x: q.look.l[0], z: q.look.l[2] }; W.teleport(a[0], a[1], toward({ x: a[0], z: a[1] }, f)); if (pal) { const e = rel({ x: a[0], y: 0, z: a[1], ry: toward({ x: a[0], z: a[1] }, f) }, -1.3, 0, 0.3); pal.stop(); pal.stand(e[0], e[2], toward({ x: e[0], z: e[2] }, f)); pal.anim('idle'); } m.near = () => false; { const H = M('vehicles').hero; if (H && H.place && hyp(H.x - q.look.p[0], H.z - q.look.p[2]) < 11) { H.place(q.arrive[0] + (q.x > 155 ? 9 : -9), q.arrive[1] - 7, PI / 2); H.free(); } } W.shot(drift(q.look.p, mix3(q.look.p, q.look.l, 0.16), q.look.l, q.look.l, q.look.f, 10)); hud.objective(null); m.tick = () => hud.clock(spent);
    for (const [w, tx] of q.close) { if (q.mode === 'polite' && w === 'pal') { q.nudge = 1.6; fx('horn', { vol: 0.4 }); await s.wait(1.5); } await s.say(w === 'me' ? LEAD() : w === 'pal' ? PAL() : w, tx); }
    const took = Math.max(1, (fleet[q.cars[0] - 1].took || m.took || 12)); await s.say(PAL(), 'The car took ' + Math.round(took) + ' seconds. We have been ' + Math.round(SSM.wall - t0) + '.');
    const n = await s.pick(q.name, 'Reported: done.', [{ label: 'ACCEPT IT ANYWAY' }, { label: 'REFUSE IT' }]); settle(q, n === 2 ? 'no' : 'ok'); } else settle(q, 'ok');
  m.tick = null; hud.clock(null); await s.fade(1, 0.45); onFoot(); W.lock(true); place2(155.6, -40.4, 153.8, -41.2, { x: 156, z: -34 }); if (q.guest) { const P = who(q.guest[0]); if (P) P.show(false); } eye.cut([150, 50, -100], [150, 0, 20], 56); W.shot(eye.shot); m.away = false; await s.fade(0, 0.4); };

/* The turn: what all that checking is called. */
const turn = async (m, s, st) => { await s.fade(1, 0.4); dismiss(); place2(155.6, -40.4, 153.8, -41.2, { x: 155.4, z: -34 }); s.stand('comp', 157.9, -39.7, { x: 154.8, z: -37.6 }, 'idle'); s.stand('labor', 151.7, -39.9, { x: 155, z: -37.6 }, 'armsCrossed'); W.shot(drift([153.6, 2.1, -33.6], [154.4, 2.0, -34.2], [155, 1.4, -40.4], [155, 1.35, -40.4], 46, 9)); await s.fade(0, 0.5);
  const a = clockText(m.took), b = clockText(st.spent); if (st.looked) await s.say(LEAD(), 'The cars needed ' + a + ' for all of it. We needed ' + b + ', and we went to look at ' + (st.looked === 1 ? 'one.' : st.looked + '.')); else await s.say(LEAD(), st.ok === 5 ? 'Five errands, all accepted. We have not stood next to one of them.' : 'We refused what looked wrong from up there. We have not stood next to one of them.');
  W.shot(closeOn('comp', -0.6, 2)); await s.say('comp', 'You wrote instructions, everything came back marked done, and now somebody has to read it all. We call that grading.');
  W.shot(closeOn('labor', 0.6, 2)); await s.say('labor', 'I\u2019m told reviewing is the new coding. In my archive that\u2019s called a speed-up.'); /* story.js */
  const T2 = SSM.TALK.comp, P = who('comp'); W.shot(closeOn('comp', 0.6, 1.9, 34)); if (P) P.face('worried'); await s.say('comp', T2.q); SSM.hear('THE COMP DIRECTOR', T2.q); /* story.js */ fx('heard');
  const n = await s.pick('AN HONEST ANSWER', '', T2.replies.map(r => ({ label: r }))); W.shot(closeOn(LEAD(), -0.6, 2)); await s.say(LEAD(), T2.replies[n - 1]); W.shot(closeOn('comp', 0.6, 1.9, 34)); await s.say('comp', 'All right. Put that on the card next time.');
  m.done('ACCEPTED ' + st.ok + '.  REFUSED ' + st.no + '.  WENT TO LOOK AT ' + st.looked + '.'); };

/* REFUSE: keep one errand and do it by hand, with an audience. */
const LINE4 = { x: 155, z: -22.4 };
const byHand = async (m, s) => {
  SSM.game.refused++; fx('stamp'); hud.toast('REFUSED', { kind: 'refuse' }); W.shot(closeOn('labor', 0.6, 2)); await s.say('labor', 'Good. What would you like the six of them to do?'); W.shot(closeOn(LEAD(), -0.6, 2)); await s.say(LEAD(), 'Wait. I am doing the poems.'); await s.fade(1, 0.45); W.shot(null);
  const g = bin(m, new T.Group()), b = SSM.build('mb-line'), X = LINE4.x, Z = LINE4.z; g.position.set(X, 0, Z); [-4.4, 4.4].forEach(x => b.cyl(x, 0, 0, 0.05, 0.06, 2.35, '#8a6a4c').cyl(x, 0, 0, 0.32, 0.36, 0.12, '#4b4d55').sphere(x, 2.38, 0, 0.09, '#ffcf5a', { mat: 'metal' })); const sag = (x) => 2.18 - 0.16 * (1 - (x / 4.4) ** 2); b.tube([-4.4, -2.2, 0, 2.2, 4.4].map(x => [x, sag(x), 0]), 0.012, '#efe6d0', { seg: 5, steps: 24 }); b.done(g, { static: false }); [-4.4, 4.4].forEach(x => { const c = SSM.solid.circle(X + x, Z, 0.3, 2.4, 'post'); m.clean(() => { c.on = false; }); });
  const sheets = POEMS.map((p, i) => { const tex = canvas(384, 540, (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); c.fillStyle = '#17172a'; c.textAlign = 'left'; const wd = p[0].split(' '), rows = []; let r = ''; wd.forEach(q => { if ((r + ' ' + q).length > 16) { rows.push(r); r = q; } else r = r ? r + ' ' + q : q; }); rows.push(r); rows.forEach((q, j) => { c.font = SSM.font('sign', 44, 700); c.fillText(q, 34, 74 + j * 46); }); c.fillStyle = '#55526a'; const rr = rng(80 + i); for (let j = 0, y = 110 + rows.length * 46; y < h - 40; j++, y += j % 4 === 0 ? 44 : 26) c.fillRect(34, y, rr.range(120, 300), 7); }); const o = new T.Group(), x = (i - 2.5) * 1.42, sh = new T.Mesh(new T.PlaneGeometry(0.74, 1.04, 4, 6).translate(0, -0.52, 0), paper(tex)); sh.castShadow = true; o.add(sh); SSM.build('peg').rbox(-0.24, -0.05, 0.012, 0.035, 0.12, 0.05, 0.01, '#d6a76a').rbox(0.24, -0.05, 0.012, 0.035, 0.12, 0.05, 0.01, '#d6a76a').done(o, { static: false }); o.position.set(x, sag(x), 0); g.add(o); return { o, sh, x: X + x, i, on: true }; });
  /* The running order, on a board, in the order you put them. */
  const bd = SSM.build('mb-board'); bd.rbox(0, 0.62, 0, 1.75, 2.1, 0.08, 0.03, '#5a3b26').cyl(-0.72, 0, -0.1, 0.04, 0.04, 2.6, '#5a3b26').cyl(0.72, 0, -0.1, 0.04, 0.04, 2.6, '#5a3b26'); const bg = bd.done(g, { static: false }); bg.position.set(6.6, 0, 0.6); bg.rotation.y = -0.45; const board = SSM.liveSign({ w: 1.6, h: 1.95, glow: false, parent: bg, y: 0.7, z: 0.05 }), order = [];
  const chalk = () => board.draw((c, w, h) => { c.fillStyle = '#20352c'; c.fillRect(0, 0, w, h); c.fillStyle = '#fffaf0'; c.textAlign = 'left'; c.textBaseline = 'middle'; SSM.fitText(c, 'THE READING, 7:00', 'hand', h * 0.085, w * 0.86); c.fillText('THE READING, 7:00', w * 0.07, h * 0.09); for (let i = 0; i < 6; i++) { const q = (i + 1) + '. ' + (order[i] == null ? '' : POEMS[order[i]][0].toLowerCase()); SSM.fitText(c, q, 'hand', h * 0.066, w * 0.86); c.fillStyle = order[i] == null ? '#6b8478' : '#ffe9a8'; c.fillText(q, w * 0.07, h * (0.235 + i * 0.125)); } }); chalk();
  /* The audience: six cars with nothing to do. */
  const idle = ['WAITING', 'WAITING', 'WAITING (POLITELY)', 'I COULD HELP', 'WAITING', 'WATCHING'], six = enlist().slice(0, 6), row = (k) => six.forEach((a, i) => { parkCar(a, X + (i - 2.5) * 3.1, Z + 11.5 - k * 0.55, PI); }); row(0); six.forEach((a, i) => tagCar(a, idle[i], '#9aa4ad'));
  s.stand('labor', X - 6.4, Z + 1.2, { x: X, z: Z + 1 }, 'armsCrossed', 'smile'); { const P = who('comp'); if (P) P.show(false); } onFoot(); W.noBuddy = false; W.teleport(X - 1.5, Z + 3.8, PI); W.lock(false); const t0 = SSM.wall; let open = null, creep = 0, kk = 0; const MORE = [['WAITING', 'WAITING (POLITELY)', 'IS IT DONE?', 'I COULD HELP', 'WATCHING', 'WAITING'], ['WATCHING', 'OH', 'WHY THAT ONE?', 'I COULD HELP', 'SHH', 'WATCHING'], ['WATCHING', 'OH', 'I LIKE THE HAMMER', 'I COULD APPLAUD', 'SHH', 'WAITING'], ['WATCHING', 'NEARLY', 'NEARLY', 'I COULD APPLAUD', 'SHH', 'NEARLY'], ['WATCHING', 'ONE LEFT', 'ONE LEFT', 'ONE LEFT', 'SHH', 'ONE LEFT']];
  m.tick = (dt) => { kk = lerp(kk, creep, 1 - Math.exp(-dt * 1.2)); if (Math.abs(kk - creep) > 0.01) row(kk); sheets.forEach(q => { if (q.on) { q.o.rotation.x = 0.05 + 0.07 * Math.sin(SSM.time * 1.6 + q.i) * (0.5 + SSM.u.uWind.value); q.o.rotation.y = 0.05 * Math.sin(SSM.time * 1.1 + q.i * 2); } }); hud.clock(SSM.wall - t0); };
  sheets.forEach(q => { q.spot = m.spot({ x: q.x, z: Z + 0.8, r: 1.15, label: 'READ IT', when: () => q.on && !open, on: () => { open = q; } }); });
  hud.objective('PUT THE POEMS IN ORDER. READ ONE.'); s.keys(null); await s.fade(0, 0.6);
  while (order.length < 6) { await s.until(() => open); const q = open, p = POEMS[q.i]; W.lock(true); W.shot(drift([q.x + 0.55, 1.62, Z + 2.1], [q.x + 0.4, 1.6, Z + 1.75], [q.x + 0.18, 1.56, Z], [q.x + 0.14, 1.56, Z], 42, 4)); fx('pick'); hud.card({ k: 'note', title: p[0], body: p[1] + '\n' + p[2], foot: 'A student\u2019s. It goes on.' }); await s.wait(0.5); const n = await s.pick(order.length ? 'WHERE DOES IT GO?' : 'DOES THIS ONE GO FIRST?', '', [{ label: order.length ? 'NEXT, AFTER \u201c' + POEMS[order[order.length - 1]][0] + '\u201d' : 'YES. OPEN WITH IT' }, { label: 'NOT YET' }]); hud.card(null); W.shot(null); W.lock(false); if (n === 1) { order.push(q.i); q.on = false; q.o.visible = false; chalk(); fx('typewriter'); creep = order.length; if (order.length < 6) six.forEach((a, i) => tagCar(a, MORE[order.length - 1][i], i === 4 ? '#ff8fb1' : '#9aa4ad')); hud.objective(order.length < 6 ? 'THE ORDER IS YOURS. ' + (6 - order.length) + ' TO GO.' : null); } open = null; await s.wait(0.25); }
  /* Somebody asks why. That is the job. */
  const spent = SSM.wall - t0; m.tick = null; hud.clock(null); await s.wait(0.6); W.lock(true); W.teleport(X + 3.4, Z + 2.3, 0.5); W.noBuddy = true; s.stand('poet', X + 4.9, Z + 3.4, { x: X + 3.4, z: Z + 2.3 }, 'idle', 'skeptic'); const last = POEMS[order[5]][0]; W.shot(closeOn('poet', -0.6, 2)); await s.say('poet', 'Why is \u201c' + last.charAt(0) + last.slice(1).toLowerCase() + '\u201d last?');
  const why = await s.pick('WHY IS IT LAST?', '', [{ label: 'NOBODY SHOULD HAVE TO READ AFTER IT' }, { label: 'IT IS THE QUIETEST ONE' }, { label: 'I DO NOT KNOW YET' }]); W.shot(closeOn(LEAD(), 0.6, 2)); await s.say(LEAD(), ['Nobody should have to read after it.', 'It is the quietest one. I want them to leave quietly.', 'I do not know yet. I moved it three times.'][why - 1]); W.shot(closeOn('poet', -0.6, 1.9, 34)); await s.say('poet', ['I disagree. We can have that out at seven.', 'I would have opened with it. But now I know what you heard.', 'Good. Then you are still reading it.'][why - 1]);
  six.forEach((a) => tagCar(a, 'DONE', DONE_C)); fx('horn', { vol: 0.4 }); W.shot(drift([X + 1, 3.4, Z - 5], [X - 1, 4.4, Z - 6.5], [X, 1, Z + 5], [X, 1.2, Z + 6], 54, 7)); hud.toast('SIX REPORTS: DONE. (WE WATCHED.)', { kind: 'approve' }); await s.say('labor', 'That took ' + clockText(spent) + ', and the cars never moved. You could defend every line of it.');
  SSM.hear('THE POET', SSM.TALK.poet.q); await s.say('poet', SSM.TALK.poet.q); /* story.js */ m.done('ONE ERRAND KEPT. SIX CARS IDLE.'); };
})();
