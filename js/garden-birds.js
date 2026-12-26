/* garden-birds.js: nine of the birds who come to our garden, each in the place the garden gives it.

   Their shapes and feathers are in garden-birds-data.js, taken from the garden's own models. Their
   voices are in garden-calls.js, recorded in the garden. This file puts them on their
   perches, keeps them alive in small ways, and opens their bills in time with the sound.

   Four of the nine have been heard in the garden and never photographed there: the jay, the woodpecker,
   the crow and the hawk. `at.jay.photographed` is false for them. They are drawn as their kind
   looks, and nobody should say that this is a picture of the one who was heard.

     SSM.gardenBirds.at.owl            { x, y, z, ry, title, photographed, voice }. For the crane it is the first of the three,
                                       and keeps up with it. Names: jay woodpecker crow hawk crane owl wren cardinal heron
     SSM.gardenBirds.show(on)          all of them, there or not there
     SSM.gardenBirds.call('jay')       its recording once, from where it sits, with its bill moving. Gives back how many
                                       seconds that lasts (0 if there is no recording). { silent: true } moves the bill only
     SSM.gardenBirds.put('hawk', x, y, z, ry)   another perch, in metres. The bill points the way ry points
     SSM.gardenBirds.chatter = false   nobody calls unless asked. Otherwise, while somebody is playing and stands in the
                                       garden, one of them calls now and then. Never in the talk, and never in a loop.

   For autopilot everything can be worked out from a number, so that any moment can be jumped to:
     SSM.gardenBirds.moment(12.5, { jay: 1.2 })   all of them as they are 12.5 seconds in, the jay 1.2 seconds into its call
     SSM.gardenBirds.moment(null)                 back to living by themselves */
'use strict';
(() => {
const T = THREE, D = SSM.gardenBirdsData, L = SSM.layout, { clamp, lerp } = SSM, { sin, cos, abs, min, max, floor, sqrt, PI, atan2, hypot, tanh } = Math, TAU = PI * 2;
const S = 0.3048 / 4.9, ss = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const decode = (s, Kind) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Kind(a.buffer); };

/* From the garden's own drawing to the game. The garden is turned half way round, so its street side is north. */
const spot = (gx, gz) => [160 - (gx - 567) * S, 338 - (gz - 700) * S];
const landAt = (x, z, ground) => { const g = L.garden && L.garden.height ? L.garden.height(x, z) : null; return g != null ? g : L.garden ? 1.292 + ground * S : SSM.groundY(x, z, 1.5); };

const A = { ready: false, shown: !!L.garden, chatter: true, at: {}, group: new T.Group(), names: Object.keys(D.birds) }, flock = []; A.group.name = 'garden-birds';

/* ================================================================ HOW EACH ONE MOVES
   A bird is a handful of joints. For each picture this works out where every joint has got to, as the
   difference from how the bird was drawn. The rhythms are the garden's own. */
const M4 = () => new T.Matrix4(), a_ = M4(), b_ = M4(), c_ = M4(), p_ = new T.Vector3(), t_ = new T.Vector3();
/* turn round the upright, then nod, about a point */
const about = (o, px, py, pz, ry, rz) => { const cy = cos(ry), sy = sin(ry), cz = cos(rz), sz = sin(rz); return o.set(cy * cz, -cy * sz, sy, px, sz, cz, 0, py, -sy * cz, sy * sz, cy, pz, 0, 0, 0, 1); };
const HEAD = { jay: { sway: 0.361, nod: 0.02 }, woodpecker: { side: -0.663, sway: 0.216, nod: 0.182, call: 0.025, open: 0.16, tail: 0.005 }, crow: { sway: 0.361, nod: 0.02, puff: 0.046 }, hawk: { sway: 0.361, nod: 0.02, open: 0.34, slow: 0.73 }, wren: { side: 0.023, sway: 0.235, nod: 0.267, slow: 1.45, tail: 0.1 }, cardinal: { sway: 0.361, nod: 0.158, open: 0.29 } };
const perched = (b, t, call) => {
  const h = HEAD[b.id], J = b.J, q = t * (h.slow || 1), head = J.head, y = 1 + 0.006 * sin(q * 3.3) + call * (b.id === 'crow' ? 0.026 : 0.009);
  /* the head looks one way, stays, and looks the other way: a bird does not swing its head, it changes its mind */
  const ry = (h.side || 0) + h.sway * tanh(3 * sin(q * 1.2 + cos(q * 0.71))), rz = 0.058 * sin(q * 2.32) + 0.054 * sin(q * 0.84) + call * (h.call || 0.095) + h.nod;
  J.body.m.makeScale(1, y, 1); about(a_, head.x, head.y * y, head.z, ry, rz); b_.makeRotationZ(-h.nod); b_.multiply(c_.makeTranslation(-head.x, -head.y, -head.z)); head.m.multiplyMatrices(a_, b_);
  open(J, -call * (h.open || 0.26)); const tail = J.tail; tail.m.copy(tail.bind).multiply(a_.makeRotationZ((h.tail || 0.034) * sin(q * 2.48))).multiply(tail.back); };
/* the lower half of the bill turns on its hinge, and goes wherever the head goes */
const open = (J, angle) => { const j = J.jaw; j.m.copy(J.head.m).multiply(j.bind).multiply(a_.makeRotationZ(angle)).multiply(j.back); };
const owlish = (b, t, call) => { const J = b.J, h = J.head; about(a_, h.x, h.y + 0.031 * sin(t * 1.386), h.z, 2.298 + 0.193 * sin(t * 0.713) + 0.108 * tanh(5 * sin(t * 1.85)), -0.062 + 0.043 * cos(t * 1.38) + 0.13 * call); h.m.copy(a_).multiply(c_.makeTranslation(-h.x, -h.y, -h.z)); open(J, -call * 0.46); J.body.m.makeScale(1, 1 + 0.004 * sin(t * 1.9), 1); };
/* The two on long legs. The neck is a curve through seven points, high for looking and low for feeding; the legs follow the feet. */
const UP = { crane: [[0.64, 0.31], [0.95, 0.61], [1.097, 1.09], [1.191, 1.81], [1.248, 2.43], [1.32, 2.609], [1.449, 2.685]], heron: [[0.58, 0.26], [0.993, 0.47], [1.31, 0.95], [1.46, 1.38], [1.344, 1.787], [1.472, 2.004], [1.62, 2.068]] }, DOWN = [[0.72, -0.29], [0.988, -0.57], [1.198, -1.025], [1.452, -1.581], [1.798, -1.65], [2.141, -1.625], [2.339, -1.868]];
const bow = Array.from({ length: 7 }, () => new T.Vector3()), curve = new T.CatmullRomCurve3(bow);
const limb = (j, x, y, z, u, v) => { const l = hypot(u - x, v - y), sn = (u - x) / l, cs = (y - v) / l; /* straight down when nothing leans */ a_.set(cs, -sn * l, 0, x, sn, cs * l, 0, y, 0, 0, 1, z, 0, 0, 0, 1); j.m.multiplyMatrices(a_, j.back); };
const wading = (b, t, call, phase, stride, bend) => {
  const J = b.J, crane = b.id === 'crane', lean = crane ? bend : 0, tall = crane ? 3.18 : 2.31, base = tall - lean * 0.25 + cos(phase * 2) * stride * 0.041 + sin(t * 1.93) * 0.012;
  J.body.m.copy(a_.makeRotationZ((crane ? 0.184 : 0.049) * (1 - lean) - lean * 0.79).setPosition(0, base, 0)).multiply(J.body.back);
  const up = UP[b.id]; for (let i = 0; i < 7; i++) bow[i].set(lerp(up[i][0], DOWN[i][0], lean) + i / 6 * (0.076 * sin(t * 0.97) + 0.14 * stride * sin(phase * 2)), lerp(up[i][1], DOWN[i][1], lean) + base + 0.049 * sin(t * 1.46 + i * 0.28) * i / 6, 0);
  for (let k = 0; k < 6; k++) { const j = J['neck' + k]; curve.getPoint(k / 5, p_); curve.getTangent(k / 5, t_); j.m.multiplyMatrices(a_.makeRotationZ(atan2(t_.y, t_.x)).setPosition(p_), j.back); }
  about(a_, p_.x, p_.y, p_.z, 0.294 * sin(t * 0.95) * (1 - lean), -0.106 - lean * 1.25 + call * (crane ? 0.186 : 0.103) + 0.058 * sin(t * 2.48)); J.head.m.multiplyMatrices(a_, J.head.back); open(J, -call * (crane ? 0.207 : 0.148));
  for (const s of [-1, 1]) { const n = s < 0 ? 'R' : 'L', w = (((phase + (s < 0 ? PI : 0)) / TAU) % 1 + 1) % 1; /* while a foot is down it goes back exactly as fast as the bird goes forward; then it is picked up and brought to the front */
    const q = w < 0.5 ? 1 - 4 * w : -cos((w - 0.5) * TAU), lift = w < 0.5 ? 0 : sin((w - 0.5) * TAU), x = s * (crane ? 0.407 : 0.151) * (1 - 0.6 * stride) + stride * 0.64 * q, y = stride * 0.30 * lift, z = s * 0.226, kx = 0.51 * x - 0.207 - 0.1 * lean - 0.10 * stride * lift, ky = base * 0.417 + y * 0.6;
    limb(J['thigh' + n], 0.04, base - 0.21, z, kx, ky); limb(J['shin' + n], kx, ky, z, x, y); J['toes' + n].m.multiplyMatrices(a_.makeRotationZ(-y * 1.5).setPosition(x, y, z), J['toes' + n].back); } };

/* Where the three cranes go: slow rounds of the meadow, stopping to look and to feed. Both the pace and the way round are laid
   out in tables beforehand, so the place at any second can be looked up without having walked there. */
const ROUNDS = [[339.75, 1086.5, 4.18, 13.5, 0, 2.78, 1, 0.73], [305, 1147, 22, 5.6, -0.16, 3.8, 0.98, 2.21], [305, 1100.13, 22, 1.26, 0, 0.66, 0.937, 4.21]].map(([x, z, w, d, slope, start, size, mood], i) => {
  const N = 256, ring = new Float64Array(N + 1), going = new Float64Array(N + 1), point = (a) => [x + w * sin(a), z + d * cos(a) + w * sin(a) * slope], beat = TAU / 0.53, speed = 3.65 + i * 0.31, pace = (t) => 1 - ss(-0.14, 0.41, sin(t * 0.53 + mood)); let p = point(start);
  for (let k = 1; k <= N; k++) { const q = point(start + k / N * TAU); ring[k] = ring[k - 1] + hypot(q[0] - p[0], q[1] - p[1]); p = q; going[k] = going[k - 1] + pace((k - 0.5) / N * beat) * speed * beat / N; }
  const place = (s) => { s = ((s % ring[N]) + ring[N]) % ring[N]; let a = 0, b = N; while (b - a > 1) { const m = (a + b) >> 1; if (ring[m] > s) b = m; else a = m; } return point(start + (a + (s - ring[a]) / (ring[a + 1] - ring[a])) / N * TAU); };
  return { size, at(t) { const n = floor(t / beat), f = (t / beat - n) * N, k = min(N - 1, floor(f)), s = n * going[N] + lerp(going[k], going[k + 1], f - k), a = place(s - 1), b = place(s), c = place(s + 1); const rest = sin((t - 0.2) * 0.53 + mood); return { x: b[0], z: b[1], dx: c[0] - a[0], dz: c[1] - a[1], s, pace: pace(t), bend: ss(0.42, 0.86, rest) }; } }; });

/* ================================================================ BUILDING THEM */
const shapes = {};
const shape = (id) => { if (shapes[id]) return shapes[id]; const d = D.birds[id], q = decode(d.position, Int16Array), n = floor(q.length / 3), p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) p[i] = q[i] / d.size;
  const sk = decode(d.skin, Uint8Array), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), nn = decode(d.normal, Int8Array), n4 = new Int8Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = sk[i * 3]; si[i * 4 + 1] = sk[i * 3 + 1]; sw[i * 4] = 255 - sk[i * 3 + 2]; sw[i * 4 + 1] = sk[i * 3 + 2]; for (let k = 0; k < 3; k++) n4[i * 4 + k] = nn[i * 3 + k]; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(n4, 4, true)); g.setAttribute('uv', new T.BufferAttribute(decode(d.uv, Uint16Array), 2, true)); g.setAttribute('fin', new T.BufferAttribute(decode(d.finish, Uint8Array), 2, true)); g.setAttribute('skinIndex', new T.Uint8BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4, true)); g.setIndex(new T.BufferAttribute(decode(d.index, Uint16Array), 1));
  /* a box big enough for whatever it does, measured once */ g.computeBoundingBox(); g.boundingBox.expandByScalar(id === 'crane' ? 1.2 : 0.4); g.boundingSphere = g.boundingBox.getBoundingSphere(new T.Sphere()); const [near, mid, far] = d.runs.map(([start, count]) => ({ start, count })); g.userData.runs = [near, mid, mid, far, far, far]; return shapes[id] = g; };
const plumage = () => { const map = new T.Texture(), im = new Image(); map.colorSpace = T.SRGBColorSpace; map.flipY = false; map.anisotropy = 4; im.onload = () => { SSM.handOver(map, im); A.ready = true; }; im.src = D.feathers; const m = new T.MeshStandardMaterial({ map, roughness: 1 }); m.name = 'garden-birds';
  return SSM.patchMaterial(m, { key: 'garden-birds', wet: true, head: 'varying vec2 vFin;\n', extra: (sh) => { sh.vertexShader = 'attribute vec2 fin; varying vec2 vFin;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFin = fin;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFin.x;')
      /* the glint in an eye shines by itself; feathers are soft, so a little light creeps round to the shaded side and along the edge against the sun.
         The game's shade is deep and blue, which turned the owl's brown back and the crow's wing into a black hole: on birds the shade is lighter and less blue, and the darkest feathers are lifted a little */
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vFin.y > 0.5) totalEmissiveRadiance += diffuseColor.rgb*0.8;')
      .replace('#include <lights_fragment_end>', '{ float edge = pow(1.0 - saturate(dot(normal, geometryViewDir)), 3.0); float wrap = saturate(dot(normal, directLight.direction)*0.5 + 0.5); reflectedLight.directDiffuse += diffuseColor.rgb*directLight.color*(edge*0.10 + 0.045)*wrap; irradiance = mix(vec3(dot(irradiance, vec3(0.3, 0.6, 0.1))), irradiance, 0.4)*(1.9 - 0.8*saturate(dot(normal, directLight.direction))); }\n#include <lights_fragment_end>')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= 1.0 + 0.9*exp(-dot(diffuseColor.rgb, vec3(0.333))*18.0);'); } }); };
const hatch = (id, k, mat) => { const d = D.birds[id], J = {}, n = d.bones.length, wide = 8, data = new Float32Array(wide * wide * 4); const mats = d.bones.map(([name, ...e]) => { const bind = M4().fromArray(e), j = J[name] = { bind, back: bind.clone().invert(), m: M4(), x: e[12], y: e[13], z: e[14] }; return j; });
  const me = new T.SkinnedMesh(shape(id), mat); me.name = 'garden-bird-' + id; me.bindMode = 'detached'; const s = new T.Skeleton(Array.from({ length: n }, () => new T.Bone())); s.boneMatrices = data; s.boneTexture = new T.DataTexture(data, wide, wide, T.RGBAFormat, T.FloatType); s.update = () => {}; s.computeBoneTexture = () => s; me.bind(s, new T.Matrix4()); me.boundingBox = me.geometry.boundingBox; me.boundingSphere = me.geometry.boundingSphere; me.receiveShadow = true; me.castShadow = false;
  const root = new T.Group(); root.add(me); A.group.add(root); SSM.watch(me); const b = { id, k, d, J, joints: mats, data, skel: s, me, root, size: d.cm / 100 / d.units * (id === 'crane' ? ROUNDS[k].size : 1), tall: d.cm / 100, start: -1, said: 0 }; root.scale.setScalar(b.size); flock.push(b); return b; };

const place = (b, x, y, z, ry) => { b.root.position.set(x, y, z); b.root.rotation.y = ry - PI / 2; const a = A.at[b.id]; if (a && !b.k) { a.x = x; a.y = y; a.z = z; a.ry = ry; } };
/* how wide the bill is open: how loud the recording is at that moment, 0 to 1 */
const voice = (id) => SSM.gardenCalls && SSM.gardenCalls[id];
const loud = (id, s) => { const v = voice(id); if (!v || s == null || s < 0) return 0; const f = s * 40, i = floor(f), l = v.levels; if (i >= l.length) return 0; const a = +l[i], c = +(l[i + 1] || 0); return lerp(a, c, f - i) / 9; };
let held = null, now = 0;
const pose = (b, t, call) => { t += b.k * 2 + 1.7 * A.names.indexOf(b.id);
  if (b.id === 'crane') { const q = ROUNDS[b.k].at(t), [x, z] = spot(q.x, q.z), ground = SSM.groundY(x, z, landAt(x, z, D.birds.crane.ground) + 0.5); if (!b.moved) place(b, x, ground, z, atan2(-q.dx, -q.dz)); wading(b, t, call, b.moved ? 0 : q.s * S / b.size * PI / 1.28, b.moved ? 0 : q.pace, q.bend); }
  else if (b.id === 'heron') wading(b, t, call, 0, 0, 0); else if (b.id === 'owl') owlish(b, t, call); else perched(b, t, call);
  for (let i = 0; i < b.joints.length; i++) b.joints[i].m.toArray(b.data, i * 16); b.skel.boneTexture.needsUpdate = true; };

/* ================================================================ SHADE ON THE GROUND
   A crane's leg is thinner than one step of the game's shadow map, which loses the whole bird. So the four who stand on the ground
   have a soft shade of their own: a strip laid away from the sun, on which legs, body and neck are painted, plus a dark
   patch at the feet. Where the game's own shadow already falls, it is left out. */
const ROWS = 6, shade = {}, sun = new T.Vector3();
const makeShade = () => { const who = shade.who = flock.filter(b => b.id === 'crane' || b.id === 'owl'), n = who.length * ROWS * 2, g = new T.BufferGeometry(), idx = []; shade.p = new Float32Array(n * 3); shade.q = new Float32Array(n * 4); const nn = new Float32Array(n * 3); for (let i = 0; i < n; i++) nn[i * 3 + 1] = 1; who.forEach((b, k) => { for (let i = 0; i < ROWS - 1; i++) { const a = (k * ROWS + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
  g.setAttribute('position', new T.BufferAttribute(shade.p, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('normal', new T.BufferAttribute(nn, 3)); g.setAttribute('about', new T.BufferAttribute(shade.q, 4).setUsage(T.DynamicDrawUsage)); g.setIndex(idx); g.userData.loose = true;
  const m = new T.ShadowMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); m.name = 'garden-birds-shade'; shade.dark = { value: 0.5 };
  m.onBeforeCompile = (sh) => { sh.uniforms.uDark = shade.dark; sh.vertexShader = 'attribute vec4 about; varying vec4 vA;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = about;') /* the painted ground and the ground one stands on differ by a centimetre here and there: count the shade as a little nearer than it is */
    .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 q = mvPosition; q.xyz *= 1.0 - 0.012/max(0.1, length(q.xyz)); q = projectionMatrix*q; gl_Position.z = q.z/q.w*gl_Position.w; }'); sh.fragmentShader = 'varying vec4 vA; uniform float uDark;\n' + sh.fragmentShader.replace(/gl_FragColor\s*=[^;]+;/, `
    float lit = 1.0;\n#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1\n lit = ssmSunShadow();\n#endif
    /* vA: how far up the bird this bit of shade comes from (0 feet, 1 crown); how far to the side, in metres; half the body's width as the sun sees it; how long the whole shade is, in metres, above 0 for a crane and below 0 for the owl */
    float h = vA.x, a = abs(vA.y), soft = 0.012 + 0.05*max(h,0.0), k = 0.0;
    if (vA.w > 0.0) { k = max(k, 0.75*(1.0 - smoothstep(0.012, 0.012 + soft, abs(a - 0.045)))*smoothstep(-0.02,0.03,h)*(1.0 - smoothstep(0.42,0.5,h))); vec2 e = vec2((h - 0.56)/0.17, a/vA.z); k = max(k, 1.0 - smoothstep(0.55, 1.25, length(e))); k = max(k, (1.0 - smoothstep(0.02, 0.03 + soft, a))*smoothstep(0.55,0.7,h)*(1.0 - smoothstep(0.93,1.05,h))); }
    else { vec2 e = vec2((h - 0.45)/0.55, a/vA.z); k = 1.0 - smoothstep(0.5, 1.2, length(e)); }
    vec2 f = vec2(h*vA.w, a)/(vA.w > 0.0 ? 0.075 : 0.10); float near = 0.5*exp(-dot(f,f));
    gl_FragColor = vec4(0.012, 0.016, 0.028, 1.0 - (1.0 - k*uDark*lit)*(1.0 - near));`); }; m.customProgramCacheKey = () => 'garden-birds-shade';
  const me = shade.me = new T.Mesh(g, m); me.name = 'garden-birds-shade'; me.receiveShadow = true; me.frustumCulled = false; me.renderOrder = 1; A.group.add(me); };
const castShade = (c) => { const near = shade.who.some(b => b.root.position.y > -20 && hypot(b.root.position.x - c.x, b.root.position.z - c.z) < 32); shade.me.visible = near; if (!near) return; const sk = SSM.sky; if (sk && sk.sunDir) sun.copy(sk.sunDir); else sun.set(0.4, 0.8, 0.3); const flat = hypot(sun.x, sun.z) || 1, dx = -sun.x / flat, dz = -sun.z / flat, slant = min(3.2, flat / max(0.05, sun.y)), light = sk && sk.sun; shade.dark.value = light && light.isLight ? 0.62 * clamp(light.intensity / 2.2, 0, 1) * (light.shadow ? light.shadow.intensity : 1) : 0.5;
  shade.who.forEach((b, k) => { const p = b.root.position, crane = b.id === 'crane', tall = crane ? b.tall * ROUNDS[b.k].size : 0.40, rel = b.root.rotation.y + PI / 2, side = abs(sin(rel) * dz - cos(rel) * dx), half = crane ? 0.10 + 0.17 * side : 0.13 + 0.07 * side, w = half * 1.4 + 0.06, back = 0.18; /* starts a little behind the feet */
    for (let i = 0; i < ROWS; i++) { const h = lerp(-back / slant / tall, 1.08, i / (ROWS - 1)), s = h * tall * slant; for (let e = 0; e < 2; e++) { const a = e ? w : -w, j = ((k * ROWS + i) * 2 + e), x = p.x + dx * s - dz * a, z = p.z + dz * s + dx * a; shade.p[j * 3] = x; shade.p[j * 3 + 1] = p.y < -20 ? p.y /* a bird put away under the ground takes its shade along */ : SSM.groundY(x, z, p.y + 0.35) + (i > 1 ? 0.025 : 0.008); shade.p[j * 3 + 2] = z; shade.q[j * 4] = h; shade.q[j * 4 + 1] = a; shade.q[j * 4 + 2] = half; shade.q[j * 4 + 3] = (crane ? 1 : -1) * tall * slant; } } });
  const q = shade.me.geometry.attributes; q.position.needsUpdate = q.about.needsUpdate = true; };

/* ================================================================ THREE BUTTERFLIES
   Nobody names them and nobody has to catch them. Each has one flower. It sits there with its wings slowly opening and
   closing, goes for a turn round the bed, and comes back. All three are one small drawing, worked out again for each picture. */
const FLY = 14, fly = { on: false }, face = (x, y, z) => { const l = hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const makeFlies = () => { const n = D.butterflies.length, g = new T.BufferGeometry(), uv = [], idx = []; D.butterflies.forEach((b, i) => { const o = i * FLY, u0 = i / n, u1 = (i + 1) / n, e = 0.004; /* a wing: two corners on the back, two out at the side, for each side */ for (let s = 0; s < 2; s++) { uv.push(u0 + e, 0.02, u1 - e, 0.02, u0 + e, 1, u1 - e, 1); const q = o + s * 4; idx.push(...(s ? [q, q + 2, q + 1, q + 1, q + 2, q + 3] : [q, q + 1, q + 2, q + 1, q + 3, q + 2])); }
    const q = o + 8; for (let k = 0; k < 6; k++) uv.push(u0 + (u1 - u0) * 0.52, 0.045); /* the body, dark, from the picture's own shoulder */ for (const [a, c, d] of [[0, 2, 3], [0, 3, 4], [0, 4, 5], [0, 5, 2], [1, 3, 2], [1, 4, 3], [1, 5, 4], [1, 2, 5]]) idx.push(q + a, q + c, q + d); });
  fly.p = new Float32Array(n * FLY * 3); fly.n = new Float32Array(n * FLY * 3); g.setAttribute('position', new T.BufferAttribute(fly.p, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('normal', new T.BufferAttribute(fly.n, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.userData.loose = true;
  const map = new T.Texture(), im = new Image(); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4; im.onload = () => { SSM.handOver(map, im); }; im.src = D.wings; const m = new T.MeshStandardMaterial({ map, roughness: 0.75, alphaTest: 0.4, side: T.DoubleSide }); m.name = 'garden-butterflies'; const me = fly.me = new T.Mesh(g, SSM.patchMaterial(m, { key: 'garden-butterflies' })); me.name = 'garden-butterflies'; me.frustumCulled = false; me.visible = false; A.group.add(me);
  fly.home = D.butterflies.map(([gx, h, gz, ground, cm], i) => { const [x, z] = spot(gx, gz); return { x, y: landAt(x, z, ground) + h * S + 0.012, z, k: cm / 100 / 3.16, i }; }); };
/* where one is at a moment: k is how much it is flying, 0 on its flower */
const trip = (h, t) => { const f = ((t + h.i * 9.3) / (27 + h.i * 4)) % 1, k = ss(0.36, 0.43, f) * ss(1, 0.92, f), a = f * TAU * 2 + h.i; return { k, x: h.x + k * (0.95 * sin(a) + 0.42 * sin(a * 2.7 + 1) + 0.10 * sin(t * 5.1)), y: h.y + k * (0.42 + 0.22 * sin(a * 1.6 + 2) + 0.05 * sin(t * 7.7) + 0.05 * sin(t * 12.3)), z: h.z + k * (0.75 * cos(a * 1.3) + 0.35 * sin(a * 3.1) + 0.09 * cos(t * 6.3)) }; };
const flutter = (t, c) => { const near = fly.home.some(h => hypot(h.x - c.x, h.z - c.z) < 22); fly.me.visible = near; if (!near) return; for (const h of fly.home) { const a = trip(h, t), b = trip(h, t + 0.12), ry = lerp(0, atan2(b.x - a.x, b.z - a.z), a.k > 0.02 ? 1 : 0) + (a.k > 0.02 ? 0 : h.i * 2.1 + 0.5), up = a.k > 0 ? lerp(0.75 + 0.55 * sin(t * 1.7 + h.i), 0.35 + 0.95 * sin(t * 52 + h.i), ss(0, 0.2, a.k)) : 0.75 + 0.55 * sin(t * 1.7 + h.i), nose = -0.25 * a.k, sy = sin(ry), cy = cos(ry), sn = sin(nose), cn = cos(nose), o = (h.i * FLY) * 3, k = h.k;
    /* its own frame: f forward, r to its side, u up */ const put = (v, f, r, u, nf, nr, nu) => { const F = f * cn + u * sn, U = -f * sn + u * cn, j = o + v * 3; fly.p[j] = a.x + (F * sy + r * cy) * k; fly.p[j + 1] = a.y + (U + 0.5) * k; fly.p[j + 2] = a.z + (F * cy - r * sy) * k; const N = face(nf * sy + nr * cy, nu, nf * cy - nr * sy); fly.n[j] = N[0]; fly.n[j + 1] = N[1]; fly.n[j + 2] = N[2]; };
    for (let s = 0; s < 2; s++) { const d = s ? -1 : 1, c1 = cos(up), s1 = sin(up); for (let e = 0; e < 4; e++) { const out = e > 1 ? 4.9 : 0, f = e & 1 ? -2.9 : 2.1; put(s * 4 + e, f, d * out * c1, out * s1 + 0.12, 0, -d * s1, c1); } } put(8, 0.95, 0, 0, 1, 0, 0.2); put(9, -1.9, 0, -0.1, -1, 0, 0.2); put(10, -0.2, 0, 0.24, 0, 0, 1); put(11, -0.2, 0.2, 0, 0, 1, 0); put(12, -0.2, 0, -0.24, 0, 0, -1); put(13, -0.2, -0.2, 0, 0, -1, 0); }
  const q = fly.me.geometry.attributes; q.position.needsUpdate = q.normal.needsUpdate = true; };

/* ================================================================ WHAT OTHERS CALL */
Object.assign(A, {
  show(on = true) { A.shown = !!on; A.group.visible = A.shown; return A; },
  call(name, o = {}) { const b = flock.find(q => q.id === name), v = voice(name); if (!b || !v) return 0; const a = A.at[name]; if (o.silent || !SSM.audio || !SSM.audio.call || !SSM.audio.call(name, { x: a.x, y: a.y, z: a.z, vol: o.vol == null ? 1 : o.vol, began: () => { b.start = now; } })) b.start = now; return v.levels.length / 40; },
  put(name, x, y, z, ry) { const b = flock.find(q => q.id === name); if (b) { b.moved = true; place(b, x, y, z, ry == null ? A.at[name].ry : ry); } return A; },
  moment(t, calls) { held = t == null ? null : { t, calls: calls || {} }; if (held && !A.shown) A.show(true); return A; } });

/* Now and then, one of them calls: whoever is close enough to be heard, half a minute or more apart, and not in a storm. */
/* Coming near, their recordings are unpacked one at a time, so that the first call is not late. */
let nap = 1, unpacked = 0; const unpack = (dt, c) => { if (unpacked >= A.names.length || (nap -= dt) > 0) return; nap = 0.7; if (hypot(c.x - 160, c.z - 338) > 90 || !SSM.audio || !SSM.audio.call || SSM.audio.state !== 'on') return; const n = A.names[unpacked++]; if (voice(n)) SSM.audio.call(n, { ready: true }); };
const R = SSM.rng(1204); let wait = 9; const chat = (dt, c) => { if ((wait -= dt) > 0) return; wait = 22 + R() * 34; if (!A.chatter || SSM.mode === 'auto' || SSM.sky && SSM.sky.now && SSM.sky.now.storm > 0.25) return; const near = A.names.filter(n => voice(n) && hypot(A.at[n].x - c.x, A.at[n].z - c.z) < 34 && n !== A.last); if (!near.length) return; A.last = near[floor(R() * near.length)]; A.call(A.last); };

const build = () => { const mat = plumage(); for (const id of A.names) { const d = D.birds[id]; A.at[id] = { x: 0, y: 0, z: 0, ry: 0, title: d.title, photographed: d.photographed, voice: !!voice(id) }; for (let k = 0; k < (id === 'crane' ? 3 : 1); k++) hatch(id, k, mat);
    if (id !== 'crane') { const [x, z] = spot(d.at[0], d.at[2]), b = flock[flock.length - 1]; const y = id === 'crow' && L.garden ? 1.292 + d.ground * S : landAt(x, z, d.ground) + (id === 'crow' ? 14.14 : d.at[1]) * S; place(b, x, y, z, d.facing + PI * 1.5); } }
  makeShade(); makeFlies(); A.group.visible = A.shown; SSM.actors.add(A.group); for (const b of flock) pose(b, 0, 0); };

SSM.gardenBirds = A;
/* After autopilot and play have placed the camera. */
SSM.module({ name: 'garden-birds', order: 96, label: 'Garden birds', api: A, build, update(dt) { now += dt; if (!A.group.visible) return; const c = SSM.camera.position; if (hypot(c.x - 160, c.z - 338) > 260 && !flock.some(b => b.moved)) return; unpack(dt, c); if (!held) chat(dt, c); flutter(held ? held.t : now, c);
  for (const b of flock) { const p = b.root.position, far = hypot(p.x - c.x, p.y - c.y, p.z - c.z); /* a wren stops being drawn at 24 metres, where it is six dots high; a crane at 118 */ b.me.visible = far < 12 + b.tall * 95; if (b.id !== 'crane' && !b.me.visible) continue; const call = b.k ? 0 : held ? loud(b.id, held.calls[b.id]) : b.start >= 0 ? loud(b.id, now - b.start) : 0; pose(b, held ? held.t : now, call); } castShade(c); } });
})();
