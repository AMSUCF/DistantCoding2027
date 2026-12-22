/* shells-b.js: shells four to seven, and the three cups.
   Same shape as shells-a.js. */
'use strict';

/* ================= SHELL 4: THE AGENT (a 16-bit battle) =================
   The party is the tools. They take their turns in a loop without you. */
const B_PARTY = [['READ', '#4fd1c5'], ['SEARCH', '#b794f4'], ['WRITE', '#f6ad55'], ['BASH', '#fc8181']];
const B_NAMES = ['MONARCH', 'ZEBRA LONGWING', 'PAINTED LADY', 'CERAUNUS BLUE', 'WHITE PEACOCK', 'SPICEBUSH SWALLOWTAIL', 'TIGER SWALLOWTAIL', 'CABBAGE WHITE'];
const B_WING = ['#f08a24', '#f2d94a', '#d9773a', '#6aa8ff', '#f3efe0', '#2f8f86', '#ffd23a', '#ffffff'];
const B_MENU = ['PLAN', 'APPROVE', 'INTERRUPT', 'REWIND'];
const SKY = ['#151038', '#1c1648', '#281d5a', '#3a2468', '#562c70', '#7a3a6e'];

const Battle = {
  id: 'battle', name: 'THE AGENT', inner: { x: 128, y: 58, w: 64, h: 36 },
  init() { return { started: false, msg: '', named: 0, saves: 0, saved: 0, turn: 0, actor: -1, actT: 0, menu: 0, loop: false, loopT: 0, back: 0, backTo: 0, victory: -1, rew: 0, ask: false, ctx: 0.08, bits: [], queue: 0, rewIn: 0 }; },
  /** One turn of the loop: the next tool acts. */
  turn(S) {
    if (S.named >= 8) { S.loop = false; return; }
    const a = S.turn % 4, f = S.named + 1;
    S.actor = a; S.actT = 0.45; S.ask = false;
    if (a === 0) S.msg = 'READ opens screenshot ' + f + ' of 8. It sees wings.';
    if (a === 1) S.msg = 'SEARCH checks a field guide: ' + B_NAMES[f - 1] + ', probably.';
    if (a === 2) { S.msg = 'WRITE renames file ' + f + ' and drafts its alt text.'; S.named++; }
    if (a === 3) { S.msg = 'BASH runs git commit. The game is saved.'; S.saves++; S.saved = S.named; }
    S.turn++; S.ctx = Math.min(1, S.ctx + 0.026);
    sfx('hit', { n: a });
  },
  click(S, x, y) {
    for (let i = 0; i < 4; i++) if (x >= 8 && x < 96 && y >= 132 + i * 10 && y < 142 + i * 10) {
      S.menu = i; sfx('click');
      if (i === 0) S.msg = 'THE PLAN: name 8 photographs. Write alt text. Build a catalog.';
      if (i === 1) Battle.turn(S);
      if (i === 2) { S.loop = false; S.msg = 'INTERRUPTED. The party waits for you.'; }
      if (i === 3) Battle.undo(S);
      return true;
    }
    return false;
  },
  update(S, dt) {
    S.actT = Math.max(0, S.actT - dt); S.rew = Math.max(0, S.rew - dt);
    S.back += (S.backTo - S.back) * Math.min(1, dt * 3);
    if (S.loop && S.named >= 7) S.loop = false;
    if (S.loop) { S.loopT -= dt; if (S.loopT <= 0) { Battle.turn(S); S.loopT = Math.max(0.2, 0.95 * Math.pow(0.94, S.turn)); } }
    else if (S.queue > 0) { S.loopT -= dt; if (S.loopT <= 0) { Battle.turn(S); S.queue--; S.loopT = 0.7; } }
    if (S.rewIn > 0) { S.rewIn -= dt; if (S.rewIn <= 0) Battle.undo(S); }
    for (const b of S.bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 60 * dt; }
  },
  settle(S) {
    while (S.queue > 0) { Battle.turn(S); S.queue--; }
    if (S.rewIn > 0) { S.rewIn = 0; Battle.undo(S); }
    S.actT = 0; S.rew = 0; S.back = S.backTo;
  },
  undo(S) { S.menu = 3; S.named = S.saved; S.rew = 1; S.msg = 'REWIND. Everything since the last save is undone.'; sfx('rewind'); },
  paint(g, S, t) {
    for (let i = 0; i < 6; i++) R(g, 0, i * 14, BW, 14, SKY[i]);
    [[40, 26], [120, 30], [210, 24], [290, 34], [76, 40], [170, 22]].forEach(s => R(g, s[0], s[1], 1, 1, '#fff'));
    tri(g, 60, 84, 34, '#241a3f'); tri(g, 130, 84, 22, '#2b1f4a'); tri(g, 230, 84, 40, '#241a3f'); tri(g, 290, 84, 26, '#2b1f4a');
    R(g, 0, 84, BW, 44, '#22382e'); for (let y = 88; y < 128; y += 6) R(g, 0, y, BW, 1, '#2b4638');
    jwin(g, 6, 4, 308, 15);
    if (S.started) {
      const by = Math.round(Math.sin(t * 2) * 1.5);
      for (let i = 0; i < 8; i++) {
        const x = 23 + (i % 4) * 17, y = 26 + Math.floor(i / 4) * 13 + by + (i % 2);
        const done = i < S.named;
        R(g, x, y, 14, 11, done ? '#eef2f6' : ['#f2b5c4', '#b5d8f2', '#c9f2b5', '#f2e3b5'][i % 4]);
        if (done) Spr(g, FLY, x + 5, y + 3, { A: i === 7 ? '#c9d6e2' : B_WING[i], K: '#2a2a2a' }); else T(g, '?', x + 5, y + 3, '#5a4a2a');
      }
      R(g, 22, 54 + by, 24, 7, '#b8923e'); R(g, 22, 60 + by, 68, 40, '#caa24a'); R(g, 22, 64 + by, 68, 36, '#e0bb62');
      const happy = S.named >= 8;
      R(g, 40, 76 + by, 5, happy ? 2 : 5, '#3a2a10'); R(g, 66, 76 + by, 5, happy ? 2 : 5, '#3a2a10');
      if (!happy) { R(g, 38, 73 + by, 8, 1, '#3a2a10'); R(g, 65, 73 + by, 8, 1, '#3a2a10'); }
      R(g, 48, 89 + by, 16, 2, '#3a2a10'); if (happy) { R(g, 46, 87 + by, 2, 2, '#3a2a10'); R(g, 64, 87 + by, 2, 2, '#3a2a10'); }
    }
    R(g, 124, 54, 72, 44, '#1c1c24'); R(g, 118, 98, 84, 4, '#3a3a48'); R(g, 150, 102, 20, 22, '#4a4a5a'); R(g, 146, 122, 28, 3, '#3a3a48');
    jwin(g, 6, 130, 92, 46); jwin(g, 104, 130, 210, 46);
    for (let p = 0; p < 4; p++) {
      R(g, 146, 136 + p * 10, 60, 5, '#0a154a');
      R(g, 146, 136 + p * 10, 60 * (0.5 + 0.45 * Math.sin(t * 0.7 + p * 1.9)), 5, B_PARTY[p][1]);
    }
    R(g, 262, 167, 46, 4, '#0a154a'); R(g, 262, 167, 46 * S.ctx, 4, S.ctx > 0.8 ? '#fc8181' : '#7fe7d6');
  },
  hi(c, S, t) {
    Tx(c, S.msg, 12, 9, { f: 'ps', size: 4.6, c: '#ffffff' });
    B_MENU.forEach((m, i) => Tx(c, m, 22, 136 + i * 10, { f: 'ps', size: 5, c: i === S.menu ? '#ffd866' : '#ffffff' }));
    if (!S.ask || Math.floor(t * 4) % 2) Tx(c, '\u25B6', 12, 136 + S.menu * 10, { f: 'ps', size: 5, c: '#ffd866' });
    B_PARTY.forEach((p, i) => Tx(c, p[0], 110, 136 + i * 10, { f: 'ps', size: 5, c: i === S.actor && S.actT > 0 ? '#ffd866' : '#ffffff' }));
    Tx(c, 'TOOLS IN A LOOP', 216, 135, { f: 'ps', size: 4.6, c: '#ffd866' });
    Tx(c, 'TURN ' + S.turn, 216, 144, { f: 'ps', size: 4.6, c: '#ffffff' }); Tx(c, 'SAVES ' + S.saves, 262, 144, { f: 'ps', size: 4.6, c: '#ffffff' });
    Tx(c, 'YOU: ' + (S.backTo ? 'HANDS OFF' : 'WATCHING'), 216, 153, { f: 'ps', size: 4.6, c: '#9fb4ff' });
    Tx(c, 'CONTEXT', 216, 166, { f: 'ps', size: 4.6, c: '#9fb4ff' });
    B_PARTY.forEach((p, m) => Tx(c, p[0], 259 + (m % 2) * 22, 33 + m * 16, { size: 4, align: 'right', c: p[1], shadow: '#151038' }));
    if (S.started) Tx(c, S.named >= 8 ? '8 OF 8 NAMED' : (8 - S.named) + ' UNLABELED', 56, 108, { f: 'ps', size: 4.6, align: 'center', c: '#ffffff', shadow: '#000' });
    if (S.victory >= 0) Tx(c, 'VICTORY!', 160, 30 + Math.sin(t * 5) * 1.5, { f: 'ps', size: 12, align: 'center', c: '#ffd866', shadow: '#7a2a4a', sd: 1 });
  },
  over(g, S, t) {
    const bx = S.back * 26;
    Spr(g, PERSON, 198 + bx, 96, SALTER, 2, true); Spr(g, PERSON, 218 + bx, 98, MURRAY, 2, true);
    ghost(g, 238 + bx, 82 + Math.sin(t * 1.5) * 2, 1, 0.9);
    for (let m = 0; m < 4; m++) {
      const on = m === S.actor && S.actT > 0, px = 262 + (m % 2) * 22 - (on ? 14 : 0), py = 28 + m * 16;
      Spr(g, PERSON, px, py, pal('#2a2a3a', B_PARTY[m][1]), 1, true);
      if (on && S.started) line(g, px - 2, py + 7, 92, 76, B_PARTY[m][1], 4);
    }
    for (const b of S.bits) R(g, b.x, b.y, 2, 2, b.c);
    if (S.rew > 0) { g.fillStyle = 'rgba(255,255,255,' + S.rew * 0.25 + ')'; for (let y = (t * 200) % 6; y < 128; y += 6) g.fillRect(0, y, BW, 2); }
  },
  act: {
    start(S) { S.started = true; S.msg = 'A wild FOLDER OF 8 UNLABELED SCREENSHOTS appears!'; sfx('appear'); },
    /** Let the party take n turns, one after another. */
    run(S, n) { if (G.instant) { for (let i = 0; i < n; i++) Battle.turn(S); } else { S.queue = (S.queue || 0) + n; S.loopT = 0.5; } },
    menu(S, i, msg) { S.menu = i; if (msg) S.msg = msg; },
    ask(S, msg) { S.menu = 1; S.ask = true; S.msg = msg; S.loop = false; sfx('ask'); },
    loop(S, on) { S.loop = on; S.loopT = 0.3; if (G.instant && on) { while (S.named < 7) Battle.turn(S); S.loop = false; } },
    back(S, on) { S.backTo = on ? 1 : 0; },
    interrupt(S) { S.loop = false; S.menu = 2; S.msg = 'INTERRUPTED. The party waits for you.'; sfx('click'); },
    /** WRITE gets ahead of itself, and then we take it back. */
    rewind(S) {
      if (G.instant) { S.menu = 3; S.named = S.saved; S.msg = 'REWIND. Everything since the last save is undone.'; return; }
      S.named = Math.min(8, S.saved + 2); S.msg = 'WRITE renames two files nobody asked it to touch.'; S.rewIn = 1.6; sfx('error');
    },
    victory(S) {
      S.named = 8; S.saves++; S.saved = 8; S.loop = false; S.victory = 1; S.menu = 0;
      S.msg = 'VICTORY! 8 files named. 8 alt texts. 1 catalog page.';
      const r = rng(8); S.bits = [];
      if (!G.instant) for (let i = 0; i < 60; i++) S.bits.push({ x: 40 + r() * 240, y: 20 + r() * 30, vx: (r() - 0.5) * 40, vy: -30 - r() * 40, c: B_WING[i % 8] });
      sfx('fanfare');
    }
  }
};

/* ================= SHELL 5: THE GUILD (an overworld map) ================= */
const ISLES = [[48, 38, 'ZOTERO', 'Your library, on a bridge.'], [272, 38, 'HUGGING FACE', 'A hub of open models and datasets.'],
  [46, 146, 'GITHUB', 'Where the save points live.'], [274, 148, 'LOCAL MODEL', 'Runs on a laptop. Nothing leaves the room.']];
const ROAD = ['BRAINSTORM', 'SPEC', 'PLAN', 'BUILD', 'REVIEW', 'FINALIZE'];
const WAVES = (() => { const r = rng(11), o = []; for (let i = 0; i < 46; i++) o.push([r() * 316 | 0, 12 + (r() * 164 | 0)]); return o; })();
const TOWERS = [[98, 54], [216, 54], [98, 110], [216, 110]];

const MapShell = {
  id: 'map', name: 'THE GUILD', inner: { x: 112, y: 63, w: 96, h: 54 },
  init() { return { f: {}, tip: '', tipT: 0, carry: false }; },
  on(S, k, t) { return S.f[k] !== undefined && (t - S.f[k] > 0.7 || Math.floor(t * 10) % 2 === 0); },
  click(S, x, y) {
    for (const i of ISLES) if (Math.abs(x - i[0]) < 34 && Math.abs(y - i[1]) < 18) { S.tip = i[2] + ': ' + i[3]; S.tipT = 5; sfx('click'); return true; }
    for (const tw of TOWERS) if (Math.abs(x - tw[0] - 3) < 8 && Math.abs(y - tw[1]) < 14) { S.tip = 'A SKILL: written instructions. In English.'; S.tipT = 5; sfx('click'); return true; }
    return false;
  },
  update(S, dt) { S.tipT = Math.max(0, S.tipT - dt); },
  settle(S) { for (const k in S.f) S.f[k] = -10; },
  paint(g, S, t) {
    R(g, 0, 0, BW, BH, '#1b4b82');
    for (let i = 0; i < WAVES.length; i++) R(g, WAVES[i][0] + (Math.floor(t * 2 + i) % 2), WAVES[i][1], 4, 1, '#2f6aa8');
    if (MapShell.on(S, 'bridges', t)) for (let b = 0; b < 4; b++) {
      const ix = ISLES[b][0], iy = ISLES[b][1], tx = ix < 160 ? 104 : 216, ty = iy < 90 ? 66 : 116;
      line(g, ix, iy, tx, ty, '#a8763a'); line(g, ix, iy + 1, tx, ty + 1, '#6e4a22');
    }
    ell(g, 160, 92, 78, 50, '#d8c17a'); ell(g, 160, 91, 73, 45, '#3f8f4a'); ell(g, 122, 104, 20, 10, '#357d40'); ell(g, 204, 78, 16, 8, '#357d40');
    for (let k = 0; k < 4; k++) {
      const cx = ISLES[k][0], cy = ISLES[k][1];
      ell(g, cx, cy, 36, 19, '#d8c17a'); ell(g, cx, cy - 1, 32, 15, '#3f8f4a');
      if (k === 3) {
        if (MapShell.on(S, 'village', t)) for (let h = 0; h < 3; h++) {
          R(g, cx - 16 + h * 11, cy - 6, 8, 7, '#8a5a3a'); tri(g, cx - 12 + h * 11, cy - 6, 4, '#c0503a');
          R(g, cx - 13 + h * 11, cy - 3, 2, 2, Math.floor(t * 2 + h) % 3 ? '#ffe27a' : '#b98a2a');
        }
      } else if (MapShell.on(S, 'bridges', t)) {
        R(g, cx - 5, cy - 9, 10, 10, '#c9c9d9'); R(g, cx - 3, cy - 5, 2, 3, '#44446a'); R(g, cx + 1, cy - 5, 2, 3, '#44446a'); tri(g, cx, cy - 9, 5, '#6a5acd');
      }
    }
    if (MapShell.on(S, 'towers', t)) TOWERS.forEach((tw, w) => {
      const X = tw[0], Y = tw[1];
      R(g, X, Y, 6, 12, '#b9b9c9'); R(g, X - 1, Y, 8, 2, '#8a8a9a'); R(g, X + 2, Y + 7, 2, 5, '#44446a'); R(g, X + 3, Y - 7, 1, 7, '#e8e8e8'); R(g, X + 4, Y - 7, 4, 3, w % 2 ? '#ffd866' : '#ff7a90');
    });
    const q = MapShell.inner;
    R(g, q.x - 2, q.y - 2, q.w + 4, q.h + 4, '#f0d060'); R(g, q.x - 1, q.y - 1, q.w + 2, q.h + 2, '#3a2a10');
    if (MapShell.on(S, 'road', t)) R(g, 40, 1, 240, 9, '#0b1830');
  },
  hi(c, S, t) {
    if (MapShell.on(S, 'bridges', t)) ISLES.forEach((i, k) => { if (k < 3) Tx(c, i[2], i[0], i[1] + 5, { f: 'ps', size: 4.2, align: 'center', c: '#ffffff', shadow: '#0b1830' }); });
    if (MapShell.on(S, 'bridges', t)) [[74, 46], [246, 58], [72, 122], [246, 122]].forEach(p => Tx(c, 'MCP', p[0], p[1], { f: 'ps', size: 3.8, align: 'center', c: '#ffe9a8', shadow: '#0b1830' }));
    if (MapShell.on(S, 'village', t)) Tx(c, 'LOCAL MODEL', 274, 153, { f: 'ps', size: 4.2, align: 'center', c: '#ffffff', shadow: '#0b1830' });
    if (MapShell.on(S, 'towers', t)) [[92, 40], [228, 40], [92, 126], [228, 126]].forEach(p => Tx(c, 'SKILL', p[0], p[1], { f: 'ps', size: 3.8, align: 'center', c: '#ffffff', shadow: '#0b1830' }));
    if (MapShell.on(S, 'road', t)) {
      const hot = Math.floor(t / 1.5) % 6; let x = 46;
      ROAD.forEach((r, i) => { Tx(c, r, x, 3, { f: 'ps', size: 4.2, c: i === hot ? '#ffd866' : i < hot ? '#7fe0a0' : '#8fa6c8' }); x += r.length * 4.2 + 3; if (i < 5) { Tx(c, '>', x, 3, { f: 'ps', size: 4.2, c: '#4a6a9a' }); x += 7; } });
    }
    if (S.tipT > 0) { c.fillStyle = 'rgba(11,24,48,.92)'; c.fillRect(40, 166, 240, 11); Tx(c, S.tip, 160, 168.5, { size: 5, align: 'center', c: '#ffffff' }); }
  },
  over(g, S, t) {
    if (!MapShell.on(S, 'scouts', t)) return;
    for (let s = 0; s < 4; s++) {
      const sx = ISLES[s][0], sy = ISLES[s][1], ex = sx < 160 ? 104 : 216, ey = sy < 90 ? 66 : 116;
      const p = (Math.sin(t * 0.8 + s * 1.7) + 1) / 2, home = Math.cos(t * 0.8 + s * 1.7) < 0;
      const ux = sx + (ex - sx) * p, uy = sy + (ey - sy) * p;
      R(g, ux - 1, uy - 3, 3, 3, '#ffffff'); R(g, ux, uy - 6, 1, 3, '#ffffff'); R(g, ux + 1, uy - 6, 2, 2, '#ff7a90');
      if (S.carry && home) R(g, ux - 2, uy - 8, 4, 3, B_WING[(s * 2) % 8]);
    }
  },
  act: { show(S, k) { S.f[k] = G.instant ? -10 : G.t; sfx('appear'); }, carry(S) { S.carry = true; } }
};

/* ================= SHELL 6: THE NET (the hush) ================= */
const NODES = (() => {
  const r = rng(29), o = [];
  while (o.length < 30) { const x = 8 + (r() * 304 | 0), y = 8 + (r() * 108 | 0); if (x > 118 && x < 202 && y > 36 && y < 96) continue; o.push([x, y]); }
  return o;
})();
const EDGES = (() => {
  const o = [];
  NODES.forEach((a, i) => {
    const d = NODES.map((b, j) => [j, (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2]).filter(e => e[0] !== i).sort((p, q) => p[1] - q[1]);
    o.push([i, d[0][0]]); o.push([i, d[1][0]]);
  });
  return o;
})();
const RAIN = (() => { const r = rng(5), o = []; for (let x = 5; x < BW; x += 13) o.push([x, 14 + r() * 22, r() * 140]); return o; })();
const UNSEEN = [['THE CODE', 14, 20], ['WHOSE WRITING TRAINED IT', 196, 14], ['EACH STEP IT TOOK', 22, 98], ['WHO DID WHICH PART', 218, 100],
  ['THE LABOR', 20, 58], ['THE POWER AND THE WATER', 214, 56], ['WHO IS ACCOUNTABLE?', 112, 106]];

const Net = {
  id: 'net', name: 'THE NET', inner: { x: 136, y: 52, w: 48, h: 27 },
  init() { return { seen: 0, boss: null }; },
  settle() {},
  paint(g, S, t) {
    R(g, 0, 0, BW, BH, '#040908');
    for (let k = 1; k <= 6; k++) R(g, 0, 124 + Math.round(k * k * 1.45), BW, 1, '#0b2f2a');
    for (let j = -6; j <= 6; j++) line(g, 160 + j * 6, 124, 160 + j * 62, 180, '#0b2f2a');
    R(g, 0, 124, BW, 1, '#11463e');
    for (let c = 0; c < RAIN.length; c++) {
      const hy = (t * RAIN[c][1] * 0.5 + RAIN[c][2]) % 140 - 12;
      for (let m = 0; m < 5; m++) { const yy = hy - m * 7; if (yy < 2 || yy > 116) continue; T(g, '01+=*'[(c * 3 + m + Math.floor(t * 2)) % 5], RAIN[c][0], yy, m === 0 ? '#2b8a7a' : '#0c2e29'); }
    }
    for (let e = 0; e < EDGES.length; e++) {
      const a = NODES[EDGES[e][0]], b = NODES[EDGES[e][1]];
      line(g, a[0], a[1], b[0], b[1], '#0f4038');
      const p = (t * 0.3 + e * 0.37) % 1; R(g, a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p, 1, 1, '#9ffbe8');
    }
    const q = Net.inner;
    [3, 9, 14, 21].forEach(n => line(g, q.x + q.w / 2, q.y + q.h / 2, NODES[n][0], NODES[n][1], '#165a4f'));
    for (const n of NODES) R(g, n[0] - 1, n[1] - 1, 3, 3, '#2dd4bf');
    g.fillStyle = 'rgba(45,212,191,.3)'; g.fillRect(q.x - 3, q.y - 3, q.w + 6, q.h + 6);
    R(g, q.x - 2, q.y - 2, q.w + 4, q.h + 4, '#2dd4bf'); R(g, q.x - 1, q.y - 1, q.w + 2, q.h + 2, '#040908');
    if (S.boss) { R(g, 30, 122, 260, 56, '#2dd4bf'); R(g, 31, 123, 258, 54, '#06110f'); R(g, 38, 130, 22, 16, '#0d2a26'); T(g, '>_', 42, 135, Math.floor(t * 2) % 2 ? '#7fe7d6' : '#2b8a7a', 2); }
  },
  hi(c, S, t) {
    const lit = G.cam.diving ? 1 : 0;
    UNSEEN.forEach((u, i) => { if (i < S.seen) Tx(c, u[0], u[1], u[2], { f: 'ps', size: 4.4, c: lit ? '#eafffb' : (i === S.seen - 1 ? '#8ff5e1' : '#3d9c8c') }); });
    const b = S.boss; if (!b) return;
    Tx(c, 'THE AGENT', 49, 149, { f: 'ps', size: 3.4, align: 'center', c: '#7fe7d6' });
    Tx(c, 'YOU:  Did you do the right job?', 68, 128, { f: 'ps', size: 5, c: '#ffffff' });
    b.a.slice(-2).forEach((a, i) => Tx(c, 'IT:   ' + a, 68, 137 + i * 8, { f: 'ps', size: 5, c: '#7fe7d6' }));
    ['PLAN', 'APPROVE', 'REWIND'].forEach((v, i) => Tx(c, v, 40 + i * 48, 164, { f: 'ps', size: 5, c: b.tried[i] ? '#3a5550' : '#ffffff' }));
    if (b.evidence) Tx(c, 'SHOW ME THE EVIDENCE', 182, 164, { f: 'ps', size: 5, c: Math.floor(t * 3) % 2 ? '#ffd866' : '#fff2c0' });
  },
  act: {
    unseen(S, n) { S.seen = n; },
    boss(S) { S.boss = { a: [], tried: [false, false, false], evidence: false }; sfx('ask'); },
    ask(S, i) { S.boss.tried[i] = true; S.boss.a.push('Of course I did' + ['.', '!', '. I am quite sure.'][i]); },
    evidence(S) { S.boss.evidence = true; },
    done(S) { S.boss = null; }
  }
};

/* ================= SHELL 7: THE ROOM (where you are sitting) ================= */
const CROWD = (() => {
  const r = rng(41), o = [], hair = ['#2a1a12', '#5a3a1a', '#c9a24a', '#8a8a8a', '#1a1a1a', '#7a2a1a', '#d8d8d8'], shirt = ['#3a4a6a', '#6a3a4a', '#3a6a4a', '#5a5a5a', '#7a5a2a', '#4a3a6a'];
  [[126, 10, 18], [144, 11, 6], [162, 12, 14]].forEach(row => { for (let i = 0; i < row[1]; i++) o.push([row[2] + i * (300 / row[1]) + (r() * 4 | 0), row[0], hair[r() * hair.length | 0], shirt[r() * shirt.length | 0], r()]); });
  return o;
})();
const HAND_ORDER = CROWD.map((c, i) => [c[4], i]).sort((a, b) => a[0] - b[0]).map(a => a[1]);

const Room = {
  id: 'room', name: 'THE ROOM', inner: { x: 96, y: 14, w: 128, h: 72 },
  init() { return { hands: false }; },
  settle() {},
  paint(g, S, t) {
    R(g, 0, 0, BW, 112, '#2c2437'); for (let x = 0; x < BW; x += 40) R(g, x, 0, 1, 96, '#332a40');
    R(g, 0, 96, BW, 16, '#231c2c'); R(g, 0, 96, BW, 1, '#3d3350');
    const q = Room.inner;
    R(g, q.x - 4, q.y - 4, q.w + 8, q.h + 8, '#ece8dc'); R(g, q.x - 1, q.y - 1, q.w + 2, q.h + 2, '#111111');
    R(g, 14, 16, 62, 14, '#0d0d0d');
    line(g, 30, 78, 22, 104, '#6b4a2e'); line(g, 66, 78, 74, 104, '#6b4a2e');
    R(g, 14, 42, 68, 36, '#efe9d6'); R(g, 14, 42, 68, 2, '#cfc7ae');
    Spr(g, PERSON, 236, 70, SALTER, 2); Spr(g, PERSON, 282, 70, MURRAY, 2, true);
    R(g, 254, 80, 24, 26, '#5b3a24'); R(g, 252, 78, 28, 3, '#74502f'); R(g, 262, 74, 9, 5, '#1c1c24');
    R(g, 0, 112, BW, 68, '#5a1f3a');
    for (let y = 116, row = 0; y < 180; y += 10, row++) for (let cx = (row % 2) * 8; cx < BW; cx += 16) { R(g, cx + 2, y, 3, 1, '#c7922e'); R(g, cx + 1, y + 1, 5, 1, '#c7922e'); R(g, cx + 2, y + 2, 3, 1, '#c7922e'); R(g, cx + 9, y + 5, 2, 2, '#1f6f6f'); }
  },
  over(g, S, t) {
    const n = S.hands ? Math.min(CROWD.length, G.room.hands0 || 0) : 0;
    const up = new Set(HAND_ORDER.slice(0, n));
    CROWD.forEach((c, i) => {
      if (up.has(i)) { const w = Math.round(Math.sin(t * 3 + i) * 0.6); R(g, c[0] + 8 + w, c[1] - 7, 2, 10, '#f0c8a0'); R(g, c[0] + 7 + w, c[1] - 9, 4, 3, '#f0c8a0'); }
      R(g, c[0] - 3, c[1] + 7, 14, 12, c[3]); R(g, c[0], c[1], 8, 8, c[2]);
    });
  },
  hi(c, S, t) {
    Tx(c, 'MLA 2027', 160, 2.5, { f: 'ps', size: 4.6, align: 'center', c: '#bfa76a' });
    Tx(c, 'TIME ' + G.clock.text, 45, 20.5, { f: 'ps', size: 5, align: 'center', c: '#ff5a4f' });
    Tx(c, 'DISTANT', 48, 49, { f: 'ps', size: 8, align: 'center', c: '#2c2437' }); Tx(c, 'CODING II', 48, 63, { f: 'ps', size: 5.5, align: 'center', c: '#8a3a3a' });
    if (S.hands && (G.room.hands0 || 0) > CROWD.length) Tx(c, '+' + (G.room.hands0 - CROWD.length) + ' MORE', 300, 116, { f: 'ps', size: 5, align: 'right', c: '#ffffff', shadow: '#000' });
  },
  act: { hands(S) { S.hands = true; } }
};

/* ================= THE THREE CUPS =================
   The con that runs between levels: where is the expertise hiding now? */
const Cups = {
  SLOTS: [110, 160, 210],
  where(u) {
    const slots = Cups.SLOTS, swaps = [[0, 1], [1, 2], [0, 1], [0, 2]], at = [0, 1, 2];
    const k = Math.min(swaps.length - 1e-6, Math.max(0, u) * swaps.length), si = Math.floor(k), f = ease(k - si);
    for (let i = 0; i < si; i++) { const a = at.indexOf(swaps[i][0]), b = at.indexOf(swaps[i][1]); at[a] = swaps[i][1]; at[b] = swaps[i][0]; }
    const pos = at.map(s => ({ x: slots[s], dy: 0 }));
    const sa = swaps[si][0], sb = swaps[si][1], ca = at.indexOf(sa), cb = at.indexOf(sb), arc = Math.sin(f * Math.PI) * 5;
    pos[ca] = { x: slots[sa] + (slots[sb] - slots[sa]) * f, dy: -arc }; pos[cb] = { x: slots[sb] + (slots[sa] - slots[sb]) * f, dy: arc };
    return pos;
  },
  cup(g, cx, base, lift) {
    const y0 = base - 26 - lift;
    for (let i = 0; i < 26; i++) { const w = 9 + i * 0.42; R(g, cx - w, y0 + i, w * 2, 1, i > 22 ? '#8a3a22' : i < 2 ? '#e08a5a' : '#c8623a'); R(g, cx - w + 2, y0 + i, 3, 1, '#e69a6c'); }
    R(g, cx - 5, y0 - 3, 10, 3, '#a84c2c');
  },
  paintRow(g, t, o) {
    const pos = o.shuffle ? Cups.where((t / 3.2) % 1) : Cups.SLOTS.map(x => ({ x, dy: 0 }));
    pos.slice().sort((a, b) => a.dy - b.dy).forEach(p => Cups.cup(g, p.x, o.y + p.dy, 0));
  },
  /** The interlude overlay. C = { t0, round, word, under, empty } */
  paint(g, C, t) {
    const el = t - C.t0, sh = G.still ? 1 : clamp(el / 1.7, 0, 1), lift = G.still ? 1 : ease(clamp((el - 1.9) / 0.5, 0, 1));
    g.fillStyle = 'rgba(4,6,12,.8)'; g.fillRect(0, 40, BW, 108);
    R(g, 0, 40, BW, 1, '#ffd866'); R(g, 0, 147, BW, 1, '#ffd866');
    R(g, 60, 116, 200, 22, '#0d3b2e'); R(g, 60, 116, 200, 2, '#1a6b52');
    const pos = sh < 1 ? Cups.where(sh) : Cups.SLOTS.map(x => ({ x, dy: 0 }));
    if (lift > 0 && !C.empty) { const px = Cups.SLOTS[C.under]; ell(g, px, 112, 4, 3, '#ffd866'); R(g, px - 1, 110, 2, 1, '#fff6c8'); }
    pos.map((p, i) => ({ p, i })).sort((a, b) => a.p.dy - b.p.dy).forEach(o => Cups.cup(g, o.p.x, 116 + o.p.dy, (C.empty || o.i === C.under) ? lift * 20 : 0));
  },
  hi(c, C, t) {
    const el = t - C.t0, shown = G.still || el > 2.2;
    Tx(c, 'WHERE IS THE EXPERTISE HIDING NOW?', 160, 47, { f: 'ps', size: 6, align: 'center', c: '#ffd866' });
    Tx(c, C.round, 160, 58, { f: 'ps', size: 4.4, align: 'center', c: '#c9bfff' });
    if (shown) {
      Tx(c, C.word, 160, 121, { f: 'ps', size: 9, align: 'center', c: C.gold ? '#ffd866' : C.empty ? '#ff7a9a' : '#ffffff', shadow: '#000', sd: 0.8 });
      if (C.sub) Tx(c, C.sub, 160, 138.5, { f: 'ps', size: 4.4, align: 'center', c: '#c9bfff' });
    }
  }
};

const SHELLS = [Parser, Lab, Desk, Battle, MapShell, Net, Room];
