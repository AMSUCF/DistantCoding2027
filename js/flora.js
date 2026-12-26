/* flora.js: everything that grows, and the animals that live in it.

   Plants make this Florida: royal palms, cabbage palms and coconut palms on the
   boulevards, live oaks with Spanish moss on campus, cypress and their knees in
   the swamp, orange trees in rows, pine woods around the edge of the world.

   How it works, in plain words. Each kind of plant is modelled three times: a
   detailed one for close up, a simpler one for the middle distance and a very
   simple one for far away. Every plant in the county is only a position on a
   list. Just before each picture is drawn, cull() walks that list, skips what
   the camera cannot see, and hands the right model to the graphics card. So a
   palm can have thousands of leaflets when you stand next to it, and the whole
   county still costs a few dozen draws.

   For other files:
     SSM.flora.plant(kind, x, z, {ry, s, y, solid})   add one plant, at any time
     SSM.flora.clear(x, z, r)                         remove plants from a circle
     SSM.flora.fallers(test), fall(list, k)           trees that lie down for something, and stand up again
     SSM.flora.kinds                                  the names you can plant
     SSM.flora.butterflies / cranes / ibis / gators   the animals */
'use strict';
(() => {
const T = THREE, { clamp, lerp, smooth, rng, TAU } = SSM, L = SSM.layout, S = L.sites, PI = Math.PI;
const F = SSM.flora = { butterflies: [], cranes: [], ibis: [], gators: [], kinds: [], airboatLoop: [], stats: {} };
const Q = SSM.quality;

/* ---------- colour ---------- */
const _col = new T.Color();
const hex = (c) => { _col.set(c); return [_col.r, _col.g, _col.b]; };
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

/* ---------- the plant material ----------
   The shared 'leaf' material bends a plant by its height. This one knows more:
   every point also remembers the place it hangs from (its pivot), so in a gale
   a trunk bows like a rod, the crown tips with it, and each frond streams away
   downwind without being stretched or torn. Leaves let the sun through.

   aPiv  where this point hangs from
   aFx   x how far the trunk bends, y how readily it streams, z flutter,
         w what it is: 0 wood, 0.01 to 1 leaf (how much light passes through),
           negative: a leaf in a clump (lit as part of a round mass),
           2 or 3: a petal, painted from one of two small sets of colours */
const WIND = `
attribute vec3 aPiv; attribute vec4 aFx;
varying vec3 vObP; varying vec3 vObN;
#ifdef CARDS
 attribute vec3 aTx; varying vec3 vTx;
#endif
varying float vKind; varying vec3 vTone;
vec3 petalA(float s){ return s<0.27?vec3(0.86,0.03,0.05):s<0.5?vec3(1.0,0.27,0.10):s<0.74?vec3(0.98,0.16,0.34):vec3(1.0,0.60,0.05); }
vec3 petalB(float s){ return s<0.5?vec3(0.83,0.02,0.30):s<0.68?vec3(1.0,0.20,0.10):s<0.86?vec3(0.42,0.04,0.55):vec3(0.98,0.52,0.60); }
void floraWind(inout vec3 p, inout vec3 n){
  mat4 im = modelMatrix;
  #ifdef USE_INSTANCING
    im = modelMatrix * instanceMatrix;
  #endif
  vec3 org = im[3].xyz; float sc = max(length(im[1].xyz), 0.001);
  float seed = fract(sin(dot(floor(org.xz*4.0), vec2(12.9898,78.233)))*43758.5453);
  vec3 wl = normalize((vec4(uWindDir.x,0.0,uWindDir.y,0.0)*im).xyz + vec3(1e-5,0.0,0.0));
  float W = uWind, along = dot(org.xz,uWindDir), across = dot(org.xz,vec2(-uWindDir.y,uWindDir.x));
  float gust = 0.74 + 0.26*sin(uTime*1.15 - along*0.05 + 1.6*sin(across*0.031 + uTime*0.21));
  float sway = gust + 0.13*sin(uTime*1.9 + seed*6.28) + 0.07*W*0.4*sin(uTime*4.3 + seed*17.0);
  float h = max(aPiv.y,0.0)*sc;
  float D = min(aFx.x*W*sway*h*h, h*0.60);
  vec3 up = vec3(0.0,1.0,0.0), d = p - aPiv;
  if (D > 0.0005) { float a = 1.55*D/max(h,0.01), ca = cos(a), sa = sin(a); vec3 ax = normalize(cross(up,wl));
    d = d*ca + cross(ax,d)*sa + ax*dot(ax,d)*(1.0-ca); n = n*ca + cross(ax,n)*sa + ax*dot(ax,n)*(1.0-ca); }
  float len = length(d), ph = seed*6.28 + dot(aPiv,vec3(5.1,2.3,7.7));
  if (aFx.y > 0.0 && len > 0.001) {
    float k = aFx.y*W*(0.50*gust + 0.20 + 0.16*sin(uTime*2.7+ph) + 0.07*sin(uTime*6.1+ph*1.7));
    vec3 a0 = d/len, b0 = a0 + wl*k + up*(k*0.30 + aFx.y*0.022*sin(uTime*1.6+ph)); b0 /= max(length(b0),0.12);
    vec3 hh = normalize(a0 + b0 + vec3(0.0,1e-4,0.0)); vec3 n1 = 2.0*a0*dot(a0,n) - n; n = 2.0*hh*dot(hh,n1) - n1; d = b0*len; }
  p = aPiv + d + vec3(wl.x,0.0,wl.z)*D/sc - up*(D*D/max(h,0.01)*0.62)/sc;
  p += n*(sin(uTime*7.3 + ph + dot(p,vec3(3.1,2.7,3.7)))*aFx.z*(0.16+0.62*W));
  vKind = aFx.w;
  vObP = position; vObN = normal;
  #ifdef CARDS
    vTx = aTx;
  #endif
  float t2 = fract(seed*7.31);
  vTone = aFx.w == 0.0 ? vec3(0.90+0.2*seed) : aFx.w >= 3.0 ? petalB(t2)*(aFx.w-2.0) : aFx.w >= 2.0 ? petalA(t2)*(aFx.w-1.0) : mix(vec3(0.86,0.93,0.92),vec3(1.16,1.07,0.88),seed)*(0.92+0.16*t2);
}
`;
/* ---------- leaf pictures, painted here on canvas ----------
   sprig   four little branches: broad leaves, cypress feather, pine needles,
           papery bracts. Red is light and shade, green is where the leaf is.
   carpet  a tile of overlapping leaves, wrapped around the heart of each mass
           so it reads as foliage; its ragged height nibbles the outline. */
const grey = (r, g) => `rgb(${Math.round(clamp(r) * 255)},${Math.round(clamp(g) * 255)},0)`;
const leafShape = (c, x, y, a, l, w, lo, hi, g = 1) => { c.save(); c.translate(x, y); c.rotate(a); const shape = () => { c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(w * 0.9, -l * 0.18, w * 0.85, -l * 0.68, 0, -l); c.bezierCurveTo(-w * 0.85, -l * 0.68, -w * 0.9, -l * 0.18, 0, 0); }; const gr = c.createLinearGradient(0, 0, 0, -l); gr.addColorStop(0, grey(lo, g)); gr.addColorStop(1, grey(hi, g)); shape(); c.fillStyle = gr; c.fill(); c.save(); shape(); c.clip(); c.fillStyle = grey(lo * 0.8, g); c.globalAlpha = 0.42; c.fillRect(-w, -l, w, l); c.restore(); c.strokeStyle = grey(hi * 1.12, g); c.lineWidth = Math.max(1, w * 0.09); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -l * 0.86); c.stroke(); c.restore(); };
const picture = (w, h, paint, wrap) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'); paint(c, w); const t = new T.CanvasTexture(cv); t.format = T.RGFormat; /* only red and green are used, so only they are kept */ t.colorSpace = T.NoColorSpace; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 4; if (wrap) t.wrapS = t.wrapT = T.RepeatWrapping; return t; };
const paintSprigs = (c, N) => { const h = N / 2, R = rng(5); c.fillStyle = grey(0.62, 0); c.fillRect(0, 0, N, N * 2);
  const stem = (x0, y0, x1, y1, w, v = 0.45) => { c.strokeStyle = grey(v, 1); c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
  /* 0: broad leaves */ const X = h / 2; stem(X, h * 0.97, X, h * 0.2, 7); for (const [sx, a] of [[-1, -0.75], [1, 0.75]]) stem(X, h * 0.74, X + sx * h * 0.24, h * 0.48, 5); for (let i = 0; i < 26; i++) { const br = i % 3, t = Math.floor(i / 3) / 8, s = i % 2 ? 1 : -1; let x, y, a; if (br === 0) { x = X; y = lerp(h * 0.86, h * 0.24, t); a = s * (0.95 - t * 0.6); } else { const sx = br === 1 ? -1 : 1; x = X + sx * lerp(0.03, 0.27, t) * h; y = lerp(h * 0.72, h * 0.46, t); a = sx * 0.75 + s * (0.95 - t * 0.5); } const l = h * (0.185 + R() * 0.05), lo = 0.42 + R() * 0.2; leafShape(c, x, y, a, l, l * 0.40, lo, lo + 0.34); }
  /* 1: cypress feather */ c.save(); c.translate(h, 0); stem(X, h * 0.98, X, h * 0.05, 5, 0.6); for (let i = 0; i < 11; i++) for (const s of [-1, 1]) { const t = i / 11, y = lerp(h * 0.90, h * 0.09, t), l = h * 0.45 * Math.sin(PI * clamp(0.22 + t * 0.70)) * (0.85 + R() * 0.2), a = s * (1.02 - t * 0.55), ex = X + Math.sin(a) * l, ey = y - Math.cos(a) * l; stem(X, y, ex, ey, 2.5, 0.5); for (let k = 1; k < 12; k++) for (const q of [-1, 1]) { const u = k / 12, px = lerp(X, ex, u), py = lerp(y, ey, u), lo = 0.42 + R() * 0.25; leafShape(c, px, py, a + q * 0.8, h * 0.040 * (1.2 - u * 0.6), h * 0.0085, lo, lo + 0.34); } } c.restore();
  /* 2: a burst of pine needles */ const burst = (cx, cy, l0, n, w, arc, v0 = 0, v1 = 1) => { for (let i = 0; i < n; i++) { const a = (R() - 0.5) * arc, l = l0 * (0.72 + R() * 0.36) * (1 - Math.abs(a) * 0.07), v = lerp(v0, v1, 0.30 + R() * 0.5 + 0.2 * Math.cos(a)), bx = cx + Math.sin(a) * l, by = cy - Math.cos(a) * l + l * 0.12; c.strokeStyle = grey(v, 1); c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(cx, cy); c.quadraticCurveTo(lerp(cx, bx, 0.6), lerp(cy, by, 0.6) - l * 0.08, bx, by); c.stroke(); } };
  c.save(); c.translate(0, h); burst(X, h * 0.60, h * 0.46, 92, h * 0.0088, 4.4); c.restore();
  /* 4, 5, 6: whole crowns, for trees too far away to have branches */
  c.save(); c.translate(0, h * 2); stem(X, h, X, h * 0.14, 9, 0.30); [[0.92, 0.30, 0.8], [0.88, -0.24, 0.8], [0.76, 0.12, 0.9], [0.72, -0.36, 1], [0.70, 0.37, 1.1], [0.60, -0.16, 1], [0.55, 0.24, 1.05], [0.50, -0.34, 1.05], [0.43, 0.06, 1], [0.38, 0.33, 0.95], [0.34, -0.20, 1.1], [0.25, 0.16, 1.05], [0.20, -0.09, 1], [0.13, 0.05, 0.85]].forEach(([y, x, k], i) => { const px = X + x * h, py = y * h; stem(X, py + h * 0.07, px, py + h * 0.02, 5, 0.22); for (let q = 0; q < 2; q++) burst(px + (R() - 0.5) * h * 0.09, py + (R() - 0.5) * h * 0.04, h * 0.115 * k, 34, h * 0.008, 4.4, 0.02, 0.62 + 0.22 * (1 - y)); }); c.restore();
  c.save(); c.translate(h, h * 2); stem(X, h, X, h * 0.06, 10, 0.5); for (let i = 0; i < 26; i++) { const f = i / 25, y = lerp(0.88, 0.09, f) * h, tip = Math.sqrt(1.04 - f), side = i % 2 ? 1 : -1, x = X + side * h * (0.05 + R() * 0.26) * tip, w = h * (0.05 + (0.11 + R() * 0.06) * tip); stem(X, y + h * 0.05, x, y, 5, 0.45); for (let k = 0; k < 120; k++) { const u = (R() + R() - 1), v = R(), px = x + u * w, py = y + (v - 0.6) * h * 0.075 * (1 - Math.abs(u) * 0.6), lo = 0.25 + (1 - v) * 0.42 + R() * 0.12; leafShape(c, px, py, (R() - 0.5) * 3.4 + PI * (v > 0.7 ? 1 : 0), h * 0.032, h * 0.0085, lo, lo + 0.25); } } c.restore();
  c.save(); c.translate(0, h * 3); for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.27; c.strokeStyle = grey(0.28, 1); c.lineWidth = 12 - Math.abs(i - 4); c.beginPath(); c.moveTo(X, h * 0.995); c.quadraticCurveTo(X + Math.sin(a) * h * 0.3, h * 0.72, X + Math.sin(a * 1.25) * h * 0.46, h * (0.60 - 0.12 * Math.cos(a * 1.6))); c.stroke(); } for (let i = 0; i < 40; i++) { const f = i / 39, x = X + Math.sin(i * 2.39996) * h * 0.40 * Math.sqrt(1 - f * f * 0.75), y = lerp(0.70, 0.17, f) * h, r = h * (0.10 + R() * 0.03); for (let k = 0; k < 64; k++) { const b = k * 2.39996, q = Math.sqrt(k / 64), px = clamp(x + Math.cos(b) * q * r, h * 0.05, h * 0.95), py = y + Math.sin(b) * q * r * 0.62, lo = 0.24 + 0.36 * f + 0.20 * (-Math.sin(b) * q) + R() * 0.12; leafShape(c, px, py, R() * TAU, h * 0.036, h * 0.015, lo, lo + 0.26); } } c.restore();
  /* 3: papery bracts, in threes */ c.save(); c.translate(h, h); for (let i = 0; i < 17; i++) { const a = i * 2.39996, r = h * 0.40 * Math.sqrt((i + 0.4) / 17), x = X + Math.cos(a) * r, y = X + Math.sin(a) * r * 0.95, b = R() * TAU, l = h * 0.115; for (let k = 0; k < 3; k++) { const lo = 0.62 + R() * 0.2; leafShape(c, x, y, b + k * TAU / 3, l, l * 0.62, lo, lo + 0.2); } c.fillStyle = grey(1, 1); c.beginPath(); c.arc(x, y, h * 0.011, 0, TAU); c.fill(); } c.restore(); };
const paintCarpet = (c, N) => { const R = rng(6); c.fillStyle = grey(0.10, 0); c.fillRect(0, 0, N, N); const n = 620; for (let i = 0; i < n; i++) { const k = i / n, x = R() * N, y = R() * N, a = R() * TAU, l = N * (0.085 + R() * 0.035), lo = 0.20 + k * 0.36 + R() * 0.10; for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) if (x + ox > -l && x + ox < N + l && y + oy > -l && y + oy < N + l) leafShape(c, x + ox, y + oy, a, l, l * 0.42, lo, lo + 0.34, 0.12 + 0.88 * k); } };
const cellUV = (cell) => [(cell % 2) * 0.5, 0.75 - Math.floor(cell / 2) * 0.25];
/* Bark: long upright plates with dark cracks between them. */
const paintBark = (c, N) => { const R = rng(8); c.fillStyle = grey(0.16, 0); c.fillRect(0, 0, N, N); for (let i = 0; i < 260; i++) { const x = R() * N, y = R() * N, l = N * (0.16 + R() * 0.22), w = N * (0.018 + R() * 0.026), v = 0.34 + (i / 260) * 0.24 + R() * 0.16, b = (R() - 0.5) * w * 1.4; for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { const X = x + ox, Y = y + oy; if (X < -w * 3 || X > N + w * 3 || Y < -l || Y > N + l) continue; c.beginPath(); c.moveTo(X, Y - l / 2); c.bezierCurveTo(X + w + b, Y - l * 0.3, X + w - b, Y + l * 0.3, X, Y + l / 2); c.bezierCurveTo(X - w - b, Y + l * 0.3, X - w + b, Y - l * 0.3, X, Y - l / 2); c.fillStyle = grey(v * 0.62, 1); c.fill(); c.save(); c.translate(-w * 0.18, 0); c.scale(1, 1); c.fillStyle = grey(v, 1); c.beginPath(); c.moveTo(X, Y - l * 0.46); c.bezierCurveTo(X + w * 0.7 + b, Y - l * 0.28, X + w * 0.7 - b, Y + l * 0.28, X, Y + l * 0.46); c.bezierCurveTo(X - w * 0.7 - b, Y + l * 0.28, X - w * 0.7 + b, Y - l * 0.28, X, Y - l * 0.46); c.fill(); c.restore(); } } };
const leafArt = { uSprig: { value: null }, uCarpet: { value: null }, uBark: { value: null } };
const plantMatOf = (cards) => { const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: cards ? 0.74 : 0.6, side: T.DoubleSide }); m.name = cards ? 'plant-cards' : 'plant'; if (cards) m.defines.CARDS = '';
  return SSM.patchMaterial(m, { key: m.name, color: `
  #ifdef CARDS
    if (vTx.z > 1.5) { vec3 bw = abs(vObN); bw = bw*bw*bw*bw; bw /= bw.x+bw.y+bw.z; vec3 q = vObP*vTx.x; vec2 tx = texture2D(uCarpet,q.zy).rg*bw.x + texture2D(uCarpet,q.xz+0.37).rg*bw.y + texture2D(uCarpet,q.xy+0.71).rg*bw.z;
      float nv = abs(dot(normalize(vNormal), normalize(vViewPosition))); if (tx.g < 0.74 - nv*vTx.y) discard; diffuseColor.rgb *= 0.30 + 1.65*tx.r; }
    else if (vTx.z > 0.5) { vec2 dd = fwidth(vTx.xy)*vec2(1024.0,2048.0); float lod = clamp(log2(max(dd.x,dd.y))*0.25, 0.0, 1.0); vec2 tx = texture2D(uSprig, vTx.xy).rg; if (tx.g < mix(0.5, 0.33, lod)) discard; diffuseColor.rgb *= 0.35 + 1.05*tx.r; }
    else if (vKind == 0.0) { vec3 bw = abs(vObN); bw.y *= 0.5; bw = bw*bw*bw; bw /= bw.x+bw.y+bw.z; vec3 q = vObP*vec3(0.62,0.30,0.62); float bk = texture2D(uBark,q.zy).r*bw.x + texture2D(uBark,q.xz).r*bw.y + texture2D(uBark,q.xy).r*bw.z; diffuseColor.rgb *= 0.40 + 1.22*bk; }
  #else
    if (vKind == 0.0) { float e = fwidth(vObP.y)*5.0, ring = 0.5+0.5*sin(vObP.y*31.0 + 1.3*sin(vObP.y*2.7)); diffuseColor.rgb *= mix(1.0, 0.78+0.30*smoothstep(0.12,0.55,ring), 1.0-clamp(e,0.0,1.0)) * (0.93+0.07*sin(vObP.y*1.9+vObP.x*4.0)); }
  #endif
  diffuseColor.rgb *= vTone;`, extra: (sh) => {
  Object.assign(sh.uniforms, leafArt);
  sh.vertexShader = sh.vertexShader.replace('void main() {', WIND + 'void main() {').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 fPos = position; floraWind(fPos, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = fPos;');
  sh.fragmentShader = 'varying float vKind; varying vec3 vTone; varying vec3 vObP; varying vec3 vObN;\n#ifdef CARDS\nuniform sampler2D uSprig,uCarpet,uBark; varying vec3 vTx;\n#endif\n' + sh.fragmentShader
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n if (vKind < 0.0) normal = normalize(vNormal);')
    .replace('#include <lights_fragment_end>', `
      { float thin = vKind < 0.0 ? -vKind : vKind >= 2.0 ? 0.8 : vKind;
        if (thin > 0.0) { float back = saturate(dot(-normal, directLight.direction)*0.85 + 0.15), glow = pow(saturate(dot(-geometryViewDir, directLight.direction)), 3.0);
          vec3 through = diffuseColor.rgb * mix(vec3(1.0), vec3(1.30,1.22,0.45), vKind >= 2.0 ? 0.0 : 0.8);
          reflectedLight.directDiffuse += through * directLight.color * thin * (0.20*back + 0.30*glow*back + 0.05*glow); } }
      #include <lights_fragment_end>
      { float sheen = vKind < 0.0 ? 0.12 : vKind == 0.0 ? 0.55 : vKind >= 2.0 ? 0.25 : 0.55; reflectedLight.directSpecular *= sheen; reflectedLight.indirectSpecular *= sheen; }`);
} }); };
const plantMat = plantMatOf(false), cardMat = plantMatOf(true);
/* Shadows have to bend with the plants, and have the same holes in them. */
const depthOf = (cards) => { const m = new T.MeshDepthMaterial({ side: T.DoubleSide }); if (cards) m.defines = { CARDS: '' };
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, SSM.u, leafArt); sh.vertexShader = 'uniform float uTime,uWind;uniform vec2 uWindDir;\n' + sh.vertexShader.replace('void main() {', WIND + 'void main() {').replace('#include <begin_vertex>', 'vec3 transformed = position; vec3 fN = vec3(0.0,1.0,0.0); floraWind(transformed, fN);');
    if (cards) sh.fragmentShader = 'uniform sampler2D uSprig; varying vec3 vTx;\n' + sh.fragmentShader.replace('#include <map_fragment>', 'if (vTx.z > 0.5 && vTx.z < 1.5 && texture2D(uSprig, vTx.xy).g < 0.4) discard;'); };
  m.customProgramCacheKey = () => 'plantdepth' + (cards ? 'c' : ''); return m; };
const plantDepth = depthOf(false), cardDepth = depthOf(true);
F.materials = [plantMat, cardMat];

/* ---------- the plant modeller ----------
   Collects triangles, with the extra numbers the wind needs. */
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const add3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
const mix3 = (a, b, t) => mix(a, b, t);
const UP = [0, 1, 0];
/* Unit balls with shared points, for foliage masses and fruit. */
const balls = {};
const ball = (detail) => { if (balls[detail]) return balls[detail]; const g = detail < 0 ? new T.OctahedronGeometry(1, 0) : new T.IcosahedronGeometry(1, detail), a = g.attributes.position.array, pts = [], idx = [], key = {};
  for (let i = 0; i < a.length; i += 3) { const k = a[i].toFixed(3) + a[i + 1].toFixed(3) + a[i + 2].toFixed(3); if (key[k] == null) { key[k] = pts.length; pts.push([a[i], a[i + 1], a[i + 2]]); } idx.push(key[k]); } return (balls[detail] = { pts, idx }); };
class Sprout {
  constructor(stiff) { this.p = []; this.n = []; this.c = []; this.v = []; this.f = []; this.x = []; this.i = []; this.stiff = stiff; this.piv = [0, 0, 0]; this.tx = [0, 0, 0]; }
  vert(p, n, c, sweep = 0, flut = 0, kind = 0, piv = this.piv) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.c.push(c[0], c[1], c[2]); this.v.push(piv[0], piv[1], piv[2]); this.f.push(this.stiff, sweep, flut, kind); this.x.push(this.tx[0], this.tx[1], this.tx[2]); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  /* A tapered limb along points. col(t, a) and rad(t, a, i) may vary along and around it. */
  limb(pts, rad, col, sides, o = {}) {
    const N = pts.length, rows = []; let side = null;
    for (let i = 0; i < N; i++) { const t = norm(sub3(pts[Math.min(N - 1, i + 1)], pts[Math.max(0, i - 1)])); if (!side) side = norm(cross(Math.abs(t[1]) > 0.9 ? [1, 0, 0] : UP, t)); side = norm(sub3(side, mul(t, side[0] * t[0] + side[1] * t[1] + side[2] * t[2]))); const other = cross(t, side), row = [], k = i / (N - 1);
      for (let j = 0; j < sides; j++) { const a = j / sides * TAU, d = add3(mul(side, Math.cos(a)), other, Math.sin(a)), r = rad(k, a, i); row.push(this.vert(add3(pts[i], d, r), d, col(k, a), o.sweep || 0, 0, o.kind || 0, o.piv || pts[i])); } rows.push(row); }
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < sides; j++) { const j2 = (j + 1) % sides; this.quad(rows[i][j], rows[i][j2], rows[i + 1][j2], rows[i + 1][j]); }
    if (o.cap) { const k = this.vert(add3(pts[N - 1], norm(sub3(pts[N - 1], pts[N - 2])), o.cap), UP, col(1, 0), 0, 0, 0, o.piv || pts[N - 1]); for (let j = 0; j < sides; j++) this.tri(rows[N - 1][j], rows[N - 1][(j + 1) % sides], k); }
  }
  /* A lumpy ball. squash is a [x, y, z] scale; col(nx, ny, nz) paints it. */
  blob(c, r, detail, squash, col, o = {}) { if (o.carpet) this.tx = [o.carpet, o.nibble || 1.5, 2]; const b = ball(detail), base = this.p.length / 3, R = o.R; b.pts.forEach(q => { const k = r * (1 + (R ? (R() - 0.5) * (o.lump || 0.3) : 0)); this.vert([c[0] + q[0] * k * squash[0], c[1] + q[1] * k * squash[1], c[2] + q[2] * k * squash[2]], norm([q[0] / squash[0], q[1] / squash[1] + (o.lift || 0), q[2] / squash[2]]), col(q[0], q[1], q[2]), o.sweep || 0, o.flut || 0, o.kind == null ? -0.3 : o.kind); }); b.idx.forEach(i => this.i.push(base + i)); this.tx = [0, 0, 0]; }
  bake() { const g = new T.BufferGeometry(), a = (k, d, n) => g.setAttribute(k, new T.Float32BufferAttribute(d, n)); a('position', this.p, 3); a('normal', this.n, 3); a('color', this.c, 3); a('aPiv', this.v, 3); a('aFx', this.f, 4); if (this.cards) a('aTx', this.x, 3); g.setIndex(this.p.length / 3 > 65535 ? new T.Uint32BufferAttribute(this.i, 1) : new T.Uint16BufferAttribute(this.i, 1)); g.computeBoundingSphere(); return g; }
}
/* A smooth curve through a few points, sampled n+1 times. */
const curve = (pts, n) => { const c = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))), out = []; for (let i = 0; i <= n; i++) { const v = c.getPoint(i / n); out.push([v.x, v.y, v.z]); } return out; };

/* ---------- parts shared by several plants ---------- */
/* One feather frond: a spine that leaves the crown and arches over, with a row
   of drooping leaflets down each side. detail 2 near, 1 middle, 0 far. */
const feather = (g, o) => {
  const { root, az, el, len, bend, n, ll, lw, cA, cB, detail, R } = o, ca = Math.cos(az), sa = Math.sin(az), seg = detail === 2 ? 10 : detail === 1 ? 6 : 4, B = [-sa, 0, ca], P = [], TT = [], UU = []; let p = root.slice(), roll = o.roll || 0;
  for (let i = 0; i <= seg; i++) { const e = el - bend * Math.pow(i / seg, 1.25), t = [ca * Math.cos(e), Math.sin(e), sa * Math.cos(e)]; if (i) p = add3(p, t, len / seg); P.push(p); TT.push(t); UU.push([-ca * Math.sin(e), Math.cos(e), -sa * Math.sin(e)]); }
  const at = (t) => { const f = clamp(t) * seg, i = Math.min(seg - 1, Math.floor(f)), k = f - i; return { p: mix3(P[i], P[i + 1], k), t: norm(mix3(TT[i], TT[i + 1], k)), u: norm(mix3(UU[i], UU[i + 1], k)) }; };
  g.piv = root; const sw = (t) => 0.10 + 0.90 * t;
  if (detail > 0) { /* the spine */ const w = o.spine || 0.05; let last = null; for (let i = 0; i <= seg; i++) { const t = i / seg, k = w * (1 - t * 0.85), c = mix(o.cS, cB, t), a = g.vert(add3(P[i], B, k), UU[i], c, sw(t), 0, 0.2), b = g.vert(add3(P[i], B, -k), UU[i], c, sw(t), 0, 0.2); if (last) g.quad(last[0], last[1], b, a); last = [a, b]; } }
  for (let s = -1; s <= 1; s += 2) for (let i = 0; i < n; i++) {
    const t = (o.t0 || 0.13) + (0.985 - (o.t0 || 0.13)) * (i + (s > 0 ? 0.5 : 0)) / n, q = at(t), prof = Math.pow(Math.sin(PI * clamp(0.16 + 0.80 * t)), 0.62), l = ll * prof * (1 + (R() - 0.5) * 0.16), fw = 0.55 + 0.75 * t;
    const plume = o.plume ? (R() - 0.35) * o.plume : 0.18; let d = add3(mul(B, s * Math.cos(fw)), q.t, Math.sin(fw)); d = norm(add3(add3(d, q.u, plume + roll * s), UP, -(o.hang || 0.35)));
    const wb = lw * (detail === 2 ? 0.5 : 0.62), N = norm(cross(s > 0 ? d : q.t, s > 0 ? q.t : d)), N1 = norm(add3(N, [ca, 0.4, sa], 0.25)), c0 = mix(cA, cB, t * 0.5), c1 = mix(cA, cB, 0.35 + t * 0.65), thin = o.thin || 0.85;
    if (detail === 2) { const m = add3(add3(q.p, d, l * 0.55), UP, -l * 0.07), e = add3(add3(q.p, d, l * 0.96), UP, -l * (o.tip || 0.34)), w2 = wb * 1.25, f = 0.012;
      const a = g.vert(add3(q.p, q.t, -wb * 0.7), N1, c0, sw(t), 0, thin), b = g.vert(add3(q.p, q.t, wb * 0.7), N1, c0, sw(t), 0, thin), c = g.vert(add3(m, q.t, w2 * 0.8), N1, c1, sw(t) + 0.06, f, thin), h = g.vert(add3(m, q.t, -w2 * 0.8), N1, c1, sw(t) + 0.06, f, thin), z = g.vert(e, norm(add3(N1, d, 0.5)), mul(c1, 1.12), sw(t) + 0.14, f * 2.6, thin); g.quad(a, b, c, h); g.tri(h, c, z); }
    else { const e = add3(add3(q.p, d, l * 0.94), UP, -l * 0.26), a = g.vert(add3(q.p, q.t, -wb), N1, c0, sw(t), 0, thin), b = g.vert(add3(q.p, q.t, wb), N1, c0, sw(t), 0, thin), z = g.vert(e, norm(add3(N1, d, 0.4)), c1, sw(t) + 0.12, 0.02, thin); g.tri(a, b, z); }
  }
};
/* One fan leaf (cabbage palm, saw palmetto): a stalk, a joined centre, and
   fingers that split apart and droop at the ends. */
const fan = (g, o) => {
  const { root, az, el, stalk, r, n, cA, cB, detail, R } = o, ca = Math.cos(az), sa = Math.sin(az), B0 = [-sa, 0, ca]; g.piv = root; const e1 = el - (o.sag || 0.35), hub = add3(root, [ca * Math.cos(el), Math.sin(el), sa * Math.cos(el)], stalk), Tn = [ca * Math.cos(e1), Math.sin(e1), sa * Math.cos(e1)], U0 = [-ca * Math.sin(e1), Math.cos(e1), -sa * Math.sin(e1)];
  const tw = o.twist || 0, B = add3(mul(B0, Math.cos(tw)), U0, Math.sin(tw)), U = add3(mul(U0, Math.cos(tw)), B0, -Math.sin(tw)), thin = o.thin || 0.8, base = stalk / (stalk + r), sw = (k) => 0.24 + 0.14 * k;
  if (detail > 0) { const w = o.sw || 0.03, c = o.cS, a = g.vert(add3(root, B, w), U, c, 0.1, 0, 0.1), b = g.vert(add3(root, B, -w), U, c, 0.1, 0, 0.1), d = g.vert(add3(hub, B, w * 0.6), U, c, sw(base), 0, 0.1), e = g.vert(add3(hub, B, -w * 0.6), U, c, sw(base), 0, 0.1); g.quad(a, b, e, d); }
  const span = o.span || 2.35, ring = [], mid = detail === 2, r0 = r * (o.join || 0.42), H = g.vert(hub, U, mix(mul(cA, 0.85), o.cS, 0.12), sw(base), 0, thin), dirAt = (f) => { const a = lerp(-span, span, f); return [add3(mul(Tn, Math.cos(a)), B, Math.sin(a)), a]; };
  const fold = o.fold == null ? 0.22 : o.fold, down = o.droop == null ? 0.34 : o.droop;
  for (let i = 0; i <= n; i++) { const [d, a] = dirAt(i / n), q = add3(add3(hub, d, r0 * (0.75 + 0.25 * Math.cos(a * 0.5))), U, -r0 * fold * Math.abs(Math.sin(a * 0.5))); ring.push(g.vert(q, norm(add3(U, d, 0.35)), cA, sw(base + (1 - base) * 0.4), 0, thin)); if (i) g.tri(H, ring[i - 1], ring[i]); }
  for (let i = 0; i < n; i++) { const [d, a] = dirAt((i + 0.5) / n), l = r * (0.80 + 0.20 * Math.cos(a * 0.55)) * (1 + (R() - 0.5) * 0.10), c = mix(cA, cB, 0.55 + R() * 0.45), N = norm(add3(U, d, 0.55)), tip = add3(add3(add3(hub, d, l), U, -l * fold * 0.75 * Math.abs(Math.sin(a * 0.5))), UP, -l * down * (0.8 + R() * 0.5));
    if (mid) { const m = add3(add3(add3(hub, d, l * 0.70), U, -l * 0.7 * fold * Math.abs(Math.sin(a * 0.5))), UP, -l * down * 0.16), sd = norm(cross(d, U)), w = r0 * span / n * 0.62, x = g.vert(add3(m, sd, w), N, c, sw(base + (1 - base) * 0.72), 0.012, thin), y = g.vert(add3(m, sd, -w), N, c, sw(base + (1 - base) * 0.72), 0.012, thin), z = g.vert(tip, N, mul(cB, 1.05), 0.52, 0.035, thin); g.quad(ring[i], x, y, ring[i + 1]); g.tri(x, z, y); }
    else { const z = g.vert(tip, N, c, 0.52, 0.03, thin); g.tri(ring[i], z, ring[i + 1]); } }
};
/* A leafy mass: a lumpy heart wrapped in the leaf carpet, with sprigs standing
   out of it. cell picks the sprig: 0 broad, 1 feather, 2 needles, 3 bracts. */
const clump = (g, c, r, o) => {
  const { R, dark, mid, light, squash = [1, 0.72, 1], sprays, size, core = 1, inner = 0.9, long = 1, hang = 0, thin = 0.5, tone = 1, cell = 0, carpet = 0.42, out = 0.45, aim = 0.7 } = o; g.piv = c; g.cards = true;
  const paint = (y, k) => mul(y < 0.1 ? mix(dark, mid, clamp((y + 1) / 1.1)) : mix(mid, light, clamp((y - 0.1) / 0.8)), k * tone);
  if (core > -2) g.blob(c, r * inner, core, squash, (x, y) => paint(y - 0.1, 0.95), { R, lump: o.lump == null ? 0.28 : o.lump, flut: 0.006, sweep: 0.03, kind: -0.25, carpet, nibble: o.nibble });
  const [u0, v0] = cellUV(cell), e = 0.006;
  for (let i = 0; i < sprays; i++) { const f = (i + 0.5) / sprays, y = 1 - f * (o.full ? 1.98 : 1.78), a = i * 2.39996 + R() * 0.8, rr = Math.sqrt(Math.max(0, 1 - y * y)), n = [Math.cos(a) * rr, y, Math.sin(a) * rr], k = r * (0.80 + R() * 0.24), q = [c[0] + n[0] * k * squash[0], c[1] + n[1] * k * squash[1], c[2] + n[2] * k * squash[2]];
    const dir = norm([n[0] * out + (R() - 0.5) * 1.4, n[1] * out + (R() - 0.42) * 1.2 - hang, n[2] * out + (R() - 0.5) * 1.4]), sd = norm(cross(dir, [n[0] + (R() - 0.5) * aim, n[1] + (R() - 0.4) * aim, n[2] + (R() - 0.5) * aim])), s = size * (0.8 + R() * 0.5), nn = norm([n[0], n[1] + 0.25, n[2]]), k2 = o.petal ? [1, 1, 1] : paint(n[1], 0.90 + R() * 0.32), kd = o.petal ? 3.05 + R() * 0.28 : -thin, w = s * 0.5, l = s * long;
    const put = (u, v, du, sw, fl) => { g.tx = [u0 + (e + u * (1 - 2 * e)) * 0.5, v0 + (e + v * (1 - 2 * e)) * 0.25, 1]; return g.vert(add3(add3(q, dir, (v - 0.38) * l), sd, (u - 0.5) * 2 * w), norm(add3(nn, dir, v * 0.35)), v ? mul(k2, 1.12) : mul(k2, 0.85), sw, fl, kd); };
    const A = put(0, 0, 0, 0.10, 0.004), B = put(1, 0, 0, 0.10, 0.004), C = put(1, 1, 0, 0.17, 0.03), D = put(0, 1, 0, 0.17, 0.03); g.quad(A, B, C, D); }
  g.tx = [0, 0, 0];
};
/* A distant crown: the same painting on a few crossed cards. */
const crown = (g, y0, w, h, cell, col, colTop, n = 3, thin = 0.14) => { const [u0, v0] = cellUV(cell), e = 0.006; g.cards = true; g.piv = [0, y0, 0]; for (let i = 0; i < n; i++) { const a = i / n * PI + 0.3, d = [Math.cos(a), 0, Math.sin(a)], put = (u, v) => { g.tx = [u0 + (e + u * (1 - 2 * e)) * 0.5, v0 + (e + v * (1 - 2 * e)) * 0.25, 1]; return g.vert([d[0] * (u - 0.5) * w, y0 + v * h, d[2] * (u - 0.5) * w], norm([d[0] * (u - 0.5) * 1.4, 0.35 + v * 0.6, d[2] * (u - 0.5) * 1.4]), mix(col, colTop, v), 0.02, 0.01, -thin); }; if (i % 2) g.quad(put(1, 0), put(0, 0), put(0, 1), put(1, 1)); else g.quad(put(0, 0), put(1, 0), put(1, 1), put(0, 1)); } g.tx = [0, 0, 0]; };
/* Spanish moss: ragged grey ribbons that hang straight down until the wind gets up. */
const mossTuft = (g, at, len, n, R, detail, floor = 0) => { const cA = hex('#7f8c74'), cB = hex('#b4bfa0'); for (let k = 0; k < n; k++) { const a = R() * TAU, r = R() * 0.34, top = [at[0] + Math.cos(a) * r, at[1] + 0.1, at[2] + Math.sin(a) * r], l = Math.min(len * (0.45 + R() * 0.75), top[1] - floor - R() * 0.4), w = (detail === 2 ? 0.032 : 0.055) + R() * 0.05, b = R() * TAU, B = [Math.cos(b), 0, Math.sin(b)], N = [-Math.sin(b), 0.25, Math.cos(b)], seg = detail === 2 ? 4 : 2; if (l < 0.3) continue; g.piv = top; let last = null;
  for (let i = 0; i <= seg; i++) { const t = i / seg, ww = i === seg ? 0.006 : w * (i === 0 ? 0.5 : (1.15 - 0.75 * t) * (0.7 + R() * 0.6)), q = [top[0] + Math.sin(t * 5 + a) * 0.05, top[1] - l * t, top[2] + Math.cos(t * 4 + a) * 0.05], c = mix(cA, cB, t * 0.8 + R() * 0.2), s = 0.35 + 0.35 * t, x = g.vert(add3(q, B, ww), N, c, s, 0.02 * t, 0.45), y = g.vert(add3(q, B, -ww), N, c, s, 0.02 * t, 0.45); if (last) g.quad(last[0], last[1], y, x); last = [x, y]; } } };
/* A five-petal flower that faces outward. */
const bloom = (g, at, n, r, petals, kind, cc) => { const a0 = norm(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : UP, n)), b0 = cross(n, a0), white = [1, 1, 1], C = g.vert(at, n, mul(white, 0.42), 0.1, 0, kind), rim = [], prof = [0.40, 0.90, 1.0, 0.90]; for (let i = 0; i < petals * 4; i++) { const m = i % 4, a = (i + (m === 0 ? 0 : 0)) / (petals * 4) * TAU, k = prof[m]; rim.push(g.vert(add3(add3(add3(at, a0, Math.cos(a) * r * k), b0, Math.sin(a) * r * k), n, r * (m === 0 ? 0.12 : m === 2 ? 0.20 : 0.32)), norm(add3(add3(n, a0, Math.cos(a) * 0.4), b0, Math.sin(a) * 0.4)), mul(white, m === 0 ? 0.6 : 1), 0.12, 0.008, kind)); } for (let i = 0; i < rim.length; i++) g.tri(C, rim[i], rim[(i + 1) % rim.length]);
  if (cc) { const t = add3(at, n, r * 0.95), x = g.vert(add3(at, a0, r * 0.05), n, cc, 0.1, 0, 0.3), y = g.vert(add3(at, a0, -r * 0.05), n, cc, 0.1, 0, 0.3), z = g.vert(add3(t, a0, r * 0.12), n, cc, 0.1, 0, 0.3), w = g.vert(add3(t, a0, -r * 0.12), n, cc, 0.1, 0, 0.3); g.quad(x, y, w, z); } };
/* A blade of grass or reed that arches over. */
const blade = (g, at, az, h, lean, w, cA, cB, seg, thin = 0.7) => { g.piv = at; const d = [Math.cos(az), 0, Math.sin(az)], B = [-d[2], 0, d[0]], N = norm([-d[0] * 0.3 + 0.0, 1, -d[2] * 0.3]); let last = null; for (let i = 0; i <= seg; i++) { const t = i / seg, q = [at[0] + d[0] * lean * t * t, at[1] + h * (t - 0.22 * t * t * Math.min(1, lean / h)), at[2] + d[2] * lean * t * t], c = mix(cA, cB, t); if (i === seg) { const z = g.vert(q, N, c, t, 0.02, thin); g.tri(last[0], last[1], z); } else { const k = w * (1 - 0.55 * t), x = g.vert(add3(q, B, k), N, c, t, 0.01 * t, thin), y = g.vert(add3(q, B, -k), N, c, t, 0.01 * t, thin); if (last) g.quad(last[0], last[1], y, x); last = [x, y]; } } };

/* ---------- the species ----------
   Each has near, middle and far models; dist says where one gives way to the
   next and where the plant is no longer drawn; r and h are its size. */
const G = {
  deep: hex('#1f6a35'), palm: hex('#3a8f3f'), lime: hex('#86bf45'), yellow: hex('#c6cc58'), spine: hex('#b9c76a'), dead: hex('#a5814f'), deadL: hex('#c9a871'),
  greyBark: hex('#b7ac9b'), greyBarkL: hex('#d8cfbf'), shaft: hex('#6fb04a'), brown: hex('#8a7358'), brownD: hex('#5f4d3b'), tan: hex('#a89072'),
  oakD: hex('#1d4a27'), oak: hex('#3b7634'), oakL: hex('#7da544'), oakBark: hex('#6a5a4c'), oakBarkL: hex('#93826e'),
  cyD: hex('#28603a'), cy: hex('#4d8d45'), cyL: hex('#7dab50'), cyBark: hex('#8f7b69'), cyBarkL: hex('#b7a48e'), rust: hex('#c98a4a'),
  piD: hex('#1c4a30'), pi: hex('#2f6e3c'), piL: hex('#6c9c4a'), piBark: hex('#a8653f'), piBarkD: hex('#6d4430'),
  ciD: hex('#17542b'), ci: hex('#2f8238'), ciL: hex('#79b846'), orange: hex('#ff7d10'), orangeL: hex('#ffa52e')
};
const kinds = {};
const kind = (name, o) => { kinds[name] = Object.assign({ name, items: 0, solid: 0, dist: [45, 150, 1600] }, o); };

/* ROYAL PALM: the boulevard palm. A pale column, a green neck, a loose plume. */
const royal = (detail) => { const g = new Sprout(0.0062), R = rng(11), H = 11.6, sides = detail === 2 ? 12 : detail === 1 ? 7 : 4, n = detail === 2 ? 14 : detail === 1 ? 4 : 1, pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([Math.sin(t * 1.4) * 0.28, H * t - (i ? 0 : 0.4), 0]); }
  g.limb(pts, (t) => 0.23 + 0.075 * Math.sin(Math.pow(t, 0.75) * PI) + 0.10 * Math.pow(1 - t, 9) - 0.045 * t, (t) => mul(mix(G.greyBark, G.greyBarkL, Math.sin(t * 60) * 0.5 + 0.5), 0.72 + 0.28 * smooth(t * 5)), sides);
  const top = pts[n], neck = [[top[0], H - 0.05, 0], [top[0] + 0.03, H + 0.55, 0], [top[0] + 0.05, H + 1.15, 0], [top[0] + 0.05, H + 1.75, 0]]; g.limb(detail ? neck : [neck[0], neck[3]], (t) => lerp(0.24, 0.10, t * t), (t) => mix(G.shaft, G.lime, t), Math.max(4, sides - 2), { kind: 0.02 });
  const c = [top[0] + 0.05, H + 1.6, 0], nf = detail === 2 ? 21 : detail === 1 ? 16 : 10;
  for (let i = 0; i < nf; i++) { const f = i / (nf - 1), az = i * 2.39996 + R() * 0.3, el = lerp(1.35, -0.18, Math.pow(f, 0.85)); feather(g, { root: [c[0] + Math.cos(az) * 0.10, c[1] - f * 0.42, c[2] + Math.sin(az) * 0.10], az, el, len: lerp(3.7, 4.7, f) * (0.92 + R() * 0.16), bend: lerp(1.35, 1.75, R()) + (f < 0.12 ? -0.7 : 0), n: detail === 2 ? 22 : detail === 1 ? 9 : 5, ll: 1.10, lw: detail === 2 ? 0.125 : detail === 1 ? 0.33 : 0.62, plume: 0.75, hang: 0.42, tip: 0.40, cA: mix(G.deep, G.palm, 0.35 + R() * 0.4), cB: mix(G.palm, G.lime, 0.45 + 0.4 * (1 - f)), cS: G.spine, detail, R, spine: 0.055 }); }
  if (detail) { g.piv = [c[0], H + 0.2, 0]; for (let k = 0; k < 2; k++) for (let i = 0; i < (detail === 2 ? 9 : 4); i++) { const a = k * 2.6 + 0.6 + (R() - 0.5) * 1.1; blade(g, [c[0] + Math.cos(a) * 0.2, H + 0.05, Math.sin(a) * 0.2], a, -0.55 - R() * 0.4, 0.5 + R() * 0.4, 0.03, G.spine, G.deadL, 2, 0.3); } }
  return g.bake(); };
kind('royal', { make: royal, r: 5, h: 15, solid: 0.42, cast: 1, dist: [46, 150, 1700] });

/* CABBAGE PALM, the state tree: a rough trunk and a round head of fan leaves. */
const sabalOf = (lean, H, seed) => (detail) => { const g = new Sprout(0.0072), R = rng(seed), sides = detail === 2 ? 10 : detail === 1 ? 6 : 3, n = detail === 2 ? 12 : detail === 1 ? 5 : 2, pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([lean * (0.85 * Math.sin(t * PI * 0.5) * t + 0.15 * t * t), H * t - (i ? 0 : 0.4), lean * 0.12 * Math.sin(t * PI)]); }
  g.limb(pts, (t, a, i) => (0.205 + 0.11 * Math.pow(1 - t, 6) + 0.035 * smooth((t - 0.6) * 3)) * (detail === 2 ? 1 + 0.05 * Math.sin(i * 2.6 + a * 2) : 1), (t, a) => mul(mix(G.brownD, G.greyBark, 0.42 + 0.3 * Math.sin(t * 38 + a)), 0.7 + 0.3 * smooth(t * 5)), sides);
  const top = pts[n], c = [top[0], H + 0.05, top[2]];
  if (detail === 2) for (let i = 0; i < 44; i++) { /* old leaf bases, crossed like a basket */ const t = 0.60 + 0.38 * i / 44, k = Math.min(n - 1, Math.floor(t * n)), q = mix3(pts[k], pts[k + 1], t * n - k), a = i * 2.39996, d = [Math.cos(a), 0, Math.sin(a)], s = [-d[2] * 0.09, 0, d[0] * 0.09], b = add3(q, d, 0.22), e = add3(add3(q, d, 0.46), UP, 0.36), col = mix(G.brown, G.deadL, R() * 0.8); g.piv = q; const v0 = g.vert(add3(b, s, 1), d, mul(col, 0.7), 0, 0, 0), v1 = g.vert(add3(b, s, -1), d, mul(col, 0.7), 0, 0, 0), v2 = g.vert(add3(e, s, -0.5), d, col, 0, 0, 0), v3 = g.vert(add3(e, s, 0.5), d, col, 0, 0, 0); g.quad(v0, v1, v2, v3); }
  const nf = detail === 2 ? 30 : detail === 1 ? 19 : 11;
  for (let i = 0; i < nf; i++) { const f = i / (nf - 1), az = i * 2.39996 + R() * 0.4, el = lerp(1.5, -0.8, Math.pow(f, 0.8)) + (R() - 0.5) * 0.35, old = f > 0.88; fan(g, { root: [c[0] + Math.cos(az) * 0.16, c[1] + 0.35 - f * 0.55, c[2] + Math.sin(az) * 0.16], az, el, stalk: detail ? 1.15 + R() * 0.45 : 0.7, r: (detail ? 1.42 : 1.9) * (0.9 + R() * 0.2), n: detail === 2 ? 13 : detail === 1 ? 7 : 4, twist: (R() - 0.5) * 0.9, sag: 0.45 + R() * 0.25, droop: 0.42, cA: old ? G.dead : mix(G.deep, G.palm, 0.3 + R() * 0.5), cB: old ? G.deadL : mix(G.palm, G.lime, 0.25 + R() * 0.45), cS: old ? G.dead : G.spine, detail, R, sw: 0.035 }); }
  return g.bake(); };
kind('sabal', { make: sabalOf(0.9, 8.6, 21), r: 3.6, h: 12, solid: 0.45, cast: 1, dist: [42, 140, 1700] });

/* COCONUT PALM: leans out, thinks better of it, and turns up at the end. */
const coco = (detail) => { const g = new Sprout(0.0068), R = rng(31), H = 9.6, sides = detail === 2 ? 11 : detail === 1 ? 6 : 3, n = detail === 2 ? 16 : detail === 1 ? 6 : 2, pts = [], X = 3.9; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([X * (1 - Math.pow(1 - t, 1.9)) * (0.55 + 0.45 * t), H * (0.86 * t + 0.14 * t * t) - (i ? 0 : 0.4), Math.sin(t * PI) * 0.3]); }
  g.limb(pts, (t, a, i) => (0.155 + 0.15 * Math.pow(1 - t, 7)) * (detail === 2 && i % 2 ? 1.07 : 1), (t) => mul(mix(G.tan, G.greyBarkL, Math.sin(t * 70) * 0.4 + 0.35), 0.72 + 0.28 * smooth(t * 5)), sides);
  const top = pts[n], c = [top[0], top[1] + 0.12, top[2]], nf = detail === 2 ? 19 : detail === 1 ? 14 : 9;
  for (let i = 0; i < nf; i++) { const f = i / (nf - 1), az = i * 2.39996 + R() * 0.3, el = lerp(1.25, -0.55, Math.pow(f, 0.9)), old = f > 0.93; feather(g, { root: [c[0] + Math.cos(az) * 0.13, c[1] - f * 0.2, c[2] + Math.sin(az) * 0.13], az, el, len: lerp(3.4, 4.5, Math.sin(f * PI) * 0.6 + 0.4) * (0.9 + R() * 0.2), bend: lerp(1.15, 1.7, R()), n: detail === 2 ? 23 : detail === 1 ? 10 : 5, ll: 1.05, lw: detail === 2 ? 0.105 : detail === 1 ? 0.33 : 0.66, hang: 0.72, tip: 0.55, roll: 0.1, cA: old ? G.dead : mix(G.palm, G.lime, 0.10 + R() * 0.25), cB: old ? G.deadL : mix(G.lime, G.yellow, 0.15 + 0.5 * f), cS: G.yellow, detail, R, spine: 0.05, t0: 0.2 }); }
  if (detail) for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.3, q = [c[0] + Math.cos(a) * 0.32, c[1] - 0.42 - (i % 2) * 0.16, c[2] + Math.sin(a) * 0.32]; g.piv = c; g.blob(q, 0.17, detail === 2 ? 1 : -1, [1, 1.2, 1], (x, y) => mix(hex('#6d8f3a'), hex('#d8a33c'), 0.3 + y * 0.3 + (i % 3) * 0.2), { kind: 0 }); }
  return g.bake(); };
kind('coco', { make: coco, r: 5.4, h: 13, solid: 0.38, cast: 1, dist: [46, 150, 1700] });

/* LIVE OAK: wider than it is tall, limbs that go sideways, moss off every one. */
const oakOf = (o) => (detail) => {
  const { H, R0, fork, tr, limbs, clumps, seed, moss, leaves: [dark, mid, light] = [G.oakD, G.oak, G.oakL] } = o, g = new Sprout(0.0008), R = rng(seed), near = detail === 2, bark = (t, a) => mul(mix(G.oakBark, G.oakBarkL, 0.5 + 0.5 * Math.sin(a * 5 + t * 9)), 0.75), mossAt = [];
  g.limb([[0, -0.5, 0], [0.02, 0.15, 0], [0.05, fork * 0.35, 0.03], [0.1, fork * 0.75, 0], [0.12, fork * 1.12, 0]], (t, a) => tr * (1 + 1.1 * Math.pow(1 - t, 5) * (1 + 0.35 * Math.sin(a * 5 + 1)) - 0.12 * t + 0.10 * Math.sin(a * 3 + t * 2)), (t, a) => mul(bark(t, a), 0.7 + 0.35 * t), near ? 20 : detail ? 8 : 5);
  const ends = []; for (let i = 0; i < limbs; i++) { const up = i % 3 === 2, a = i / limbs * TAU + (R() - 0.5) * 0.5, reach = R0 * (up ? 0.42 : 0.80 + R() * 0.12), d = [Math.cos(a), 0, Math.sin(a)], b = a + (R() - 0.5) * 0.9, e = [Math.cos(b), 0, Math.sin(b)], rise = up ? 0.78 : 0.40 + R() * 0.12, y1 = fork + (H - fork) * rise,
      dip = !up && i % 3 === 0, pts = curve([[0.1, fork * 0.84, 0], add3(add3([0, 0, 0], d, reach * 0.24), UP, lerp(fork, y1, dip ? 0.34 : 0.52)), add3(add3([0, 0, 0], d, reach * 0.55), UP, dip ? fork * (o.dip || 1) * 1.08 : lerp(fork, y1, up ? 0.8 : 0.86)), add3(add3(add3([0, 0, 0], d, reach * 0.8), e, reach * 0.12), UP, dip ? fork * (o.dip || 1) : y1), add3(add3(add3([0, 0, 0], d, reach), e, reach * 0.2), UP, dip ? fork * (o.dip || 1) * 1.4 : y1 - (up ? -0.4 : (H - fork) * 0.03))], near ? 14 : detail ? 6 : 3);
    g.limb(pts, (t, q) => tr * lerp(up ? 0.5 : 0.56, 0.09, Math.pow(t, 0.7)) * (1 + 0.08 * Math.sin(q * 3 + t * 7)), bark, near ? 10 : detail ? 5 : 3); ends.push(pts);
    for (let k = 3; k < pts.length; k++) if (R() < (near ? 0.75 : 1)) mossAt.push(add3(pts[k], UP, -tr * 0.1));
    if (detail) for (const at of [0.42, 0.66, 0.84]) { const p = pts[Math.round(at * (pts.length - 1))], s = R() < 0.5 ? 1 : -1, c = a + s * (0.7 + R() * 0.5), l = reach * (0.34 - at * 0.12), q = [[p[0], p[1], p[2]], [p[0] + Math.cos(c) * l * 0.5, p[1] + l * 0.30, p[2] + Math.sin(c) * l * 0.5], [p[0] + Math.cos(c) * l, p[1] + l * 0.5, p[2] + Math.sin(c) * l]], pp = curve(q, near ? 5 : 2); g.limb(pp, (t) => tr * lerp(0.22, 0.05, t), bark, near ? 6 : 3); if (near) clump(g, add3(pp[pp.length - 1], UP, 0.2), R0 * 0.12, { R, dark, mid, light, squash: [1.05, 0.7, 1.05], sprays: Math.round(o.sprays * 0.3), size: o.leaf * 0.85, core: 0, inner: 0.8, lump: 0.4, tone: 0.86, thin: 0.5, carpet: 0.34 }); mossAt.push(add3(pp[pp.length - 1], UP, -0.1), add3(pp[pp.length >> 1], UP, -0.1)); } }
  /* the crown: masses of leaves over a dome, flat underneath */
  if (!detail) { crown(g, fork * 0.75, R0 * 2.25, (H - fork * 0.75) * 1.06, 6, mid, light, 3); return g.bake(); }
  ends.forEach((pts, i) => { const c = add3(pts[pts.length - 1], UP, 0.25), r = R0 * 0.17; clump(g, c, r, { R, dark, mid, light, squash: [1, 0.66, 1], sprays: near ? Math.round(o.sprays * 0.6) : 8, size: near ? o.leaf * 0.9 : o.leaf * 1.4, core: near ? 1 : 0, inner: 0.88, lump: 0.34, tone: 0.9, thin: 0.5, carpet: 0.34 }); mossAt.push(add3(c, UP, -r * 0.4)); });
  const N = clumps, cy = fork + (H - fork) * 0.42, ry = H - cy;
  for (let i = 0; i < N; i++) { const f = (i + 0.5) / N, y = 1 - f * 1.12, a = i * 2.39996 + 0.5, rr = Math.sqrt(Math.max(0, 1 - y * y * 0.92)), k = 0.80 + R() * 0.14, r = R0 * (detail ? lerp(0.20, 0.30, R()) * Math.sqrt(30 / clumps) : 0.40), c = [Math.cos(a) * rr * R0 * k, cy + y * ry * 0.84 + (R() - 0.5) * H * 0.13, Math.sin(a) * rr * R0 * k], low = clamp((y + 0.2) / 0.8), tone = 0.74 + 0.30 * low;
    clump(g, c, r, { R, dark, mid, light, squash: [1.04, 0.74, 1.04], sprays: near ? o.sprays : detail ? Math.round(o.sprays * 0.34) : 0, size: near ? o.leaf : o.leaf * 1.5, core: detail ? 1 : 0, inner: near ? 0.90 : 1.0, lump: 0.34, tone, thin: 0.5, carpet: detail ? 0.34 : 0.2 }); if (y < 0.12) mossAt.push([c[0] * 0.9, c[1] - r * 0.42, c[2] * 0.9]); }
  if (detail) mossAt.forEach((p) => { if (R() < moss) mossTuft(g, p, o.mossLen * (0.6 + R() * 0.6), near ? 7 : 3, R, detail, 2.45 / (o.scale || 1)); });
  return g.bake(); };
kind('oak', { make: oakOf({ H: 9.6, R0: 7.6, fork: 2.5, dip: 1.28, scale: 0.9, tr: 0.62, limbs: 7, clumps: 30, seed: 41, moss: 0.85, mossLen: 1.7, sprays: 46, leaf: 1.05 }), r: 9.5, h: 11, solid: 0.95, cast: 1, dist: [38, 130, 1700] });
/* THE oak. One of it. */
kind('theOak', { make: oakOf({ H: 17.5, R0: 17, fork: 4.4, dip: 0.96, tr: 1.35, limbs: 11, clumps: 70, seed: 7, moss: 1, mossLen: 3.3, sprays: 84, leaf: 1.35 }), r: 21, h: 20, solid: 1.75, cast: 1, dist: [110, 420, 1700] });

/* BALD CYPRESS: a fluted skirt, a pole, a flat top, and a family of knees. */
const cypress = (detail) => { const g = new Sprout(0.0009), R = rng(51), H = 17, near = detail === 2, ks = near ? [0, 0.018, 0.045, 0.08, 0.12, 0.17, 0.24, 0.36, 0.55, 0.78, 1] : detail ? [0, 0.05, 0.12, 0.24, 0.6, 1] : [0, 0.13, 1], pts = ks.map(t => [Math.sin(t * 2) * 0.25, H * t - 1.6 * (t === 0 ? 1 : 0), 0]);
  g.limb(pts, (t, a, i) => { const k = ks[i], fl = Math.exp(-k * 13); return 0.30 * (1 - k * 0.75) + 0.08 + fl * 1.15 * (1 + 0.42 * Math.pow(Math.abs(Math.sin(a * 3.5 + 0.4)), 0.8) - 0.25); }, (t, a) => mul(mix(G.cyBark, G.cyBarkL, 0.5 + 0.5 * Math.sin(a * 7 + 1)), 0.62 + 0.42 * smooth(t * 2.2)), near ? 21 : detail ? 9 : 5);
  if (detail) for (let i = 0; i < (near ? 9 : 5); i++) { const a = i * 2.4 + R(), d = 1.9 + R() * 2.1, h = 0.55 + R() * 1.0, x = Math.cos(a) * d, z = Math.sin(a) * d; const q = [0, 0.22, 0.5, 0.78, 1], rr = [0.30, 0.20, 0.135, 0.115, 0.075], w = 0.8 + R() * 0.5, lx = (R() - 0.5) * 0.22, lz = (R() - 0.5) * 0.22, kp = near ? q : [0, 0.5, 1]; g.limb(kp.map(t => [x + lx * t * t, t ? h * t : -1.4, z + lz * t * t]), (t, a2, k) => rr[near ? k : k * 2] * w * (1 + 0.14 * Math.sin(a2 * 3 + i)), (t) => mul(mix(G.cyBark, hex('#c9a285'), t), 0.7 + 0.35 * t), near ? 8 : 4, { cap: 0.05 * w }); }
  if (!detail) { crown(g, H * 0.42, 8.4, H * 0.62, 5, G.cy, G.cyL, 3); return g.bake(); } const tiers = near ? 18 : 12; for (let i = 0; i < tiers; i++) { const f = i / (tiers - 1), y = lerp(H * 0.50, H * 0.99, f), a = i * 2.39996 + 0.4, l = lerp(3.0, 1.7, f) * (0.8 + R() * 0.4) * (f > 0.97 ? 0.15 : 1), c = [Math.cos(a) * l, y + 0.55, Math.sin(a) * l]; if (detail) g.limb([[Math.sin(y / H * 2) * 0.25, y - 0.4, 0], [c[0] * 0.5, y + 0.15, c[2] * 0.5], c], (t) => lerp(0.10, 0.03, t), () => G.cyBark, near ? 5 : 3);
    const rust = R() < 0.22 ? 0.22 : 0; clump(g, detail ? c : [c[0] * 0.55, c[1], c[2] * 0.55], detail ? 1.45 + R() * 0.45 : 2.4, { R, dark: G.cyD, mid: mix(G.cy, G.rust, rust), light: mix(G.cyL, G.rust, rust * 0.8), squash: [1.15, detail ? 0.42 : 0.6, 1.15], sprays: near ? 44 : 14, size: near ? 0.98 : 1.7, cell: 1, long: 1.3, hang: 0.18, core: detail ? 0 : -1, inner: near ? 0.62 : 0.85, lump: 0.4, thin: 0.38, carpet: 0.5, nibble: 1.2 });
    if (detail && f < 0.85) mossTuft(g, [c[0] * 0.75, y + 0.15, c[2] * 0.75], 2.3, near ? 4 : 2, R, detail); }
  return g.bake(); };
kind('cypress', { make: cypress, r: 5, h: 19, solid: 1.15, cast: 1, dist: [28, 70, 1700] });

/* SLASH PINE: orange bark, a long bare trunk and starbursts of needles. */
const pine = (detail) => { const g = new Sprout(0.0024), R = rng(61), H = 15.5, near = detail === 2, n = near ? 7 : detail ? 3 : 1, pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([Math.sin(t * 3) * 0.18, H * t - (i ? 0 : 0.4), Math.sin(t * 2) * 0.1]); }
  g.limb(pts, (t) => 0.24 * (1 - t * 0.78) + 0.09 * Math.pow(1 - t, 8), (t, a) => mul(mix(G.piBarkD, G.piBark, 0.45 + 0.35 * Math.sin(a * 3 + t * 30) + t * 0.3), 0.75 + 0.25 * smooth(t * 5)), near ? 8 : detail ? 5 : 3);
  if (!detail) { crown(g, H * 0.46, 7.2, H * 0.60, 4, mul(G.pi, 0.8), mix(G.pi, G.piL, 0.6), 3); return g.bake(); } const nt = near ? 22 : 13; for (let i = 0; i < nt; i++) { const f = (i + 0.3) / nt, y = lerp(H * 0.56, H * 1.02, f), a = i * 2.39996, l = lerp(2.7, 0.35, Math.pow(f, 1.4)) * (0.75 + R() * 0.4), c = [Math.cos(a) * l, y + 0.35 + l * 0.18, Math.sin(a) * l], r = detail ? lerp(1.0, 0.8, f) * (near ? 1 : 1.15) : 1.75, c0 = mix(G.piD, G.pi, 0.4 + f * 0.6), c1 = mix(G.pi, G.piL, 0.3 + f * 0.6);
    if (detail) g.limb([[0, y - 0.35, 0], [c[0] * 0.6, y - 0.1, c[2] * 0.6], c], (t) => lerp(0.07, 0.025, t), () => G.piBarkD, near ? 4 : 3); g.piv = c;
    clump(g, detail ? c : [c[0] * 0.5, c[1] - 0.3, c[2] * 0.5], r, { R, dark: mul(G.piD, 0.8), mid: c0, light: c1, squash: [1, detail ? 0.72 : 0.8, 1], sprays: near ? 12 : 5, size: r * (near ? 1.6 : 1.95), cell: 2, core: near ? 0 : -1, inner: near ? 0.40 : detail ? 0.52 : 1, lump: 0.3, thin: 0.45, carpet: 0.6, nibble: 1.3, out: 0.9, aim: 2.4 }); }
  return g.bake(); };
kind('pine', { make: pine, r: 3.4, h: 17, solid: 0.42, cast: 1, dist: [38, 115, 1700] });

/* ORANGE TREE: a clipped dome, down to the ground, hung with fruit. */
const citrus = (detail) => { const g = new Sprout(0.0012), R = rng(71), near = detail === 2, c = [0, 1.95, 0]; if (detail) g.limb([[0, -0.2, 0], [0.03, 0.9, 0.02]], () => 0.13, () => G.brownD, near ? 7 : 4);
  clump(g, c, 1.86, { R, dark: G.ciD, mid: G.ci, light: G.ciL, squash: [1, 0.94, 1], sprays: near ? 130 : detail ? 34 : 0, size: near ? 0.62 : 0.95, core: detail ? 1 : 0, inner: near ? 0.93 : detail ? 0.98 : 1.05, lump: near ? 0.10 : 0.16, full: true, thin: 0.45, carpet: 0.75 }); g.piv = c;
  const nf = near ? 26 : detail ? 18 : 9; for (let i = 0; i < nf; i++) { const f = (i + 0.5) / nf, y = 0.88 - f * 1.55, a = (near && i % 3 === 1 ? i - 1 + 0.05 : i) * 2.39996 + 1, rr = Math.sqrt(1 - y * y), k = near ? 1.92 : 1.95, q = [Math.cos(a) * rr * k, c[1] + y * k * 0.94, Math.sin(a) * rr * k], r = near ? 0.12 : detail ? 0.145 : 0.24; g.blob(q, r, near ? 1 : detail ? 0 : -1, [1, 1, 1], (x, yy) => mix(G.orange, G.orangeL, clamp(yy * 0.6 + 0.4)), { kind: 0.02, sweep: 0.12 }); }
  return g.bake(); };
kind('orange', { make: citrus, r: 2.2, h: 4, solid: 1.1, cast: 1, dist: [17, 75, 900] });

/* SAW PALMETTO: the understory of the whole state. */
const palmetto = (detail) => { const g = new Sprout(0), R = rng(81), n = detail === 2 ? 20 : detail === 1 ? 12 : 7; for (let i = 0; i < n; i++) { const f = i / (n - 1), az = i * 2.39996 + R() * 0.4, b = [Math.cos(az) * 0.22 * (1 + R()), 0.05, Math.sin(az) * 0.22 * (1 + R())]; fan(g, { root: b, az, el: lerp(1.35, 0.30, f), stalk: detail ? 0.40 + R() * 0.42 : 0.30, r: detail ? 0.74 * (0.85 + R() * 0.3) : 0.95, n: detail === 2 ? 12 : detail === 1 ? 6 : 4, twist: (R() - 0.5) * 0.7, sag: -0.12 + R() * 0.3, droop: 0.10, fold: 0.20, join: 0.40, span: 2.15, cA: mix(hex('#2f7347'), hex('#5b9a55'), R()), cB: mix(hex('#6da85a'), hex('#a9bf62'), R()), cS: hex('#8fae5a'), detail, R, sw: 0.018 }); } return g.bake(); };
kind('palmetto', { make: palmetto, r: 1.6, h: 1.6, cast: 1, dist: [24, 70, 420] });

/* HIBISCUS and BOUGAINVILLEA: the two loudest things in any car park. */
const hibiscus = (detail) => { const g = new Sprout(0.002), R = rng(91), near = detail === 2, c = [0, 0.72, 0]; clump(g, c, 0.86, { R, dark: hex('#1b5a2c'), mid: hex('#2f8a3a'), light: hex('#7cc04c'), squash: [1.1, 0.84, 1.0], sprays: near ? 62 : detail ? 16 : 0, size: near ? 0.42 : 0.62, core: near ? 1 : 0, inner: near ? 0.92 : 1.0, lump: 0.18, full: true, thin: 0.6, carpet: 1.2 }); g.piv = c;
  const nf = near ? 17 : detail ? 11 : 7; for (let i = 0; i < nf; i++) { const y = 0.95 - (i + 0.5) / nf * 1.25, a = i * 2.39996 + 2, rr = Math.sqrt(1 - y * y), n = [Math.cos(a) * rr, y, Math.sin(a) * rr], q = [n[0] * 1.02, c[1] + n[1] * 0.80, n[2] * 0.94]; if (near) bloom(g, q, norm(add3(n, UP, 0.15)), 0.17, 5, 2, [1, 0.8, 0.25]); else { const a0 = norm(cross(UP, n)), b0 = cross(n, a0), w = detail ? 0.16 : 0.22, v = [0, 1, 2].map(k => g.vert(add3(add3(add3(q, n, 0.06), a0, Math.cos(k * 2.1) * w), b0, Math.sin(k * 2.1) * w), n, [1, 1, 1], 0.1, 0, 2)); g.tri(v[0], v[1], v[2]); } }
  return g.bake(); };
kind('hibiscus', { make: hibiscus, r: 1.2, h: 1.6, cast: 1, dist: [22, 70, 380] });
const bougain = (detail) => { const g = new Sprout(0.002), R = rng(97), near = detail === 2; const lobes = [[-0.95, 0.62, 0.05, 0.72], [0.0, 0.92, -0.05, 0.92], [0.98, 0.66, 0.08, 0.76]]; lobes.forEach(([x, y, z, r], li) => { const c = [x, y, z], base = { R, dark: hex('#1d5530'), mid: hex('#3a8a40'), light: hex('#86b84c'), squash: [1, 0.86, 0.86], core: near ? 1 : 0, inner: 0.9, lump: 0.3, full: true, thin: 0.6, carpet: 1.2 };
    clump(g, c, r, Object.assign({}, base, { sprays: near ? 14 : detail ? 4 : 0, size: near ? 0.42 : 0.6 })); clump(g, c, r * 1.07, Object.assign({}, base, { petal: true, cell: 3, core: detail ? -2 : -1, inner: 0.9, sprays: near ? 46 : detail ? 14 : 5, size: near ? 0.46 : detail ? 0.72 : 1.0, full: false, out: 0.3 })); });
  /* a few long canes that got away */ if (near) for (let i = 0; i < 7; i++) { const a = i * 2.39996, d = [Math.cos(a), 0, Math.sin(a) * 0.6]; let q = [d[0] * 0.9, 1.0 + R() * 0.4, d[2] * 0.7]; clump(g, add3(add3(q, d, 0.55), UP, 0.25 + R() * 0.3), 0.2, { R, dark: [1, 1, 1], mid: [1, 1, 1], light: [1, 1, 1], petal: true, cell: 3, core: -2, sprays: 3, size: 0.4 }); }
  return g.bake(); };
kind('bougain', { make: bougain, r: 2, h: 2, cast: 1, dist: [24, 80, 420] });

/* CROTON and PINK MUHLY GRASS fill the ornamental beds. */
const croton = (detail) => { const g = new Sprout(0), R = rng(101), near = detail === 2, n = near ? 84 : detail ? 30 : 14, cols = ['#d8392b', '#f08a1f', '#f2c53a', '#3f8a3a', '#7a1f2e'].map(hex); for (let i = 0; i < n; i++) { const f = (i + 0.5) / n, a = i * 2.39996, el = lerp(1.45, 0.45, f), l = (near ? 0.46 : 0.62) * (0.8 + R() * 0.4), b = [Math.cos(a) * f * 0.40, 0.14 + (1 - f) * 0.72, Math.sin(a) * f * 0.40], d = [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)], s = [-Math.sin(a), 0, Math.cos(a)], w = near ? 0.075 : 0.14, c = cols[Math.floor(R() * cols.length)], c2 = cols[Math.floor(R() * 3)], nn = norm(add3(cross(s, d), UP, 0.4)); g.piv = b; const A = g.vert(b, nn, mul(c, 0.6), 0.2, 0, 0.6), X = g.vert(add3(add3(b, d, l * 0.55), s, w), nn, c, 0.4, 0.004, 0.6), Y = g.vert(add3(add3(b, d, l * 0.55), s, -w), nn, c, 0.4, 0.004, 0.6), Z = g.vert(add3(add3(b, d, l), UP, -l * 0.22), nn, c2, 0.6, 0.01, 0.6); g.tri(A, X, Z); g.tri(A, Z, Y); } return g.bake(); };
kind('croton', { make: croton, r: 0.9, h: 1.2, cast: 1, dist: [20, 60, 260] });
const muhly = (detail) => { const g = new Sprout(0), R = rng(103), near = detail === 2; for (let i = 0; i < (near ? 26 : detail ? 9 : 5); i++) { const a = i * 2.39996, r = R() * 0.16; blade(g, [Math.cos(a) * r, 0, Math.sin(a) * r], a, 0.50 + R() * 0.25, 0.34 + R() * 0.2, near ? 0.013 : 0.03, hex('#4f7d3a'), hex('#a7bf62'), near ? 3 : 1); }
  g.cards = true; const [u0, v0] = cellUV(1), n = near ? 17 : detail ? 8 : 5; for (let i = 0; i < n; i++) { const a = i * 2.39996 + 0.4, lean = 0.16 + 0.62 * Math.sqrt((i + 0.5) / n) + R() * 0.1, d = [Math.cos(a) * Math.sin(lean), Math.cos(lean), Math.sin(a) * Math.sin(lean)], b0 = R() * PI, s = norm(cross(d, [Math.cos(b0), 0.2, Math.sin(b0)])), l = 0.85 + R() * 0.35, w = near ? 0.21 : 0.30, b = [Math.cos(a) * 0.05, 0.28, Math.sin(a) * 0.05], nn = norm([d[0], 1, d[2]]), cA = hex('#b8407c'), cB = hex('#ff9cc6'); g.piv = [b[0], 0, b[2]]; const put = (u, v) => { g.tx = [u0 + 0.003 + u * 0.494, v0 + 0.002 + v * 0.246, 1]; return g.vert(add3(add3(b, d, v * l), s, (u - 0.5) * 2 * w), nn, mix(cA, cB, v), 0.25 + v * 0.75, 0.03 * v, -0.9); }; g.quad(put(0, 0), put(1, 0), put(1, 1), put(0, 1)); } g.tx = [0, 0, 0]; return g.bake(); };
kind('muhly', { make: muhly, r: 0.9, h: 1.3, dist: [20, 60, 240] });

/* AT THE WATER: cattails and lily pads. ON THE BEACH: sea oats. */
const cattail = (detail) => { const g = new Sprout(0), R = rng(111), near = detail === 2, nb = near ? 20 : detail ? 8 : 5, nh = near ? 7 : detail ? 4 : 3; for (let i = 0; i < nb; i++) { const a = i * 2.39996, r = 0.12 + R() * 0.45; blade(g, [Math.cos(a) * r, -0.3, Math.sin(a) * r], a + R(), 1.9 + R() * 0.8, 0.35 + R() * 0.7, near ? 0.028 : 0.06, hex('#3c7a3c'), hex('#a5c45a'), near ? 4 : 2); }
  for (let i = 0; i < nh; i++) { const a = i * 2.2 + 1, r = 0.1 + R() * 0.35, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 1.95 + R() * 0.7, dx = Math.cos(a) * 0.12, dz = Math.sin(a) * 0.12; blade(g, [x, -0.3, z], a, h + 0.75, 0.14, 0.012, hex('#6d8f45'), hex('#c9b26a'), 2, 0.2); g.piv = [x, -0.3, z]; const s = near ? 7 : 4; g.limb([[x + dx * 0.6, h - 0.28, z + dz * 0.6], [x + dx * 0.68, h - 0.24, z + dz * 0.68], [x + dx * 0.8, h + 0.04, z + dz * 0.8], [x + dx * 0.86, h + 0.09, z + dz * 0.86]].slice(0, 4), (t, q, k) => (k === 0 || k === 3) ? 0.015 : 0.042, () => hex('#6b3f22'), s, { sweep: 0.8, piv: [x, -0.3, z] }); } return g.bake(); };
kind('cattail', { make: cattail, r: 1.2, h: 2.8, dist: [28, 80, 300] });
const lily = (detail) => { const g = new Sprout(0), R = rng(113), near = detail === 2; for (let i = 0; i < 10; i++) { const a = i * 2.39996, d = 0.30 + 0.42 * Math.sqrt(i) * 0.95, r = 0.26 + R() * 0.17, x = Math.cos(a) * d, z = Math.sin(a) * d, y = 0.03 + R() * 0.02, b = R() * TAU, m = near ? 11 : 6, c = mix(hex('#2f8a48'), hex('#79b24a'), R()), ed = R() < 0.3 ? hex('#b5653d') : hex('#a3c85a'); g.piv = [x, y, z]; const o = g.vert([x, y, z], UP, mul(ed, 0.9), 0, 0, 0.1), rim = []; for (let k = 0; k <= m; k++) { const q = b + 0.22 + k / m * (TAU - 0.44); rim.push(g.vert([x + Math.cos(q) * r, y + 0.012, z + Math.sin(q) * r], norm([Math.cos(q) * 0.2, 1, Math.sin(q) * 0.2]), k % 2 ? c : mul(c, 0.86), 0, 0.012, 0.1)); } for (let k = 0; k < m; k++) g.tri(o, rim[k + 1], rim[k]); }
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.7, d = 0.75, q = [Math.cos(a) * d, 0.09, Math.sin(a) * d], cs = [hex('#fff4f6'), hex('#ff9fc0')][i % 2]; for (let ring = 0; ring < (near ? 2 : 1); ring++) for (let k = 0; k < 8; k++) { const b = k / 8 * TAU + ring * 0.4, e = ring ? 1.05 : 0.45, l = 0.19, dd = [Math.cos(b) * Math.cos(e), Math.sin(e), Math.sin(b) * Math.cos(e)], s = [-Math.sin(b), 0, Math.cos(b)], nn = norm([-dd[0] * 0.3, 1, -dd[2] * 0.3]); g.piv = q; const A = g.vert(q, nn, hex('#ffd76a'), 0, 0, 0.5), X = g.vert(add3(add3(q, dd, l * 0.6), s, 0.05), nn, cs, 0, 0, 0.5), Z = g.vert(add3(q, dd, l), nn, cs, 0, 0, 0.5), Y = g.vert(add3(add3(q, dd, l * 0.6), s, -0.05), nn, cs, 0, 0, 0.5); g.quad(A, X, Z, Y); } } return g.bake(); };
kind('lily', { make: lily, r: 1.8, h: 0.4, dist: [26, 0, 220] });
const oats = (detail) => { const g = new Sprout(0), R = rng(121), near = detail === 2, nb = near ? 22 : detail ? 8 : 5, nh = near ? 10 : detail ? 5 : 3; for (let i = 0; i < nb; i++) { const a = i * 2.39996, r = R() * 0.3; blade(g, [Math.cos(a) * r, -0.05, Math.sin(a) * r], a, 0.55 + R() * 0.45, 0.35 + R() * 0.5, near ? 0.014 : 0.035, hex('#8fa055'), hex('#d9cb86'), near ? 3 : 1); }
  for (let i = 0; i < nh; i++) { const a = i * 2.39996 + 0.5, r = R() * 0.22, h = 1.25 + R() * 0.55, l = 0.35 + R() * 0.35, b = [Math.cos(a) * r, 0, Math.sin(a) * r], d = [Math.cos(a), 0, Math.sin(a)]; blade(g, b, a, h * 1.16, l, 0.008, hex('#b5a860'), hex('#e0c884'), near ? 4 : 2, 0.3); g.piv = b; const m = near ? 7 : 2; for (let k = 0; k < m; k++) { const t = 0.66 + 0.34 * k / m, q = [b[0] + d[0] * l * t * t, h * 1.16 * (t - 0.22 * t * t * Math.min(1, l / (h * 1.16))), b[2] + d[2] * l * t * t], s = k % 2 ? 1 : -1, w = near ? 0.045 : 0.12, dir = norm([d[0] * 0.6 - d[2] * s * 0.7, -0.55, d[2] * 0.6 + d[0] * s * 0.7]), sd = norm(cross(dir, UP)), c = mix(hex('#d3a75c'), hex('#f0d596'), R()), nn = [0, 1, 0]; const A = g.vert(q, nn, c, t, 0.02, 0.6), X = g.vert(add3(add3(q, dir, w * 1.4), sd, w * 0.6), nn, c, t, 0.03, 0.6), Z = g.vert(add3(q, dir, w * 3.2), nn, c, t, 0.05, 0.6), Y = g.vert(add3(add3(q, dir, w * 1.4), sd, -w * 0.6), nn, c, t, 0.03, 0.6); g.quad(A, X, Z, Y); } } return g.bake(); };
kind('oats', { make: oats, r: 1, h: 1.9, dist: [24, 70, 260] });

/* GRASS TUFTS: only ever drawn close to the camera. */
const tuft = (detail) => { const g = new Sprout(0), R = rng(131), n = detail === 2 ? 13 : 6; for (let i = 0; i < n; i++) { const a = i * 2.39996, r = R() * 0.16; blade(g, [Math.cos(a) * r, -0.03, Math.sin(a) * r], a + R() * 0.6, 0.20 + R() * 0.24, 0.10 + R() * 0.22, detail === 2 ? 0.014 : 0.03, hex('#4d7a2f'), mix(hex('#9cc04c'), hex('#cfc873'), R()), detail === 2 ? 3 : 1); } return g.bake(); };
kind('grass', { make: tuft, r: 0.5, h: 0.5, dist: [16, 0, 58] });
F.kinds = Object.keys(kinds);

/* TWO MORE, FOR THE WOOD ROUND THE GARDEN ONLY (see 12). In the garden's own model tall, thin live oaks stand all round it, hung with moss,
   over dark waist-high thickets. These are those two, made light enough to be planted in numbers. */
const WOOD = ['#17321f', '#335c2c', '#86a04c'].map(hex);
const woodoak = (detail) => { const g = new Sprout(0.0009), R = rng(173), H = 11.4, near = detail === 2, bark = (t, a) => mul(mix(G.oakBark, G.oakBarkL, 0.5 + 0.5 * Math.sin(a * 4 + t * 9)), 0.66), ends = [];
  g.limb([[0, -0.5, 0], [0.04, 0.2, 0], [0.16, 1.7, 0.05], [0.1, 3.4, 0.1]], (t, a) => 0.36 * (1 + 0.9 * Math.pow(1 - t, 6) * (1 + 0.3 * Math.sin(a * 5))), bark, near ? 10 : detail ? 6 : 4);
  /* a few limbs that fork low and then climb, each carrying two or three flat shelves of leaves */
  const n = detail ? 5 : 3; for (let i = 0; i < n; i++) { const a = i / n * TAU + (R() - 0.5) * 0.7, l = 2.7 + R() * 1.5, y = 7.0 + R() * 2.6, c = Math.cos(a), s = Math.sin(a), pts = curve([[0.1, 3.0, 0.08], [c * l * 0.34, 4.5, s * l * 0.34], [c * l * 0.62, lerp(4.5, y, 0.6), s * l * 0.62], [c * l * 1.02, y, s * l * 1.02]], near ? 7 : detail ? 4 : 2); if (detail) g.limb(pts, (t) => lerp(0.21, 0.05, t), bark, near ? 6 : 4); ends.push([pts[pts.length - 1], a, l]); if (near) { const p = pts[4], q = a + (i % 2 ? 0.9 : -0.9), k = [p[0] + Math.cos(q) * 1.8, p[1] + 1.0, p[2] + Math.sin(q) * 1.8]; g.limb([p, add3(mul(p, 0.5), mul(k, 0.5)), k], (t) => lerp(0.10, 0.03, t), bark, 4); } }
  const shelf = (c, r, tone, moss) => { clump(g, c, r, { R, dark: WOOD[0], mid: WOOD[1], light: WOOD[2], squash: [1.12, 0.44, 1.12], sprays: near ? 40 : detail ? 17 : 5, size: near ? 1.0 : detail ? 1.35 : 2.1, core: detail ? 0 : -1, inner: near ? 0.72 : detail ? 0.58 : 0.74, lump: 0.6, tone, thin: 0.5, carpet: 0.5, nibble: 1.2, out: 0.85 }); if (detail) for (let k = 0; k < moss; k++) { const a = R() * TAU; mossTuft(g, [c[0] + Math.cos(a) * r * 0.75, c[1] - r * 0.16, c[2] + Math.sin(a) * r * 0.75], 1.3 + R() * 1.6, near ? 4 : 2, R, detail, 2.5); } };
  ends.forEach(([e, a, l], i) => { shelf(add3(e, UP, 0.3), 2.0 + R() * 0.5, 0.92 + 0.12 * (i % 2), 3); shelf([Math.cos(a + 0.8) * l * 0.72, e[1] - 1.5 - R() * 0.7, Math.sin(a + 0.8) * l * 0.72], 1.5 + R() * 0.4, 0.76, 3); if (detail) shelf([Math.cos(a - 0.5) * l * 0.4, H - 1.0 + R() * 0.7, Math.sin(a - 0.5) * l * 0.4], 1.6 + R() * 0.4, 1.06, 0); });
  return g.bake(); };
kind('woodoak', { make: woodoak, r: 6, h: 12, solid: 0.55, cast: 1, dist: [26, 95, 1700] });
const thicket = (detail) => { const g = new Sprout(0.002), R = rng(177), near = detail === 2; if (near) for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.3 + R() * 1.0; g.limb([[Math.cos(a) * r * 0.5, -0.1, Math.sin(a) * r * 0.5], [Math.cos(a) * r * 1.3, 1.2 + R() * 0.7, Math.sin(a) * r * 1.3]], (t) => 0.028 * (1 - t * 0.6), () => G.brownD, 3); }
  for (const [x, y, z, r] of [[-1.15, 0.50, 0.25, 0.80], [-0.35, 1.05, -0.3, 0.95], [0.55, 0.72, 0.35, 0.95], [1.35, 0.55, -0.1, 0.80], [0.9, 1.15, -0.35, 0.65]].slice(0, detail ? 5 : 4)) clump(g, [x, y, z], r, { R, dark: hex('#142b1b'), mid: hex('#2d5229'), light: hex('#7d9a49'), squash: [1.1, 0.78, 1], sprays: near ? 26 : detail ? 7 : 3, size: near ? 0.60 : detail ? 0.95 : 1.3, core: near ? 0 : -1, inner: near ? 0.62 : 0.74, lump: 0.5, thin: 0.55, carpet: 0.8, nibble: 1.3, out: 0.95, aim: 1.3 });
  return g.bake(); };
kind('thicket', { make: thicket, r: 2.3, h: 2.1, dist: [16, 50, 420] });

/* ---------- the list of everything planted, and what gets drawn ---------- */
const CS = 40, cells = new Map(); let pool = new Float32Array(16 * 4096); const items = [];
const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _v = new T.Vector3(), _s = new T.Vector3();
const plant = F.plant = (name, x, z, o = {}) => {
  const K = kinds[name]; if (!K) { console.warn('[flora] no such plant', name); return null; } const i = items.length, s = o.s || 1, y = o.y == null ? L.baseY(x, z) : o.y; if ((i + 1) * 16 > pool.length) { const p = new Float32Array(pool.length * 2); p.set(pool); pool = p; }
  _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(o.tilt || 0, o.ry || 0, o.roll || 0, 'YXZ')), _s.set(s, s * (o.sy || 1), s)); _m.toArray(pool, i * 16);
  const it = { K, x, y, z, s, r: Math.max(K.r, K.h * 0.55) * s * (o.sy || 1), cy: y + K.h * s * 0.5, on: true, solid: null }; items.push(it); K.items++;
  const k = Math.floor(x / CS) * 4096 + Math.floor(z / CS); let c = cells.get(k); if (!c) cells.set(k, c = { x: (Math.floor(x / CS) + 0.5) * CS, z: (Math.floor(z / CS) + 0.5) * CS, y: 0, far: 0, tall: 0, list: [] }); c.list.push(i); c.far = Math.max(c.far, K.dist[2]); c.tall = Math.max(c.tall, K.h * s); c.y = Math.max(c.y, y);
  if (K.solid && o.solid !== false) it.solid = SSM.solid.circle(x, z, K.solid * s, y + K.h * s * 0.7, 'plant'); dirty = true; return it;
};
F.clear = (x, z, r, only) => { let n = 0; items.forEach(it => { if (it.on && (!only || it.K.name === only) && Math.hypot(it.x - x, it.z - z) < r) { it.on = false; if (it.solid) it.solid.on = false; n++; } }); dirty = true; return n; };
/* Trees that lie down, for the enormous brackets round the garden (garden-brackets.js). fallers(test) makes the list, once: test(plant)
   gives back nothing, or { dir, at }: which way it falls, and when, from 0 to 1. fall(list, k) puts all of them where they are at that
   moment: 0 is standing as if nothing had happened, 1 is lying down, half sunk into the ground. */
F.fallers = (test) => { const list = []; items.forEach((it, i) => { const f = it.on && test(it); if (f) list.push({ i, it, dir: f.dir, at: f.at, was: null }); }); return list; };
F.fall = (list, k) => { for (const f of list) { const o = f.i * 16, u = clamp((k - f.at) / 0.42), it = f.it; if (!f.was) f.was = pool.slice(o, o + 16); if (u === f.u || !u && f.u == null) continue; f.u = u; dirty = true; if (!u) { pool.set(f.was, o); continue; }
  const lean = Math.min(1, u * u * 1.5) * 1.42 - Math.abs(Math.sin(clamp((u - 0.82) / 0.18) * PI)) * 0.07; _q.setFromAxisAngle(_v.set(Math.cos(f.dir), 0, -Math.sin(f.dir)), lean); _m.fromArray(f.was); _m.elements[12] = _m.elements[13] = _m.elements[14] = 0; _m.premultiply(_fall.makeRotationFromQuaternion(_q)); _m.elements[12] = it.x; _m.elements[13] = f.was[13] - it.K.r * it.s * 0.5 * smooth((u - 0.4) / 0.6); _m.elements[14] = it.z; _m.toArray(pool, o); } };
F.stand = (list) => list.flatMap(f => [...pool.subarray(f.i * 16, f.i * 16 + 16)]);   /* how each of them stands now, in numbers: for tools/check.js */
const _fall = new T.Matrix4();
let dirty = true; const planes = new Float32Array(24), _pv = new T.Matrix4(), seen = { x: 1e9, y: 0, z: 0, fx: 0, fz: 0, m: new Float32Array(16) };
const inView = (x, y, z, r) => { for (let i = 0; i < 24; i += 4) if (planes[i] * x + planes[i + 1] * y + planes[i + 2] * z + planes[i + 3] < -r) return false; return true; };
/* The model used by one kind at one distance: an instanced mesh whose copies are refilled as the camera moves. */
const mesh = (K, lod) => { const cap = Math.ceil(K.items * 1.1) + 24, me = new T.InstancedMesh(SSM.slim(K.geo[lod]), K.geo[lod].attributes.aTx ? cardMat : plantMat, cap); me.instanceMatrix.setUsage(T.DynamicDrawUsage); me.name = 'flora:' + K.name + lod; me.frustumCulled = false; me.customDepthMaterial = K.geo[lod].attributes.aTx ? cardDepth : plantDepth; me.castShadow = !!K.cast && lod < 2; me.receiveShadow = true; me.count = 0; me.visible = false; me.matrixAutoUpdate = false; me.renderOrder = 0.5; /* after houses, people and the garden's leaves, so that what those hide is never coloured; the land comes last, see layLand in ground.js */ me.cap = cap; me.nf = me.nb = 0; me.shade = 0;
  me.onBeforeShadow = () => { me.full = me.count; me.count = me.shade; }; me.onAfterShadow = () => { me.count = me.full; }; SSM.world.add(me); return me; };
const cull = (cam) => {
  cam.updateMatrixWorld(); const e = cam.matrixWorld.elements, cx = e[12], cy = e[13], cz = e[14], fo = SSM.focus; let same = !dirty && Math.abs(cx - seen.x) + Math.abs(cy - seen.y) + Math.abs(cz - seen.z) < 1 && Math.abs(fo.x - seen.fx) + Math.abs(fo.z - seen.fz) < 2;
  _pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const p = _pv.elements; if (same) { for (let i = 0; i < 16; i++) if (Math.abs(p[i] - seen.m[i]) > 0.012 * (1 + (i > 11 ? 1e3 : 0))) { same = false; break; } } if (same) return;
  dirty = false; seen.x = cx; seen.y = cy; seen.z = cz; seen.fx = fo.x; seen.fz = fo.z; seen.m.set(p);
  for (let i = 0; i < 6; i++) { const a = i >> 1, s = i & 1 ? -1 : 1; let A = p[3] + s * p[a], B = p[7] + s * p[4 + a], C = p[11] + s * p[8 + a], D = p[15] + s * p[12 + a]; const l = Math.hypot(A, B, C) || 1; planes[i * 4] = A / l; planes[i * 4 + 1] = B / l; planes[i * 4 + 2] = C / l; planes[i * 4 + 3] = D / l + 1.2; }
  const zoom = Math.tan(cam.fov * PI / 360) / 0.52, detail = (Q.foliage < 0.6 ? 0.62 : Q.foliage < 0.9 ? 1 : 1.35) * F.detail, sr = Q.shadowRange * 1.12, sr2 = sr * sr;
  for (const n in kinds) for (const me of kinds[n].mesh) if (me) { me.nf = 0; me.nb = 0; }
  for (const c of cells.values()) {
    const dx = c.x - cx, dz = c.z - cz, d = Math.sqrt(dx * dx + dz * dz) * zoom; if (d - 40 > c.far) continue; const ex = c.x - fo.x, ez = c.z - fo.z, sh = ex * ex + ez * ez < (sr + 30) * (sr + 30), vis = inView(c.x, c.y * 0.5 + c.tall * 0.4, c.z, 30 + c.tall * 0.6 + c.y * 0.5); if (!vis && !sh) continue;
    const list = c.list; for (let j = 0; j < list.length; j++) { const id = list[j], it = items[id]; if (!it.on) continue; const K = it.K, x = it.x - cx, y = it.cy - cy, z = it.z - cz, dd = Math.sqrt(x * x + y * y * 0.6 + z * z) * zoom, D = K.dist; if (dd > D[2]) continue;
      const v = vis && inView(it.x, it.cy, it.z, it.r), fx = it.x - fo.x, fz = it.z - fo.z, s = sh && K.cast && fx * fx + fz * fz < sr2; if (!v && !s) continue;
      let lod = dd < D[0] * detail ? 0 : (D[1] === 0 || dd < D[1] * detail) ? 1 : 2; if (!v && lod === 0) lod = 1; let me = K.mesh[lod]; if (!me || me.cap < K.items) { if (me) { SSM.world.remove(me); me.dispose(); } me = K.mesh[lod] = mesh(K, lod); } if (me.nf + me.nb >= me.cap) continue;
      const arr = me.instanceMatrix.array, at = (s ? me.nf++ : me.cap - 1 - me.nb++) * 16, o = id * 16; for (let k = 0; k < 16; k++) arr[at + k] = pool[o + k];
      const edge = D[2] * 0.82; if (dd > edge) { const k = clamp((D[2] - dd) / (D[2] - edge)); arr[at] *= k; arr[at + 1] *= k; arr[at + 2] *= k; arr[at + 4] *= k; arr[at + 5] *= k; arr[at + 6] *= k; arr[at + 8] *= k; arr[at + 9] *= k; arr[at + 10] *= k; } } }
  let calls = 0, tris = 0; for (const n in kinds) for (const me of kinds[n].mesh) if (me) { const N = me.nf + me.nb; if (me.nb) me.instanceMatrix.array.copyWithin(me.nf * 16, (me.cap - me.nb) * 16, me.cap * 16); me.count = N; me.shade = me.nf; me.visible = N > 0; if (N) { me.instanceMatrix.clearUpdateRanges(); me.instanceMatrix.addUpdateRange(0, N * 16); me.instanceMatrix.needsUpdate = true; const t = me.geometry.index.count / 3; calls += 1 + (me.castShadow && me.nf ? 1 : 0); tris += t * (N + (me.castShadow ? me.nf : 0)); } }
  F.stats.calls = calls; F.stats.tris = Math.round(tris);
};
/* Make every kind at every distance now, while loading, instead of in the middle of the picture where one is first seen. */
F.prepare = () => { for (const n in kinds) kinds[n].geo.forEach((g, lod) => { if (g && !kinds[n].mesh[lod] && kinds[n].items) kinds[n].mesh[lod] = mesh(kinds[n], lod); });
  for (const p of parts) if (/crane|ibis|bird|edge|glow/.test(p.name) && !p.instanceColor) p.setColorAt(0, new T.Color(1, 1, 1)); /* these are dyed one by one, which makes them a different kind of surface */ };
F.detail = 1;

/* ---------- where things grow ---------- */
const sizeOf = (l) => { const t = Math.abs(Math.sin(l.ry)) > 0.7; return t ? [l.d, l.w] : [l.w, l.d]; };
const inLot = (x, z, pad) => { for (const l of L.lots) { const [w, d] = sizeOf(l); if (Math.abs(x - l.x) < w / 2 + pad && Math.abs(z - l.z) < d / 2 + pad) return l; } return null; };
/* Keep plants off the billboards, and out of the view of anyone reading one. */
const hidesBoard = (x, z, tall) => { for (const b of L.billboards) { const dx = x - b.x, dz = z - b.z; if (dx * dx + dz * dz < 40) return true; if (tall) { const f = dx * Math.sin(b.ry) + dz * Math.cos(b.ry), s = Math.abs(dx * Math.cos(b.ry) - dz * Math.sin(b.ry)); if (f > 0 && f < 24 && s < 8) return true; } } return false; };
const near = (list, x, z, r) => { for (const q of list) { const dx = q[0] - x, dz = q[1] - z; if (dx * dx + dz * dz < r * r) return true; } return false; };
/* ground.js keeps a plan of what is paved; nothing grows through a pavement. */
const paved = (x, z) => !!(SSM.ground && SSM.ground.paved && SSM.ground.paved(x, z));
const free = (x, z, o = {}) => !paved(x, z) && SSM.roadDist(x, z) >= (o.road == null ? 2 : o.road) && !SSM.inSite(x, z, o.site == null ? 2 : o.site, o.skip || []) && !inLot(x, z, o.lot == null ? 2 : o.lot) && !hidesBoard(x, z, o.tall) && (o.wet || L.baseY(x, z) > (o.min == null ? -0.12 : o.min)) && L.baseY(x, z) < 0.8;

/* A way through the swamp for boats: open water all round, starting and ending at the dock. */
F.airboatLoop = [[-470, 338], [-480, 352], [-500, 357], [-530, 357], [-550, 353], [-572, 343], [-592, 338], [-609, 343], [-618, 362], [-618, 382], [-608, 402], [-602, 420], [-590, 433], [-572, 437], [-553, 434], [-540, 422], [-535, 404], [-531, 380], [-515, 364], [-492, 364], [-474, 354]];
const CHANNEL = 8;

/* A low walled bed on top of paving, filled with bark. */
let beds = null; const raised = (x, z, w, d) => { beds = beds || SSM.build('flora-beds'); beds.rbox(x, 0, z, w, 0.42, d, 0.1, '#e9dcc3'); beds.box(x, 0.40, z, w - 0.44, 0.05, d - 0.44, '#5c4230', { ao: 1 }); SSM.solid.box(x, z, w, d, 0, 0.9, 'planter'); };
const planting = () => {
  const R = rng(4242), K = Q.foliage;
  const say = (n, x, z, o = {}) => plant(n, x, z, Object.assign({ ry: R() * TAU, s: 0.88 + R() * 0.26 }, o));

  /* 1. STREET PALMS, in rhythm. off = metres from the kerb. */
  const street = (id, fn, gap, off, from, to, skip = []) => { const r = L.roads.find(q => q.id === id), [a, b] = r.pts, alongX = a[1] === b[1]; let i = 0; for (let q = from; q <= to; q += gap, i++) for (const side of [-1, 1]) { const c = side * (r.w / 2 + off), x = alongX ? q : a[0] + c, z = alongX ? a[1] + c : q; if (skip.some(([s, f, t]) => (s === 0 || s === side) && q > f && q < t)) continue; if (!free(x, z, { road: off - 0.4, site: 1.4, lot: 1, tall: true })) continue; fn(x, z, side, i); } };
  street('semicolon', (x, z, s, i) => say('royal', x, z, { s: 0.98 + 0.12 * R(), ry: R() * TAU }), 15, KERB, -246, 492, [[1, -62, -38]]);
  street('prompt', (x, z, s, i) => say(x < -165 ? 'sabal' : i % 2 ? 'royal' : 'sabal', x, z, { s: x < -165 ? 0.95 + 0.3 * R() : 1 + 0.1 * R() }), 16, KERB, -545, 432, [[-1, -98, -12], [-1, 139, 171]]);
  street('iteration', (x, z, s, i) => say('coco', x, z, { s: 0.86 + 0.34 * R(), ry: (s > 0 ? PI : 0) + (i % 4 === 3 ? PI : 0) + (R() - 0.5) * 1.1 }), 15, KERB, -224, 226, []);
  street('citation', (x, z) => say(R() < 0.6 ? 'sabal' : 'royal', x, z, {}), 27, KERB, -540, 430, []);
  street('deadline', (x, z, s) => say('coco', x, z, { s: 0.95 + 0.25 * R(), ry: (R() - 0.5) * 1.6 }), 22, KERB, -222, 226, []);
  street('exception', (x, z) => say('sabal', x, z, {}), 30, KERB, -215, 220, [[1, -80, -40]]);
  street('legacy', (x, z) => say('sabal', x, z, {}), 34, KERB, -215, 220, []);
  street('merge', (x, z) => say('sabal', x, z, {}), 26, KERB, -112, 225, []);

  /* 2. KEYNOTE PLAZA: a double row of royals and beds all round the circle. */
  for (const [o, z] of [[11.2, 254], [11.2, 261.5], [19, 257], [19, 265]]) for (const s of [-1, 1]) if (!paved(345 + s * o, z)) say('royal', 345 + s * o, z, { s: 1.12 });
  for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, sx = Math.sin(a), cz = Math.cos(a), x = 345 + sx * 34, z = 292 + cz * 34; if (paved(x, z) || SSM.roadDist(x, z) < 4 || z > 318) continue; if (i % 4 === 0) say('royal', x, z, { s: 1.08 }); else say(i % 4 === 2 ? 'hibiscus' : 'bougain', x, z, { ry: a, s: 1 }); const q = 36.2; say(i % 2 ? 'croton' : 'muhly', 345 + sx * q, 292 + cz * q, {}); say('muhly', 345 + Math.sin(a + 0.08) * 32.4, 292 + Math.cos(a + 0.08) * 32.4, { s: 0.9 }); }
  /* raised beds along the front of the convention center */
  for (const s of [-1, 1]) { raised(345 + s * 47, 316.4, 38, 3.4); for (let x = 29.4; x < 65; x += 2.5) { const i = Math.round(x / 2.5), X = 345 + s * x; say(i % 4 === 0 ? 'hibiscus' : 'bougain', X, 317.0, { ry: 0, s: 0.92, y: 0.42 }); say(i % 2 ? 'croton' : 'muhly', X + 0.9, 315.4, { s: 0.85, y: 0.42 }); say('muhly', X - 0.4, 315.3, { s: 0.75, y: 0.42 }); } }

  /* 3. THE THEME PARK GATE: as much colour as the ground will hold. */
  for (const s of [-1, 1]) { for (let x = 27.8; x < 83; x += 2.2) { const i = Math.round(x / 2.2), X = 155 + s * x; if (X < 72 || X > 238 || paved(X, -19)) continue; say(i % 3 ? 'bougain' : 'hibiscus', X, -21.6, { ry: 0, s: 1.04 }); say(i % 2 ? 'croton' : 'hibiscus', X, -19.0, { s: 0.92 }); say('muhly', X + 0.7, -17.0, { s: 1 }); say(i % 2 ? 'muhly' : 'croton', X - 0.4, -15.7, { s: 0.8 }); if (i % 4 === 1) say(i % 8 === 1 ? 'royal' : 'coco', X, -19.9, { s: 1.12, ry: s > 0 ? 0.4 : PI - 0.4 }); } }

  /* 4. CAMPUS: live oaks, and THE oak, with clear ground beneath it. */
  const oaks = [[S.oak.x, S.oak.z]]; plant('theOak', S.oak.x, S.oak.z, { ry: 0.6 });
  for (let t = 0; t < 900 && oaks.length < 15; t++) { const a = R() * TAU, r = 24 + Math.sqrt(R()) * 74, x = -380 + Math.cos(a) * r, z = -240 + Math.sin(a) * r; if (!free(x, z, { road: 9, site: 7.5, lot: 7 }) || near(oaks, x, z, 19) || Math.hypot(x - S.oak.x, z - S.oak.z) < 27 || Math.abs(x + 380) < 7 || Math.abs(z + 240) < 6) continue; oaks.push([x, z]); say('oak', x, z, { s: 0.86 + R() * 0.3 }); }
  for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, x = -380 + Math.cos(a) * 130.5, z = -240 + Math.sin(a) * 130.5; if (free(x, z, { road: 3, site: 2, tall: true }) && Math.abs(a - 1.57) > 0.2 && Math.abs(a) > 0.2) say(i % 2 ? 'sabal' : 'royal', x, z, {}); }
  [['library', 0], ['union', 0], ['cs', 0], ['humanities', 0]].forEach(([id]) => { const s = S[id], c = Math.cos(s.ry), n = Math.sin(s.ry); for (const sd of [-1, 1]) for (let q = 5; q < s.w / 2 - 0.5; q += 2.1) { const lx = sd * q, lz = s.d / 2 + 1.5, x = s.x + lx * c + lz * n, z = s.z - lx * n + lz * c; say(id === 'library' ? 'hibiscus' : R() < 0.5 ? 'croton' : 'hibiscus', x, z, { s: 0.74, ry: s.ry }); } });
  const oakLawn = (cx, cz, r, n, gap, sites) => { for (let t = 0; t < n * 30 && n > 0; t++) { const a = R() * TAU, q = Math.sqrt(R()) * r, x = cx + Math.cos(a) * q, z = cz + Math.sin(a) * q; if (free(x, z, { road: 8, site: 7, lot: 7 }) && !near(oaks, x, z, gap)) { oaks.push([x, z]); say('oak', x, z, {}); n--; } } };
  oakLawn(-270, -70, 55, 5, 18); oakLawn(-500, -80, 50, 4, 18); oakLawn(-100, -110, 34, 3, 18); oakLawn(-260, 330, 60, 6, 17); oakLawn(150, 330, 60, 5, 18); oakLawn(-60, 215, 60, 3, 20);

  /* 5. THE ORANGE GROVE, in rows you can drive down. */
  const c = S.citrus; for (let z = c.z - c.d / 2 + 5; z <= c.z + c.d / 2 - 4; z += 7.6) for (let x = c.x - c.w / 2 + 4; x <= c.x + c.w / 2 - 3; x += 5.6) { const px = x + (R() - 0.5) * 0.5, pz = z + (R() - 0.5) * 0.4; if (SSM.inSite(px, pz, 3, ['citrus']) || SSM.roadDist(px, pz) < 3.5 || hidesBoard(px, pz)) continue; if (R() < 0.03) continue; say('orange', px, pz, { s: 0.9 + R() * 0.22 }); }

  /* 6. THE SWAMP: cypress in the water, palmetto and cabbage palms on the humps. */
  const way = []; for (let i = 0; i < F.airboatLoop.length; i++) { const a = F.airboatLoop[i], b = F.airboatLoop[(i + 1) % F.airboatLoop.length], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4); for (let k = 0; k < n; k++) way.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]); }
  const w = L.swamp, trees = []; for (let x = w.x0 - 170; x < w.x1 + 6; x += 9.5) for (let z = w.z0 - 8; z < w.z1 + 170; z += 9.5) { const px = x + (R() - 0.5) * 7.5, pz = z + (R() - 0.5) * 7.5, out = Math.max(0, w.x0 - px, pz - w.z1), y = L.baseY(px, pz); if (R() > (out > 0 ? 0.74 - out * 0.0025 : 0.72) || y < -2.2) continue; if (near(way, px, pz, CHANNEL) || SSM.inSite(px, pz, 6) || SSM.roadDist(px, pz) < 8) continue;
    if (y < 0.12) { say('cypress', px, pz, { s: 0.70 + R() * 0.50, y }); trees.push([px, pz]); } else if (R() < 0.5) say('sabal', px, pz, { s: 0.7 + R() * 0.5 }); }
  for (let i = 0; i < 420 * K; i++) { const x = lerp(w.x0 - 20, w.x1 + 10, R()), z = lerp(w.z0 - 12, w.z1 + 20, R()), y = L.baseY(x, z); if (near(way, x, z, CHANNEL - 2) || SSM.inSite(x, z, 1.5) || SSM.roadDist(x, z) < 3) continue; if (y > -0.1) say(R() < 0.75 ? 'palmetto' : 'muhly', x, z, { s: 0.9 + R() * 0.5 }); else if (y > -0.75) say('cattail', x, z, { y: Math.max(y, -0.6), s: 0.9 + R() * 0.3 }); else if (R() < 0.7) say('lily', x, z, { y: L.waterY, s: 0.9 + R() * 0.8 }); }

  /* 7. POND EDGES: reeds in clumps, pads on the still side. */
  for (const p of L.waters) { if (p.id === 'moat') continue; const n = Math.round(p.r * 3.4), town = p.id === 'lake', ph = R() * TAU; for (let i = 0; i < n; i++) { const a = i / n * TAU, dense = Math.sin(a * 3 + ph) + 0.4 * Math.sin(a * 7 + ph * 2); let d = p.r + 3; while (d > 2 && L.baseY(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d) > -0.38) d -= 0.4; const at = (q) => [p.x + Math.cos(a) * q, p.z + Math.sin(a) * q]; if (dense > (town ? 0.85 : 0.15)) { const [x, z] = at(d - R() * 1.0); if (!SSM.inSite(x, z, 1, [p.id, 'lake', 'pond'])) say('cattail', x, z, { s: 0.75 + R() * 0.35 }); } if (dense < -0.1 && R() < (town ? 0.35 : 0.55)) { const [x, z] = at(d - 1.7 - R() * Math.min(5, p.r * 0.35)); say('lily', x, z, { y: L.waterY, s: 0.8 + R() * 0.7 }); } if (!town && dense < 0.3 && R() < 0.12) { const [x, z] = at(d + 3); if (free(x, z, { road: 3, site: 1, skip: [p.id, 'estates'] })) say('palmetto', x, z, {}); } } }

  /* 8. THE BEACH. */
  for (let i = 0; i < 520 * K; i++) { const z = lerp(-400, 440, R()), x = lerp(500, 517, Math.pow(R(), 0.8)), n = SSM.noise2(x * 0.09 + 40, z * 0.07); if (n < 0.42 || SSM.inSite(x, z, 3) || SSM.roadDist(x, z) < 3 || inLot(x, z, 2) || Math.abs(z - 60) < 7) continue; say('oats', x, z, { s: 0.85 + R() * 0.4 }); }
  for (let z = -395; z < 440; z += 13) { const x = 492 + R() * 16, q = z + R() * 9; if (free(x, q, { road: 4, site: 4, lot: 3, tall: true })) say('coco', x, q, { s: 0.85 + R() * 0.35, ry: (R() - 0.5) * 1.8 }); if (R() < 0.6 && free(x - 5, q + 5, { road: 3, site: 3, lot: 2 })) say('palmetto', x - 5, q + 5, {}); }

  /* 9. RECURSION ESTATES: every garden is the same garden. */
  for (const l of L.lots) if (l.type === 'house') { const cs = Math.cos(l.ry), sn = Math.sin(l.ry), at = (lx, lz) => [l.x + lx * cs + lz * sn, l.z - lx * sn + lz * cs]; const [px, pz] = at(-7.4, 3.6); if (SSM.roadDist(px, pz) > 1.5 && L.baseY(px, pz) > -0.1) plant('sabal', px, pz, { ry: l.ry, s: 0.78 }); for (const q of [-4.4, -2.7]) { const [x, z] = at(q, 5.3); plant('hibiscus', x, z, { ry: l.ry, s: 0.62 }); } }
  /* Every other building gets something at its corners. */
  for (const l of L.lots) { if (l.type === 'house' || l.type === 'tower') continue; const cs = Math.cos(l.ry), sn = Math.sin(l.ry), at = (lx, lz) => [l.x + lx * cs + lz * sn, l.z - lx * sn + lz * cs]; for (const s of [-1, 1]) { const [x, z] = at(s * (l.w / 2 + 3.4), l.d / 2 - 2); if (free(x, z, { road: 3, site: 2, lot: 2.2, tall: true })) { say(l.zone === 'beach' ? 'coco' : R() < 0.5 ? 'sabal' : 'royal', x, z, { s: 0.8 + R() * 0.25 }); for (const [ox, oz] of [[1.5, 0.8], [-1.2, 1.5], [0.2, -1.8]]) if (free(x + ox, z + oz, { road: 2, site: 1, lot: 0.9 })) say(R() < 0.45 ? 'hibiscus' : R() < 0.5 ? 'croton' : 'muhly', x + ox, z + oz, { s: 0.8 }); } } for (let q = -l.w / 2 - 1; q < l.w / 2; q += 5.5) { const [x, z] = at(q + R() * 3, -l.d / 2 - 3.5 - R() * 3); if (R() < 0.5 && free(x, z, { road: 4, site: 3, lot: 1.5 })) say(R() < 0.3 ? 'sabal' : 'palmetto', x, z, {}); } }
  /* Downtown: a ring of royals around the lake walk. */
  for (let i = 0; i < 34; i++) { const a = i / 34 * TAU, x = 345 + Math.cos(a) * 55, z = -120 + Math.sin(a) * 55; if (free(x, z, { road: 3, site: 4, lot: 2.5, skip: ['lake'] }) && Math.abs(a - 1.57) > 0.22) { say('royal', x, z, { s: 1.02 }); if (i % 2) say('muhly', x + 1.3, z + 1.1, {}); } }

  /* 10. THE WILD PARTS: pine flatwoods, oak hammocks and open prairie inside
     the map, then solid pine woods beyond it, so the world has an edge. */
  const B = L.bounds, step = 12.5 / Math.sqrt(clamp(K, 0.5, 1)); const wild = (x, z) => (x < -164 && z > 262) || (x > 44 && z > 262 && x < 270) || z < -264 || (z < -14 && x < -168) || x < -574 || (z > 262 && x < 60);
  for (let x = B.x0; x < 496; x += step) for (let z = B.z0; z < B.z1; z += step) { const px = x + (R() - 0.5) * step * 0.9, pz = z + (R() - 0.5) * step * 0.9; if (!wild(px, pz) || Math.hypot(px + 380, pz + 240) < 132 || (px < w.x1 + 8 && pz > w.z0 - 12)) continue; if (!free(px, pz, { road: 9, site: 9, lot: 9, tall: true })) continue; const n = SSM.noise2(px * 0.017 + 3, pz * 0.017 + 8), edge = Math.min(px - B.x0, pz - B.z0, B.z1 - pz), m = n + 0.35 * smooth(1 - edge / 70); if (m > 0.52) say('pine', px, pz, { s: 0.66 + R() * 0.55, sy: 0.9 + R() * 0.28 }); else if (m < 0.27 && R() < 0.5) say('sabal', px, pz, { s: 0.7 + R() * 0.5 }); if (R() < (m > 0.45 ? 0.62 : 0.12) * K) say('palmetto', px + 3 + R() * 3, pz + R() * 4, { s: 0.9 + R() * 0.6 }); if (m > 0.52 && R() < 0.35 * K) say('palmetto', px - 2.5 - R() * 3, pz - R() * 4, { s: 0.9 + R() * 0.6 }); }
  for (let ring = 0; ring < 5; ring++) { const o = [6, 20, 40, 72, 120][ring], g = [11, 13, 17, 23, 32][ring]; const put = (x, z) => { const px = x + (R() - 0.5) * g * 1.7, pz = z + (R() - 0.5) * g * 1.5; if (px > 500 || (px < w.x1 + 6 && pz > w.z0 - 10)) return; say('pine', px, pz, { s: 0.72 + R() * 0.62 + ring * 0.06, sy: 0.86 + R() * 0.34, solid: ring < 2 }); if (ring < 2 && R() < 0.5 * K) say('palmetto', px + 4, pz + 3, { s: 1.2 }); }; for (let x = B.x0 - o; x < 500; x += g) { put(x, B.z0 - o); put(x, B.z1 + o); } for (let z = B.z0 - o; z < B.z1 + o; z += g) put(B.x0 - o, z); }

  /* 11. GRASS along the verges, thickest where nobody mows. */
  const verge = (x, z, o) => { if (!free(x, z, o)) return; const n = 1 + Math.floor(R() * 3.4); for (let i = 0; i < n; i++) say('grass', x + (i ? (R() - 0.5) * 1.3 : 0), z + (i ? (R() - 0.5) * 1.3 : 0), { s: (0.6 + R() * 0.85) * (i ? 0.8 : 1) }); };
  for (const r of L.roads) { if (r.deck) continue; const P = r.pts, n = r.closed ? P.length : P.length - 1; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % P.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len; for (let q = 0; q < len; q += 2.3 / K) for (const s of [-1, 1]) { const o = r.w / 2 + VERGE + Math.pow(R(), 1.5) * 5; verge(a[0] + dx * (q + R()) - dz * s * o, a[1] + dz * (q + R()) + dx * s * o, { road: VERGE - 0.2, site: 0.6, lot: 1.2 }); } } }
  if (beds) beds.done();
  items.forEach((it) => { if (!['pine', 'sabal', 'cypress', 'orange', 'oak'].includes(it.K.name) || R() > 0.55 * K) return; const a = R() * TAU, d = it.K.solid * it.s + 0.3 + R() * 1.6, x = it.x + Math.cos(a) * d, z = it.z + Math.sin(a) * d; if (Math.abs(x) < 1000 && SSM.roadDist(x, z) > VERGE && L.baseY(x, z) > -0.2 && x > B.x0 && z > B.z0 && z < B.z1) say('grass', x, z, { s: 0.8 + R() * 0.9 }); });
};
/* 12. THE GARDEN'S SURROUNDINGS. All of the above was dealt out as if there were no garden. Now take out what stands on its land, lane
   and lake, set the rest down on the new slopes, and plant a loose wood on either side, reeds, and a dark line of trees over the water. */
const PATH = [[194.5, 295], [201, 291.6], [208, 286.6], [217, 283], [238, 281.2], [258, 283.4], [283, 283]];   /* the trodden way to the plaza, as painted in ground.js */
const offPath = (x, z) => { let m = 1e9; for (let i = 1; i < PATH.length; i++) { const [a, b] = PATH[i - 1], [c, d] = PATH[i], t = clamp(((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2)); m = Math.min(m, Math.hypot(x - a - (c - a) * t, z - b - (d - b) * t)); } return m; };
const aroundGarden = () => {
  const N = L.garden, R = rng(1605), K = Q.foliage, say = (n, x, z, o = {}) => plant(n, x, z, Object.assign({ ry: R() * TAU, s: 0.88 + R() * 0.26 }, o));
  const onLot = (x, z, pad) => { if (N.inLot(x, z)) return true; for (let a = 0; a < 8; a++) if (N.inLot(x + Math.cos(a * PI / 4) * pad, z + Math.sin(a * PI / 4) * pad)) return true; return false; };
  /* `wide` is how far the crown must stay from the tarmac, the garden and the water */ const clear = (x, z, wide) => !(wide >= 5 && Math.hypot(x - 130.2, z - 308.5) < 11 + wide /* no great oak over the turning place at the end of the street */) && SSM.roadDist(x, z, false) > wide && offPath(x, z) > 1.2 + wide * 0.4 && !onLot(x, z, wide * 0.8) && L.baseY(x, z) > -0.12 && !(Math.abs(x - 160) < 5.5 + wide && z < 300);
  const WIDE = { pine: 2.8, oak: 8, woodoak: 5, thicket: 2.2, sabal: 2.8, royal: 3, palmetto: 1.8, hibiscus: 1.4, croton: 1, muhly: 0.9, grass: 0.15 };
  for (let i = 0, n = items.length; i < n; i++) { const it = items[i]; if (!it.on) continue; const { x, z } = it, w = WIDE[it.K.name] || 2; if (x > 219 && x < 284 && z > 276 && z < 290 && offPath(x, z) < 1 + w * 0.3) { it.on = false; if (it.solid) it.solid.on = false; continue; } const y = N.height(x, z); if (y == null && !(z > 246 && Math.abs(x - 160) < 7)) continue;
    if (clear(x, z, w) && !SSM.isWater(x, z) && Math.abs(y - it.y) < 0.01) continue; it.on = false; if (it.solid) it.solid.on = false; if (!clear(x, z, w)) continue; const k = items.length; plant(it.K.name, x, z, { s: it.s }); pool.copyWithin(k * 16, i * 16, i * 16 + 16); pool[k * 16 + 13] = y; }
  const trees = items.filter(i => i.on && i.K.solid && i.x > 90 && i.x < 230 && i.z > 255 && i.z < 465).map(i => [i.x, i.z]);
  const sow = (name, n, x0, x1, z0, z1, gap, o = () => ({})) => { for (let t = 0; t < n * 14 && n > 0; t++) { const x = R.range(x0, x1), z = R.range(z0, z1); if (!clear(x, z, WIDE[name] || 2) || inLot(x, z, 3) || paved(x, z) || SSM.inSite(x, z, 3, ['garden']) || gap && (near(trees, x, z, gap) || z > 362 && z < 434 && x > 128 && x < 184 /* the garden keeps its view of the water */)) continue; if (gap) trees.push([x, z]); say(name, x, z, o()); n--; } };
  const pine = () => ({ s: 0.62 + R() * 0.5, sy: 0.92 + R() * 0.3 }), low = () => ({ s: 0.8 + R() * 0.7 });
  /* the west side, toward the landfill, and the east side, toward the convention center: loose enough to see both between the trunks */
  for (const x of [118, 190]) sow('oak', 1, x - 9, x + 9, 443, 453, 3.4, () => ({ s: 0.6 + R() * 0.22 }));
  const old = () => ({ s: 0.82 + R() * 0.34, sy: 0.9 + R() * 0.24 }); sow('woodoak', 5, 121, 137, 322, 364, 7, old); sow('woodoak', 5, 98, 122, 300, 366, 8, old); sow('woodoak', 5, 183, 198, 306, 366, 7, old); sow('woodoak', 4, 198, 220, 300, 366, 8, old);
  /* two or three on the near side of the street, off to either hand, so that you arrive between them */ sow('woodoak', 2, 128, 143, 288, 304, 9, old); sow('woodoak', 2, 179, 190, 276, 288, 9, old);
  sow('pine', 17, 97, 134, 290, 374, 5.2, pine); sow('pine', 14, 185, 224, 296, 374, 5.6, pine); sow('sabal', 4, 98, 134, 286, 372, 6, () => ({ s: 0.6 + R() * 0.35 })); sow('sabal', 4, 184, 222, 292, 372, 6, () => ({ s: 0.6 + R() * 0.35 }));
  sow('palmetto', Math.round(34 * K), 97, 135, 284, 376, 0, low); sow('palmetto', Math.round(30 * K), 184, 224, 292, 376, 0, low);
  /* thickets under the trees, in drifts with gaps between them: a wood you can look through and walk through, not a hedge */
  const drift = (n, x0, x1, z0, z1) => { for (let t = 0; t < n * 30 && n > 0; t++) { const x = R.range(x0, x1), z = R.range(z0, z1); if (SSM.noise2(x * 0.09 + 3, z * 0.09 + 8) < 0.5 || !clear(x, z, 2.2) || inLot(x, z, 3) || paved(x, z) || SSM.inSite(x, z, 3, ['garden']) || near(shrubs, x, z, 2.1)) continue; shrubs.push([x, z]); say('thicket', x, z, { s: 0.75 + R() * 0.6, sy: 0.85 + R() * 0.4 }); n--; } }, shrubs = [];
  drift(Math.round(34 * K), 118, 138, 322, 368); drift(Math.round(20 * K), 98, 120, 296, 366); drift(Math.round(34 * K), 182, 201, 304, 368); drift(Math.round(16 * K), 200, 222, 298, 366);
  /* round the ends of the lake, and thick along the far bank */
  sow('pine', 7, 96, 107, 376, 432, 5, pine); sow('pine', 7, 213, 224, 376, 432, 5, pine); sow('pine', 30, 98, 222, 436, 454, 3.6, () => ({ s: 0.74 + R() * 0.5, sy: 0.9 + R() * 0.3 })); sow('sabal', 6, 100, 220, 436, 452, 5, () => ({ s: 0.55 + R() * 0.35 })); sow('palmetto', Math.round(60 * K), 98, 222, 435, 453, 0, () => ({ s: 1 + R() * 0.7 }));
  /* the edge of the water: reeds in clumps, long grass between them, none in front of the garden's own dock */
  const W = N.lake, at = (i) => W[(i + W.length) % W.length]; for (let i = 0; i < W.length; i++) { const [x, z] = at(i), a = at(i - 2), b = at(i + 2), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l, out = L.baseY(x + nx * 2, z + nz * 2) > L.baseY(x - nx * 2, z - nz * 2) ? 1 : -1, thick = SSM.noise2(x * 0.11 + 5, z * 0.13 + 2), own = x > 140 && x < 184 && z < 385;
    if (own && (x > 141 && x < 160 || thick < 0.55)) continue; const go = (d, name, o) => { const px = x + nx * out * d, pz = z + nz * out * d; if (SSM.g && offPath(px, pz) > 2) say(name, px, pz, o); };
    if (thick > 0.44) for (let k = 0; k < (own ? 1 : 2); k++) if (R() < 0.42 * Math.max(K, 0.6)) go(-0.15 - R() * 1.1, 'cattail', { s: 0.62 + R() * 0.4 }); if (!own && R() < 0.42 * K) go(0.7 + R() * 1.4, 'muhly', { s: 0.6 + R() * 0.4 }); if (!own && thick < 0.4 && R() < 0.2 * K) go(1.8 + R() * 2, 'palmetto', { s: 0.7 + R() * 0.4 }); for (let k = 0; k < 2; k++) if (R() < K) go(0.15 + R() * 1.6, 'grass', { s: 0.8 + R() * 0.9 }); }
  /* tufts along the lane, where nobody mows */
  for (const r of L.lanes) for (let i = 1; i < r.pts.length; i++) { const [a, b] = r.pts[i - 1], [c, d] = r.pts[i], l = Math.hypot(c - a, d - b); for (let q = R() * 0.6; q < l; q += 0.9 / K) for (const sd of [-1, 1]) { const o = r.w / 2 + 0.25 + Math.pow(R(), 1.6) * 3.4, x = a + (c - a) * q / l - (d - b) / l * sd * o, z = b + (d - b) * q / l + (c - a) / l * sd * o; if (z > 252 && clear(x, z, 0.15) && !paved(x, z)) say('grass', x, z, { s: 0.55 + R() * 0.8 }); } }
};
/* Metres from the kerb to a street palm, and to the first tuft of grass. */
const KERB = 3.5, VERGE = 3.1;

/* ---------- animals ----------
   Each animal is a handful of parts on joints. All the necks in the county are
   one draw, all the shins another, and so on. Parts near the camera only. */
const parts = []; const REACH = 170;
const partSet = (name, geo, mat, max, cast = true) => { const me = new T.InstancedMesh(geo, mat, max); me.name = 'fauna:' + name; me.instanceMatrix.setUsage(T.DynamicDrawUsage); me.frustumCulled = false; me.castShadow = cast; me.receiveShadow = false; me.count = 0; me.visible = false; me.max = max; me.n = 0; SSM.actors.add(me); parts.push(me); return me; };
const put = (me, m, color) => { if (me.n >= me.max) return; if (color) me.setColorAt(me.n, color); me.setMatrixAt(me.n++, m); };
/* child = parent x (move, then turn). Order YXZ like everything else here. */
const joint = (out, parent, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => out.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(s, s, s)).premultiply(parent);
const M = Array.from({ length: 8 }, () => new T.Matrix4());
/* Shapes are modelled with the shared Builder, then taken as plain geometry. */
const model = (fn, mat = 'matte') => { const b = SSM.build('fauna'); fn(b); return b.geometries()[mat]; };
const bothSides = (g) => { const i = Array.from(g.index.array), n = i.length; for (let k = 0; k < n; k += 3) i.push(i[k], i[k + 2], i[k + 1]); g.setIndex(i); return g; };
let P = {}; const birds = [], AO1 = { ao: 1 };
const buildAnimals = () => {
  const o = (x) => Object.assign({ ao: 1 }, x), grey = '#a9a69f', greyL = '#cfccc4', greyD = '#7d7a75', rust = '#a5764f';
  /* SANDHILL CRANE: origin at the hips, facing +z */
  P.body = partSet('crane-body', model(b => { b.sphere(0, 0.06, 0.06, 0.2, grey, o({ sx: 0.82, sy: 0.86, sz: 1.75, rx: 0.12, top: greyL, seg: 14 })); b.sphere(0, 0.10, 0.34, 0.12, greyL, o({ sx: 0.8, sy: 1.0, sz: 1.1, rx: -0.7, seg: 10 })); for (let i = 0; i < 9; i++) b.cone((i % 3 - 1) * 0.055, 0.10 - Math.floor(i / 3) * 0.05, -0.22 - Math.floor(i / 3) * 0.03, 0.062, 0.34, i % 2 ? rust : greyD, o({ rx: -2.15 - i * 0.035, rz: (i % 3 - 1) * 0.16, seg: 6 })); for (const s of [-1, 1]) b.sphere(s * 0.13, 0.08, 0.0, 0.16, greyD, o({ sx: 0.35, sy: 0.72, sz: 1.75, rx: 0.16, top: grey, seg: 10 })); }), SSM.mats.matte, 24);
  P.neck = partSet('crane-neck', model(b => { b.cyl(0, 0, 0, 0.045, 0.085, 0.36, greyL, o({ seg: 8, top: grey })); b.sphere(0, 0.36, 0, 0.046, grey, o({ seg: 8 })); }), SSM.mats.matte, 24);
  P.head = partSet('crane-head', model(b => { b.cyl(0, 0, 0, 0.036, 0.045, 0.30, grey, o({ seg: 8, top: greyL })); b.sphere(0, 0.33, 0.02, 0.062, greyL, o({ sz: 1.35, seg: 10 })); b.sphere(0, 0.362, 0.035, 0.052, '#d8202c', o({ sz: 1.35, sy: 0.75, seg: 10 })); b.cone(0, 0.325, 0.07, 0.026, 0.24, '#4b4640', o({ rx: PI / 2 + 0.12, seg: 6 })); for (const s of [-1, 1]) b.sphere(s * 0.05, 0.345, 0.055, 0.013, '#ffb020', o({ seg: 6 })); }), SSM.mats.matte, 24);
  P.thigh = partSet('bird-thigh', model(b => { b.cyl(0, -0.42, 0, 0.055, 0.017, 0.42, '#8d8a84', o({ seg: 7, top: '#d8d5cd' })); b.sphere(0, -0.42, 0, 0.024, '#6f6c68', o({ seg: 6 })); }), SSM.mats.matte, 80);
  P.shin = partSet('bird-shin', model(b => { b.cyl(0, -0.46, 0, 0.015, 0.013, 0.46, '#77746f', o({ seg: 6 })); for (const a of [-0.5, 0, 0.5]) b.cone(0, -0.455, 0, 0.013, 0.13, '#6a6762', o({ rx: PI / 2, ry: a, seg: 5 })); b.cone(0, -0.455, 0, 0.012, 0.05, '#6a6762', o({ rx: -PI / 2, seg: 5 })); }), SSM.mats.matte, 80);
  P.wing = partSet('crane-wing', bothSides(model(b => { for (let i = 0; i < 7; i++) b.box(0.16 + i * 0.155, -0.01, -0.12 - (i > 3 ? 0.05 : 0) + i * 0.012, 0.17, 0.012, 0.44 - i * 0.035, i > 4 ? '#5f5c58' : grey, o({ top: greyL, rz: 0.02 * i, ry: -0.10 * Math.max(0, i - 3) })); })), SSM.mats.matte, 48);
  /* WHITE IBIS: small, white, and always looking for something it dropped */
  P.ibis = partSet('ibis-body', model(b => { b.sphere(0, 0.03, 0, 0.17, '#f4f1ea', o({ sx: 0.8, sy: 0.85, sz: 1.65, rx: 0.14, top: '#ffffff', seg: 12 })); b.cone(0, 0.0, -0.2, 0.08, 0.2, '#ece8df', o({ rx: -1.9, seg: 7 })); b.box(0, 0.0, -0.33, 0.10, 0.02, 0.10, '#25262b', o({ rx: 0.3 })); }), SSM.mats.matte, 24);
  P.ibisHead = partSet('ibis-head', model(b => { b.cyl(0, 0, 0, 0.032, 0.055, 0.26, '#ffffff', o({ seg: 8 })); b.sphere(0, 0.28, 0.015, 0.052, '#ffffff', o({ sz: 1.2, seg: 8 })); b.tube([[0, 0.285, 0.05], [0, 0.275, 0.13], [0, 0.23, 0.20], [0, 0.155, 0.235]], 0.013, '#ff6f3a', o({ steps: 6, seg: 5 })); for (const s of [-1, 1]) b.sphere(s * 0.042, 0.29, 0.045, 0.011, '#2b6fb0', o({ seg: 5 })); }), SSM.mats.matte, 24);
  /* ALLIGATOR: facing +z, belly at zero */
  const gD = '#3b4a33', gM = '#5b6d45', gL = '#7f8f58', belly = '#c9c39a';
  P.gator = partSet('gator-body', model(b => { b.sphere(0, 0.27, 0, 0.42, gD, o({ sx: 0.98, sy: 0.62, sz: 2.05, top: gM, seg: 14 })); b.sphere(0, 0.20, 0.05, 0.38, belly, o({ sx: 0.9, sy: 0.5, sz: 1.95, seg: 9 })); b.sphere(0, 0.28, 0.80, 0.28, gD, o({ sx: 0.95, sy: 0.72, sz: 1.2, top: gM, seg: 12 })); for (let r = -2; r <= 2; r++) for (let i = 0; i < 9; i++) { const z = -0.72 + i * 0.18, w = Math.sqrt(Math.max(0, 1 - Math.pow(z / 0.88, 2))); b.cone(r * 0.125 * w, 0.27 + 0.235 * w * (1 - Math.abs(r) * 0.11), z, 0.055, 0.085, gL, o({ rx: -0.35, seg: 4, top: '#8a9464' })); }
    for (const s of [-1, 1]) for (const z of [0.52, -0.52]) { b.tube([[s * 0.30, 0.26, z], [s * 0.52, 0.24, z - 0.05], [s * 0.60, 0.06, z + 0.05]], 0.075, gM, o({ steps: 5, seg: 7 })); b.sphere(s * 0.62, 0.05, z + 0.13, 0.09, gD, o({ sy: 0.45, sz: 1.5, seg: 8 })); } }), SSM.mats.gloss, 14);
  P.gatorHead = partSet('gator-head', model(b => { b.sphere(0, 0.10, 0.10, 0.23, gD, o({ sx: 1, sy: 0.55, sz: 1.2, top: gM, seg: 11 })); b.sphere(0, 0.065, 0.46, 0.16, gD, o({ sx: 0.98, sy: 0.42, sz: 2.4, top: gM, seg: 11 })); b.sphere(0, 0.10, 0.80, 0.085, gM, o({ sx: 1.2, sy: 0.6, seg: 10 })); for (const s of [-1, 1]) { b.sphere(s * 0.11, 0.21, 0.17, 0.07, gM, o({ seg: 10 })); b.sphere(s * 0.135, 0.225, 0.205, 0.042, '#f2c230', o({ seg: 8 })); b.sphere(s * 0.15, 0.228, 0.232, 0.02, '#111111', o({ sx: 0.6, sy: 1.5, seg: 6 })); b.sphere(s * 0.045, 0.145, 0.83, 0.02, '#14170f', o({ seg: 6 })); for (let i = 0; i < 6; i++) b.cone(s * (0.152 - i * 0.008), 0.055, 0.26 + i * 0.098, 0.014, 0.055, '#fff7e0', o({ rx: PI, seg: 4 })); } }), SSM.mats.gloss, 14);
  P.gatorJaw = partSet('gator-jaw', model(b => { b.sphere(0, 0.0, 0.40, 0.15, belly, o({ sx: 1, sy: 0.32, sz: 2.7, top: '#d98f86', seg: 12 })); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) b.cone(s * (0.128 - i * 0.008), 0.02, 0.30 + i * 0.1, 0.012, 0.05, '#fff7e0', o({ seg: 4 })); }), SSM.mats.gloss, 14);
  P.gatorTail = partSet('gator-tail', model(b => { b.cyl(0, 0, 0, 0.72, 1, 1, gD, o({ rx: -PI / 2, seg: 9, top: gM, sx: 0.92 })); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) b.cone(s * 0.32, 0.72 - i * 0.06, -0.12 - i * 0.24, 0.2, 0.42, gL, o({ seg: 4 })); }), SSM.mats.gloss, 60);
  /* EIGHT BUTTERFLIES: two layers of wing, so each one has two colours of its own */
  const round = (pts) => { const c = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(p[0], 0, p[1])), true, 'catmullrom', 0.5), out = []; for (let i = 0; i < 26; i++) { const v = c.getPoint(i / 26); out.push([v.x, v.z]); } return out; };
  const upper = [[0.0, 0.03], [0.12, 0.22], [0.30, 0.36], [0.46, 0.37], [0.51, 0.25], [0.42, 0.08], [0.22, -0.01]], lower = [[0.0, -0.01], [0.20, 0.0], [0.36, -0.08], [0.38, -0.22], [0.28, -0.31], [0.21, -0.45], [0.16, -0.32], [0.06, -0.20]], shrink = (pts, k, cx, cz) => pts.map(p => [lerp(cx, p[0], k), lerp(cz, p[1], k)]);
  const wing = (k) => model(b => { const sheet = (pts, y) => b.slab(0, y, 0, round(pts), 0.003, '#ffffff', o()); if (k === 0) { sheet(upper, 0); sheet(lower, -0.001); for (const y of [0.005, -0.008]) for (const [x, z, r] of [[0.455, 0.325, 0.018], [0.475, 0.265, 0.016], [0.452, 0.200, 0.014], [0.415, 0.145, 0.012], [0.345, -0.20, 0.018], [0.350, -0.135, 0.015], [0.300, -0.265, 0.015], [0.222, -0.385, 0.014]]) b.cyl(x, y, z, r, r, 0.003, '#ffffff', o({ seg: 8, lum: 5 })); }
    else for (const y of [0.0045, -0.0065]) { sheet(shrink(upper, 0.70, 0.27, 0.17), y); sheet(shrink(lower, 0.62, 0.21, -0.15), y); } }, 'matte');
  P.wingA = partSet('butterfly-edge', bothSides(wing(0)), SSM.mats.lamp, 16, false); P.wingB = partSet('butterfly-glow', bothSides(wing(1)), SSM.mats.lamp, 16, false);
  P.bug = partSet('butterfly-body', model(b => { b.sphere(0, 0, 0, 0.028, '#2a2233', o({ sz: 5.2, seg: 8 })); b.sphere(0, 0.012, 0.15, 0.034, '#2a2233', o({ seg: 8 })); for (const s of [-1, 1]) b.tube([[0, 0.02, 0.17], [s * 0.05, 0.07, 0.24], [s * 0.09, 0.09, 0.31]], 0.004, '#2a2233', o({ steps: 4, seg: 4 })); }), SSM.mats.matte, 8, false);
  /* LOVEBUGS: always in pairs, always in the way */
  P.love = partSet('lovebugs', (model(b => { for (const s of [-1, 1]) { b.cone(0, 0, s * 0.046, 0.012, 0.05, '#141317', o({ rx: -s * PI / 2, seg: 5 })); b.cone(0, 0.001, s * 0.034, 0.0105, 0.024, '#e0431f', o({ rx: s * PI / 2, seg: 5 })); b.box(0, 0.010, s * 0.016, 0.062, 0.001, 0.022, '#5c5a63', o()); } })), SSM.mats.matte, 260, false);

  /* who lives where: cranes in pairs on lawns, one pair on the campus road */
  const R = rng(777); const pair = (x, z, r, road, chick) => { const g = { x, z, r }; for (let i = 0; i < (chick ? 3 : 2); i++) birds.push({ type: 'crane', home: g, x: x + i * 1.4, z: z + i * 0.9, y: 0, ry: R() * TAU, tx: x, tz: z, state: 'look', t: R() * 3, ph: R() * 6, sp: 0, neck: 0, wing: 0, s: chick && i === 2 ? 0.55 : 1.0 + R() * 0.08, chick: chick && i === 2, road, lead: i ? birds[birds.length - i] : null, R: rng(R.int(1, 99999)) }); };
  pair(-380, -196, 17); pair(-352, -128, 12, [[-364, -141], [-346, -114]]); pair(-270, -66, 26, null, true); pair(-318, 138, 9); pair(-88, 104, 11); pair(150, 262, 9); pair(392, 268, 8); pair(-20, -120, 20);
  const flock = (x, z, r, n) => { const g = { x, z, r }; for (let i = 0; i < n; i++) birds.push({ type: 'ibis', home: g, x: x + (R() - 0.5) * r, z: z + (R() - 0.5) * r, y: 0, ry: R() * TAU, tx: x, tz: z, state: 'look', t: R() * 3, ph: R() * 6, sp: 0, neck: 0, wing: 0, s: 0.92 + R() * 0.16, R: rng(R.int(1, 99999)) }); };
  flock(-398, -258, 10, 5); flock(325, -176, 9, 5); flock(-292, 188, 8, 4); flock(486, 32, 9, 4);
  birds.forEach(b => (b.type === 'crane' ? F.cranes : F.ibis).push(b));

  /* gators: find the nearest bank to each spot and lie on it, nose to the water */
  [[-452, 306], [-488, 312], [-500, 340], [-425, 345], [-560, 372], [-520, 372], [-488, 190], [-256, 204], [-392, -252], [16, 176]].forEach(([sx, sz], i) => { let best = null, bd = 1e9; for (let dx = -14; dx <= 14; dx += 1) for (let dz = -14; dz <= 14; dz += 1) { const x = sx + dx, z = sz + dz, y = L.baseY(x, z); if (y < -0.12 || y > 0.12 || SSM.inSite(x, z, 1.5, ['pond', 'estates'])) continue; const d = Math.hypot(dx, dz); if (d >= bd) continue; let low = 0, dir = 0; for (let a = 0; a < TAU; a += 0.4) { const q = L.baseY(x + Math.sin(a) * 7, z + Math.cos(a) * 7); if (q < low) { low = q; dir = a; } } if (low < -0.75) { bd = d; best = { x, z, ry: dir + (i % 2 ? 0.35 : -0.35) }; } }
    if (best) { const wx = best.x + Math.sin(best.ry) * 7.5, wz = best.z + Math.cos(best.ry) * 7.5; for (let q = -0.3; q <= 1.2; q += 0.25) F.clear(lerp(best.x, wx, q), lerp(best.z, wz, q), 2.6); F.gators.push({ x: best.x, z: best.z, y: 0, ry: best.ry, bx: best.x, bz: best.z, wx, wz, k: 0, want: 0, calm: 0, yaw: 0, jaw: 0, t: i * 1.7, s: 0.95 + (i % 3) * 0.22, i }); } });

  const wings = [['#ff7a1a', '#ffd23f'], ['#1fd6ff', '#0a6bff'], ['#ff3f8e', '#ffc2dd'], ['#b6ff3c', '#1fb862'], ['#a56bff', '#ffd9ff'], ['#ff4b3a', '#ffe9b0'], ['#ffe23a', '#ff8a00'], ['#ffffff', '#3ff0d0']];
  L.butterflies.forEach((p, i) => { const b = F.butterflies[i]; b.cA = new T.Color(wings[i][0]); b.cB = new T.Color(wings[i][1]); b.y0 = Math.max(SSM.groundY(p.x, p.z, 99), L.waterY); b.y = b.y0 + 1.9; });
};
/* Positions exist before anything is built, so other files can point at them. */
L.butterflies.forEach((p, i) => F.butterflies.push({ x: p.x, y: 1.9, z: p.z, i, ry: 0 }));

/* ---------- animal behaviour ---------- */
const legIbis = new T.Color('#ffa184'), legGrey = new T.Color('#ffffff'), chickC = new T.Color('#e0a874'), whiteC = new T.Color('#ffffff');
const birdThink = (b, dt, t, fx, fz, fs) => {
  const crane = b.type === 'crane', R = b.R; b.t -= dt; const dx = b.x - fx, dz = b.z - fz, fd = Math.hypot(dx, dz);
  /* Something big and quick is close: up, out of the way, and land offended. */
  if (b.state !== 'hop' && fd < (fs > 5 ? 9 : 2.2)) { b.state = 'hop'; b.t = b.T = 1.15; let ax = dx / (fd || 1), az = dz / (fd || 1); const px = b.x + ax * 7, pz = b.z + az * 7; if (SSM.isWater(px, pz)) { ax = -az; az = dx / (fd || 1); } b.vx = ax * 5.4; b.vz = az * 5.4; b.ry = Math.atan2(ax, az); }
  if (b.state === 'hop') { const k = 1 - Math.max(0, b.t) / b.T; b.x += b.vx * dt; b.z += b.vz * dt; b.air = Math.sin(clamp(k) * PI) * 1.9; b.wing = SSM.damp(b.wing, 1, 14, dt); b.neck = 0; if (b.t <= 0) { b.state = 'look'; b.t = 2 + R() * 2; b.air = 0; } }
  else { b.wing = SSM.damp(b.wing, b.state === 'dance' ? 0.85 : 0, 6, dt); b.air = b.state === 'dance' ? Math.abs(Math.sin((b.T - b.t) * 3.6 + b.ph)) * 0.55 : 0;
    if (b.t <= 0) { const q = R(); if (b.state === 'walk' || q < 0.3) { b.state = q < 0.55 ? 'peck' : crane && q > 0.93 ? 'dance' : 'look'; b.t = b.T = b.state === 'dance' ? 4 : 1.6 + R() * 3; } else { b.state = 'walk'; b.t = 12; let g = b.home; if (b.road) { b.leg = !b.leg; const e = b.road[b.leg ? 1 : 0]; b.tx = e[0] + (R() - 0.5) * 5; b.tz = e[1] + (R() - 0.5) * 5; } else if (b.lead) { b.tx = b.lead.tx + (R() - 0.5) * 3 + 1.4; b.tz = b.lead.tz + (R() - 0.5) * 3 + 1; } else for (let i = 0; i < 8; i++) { const a = R() * TAU, r = Math.sqrt(R()) * g.r; b.tx = g.x + Math.cos(a) * r; b.tz = g.z + Math.sin(a) * r; if (!SSM.isWater(b.tx, b.tz) && SSM.roadDist(b.tx, b.tz) > 1) break; } } }
    if (b.state === 'walk') { const ex = b.tx - b.x, ez = b.tz - b.z, d = Math.hypot(ex, ez); if (d < 0.5) { b.t = 0; b.sp = 0; } else { b.ry = SSM.dampAngle(b.ry, Math.atan2(ex, ez), 2.4, dt); b.sp = SSM.damp(b.sp, crane ? 0.85 : 0.6, 3, dt); const nx = b.x + Math.sin(b.ry) * b.sp * dt, nz = b.z + Math.cos(b.ry) * b.sp * dt, hit = SSM.solid.resolve(nx, b.y, nz, 0.3, 1); if (SSM.isWater(hit.x, hit.z) && !crane) b.t = 0; else { b.x = hit.x; b.z = hit.z; } } } else b.sp = SSM.damp(b.sp, 0, 8, dt); }
  b.ph += b.sp * dt * 4.4 / b.s; b.neck = SSM.damp(b.neck, b.state === 'peck' ? 1 : b.state === 'dance' ? 0.5 + 0.5 * Math.sin(b.t * 5) : 0, 4, dt);
  b.y = Math.max(SSM.groundY(b.x, b.z, 0), L.waterY - 0.25) + (b.air || 0);
};
const drawBird = (b, t) => {
  const crane = b.type === 'crane', s = b.s * (crane ? 1.12 : 0.92), k = clamp(b.sp / 0.6), leg = crane ? 1 : 0.52, hip = 0.86 * leg + (crane ? 0 : 0.03), bob = Math.abs(Math.sin(b.ph)) * 0.025 * k, col = b.chick ? chickC : crane ? null : null;
  _m.compose(_v.set(b.x, b.y, b.z), _q.setFromEuler(_e.set(0, b.ry, 0)), _s.set(s, s, s)); const base = M[0]; joint(base, _m, 0, hip - bob, 0, b.neck * 0.16, 0, Math.sin(b.ph) * 0.03 * k); const c = b.chick ? chickC : whiteC;
  if (crane) { put(P.body, base, c); const p = b.state === 'peck' ? 0.10 * Math.max(0, Math.sin(t * 7 + b.ph)) : 0, thrust = Math.sin(b.ph * 2) * 0.10 * k; joint(M[1], base, 0, 0.16, 0.38, 0.32 + b.neck * 1.95 + thrust + p, b.state === 'look' ? Math.sin(t * 0.7 + b.ph) * 0.25 : 0, 0); put(P.neck, M[1], c); joint(M[2], M[1], 0, 0.36, 0, -0.38 + b.neck * 0.32 - thrust * 2 + p, b.state === 'look' ? Math.sin(t * 0.9 + b.ph) * 0.8 : 0, 0); put(P.head, M[2], c);
    if (b.wing > 0.03) for (const sd of [-1, 1]) { const f = Math.sin(t * (b.state === 'hop' ? 17 : 8)) * 0.65 * b.wing; joint(M[3], base, sd * 0.10, 0.16, 0.08, 0, sd > 0 ? (1 - b.wing) * 1.3 : PI - (1 - b.wing) * 1.3, sd * (0.25 + f) * (sd > 0 ? 1 : -1) * 1.0, 1); if (sd < 0) M[3].multiply(flipZ); M[3].scale(_s.set(Math.max(0.1, b.wing), 1, 1)); put(P.wing, M[3], c); } }
  else { put(P.ibis, base, whiteC); joint(M[1], base, 0, 0.10, 0.24, 0.35 + b.neck * 2.0 + (b.state === 'peck' ? Math.sin(t * 9 + b.ph) * 0.16 : 0), Math.sin(t * 0.8 + b.ph) * 0.3, 0); put(P.ibisHead, M[1], whiteC); }
  for (const sd of [0, 1]) { const a = b.ph + sd * PI, fly = b.state === 'hop' ? 1 : 0, sw = Math.sin(a) * 0.42 * k * (1 - fly), up = Math.max(0, Math.cos(a)) * k; joint(M[4], base, (sd ? 0.075 : -0.075), -0.02, -0.02, -sw - up * 0.28 + fly * 0.9 - b.neck * 0.16, 0, 0, leg); put(P.thigh, M[4], crane ? c : legIbis); joint(M[5], M[4], 0, -0.42, 0, sw * 0.3 + up * 0.95 + fly * 0.5, 0, 0); put(P.shin, M[5], crane ? legGrey : legIbis); }
};
const flipZ = new T.Matrix4().makeScale(1, 1, -1);
const gatorThink = (g, dt, t, fx, fz) => {
  const d = Math.hypot(g.x - fx, g.z - fz); if (d < 13) { g.want = 1; g.calm = 0; } else if (d > 42) { g.calm += dt; if (g.calm > 9) g.want = 0; }
  const was = g.k; g.k = clamp(g.k + (g.want ? dt / 1.9 : -dt / 9)); if (was === 0 && g.k > 0) SSM.emit('gator', g); if (was < 0.42 && g.k >= 0.42 && g.want && d < 60) { if (SSM.audio && SSM.audio.fx) SSM.safe('gator fx', () => SSM.audio.fx('splash', { x: g.x, z: g.z, vol: 0.5 })); }
  const k = smooth(g.k); g.x = lerp(g.bx, g.wx, k); g.z = lerp(g.bz, g.wz, k); const sx = Math.sin(g.ry) * 0.75 * g.s, sz = Math.cos(g.ry) * 0.75 * g.s, float = L.waterY - 0.30 * g.s, front = Math.max(L.baseY(g.x + sx, g.z + sz) - 0.05, float), back = Math.max(L.baseY(g.x - sx, g.z - sz) - 0.05, float);
  /* lie along the slope of the bank, and float once the water is deep enough */ g.y = (front + back) / 2; g.pitch = Math.atan2(back - front, 1.5 * g.s) + (g.k > 0 && g.k < 1 ? 0.06 * Math.sin(g.k * PI) : 0);
  const near = d < 34, yaw = near ? clamp(SSM.wrapAngle(Math.atan2(fx - g.x, fz - g.z) - g.ry), -0.75, 0.75) : Math.sin(t * 0.23 + g.i * 2) * 0.3; g.yaw = SSM.damp(g.yaw, yaw, near ? 2.6 : 0.8, dt); const gape = near && g.k < 0.05 ? 0.5 : Math.sin(t * 0.17 + g.i * 1.9) > 0.55 && g.k === 0 ? 0.42 : 0.04; g.jaw = SSM.damp(g.jaw, gape, 3, dt);
};
const drawGator = (g, t) => { const moving = g.k > 0 && g.k < 1, wag = moving ? Math.sin(t * 9) * 0.32 : Math.sin(t * 0.8 + g.i) * 0.09; _m.compose(_v.set(g.x, g.y, g.z), _q.setFromEuler(_e.set(g.pitch, g.ry + (moving ? Math.sin(t * 9 + 1) * 0.08 : 0), 0, 'YXZ')), _s.set(g.s, g.s, g.s)); put(P.gator, _m); joint(M[1], _m, 0, 0.20, 0.98, -g.jaw * 0.35, g.yaw, 0); joint(M[2], M[1], 0, 0.03, 0, -g.jaw * 0.55, 0, 0); put(P.gatorHead, M[2]); joint(M[3], M[1], 0, 0.02, 0.02, g.jaw * 0.35, 0, 0); put(P.gatorJaw, M[3]);
  let p = joint(M[4], _m, 0, 0.24, -0.66, 0.05, wag, 0), w = 0.255; for (let i = 0; i < 5; i++) { M[6].copy(p).scale(_s.set(w * 0.92, w * 0.86, 0.46)); put(P.gatorTail, M[6]); w *= 0.72; const q = M[i % 2 ? 4 : 5]; joint(q, p, 0, 0, -0.44, i < 2 ? 0.10 : -0.02, wag * 1.25, 0); p = q; } };
const drawButterflies = (dt, t) => { F.butterflies.forEach((b, i) => { const p = L.butterflies[i], a = t * 0.55 + i * 2.1; const nx = p.x + Math.sin(a) * 1.5 + Math.sin(a * 2.3) * 0.5, nz = p.z + Math.sin(a * 2 + i) * 1.0; if (dt > 0) b.ry = SSM.dampAngle(b.ry, Math.atan2(nx - b.x, nz - b.z), 3, dt); b.x = nx; b.z = nz; b.y = (b.y0 || 0) + 1.85 + Math.sin(t * 1.3 + i) * 0.28 + Math.sin(t * 7.5 + i) * 0.05; if (SSM.mode === 'auto') return; /* scenery for walking past, not for flying into the talk */ const fdx = b.x - SSM.camera.position.x, fdz = b.z - SSM.camera.position.z; if (fdx * fdx + fdz * fdz > 240 * 240) return;
    const beat = Math.sin(t * 8.5 + i * 1.3), flap = 0.35 + 0.85 * beat * (0.6 + 0.4 * Math.sin(t * 0.9 + i)), s = [1.5, 1.35, 1.6, 1.4, 1.55, 1.45, 1.35, 1.6][i], asp = [1, 1.2, 0.9, 1.12, 1.0, 1.25, 0.85, 1.05][i]; _m.compose(_v.set(b.x, b.y, b.z), _q.setFromEuler(_e.set(-0.5, b.ry, Math.sin(t * 1.1 + i) * 0.2, 'YXZ')), _s.set(s, s, s)); put(P.bug, _m); joint(M[1], _m, 0.012, 0, 0, 0, 0, flap); M[1].scale(_s.set(1, 1, asp)); put(P.wingA, M[1], b.cB); put(P.wingB, M[1], b.cA); joint(M[2], _m, -0.012, 0, 0, 0, 0, -flap); M[2].scale(_s.set(-1, 1, asp)); put(P.wingA, M[2], b.cB); put(P.wingB, M[2], b.cA); }); };
/* Lovebugs hang in drifts beside I-4, going nowhere, together. */
const drawLove = (t) => { const c = SSM.camera.position, near = clamp(1 - Math.abs(c.z - 120) / 70); if (near <= 0 || SSM.u.uWind.value > 1.3) return; const n = Math.round(230 * near * Q.foliage), box = 34; for (let i = 0; i < n; i++) { const h = (k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); }; const wx = h(1) * box + t * (0.35 + h(4) * 0.4) + Math.sin(t * 1.3 + i) * 0.5, wz = h(2) * box + Math.sin(t * 0.9 + i * 2) * 0.6; const x = c.x + ((wx - c.x) % box + box) % box - box / 2, z = c.z + ((wz - c.z) % box + box) % box - box / 2; if (z < 78 || z > 162) continue; const gy = SSM.groundY(x, z, c.y); _m.compose(_v.set(x, gy + 0.5 + h(3) * 3.4 + Math.sin(t * 2.2 + i * 1.7) * 0.22, z), _q.setFromEuler(_e.set(0.4, t * 0.5 + i, Math.sin(t * 9 + i) * 0.3)), _s.set(1.5, 1.5, 1.5)); put(P.love, _m); } };

/* ---------- start-up and the loop ---------- */
let lastX = 0, lastZ = 0, fSpeed = 0, hooked = 0;
SSM.module({ name: 'flora', order: 20, label: 'planting palms',
  build() {
    leafArt.uSprig.value = picture(1024, 2048, paintSprigs, false); leafArt.uCarpet.value = picture(512, 512, paintCarpet, true); leafArt.uBark.value = picture(512, 512, paintBark, true); for (const k in leafArt) SSM.sent(leafArt[k].value);
    for (const n in kinds) { const K = kinds[n]; K.geo = [K.make(2), K.make(1), K.dist[1] === 0 ? null : K.make(0)]; K.mesh = [null, null, null]; K.tris = K.geo.map(g => g ? g.index.count / 3 : 0); }
    L.garden.hide(() => { planting(); buildAnimals(); }); aroundGarden();
    /* Choose the models at the last moment before each picture, so a cut to a new camera never shows bare ground. */
    const was = SSM.scene.onBeforeRender; SSM.scene.onBeforeRender = function (r, s, cam, t) { if (was) was.call(this, r, s, cam, t); if (cam === SSM.camera) { hooked = 3; cull(cam); } };
  },
  update(dt, t, wallDt) {
    if (hooked > 0) hooked--; else cull(SSM.camera);
    const f = SSM.focus, sp = dt > 0 ? Math.hypot(f.x - lastX, f.z - lastZ) / dt : 0; lastX = f.x; lastZ = f.z; fSpeed = sp > 80 ? 0 : SSM.damp(fSpeed, sp, 6, dt);
    const cx = SSM.camera.position.x, cz = SSM.camera.position.z; for (const p of parts) p.n = 0;
    for (const b of birds) { const d = Math.min(Math.hypot(b.x - cx, b.z - cz), Math.hypot(b.x - f.x, b.z - f.z)); if (d > REACH) continue; birdThink(b, Math.min(dt, 0.1), t, f.x, f.z, fSpeed); if (SSM.u.uWind.value < 1.6) drawBird(b, t); }
    for (const g of F.gators) { const d = Math.min(Math.hypot(g.x - cx, g.z - cz), Math.hypot(g.x - f.x, g.z - f.z)); if (d > 105) continue; gatorThink(g, Math.min(dt, 0.1), t, f.x, f.z); drawGator(g, t); }
    drawButterflies(dt, t); drawLove(t);
    for (const p of parts) { p.count = p.n; p.visible = p.n > 0; if (p.n) { p.instanceMatrix.clearUpdateRanges(); p.instanceMatrix.addUpdateRange(0, p.n * 16); p.instanceMatrix.needsUpdate = true; if (p.instanceColor) { p.instanceColor.needsUpdate = true; } } }
  } });
})();
