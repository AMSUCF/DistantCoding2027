/* presenter.js: the link between the game and the presenters' own window.

   While the autopilot runs, the room watches the game on the projector and the
   two presenters read their lines from presenter.html on the laptop. This file
   opens that window (Shift+N) and sends it, ten times a second, where the talk
   is. The window sends back button presses and keys. The two talk by
   postMessage, the browser's own way of passing notes between windows, so it
   works from a double-clicked file with no server and no network.

   presenter.html also loads this file when it runs WITHOUT the game (rehearsal
   and printing), so there is only one description of the script and one clock.

     SSM.presenter.open()       open the window, or bring it to the front
     SSM.presenter.rehearse()   open it without the game, on its own clock
     SSM.presenter.script()     every beat, with times, notes and sources
     SSM.presenter.state()      where the talk is right now
     SSM.presenter.command({cmd: 'hold'})  what the window's buttons send */
'use strict';
(() => {
const A = SSM.auto, beats = A.beats, scenes = A.scenes;
const HERE = location.protocol === 'file:' ? '*' : location.origin;   /* files on disk have no address of their own */
const real = () => performance.now() / 1000;
const P = SSM.presenter = { alone: false };
let win = null;

/* ---------- the wall clock ----------
   The talk's own clock stops when it is held. This one does not. The difference
   is how late the presenters are. It starts when the talk starts, and it keeps
   counting if somebody takes the wheel and comes back. */
let began = null, back = false;
const start = A.start, resume = A.resume;
A.start = (from = 0) => { if (!back || began == null) began = real() - from; start(from); tell(); };
A.resume = () => { back = true; try { resume(); } finally { back = false; } };
P.late = () => began == null ? 0 : real() - began - A.t;
/* "Call this on time": forget the delay so far, or start from a known one. */
P.setLate = (secs = 0) => { began = real() - A.t - secs; };

/* ---------- the script, as plain data ---------- */
const voteBeats = beats.filter(b => b.vote);
const wordsOf = (b) => (typeof b.say === 'function' ? SSM.safe('presenter.say', b.say) : b.say) || '';
/* Some lines depend on what the room said. Try every answer and keep the ones that differ. */
const variantsOf = (b) => { if (typeof b.say !== 'function') return null;
  const votes = SSM.game.votes, keep = Object.assign({}, votes); let found = null, by = [];
  for (const v of voteBeats) { const lines = [0, 1, 2, 3].map(n => { votes[v.vote] = n; by[n] = b.who; return wordsOf(b); });
    for (const k in votes) delete votes[k]; Object.assign(votes, keep); if (new Set(lines).size > 1) { found = { vote: v.vote, at: v.i, lines, by: by.slice() }; break; } }
  return found; };
const cardOf = (b) => { const c = typeof b.card === 'function' ? SSM.safe('presenter.card', b.card) : b.card; return c ? JSON.parse(JSON.stringify(c)) : null; };
P.script = () => { const people = {}; for (const id in SSM.CAST) { const c = SSM.CAST[id]; people[id] = { name: c.name, short: c.short || c.name, color: c.color, lead: !!c.lead, role: c.role || '' }; }
  return { total: A.total, wpm: A.wordsPerMinute, people, unseen: SSM.UNSEEN || [], states: SSM.STATES.map(s => ({ name: s.name, color: s.color })),
    scenes: scenes.map(s => ({ id: s.id, name: s.name, state: s.state, t0: s.t0, t1: s.t1, first: s.first, last: s.last })),
    beats: beats.map(b => { const v = variantsOf(b); return { id: b.id, i: b.i, sc: b.sc, who: b.who, say: v ? null : wordsOf(b), variants: v, n: b.n, t0: b.t0, t1: b.t1, talkFor: b.talkFor, note: b.note || '', open: b.open || '', card: cardOf(b), cone: b.cone || null, vote: b.vote || null }; }) }; };

/* Where the talk is. `says` holds the lines a vote has already decided, and `whose` who says them: one beat changes its speaker. */
const asks = new Map();
P.state = () => { const g = SSM.game, says = {}, whose = {};
  for (const b of beats) if (typeof b.say === 'function') { whose[b.id] = b.who; let v = asks.get(b); if (!v) asks.set(b, v = variantsOf(b) || { at: -1 }); if (v.at < A.i ? true : v.at === A.i && g.votes[v.vote]) says[b.id] = wordsOf(b); }
  return { ready: !!SSM.ready || P.alone, mode: SSM.mode, on: A.on && SSM.mode === 'auto', held: A.held, done: A.done, t: A.t, i: A.i, says, whose, votes: Object.assign({}, g.votes), late: P.late(), started: began != null || !!A.left, left: A.left || 0, wall: SSM.wall, frozen: !!SSM.frozen, hidden: document.hidden, pace: SSM.pace && SSM.pace.now ? SSM.paceWords() : '' }; };

/* ---------- what the window can ask for ---------- */
const startAt = (t) => { if (A.on && SSM.mode === 'auto') return A.seek(t); back = began != null && !A.done; try { A.start(t); } finally { back = false; } };
/* Going on from the laptop also closes any sheet (PAUSED, CONTROLS) that is still open on the projector. */
const shut = () => { if (!P.alone && document.querySelector('.hud.screened, #hud.screened')) SSM.hud.screen(null, { all: true }); };
const DO = {
  hold: () => { if (A.on && !A.done) { const v = !A.held; shut(); if (A.held !== v) A.hold(v); } },
  next: () => { if (A.on) { shut(); A.go(1); } },
  back: () => { if (A.on) { shut(); A.go(-1); } },
  chapter: (m) => { shut(); startAt(scenes[SSM.clamp(m.i | 0, 0, scenes.length - 1)].t0 + 0.01); },
  beat: (m) => startAt(beats[SSM.clamp(m.i | 0, 0, beats.length - 1)].t0 + 0.01),
  seek: (m) => startAt(+m.t || 0),
  pick: (m) => { if (A.on && [1, 2, 3].includes(m.n)) A.pick(m.n); },
  wheel: () => A.takeWheel(),
  auto: () => { if (A.on && !A.done) return; if (A.done || !A.left) DO.start(); else A.resume(); },
  start: () => { if (SSM.audio && SSM.audio.start) SSM.safe('presenter.sound', () => SSM.audio.start()); A.left = 0; A.start(0); },
  ontime: () => P.setLate(0),
  /* A key pressed in the presenters' window counts as a key pressed in the game. */
  key: (m) => { if (m.code === 'KeyN' && m.shiftKey) return; if (m.type === 'keydown' && m.code === 'Space' && A.on && !A.done && !P.alone && document.querySelector('#hud.screened')) return DO.hold(); if (P.alone) { if (m.type === 'keydown') SSM.emit('key', m); return; }
    (document.activeElement || document.body).dispatchEvent(new KeyboardEvent(m.type === 'keyup' ? 'keyup' : 'keydown', { code: m.code, key: m.key, shiftKey: !!m.shiftKey, repeat: !!m.repeat, bubbles: true, cancelable: true })); },
  letgo: () => { if (!P.alone) dispatchEvent(new Event('blur')); }
};
P.command = (m) => { if (m && DO[m.cmd]) { SSM.safe('presenter.' + m.cmd, () => DO[m.cmd](m)); tell(); } };

/* ---------- opening it, and keeping it up to date ---------- */
P.linked = () => { try { return !!win && !win.closed; } catch (e) { return false; } };
const send = (m) => { if (P.linked()) SSM.safe('presenter.send', () => win.postMessage(Object.assign({ ssm: 'game' }, m), HERE)); };
let queued = false;
const tell = () => { if (queued || !P.linked()) return; queued = true; queueMicrotask(() => { queued = false; send({ state: P.state() }); }); };
const popup = (url, name) => { let w = null; try { w = window.open(url, name, 'popup,width=1180,height=780'); } catch (e) { /* some embeddings forbid it */ }
  if (!w && SSM.hud && SSM.hud.toast) SSM.hud.toast('THE BROWSER BLOCKED THE PRESENTER WINDOW. ALLOW POP-UPS, THEN PRESS SHIFT+N.', { kind: 'warn' }); return w; };
P.open = () => { if (P.linked()) win.focus(); else win = popup('presenter.html', 'ssm-presenter'); return win; };
P.rehearse = () => popup('presenter.html?rehearse=1', 'ssm-rehearsal');

/* The window says hello until it is answered, so either one can be reloaded. */
addEventListener('message', (e) => { const m = e.data; if (P.alone || !m || m.ssm !== 'presenter' || !e.source || e.source === window || (HERE !== '*' && e.origin !== HERE)) return;
  if (m.cmd === 'hello') { win = e.source; send({ script: P.script(), state: P.state() }); } else if (e.source === win) P.command(m); });
setInterval(() => { if (P.linked()) send({ state: P.state() }); }, 100);
['beat', 'vote', 'hold', 'finished', 'mode', 'ready'].forEach(n => SSM.on(n, tell));
SSM.on('key', (e) => { if (e.code === 'KeyN' && e.shiftKey && !e.repeat && !P.alone) P.open(); });

SSM.module({ name: 'presenter', order: 90, label: 'Printing two copies of the script', api: P });
})();
