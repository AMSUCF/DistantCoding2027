/* shells-a.js: the attract screen and the first three shells.
   Each shell is a small game of its own genre. A shell has:
     init()            fresh state
     paint(g, S, t)    pixel art, under the inner screen
     hi(c, S, t)       sharp text and UI
     over(g, S, t)     pixel art that sits in front of everything
     update(S, dt)     animation
     settle(S)         finish any animation right now
     key(S, e), click(S, x, y)   real play, if someone wants to play it
     act.*             the moves the talk's script calls
   `inner` is where the previous shell is showing on a screen. */
'use strict';

const { R, T, S: Spr, line, ell, tri, rng, ghost, win, jwin, pal, PERSON, WALK, ARROW, FLY, SALTER, MURRAY } = Pix;
const sfx = (n, o) => { if (typeof Sound !== 'undefined' && !G.instant) Sound.fx(n, o); };

/* ================= ATTRACT: INSERT PROMPT ================= */
const Attract = {
  id: 'attract', name: 'INSERT PROMPT',
  init() { return { stars: (() => { const r = rng(12), o = []; for (let i = 0; i < 70; i++) o.push([r() * BW, r() * 120, r() * 6]); return o; })() }; },
  paint(g, S, t) {
    const sky = ['#0b0820', '#120c30', '#1c1244', '#2a1858', '#3a1d62'];
    for (let i = 0; i < 5; i++) R(g, 0, i * 26, BW, 26, sky[i]);
    for (const s of S.stars) if (Math.sin(t * 1.5 + s[2]) > -0.2) R(g, s[0], s[1], 1, 1, '#cfc8ff');
    R(g, 0, 130, BW, 50, '#0d3b2e'); R(g, 0, 130, BW, 2, '#1a6b52');
    for (let x = -20; x < BW + 20; x += 24) line(g, 160 + (x - 160) * 0.5, 132, x * 1.6 - 96, 180, '#11503e');
    Cups.paintRow(g, t, { y: 126, shuffle: true });
  },
  hi(c, S, t) {
    Tx(c, 'SHELL GAME', 160, 18, { f: 'ps', size: 26, align: 'center', c: '#ffd866', shadow: '#7a2a4a', sd: 1.5 });
    Tx(c, 'DISTANT CODING II', 160, 50, { f: 'ps', size: 8, align: 'center', c: '#7fe7d6' });
    Tx(c, 'A TALK THE ROOM PLAYS', 160, 62, { f: 'sk', size: 6, align: 'center', c: '#c9bfff' });
    if (S.scores) {
      Tx(c, 'HIGH SCORES', 160, 76, { f: 'ps', size: 5, align: 'center', c: '#ff7a9a' });
      Tx(c, '1ST  MLA 2026  SALTER + FAN  .....  2 THINGS BUILT LIVE', 160, 85, { size: 5, align: 'center', c: '#ffffff' });
      Tx(c, '2ND  MLA 2027  SALTER + MURRAY  ..  ' + (G.clock.started ? 'IN PROGRESS' : 'INSERT PROMPT'), 160, 92, { size: 5, align: 'center', c: '#ffd866' });
    }
    if (!G.clock.started) {
      if (Math.floor(t * 2) % 2) Tx(c, 'INSERT PROMPT', 160, 158, { f: 'ps', size: 8, align: 'center', c: '#ffffff' });
      Tx(c, 'PRESS ANY KEY, OR CLICK', 160, 170, { size: 5, align: 'center', c: '#8fd9c8' });
    }
  },
  act: { scores(S) { S.scores = true; } }
};

/* ================= SHELL 1: THE PARSER =================
   A real one. It reads what you type. In the old mode it knows a short list
   of words. In the wake mode you are the agent, and it takes sentences. */
const MODULES = ['NLTK', 'PANDAS', 'RE', 'CSV', 'OS', 'SYS'];

const OLD_VERBS = {
  LOOK: () => ['You are standing at a command line. There is a corpus here.', 'There are no exits that you can see.'],
  EXAMINE: (S, w) => (/CORPUS/.test(w.join(' ')) ? ['It is four hundred novels in plain text. It is very heavy.'] : ['You see nothing special.']),
  TAKE: (S, w) => (/CORPUS/.test(w.join(' ')) ? ["You can't carry that much text by hand."] : ["You can't take that."]),
  INVENTORY: () => ['You are carrying: a research question. A deadline.'],
  HELP: () => ['Try the manual. The manual is six hundred pages. It is not here.'],
  READ: (S, w) => (/CORPUS/.test(w.join(' ')) ? ['Reading four hundred novels will take you eleven years.', 'A program could do it. You would have to write the program.'] : ['There is nothing like that to read.']),
  OPEN: () => ['It is already open. That is not the problem.'],
  RUN: () => ['Run what? You have not written anything.'],
  COMPILE: () => ['There is nothing to compile.'],
  HIRE: () => ['You have no budget line for that.'],
  QUIT: () => ["You can't. You have a deadline."],
  GO: () => ["You can't go that way."],
  XYZZY: () => ['Nothing happens. That was a different cave.'],
  RESTART: (S) => { S.dead = false; S.lines = []; return ['You are standing at a command line. There is a corpus here.']; },
  RESTORE: () => ['You never saved. Nobody told you about saving.']
};
const ALIAS = { L: 'LOOK', X: 'EXAMINE', GET: 'TAKE', I: 'INVENTORY', N: 'GO', S: 'GO', E: 'GO', W: 'GO', NORTH: 'GO', SOUTH: 'GO', EAST: 'GO', WEST: 'GO', LS: 'LOOK', DIR: 'LOOK', CAT: 'READ' };

function die(S) { S.dead = true; return ['', '*** You have died of a typo. ***', '', 'Would you like to RESTORE, RESTART, or HIRE A DEVELOPER?']; }

/** Anything that looks like program code gets treated like program code. */
function runCode(S, text) {
  const m = text.match(/^\s*import\s+(\w+)\s*$/i);
  if (m) return MODULES.includes(m[1].toUpperCase())
    ? ['(Nothing visibly happens. That is how you know it worked.)']
    : ["ModuleNotFoundError: No module named '" + m[1].toLowerCase() + "'"].concat(die(S));
  const p = text.match(/^\s*print\s*\(\s*["'](.*)["']\s*\)\s*$/i);
  if (p) return [p[1]];
  return ['  File "<stdin>", line 1', 'SyntaxError: invalid syntax'].concat(die(S));
}

// >>> excerpt
// The old parser knows a short list of words. It reads the
// first word you typed. If that word is not on its list,
// this is all it can say. It has no idea what you wanted.
function understandOld(S, text) {
  const words = text.trim().toUpperCase().split(/\s+/);
  const verb = ALIAS[words[0]] || words[0];
  if (!OLD_VERBS[verb]) {
    return ['I don\'t know the word "' + words[0] + '".'];
  }
  return OLD_VERBS[verb](S, words.slice(1));
}
// <<< excerpt

/** The wake mode. You are the agent now, in a folder somebody else set up. */
function understandWake(S, text) {
  const up = text.trim().toUpperCase(), words = up.split(/\s+/), verb = ALIAS[words[0]] || words[0];
  const meta = typeof META !== 'undefined' ? META : { files: [], texts: {}, commits: [] };
  if (verb === 'LOOK') return ['You are in a folder. Somebody else made it.', ''].concat(
    meta.files.map(f => '  ' + f.path.padEnd(20) + String(f.lines).padStart(5) + ' lines'));
  if (verb === 'READ' || verb === 'OPEN') {
    const want = words.slice(1).join(' ').replace(/"/g, '');
    const key = Object.keys(meta.texts).find(k => k.toUpperCase() === want);
    return key ? meta.texts[key] : ['That file is here. This terminal prints two of them:', '  ' + Object.keys(meta.texts).join('   ')];
  }
  if (verb === 'PWD') return ['/home/someone-else/DistantCoding2027'];
  if (verb === 'WHOAMI') return ['You are the agent. Nobody told you much else.'];
  if (up === 'GIT LOG') return meta.commits.slice(-8).map(c => c.date + '  ' + c.msg);
  if (words.length >= 4) return ['I understand.', 'That is a sentence, not a command. That is fine now.'];
  return ['I can work with that. Say more: what is it for?'];
}

const Parser = {
  id: 'parser', name: 'THE PARSER', inner: null,
  init() { return { mode: 'old', lines: [], input: '', typing: null, dead: false }; },
  print(S, s, k) { for (const l of wrap(s, 62)) S.lines.push({ s: l, k: k || 'o' }); if (S.lines.length > 200) S.lines.splice(0, 50); },
  /** Run one command through the real parser and print what it says. */
  submit(S, text, real) {
    text = text.trim(); if (!text) return;
    Parser.print(S, '> ' + text.toUpperCase(), 'i');
    (real ? G.room.extra : G.n).typed++;
    const looksLikeCode = /^(import|from|def|print|for|if|while)\b|[()=;{}]/i.test(text);
    const out = S.mode === 'wake' ? understandWake(S, text) : looksLikeCode ? runCode(S, text) : understandOld(S, text);
    const bad = S.mode !== 'wake' && (out[0].startsWith("I don't know") || S.dead);
    for (const l of out) Parser.print(S, l, l.startsWith('***') ? 'd' : bad && l ? 'e' : 'o');
    Parser.print(S, '');
    sfx(bad ? 'error' : 'ok');
  },
  update(S, dt) {
    const ty = S.typing; if (!ty) return;
    ty.acc += dt * 20;
    while (ty.acc >= 1 && ty.i < ty.text.length) { ty.acc -= 1; ty.i++; S.input = ty.text.slice(0, ty.i); sfx('key'); }
    if (ty.i >= ty.text.length) { ty.hold = (ty.hold || 0) + dt; if (ty.hold > 0.35) Parser.settle(S); }
  },
  settle(S) { if (!S.typing) return; const text = S.typing.text; S.typing = null; S.input = ''; Parser.submit(S, text); },
  key(S, e) {
    if (S.typing) return false;
    if (e.key === 'Enter' && S.input) { const v = S.input; S.input = ''; Parser.submit(S, v, true); return true; }
    if (e.key === 'Backspace' && S.input) { S.input = S.input.slice(0, -1); return true; }
    if (e.key === ' ' && S.input) { S.input += ' '; return true; }
    if (e.key.length === 1 && e.key !== ' ' && !e.shiftKey && S.input.length < 58) { S.input += e.key; sfx('key'); return true; }
    return false;
  },
  paint(g, S, t) {
    R(g, 0, 0, BW, BH, S.mode === 'wake' ? '#0c0702' : '#020a04');
    const glow = S.mode === 'wake' ? 'rgba(255,176,0,.05)' : 'rgba(51,208,99,.05)';
    g.fillStyle = glow; g.fillRect(6, 4, BW - 12, BH - 8);
    const by = (t * 30) % 220 - 20; g.fillStyle = 'rgba(255,255,255,.025)'; g.fillRect(0, by, BW, 14);
  },
  hi(c, S, t) {
    const wake = S.mode === 'wake';
    const col = wake ? { o: '#ffb000', i: '#ffe0a0', h: '#fff2cc', e: '#ff8a5c', d: '#ffffff', q: '#7fe7d6' }
                     : { o: '#33d063', i: '#a8ffc4', h: '#d6ffe2', e: '#ffd866', d: '#ffffff', q: '#7fe7d6' };
    const rows = 13, shown = S.lines.slice(-rows);
    let y = 7;
    for (const l of shown) {
      const blink = l.k === 'd' && Math.floor(t * 3) % 2 === 0;
      if (!blink) Tx(c, l.s, 10, y, { f: 'vt', size: 11, c: col[l.k] || col.o });
      y += 11.5;
    }
    Tx(c, '> ' + S.input.toUpperCase(), 10, y, { f: 'vt', size: 11, c: col.i });
    if (Math.floor(t * 2.5) % 2) { c.fillStyle = col.i; c.fillRect(10 + (S.input.length + 2) * 4.4 + 0.5, y + 1.5, 4, 8); }
  },
  over(g, S, t) { g.fillStyle = 'rgba(0,0,0,.2)'; for (let y = 0; y < BH; y += 2) g.fillRect(0, y, BW, 1); },
  act: {
    clear(S) { S.lines = []; S.input = ''; S.typing = null; },
    print(S, lines, k) { for (const l of [].concat(lines)) Parser.print(S, l, k); },
    /** Type a command the way a person would, then let the parser answer. */
    type(S, text) { if (G.instant) Parser.submit(S, text); else { S.input = ''; S.typing = { text, i: 0, acc: 0 }; } },
    mode(S, m) { S.mode = m; S.dead = false; }
  }
};

/* ================= SHELL 2: THE TOOLBOX (point and click) ================= */
const LAB_VERBS = [['OPEN', 'RUN', 'EXPORT'], ['LOOK AT', 'USE', 'CLEAN DATA'], ['PICK UP', 'DEBUG', 'WORD CLOUD']];
const LAB_INV = ['TWINE', 'TRACERY', 'BITSY', 'VOYANT', 'GRANT APPLICATION'];
const LAB_SPOTS = [
  { n: 'MONITOR', x: 114, y: 34, w: 92, h: 56 }, { n: 'BOOKSHELF', x: 16, y: 14, w: 70, h: 50 },
  { n: 'WINDOW', x: 244, y: 20, w: 52, h: 44 }, { n: 'POSTER', x: 96, y: 10, w: 36, h: 13 }
];
const LAB_SAY = {
  'LOOK AT MONITOR': "A parser. It still doesn't know the word MAKE.",
  'LOOK AT BOOKSHELF': 'Manuals. You have read the first chapter of each.',
  'LOOK AT WINDOW': 'It is 1987 out there. It is always 1987 out there.',
  'LOOK AT POSTER': 'EST. 1987. The lab is older than most of its users.',
  'LOOK AT PROJECT': 'The thing you actually wanted to build. It has no body yet.',
  'PICK UP PROJECT': "You can't carry an idea. You can only fund one.",
  'USE TWINE': 'A story with branching links. That works beautifully.',
  'USE TRACERY': 'A grammar that writes sentences. That works.',
  'USE BITSY': 'A tiny world you can walk around in. Lovely.',
  'USE VOYANT': 'A word cloud appears. Just like that.',
  'OPEN MONITOR': 'You are not that kind of doctor.',
  'USE GRANT APPLICATION WITH PROJECT': "That doesn't seem to work."
};
const BOOKS = (() => {
  const r = rng(7), out = [], cols = ['#b5524a', '#4a7fb5', '#c9a24a', '#5aa36b', '#8a5ab5', '#c97a4a'];
  for (let s = 0; s < 2; s++) { let x = 18; while (x < 82) { const w = 3 + (r() * 3 | 0), h = 9 + (r() * 7 | 0); out.push([s, x, w, h, cols[r() * cols.length | 0]]); x += w + 1; } }
  return out;
})();

const Lab = {
  id: 'lab', name: 'THE TOOLBOX', inner: { x: 120, y: 39, w: 80, h: 45 },
  init() { return { hero: { x: 58, tx: 58 }, verb: null, a: null, sentence: '', msg: '', ghosts: [], hot: -1 }; },
  /** Finish a sentence like LOOK AT MONITOR and say what happens. */
  resolve(S, verb, a, b) {
    S.sentence = verb + ' ' + a + (b ? ' WITH ' + b : '');
    const key = S.sentence;
    S.msg = LAB_SAY[key] || (verb === 'WORD CLOUD' ? 'A word cloud appears. Just like that.'
      : verb === 'DEBUG' ? 'There is nothing in here you are allowed to open.'
      : verb === 'EXPORT' ? 'Exported, in a format nothing else reads.' : "That doesn't seem to work.");
    S.verb = null; S.a = null;
    sfx(S.msg.startsWith("That doesn't") ? 'error' : 'ok');
  },
  pick(S, name, x) {
    G.room.extra.clicked++;
    if (x !== undefined) S.hero.tx = clamp(x, 24, 296);
    if (!S.verb) { S.verb = 'LOOK AT'; }
    if (S.verb === 'USE' && !S.a && LAB_INV.includes(name) && name === 'GRANT APPLICATION') { S.a = name; S.sentence = 'USE ' + name + ' WITH'; return; }
    if (S.a) Lab.resolve(S, S.verb, S.a, name); else Lab.resolve(S, S.verb, name);
  },
  click(S, x, y) {
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      if (x >= 8 + c * 62 && x < 68 + c * 62 && y >= 146 + r * 10 && y < 156 + r * 10) {
        S.verb = LAB_VERBS[r][c]; S.a = null; S.sentence = S.verb; S.msg = ''; G.room.extra.clicked++; sfx('click'); return true;
      }
    }
    for (let k = 0; k < 5; k++) if (x >= 198 + k * 24 && x < 220 + k * 24 && y >= 146 && y < 174) { Lab.pick(S, LAB_INV[k]); return true; }
    for (const gh of S.ghosts) if (Math.abs(x - gh.x - 7) < 10 && Math.abs(y - gh.y - 7) < 10) { Lab.pick(S, 'PROJECT', gh.x); return true; }
    for (const h of LAB_SPOTS) if (x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h) { Lab.pick(S, h.n, h.x + h.w / 2); return true; }
    return false;
  },
  update(S, dt) {
    const d = S.hero.tx - S.hero.x;
    if (Math.abs(d) > 0.5) S.hero.x += Math.sign(d) * Math.min(Math.abs(d), dt * 46);
    for (const gh of S.ghosts) { gh.a = Math.min(0.9, gh.a + dt * 0.8); gh.ph += dt; gh.x += (gh.tx - gh.x) * dt * 0.8; }
  },
  settle(S) { S.hero.x = S.hero.tx; for (const gh of S.ghosts) { gh.a = 0.9; gh.x = gh.tx; } },
  paint(g, S, t) {
    R(g, 0, 0, BW, 104, '#2a1f47');
    for (let x = 4; x < BW; x += 8) R(g, x, 0, 1, 100, '#2f2450');
    R(g, 0, 100, BW, 4, '#1b1430'); R(g, 0, 104, BW, 28, '#4a3424');
    for (let y = 109; y < 132; y += 6) R(g, 0, y, BW, 1, '#3d2a1c');
    R(g, 244, 20, 52, 44, '#1b1430'); R(g, 247, 23, 46, 38, '#0d1b3a');
    R(g, 277, 29, 8, 8, '#f4f1c9'); R(g, 254, 30, 1, 1, '#fff'); R(g, 262, 48, 1, 1, '#fff'); R(g, 288, 52, 1, 1, '#fff');
    R(g, 269, 23, 2, 38, '#1b1430'); R(g, 247, 41, 46, 2, '#1b1430');
    R(g, 16, 30, 70, 3, '#6b4a2e'); R(g, 16, 60, 70, 3, '#6b4a2e');
    for (const b of BOOKS) R(g, b[1], (b[0] ? 60 : 30) - b[3], b[2], b[3], b[4]);
    R(g, 96, 10, 36, 13, '#e8d9a8'); T(g, 'EST.1987', 98, 14, '#2a1f47');
    R(g, 100, 92, 120, 6, '#7a5533'); R(g, 104, 98, 4, 24, '#5c3f26'); R(g, 212, 98, 4, 24, '#5c3f26');
    R(g, 114, 34, 92, 56, '#cfc8b0'); R(g, 118, 37, 84, 49, '#16161a'); R(g, 150, 90, 20, 2, '#a8a189');
    R(g, 196, 86, 3, 2, Math.floor(t * 2) % 2 ? '#5dff8a' : '#2a6a3a');
    R(g, 0, 132, BW, 48, '#120d16'); R(g, 0, 132, BW, 1, '#5b4a8a');
    for (let k = 0; k < 5; k++) { R(g, 198 + k * 24, 146, 22, 28, '#3a2c5a'); R(g, 199 + k * 24, 147, 20, 26, '#1c1430'); }
    // inventory icons: a link, a branching rule, a tiny room, a cloud, a form
    const ix = (k) => 201 + k * 24;
    R(g, ix(0) + 3, 152, 4, 4, '#7fb0ff'); R(g, ix(0) + 10, 158, 4, 4, '#7fb0ff'); line(g, ix(0) + 6, 155, ix(0) + 10, 159, '#7fb0ff');
    R(g, ix(1) + 8, 150, 1, 6, '#9be08a'); line(g, ix(1) + 8, 156, ix(1) + 3, 162, '#9be08a'); line(g, ix(1) + 8, 156, ix(1) + 13, 162, '#9be08a');
    R(g, ix(2) + 3, 151, 11, 11, '#ffb0d0'); R(g, ix(2) + 5, 153, 7, 7, '#1c1430'); R(g, ix(2) + 8, 156, 2, 2, '#ffb0d0');
    ell(g, ix(3) + 8, 157, 6, 4, '#c9bfff'); ell(g, ix(3) + 5, 155, 3, 3, '#c9bfff');
    R(g, ix(4) + 4, 150, 10, 13, '#efe9d6'); for (let i = 0; i < 4; i++) R(g, ix(4) + 6, 152 + i * 3, 6, 1, '#8a7a5a');
  },
  hi(c, S, t) {
    Tx(c, S.sentence || 'WALK TO', 8, 135.5, { f: 'ps', size: 5, c: '#ffcc44' });
    for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) {
      const v = LAB_VERBS[r][k];
      Tx(c, v, 8 + k * 62, 147.5 + r * 10, { f: 'ps', size: 5, c: v === S.verb ? '#ffffff' : '#55d6c2' });
    }
    const short = ['TWINE', 'TRACERY', 'BITSY', 'VOYANT', 'GRANT'];
    for (let k = 0; k < 5; k++) Tx(c, short[k], 209 + k * 24, 166.5, { size: 3.6, align: 'center', c: S.a === LAB_INV[k] ? '#ffffff' : '#e8d9a8' });
    if (S.msg) {
      const ls = wrap(S.msg, 44), w = Math.max(...ls.map(l => l.length)) * 5 + 10, h = ls.length * 8 + 5;
      c.fillStyle = 'rgba(12,8,24,.92)'; c.fillRect(160 - w / 2, 4, w, h);
      c.fillStyle = '#ffcc44'; c.fillRect(160 - w / 2, 4, w, 0.6); c.fillRect(160 - w / 2, 4 + h - 0.6, w, 0.6);
      ls.forEach((l, i) => Tx(c, l, 160, 7.5 + i * 8, { f: 'ps', size: 5, align: 'center', c: '#ffffff' }));
    }
    for (const gh of S.ghosts) if (gh.label) Tx(c, gh.label, gh.x + 7, gh.y + 17 + Math.sin(gh.ph * 1.7) * 3, { size: 4.6, align: 'center', c: 'rgba(244,251,255,' + (gh.a * 0.9) + ')' });
  },
  over(g, S, t) {
    const walking = Math.abs(S.hero.tx - S.hero.x) > 0.5;
    Spr(g, walking && Math.floor(t * 8) % 2 ? WALK : PERSON, S.hero.x, 90, SALTER, 2, S.hero.tx < S.hero.x - 0.5);
    for (const gh of S.ghosts) ghost(g, gh.x, gh.y + Math.sin(gh.ph * 1.7) * 3, 2, gh.a);
  },
  act: {
    walk(S, x) { S.hero.tx = x; },
    say(S, sentence, msg) { S.sentence = sentence; S.msg = msg || ''; },
    /** Click a verb and then one or two things, as the script. */
    use(S, verb, a, b, x) { G.n.clicked += b ? 3 : 2; if (x) S.hero.tx = x; Lab.resolve(S, verb, a, b); },
    ghosts(S, labels) {
      const spots = [[226, 60], [40, 74], [150, 6], [286, 78], [92, 68], [200, 12]];
      for (const label of labels) { const p = spots[S.ghosts.length % spots.length]; S.ghosts.push({ x: p[0] > 160 ? 330 : -20, tx: p[0], y: p[1], a: 0, ph: S.ghosts.length * 1.3, label }); }
      sfx('ghost');
    }
  }
};

/* ================= SHELL 3: THE CHATBOT (a 90s desktop) ================= */
const REEL = ['SLOP', 'SLOP', 'ALMOST', 'SLOP', 'SORRY!', 'SLOP', 'OK?'];

const Desk = {
  id: 'desk', name: 'THE CHATBOT', inner: { x: 34, y: 21, w: 144, h: 81 },
  init() { return { chat: [], reels: ['----', '----', '----'], spin: 0, land: null, pulls: 0, carry: null, laps: 0, err: 0, box: false }; },
  pull(S, land) {
    if (S.spin > 0) return;
    const r = () => REEL[Math.floor(Math.random() * REEL.length)];
    S.land = land || [r(), r(), r()]; S.pulls++;
    if (G.instant) { S.reels = S.land; return; }
    S.spin = 1.3; sfx('reel');
  },
  /** One lap of the human clipboard: code over, error back. */
  lap(S, real) {
    if (G.instant) { S.laps++; G.n.pasted += 2; return; }
    if (!S.carry) S.carry = { p: 0, dir: 1, real: !!real };
  },
  click(S, x, y) {
    if (x >= 194 && x < 312 && y >= 116 && y < 146) { Desk.pull(S); return true; }
    if (x >= 194 && x < 312 && y >= 34 && y < 114) { Desk.lap(S, true); return true; }
    return false;
  },
  update(S, dt) {
    if (S.spin > 0) { S.spin -= dt; if (S.spin <= 0) { S.reels = S.land; sfx(S.land.includes('ALMOST') ? 'almost' : 'error'); } }
    S.err = Math.max(0, S.err - dt);
    const c = S.carry;
    if (c) {
      c.p += dt * 0.75;
      if (c.p >= 1) {
        (c.real ? G.room.extra : G.n).pasted++;
        if (c.dir === 1) { S.err = 1.2; sfx('error'); S.carry = { p: 0, dir: -1, real: c.real }; } else { S.laps++; S.carry = null; sfx('click'); }
      }
    }
  },
  settle(S) {
    if (S.spin > 0) { S.spin = 0; S.reels = S.land; }
    if (S.carry) { (S.carry.real ? G.room.extra : G.n).pasted += S.carry.dir === 1 ? 2 : 1; S.laps++; S.carry = null; }
  },
  paint(g, S, t) {
    R(g, 0, 0, BW, BH, '#0f7a7a');
    const icons = ['#e8d9a8', '#9fb4ff', '#ffffff', '#b0b0b0'];
    for (let i = 0; i < 4; i++) { R(g, 7, 10 + i * 28, 14, 11, '#0a4f4f'); R(g, 8, 11 + i * 28, 12, 9, icons[i]); }
    win(g, 30, 8, 152, 99, true);
    const q = Desk.inner; R(g, q.x - 1, q.y - 1, q.w + 2, q.h + 2, '#000000');
    win(g, 190, 22, 124, 128, false); R(g, 193, 34, 118, 113, '#ffffff');
    for (let k = 0; k < 3; k++) { R(g, 196 + k * 38, 127, 36, 15, '#404040'); R(g, 197 + k * 38, 128, 34, 13, '#fff8dc'); }
    if (S.box) {
      R(g, 40, 114, 22, 28, '#5a2d0c'); R(g, 42, 116, 18, 24, '#7a431a');
      R(g, 46, 120, 10, 7, '#2e8b3d'); R(g, 48, 118, 6, 3, '#3fae52'); R(g, 49, 127, 4, 6, '#9fd08a'); R(g, 44, 124, 14, 4, '#4a2408');
    }
    R(g, 0, 166, BW, 14, '#c0c0c0'); R(g, 0, 166, BW, 1, '#ffffff');
    R(g, 2, 168, 30, 10, '#d8d8d8'); R(g, 2, 177, 30, 1, '#404040'); R(g, 31, 168, 1, 10, '#404040');
    R(g, 36, 168, 42, 10, '#a8a8a8'); R(g, 82, 168, 46, 10, '#d8d8d8'); R(g, 282, 168, 36, 10, '#b0b0b0');
  },
  hi(c, S, t) {
    ['CORPUS', 'TOOLS', 'README', 'BIN'].forEach((n, i) => Tx(c, n, 14, 23 + i * 28, { size: 4, align: 'center', c: '#ffffff' }));
    Tx(c, 'LAB.EXE', 35, 12, { f: 'ps', size: 4.5, c: '#ffffff' }); Tx(c, 'CHATBOT', 195, 26, { f: 'ps', size: 4.5, c: '#ffffff' });
    Tx(c, 'x', 173.5, 11.5, { f: 'ps', size: 5, c: '#000' }); Tx(c, 'x', 305.5, 25.5, { f: 'ps', size: 5, c: '#000' });
    let y = 37;
    for (const m of S.chat.slice(-4)) {
      Tx(c, m.who + ': ' + m.s, 196, y, { size: 5, c: m.who === 'YOU' ? '#000000' : '#000080' }); y += 8;
      if (m.code) {
        c.fillStyle = '#101010'; c.fillRect(196, y, 112, m.code.length * 7 + 3);
        m.code.forEach((l, i) => Tx(c, l, 199, y + 2 + i * 7, { f: 'vt', size: 7, c: '#33d063' })); y += m.code.length * 7 + 6;
      }
    }
    Tx(c, 'PULL TO GENERATE', 252, 119, { f: 'ps', size: 4.5, align: 'center', c: '#505050' });
    for (let k = 0; k < 3; k++) {
      const w = S.spin > 0 ? REEL[(Math.floor(t * (14 + k * 5)) + k * 2) % REEL.length] : S.reels[k];
      Tx(c, w, 214 + k * 38, 132, { f: 'ps', size: 4.5, align: 'center', c: w === 'SLOP' ? '#a03020' : w === '----' ? '#999' : '#205020' });
    }
    if (S.err > 0) { c.fillStyle = 'rgba(160,20,20,' + Math.min(0.85, S.err) + ')'; c.fillRect(60, 48, 92, 22); Tx(c, 'ERROR ON LINE 1', 106, 56, { f: 'ps', size: 5, align: 'center', c: '#ffffff' }); }
    if (S.box) { Tx(c, 'CHOCO-BROC', 51, 145, { f: 'ps', size: 4, align: 'center', c: '#ffffff' }); Tx(c, 'THE FUN WAY TO LEARN!', 51, 152, { size: 4, align: 'center', c: '#bfeaea' }); }
    if (S.laps || S.carry) Tx(c, 'LAPS: ' + S.laps, 126, 112, { f: 'ps', size: 5, align: 'center', c: '#ffffff', shadow: '#064040' });
    Tx(c, 'START', 17, 170.5, { f: 'ps', size: 4.5, align: 'center', c: '#000' });
    Tx(c, 'LAB.EXE', 57, 171, { size: 4.5, align: 'center', c: '#000' }); Tx(c, 'CHATBOT', 105, 171, { size: 4.5, align: 'center', c: '#000' });
    Tx(c, '11:59 PM', 300, 171, { size: 4.5, align: 'center', c: '#000' });
  },
  over(g, S, t) {
    const c = S.carry;
    const p = c ? ease(clamp(c.p, 0, 1)) : 0;
    const mx = c ? (c.dir === 1 ? 200 - p * 96 : 104 + p * 96) : 180, my = c ? 108 - Math.abs(Math.sin(p * Math.PI)) * 10 : 112;
    if (c) {
      R(g, mx + 5, my + 6, 16, 9, '#101010');
      R(g, mx + 7, my + 8, 9, 1, c.dir === 1 ? '#33d063' : '#ff6b5a'); R(g, mx + 7, my + 11, 12, 1, c.dir === 1 ? '#33d063' : '#ff6b5a');
      T(g, c.dir === 1 ? 'CODE' : 'ERROR', mx + 3, my + 17, '#ffffff');
    }
    Spr(g, ARROW, mx, my, { K: '#000000', W: '#ffffff' });
  },
  act: {
    chat(S, who, s, code) { S.chat.push({ who, s, code }); sfx(who === 'BOT' ? 'ok' : 'key'); },
    pull(S, land) { Desk.pull(S, land); },
    lap(S) { Desk.lap(S); },
    box(S) { S.box = true; }
  }
};
