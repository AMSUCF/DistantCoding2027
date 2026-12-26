#!/usr/bin/env node
/* build-garden-ground.js: takes the land of the garden out of the garden's own website and writes js/garden-ground.js.

     node tools/build-garden-ground.js http://127.0.0.1:5199

   The address is a running copy of the garden's website (`npm run dev` there). This opens an empty page on it, starts the
   real tour, and then asks the tour's own code for four things:
   1. how high the ground is, every half metre, in whole centimetres (and shapes a lake, a street and slopes round it);
   2. one picture of the painted ground, seen from straight above, without sun or shadow;
   3. two small maps that say what lies where (bark, paving, pine straw, creeper, leaves, stone), and a sample of each;
   4. the outlines of the house, dock, deck and cage, and which of the seven areas every spot belongs to.
   Nothing about where the garden is in the world is read or written, and the real street is left out: see `street`. It needs Playwright
   with Chromium. */
'use strict';
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const url = process.argv[2] || 'http://127.0.0.1:5199', out = path.resolve(__dirname, '../js/garden-ground.js');

/* Everything in here runs inside the garden's own page. */
const inPage = async () => {
  document.body.innerHTML = '<canvas id="c" style="width:640px;height:360px"></canvas><div style="display:none"><div id="r"></div></div>';
  const [walk, model, G, T] = await Promise.all([import('/app/tour/walk.ts'), import('/app/model.ts'), import('/app/tour/grounds.ts'), import('/node_modules/three/build/three.module.js').catch(() => null)]);
  let R, S, frames = 0; const input = { go: 0, turn: 0, run: false, paused: false, playback: { hold: true, pace: 1 }, visit: { area: model.zone('J') } };
  input.auditFrame = (r, s) => { R = r; S = s; frames++; };
  walk.start(document.querySelector('#c'), document.querySelector('#r'), input, { update() {}, stop() {}, enable() {} }, () => {}, () => {}, () => {}, () => {});
  for (let i = 0; i < 1600 && frames < 3; i++) await new Promise(r => setTimeout(r, 100)); if (frames < 3) throw new Error('the tour did not start'); input.paused = true;
  const { front, loop, plan } = model, u = 0.3048 / 4.9, X = (gx) => 160 - (gx - 567) * u, Z = (gz) => 338 - (gz - 700) * u, GX = (x) => 567 - (x - 160) / u, GZ = (z) => 700 - (z - 338) / u;
  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k, smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };

  /* ---------- outlines, as lists of points in the garden's own units ---------- */
  const trace = (d, step) => { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); const n = Math.ceil(p.getTotalLength() / step), o = []; for (let i = 0; i < n; i++) { const q = p.getPointAtLength(i / n * p.getTotalLength()); o.push([+q.x.toFixed(1), +q.y.toFixed(1)]); } return o; };
  const corners = (d) => trace(d, 0.5).filter((p, i, a) => { const q = a[(i + a.length - 3) % a.length], r = a[(i + 3) % a.length], ax = p[0] - q[0], ay = p[1] - q[1], bx = r[0] - p[0], by = r[1] - p[1]; return Math.abs(ax * by - ay * bx) > 0.12 * Math.hypot(ax, ay) * Math.hypot(bx, by); }).filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 2.2);
  const lot = trace(plan.edge, 14);

  /* ---------- the lake: the garden's own shoreline on the north, then round to a far bank that is ours ---------- */
  const lake = []; for (let gx = 0; gx <= 1120; gx += 6) lake.push([X(gx), Z(G.shoreline(gx))]);
  { const ends = [lake[lake.length - 1], [116.5, 374.6], [109, 381], [106.2, 390], [107.4, 400], [105.4, 410], [109, 420.5], [118, 427], [131, 431.4], [147, 430.2], [162, 433.4], [178, 432], [191, 433.6], [203, 429], [211, 419.6], [213.2, 408], [210.4, 396.4], [208, 386.4], [202.6, 379.4], lake[0]];
    const c = new T.CatmullRomCurve3(ends.map(p => new T.Vector3(p[0], 0, p[1])), false, 'centripetal'), n = 190; for (let i = 1; i < n; i++) { const p = c.getPoint(i / n); lake.push([p.x, p.z]); } }
  const inPoly = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  const edge2 = (P, x, z, closed = true) => { let m = 1e9; for (let i = closed ? 0 : 1, j = closed ? P.length - 1 : 0; i < P.length; j = i++) { const ax = P[j][0], az = P[j][1], dx = P[i][0] - ax, dz = P[i][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)), ex = x - ax - dx * t, ez = z - az - dz * t; m = Math.min(m, ex * ex + ez * ez); } return Math.sqrt(m); };
  const lotW = lot.map(p => [X(p[0]), Z(p[1])]);

  /* ---------- the street along the front, and the lane that leads to it from the town ---------- */
  /* Along the front of the garden the street follows the garden's own edge. Past its two corners the street is made up, on purpose: this is
     somebody's home, so what the real street does there is not shown. The east end swings off toward the plaza, the west end turns in
     toward the town. `bend` walks on from a point: `a` and `b` are the direction at the beginning and at the end, in degrees north of due
     east or due west (`side`), `far` how many metres it goes. */
  const front1 = trace('M194 1270Q342 1162 520 1106Q685 1040 915 1038', 12), middle = front1.map((p, i) => { const a = front1[Math.max(0, i - 1)], b = front1[Math.min(front1.length - 1, i + 1)], m = Math.hypot(b[0] - a[0], b[1] - a[1]); return [X(p[0] - (b[1] - a[1]) / m * 60), Z(p[1] + (b[0] - a[0]) / m * 60)]; });
  const bend = ([x, z], side, a, b, far) => { const o = [], n = Math.round(far / 0.75), d = far / n; for (let i = 0; i < n; i++) { const t = lerp(a, b, (i + 0.5) / n) * Math.PI / 180; x += side * Math.cos(t) * d; z -= Math.sin(t) * d; o.push([x, z]); } return o; };
  const street = [...bend(middle[0], 1, 37, 0, 14).reverse(), ...middle, ...bend(middle[middle.length - 1], -1, -1, 60, 12)].map(p => p.map(v => +v.toFixed(2)));
  const lane = [[160, 250.6], [160, 309.6]], [ex0, ez0] = street[street.length - 1], round = { x: +(ex0 + 1.2).toFixed(2), z: +(ez0 + 0.9).toFixed(2), r: 7.4 }, SY = 1.205, HW = 3.73, laneY = (z) => SY * smooth((z - 253) / 46);

  /* metres from the edge of the street's tarmac, less than nothing on it; at its west end the street opens into a round place to turn, softly joined */
  const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k); return lerp(b, a, h) - k * h * (1 - h); };
  const offStreet = (x, z) => smin(edge2(street, x, z, false) - HW, Math.hypot(x - round.x, z - round.z) - round.r, 5);

  /* ---------- heights ---------- */
  const X0 = 100, Z0 = 250, ST = 0.5, NX = 241, NZ = 421, H = new Int16Array(NX * NZ); let steep = 0;
  const wob = (x, z) => Math.sin(x * 0.21 + z * 0.13) * 0.5 + Math.sin(x * 0.083 - z * 0.17 + 2) * 0.5;
  const height = (x, z) => {
    const gx = GX(x), gz = GZ(z), inL = inPoly(lake, x, z), dS = edge2(lake, x, z);
    if (inL) { /* the lake bed: the garden's model stops at the water, so this part is made up */ return -0.35 - 0.05 - 0.42 * smooth(dS / 1.6) - 1.9 * smooth((dS - 0.8) / (7 + 2 * wob(x, z))); }
    const garden = 1.292 + G.grade(clamp(gx, 0, 1120), clamp(gz, -150, 1349)) * u;
    const town = lerp(-0.3, 0, smooth(dS / (3.4 + wob(x * 1.7, z * 1.7)))) + 0.16 * smooth((dS - 2) / 5) * (0.5 + 0.5 * wob(x * 1.3, z)) * smooth((z - 330) / 30);
    const dL = inPoly(lotW, x, z) ? 0 : edge2(lotW, x, z), dR = Math.max(0, offStreet(x, z) - 1.2), melt = 14 + 1.5 * wob(x, z);
    let y = lerp(garden, town, smooth(Math.min(dL, dR + 0.001) / melt));
    if (z < 330) { /* street, then lane, cut into the slope with soft shoulders */
      const s = offStreet(x, z), ks = 1 - smooth((s - 0.1) / 1.6), onLot = dL <= 0; if (!onLot || ks > 0) y = lerp(y, SY + 0.03 * (1 - clamp((s + HW) / HW) ** 2) - 0.02, onLot ? ks * (1 - smooth((GZ(z) < 1e4 ? edge2(lotW, x, z) : 0) / 1.2)) : ks);
      const l = edge2(lane, x, z, false), kl = 1 - smooth((l - 3.6) / 13); if (z < 311) y = lerp(y, laneY(z), kl * (1 - ks)); }
    /* and nothing at all is left of it at the rim, where the town's flat land takes over */
    const rim = Math.min(smooth((x - X0) / 5), smooth((X0 + 120 - x) / 5), smooth((z - Z0) / 3), smooth((460 - z) / 8)); return y * rim;
  };
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) H[j * NX + i] = Math.round(height(X0 + i * ST, Z0 + j * ST) * 100);
  const d = new Uint8Array(NX * NZ); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i, q = H[k] - (i ? H[k - 1] : j ? H[k - NX] : 0); if (Math.abs(q) > 126) throw new Error('too steep'); steep = Math.max(steep, Math.abs(q)); d[k] = q + 128; }
  let bin = ''; for (let i = 0; i < d.length; i += 4096) bin += String.fromCharCode(...d.subarray(i, i + 4096));

  /* ---------- where the tarmac, the kerb and the garden begin and end ----------
     Not painted edges but distances to them, which stay sharp however close you stand. Red: metres to the edge of the tarmac
     (128 is the edge, 63 steps a metre, less is inside). Green: metres into the garden (16 steps a metre, more is inside). Blue: how much kerb. */
  const EW = 480, EH = 840, ec = document.createElement('canvas'); ec.width = EW; ec.height = EH; const ex = ec.getContext('2d'), ei = ex.createImageData(EW, EH);
  for (let j = 0; j < EH; j++) for (let i = 0; i < EW; i++) { const x = X0 + (i + 0.5) / 4, z = Z0 + (j + 0.5) / 4, o = (j * EW + i) * 4, s = z < 335 ? offStreet(x, z) : 9, l = z < 320 ? edge2(lane, x, z, false) - 3.4 : 9, y = (inPoly(lotW, x, z) ? 1 : -1) * edge2(lotW, x, z);
    ei.data[o] = clamp(Math.round(128 + smin(s, l, 4.5) * 63), 0, 255); ei.data[o + 1] = clamp(Math.round(128 + y * 16), 0, 255); ei.data[o + 2] = Math.round(255 * smooth((l - 2.2) / 2.5) * smooth((3.5 - Math.abs(s)) / 1) * smooth((Math.hypot(x - street[0][0], z - street[0][1]) - 5.5) / 3.5));   /* none at the east end, where the tarmac crumbles into the path to the plaza */ ei.data[o + 3] = 255; }
  ex.putImageData(ei, 0, 0);

  /* ---------- the painted ground, from straight above, with the light taken out ---------- */
  let soil = null; S.traverse(m => { if (m.isMesh && m.material.map && m.material.map.image && m.material.map.image.width === 2240) soil = m.material; });
  const paint = soil.map.image.getContext('2d'); paint.save(); paint.resetTransform(); paint.globalCompositeOperation = 'destination-over'; paint.fillStyle = '#b9bba8'; paint.fillRect(0, 0, 2240, 3000); paint.restore(); soil.map.needsUpdate = true;
  let masks = null; const flat = soil.clone(), old = soil.onBeforeCompile; flat.alphaTest = 0; flat.customProgramCacheKey = () => 'flat';
  flat.onBeforeCompile = (s, r) => { old(s, r); masks = [s.uniforms.groundMask.value.image, s.uniforms.patchMask.value.image]; const n = s.fragmentShader.length;
    s.fragmentShader = s.fragmentShader.replace('float daylight=shadeAt(vec3(site.x,0.,site.y));', 'float daylight=mix(1.,shadeAt(vec3(site.x,0.,site.y)),.22);').replace('#include <opaque_fragment>', 'gl_FragColor=vec4(pow(clamp(diffuseColor.rgb,0.,1.),vec3(1./2.2)),1.);').replace(/#include <(tonemapping|colorspace|fog)_fragment>/g, ''); if (s.fragmentShader.length === n) throw new Error('the shader has changed'); };
  const C0 = 150, C1 = 960, D0 = 90, D1 = 1300, K = 2, SS = 2, scene = new T.Scene(), mesh = new T.Mesh(new T.PlaneGeometry(1120, 1500), flat); mesh.rotation.x = -Math.PI / 2; mesh.position.set(560, 0, 600); scene.add(mesh, new T.AmbientLight(0xffffff, 1));
  const big = document.createElement('canvas'); big.width = (C1 - C0) * K; big.height = (D1 - D0) * K; const bc = big.getContext('2d'); bc.imageSmoothingQuality = 'high';
  const TS = 110, cam = new T.OrthographicCamera(-TS / 2, TS / 2, TS / 2, -TS / 2, 1, 200), rt = new T.WebGLRenderTarget(TS * K * SS, TS * K * SS), px = new Uint8Array((TS * K * SS) ** 2 * 4), tc = document.createElement('canvas'); tc.width = tc.height = TS * K * SS; const tx = tc.getContext('2d');
  for (let z = D0; z < D1; z += TS) for (let x = C0; x < C1; x += TS) { cam.position.set(x + TS / 2, 100, z + TS / 2); cam.up.set(0, 0, -1); cam.lookAt(x + TS / 2, 0, z + TS / 2); cam.updateMatrixWorld(true); R.setRenderTarget(rt); R.render(scene, cam); R.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, px); const im = tx.createImageData(rt.width, rt.height); for (let j = 0; j < rt.height; j++) im.data.set(px.subarray((rt.height - 1 - j) * rt.width * 4, (rt.height - j) * rt.width * 4), j * rt.width * 4); tx.putImageData(im, 0, 0); bc.drawImage(tc, (x - C0) * K, (z - D0) * K, TS * K, TS * K); }
  R.setRenderTarget(null);
  /* The real street is painted there too. Put the plain colour of the lawn over everything beyond the front edge of the garden; close to, the game
     draws its own blades of grass on it. `beyond` says where that is, in a picture with `k` dots to a unit. */
  const beyond = (k, colour) => { const c = document.createElement('canvas'); c.width = (C1 - C0) * k; c.height = (D1 - D0) * k; const x = c.getContext('2d'); x.scale(k, k); x.translate(-C0, -D0); const p = new Path2D('M140 1270H194Q342 1162 520 1106Q685 1040 915 1038L970 1030V1310H140Z'); x.fillStyle = x.strokeStyle = colour; x.fill(p); x.lineWidth = 8; x.stroke(p); return x; };
  { const lawn = bc.getImageData(0, 400 * K, 160 * K, 160 * K).data, m = [0, 0, 0]; for (let i = 0; i < lawn.length; i += 4) for (let c = 0; c < 3; c++) m[c] += lawn[i + c]; bc.drawImage(beyond(K, `rgb(${m.map(v => Math.round(v / lawn.length * 4))})`).canvas, 0, 0); }

  /* ---------- what lies where: one small picture, bark/paving/straw on top, creeper/leaves/stone below ---------- */
  const mw = C1 - C0, mh = D1 - D0, mc = document.createElement('canvas'); mc.width = mw; mc.height = mh * 2; const mx = mc.getContext('2d'), a = masks[0].getContext('2d').getImageData(C0, D0 + 150, mw, mh).data, b = masks[1].getContext('2d').getImageData(C0, D0 + 150, mw, mh).data, im = mx.createImageData(mw, mh * 2), q = im.data;
  for (let i = 0; i < mw * mh; i++) { const o = i * 4, w = o + mw * mh * 4, A = a[o + 3] / 255, B = b[o + 3] / 255; q[o + 3] = q[w + 3] = 255; for (let c = 0; c < 3; c++) { q[o + c] = Math.round(a[o + c] * A); q[w + c] = Math.round(b[o + c] * B); }
    /* gravel is written as all three at once; bare concrete counts as stone */ const gr = B * Math.max(0, 255 - b[o] - b[o + 1] - b[o + 2]); for (let c = 0; c < 3; c++) q[w + c] = Math.min(255, q[w + c] + gr); q[w + 2] = Math.min(255, q[w + 2] + Math.max(0, 1 - A - B) * 255); }
  { const off = beyond(1, '#000').getImageData(0, 0, mw, mh).data; for (let i = 0; i < mw * mh; i++) if (off[i * 4 + 3] > 127) for (let c = 0; c < 3; c++) q[i * 4 + c] = q[(i + mw * mh) * 4 + c] = 0; }   /* and lawn, not tarmac, on this map as well */
  mx.putImageData(im, 0, 0);

  /* ---------- a sample of each surface ---------- */
  const load = (n, s, qy) => new Promise((ok, no) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, s, s); const p = x.getImageData(0, 0, s, s).data, m = [0, 0, 0]; for (let k = 0; k < p.length; k += 4) for (let j = 0; j < 3; j++) m[j] += Math.pow(p[k + j] / 255, 2.2); ok({ url: c.toDataURL('image/webp', qy), mean: m.map(v => +(v / (s * s)).toFixed(4)) }); }; i.onerror = no; i.src = model.photo('surface-' + n); });
  const samples = {}; for (const n of ['chips', 'grass', 'needles', 'creeper', 'litter', 'concrete', 'gravel']) samples[n] = await load(n, 512, 0.68); samples.pavers = await load('pavers', 1024, 0.72);

  /* ---------- which of the seven areas: a letter for every half metre ---------- */
  let areas = '', last = '', run = 0; const flush = () => { if (run) areas += last + (run > 1 ? run : ''); }; const yard = new Path2D(plan.edge), pen = document.createElement('canvas').getContext('2d');
  for (let z = 32; z < 1280; z += 8) for (let x = 192; x < 920; x += 8) { const id = pen.isPointInPath(yard, x + 4, z + 4) || G.onDock(x + 4, z + 4) ? G.locationAt(x + 4, z + 4) : '-'; if (id !== last) { flush(); last = id; run = 0; } run++; } flush();
  const w2 = (P) => P.map(p => [+p[0].toFixed(2), +p[1].toFixed(2)]);
  return { grid: { x0: X0, z0: Z0, step: ST, nx: NX, nz: NZ }, heights: btoa(bin), steep, picture: { url: big.toDataURL('image/webp', 0.80), w: big.width, h: big.height, box: [C0, D0, C1, D1] }, kinds: mc.toDataURL('image/webp', 1), edges: ec.toDataURL('image/webp', 1), samples, areas, areaBox: [192, 32, 8, 91],
    lake: w2(lake), lot: w2(lotW), street, lane, round, dock: corners(loop.paths.pier), deck: corners(plan.deck), house: corners(plan.house), cage: corners(plan.patio), drive: corners(plan.drive), walk: front.sidewalk.map(p => p.slice()), paving: [...front.paving, front.towerPatio, [701, 275, 26, 18], [754, 603, 23, 59]] };
};

(async () => {
  const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 640, height: 360 } }); page.setDefaultTimeout(240000); page.on('pageerror', e => console.log('page:', e.message));
  await page.route('**/ground-blank.html', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><body></body>' }));
  await page.goto(url + '/ground-blank.html'); const r = await page.evaluate(inPage); await browser.close();
  if (process.env.SAVE) fs.writeFileSync(process.env.SAVE, JSON.stringify(r));
  const J = JSON.stringify, src = `/* garden-ground.js: the land of the garden. GENERATED by tools/build-garden-ground.js; do not edit by hand.
   Heights every half metre in whole centimetres (each number is the step from its neighbour), one picture of the painted ground
   from straight above, a map of what lies where, and a small photograph of each surface, taken in the garden itself.
   Outlines marked "garden" are in the garden's own drawing units; the others are in metres in the game. */
'use strict';
SSM.gardenGround = {
  grid: ${J(r.grid)},
  picture: { box: ${J(r.picture.box)}, w: ${r.picture.w}, h: ${r.picture.h}, url: '${r.picture.url}' },
  kinds: '${r.kinds}',
  edges: '${r.edges}',
  samples: {\n${Object.entries(r.samples).map(([k, s]) => `    ${k}: { mean: ${J(s.mean)}, url: '${s.url}' }`).join(',\n')}\n  },
  /* metres in the game */
  lake: ${J(r.lake)},
  lot: ${J(r.lot)},
  street: ${J(r.street)}, lane: ${J(r.lane)}, round: ${J(r.round)},
  /* garden units */
  dock: ${J(r.dock)}, deck: ${J(r.deck)}, house: ${J(r.house)}, cage: ${J(r.cage)}, drive: ${J(r.drive)},
  walk: ${J(r.walk)}, paving: ${J(r.paving)},
  /* a letter for each square, row by row, with how many times it repeats */
  areaBox: ${J(r.areaBox)}, areas: '${r.areas}',
  heights: '${r.heights}'
};
`; fs.writeFileSync(out, src);
  console.log('wrote', out, (src.length / 1e6).toFixed(2), 'MB; picture', (r.picture.url.length / 1e6).toFixed(2), 'kinds', (r.kinds.length / 1e6).toFixed(3), 'edges', (r.edges.length / 1e6).toFixed(3), 'heights', (r.heights.length / 1e6).toFixed(3), 'samples', Object.entries(r.samples).map(([k, s]) => k + ' ' + Math.round(s.url.length / 1e3)).join(', '), 'steepest step', r.steep, 'cm');
})().catch(e => { console.error(e.message || e); process.exit(1); });
