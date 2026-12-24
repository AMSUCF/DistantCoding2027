/* game.js: the engine.
   - The camera: seven shells nested inside one another, drawn live at any zoom.
   - The director: one press runs one beat of the talk. Going back or jumping
     rebuilds the game by replaying every earlier beat instantly, so it can
     never get into a state the script did not make.
   - The room: hands, votes and the quest choice are kept, and survive a reload.
   - Nothing here can stall the talk. Every beat advances on one press, and
     errors in a shell are caught and logged instead of stopping the show. */
'use strict';

const $ = (id) => document.getElementById(id);
const TALK = 15 * 60;
const VERBS = ['TYPE', 'CLICK', 'PASTE', 'APPROVE', 'ORCHESTRATE', 'READ'];
const LEVELS = ['PARSER', 'TOOLBOX', 'CHATBOT', 'AGENT', 'GUILD', 'NET', 'ROOM'];
const LOST = ['', 'the code', 'whose writing', 'each step', 'who did what', 'labor power water', ''];
const SND = ['parser', 'lab', 'desk', 'battle', 'map', 'net', 'room'];

const G = {
  t: 0, instant: false, still: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  s: {}, n: { typed: 0, clicked: 0, pasted: 0 }, fx: {}, cups: null, input: null, issues: [],
  room: { hands0: null, quest: 0, votes: {}, clockStart: null, extra: { typed: 0, clicked: 0, pasted: 0 } },
  /** Scripted actions plus whatever the room really did. */
  did(k) { return G.n[k] + ((G.room.extra && G.room.extra[k]) || 0); },
  cam: { mode: 'attract', z: 0, from: 0, to: 0, t: 0, dur: 0, diving: false },
  clock: { started: false, text: '15:00', left: TALK },
  startClock() { if (!G.instant || !G.room.clockStart) { G.room.clockStart = Date.now(); save(); } }
};

const issue = (where, e) => { const m = where + ': ' + (e && e.message || e); if (!G.issues.includes(m)) { G.issues.push(m); console.error('[shell game] ' + m, e); } };
const safe = (where, fn) => { try { return fn(); } catch (e) { issue(where, e); } };
function save() { try { localStorage.setItem('shellgame.room', JSON.stringify(G.room)); } catch (e) { /* private mode */ } }
function load() { try { const r = JSON.parse(localStorage.getItem('shellgame.room') || 'null'); if (r && r.votes) G.room = Object.assign(G.room, r); } catch (e) { /* ignore */ } if (!G.room.extra) G.room.extra = { typed: 0, clicked: 0, pasted: 0 }; }

/* ---------------- the quest: a real agent working during the talk ---------------- */
const Quest = {
  live: false, forced: false, commits: [], url: null,
  poll() {
    if (Quest.forced || location.protocol === 'file:') { Quest.live = false; return; }
    fetch('quest/status.json?' + Date.now()).then(r => (r.ok ? r.json() : Promise.reject())).then(j => {
      // LIVE only while the watcher is still writing: a stale file must never be shown as live.
      Quest.live = !!(j && j.live && j.updated && Date.now() - Date.parse(j.updated) < 15000); Quest.commits = (j && j.commits) || []; Quest.url = (j && j.url) || null;
    }).catch(() => { Quest.live = false; });
  },
  /** The rehearsed build for the quest the room chose. */
  rehearsal() { const m = typeof META !== 'undefined' && META.quests && META.quests[(G.room.quest || 1) - 1]; return m || { steps: [], built: false }; },
  /** The steps to show. When nothing is live, the rehearsal's own log, paced by the clock. */
  steps(all) {
    if (Quest.live) return Quest.commits.map(c => c.msg);
    const st = Quest.rehearsal().steps; if (all) return st;
    const el = G.room.clockStart ? (Date.now() - G.room.clockStart) / 1000 : 0;
    return st.slice(0, clamp(Math.floor(el / (720 / Math.max(1, st.length))), 0, st.length));
  },
  count() { return G.room.quest ? Quest.steps().length : 0; }
};

/* ---------------- drawing: shells inside shells ---------------- */
let cv, cx, bufs = [], atBuf, cupBuf;
function mkbuf() { const c = document.createElement('canvas'); c.width = BW; c.height = BH; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; return { c, g }; }

/** The camera's rectangle in shell k: u=0 is tight on its inner screen, u=1 is the whole shell. */
function viewRect(k, u) {
  const q = SHELLS[k].inner, w = q.w * Math.pow(BW / q.w, u), f = (w - q.w) / (BW - q.w);
  return { x: q.x * (1 - f), y: q.y * (1 - f), w, h: w * BH / BW };
}

/** Draw shell k, and inside its screen the shell below it, and so on down. */
function drawLevel(c, k, wpx) {
  const sh = SHELLS[k], S = G.s[k], b = bufs[k];
  safe(sh.id + '.paint', () => sh.paint(b.a.g, S, G.t));
  c.imageSmoothingEnabled = wpx < BW * 1.5;
  c.drawImage(b.a.c, 0, 0);
  if (k > 0) {
    const q = sh.inner, w2 = wpx * q.w / BW;
    if (w2 > 5) { c.save(); c.beginPath(); c.rect(q.x, q.y, q.w, q.h); c.clip(); c.translate(q.x, q.y); c.scale(q.w / BW, q.h / BH); drawLevel(c, k - 1, w2); c.restore(); }
  }
  if (wpx > 150 && sh.hi) safe(sh.id + '.hi', () => sh.hi(c, S, G.t));
  if (sh.over) {
    b.o.g.clearRect(0, 0, BW, BH); safe(sh.id + '.over', () => sh.over(b.o.g, S, G.t));
    c.imageSmoothingEnabled = wpx < BW * 1.5; c.drawImage(b.o.c, 0, 0);
  }
}

function draw() {
  if (idx < 0) return;
  const k = cv.width / BW, cam = G.cam;
  cx.setTransform(1, 0, 0, 1, 0, 0); cx.fillStyle = '#000'; cx.fillRect(0, 0, cv.width, cv.height);
  if (cam.mode === 'attract') {
    cx.setTransform(k, 0, 0, k, 0, 0);
    safe('attract.paint', () => Attract.paint(atBuf.g, G.s.attract, G.t));
    cx.imageSmoothingEnabled = false; cx.drawImage(atBuf.c, 0, 0);
    safe('attract.hi', () => Attract.hi(cx, G.s.attract, G.t));
  } else {
    const z = clamp(cam.z, 0, 6), top = Math.max(0, Math.ceil(z - 1e-6));
    if (top === 0) { cx.setTransform(k, 0, 0, k, 0, 0); drawLevel(cx, 0, cv.width); }
    else {
      const v = viewRect(top, z - (top - 1)), s = BW / v.w;
      cx.setTransform(k * s, 0, 0, k * s, -v.x * k * s, -v.y * k * s);
      drawLevel(cx, top, cv.width * s);
    }
  }
  if (G.cups) {
    cx.setTransform(k, 0, 0, k, 0, 0);
    cupBuf.g.clearRect(0, 0, BW, BH); safe('cups', () => Cups.paint(cupBuf.g, G.cups, G.t));
    cx.imageSmoothingEnabled = false; cx.drawImage(cupBuf.c, 0, 0);
    safe('cups.hi', () => Cups.hi(cx, G.cups, G.t));
  }
}

function moveCam(to, ms, instant) {
  const cam = G.cam, d = Math.abs(to - cam.z);
  if (instant || G.still || d < 0.001) { cam.z = cam.from = cam.to = to; cam.dur = 0; cam.diving = false; return; }
  cam.from = cam.z; cam.to = to; cam.t = 0; cam.dur = (ms || (d <= 1.01 ? 1900 : Math.min(5000, 1100 * d))) / 1000;
  cam.diving = to < cam.from - 1.5;
  sfx('zoom', { dur: cam.dur, down: to < cam.from });
}

/* ---------------- the director ---------------- */
let idx = -1, autoTimer = null, cupTimer = null, volTimer = null;
const val = (v) => (typeof v === 'function' ? safe('script', v) : v);
const levelOf = (b) => (b.sh === 'attract' ? -1 : b.sh);

function resetRun() {
  G.s = { attract: Attract.init() }; SHELLS.forEach((sh, k) => { G.s[k] = sh.init(); });
  G.n = { typed: 0, clicked: 0, pasted: 0 }; G.fx = {}; G.cups = null;
}
function settleAll() { SHELLS.forEach((sh, k) => sh.settle && safe(sh.id + '.settle', () => sh.settle(G.s[k]))); }

function runBeat(i, instant) {
  const b = BEATS[i]; idx = i;
  clearTimeout(autoTimer); clearTimeout(cupTimer);
  G.instant = !!instant; safe('beat ' + b.id, () => b.do && b.do()); if (instant) settleAll(); G.instant = false;
  const lv = levelOf(b), cam = G.cam;
  if (lv < 0) cam.mode = 'attract';
  else {
    const wasAttract = cam.mode === 'attract'; cam.mode = 'shells';
    if (wasAttract && !instant) { cv.classList.remove('flash'); void cv.offsetWidth; cv.classList.add('flash'); }
    moveCam(b.z !== undefined ? b.z : lv, b.zoomMs, instant || wasAttract || Math.abs(lv - cam.z) > 1.01 && !b.zoomMs);
  }
  Sound.shell(lv < 0 ? 'attract' : (b.snd || SND[lv]));
  G.cups = b.cups ? Object.assign({ t0: G.t }, b.cups) : null;
  if (b.cups && !instant) cupTimer = setTimeout(() => sfx(b.cups.empty && !b.cups.gold ? 'empty' : 'cup'), 1900);
  G.input = b.input || null;
  showCaption(b); showCard(b); hud(true);
  try { history.replaceState(null, '', '#' + i); } catch (e) { /* file:// */ }
  tellPresenter();
  if (b.auto && !instant) autoTimer = setTimeout(() => next(true), b.auto);
}

function goto(i, instant) {
  i = clamp(i, 0, BEATS.length - 1);
  if (i === idx + 1 && !instant) { settleAll(); runBeat(i, false); return; }
  resetRun();
  G.instant = true; for (let b = 0; b < i; b++) safe('replay ' + BEATS[b].id, () => BEATS[b].do && BEATS[b].do()); settleAll(); G.instant = false;
  runBeat(i, instant);
}
function next(fromAuto) {
  const b = BEATS[idx];
  if (b && b.skipTo && !fromAuto) { goto(BEATS.findIndex(x => x.id === b.skipTo)); return; }
  if (idx < BEATS.length - 1) goto(idx + 1);
}
function prev() { if (idx > 0) goto(idx - 1); }

/* ---------------- captions and cards ---------------- */
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
function showCaption(b) {
  const who = val(b.who) || '', say = val(b.say) || '';
  $('cap').dataset.who = who; $('cap-who').textContent = who; $('cap-say').textContent = say;
  $('cap').classList.toggle('empty', !say);
}

const votes = () => ['rename', 'upload'].map(k => G.room.votes[k] || 0);
const tally = () => { const v = votes(); return { approved: v.filter(x => x === 1).length, read: v.filter(x => x === 2).length, refused: v.filter(x => x === 3).length, none: v.filter(x => x === 0).length }; };

const CARD = {
  quote: (c) => `<blockquote>\u201c${c.text}\u201d</blockquote><cite>${c.cite}</cite>`,
  quotes: (c) => c.items.map(q => `<blockquote class="sm">\u201c${q.text}\u201d</blockquote><cite>${q.cite}</cite>`).join(''),
  note: (c) => `<h2>${c.title}</h2><div class="big">${c.body}</div>${c.foot ? `<p class="foot">${c.foot}</p>` : ''}`,
  count: (c) => `<h2>${c.title}</h2><p>${c.sub}</p><div class="num">${G.room[c.key] == null ? '_' : G.room[c.key]}</div><p class="foot">${c.foot}</p><p class="keys">TYPE THE NUMBER</p>`,
  vote: (c) => { const v = c.key === 'quest' ? G.room.quest : G.room.votes[c.key]; return `<h2>${c.title}</h2><ol class="opts">${c.opts.map((o, i) => `<li class="${v === i + 1 ? 'on' : ''}"><b>${i + 1}</b><span>${o}</span></li>`).join('')}</ol><p class="keys">PRESS 1, 2 OR 3</p>`; },
  read: (c) => `<h2>${c.title}</h2><pre>${c.lines.map(esc).join('\n')}</pre><div class="bar"><i style="animation-duration:${c.secs}s"></i></div><p class="foot">Reading costs ${c.secs} seconds of this talk. The clock is still running.</p>`,
  list: (c) => `<h2>${c.title}</h2><ul class="grid c${c.cols || 1}">${c.items.map(i => `<li><b>${esc(i[0])}</b><span>${esc(i[1])}</span></li>`).join('')}</ul><p class="foot">${c.foot || ''}</p>`,
  file: (c) => `<h2 class="mono">${c.name}</h2><pre>${c.lines.map(esc).join('\n')}</pre><p class="foot">${c.foot || ''}</p>`,
  photo: (c) => { const v = G.room.votes[c.key]; return `<div class="photo"><img src="${c.src}" alt="${esc(c.alt)}"><div><h2>WHICH IS IT?</h2><ol class="opts">${c.opts.map((o, i) => `<li class="${v === i + 1 ? 'on' : ''}"><b>${i + 1}</b><span>${o}</span></li>`).join('')}</ol><p class="keys">PRESS 1, 2 OR 3</p></div></div>`; },
  board: () => {
    const t = tally(), bf = G.room.votes.butterfly, row = (k, v) => `<li><span>${k}</span><b>${v}</b></li>`;
    return `<h2>WHAT THIS ROOM DID</h2><ul class="score">${row('HANDS AT MINUTE ZERO', G.room.hands0 == null ? '\u2014' : G.room.hands0)}${row('COMMANDS TYPED', G.did('typed'))}${row('THINGS CLICKED', G.did('clicked'))}${row('PASTES', G.did('pasted'))}${row('APPROVED', t.approved)}${row('READ FIRST', t.read)}${row('REFUSED', t.refused)}${row('LET THE DEFAULT RUN', t.none)}<li class="wide"><span>THE ROOM SAID THE BUTTERFLY IS</span><b>${['NO ANSWER', 'A CABBAGE WHITE', 'A GREAT SOUTHERN WHITE', 'WORTH CHECKING'][bf || 0]}</b></li></ul>
      <blockquote class="sm">\u201cwhat did you actually review before merging, and what shipped without your eyes on it?\u201d</blockquote><cite>Salter, \u201cTeaching AI\u201d</cite>`;
  },
  credits: () => {
    const m = typeof META !== 'undefined' ? META : { commits: [], total: { files: 0, lines: 0 } };
    return `<h2>CREDITS</h2><div class="roll"><div><p><b>SHELL GAME</b><br>Distant Coding II</p><p>Anastasia Salter &amp; John Murray</p>
      <p>${m.total.lines} lines in ${m.total.files} files.<br>Code written by Claude Code, a commercial coding agent from Anthropic,<br>directed by the presenters.<br>No art assets. No libraries. No audio files.</p><p><b>THE COMMIT LOG</b></p>
      ${m.commits.map(c => `<p class="commit"><i>${esc(c.date)}</i> ${esc(c.msg)}</p>`).join('')}
      <p><b>WITH THANKS</b><br>Lai-Tze Fan \u00b7 the DHSI 2026 cohort \u00b7 the Humanities and AI seminar</p><p><b>FONTS</b><br>Press Start 2P, VT323, Silkscreen (SIL Open Font License)</p><p>INSERT PROMPT</p></div></div>`;
  },
  door: () => {
    const q = quest(), n = G.room.quest || 1, live = Quest.live && Quest.url, r = Quest.rehearsal(), steps = live ? Quest.commits.map(c => c.msg) : r.steps;
    const body = live || r.built ? `<iframe src="${esc(live ? Quest.url : 'quest/rehearsal/' + n + '/index.html')}" title="What the agent built"></iframe>`
      : '<div class="nobuild">No rehearsed build is in quest/rehearsal/' + n + '/ yet.</div>';
    return `<h2>${live ? '<em class="live">LIVE</em>' : '<em class="replay">REPLAY</em>'}${q.t}</h2><div class="door">${body}
      <ol>${steps.map(l => `<li>${esc(l)}</li>`).join('') || '<li>(no steps logged)</li>'}</ol></div>
      <p class="foot">${live ? steps.length + ' commits, made during this talk.' : 'Not live. An agent built this in rehearsal; what you see is that build, unedited.'} Find one thing it got wrong.</p>`;
  },
  end: () => `<h2>INSERT PROMPT</h2><div class="big">The ghosts are yours.</div><ul class="links"><li>github.com/AMSUCF/DistantCoding2027</li><li>DHSI 2026: Agentic Coding for the Humanities</li><li>Humanities and AI (ENG 6806)</li></ul><p class="foot">Anastasia Salter &amp; John Murray \u00b7 MLA 2027</p>`
};

function showCard(b) {
  const el = $('card'), c = val(b.card);
  if (!c) { el.className = 'hidden'; el.innerHTML = ''; return; }
  el.className = 'k-' + c.k + ' pos-' + (c.pos || 'mid') + (c.top ? ' pos-top' : '');
  el.innerHTML = safe('card ' + c.k, () => CARD[c.k](c)) || '';
}

/* ---------------- the frame around the game ---------------- */
function fmt(sec) { const neg = sec < 0, s = Math.abs(Math.floor(sec)); return (neg ? '+' : '') + String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
function buildHud() {
  $('verbs').innerHTML = VERBS.map((v, i) => `<li data-i="${i}">${v}</li>`).join('<li class="sep">\u203a</li>');
  $('gauge-track').innerHTML = LEVELS.map((n, i) => `<li data-l="${i}" style="top:${(6 - i) * 15 + 2}%"><b>${i}</b> ${n}<small>${LOST[i]}</small></li>`).join('') + '<i id="gauge-mark"></i>';
}
let lastHud = '';
function hud(force) {
  if (idx < 0) return;
  const b = BEATS[idx] || {}, lv = levelOf(b), cam = G.cam, t = tally();
  const left = G.room.clockStart ? TALK - (Date.now() - G.room.clockStart) / 1000 : TALK;
  G.clock = { started: !!G.room.clockStart, left, text: fmt(left) };
  $('time').textContent = G.clock.text; $('time').classList.toggle('over', left < 0); $('time').classList.toggle('warn', left >= 0 && left < 120);
  $('gauge-mark').style.top = (6 - (cam.mode === 'attract' ? 0 : cam.z)) * 15 + 2 + '%';
  const maxLost = BEATS.slice(0, idx + 1).reduce((m, x) => (x.lost ? Math.max(m, levelOf(x)) : m), 0);
  const key = [idx, G.did('typed'), G.did('clicked'), G.did('pasted'), t.approved, t.read, t.refused, Quest.count(), Quest.live, Math.round(cam.z * 4), Sound.muted, G.fx.toast, G.fx.broadcast, G.fx.vol].join('|');
  if (key === lastHud && !force) return; lastHud = key;
  // In the Net no verb is lit: the five old ones are behind us and READ has not been earned yet.
  const verb = lv < 0 ? -1 : (b.verb !== undefined ? b.verb : lv <= 4 ? lv : 5), lit = !(lv === 5 && b.verb === undefined);
  document.querySelectorAll('#verbs li[data-i]').forEach(li => { const i = +li.dataset.i; li.className = i === verb && lit ? 'on' : i < verb ? 'past' : ''; });
  document.querySelectorAll('#gauge-track li').forEach(li => { const l = +li.dataset.l; li.classList.toggle('here', cam.mode !== 'attract' && Math.round(cam.z) === l); li.classList.toggle('lost', l > 0 && l <= maxLost && cam.z > l - 0.5); li.classList.toggle('known', l <= maxLost); });
  $('shell-name').textContent = lv < 0 ? 'INSERT PROMPT' : 'SHELL ' + (lv + 1) + ' \u00b7 ' + SHELLS[lv].name;
  document.body.dataset.shell = lv < 0 ? 'attract' : SHELLS[lv].id;
  const set = (id, v) => { $(id).textContent = v; };
  set('n-typed', G.did('typed')); set('n-clicked', G.did('clicked')); set('n-pasted', G.did('pasted')); set('n-approved', t.approved); set('n-read', t.read); set('n-refused', t.refused);
  $('stamp').textContent = b.lost ? 'NOW OUT OF SIGHT: ' + b.lost : ''; $('stamp').classList.toggle('hidden', !b.lost);
  $('toast').textContent = G.fx.toast || ''; $('toast').classList.toggle('hidden', !G.fx.toast);
  $('broadcast').classList.toggle('hidden', !G.fx.broadcast);
  $('quest').classList.toggle('hidden', !G.fx.ghost && idx < 5);
  $('quest-mode').textContent = Quest.live ? 'LIVE' : 'REPLAY'; $('quest-mode').className = Quest.live ? 'live' : 'replay';
  $('quest-n').textContent = Quest.count() + ' COMMITS';
  drawGhost(Quest.count());
  $('mute').textContent = Sound.muted ? 'SOUND OFF' : (G.fx.vol || '');
  if (document.body.classList.contains('debug')) $('debug').textContent = `beat ${idx}/${BEATS.length - 1} ${b.id} · z ${cam.z.toFixed(2)} · ${G.issues.length ? '⚠ ' + G.issues.join(' | ') : 'ok'}`;
}
/** The quest's ghost in the corner. Its shell fills in, one piece for each commit. */
function drawGhost(n) {
  const g = $('ghost').getContext('2d'); g.clearRect(0, 0, 24, 18);
  const seg = [[2, 1, 10, 2], [12, 1, 10, 2], [20, 3, 2, 6], [20, 9, 2, 6], [12, 15, 10, 2], [2, 15, 10, 2], [2, 9, 2, 6], [2, 3, 2, 6]];
  seg.forEach((s, i) => { g.fillStyle = i < n ? '#ffd866' : '#2a3a36'; g.fillRect(s[0], s[1], s[2], s[3]); });
  Pix.S(g, Pix.GHOST, 8.5, 5 + Math.round(Math.sin(G.t * 2)), Pix.GP, 1);
}

/* ---------------- the presenter's window (Shift+N) ---------------- */
let chan = null;
try { chan = new BroadcastChannel('shellgame'); chan.onmessage = (e) => { if (e.data === 'next') next(); else if (e.data === 'prev') prev(); else if (e.data === 'hello') tellPresenter(); }; } catch (e) { /* older browsers */ }
function planAt(i) {
  let a = 0, ai = 0, z = TALK, zi = BEATS.length;
  BEATS.forEach((b, k) => { if (b.at !== undefined) { if (k <= i) { a = b.at; ai = k; } else if (zi === BEATS.length) { z = b.at; zi = k; } } });
  return a + (z - a) * (i - ai) / Math.max(1, zi - ai);
}
function tellPresenter() {
  if (!chan) return;
  const b = BEATS[idx] || {}, nx = BEATS[idx + 1] || {}, sec = BEATS.slice(0, idx + 1).reverse().find(x => x.sec);
  safe('presenter', () => chan.postMessage({ i: idx, n: BEATS.length - 1, id: b.id, sec: sec ? sec.sec : '', who: val(b.who) || '', say: val(b.say) || '', note: b.note || '', cut: !!b.cut,
    nextWho: val(nx.who) || '', nextSay: val(nx.say) || '', start: G.room.clockStart, plan: planAt(idx), input: b.input ? b.input.type : '', live: Quest.live }));
}

/* ---------------- input ---------------- */
function onKey(e) {
  Sound.start();
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const b = BEATS[idx] || {}, k = e.key, atParser = b.sh === 0 && !G.input && !G.cups;
  if ($('blackout').classList.contains('on')) { $('blackout').classList.remove('on'); e.preventDefault(); return; }
  if (/^[a-z]$/i.test(k) && (e.shiftKey || !atParser) && idx > 0) {
    const c = k.toLowerCase();
    if (c === 'm') Sound.mute(); else if (c === 'c') document.body.classList.toggle('nocap');
    else if (c === 'n') safe('presenter window', () => window.open('presenter.html', 'shellgame-presenter', 'width=980,height=640'));
    else if (c === 'f') safe('full screen', () => { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => {}); });
    else if (c === 'd') document.body.classList.toggle('debug'); else if (c === 'b') $('blackout').classList.add('on');
    else if (c === 'q') { Quest.forced = !Quest.forced; Quest.poll(); }
    else if (c === 'r' && e.shiftKey) { G.room = { hands0: null, quest: 0, votes: {}, clockStart: null, extra: { typed: 0, clicked: 0, pasted: 0 } }; save(); goto(0, true); }
    hud(true); return;
  }
  const inp = G.input;
  if (inp && inp.type === 'count') {
    const cur = G.room[inp.key] == null ? '' : String(G.room[inp.key]);
    if (/^\d$/.test(k) && cur.length < 3) { G.room[inp.key] = parseInt(cur + k, 10); save(); showCard(b); sfx('vote'); e.preventDefault(); return; }
    if (k === 'Backspace') { G.room[inp.key] = cur.length > 1 ? parseInt(cur.slice(0, -1), 10) : null; save(); showCard(b); e.preventDefault(); return; }
  }
  if (inp && (inp.type === 'vote' || inp.type === 'pick') && /^\d$/.test(k) && +k >= 1 && +k <= inp.n) {
    if (inp.key === 'quest') G.room.quest = +k; else G.room.votes[inp.key] = +k;
    save(); showCard(b); hud(true); sfx('vote'); e.preventDefault(); return;
  }
  if (k === '[' || k === ']') { G.fx.vol = 'VOLUME ' + Sound.volume(k === ']' ? 1 : -1); clearTimeout(volTimer); volTimer = setTimeout(() => { G.fx.vol = ''; hud(true); }, 1200); hud(true); e.preventDefault(); return; }
  if (k === '.' && !(atParser && G.s[0].input)) { $('blackout').classList.add('on'); e.preventDefault(); return; }
  if (k === 'ArrowRight' || k === 'PageDown') { e.preventDefault(); next(); return; }
  if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); prev(); return; }
  if (k === 'Home') { e.preventDefault(); goto(0, true); return; }
  if (k === 'End') { e.preventDefault(); goto(BEATS.length - 1, true); return; }
  if (atParser && G.cam.dur === 0 && safe('parser.key', () => Parser.key(G.s[0], e))) { e.preventDefault(); if (k === 'Enter') save(); hud(); return; }
  if (k === ' ' || k === 'Enter') { e.preventDefault(); next(); return; }
  if (idx === 0 && k.length === 1) next();
}

function onClick(e) {
  Sound.start();
  const cam = G.cam; if (idx === 0) { next(); return; }
  if (cam.mode !== 'shells' || cam.dur > 0 || G.cups) return;
  const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * BW, y = (e.clientY - r.top) / r.height * BH, k = Math.round(cam.z), sh = SHELLS[k];
  if (sh.click && safe(sh.id + '.click', () => sh.click(G.s[k], x, y))) { save(); hud(); }
}

/* ---------------- the loop ---------------- */
let last = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now; G.t += dt;
  const cam = G.cam;
  if (cam.dur > 0) { cam.t += dt; const k = clamp(cam.t / cam.dur, 0, 1); cam.z = cam.from + (cam.to - cam.from) * ease(k); if (k >= 1) { cam.z = cam.to; cam.dur = 0; cam.diving = false; } }
  if (idx >= 0) SHELLS.forEach((sh, k) => sh.update && safe(sh.id + '.update', () => sh.update(G.s[k], dt)));
  safe('draw', draw); safe('hud', hud);
  requestAnimationFrame(frame);
}

function fit() {
  const s = Math.min(window.innerWidth / 1280, window.innerHeight / 720), st = $('stage');
  st.style.transform = 'scale(' + s + ')'; st.style.left = (window.innerWidth - 1280 * s) / 2 + 'px'; st.style.top = (window.innerHeight - 720 * s) / 2 + 'px';
  const w = Math.min(2134, Math.max(640, Math.round(1066.67 * s * (window.devicePixelRatio || 1))));
  if (cv && cv.width !== w) { cv.width = w; cv.height = Math.round(w * 9 / 16); }
}

function boot() {
  cv = $('screen'); cx = cv.getContext('2d');
  for (let i = 0; i < 7; i++) bufs.push({ a: mkbuf(), o: mkbuf() });
  atBuf = mkbuf(); cupBuf = mkbuf();
  load(); buildHud(); fit(); window.addEventListener('resize', fit);
  document.addEventListener('keydown', onKey); cv.addEventListener('click', onClick);
  $('next').addEventListener('click', () => { Sound.start(); next(); }); $('prev').addEventListener('click', () => { Sound.start(); prev(); });
  Quest.poll(); setInterval(Quest.poll, 5000); setInterval(tellPresenter, 1000);
  const h = parseInt(location.hash.slice(1), 10), hot = window.claude && window.claude.hot;
  let started = false;
  const start = (d) => { if (started) return; started = true; if (d && d.room && d.room.votes) G.room = Object.assign(G.room, d.room); if (!G.room.extra) G.room.extra = { typed: 0, clicked: 0, pasted: 0 }; goto(d && typeof d.i === 'number' ? d.i : isNaN(h) ? 0 : h, true); };
  if (hot && hot.ready) { safe('resume', () => hot.ready(start)); setTimeout(() => start({}), 1500); } else start((hot && hot.data) || {});
  if (hot && hot.snapshot) safe('snapshot', () => hot.snapshot(() => ({ room: G.room, i: idx })));
  window.addEventListener('hashchange', () => { const n = parseInt(location.hash.slice(1), 10); if (!isNaN(n) && n !== idx) goto(n, true); });
  requestAnimationFrame(frame);
  document.body.classList.add('ready');
}

/* What the check tool and the presenter window use. */
const Game = { goto, next, prev, settle() { settleAll(); const c = G.cam; c.z = c.to; c.dur = 0; c.diving = false; if (G.cups) G.cups.t0 = G.t - 10; }, get index() { return idx; }, get count() { return BEATS.length; }, get issues() { return G.issues; }, G, Quest };

const fontsReady = document.fonts ? Promise.all(['10px "Press Start 2P"', '10px VT323', '10px Silkscreen'].map(f => document.fonts.load(f))).catch(() => {}) : Promise.resolve();
Promise.race([fontsReady, new Promise(r => setTimeout(r, 2500))]).then(boot);
