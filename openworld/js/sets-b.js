/* sets-b.js: five set pieces for the second half of the drive.

     SSM.sets.fleet      twelve driverless carts pour out of the theme park to help
     SSM.sets.unseen     the seven things the room could not see, standing in the dark
     SSM.sets.audience   sixty people in the seats at the keynote
     SSM.sets.papers     the syllabus cannon, and loose pages falling from the sky
     SSM.sets.chase      Reviewer 2, in play mode only

   fleet, unseen and audience are pictures of a number: give them the same number
   and they show the same thing, so the director can jump about in time. papers and
   chase are alive and only run forwards. Nothing here is drawn until it is used. */
'use strict';
(() => {
const T = THREE, { clamp, lerp, inv, smooth, easeOut, easeIn, rng, TAU, C } = SSM, PI = Math.PI, HALF = PI / 2;
const L = SSM.layout, S = L.sites, sets = SSM.sets = SSM.sets || {};
const M = (n) => SSM[n] || {};
const fx = (n, o) => { if (M('audio').fx) SSM.audio.fx(n, o || {}); };
const hud = (k, ...a) => { const h = M('hud'); if (h[k]) return SSM.safe('hud.' + k, () => h[k](...a)); };
const V3 = T.Vector3, _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _s = new V3(1, 1, 1), _v = new V3(), _w = new V3(), _c = new T.Color();
/* A repeatable number between 0 and 1 for thing number i. */
const hash = (i, k = 0) => { const s = Math.sin(i * 127.1 + k * 311.7 + 74.7) * 43758.5453; return s - Math.floor(s); };
const tone = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
/* A smooth 0 to 1 between two moments, and a bump that rises and falls back. */
const ramp = (a, b, t) => smooth(inv(a, b, t)), bump = (t) => t <= 0 || t >= 1 ? 0 : Math.sin(PI * t);

/* ================================================================ SOLID LETTERS
   The poster font is drawn once on a hidden canvas; we walk round the edge of each
   letter and pull that outline forward into a block, bevelled like a shop sign. */
const EM = 220, glyphs = {}, STEPS = ['', 'LB', 'BR', 'LR', 'RT', 'LBRT', 'BT', 'LT', 'TL', 'TB', 'TLBR', 'TR', 'RL', 'RB', 'BL', ''];
let pen = null;
const penFor = (font) => { if (!pen) { const cv = document.createElement('canvas'); cv.width = EM * 1.4; cv.height = EM * 1.5; pen = cv.getContext('2d', { willReadFrequently: true }); } pen.font = SSM.font(font, EM); pen.textBaseline = 'alphabetic'; return pen; };
/* Throw away points that sit on a straight line between their neighbours. */
const simplify = (pts, eps) => { const keep = (a, z) => { const [ax, ay] = pts[a], [bx, by] = pts[z], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1; let far = 0, at = -1; for (let i = a + 1; i < z; i++) { const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / l; if (d > far) { far = d; at = i; } } return far > eps ? [...keep(a, at), ...keep(at, z)] : [pts[a]]; };
  let mid = 0, best = 0; pts.forEach((p, i) => { const d = Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]); if (d > best) { best = d; mid = i; } }); pts = [...pts, pts[0]]; return [...keep(0, mid), ...keep(mid, pts.length - 1)]; };
const area = (l) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const within = (p, l) => { let r = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > p[1]) !== (l[j][1] > p[1]) && p[0] < (l[j][0] - l[i][0]) * (p[1] - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) r = !r; return r; };
const glyph = (ch, font) => { const key = font + ch; if (glyphs[key]) return glyphs[key];
  const c = penFor(font), W = c.canvas.width, H = c.canvas.height, X0 = EM * 0.15, Y0 = EM * 1.15; c.clearRect(0, 0, W, H); c.fillStyle = '#fff'; c.textAlign = 'left'; c.fillText(ch, X0, Y0); const d = c.getImageData(0, 0, W, H).data, A = (i, j) => d[(j * W + i) * 4 + 3] / 255, next = new Map(), at = new Map();
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { const a = A(i, j), b = A(i + 1, j), e = A(i + 1, j + 1), f = A(i, j + 1), s = STEPS[(a > 0.5 ? 8 : 0) | (b > 0.5 ? 4 : 0) | (e > 0.5 ? 2 : 0) | (f > 0.5 ? 1 : 0)]; if (!s) continue;
    const E = { T: [j * W + i, i + (0.5 - a) / (b - a), j], B: [(j + 1) * W + i, i + (0.5 - f) / (e - f), j + 1], L: [-(j * W + i) - 1, i, j + (0.5 - a) / (f - a)], R: [-(j * W + i + 1) - 1, i + 1, j + (0.5 - b) / (e - b)] };
    for (let k = 0; k < s.length; k += 2) { const p = E[s[k]], q = E[s[k + 1]]; next.set(p[0], q[0]); at.set(p[0], p); } }
  const loops = [], seen = new Set(); for (const st of next.keys()) { if (seen.has(st)) continue; const lp = []; let p = st; while (p !== undefined && !seen.has(p)) { seen.add(p); const q = at.get(p); lp.push([(q[1] - X0) / EM, (Y0 - q[2]) / EM]); p = next.get(p); } if (lp.length > 8) loops.push(simplify(lp, 0.0022)); }
  const big = loops.filter(l => l.length > 2 && Math.abs(area(l)) > 0.0003).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a))), sign = big.length ? Math.sign(area(big[0])) : 1, outer = [];
  for (const l of big) { const v = l.map(p => new T.Vector2(p[0], p[1])); if (Math.sign(area(l)) === sign) outer.push({ l, s: new T.Shape(v) }); else { const o = outer.find(o => within(l[0], o.l)); if (o) o.s.holes.push(new T.Path(v)); } }
  return (glyphs[key] = { shapes: outer.map(o => o.s) }); };
/* Measure a line of text in units of its own capital height. */
const measure = (text, font, track = 1) => { const c = penFor(font), cap = c.measureText('H').actualBoundingBoxAscent; return { w: (c.measureText(text).width + EM * 0.03 * (track - 1) * text.length * 10) / cap, cap: cap / EM, at: (i) => (c.measureText(text.slice(0, i)).width + EM * 0.03 * (track - 1) * i * 10) / cap }; };

/* ================================================================ UNSEEN
   Seven things you could not see from the castle. They stand in the lake on steel
   legs, unlit, like the letters on the roof of a hotel that has closed. One at a
   time they light from the inside, slowly. They have their own batteries. */
/* Six monuments in an arc, left to right in the order they light, and the last question in front of
   them all. az: where it stands (degrees left or right of north), wide: how much of the view it fills,
   el: how high its lowest line is, d: how far away. Lines are set to the same width, like a poster. */
const EYE = { x: 345, y: 2.3, z: -50 };
const BLOCKS = [
  { w: 0, lines: ['THE', 'CODE'], az: -30.0, wide: 8.4, el: 14.2, d: 96, thin: 0.62 },
  { w: 1, lines: ['EACH STEP', 'IT TOOK'], az: -18.5, wide: 11.6, el: 15.6, d: 110 },
  { w: 2, lines: ['WHOSE', 'WRITING', 'TRAINED IT'], az: -6.4, wide: 9.8, el: 13.9, d: 96 },
  { w: 3, lines: ['THE', 'LABOR'], az: 5.7, wide: 10.0, el: 15.8, d: 112, thin: 0.5 },
  { w: 4, lines: ['THE POWER', 'AND THE', 'WATER'], az: 18.1, wide: 10.0, el: 13.8, d: 98 },
  { w: 5, lines: ['THE', 'BILL'], az: 29.9, wide: 8.6, el: 15.0, d: 100, thin: 0.6 },
  { w: 6, lines: ['WHO ANSWERS FOR IT'], az: 0, wide: 65, el: 4.7, d: 50 }
];
const LINES = []; BLOCKS.forEach(b => b.lines.forEach(t => LINES.push({ w: b.w, t, b })));
const unseen = sets.unseen = { n: 0, lines: LINES, set(n) { n = clamp(n || 0, 0, 7); unseen.n = n; if (!U.group) return; const on = n > 0; if (U.group.visible !== on) { U.group.visible = on; if (U.light) U.light.intensity = 0; } if (!on) return; U.uN.value = n; let sum = 0; LINES.forEach((l, i) => { sum += (U.uB.value[i] = glowOf(n, l.w, 0.5)); });
  /* The letters carry their own power, so they stay as bright on screen however dark the sky is set. */
  const g = U.uGain.value = clamp(0.62 / Math.max(0.15, SSM.renderer.toneMappingExposure), 0.6, 2.6); if (U.light) U.light.intensity = 0.5 * g * sum / LINES.length; } };
/* How brightly letter `phase` (0 first, 1 last) of word w is lit. */
const glowOf = (n, w, phase) => smooth(clamp((n - w) * 1.55 - 0.55 * phase));
const U = { group: null, light: null, uGain: { value: 1 }, uN: { value: 0 }, uB: { value: new Array(LINES.length).fill(0) } };
const GLOW = `uniform float uGain; float litUp(float w, float ph){ return smoothstep(0.0,1.0,clamp((uN-w)*1.55-0.55*ph,0.0,1.0)); }
  vec3 lampCol(float k){ return mix(vec3(0.85,0.22,0.05), vec3(1.0,0.74,0.42), smoothstep(0.0,0.75,k))*k*uGain; }\n`;

const buildUnseen = () => {
  const G = U.group = new T.Group(); G.name = 'unseen'; G.visible = false; SSM.world.add(G); const n = LINES.length, deg = PI / 180;
  /* ---- one picture that holds every line, soft edged: used for the inner light, the haze and the water ---- */
  const AW = 1024, AH = 2048, BH = Math.floor(AH / n), cv = document.createElement('canvas'); cv.width = AW; cv.height = AH; const c = cv.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, AW, AH); c.fillStyle = '#fff'; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  LINES.forEach(l => { l.m = measure(l.t, 'poster', 1.15); });
  BLOCKS.forEach(b => { const a = b.az * deg, W = 2 * b.d * Math.tan(b.wide * deg / 2); b.x = EYE.x + Math.sin(a) * b.d; b.z = EYE.z - Math.cos(a) * b.d; b.ry = -a * 0.9; b.width = W; b.y = EYE.y + b.d * Math.tan(b.el * deg); let y = b.y; b.mine = LINES.filter(l => l.b === b);
    /* THE is a small word: it gets a thin line of its own over the big one */
    [...b.mine].reverse().forEach(l => { const thin = b.thin && l.t === 'THE'; l.width = thin ? W * b.thin : W; l.cap = l.width / l.m.w; l.x = b.x; l.z = b.z; l.ry = b.ry; l.y = y; l.dx = thin ? -(W - l.width) / 2 : 0; y += l.cap * 1.0 + W * 0.045 + 0.5; }); b.top = y; });
  LINES.forEach((l, i) => { const m = l.m;
    /* the picture of this line fills the middle of a strip, with dark all round it */
    l.px = Math.min(56, (AW - 80) / m.w); l.u0 = 40 / AW; l.uk = l.px / AW; l.v0 = 1 - (i * BH + 66) / AH; l.vk = l.px / AH; const size = l.px / m.cap; c.font = SSM.font('poster', size); [...l.t].forEach((ch, k) => { c.fillText(ch, 40 + m.at(k) * l.px, i * BH + 66); }); });
  const tex = new T.CanvasTexture(cv); tex.generateMipmaps = true; tex.minFilter = T.LinearMipmapLinearFilter; tex.anisotropy = 4;

  /* One lamp far behind the letters, for the light they throw on the people watching. It is always in the
     scene, at zero, because adding a lamp later would make every surface in the city stop and think. */
  if (SSM.qualityName !== 'low') { U.light = new T.DirectionalLight('#ffb673', 0); U.light.name = 'light from the letters'; U.light.position.set(EYE.x, 34, EYE.z - 100); U.light.target.position.set(EYE.x, 0, EYE.z); SSM.scene.add(U.light, U.light.target); }

  /* ---- the letters and the steel, all in one mesh ---- */
  const P = [], N = [], Q = [], A = [], cFace = new T.Color('#8792a0'), cRim = new T.Color('#14161f'), cSteel = new T.Color('#1b1e29'), m4 = new T.Matrix4(), n3 = new T.Matrix3();
  const put = (g, mat, col, attr) => { const p = g.attributes.position.array, q = g.attributes.normal.array, ix = g.index ? g.index.array : null, cnt = ix ? ix.length : p.length / 3; n3.getNormalMatrix(mat); for (let i = 0; i < cnt; i++) { const k = (ix ? ix[i] : i) * 3; _v.set(p[k], p[k + 1], p[k + 2]); const a = attr(_v, q[k + 2]); _v.applyMatrix4(mat); P.push(_v.x, _v.y, _v.z); _w.set(q[k], q[k + 1], q[k + 2]); const cc = col(_w.z, a); _w.applyMatrix3(n3).normalize(); N.push(_w.x, _w.y, _w.z); Q.push(cc.r, cc.g, cc.b); A.push(a[0], a[1], a[2], a[3]); } g.dispose(); };
  const steel = (a, b, r, w = -9) => { const A3 = new V3(...a), B3 = new V3(...b), len = A3.distanceTo(B3), g = new T.CylinderGeometry(r, r, len, 6, 1, true); m4.compose(A3.clone().add(B3).multiplyScalar(0.5), new T.Quaternion().setFromUnitVectors(new V3(0, 1, 0), B3.clone().sub(A3).normalize()), new V3(1, 1, 1)); put(g, m4.clone(), () => cSteel, () => [w, 0.5, 0, 0]); };
  LINES.forEach((l, i) => { const M4 = new T.Matrix4().compose(new V3(l.x + Math.cos(l.ry) * l.dx, l.y, l.z - Math.sin(l.ry) * l.dx), new T.Quaternion().setFromEuler(new T.Euler(0, l.ry, 0)), new V3(1, 1, 1)), letters = [...l.t], last = letters.length - 1, k = l.cap / l.m.cap, dep = Math.min(1.7, l.cap * 0.2), bev = 0.016;
    l.at = (x, y, z) => { _v.set(x, y, z).applyMatrix4(M4); return [_v.x, _v.y, _v.z]; };
    letters.forEach((ch, j) => { if (ch === ' ') return; const gl = glyph(ch, 'poster'), x0 = l.m.at(j) * l.cap - l.width / 2; if (!gl.shapes.length) return; const g = new T.ExtrudeGeometry(gl.shapes, { depth: dep / k, bevelEnabled: true, bevelSize: bev, bevelThickness: bev * 1.2, bevelSegments: 1, curveSegments: 1 }); g.scale(k, k, k).translate(x0, 0, -dep / 2); const front = dep / 2 + bev * 1.2 * k - 0.01;
      put(g, M4, (nz, a) => a[0] < 50 ? cFace : cRim, (v, nz) => [nz > 0.99 && v.z > front - 0.02 ? l.w : l.w + 100, last ? j / last : 0, l.u0 + (v.x + l.width / 2) / l.cap * l.uk, l.v0 + v.y / l.cap * l.vk]); });
    /* a walkway under the letters and a rail behind them */
    const h = l.width / 2 + 0.35, w = l.w + 100, zb = -dep / 2 - 0.5; for (const [y, z, r] of [[-0.3, 0.5, 0.13], [-0.3, zb, 0.13], [l.cap * 0.62, zb, 0.09]]) steel(l.at(-h, y, z), l.at(h, y, z), r, w); const bays = Math.max(2, Math.round(l.width / 4)); for (let b = 0; b <= bays; b++) { const x = lerp(-h, h, b / bays); steel(l.at(x, -0.3, 0.5), l.at(x, -0.3, zb), 0.06, w); } });
  /* the legs: every monument stands on its own trestle, feet in the lake */
  BLOCKS.forEach(b => { const M4 = new T.Matrix4().compose(new V3(b.x, 0, b.z), new T.Quaternion().setFromEuler(new T.Euler(0, b.ry, 0)), new V3(1, 1, 1)), at = (x, y, z) => { _v.set(x, y, z).applyMatrix4(M4); return [_v.x, _v.y, _v.z]; }, y1 = b.y - 0.3;
    if (b.w === 6) { for (const f of [-0.96, -0.58, -0.2, 0.2, 0.58, 0.96]) { const x = f * b.width / 2; for (const s of [-1, 1]) steel(at(x, -3, s * 1.7), at(x, y1, s * 0.5), 0.15); steel(at(x, 0.9, -0.95), at(x, 0.9, 0.95), 0.07); } return; }
    const hw = b.width * 0.36, foot = hw + 1.6, n2 = Math.max(3, Math.round(y1 / 5.5)), side = (f, k) => lerp(foot, hw, k) * f; for (const f of [-1, 1]) for (const z of [-1, 1]) { steel(at(foot * f, -3, z * 3.4 - 1.6), at(hw * f, y1, z * 0.9 - 1.2), 0.21); steel(at(hw * f, y1, -1.7), at(hw * f, b.top - 1.2, -1.7), 0.13); }
    for (let i = 0; i < n2; i++) { const a = i / n2, c = (i + 1) / n2, ya = lerp(-3, y1, a), yc = lerp(-3, y1, c), za = (z, k) => lerp(z * 3.4 - 1.6, z * 0.9 - 1.2, k); for (const z of [-1, 1]) { steel(at(side(-1, c), yc, za(z, c)), at(side(1, c), yc, za(z, c)), 0.08); steel(at(side(-1, a), ya, za(z, a)), at(side(1, c), yc, za(z, c)), 0.05); steel(at(side(1, a), ya, za(z, a)), at(side(-1, c), yc, za(z, c)), 0.05); } for (const f of [-1, 1]) steel(at(side(f, c), yc, za(-1, c)), at(side(f, c), yc, za(1, c)), 0.07); } });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('color', new T.Float32BufferAttribute(Q, 3)); g.setAttribute('aL', new T.Float32BufferAttribute(A, 4)); g.computeBoundingSphere();
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.15 }); mat.name = 'unseen';
  SSM.patchMaterial(mat, { key: 'unseen', head: 'varying vec4 vL; uniform float uN; uniform sampler2D uMap;\n' + GLOW, emit: `{ float shell = step(50.0, vL.x), w = vL.x - 100.0*shell, k = litUp(w, vL.y); float core = smoothstep(0.30, 0.98, textureLod(uMap, vL.zw, 2.7).r); float breath = 0.985 + 0.015*sin(uTime*0.7 + w*1.9);
      float fresh = 1.0 + 0.22*(1.0-smoothstep(0.9,2.2,uN-w)); vec3 lamp = lampCol(k)*breath*fresh; if (w > -0.5) totalEmissiveRadiance += shell > 0.5 ? lamp*0.055*max(0.25,vWNor.z+0.35) : lamp*mix(vec3(0.55,0.34,0.18), vec3(1.30,1.36,1.42), core); }`,
    extra: (sh) => { sh.uniforms.uN = U.uN; sh.uniforms.uGain = U.uGain; sh.uniforms.uMap = { value: tex }; sh.vertexShader = 'attribute vec4 aL; varying vec4 vL;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = aL;'); } });
  const me = new T.Mesh(g, mat); me.name = 'unseen:letters'; G.add(me); U.tris = P.length / 9;

  /* ---- the haze: damp air lit up around each line ---- */
  { const p = [], a = [], ix = []; LINES.forEach((l, i) => { const e = l.cap * 0.55, b = p.length / 3; [[-1, 0], [1, 0], [1, 1], [-1, 1]].forEach(([sx, sy]) => { const x = sx * (l.width / 2 + e), y = sy ? l.cap + e : -e; p.push(...l.at(x, y, -1.4)); a.push(l.w, 0, l.u0 + (x + l.width / 2) / l.cap * l.uk, l.v0 + y / l.cap * l.vk); }); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); });
    const g2 = new T.BufferGeometry(); g2.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g2.setAttribute('aL', new T.Float32BufferAttribute(a, 4)); g2.setIndex(ix);
    const m2 = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uN: U.uN, uGain: U.uGain, uMap: { value: tex } }, vertexShader: 'attribute vec4 aL; varying vec4 vL; void main(){ vL = aL; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: 'varying vec4 vL; uniform float uN; uniform sampler2D uMap;\n' + GLOW + 'void main(){ float k = litUp(vL.x,0.5); float h = textureLod(uMap, vL.zw, 4.6).r*0.6 + textureLod(uMap, vL.zw, 3.6).r*0.4; gl_FragColor = vec4(lampCol(k)*h*0.34, 1.0);' + tone + '}' });
    const q = new T.Mesh(g2, m2); q.name = 'unseen:haze'; q.renderOrder = 5; G.add(q); }

  /* ---- the water: every point works out which letter it would mirror. The wet paving does the same, less clearly ---- */
  { const O = LINES.map(l => new T.Vector4(l.x + Math.cos(l.ry) * l.dx, l.y, l.z - Math.sin(l.ry) * l.dx, l.width)), D = LINES.map(l => new T.Vector4(Math.sin(l.ry), Math.cos(l.ry), l.cap, l.w)), W = LINES.map(l => new T.Vector4(l.u0, l.uk, l.v0, l.vk)), lake = S.lake;
    const m3 = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { uMap: { value: tex }, uB: U.uB, uO: { value: O }, uD: { value: D }, uW: { value: W }, uTime: SSM.u.uTime, uGain: U.uGain, uLake: { value: new T.Vector3(lake.x, lake.z, 47.25) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = (modelMatrix*vec4(position,1.0)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.0); }',
      fragmentShader: `varying vec3 vP; uniform sampler2D uMap; uniform float uB[${n}]; uniform vec4 uO[${n}], uD[${n}], uW[${n}]; uniform float uTime, uGain; uniform vec3 uLake;
        vec2 wob(vec2 p, float t){ return vec2(sin(p.x*1.7+t*0.9+sin(p.y*0.9)*1.3)+0.6*sin(p.x*3.9-t*1.3+p.y*1.1)+0.35*sin(p.x*9.1+p.y*3.0+t*1.9), sin(p.y*2.3+t*0.8+sin(p.x*0.7)*1.5)+0.6*sin(p.y*5.1+p.x*0.8-t*1.1)+0.4*sin(p.y*11.0-p.x*2.0+t*2.1)); }
        void main(){ float r = distance(vP.xz, uLake.xy); bool water = vP.y < 0.0; if (!water && r < uLake.z + 0.6) discard;
          vec3 V = normalize(vP - cameraPosition); float dist = distance(vP, cameraPosition), calm = 1.0/(1.0 + dist*0.02); vec2 w = wob(vP.xz, uTime); vec3 sum = vec3(0.0); float graze = pow(1.0 - clamp(-V.y,0.0,1.0), 4.0);
          float amp = water ? 0.012 : 0.03;
          /* A slow swell tips the lake towards us, so high letters reach the near water. Seen from above it is a plain mirror. */ float above = smoothstep(0.09, 0.32, -V.y);
          for (int k = 0; k < 4; k++) { float kk = float(k) - 1.5; vec3 nrm = normalize(vec3(w.x*amp*0.55, 1.0, (w.y*amp + kk*(water ? 0.016 : 0.05)))); vec3 R = reflect(V, nrm); R.y = max(0.004, R.y);
            for (int i = 0; i < ${n}; i++) { if (uB[i] < 0.002) continue; vec3 N = vec3(uD[i].x, 0.0, uD[i].y), Q = vec3(R.x, R.y*mix(water ? (i == ${n - 1} ? 2.3 : 4.6) : 1.25, 1.0, above), R.z); float den = dot(Q, N); if (den > -0.02) continue; float t = dot(uO[i].xyz - vP, N)/den; if (t < 0.0) continue; vec3 q = vP + Q*t - uO[i].xyz; float x = dot(q, vec3(uD[i].y, 0.0, -uD[i].x)) + uO[i].w*0.5, y = q.y; float e = uD[i].z*(water ? 0.3 : 0.6); if (x < -e || x > uO[i].w + e || y < -e || y > uD[i].z + e) continue;
              float h = textureLod(uMap, vec2(uW[i].x + x/uD[i].z*uW[i].y, uW[i].z + y/uD[i].z*uW[i].w), water ? 1.6 : 4.4).r; sum += vec3(1.0,0.72,0.42)*h*uB[i]*(i == ${n - 1} ? 1.0 : 0.85); } }
          float edge = water ? 1.0 : smoothstep(78.0, 50.0, r); vec3 col = sum*uGain*(water ? 0.62 + 0.5*graze : 0.20 + 0.16*graze)*edge; float a = water ? 0.62*smoothstep(uLake.z, uLake.z-1.2, r) : 0.0; col += water ? vec3(0.010,0.016,0.022)*a : vec3(0.0);
          gl_FragColor = vec4(col, a);${tone}}` });
    const disc = new T.CircleGeometry(lake ? 47.25 : 46, 64).rotateX(-HALF); disc.translate(lake.x, L.waterY + 0.07, lake.z); const pave = new T.PlaneGeometry(130, 46).rotateX(-HALF); pave.translate(lake.x, 0.1, -58); const both = T.mergeGeometries ? T.mergeGeometries([disc, pave]) : disc; const q = new T.Mesh(both, m3); q.name = 'unseen:water'; q.renderOrder = 4; G.add(q); }
};

/* ================================================================ */
SSM.module({ name: 'setsB', order: 61, label: 'Inflating the flamingo', api: {}, build() { [['unseen', buildUnseen], ['audience', typeof buildAudience === 'function' && buildAudience], ['papers', typeof buildPapers === 'function' && buildPapers], ['fleet', typeof buildFleet === 'function' && buildFleet], ['chase', typeof buildChase === 'function' && buildChase]].forEach(([n, f]) => { if (f) SSM.safe('setsB.' + n, f); }); },
  update(dt, t) { for (const k of ['papers', 'chase', 'fleet', 'audience']) { const s = sets[k]; if (s && s.tick) s.tick(dt, t); } } });
})();
