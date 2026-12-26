/* garden-visit.js: what anybody can do in our garden without a mission.

   THE TWENTY STOPS   Small yellow brackets lie on the path wherever there is something to compare. Stand there and
                      press E: the photograph and the notes come up beside the model, and the pair of square brackets
                      that belongs to the guess comes up out of the ground and stays up. Of four birds there is a
                      recording and no photograph. There the prompt says LISTEN instead.
   FIGMENT            She lies in the sun on the driveway. She can be petted, which goes the way she likes, and she
                      will lead the way round the garden, wait, and go home if she is left alone.
   ARRIVING           The first time somebody comes in, the garden's name and one sentence about it.

   What the stops say is in garden-words.js, copied from the garden's own notes. The model is garden.js, the brackets
   are garden-brackets.js and the dog is figment.js. This file only decides when.

   Nothing here is scored. A stop that has been looked at is written down in SSM.game.garden, a list of names, and all
   that is ever said about it is how many there are.

     SSM.play.compared(id)       write a stop down as looked at; gives back how many there are. For the mission.
                                 { quiet: true } leaves out the message
     SSM.play.garden.stops       [{ id, x, z, name, heard }]  where to stand for each one, in metres
     SSM.play.garden.left()      the ones not looked at yet. The map draws these
     SSM.play.garden.inside      true while the player is in the garden
     SSM.play.garden.hands(off)  play.js calls this before a mission starts, and when playing ends: everything of ours is
                                 put away at once, and the dog and the brackets are left to whoever needs them next */
'use strict';
(() => {
const W = SSM.play, L = SSM.layout, G = L.garden, WORDS = SSM.gardenWords, F = SSM.figment, B = SSM.brackets, H = SSM.hud, inp = SSM.input, me = W.player, { clamp } = SSM, PI = Math.PI;
const N = WORDS.stops.length, fx = (n, o) => { if (SSM.audio && SSM.audio.fx) SSM.audio.fx(n, o || {}); }, far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const at = (gx, gz) => { const p = G.toWorld(gx, gz); return [p[0], p[2]]; };
const hud = () => document.getElementById('hud');
const pair = () => { const C = SSM.people.cast; return [C.salter, C.murray].filter(Boolean); };

/* ================================================================ 1. THE STOPS
   Where to stand for each one, in the garden's own units, and what the prompt calls it. */
const STAND = {
  'stone-post': [642, 858, 'THE STONE BUDDHA'], figure: [640, 920, 'THE SMALL SEATED FIGURE'], camellia: [603, 920, 'THE CAMELLIA'], sandhill: [354, 1138, 'THE CRANES'], rebwoo: [299, 1167, 'THE WOODPECKER'], blujay: [377, 831, 'THE JAY'],
  buddha: [426, 579, 'THE CORAL-RED FLOWERS'], gargoyle: [418, 505, 'THE GARGOYLE'], 'planter-face': [491, 333, 'THE FACE PLANTER'], 'blue-pot': [715, 232, 'THE GLAZED PLANTER'], pier: [715, 207, 'THE BOARDWALK'], fiscro: [743, 159, 'THE CROW'], 'water-lily': [743, 107, 'THE WATER LILY'],
  pied: [820, 507, 'THE BIRD AT THE FEEDER'], 'yellow-heads': [825, 534, 'THE RED-STEMMED SHRUB'], reshaw: [817, 586, 'THE HAWK'], store: [849, 622, 'THE BLUE SHED'], cherry: [822, 787, 'THE GRUMICHAMA'], arch: [800, 870, 'THE ARCH'], heron: [747, 977, 'THE METAL HERON'] };
/* Which bird to ask for its recording, for the four without a photograph. */
const VOICE = { rebwoo: 'woodpecker', blujay: 'jay', fiscro: 'crow', reshaw: 'hawk' };
/* What the notes in garden-words.js say to us about it, said to a player instead. */
const SAY = { heron: 'It was filmed from more than one side, so its back is not a guess. Its dimensions are still estimates.' };
/* What the lighter copy in this game leaves out, where the photograph or the note would make somebody look for it. */
const LEFT_OUT = { pied: 'the feeder; the bird is not in this copy', cherry: 'a lighter copy, without the tag', 'planter-face': 'a lighter copy, without the streaks' };
/* Which of the birds in garden-birds.js stands at a stop. */
const BIRD = Object.assign({ sandhill: 'crane' }, VOICE);
/* Where the camera stands for each: [the side it looks from, how far away, how much higher than the thing, and, if the thing
   itself is not what should be in the middle, how much higher to look; and how many times as far away the camera may go, if
   there is something behind it]. Tried out one by one; the house, the leaves and the
   trunk are in the way of most others. */
const LENS = { 'stone-post': [4.32, 2.7, 0.75], figure: [6.55, 1.6, 0.85], camellia: [3.52, 0.8, 0.7], sandhill: [-0.8, 2.6, 1.2, 0.8, 1], rebwoo: [null, 1.5, 0.15, 0.1, 1.3], blujay: [1.62, 1.5, 0.22, 0.05, 1.8], buddha: [-2.43, 1.0, 0.95, 0, 1.3], gargoyle: [2.12, 0.55, 0.35, 0, 1],
  'planter-face': [4.4, 1.6, 0.55], 'blue-pot': [4.73, 1.9, 0.7], pier: [0.35, 6.5, 2.1], fiscro: [-2.53, 1.7, 0.45, 0.1], 'water-lily': [0.35, 0.5, 0.36, 0, 1.25], pied: [-2.0, 2.5, 0.3, 0.45, 1.2], 'yellow-heads': [4.1, 1.25, 0.35, 0.02, 1.1], reshaw: [1.81, 1.9, 0.25, 0.1], store: [-0.43, 5, -0.3, 0, 1.25], cherry: [-1.6, 0.7, 0.2, -0.08], arch: [2.81, 5.4, 0.5, 0, 1.7], heron: [3.26, 2.9, 0.75, 0.2, 1.15] };

const A = W.garden = { stops: [], inside: false, name: 'MIDDLE GROUNDS', left: () => A.stops.filter(s => !SSM.game.garden.includes(s.id)), looking: null, dog: null };
W.also = [];   /* prompts for keys other than E; play.js adds these to its own */

W.compared = (id, o = {}) => { const list = SSM.game.garden; if (!WORDS.stop(id) || list.includes(id)) return list.length; list.push(id); const n = list.length;
  if (!o.quiet) { H.toast(n + ' OF ' + N + ' COMPARED', { kind: 'approve' }); if (n === N) W.wait(3).then(() => { if (SSM.mode === 'play') H.toast('ALL ' + N + ': ' + (N - 4) + ' WITH A PHOTOGRAPH, 4 BY EAR. THAT IS ALL THIS COUNTS.', { kind: 'heard', secs: 6 }); }); } return n; };

/* ---------------------------------------------------------------- looking at one of them
   The camera goes to the thing itself, the leaves in front of it are held aside, and the photograph is laid beside it.
   `now` is the stop, how long it has been up, and which of its notes is showing. */
let now = null, tag = null;
const guessAt = (s) => B.at && B.at[s.id];
/* The thing itself: where it is, and how big. */
const thing = (s) => { const b = BIRD[s.id] && SSM.gardenBirds.at[BIRD[s.id]], g = SSM.garden.at[s.id]; if (b) return { x: b.x, y: b.y, z: b.z, r: 0.4, side: b.ry }; if (g) return g; const [x, z] = at(s.gx, s.gz); return { x, y: SSM.groundY(x, z, 1.8) + 1.25, z, r: 0.5 }; };
/* Close up first. Then, while the brackets rise, far enough back to have both of them in the picture. A crane is followed as it walks. */
const view = (s, t) => { const q = thing(s), [turn, near, up, lift = 0, most = 1.5] = LENS[s.id], a = turn == null ? outward(q) : turn, g = guessAt(s), tall = innerHeight > innerWidth, back = now && now.page ? 0 : SSM.smooth((t - 0.9) / 1.5), d = near * (g ? 1 + back * (clamp(Math.max(g.h, g.w * 0.8) * 2.5 / near, 1, most) - 1) : 1), h = up * d / near, base = now && now.p ? now.p : q;
  /* on a wide screen the words are along the bottom, so the thing goes a little above the middle */ const low = tall ? 0 : d * 0.09; return { p: [base.x + Math.sin(a) * d, q.y + h, base.z + Math.cos(a) * d], l: [q.x, q.y + lift - low, q.z], q }; };
/* The woodpecker holds on to a trunk: look at it from outside, not through the wood. */
const outward = (q) => { const [x, z] = at(302, 1186); return Math.atan2(q.x - x, q.z - z); };
const pages = (s) => { const src = (k) => (WORDS.sources[k] || {}).cite || '', list = [WORDS.card(s.id)]; if (s.review) list.push({ k: 'quote', text: s.review, cite: src(s.reviewSrc) }); if (s.status && WORDS.labels[s.status]) list.push(WORDS.labels[s.status]); return list; };
const newest = () => [...document.querySelectorAll('#hud .zone .card:not(.out)')].pop();
const put = (page) => { const s = now.s; now.page = page; H.card(now.pages[page]); const card = newest(); if (!card) return; const fig = card.querySelector('figure'), word = (cls, text) => { const e = document.createElement('b'); e.className = 'gv-tag ' + cls; e.textContent = text; return e; };
  if (fig && s.focus) fig.firstElementChild.style.objectPosition = s.focus.map(v => v * 100 + '%').join(' ');
  /* say which is which. The label the notes give a plant goes with the photograph it was given for */
  if (fig) { fig.append(word('photo', 'THE PHOTOGRAPH')); if (s.status || s.badge) fig.append(word('label', (s.status || s.badge).toUpperCase())); }
  else if (!page) card.prepend(word('photo in', 'NO PHOTOGRAPH, ONLY A RECORDING')); else if (s.review && page === 1) card.prepend(word('photo in', 'FROM THE REVIEW OF THE MODEL')); };
const prompts = () => H.prompts(now.pages.length > 1 ? [{ key: 'E', label: 'DONE' }, { key: 'R', label: now.page + 1 < now.pages.length ? 'THE OTHER NOTE' : now.s.photo ? 'THE PHOTOGRAPH AGAIN' : 'THE FIRST NOTE AGAIN' }] : [{ key: 'E', label: 'DONE' }]);
const look = (s) => { if (now) shut(); H.title(null); hud().classList.add('gv'); const q = thing(s); now = A.looking = { s, t: 0, page: 0, pages: pages(s), free: false, up: false, hid: [], p: BIRD[s.id] === 'crane' ? { x: q.x, z: q.z } : null }; W.also = []; if (s.id === 'store' && B.up.includes('reshaw')) { /* the hawk sits over this door, and its words would seem to be about the shed */ B.lower('reshaw'); now.later = 'reshaw'; } W.lock(true); W.shot(() => { const v = view(s, now ? now.t : 0); return { p: v.p, l: v.l, f: 40, h: 0.004 }; });
  /* the camera stands where somebody's eyes would be, so for a moment the two of them are not in the picture */ for (const P of pair()) if (P.group.visible) { P.show(false); now.hid.push(P); }
  SSM.garden.part({ x: q.x, y: q.y, z: q.z, r: s.id === 'gargoyle' ? 0.3 : Math.max(q.r, 0.7) }); /* the vines round the gargoyle nearly touch it */ H.card(null); put(0); H.caption({ text: SAY[s.id] || s.why }); fx('pick');
  tag.innerHTML = '<b></b><small></small><i></i>'; tag.children[0].textContent = 'THE MODEL'; tag.children[1].textContent = s.heard ? 'drawn as its kind looks' : LEFT_OUT[s.id] || 'a lighter copy of it'; tag.children[2].textContent = s.guess ? '[ ' + s.guess + ' ]' : ''; tag.classList.remove('guess'); tag.classList.add('on'); hush(); };
/* While somebody looks closely, the words that float over the brackets are put away: those of other pairs lie across the picture
   and seem to be about this one, and its own can cover a head. The words for this one are on the model's sign instead. */
let hushed = null;
const hush = () => { const w = now && B.group && B.group.children.find(o => o.name === 'bracket-words'); if (w) { hushed = w; w.visible = false; } else if (hushed) { hushed.visible = B.up.length > 0; hushed = null; } };
const shut = () => { const n = now; if (!n) return; now = A.looking = null; H.card(null); H.caption(null); H.prompts([]); W.shot(null); W.lock(false); SSM.garden.part(null); tag.classList.remove('on'); hud().classList.remove('gv'); hush(); if (SSM.mode === 'play') n.hid.forEach(P => P.show(true)); if (n.later) rise.push(n.later); };
const watching = (dt) => { const n = now, first = n.t === 0; n.t += dt; hush(); if (first) return; /* the press that opened it is still in the air */ if (!n.asked) { n.asked = true; prompts(); }
  if (n.t > 0.55 && !n.up) { n.up = true; tag.classList.toggle('guess', !!n.s.guess); const g = guessAt(n.s); if (g && !B.up.includes(n.s.id)) B.raise(n.s.id); if (n.s.heard) { const secs = SSM.gardenBirds.call(VOICE[n.s.id]); if (secs && SSM.audio && SSM.audio.state && SSM.audio.state !== 'on') H.toast('THE SOUND IS OFF. WATCH THE BILL.', { kind: 'hint' }); } W.compared(n.s.id); }
  const push = Math.hypot(inp.move.x, inp.move.y); if (push < 0.2) n.free = true; if (inp.pressed('use') || n.free && push > 0.6 && n.t > 0.5) { shut(); return; }
  if (inp.pressed('read') && n.pages.length > 1) { put((n.page + 1) % n.pages.length); prompts(); fx('pick'); } };

/* ---------------------------------------------------------------- the marks on the path
   A small pair of flat brackets at every stop nobody has looked at yet: one shape, drawn twenty times at once. */
let marks = null, marked = -1;
const drawMarks = () => { const left = A.left(), n = marks.visible ? left.length : 0; if (n === marked) return; marked = n; const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1); left.forEach((s, i) => marks.setMatrixAt(i, M.compose(new THREE.Vector3(s.x, s.y + 0.03, s.z), q.setFromAxisAngle(up, s.ry), one))); marks.count = left.length; marks.instanceMatrix.needsUpdate = true; };
const makeMarks = () => { const pos = [], idx = [], bar = (x0, z0, x1, z1) => { const i = pos.length / 3; pos.push(x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z1); idx.push(i, i + 2, i + 1, i, i + 3, i + 2); }; for (const s of [-1, 1]) { const a = s * 0.34, b = s * 0.28, c = s * 0.16; bar(Math.min(a, b), -0.30, Math.max(a, b), 0.30); bar(Math.min(b, c), -0.30, Math.max(b, c), -0.24); bar(Math.min(b, c), 0.24, Math.max(b, c), 0.30); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((v, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx); marks = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: '#ffd23f', emissive: '#ffd23f', emissiveIntensity: 0.35, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), N); marks.name = 'garden marks'; marks.frustumCulled = false; marks.receiveShadow = true; marks.visible = false; SSM.scene.add(marks); };

/* ================================================================ 2. FIGMENT
   The way round the garden: the same walk the garden's own tour takes, starting where she lies. `sit` marks the places where she sits
   down and waits for whoever is behind her. */
const LOOP = [[452, 1051], [435, 1099], [383, 1124], [354, 1138], [334, 1148], [315, 1159], [299, 1167], [280, 1173], [260, 1160], [260, 1144], [271.6, 1136], [271.6, 1110], [274, 1106.6], [289, 1106.6], [333, 1106.6], [352, 1106.6], [357, 1100], [350, 1060], [350, 1042], [350, 988], [377, 986], [377, 940], [377, 904], [377, 879], [377, 831, 'sit'], [380, 820], [396, 815], [402, 802], [383, 783], [353, 747], [348, 720], [349, 688], [353, 675], [379, 658], [414, 631], [426, 599], [426, 579], [424, 564], [417, 548], [415, 532], [418, 505],
  [440, 478], [465, 459], [474, 418], [478, 367], [491, 333], [496, 313], [494, 280, 'sit'], [519, 279], [564, 285], [614, 288], [660, 286], [691, 285], [712, 285], [714, 274], [714, 247], [715, 232], [715, 207], [733, 185], [743, 159], [743, 107], [742, 82], [727, 61], [701, 57, 'sit'], [717, 65], [740, 90], [742, 142], [736, 181], [714, 207], [714, 250], [714, 285], [759, 293], [792, 314], [817, 351], [826, 402], [826, 447], [821, 476], [819, 491], [820, 507], [825, 534], [823, 565], [809, 578], [817, 586], [842, 594], [849, 622, 'sit'],
  [852, 673], [839, 727], [829, 763], [822, 787], [809, 826], [800, 870, 'sit'], [798, 895], [829, 919], [847, 953], [831, 982], [782, 997], [726, 1006], [696, 987], [747, 977], [777, 947], [776, 895], [753, 890], [731, 883], [709, 876], [687, 873], [665, 873], [642, 873], [642, 901], [640, 920], [603, 920], [559, 920], [507, 934], [478, 971], [452, 1051]];
const way = [], sits = []; let round = 0; LOOP.forEach(([gx, gz, tag], i) => { const [x, z] = at(gx, gz); if (i) round += Math.hypot(x - way[i - 1].x, z - way[i - 1].z); way.push({ x, z, s: round }); if (tag) sits.push(round); });
const HOME = (() => { const [x, z] = at(464, 1046); return { x, z, ry: 2.5 }; })();
const on = (s) => { s = ((s % round) + round) % round; let i = 1; while (way[i].s < s) i++; const a = way[i - 1], b = way[i], t = (s - a.s) / (b.s - a.s || 1); return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }; };
A.walk = on; A.round = round;   /* for the check: the place so many metres along her walk, and how long it is */
/* How far along the walk somebody is, and how far beside it. With a hint, only the stretch round the hint is searched, because the walk passes close to itself on the boardwalk. */
const along = (p, hint, reach = 3) => { let best = 1e9, s = 0; for (let i = 1; i < way.length; i++) { const a = way[i - 1], b = way[i]; if (hint != null) { const mid = (a.s + b.s) / 2, half = (b.s - a.s) / 2; let d = Math.abs(mid - ((hint % round) + round) % round); d = Math.min(d, round - d); if (d > reach + half) continue; } const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)), d = Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t); if (d < best) { best = d; s = a.s + (b.s - a.s) * t; } } return { s, d: best }; };
/* The points of the walk between two places on it, in the order she comes to them. Going back, `to` is the smaller number. */
const stretch = (from, to) => { const out = [], back = to < from, lo = Math.min(from, to), hi = Math.max(from, to), turns = Math.floor(lo / round); for (let k = turns; k * round <= hi; k++) for (let i = 0; i < way.length - 1; i++) { const s = way[i].s + k * round; if (s > lo + 0.25 && s < hi - 0.25) out.push([way[i].x, way[i].z]); } if (back) out.reverse(); const e = on(to); out.push([e.x, e.z]); return out; };

/* How she takes it. Each is one thing she does and one line about it. All eight come up, in any order, before one comes again. */
const PETS = [['lie', 'Figment lies down. This could take a while.'], ['tilt', 'Figment tips her head to one side. Behind the ear, then.'], ['shake', 'Figment shakes, from the ears to the tail. That was enough of that.'], ['wag', 'Figment wags. You may go on.'], ['sniff', 'Figment wants to smell your hand first. That seems fair.'], ['bark', 'One bark. Not there.'], ['sit', 'Figment sits down and looks past you, at a lizard.'], ['no', 'Figment moves over a little. Not just now.']];
/* How far your hand goes for the three that she likes: out, up and forward from the middle of your chest. */
const REACH = { lie: [0.44, -0.17, 0.24], tilt: [0.44, -0.05, 0.09], wag: [0.44, -0.10, 0.22] };
const roll = SSM.rng(77); let lastPet = -1, bag = [];
const nextPet = () => { if (!bag.length) { bag = PETS.map((q, i) => i); for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(roll() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; } if (bag[bag.length - 1] === lastPet) bag.reverse(); } return lastPet = bag.pop(); };

const dog = A.dog = { does: 'away', s: 0, t: 0, speed: 0, asked: 0, alone: 0, from: 0, until: 0, next: 0, note: null };
const mood = (does) => { dog.does = does; dog.t = 0; dog.speed = 0; };
const lie = () => { mood('rest'); dog.near = 0; F.look(null); F.anim('lie'); };
const putHome = () => { F.show(true); F.place(HOME.x, HOME.z, HOME.ry); dog.s = 0; lie(); };
/* Can the camera see her? Then she may not simply be somewhere else. */
const seen = (p) => { const c = SSM.camera, d = Math.hypot(p.x - c.position.x, p.z - c.position.z); if (d > 40) return false; if (d < 3) return true; const v = c.getWorldDirection(new THREE.Vector3()); return (v.x * (p.x - c.position.x) + v.z * (p.z - c.position.z)) / d > 0.2; };
const clear = (a, b) => { const n = Math.ceil(far(a, b) / 0.12); for (let i = 0; i <= n; i++) { const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n, y = SSM.groundY(x, z, F.y + 0.4); if (SSM.isWater(x, z) && !SSM.g.deck || SSM.solid.resolve(x, y, z, 0.13).hit || Math.abs(y - F.y) > 1.2) return false; } return true; };
/* Go along the walk to `to`, this fast. Asked again on the way with another speed, she changes pace without stopping. */
const go = (to, speed) => { dog.speed = speed; dog.asked = 0; F.look(null); dog.note = F.follow(stretch(dog.s, to), { speed }); };
const track = () => { const a = along(F, dog.s, 2.5), turns = Math.round((dog.s - a.s) / round); dog.s = a.s + turns * round; };
/* Home, by whichever way round is shorter. */
const goHome = () => { mood('home'); track(); const s = ((dog.s % round) + round) % round; dog.s = s; const to = s > round / 2 ? round : 0, pts = stretch(s, to); pts.push([HOME.x, HOME.z]); F.look(null); dog.note = F.follow(pts, { speed: 1.5 }); };

const pet = () => { const from = dog.does; const [what, line] = PETS[nextPet()], P = me.P, dx = F.x - me.x, dz = F.z - me.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, likes = ['lie', 'tilt', 'wag'].includes(what), tall = innerHeight > innerWidth, [aside, past, up] = tall ? [1.7, 0.8, 0.7] : [1.5, 0.4, 0.55],
    /* where a camera could stand: k is 1 for your right-hand side and -1 for your left */ from3 = (p, k) => [p.x - uz * k * aside + ux * past, p.z + ux * k * aside + uz * past], open = (p, k) => { const q = from3(p, k); return !SSM.solid.resolve(q[0], F.y, q[1], 0.2).hit && SSM.solid.ray(p.x, F.y + 0.4, p.z, q[0], F.y + 0.5, q[1], 0.05) > 0.98; },
    /* When she likes it she comes right up beside your knee, on the side where the camera is, or your hand would never reach her. Otherwise she stays in front of your feet. */
    knee = (k) => ({ x: me.x + ux * 0.30 - uz * k * 0.50, z: me.z + uz * 0.30 + ux * k * 0.50 }), side = likes ? [1, -1].find(k => open(knee(k), k) && clear(F, knee(k))) || 0 : 0,
    near = side ? knee(side) : { x: me.x + ux * 0.92, z: me.z + uz * 0.92 }, comes = side || (d > 1.15 || d < 0.8) && what !== 'no' && clear(F, near), /* from too near she goes round in a small loop, so that she ends up facing you */ out = { x: me.x + ux * 1.4 - uz * 0.3, z: me.z + uz * 1.4 + ux * 0.3 }, loop = comes && !side && d < 0.8 && clear(F, out), path = loop ? [[out.x, out.z], [near.x, near.z]] : [[near.x, near.z]], wait = comes ? 0.5 + (loop ? far(F, out) + far(out, near) : far(F, near)) / 0.8 : 0.7, to = comes ? near : { x: F.x, z: F.z }, mine = dog.pet = { from, end: wait + 2.9, hid: pair().filter(q => q !== P && q.group.visible) }; mine.hid.forEach(q => q.show(false)); /* or somebody stands behind you, without a head */ mood('pet'); F.stop(); F.look(P); if (comes) F.follow(path, { speed: 0.9 }); W.also = []; W.lock(true); W.pose = true; me.ry = Math.atan2(F.x - me.x, F.z - me.z); P.look({ x: F.x, y: F.y + 0.2, z: F.z }); fx('pick');
  /* close to the ground, from the side, with the hand and the dog both in it; on a phone held upright a little from behind the dog, or neither fits */ const p = from3(to, side || [1, -1].find(k => open(to, k)) || 1), y = F.y, back = side ? -0.02 : 0.3; W.shot(() => ({ p: [p[0], Math.max(y, SSM.groundY(p[0], p[1], y + 1)) + up, p[1]], l: [to.x - ux * back, y + (tall ? 0.42 : 0.32), to.z - uz * back], f: tall ? 46 : 42, h: 0.004 }));
  /* sitting on the ground, with a hand held out */ hud().classList.add('gv'); P.m.seatH = 0.02; P.anim('sit'); P.talk(true, ['offer']); W.wait(wait).then(() => { if (dog.pet !== mine) return; if (side) { F.look(null); SSM.people.reach = REACH[what]; P.talk(true, ['pet']); P.gest = { n: 'pet', u: 0, d: 4.6, s: side > 0 ? 'R' : 'L' }; } if (what === 'no') { const a = [0.9, -0.9, 0].map(q => { const c = Math.cos(q), n = Math.sin(q); return { x: F.x + (ux * c + uz * n) * 0.9, z: F.z + (uz * c - ux * n) * 0.9 }; }).find(q => clear(F, q)); F.look(null); if (a) F.walkTo(a.x, a.z, 0.7); else F.anim('shake'); } else F.anim(what); H.caption({ text: line }); }); };
const petted = () => { const q = dog.pet; dog.pet = null; if (!q) return; const P = me.P; hud().classList.remove('gv'); P.m.seatH = 0.45; P.talk(false); P.look(null); if (SSM.mode === 'play') q.hid.forEach(o => o.show(true)); W.pose = false; W.shot(null); W.lock(false); H.caption(null); P.anim('idle'); };

/* Going round. She keeps a few steps in front. If you stop she goes on a little and then waits, and if you run she runs. */
const leading = (dt) => { const d = far(F, me), D = dog; track(); D.t += dt; D.asked += dt;
  if (D.does === 'sit') { /* sitting somewhere good until you have caught up and had a look */ F.look(me.P); if (d < 4 && !now) D.stay = (D.stay || 0) + dt; if (D.stay > 3.2) { D.stay = 0; mood('lead'); } else return left(dt, d); }
  if (D.s >= D.until - 0.3) { goHome(); D.round = true; return; }
  const p = along(me, D.s, 14), gap = p.d < 3 ? (() => { let g = (D.s - p.s) % round; if (g > round / 2) g -= round; if (g < -round / 2) g += round; return Math.abs(g) < d * 1.8 + 0.5 ? g : d; /* where the walk doubles back, a step away can be a long way round */ })() : d, still = me.speed < 0.3 || now;
  if (D.does === 'wait') { F.look(me.P); if ((d < 3.4 && !still || d < 2.4 || gap < -1) && !now) mood('lead'); else return left(dt, d); }
  if (gap > (still ? 4.6 : 8) || now && d > 1) { F.stop(); F.anim('look'); F.look(me.P); mood('wait'); return; }
  /* the next good place, or the end */ const sit = D.sits[0], to = sit == null ? D.until : sit; if (sit != null && D.s > sit - 0.25) { D.sits.shift(); F.stop(); F.anim('sit'); mood('sit'); D.stay = 0; return; }
  const want = clamp(me.speed + (3.2 - gap) * 0.8, 0.9, 4.6), step = [0.9, 1.4, 2.1, 2.8, 3.6, 4.6].reduce((a, b) => Math.abs(b - want) < Math.abs(a - want) ? b : a); if (!F.busy || D.asked > 0.4 && step !== D.speed) go(to, step); left(dt, d); };
/* Nobody behind her for a while: she turns round and goes home. */
const left = (dt, d) => { dog.alone = d > 24 || !A.inside || me.V ? dog.alone + dt : 0; if (dog.alone > (A.inside ? 7 : 2.5)) { dog.alone = 0; goHome(); } };
const lead = () => { F.stop(); if (far(F, HOME) < 1) dog.s = 0; dog.s = dog.does === 'home' || far(F, HOME) >= 1 ? along(F, dog.s, 4).s : 0; dog.from = dog.s; dog.until = dog.s < 1 ? round : dog.s + round; dog.sits = []; for (const k of [0, 1]) for (const s of sits) if (s + k * round > dog.s + 1 && s + k * round < dog.until - 1) dog.sits.push(s + k * round); dog.round = false; dog.alone = 0; mood('lead'); F.say('bark'); H.toast('FIGMENT KNOWS THE WAY. SHE WAITS IF YOU STOP.', { kind: 'hint' }); };

const figment = (dt) => { const D = dog, d = far(F, me); D.t += dt; W.also = [];
  if (D.does === 'away') { /* a mission or the talk has just let go of her */ if (!F.group.visible || F.y < 0.3) return putHome(); const a = along(F); if (a.d < 0.6) { D.s = a.s; return goHome(); } const p = on(a.s); if (far(F, HOME) < 1) return lie(); if (clear(F, p)) { D.s = a.s; mood('back'); F.look(null); F.walkTo(p.x, p.z, 1.2).then(ok => { if (ok && D.does === 'back') goHome(); }); return; } if (!seen(F) && !seen(HOME)) putHome(); return; }
  if (D.does === 'pet') { if (D.pet && D.t > D.pet.end) { const q = D.pet; petted(); if (q.from === 'lead' || q.from === 'wait' || q.from === 'sit') { mood('wait'); track(); F.look(me.P); } else if (q.from === 'home') goHome(); else { mood('rest'); D.near = 2; } } return; }
  if (D.does === 'lead' || D.does === 'wait' || D.does === 'sit') { D.t -= dt; leading(dt); }
  else if (D.does === 'home') { track(); if (!F.busy && far(F, HOME) < 0.3) { if (D.round) { D.round = false; if (d < 14) H.toast('ONCE ROUND THE GARDEN, AND HOME.', { kind: 'heard' }); } lie(); } else if (!F.busy && D.t > 0.5 && !D.pet) { goHome(); } else if (!seen(F) && !seen(HOME) && D.t > 6) putHome(); }
  else if (D.does === 'rest') { /* she hears somebody coming, wags, and gets up if they come close */ const near = d < 2.6 ? 2 : d < 7.5 ? 1 : 0; if (near > (D.near || 0)) { D.near = near; D.since = 0; F.look(me.P); if (near === 2) F.anim('sit'); F.anim('wag'); } else if (near < D.near) { D.since += dt; if (D.since > 5) { D.near = near; F.anim('lie'); if (near) F.anim('wag'); else F.look(null); } } else D.since = 0; if (D.near === 2 && far(F, HOME) > 1.2 && D.since > 4) goHome(); }
  /* what you can ask of her */ if (now || W.locked || me.V || D.does === 'pet') return; const out = D.does === 'lead' || D.does === 'wait' || D.does === 'sit'; if (d < (out ? 2.6 : 2.4) && Math.abs(F.y - me.y) < 1) { /* if there is a third thing to press, the `spare` one is left out: see play.js */ W.also = out ? [{ key: '1', label: 'PET THE DOG', spare: true }, { key: '2', label: 'TURN BACK' }] : [{ key: '1', label: 'PET THE DOG' }, { key: '2', label: 'WALK WITH FIGMENT', spare: true }]; if (inp.pressed('one')) pet(); else if (inp.pressed('two')) { if (out) { goHome(); } else lead(); } } };

/* Nobody steps on her: whoever is in her way is eased aside. And cars stop for her. A round thing that nobody can see goes wherever she
   goes, and is there only for somebody driving. (It is made very wide and then small, so that it can be met anywhere in the garden.) */
let post = null;
const mind = (dt) => { post.on = !!me.V && ours && F.group.visible; if (post.on) { post.x = F.x; post.z = F.z; post.y1 = F.y + 0.9; if (far(F, me) < 7 && (post.t = (post.t || 0) - dt) < 0) { post.t = 2.5; F.say('bark'); } return; } if (dog.does === 'pet' || now) return;
  for (const P of pair()) { const mine = P === me.P, x = mine ? me.x : P.x, z = mine ? me.z : P.z; if (!P.group.visible || P.vehicle || P.seat || mine && (me.water || me.air > 0)) continue; let dx = x - F.x, dz = z - F.z; const d = Math.hypot(dx, dz); if (d > 0.42 || Math.abs((mine ? me.y : P.y) - F.y) > 0.6) continue; if (d < 0.05) { dx = Math.cos(F.ry); dz = -Math.sin(F.ry); } else { dx /= d; dz /= d; }
    const k = (0.42 - d) * (1 - Math.exp(-dt * 14)), r = SSM.solid.resolve(x + (dx + dz * 0.6) * k, mine ? me.y : P.y, z + (dz - dx * 0.6) * k, 0.34), y = mine ? me.y : P.y; if (Math.abs(SSM.groundY(r.x, r.z, y) - y) > 0.3 || SSM.isWater(r.x, r.z) && !SSM.g.deck) continue; /* but nobody goes into the lake for it */ if (mine) { me.x = r.x; me.z = r.z; } else { P.x = r.x; P.z = r.z; P.sync(); } } };
/* While she leads, the camera stands a little further to the side, or you would walk behind your own back and never see her, and the
   leaves between you and her are held aside. */
let parted = false;
const beside = () => { const out = SSM.mode === 'play' && !now && !me.V && !W.active && (dog.does === 'lead' || dog.does === 'wait' || dog.does === 'sit'); W.wide = out ? (innerHeight > innerWidth ? 0.62 : 0.95) : 0;
  if ((out || dog.does === 'pet') && far(F, me) < 7) { parted = true; SSM.garden.part({ x: F.x, y: F.y + 0.25, z: F.z, r: dog.does === 'pet' ? 1.1 : 0.8 }); } else if (parted) letGo(); };
const letGo = () => { if (parted && !now) SSM.garden.part(null); parted = false; };

/* She is the size of a shoe box, and usually behind your knees. While she leads, her name floats above her. */
let nameTag = null; const at3 = new THREE.Vector3();
const label = () => { const show = SSM.mode === 'play' && !W.paused && !now && !W.active && F.group.visible && (dog.does === 'lead' || dog.does === 'wait' || dog.does === 'sit') && far(F, me) < 40; if (show) { at3.set(F.x, F.y + 0.40, F.z).project(SSM.camera); if (at3.z < 1 && Math.abs(at3.x) < 1 && Math.abs(at3.y) < 1) { nameTag.style.transform = `translate(${((at3.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - at3.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)`; nameTag.classList.add('on'); return; } } nameTag.classList.remove('on'); };

/* ================================================================ 3. COMING AND GOING */
let arrived = false, outside = 0, rise = [], riseT = 0, ours = false, called = null, told = [];
/* Everything of ours down, at once. Whoever is next finds no card, no brackets, and a dog who is standing still. */
A.hands = (off) => { if (!ours && !now) { rise = []; return; } if (now) shut(); if (dog.pet) petted(); W.also = []; rise = []; ours = false; marks.visible = false; B.clear(); F.stop(); F.look(null); post.on = false; W.wide = 0; letGo(); mood('away'); if (SSM.mode !== 'play') F.show(false); };
const take = () => { ours = true; outside = 9; mood('away'); };

/* Out of the water and onto the boards, and whoever swam along comes too. */
const LADDER = (() => { const [x, z] = at(684, 43); return { x, z }; })();
const climb = () => { const x = LADDER.x, z = LADDER.z - 0.9, up = (P, x, z) => { P.stop(); P.place(x, z, PI, SSM.groundY(x, z, 1)); P.anim('idle'); }; me.x = x; me.z = z; me.ry = PI; me.y = SSM.groundY(x, z, 1); me.vy = me.air = me.speed = 0; me.water = false; up(me.P, x, z); fx('splash', { vol: 0.4, pitch: 1.4 });
  for (const P of pair()) if (P !== me.P && !W.noBuddy && P.group.visible && P.y < -0.8 && far(P, me) < 14) up(P, x - 1.1, z - 0.4); };

const birds = () => { /* one of the four without a photograph has just called by itself */ const b = SSM.gardenBirds, n = b && b.last; if (!n || n === called) return; called = n; if (now || dog.pet) return; /* it would seem to be about the thing in the picture */ const id = Object.keys(VOICE).find(k => VOICE[k] === n); if (!id || !A.inside || told.includes(n) || !SSM.audio || SSM.audio.state !== 'on') return; told.push(n); H.toast(WORDS.stop(id).name.toUpperCase() + ', SAYS AN AUTOMATIC MATCH. WE HAVE THE SOUND AND NO PHOTOGRAPH.', { kind: 'heard' }); };

SSM.module({ name: 'garden-visit', order: 81, label: 'Waking the dog', api: A,
  build() {
    for (const s of WORDS.stops) { const [gx, gz, call] = STAND[s.id], [x, z] = at(gx, gz), y = SSM.groundY(x, z, 1.8), [tx, tz] = at(s.gx, s.gz), o = Object.assign(Object.create(s), { x, z, y, ry: Math.atan2(tx - x, tz - z) + PI, heard: !!VOICE[s.id], call }); A.stops.push(o);
      /* with the dog beside you there is a second button, so this one gets shorter */ const words = () => o.heard ? 'LISTEN TO ' + call : W.also.length ? 'COMPARE WITH THE PHOTOGRAPH' : 'COMPARE ' + call + ' WITH THE PHOTOGRAPH';
      Object.defineProperty(W.interact({ id: 'stop-' + s.id, x, z, r: 1.9, y, when: () => ours && !me.V && !me.water && !W.active && !now && !W.talking, on: () => look(o) }), 'label', { get: words }); }
    /* The swim ladder at the end of the dock. From anywhere else in the lake it is a swim round to the bank. */
    W.interact({ id: 'ladder', x: LADDER.x, z: LADDER.z + 0.5, r: 2, label: 'CLIMB OUT', when: () => !me.V && me.water && !W.talking, on: climb });
    post = SSM.solid.circle(HOME.x, HOME.z + 24, 70, 4, 'dog'); post.on = false; post.r = 0.75; makeMarks(); drawMarks(); tag = document.createElement('div'); tag.className = 'gv-model'; hud().appendChild(tag); nameTag = document.createElement('div'); nameTag.className = 'gv-name'; nameTag.textContent = 'FIGMENT'; hud().querySelector('.tags').appendChild(nameTag);
    const css = document.createElement('style'); css.textContent = `
#hud.gv .k-photo figure { position: relative; height: 26em; } .tall #hud.gv .k-photo figure { height: 24em; } .small #hud.gv .k-photo figure { height: auto; } #hud.gv .zone.right { top: 2.6rem; } .gv-tag { position: absolute; left: .5em; top: .5em; font-family: var(--big); font-weight: 400; font-size: 2.1em; line-height: 1; letter-spacing: .04em; background: var(--ink); color: var(--cream); padding: .4em .6em .48em; border-radius: .25em; }
.gv-tag.label { left: auto; right: .5em; background: var(--lemon); color: var(--ink); } .gv-tag.in { position: static; display: inline-block; margin-bottom: .7em; }
.gv-model { display: none; position: absolute; z-index: 1; left: 2.6rem; top: 3rem; background: var(--ink); color: var(--cream); padding: .8rem 1.6rem 1rem; border-radius: .5rem; text-align: center; } .gv-model.on { display: block; } .gv-model b { display: block; font-family: var(--big); font-weight: 400; font-size: 2.6rem; line-height: 1; letter-spacing: .04em; } .gv-model small { display: block; font-size: 2rem; line-height: 1.1; margin-top: .3rem; font-weight: 500; } .gv-model i { display: none; font-style: normal; font-weight: 700; font-size: 3rem; line-height: 1; margin: .9rem -.6rem 0; padding: .55rem 1rem .7rem; background: var(--lemon); color: var(--ink); border-radius: .3rem; } .gv-model.guess i { display: block; }
#hud.gv :is(.top, .goal, .minimap, .tags, .ticker) { visibility: hidden; } #hud.gv .cap { max-width: 96rem; } #hud.gv .cap p { font-size: 2.9rem; font-weight: 600; } #hud.gv.screened .gv-model { visibility: hidden; }
#hud.gv .toasts, html:not(.small):not(.tall) #hud.gv[data-mode=play]:has(.ticker.on) .toasts { left: 2.6rem; top: auto; bottom: calc(var(--bh) + 2rem); }
.tall #hud.gv .toasts { left: auto !important; top: calc(12.6rem + var(--st)) !important; bottom: auto; max-width: 31rem !important; }
.gv-name { display: none; position: absolute; left: 0; top: 0; font-family: var(--big); font-weight: 400; font-size: 1.7rem; line-height: 1; letter-spacing: .05em; background: var(--ink); color: var(--lemon); padding: .4rem .8rem .5rem; border-radius: 10rem; white-space: nowrap; } .gv-name.on { display: block; } :is(.tall, .small) .gv-name { font-size: 1.95rem; }
.small .gv-tag.label { top: auto; bottom: .5em; } .small #hud.gv .zone.right { right: calc(1.4rem + var(--sr) + var(--u) * .9); }
:is(.tall, .small) .gv-model { left: calc(1.8rem + var(--sl, 0px)); top: calc(1.8rem + var(--st)); }
`; document.head.appendChild(css); },
  update(d, t, dt) {
    label(); if (SSM.mode !== 'play' || !me.P || W.paused) return; const x = me.x, z = me.z, was = A.inside; A.inside = G.inLot(x, z) || !!G.inLake(x, z) && Math.abs(x - G.x) < 40; if (W.active) return;   /* a mission is on: hands off */
    const close = Math.hypot(x - HOME.x, z - (HOME.z + 24)) < 90;
    if (!close) { if (ours) A.hands(true); if (F.group.visible) F.show(false); return; } if (!ours) take();
    outside = A.inside ? 0 : outside + dt; marks.visible = true; drawMarks();
    /* the brackets of what has been looked at stand for as long as somebody is in the garden, and come back one after another */
    if (A.inside && !was || A.inside && dog.does === 'away') rise = SSM.game.garden.filter(id => B.at[id] && !B.up.includes(id)); if (rise.length && (riseT -= dt) <= 0) { riseT = 0.35; const id = rise.shift(); if (!B.up.includes(id)) B.raise(id); } if (outside > 4 && B.up.length) { rise = []; B.lower(); }
    if (A.inside && !arrived && !now && !W.locked) { arrived = true; H.title({ kicker: 'OUR GARDEN', big: A.name, small: 'A real garden, modeled from photographs, a drawing and two filmed walks. Yellow marks on the path: something to compare.' }, 6); }
    if (now) watching(dt); if (F.ready) { figment(dt); mind(dt); beside(); } birds(); } });
SSM.on('mode', (e) => { if (e.from === 'play') A.inside = false; });
})();
