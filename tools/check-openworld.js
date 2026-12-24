#!/usr/bin/env node
/* check-openworld.js: plays the ten-minute open world in a real browser and fails if anything breaks.

     node tools/check-openworld.js                       one to five minutes, depending on the computer
     node tools/check-openworld.js --copies 1            slower, but needs a third of the memory
     node tools/check-openworld.js --pictures shots      also one picture of every beat, and a contact sheet
     node tools/check-openworld.js --pictures shots --beats a2,a6 --quality medium
     (--width 960 makes smaller pictures, faster; --at 0.2 takes them early in the beat, --at 0.8 late)

   It opens the game three times (--copies changes that) and splits the work between the copies. Nothing is
   drawn while it checks: time is stepped by hand, which is quick even without a
   graphics card. A passing check does not mean the talk looks good. Take the
   pictures, open contact-sheet.html and look at them.
   It needs Playwright with Chromium. It never uses the network. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), { AsyncLocalStorage } = require('async_hooks');
const { chromium } = require('playwright');

/* Words nobody on this stage is allowed to say. */
const BANNED = ['revolutionize', 'seamless', 'unlock', 'game-changer', 'supercharge', '10x'];
/* Companies and products stay out of spoken lines (a citation on a card may name one). */
const BRANDS = ['OpenAI', 'ChatGPT', 'GPT', 'Claude', 'Anthropic', 'Gemini', 'Copilot', 'Cursor', 'Llama', 'DeepSeek', 'Mistral', 'Midjourney'];
/* Signs that somebody meant to come back and finish a line. */
const PLACEHOLDER = /\b(TODO|TBD|TK|FIXME|XXX+|undefined|NaN|null)\b|lorem ipsum|\{\{|\}\}|\$\{|\[object|\[[A-Za-z][^\]]*\]|<[^>]*>|_{3,}|\?\?\?/;
const TOTAL = 600, FASTEST = 165;   /* seconds in the talk; words a minute */

const arg = (name) => { const i = process.argv.indexOf('--' + name); return i < 0 ? null : process.argv[i + 1] || ''; };
const world = path.resolve(__dirname, '..', 'openworld'), index = arg('page') ? path.resolve(arg('page')) : path.join(world, 'index.html');
const pictures = arg('pictures') === '' ? 'openworld-pictures' : arg('pictures'), only = arg('beats') ? arg('beats').split(',') : null, quality = arg('quality') || 'low', when = Math.min(0.98, Math.max(0.02, +arg('at') || 0.5));
const url = (q, more = '') => 'file://' + index + '?dev=1&step=1&q=' + q + more;

const problems = [], notes = [], began = Date.now(), secs = (t) => ((Date.now() - t) / 1000).toFixed(1) + ' s';
/* The part of CLAUDE.md that the game shows on a card: above the first line of dashes, without the title. */
const realRules = () => fs.readFileSync(path.resolve(__dirname, '..', 'CLAUDE.md'), 'utf8').split(/^---[ \t]*$/m)[0].replace(/^#[^\n]*\n/, '').trim().split(/\r?\n/);
const job = new AsyncLocalStorage();   /* which check is running, so that each one reports only its own failures */
/* The same fault often turns up in every check. It is reported once, the first time it is met. */
const known = new Set();
const fail = (m, same = m) => { const J = job.getStore(); if (J) J.bad++; if (known.has(same)) return; known.add(same); problems.push(m); console.log('  FAIL  ' + m); };
const clockOf = (t) => { t = Math.floor(t + 0.01); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };

/* ================================================================ BEFORE THE BROWSER */
const wholeFiles = () => { let n = 0; for (const f of fs.readdirSync(path.join(world, 'js'))) if (f.endsWith('.js')) { n++; try { new vm.Script(fs.readFileSync(path.join(world, 'js', f), 'utf8'), { filename: f }); } catch (e) { fail('openworld/js/' + f + ' cannot be read by a browser: ' + e.message + ' (' + String(e.stack).split('\n')[0] + ')'); } }
  const html = fs.readFileSync(index, 'utf8'); for (const m of html.matchAll(/<(?:script|link)[^>]+(?:src|href)="([^"]+)"/g)) if (!fs.existsSync(m[1].startsWith('file://') ? m[1].slice(7) : path.resolve(world, m[1]))) fail('index.html asks for ' + m[1] + ', which does not exist');
  return n; };

/* ================================================================ ONE COPY OF THE GAME */
const openGame = async (browser, name, q, size) => {
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: 1 }), page = await context.newPage(), G = { page, name, doing: 'loading', dead: false, bad: 0, places: new Map() };
  G.run = (fn, a) => page.evaluate(fn, a);
  G.watch = (p) => { const fault = (m, same) => { G.bad++; fail(m, same); }; p.on('pageerror', e => fault('error while ' + G.doing + ': ' + e.message, e.message));
    p.on('console', m => { if (m.type() !== 'error') return; const text = m.text();
      /* The game catches most faults itself and keeps going. Remember the file and line of each, to print with it later. */
      if (text.startsWith('[ssm]')) { const at = text.match(/([\w.-]+\.(?:js|html)):(\d+):\d+/), what = text.match(/Error: ([^\n]*)/); if (at && what && !G.places.has(what[1])) G.places.set(what[1], at[1] + ' line ' + at[2]); return; }
      fault('error while ' + G.doing + ': ' + text.slice(0, 300), text); });
    p.on('request', r => { if (!/^(file|data|blob|about):/.test(r.url())) fault('something asked the network for ' + r.url().slice(0, 120) + ' while ' + G.doing); }); };
  G.watch(page); await page.goto(url(q)); await page.waitForFunction('window.SSM && SSM.ready', null, { timeout: 180000 });
  await G.run(() => { window.realDraw = SSM.draw; SSM.draw = () => {};
    /* Step the game by hand, in small slices, until `secs` have passed or `until` says stop.
       Between slices the page gets a moment to finish what it put off, as it would between two real frames. */
    window.pass = async (secs, dt = 0.1, until) => { let done = 0; while (done < secs - 1e-6) { const d = Math.min(dt, secs - done); SSM.step(1, d); await null; done += d; if (until && until()) break; } return done; };
    window.beatOf = (id) => SSM.auto.beats.find(b => b.id === id); });
  return G; };

/* ================================================================ THE CHECKS
   Each one is [what it proves, what to do]. Any copy of the game can run any of them. */
const WORDS = async (G) => { const r = await G.run(() => {
  const A = SSM.auto, B = A.beats, texts = [], bad = [], votes = SSM.game.votes, keep = Object.assign({}, votes), ids = B.filter(b => b.vote).map(b => b.vote);
  const walk = (o, where, depth = 0) => { if (typeof o === 'string') texts.push([where, o]); else if (o && typeof o === 'object' && depth < 6) for (const k in o) if (k !== 'src') walk(o[k], where + '.' + k, depth + 1); };
  const cards = [], cite = (c, where) => { if (!c) return; if (c.k === 'quote' && !(c.text && String(c.cite || '').trim().length > 5)) bad.push(where + ' shows a quotation with no source'); if (c.k === 'pair') { cite(c.a, where); cite(c.b, where); } if (c.k === 'forecast') c.rows.forEach(r => { if (!String(r[2] || '').trim()) bad.push(where + ' shows a forecast with no source: ' + r[0]); }); };
  let t = 0; const seen = new Set();
  B.forEach((b, i) => { if (seen.has(b.id)) bad.push('two beats are called ' + b.id); seen.add(b.id);
    if (Math.abs(b.t0 - t) > 0.001) bad.push('beat ' + b.id + ' does not start where the one before it ends'); if (!(b.dur > 0.2)) bad.push('beat ' + b.id + ' has no time'); t = b.t1;
    if (b.who && !SSM.CAST[b.who]) bad.push('beat ' + b.id + ' is spoken by nobody in the cast: ' + b.who); if (b.n && b.n / b.talkFor * 60 > 190) bad.push('beat ' + b.id + ' has to be read at ' + Math.round(b.n / b.talkFor * 60) + ' words a minute');
    if (b.vote && (!b.card || !b.card.options || b.card.options.length !== 3)) bad.push('the vote on beat ' + b.id + ' does not offer three answers'); if (b.vote && b.card.k === 'vote' && !/REFUSE/.test(b.card.options[2])) bad.push('the vote on beat ' + b.id + ' does not offer REFUSE');
    for (let n = 0; n < 4; n++) { ids.forEach(v => { votes[v] = n; }); const say = typeof b.say === 'function' ? b.say() : b.say; if (typeof say !== 'string') bad.push('beat ' + b.id + ' has no words when the room answers ' + n); else texts.push(['spoken ' + b.id, say]); const c = typeof b.card === 'function' ? b.card() : b.card; if (n === 0 || typeof b.card === 'function') { walk(c, 'card ' + b.id); cite(c, 'beat ' + b.id); } if (typeof b.say !== 'function' && typeof b.card !== 'function') break; } });
  ids.forEach(v => { delete votes[v]; }); Object.assign(votes, keep); Object.entries(SSM.QUOTES).forEach(([k, q]) => cite(q, 'the quotation "' + k + '"'));
  for (const k of ['QUOTES', 'FORECASTS', 'DEMO_DAY', 'QUESTS', 'RULES', 'UNSEEN', 'ROOM_QUESTIONS', 'TALK', 'HEADLINES', 'RADIO', 'BARKS', 'LOADING', 'R2_LINES', 'CREDITS', 'CAST', 'SCENES']) if (SSM[k]) walk(SSM[k], k.toLowerCase());
  (SSM.missions || []).forEach(m => walk({ name: m.name, brief: m.brief }, 'mission ' + m.id));
  return { bad, texts, rules: SSM.RULES || [], sum: t, total: A.total, wpm: A.wordsPerMinute, n: B.length, verify: B.filter(b => /VERIFY/.test(b.note || '')).map(b => b.id), open: B.filter(b => b.vote && b.card.k !== 'vote' && !b.card.options.some(o => /REFUSE/.test(o))).map(b => b.id) }; });
  r.bad.forEach(fail); if (Math.abs(r.sum - TOTAL) > 0.001 || r.total !== TOTAL) fail('the beats add up to ' + r.sum.toFixed(3) + ' seconds, not ' + TOTAL); if (!(r.wpm < FASTEST)) fail('the script needs ' + r.wpm + ' words a minute; the limit is ' + FASTEST);
  const real = realRules(), wrong = real.concat(r.rules).findIndex((_, i) => real[i] !== r.rules[i]); if (wrong >= 0 && wrong < Math.max(real.length, r.rules.length)) fail('the card that shows CLAUDE.md is not what the file says. Line ' + (wrong + 1) + ' of the file: "' + (real[wrong] == null ? '(nothing)' : real[wrong]) + '". On the card: "' + (r.rules[wrong] == null ? '(nothing)' : r.rules[wrong]) + '". Copy the file into RULES in story.js');
  if (real.length > 11 || real.some(l => l.length > 58)) fail('the top of CLAUDE.md is too long for its card: it may have 11 lines of 58 characters');
  const say = (w) => new RegExp('(^|[^a-z0-9])' + w.replace(/[-\s]/g, '[-\\s]?').replace(/e$/, '(e|es|ed|ing)?') + '(s|es|ed|ing|ly)?($|[^a-z0-9])', 'i');
  for (const [where, text] of r.texts) { const p = text.match(PLACEHOLDER); if (p) fail(where + ' still has an unfinished piece in it: ' + p[0]); for (const w of BANNED) if (say(w).test(text)) fail(where + ' says "' + w + '"'); if (where.startsWith('spoken')) for (const w of BRANDS) if (new RegExp('\\b' + w + '\\b').test(text)) fail(where + ' names a product: ' + w); }
  if (r.open.length) notes.push('The vote on beat ' + r.open.join(', ') + ' is a question about a photograph and does not offer REFUSE by name. CLAUDE.md says votes always do: decide whether its third answer is enough.');
  if (r.verify.length) notes.push(r.verify.length + ' presenter notes still say VERIFY: beats ' + r.verify.join(', ') + '.');
  return r.n + ' beats, exactly ' + clockOf(r.sum) + ', ' + r.wpm + ' words a minute, ' + r.texts.length + ' pieces of text read, and the CLAUDE.md card matches the real file'; };

const FORWARD = async (G) => { let last = -1, t = 0; await G.run(() => { window.heardEnd = 0; SSM.on('finished', () => { window.heardEnd++; }); SSM.auto.start(0); window.lap = SSM.wall; });
  for (let k = 0; k < 80; k++) { const r = await G.run(async () => { const seen = []; await window.pass(10, 0.25, () => { const i = SSM.auto.i; if (seen[seen.length - 1] !== i) seen.push(i); return SSM.auto.done; }); return { seen, done: SSM.auto.done, t: SSM.auto.t, wall: SSM.wall - window.lap, end: window.heardEnd, votes: SSM.game.votes, n: SSM.auto.beats.length }; });
    for (const i of r.seen) { if (i !== last && i !== last + 1) fail('playing in order, the talk went from beat ' + last + ' to beat ' + i); last = i; } t = r.wall;
    if (r.done) { if (last !== r.n - 1) fail('the talk finished on beat ' + last + ' of ' + (r.n - 1)); if (Math.abs(r.wall - TOTAL) > 1.5) fail('left alone, the talk took ' + r.wall.toFixed(1) + ' seconds, not ' + TOTAL); if (r.end !== 1) fail('the end was announced ' + r.end + ' times'); if (Object.values(r.votes).some(v => v !== 0)) fail('nobody voted, but the game recorded ' + JSON.stringify(r.votes)); return 'left alone, it ran from 0:00 to ' + clockOf(r.wall) + ' and stopped by itself'; } }
  fail('left alone, the talk was still on beat ' + last + ' after ' + Math.round(t) + ' seconds'); return 'did not finish'; };

const BACKWARD = async (G) => { const n = await G.run(() => SSM.auto.beats.length); await G.run(async () => { SSM.auto.start(0); SSM.auto.seek(SSM.auto.total - 1); await window.pass(0.1); }); let stuck = 0;
  /* Press Back until the beginning. (Back restarts a beat that has been running for a while, so begin each one fresh.) */
  await G.run(() => SSM.auto.seek(SSM.auto.beats[SSM.auto.beats.length - 1].t0 + 0.01));
  for (let want = n - 2; want >= 0;) { const got = await G.run(async (from) => { const out = []; for (let k = 0; k < 8 && from - k >= 0; k++) { SSM.auto.go(-1); out.push(SSM.auto.i); await window.pass(0.07, 0.035); } return out; }, want); for (const i of got) { if (i !== want && !stuck++) fail('pressing Back should have reached beat ' + want + ', and reached ' + i); want--; } }
  /* Then press Next all the way, without waiting. */
  await G.run(() => SSM.auto.seek(0.01)); let at = 0; while (at < n - 1) { const got = await G.run(async (from) => { const out = []; for (let k = 0; k < 12 && from + k < SSM.auto.beats.length; k++) { SSM.auto.go(1); await window.pass(0.07, 0.035); out.push(SSM.auto.i); } return out; }, at + 1); for (const i of got) { at++; if (i !== at && !stuck++) fail('pressing Next should have reached beat ' + at + ', and reached ' + i); } }
  return 'Back from the last beat to the first, then Next to the last'; };

const JUMPS = async (G) => { const n = await G.run(() => { SSM.auto.start(0); return SSM.auto.beats.length; }); let k = 0;
  /* 37 has no factor in common with most lengths, so this visits every beat in a scattered order. */
  let stride = 37; while (n % stride === 0) stride++; for (let c = 0; c < n; c += 6) { const got = await G.run(async ([c, n, stride]) => { const out = []; for (let j = c; j < Math.min(n, c + 6); j++) { const i = j * stride % n, b = SSM.auto.beats[i]; SSM.auto.seek((b.t0 + b.t1) / 2); await window.pass(0.1, 0.05); const p = SSM.camera.position; out.push([b.id, i, SSM.auto.i, [p.x, p.y, p.z].every(Number.isFinite)]); } return out; }, [c, n, stride]); for (const [id, want, i, cam] of got) { k++; if (i !== want) fail('jumping straight to beat ' + id + ' arrived at beat ' + i); if (!cam) fail('on beat ' + id + ' the camera is nowhere'); } }
  const ch = await G.run(async () => { const out = []; for (const [i, s] of SSM.auto.scenes.entries()) { SSM.auto.chapter(i); await window.pass(0.05); out.push(SSM.auto.beats[SSM.auto.i].sc === s.id); } return out; }); ch.forEach((ok, i) => { if (!ok) fail('chapter ' + (i + 1) + ' cannot be reached from the chapter list'); });
  return k + ' beats and ' + ch.length + ' chapters entered cold, in a scattered order'; };

const HOLD = async (G) => { const { page, run } = G; const at = () => run(() => SSM.auto.t); await run(async () => { SSM.auto.start(20); await window.pass(2); });
  await page.keyboard.press('Space'); if (!(await run(() => SSM.auto.held))) fail('Space did not hold the talk'); await run(() => window.pass(2)); const a = await at(); await run(() => window.pass(8)); const b = await at(); if (Math.abs(a - b) > 1e-6) fail('on hold, the clock still moved by ' + (b - a).toFixed(2) + ' seconds');
  await page.keyboard.press('ArrowRight'); await run(() => window.pass(0.5)); if (!(await run(() => SSM.auto.held))) fail('Next let go of the hold'); const c = await at(); if (c <= b) fail('Next did nothing while the talk was on hold');
  await page.keyboard.press('Space'); if (await run(() => SSM.auto.held)) fail('Space did not let the talk go on'); await run(() => window.pass(3)); const d = await at(); if (d - c < 2) fail('after the hold, the clock did not start again'); return 'held for 8 seconds without moving, then went on'; };

/* One vote, answered every way, played to the end of its chapter. */
const VOTE = (id) => async (G) => { const { page, run } = G, lines = new Set(); let first = null, beat;
  for (const n of [1, 2, 3, 0]) { beat = await run(async ([id]) => { const b = SSM.auto.beats.find(x => x.vote === id); SSM.auto.start(Math.max(0.01, b.t0 - 0.4)); await window.pass(1.2); window.lap = SSM.wall; window.lapT = SSM.auto.t; return b.id; }, [id]);
    if (n) await page.keyboard.press(String(n)); const picked = await run((id) => SSM.game.votes[id], id); if (n ? picked !== n : picked) fail('vote ' + id + ': the room pressed ' + (n || 'nothing') + ', the game recorded ' + picked);
    let r; for (let k = 0; k < 20; k++) { r = await run(async (id) => { const A = SSM.auto, s = A.beats.find(x => x.vote === id).s, end = A.beats[s.last].t1; const said = []; await window.pass(10, 0.2, () => { if (said[said.length - 1] !== A.line && A.line) said.push(A.line); return A.t >= end - 0.25; }); return { said, there: A.t >= end - 0.25, drift: (SSM.wall - window.lap) - (A.t - window.lapT), kept: SSM.game.votes[id], sig: A.beats.map(b => b.t0.toFixed(3)).join() + A.total }; }, id); lines.add(r.said.join('|')); if (r.there) break; }
    if (r.kept !== n) fail('vote ' + id + ': ' + (n ? 'answer ' + n : 'no answer') + ' turned into ' + r.kept + ' by the end of the chapter'); if (Math.abs(r.drift) > 0.05) fail('vote ' + id + ', answer ' + n + ': the chapter took ' + r.drift.toFixed(2) + ' seconds longer than planned'); if (first && r.sig !== first) fail('vote ' + id + ', answer ' + n + ': the timetable changed'); first = r.sig; }
  /* A presenter who presses Back must not wipe out what the room said, or count anything twice in the credits. */
  const counts = () => run((id) => { const g = SSM.game; return { v: g.votes[id], n: 'approved ' + g.approved + ', read ' + g.read + ', refused ' + g.refused + ', default ' + g.defaulted }; }, id);
  await run(async (id) => { const b = SSM.auto.beats.find(x => x.vote === id); SSM.auto.start(b.t0 + 0.5); await window.pass(0.5); }, id); await page.keyboard.press('3'); await run(async (id) => { const b = SSM.auto.beats.find(x => x.vote === id); await window.pass(b.dur + 4, 0.2); }, id);
  const was = await counts(); await page.keyboard.press('ArrowLeft'); await run(() => window.pass(0.2)); const now = await counts();
  if (now.v !== 3) fail('vote ' + id + ': the room answered 3, a presenter pressed Back once, and the answer became ' + (now.v === 0 ? '"nobody answered"' : now.v)); else if (was.n !== now.n) fail('vote ' + id + ': pressing Back once changed the totals for the credits from (' + was.n + ') to (' + now.n + ')');
  return 'beat ' + beat + ' answered 1, 2, 3 and not at all; same length every time'; };

const WHEEL = async (G) => { const { page, run } = G, n = await run(() => SSM.auto.scenes.length); for (let i = 0; i < n; i++) { const was = await run(async (i) => { const s = SSM.auto.scenes[i]; SSM.auto.start((s.t0 + s.t1) / 2); await window.pass(0.4); return SSM.auto.t; }, i);
    await page.keyboard.press(i % 2 ? 'w' : 't'); await run(() => window.pass(0.6, 0.05)); const m = await run(() => ({ mode: SSM.mode, on: SSM.auto.on })); if (m.mode !== 'play' || m.on) { fail('in chapter ' + (i + 1) + ', nobody could take the wheel'); continue; }
    await run(async () => { SSM.auto.resume(); await window.pass(0.3); }); const r = await run(() => ({ mode: SSM.mode, on: SSM.auto.on, t: SSM.auto.t })); if (r.mode !== 'auto' || !r.on || Math.abs(r.t - was) > 1.5) fail('in chapter ' + (i + 1) + ', the autopilot came back at ' + clockOf(r.t) + ' instead of ' + clockOf(was)); }
  return 'taken and given back once in each of ' + n + ' chapters'; };

const MISSIONS = async (G) => { const list = await G.run(() => (SSM.missions || []).map(m => ({ id: m.id, name: m.name }))); if (!list.length || !(await G.run(() => !!(SSM.play && SSM.play.begin)))) return 'none yet';
  await G.run(async () => { if (SSM.auto.on) SSM.auto.takeWheel(); else SSM.setMode('play', { from: 'check' }); await window.pass(0.5); });
  for (const m of list) { G.doing = 'playing the mission ' + m.name; const r = await G.run(async (id) => { const d = SSM.missions.find(x => x.id === id), before = SSM.issues.length, a = SSM.play.begin(d); await window.pass(4, 0.05); const started = !!SSM.play.active || !!SSM.game.done[id]; if (SSM.play.active) SSM.play.active.stop('check'); await window.pass(0.6, 0.05); return { started: started && !!a, left: !!SSM.play.active, issues: SSM.issues.length - before }; }, m.id); if (!r.started) fail('the mission ' + m.name + ' did not start'); if (r.left) fail('the mission ' + m.name + ' did not stop'); }
  /* And the way a player does it: walk to the light, press E. The press must begin the job, and must not end it in the same instant. */
  for (const m of list) { G.doing = 'pressing E to begin ' + m.name; await G.run(async (id) => { const d = SSM.missions.find(x => x.id === id); SSM.play.teleport(d.x, d.z, 0); await window.pass(0.5, 0.05); }, m.id); await G.page.keyboard.press('e'); const on = await G.run(async (id) => { await window.pass(1.5, 0.05); const a = SSM.play.active, r = a ? a.def.id : SSM.play.talking ? 'a conversation' : 'nothing'; if (a) a.stop('check'); SSM.play.talking = null; await window.pass(0.4, 0.05); return r; }, m.id); if (on !== m.id) fail('standing at the start of ' + m.name + ' and pressing E began ' + on); }
  /* What a player has done must survive a trip to the autopilot and back. */
  const kept = await G.run(async () => { SSM.game.done.check = true; SSM.hear('CHECK', 'Does this survive?'); SSM.auto.left = 0; SSM.auto.start(0); await window.pass(0.5); const clean = !SSM.game.done.check && !SSM.game.heard.some(q => q.who === 'CHECK'); SSM.auto.takeWheel(); await window.pass(0.5); const back = !!SSM.game.done.check && SSM.game.heard.some(q => q.who === 'CHECK'); delete SSM.game.done.check; return { clean, back }; }); if (!kept.clean) fail('the ten minutes began with a player\'s questions already on the board'); if (!kept.back) fail('a trip to the autopilot wiped out what the player had done');
  return list.length + ' started and stopped, each also by a real press of E; a player\'s progress survives the autopilot'; };

const PRESENTER = async (G) => { const { page, run } = G; if (!(await run(() => !!(SSM.presenter && SSM.presenter.open)))) { fail('index.html does not load js/presenter.js, so Shift+N opens nothing'); return 'missing'; }
  await run(async () => { SSM.auto.start(20); await window.pass(0.3); }); const [win] = await Promise.all([page.waitForEvent('popup', { timeout: 15000 }), page.keyboard.press('Shift+N')]); G.watch(win); await win.waitForSelector('#desk:not([hidden])', { timeout: 15000 });
  const same = async (what) => { const want = await run(() => ({ i: SSM.auto.i, line: SSM.auto.line })); await win.waitForFunction((l) => document.getElementById('say').textContent === l, want.line, { timeout: 5000 }).catch(() => fail('the presenter window shows the wrong line after ' + what)); return want.i; };
  const a = await same('opening'); await win.click('#next'); await page.waitForFunction((a) => { SSM.step(1, 0.05); return SSM.auto.i === a + 1; }, a, { timeout: 5000, polling: 100 }).catch(() => fail('the Next button in the presenter window did nothing')); await same('Next'); await win.keyboard.press('Space'); await page.waitForFunction(() => SSM.auto.held, null, { timeout: 5000 }).catch(() => fail('Space in the presenter window did not hold the talk')); await win.close();
  /* And on its own, with no game at all. */
  const lone = await page.context().newPage(); G.watch(lone); await lone.goto('file://' + path.join(world, 'presenter.html')); await lone.click('#print0'); await lone.waitForSelector('#paper table'); const rows = await lone.locator('#paper tr:not(.chapter)').count(), n = await run(() => SSM.auto.beats.length); if (rows !== n + 1) fail('the printed script has ' + (rows - 1) + ' lines, not ' + n); await lone.keyboard.press('Escape');
  await lone.click('#alone'); await lone.waitForSelector('#desk:not([hidden])'); await lone.click('#auto'); await lone.waitForTimeout(900); const r = await lone.evaluate(() => ({ t: SSM.auto.t, issues: SSM.issues })); if (!(r.t > 0.4)) fail('the rehearsal clock does not run'); r.issues.forEach(m => fail('while rehearsing: ' + m)); await lone.close();
  return 'follows the game, its buttons and keys work, rehearsal runs, the script prints'; };

const CHECKS = [['The words and the timetable', WORDS], ['Played in order', FORWARD], ['Backwards, then forwards', BACKWARD], ['Jumping straight to any beat', JUMPS], ['The presenter window', PRESENTER], ['Hold and go', HOLD], ['The vote about the photographs', VOTE('upload')], ['The vote about the route', VOTE('route')], ['The vote about the butterfly', VOTE('butterfly')], ['Taking the wheel', WHEEL], ['The missions', MISSIONS]];

/* ================================================================ PICTURES */
const escape = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/* One copy does all the pictures: the slow part is preparing the materials for the first few,
   and three copies would only queue up for the same work. */
const takePictures = async (G) => { const dir = path.resolve(pictures), t0 = Date.now(); fs.mkdirSync(dir, { recursive: true });
  const all = await G.run(() => SSM.auto.beats.map(b => ({ id: b.id, i: b.i, t0: b.t0, t1: b.t1, who: b.who ? SSM.CAST[b.who].short || SSM.CAST[b.who].name : '', scene: b.s.name, line: typeof b.say === 'function' ? b.say() : b.say || '', file: String(b.i).padStart(2, '0') + '-' + b.id + '.jpg' }))), suffix = when === 0.5 ? '' : '-at' + Math.round(when * 100), beats = all.filter(b => !only || only.includes(b.id));
  all.forEach(b => { b.file = b.file.replace('.jpg', suffix + '.jpg'); }); (only || []).filter(id => !all.some(b => b.id === id)).forEach(id => fail('there is no beat called ' + id)); if (!beats.length) return;
  await G.run(() => { SSM.auto.start(0); }); for (const b of beats) { G.doing = 'photographing beat ' + b.id;
    b.line = await G.run(async (b) => { SSM.draw = () => {}; const mid = b.t0 + (b.t1 - b.t0) * b.when, from = Math.max(b.t0 + 0.01, mid - 1.6); SSM.auto.seek(from); await window.pass(mid - from, 0.05); return SSM.auto.line || ''; }, Object.assign({ when }, b));
    const r = await G.run(() => { SSM.draw = window.realDraw; SSM.draw(); SSM.draw(); SSM.draw = () => {}; const i = SSM.renderer.info.render; return { calls: i.calls, tris: i.triangles }; }); Object.assign(b, r); await G.page.screenshot({ path: path.join(dir, b.file), type: 'jpeg', quality: 84, animations: 'disabled' }); if (b.i % 11 === 10) console.log('        ... ' + (beats.indexOf(b) + 1) + ' of ' + beats.length + ' pictures, ' + secs(t0)); }
  let html = '<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>Every beat</title><style>body{margin:24px;background:#15161f;color:#f7f0e0;font:16px/1.4 system-ui,sans-serif}h1{font-size:26px}h2{margin:32px 0 10px;font-size:20px}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(380px,1fr));gap:18px}figure{margin:0}img{width:100%;display:block;border-radius:4px}figcaption{padding:6px 2px}b{color:#ffd97a}small{color:#a9a6b5}</style><h1>Sunshine State Machine: ' + (when === 0.5 ? 'the middle of' : Math.round(when * 100) + ' percent through') + ' every beat</h1>', scene = '';
  /* Pictures from earlier runs stay on the sheet, so a few beats can be taken again. */
  for (const b of all.filter(b => fs.existsSync(path.join(dir, b.file)))) { if (b.scene !== scene) { html += (scene ? '</main>' : '') + '<h2>' + escape(b.scene) + '</h2><main>'; scene = b.scene; } html += '<figure><a href="' + b.file + '"><img loading="lazy" src="' + b.file + '" alt="Beat ' + b.id + '"></a><figcaption><b>' + b.id + '</b> ' + clockOf(b.t0) + ' ' + escape(b.who) + '<br>' + escape(b.line) + '' + (b.calls ? '<br><small>' + b.calls + ' draw calls, ' + (b.tris / 1000).toFixed(0) + ' thousand triangles</small>' : '') + '</figcaption></figure>'; }
  fs.writeFileSync(path.join(dir, 'contact-sheet' + suffix + '.html'), html + '</main></html>'); const heavy = beats.reduce((a, b) => b.calls > a.calls ? b : a);
  console.log('  ok    Pictures: ' + beats.length + ' in ' + secs(t0) + '. Open ' + path.join(dir, 'contact-sheet' + suffix + '.html')); console.log('        Heaviest view: beat ' + heavy.id + ', ' + heavy.calls + ' draw calls and ' + (heavy.tris / 1e6).toFixed(2) + ' million triangles.'); };

/* ================================================================ RUNNING IT ALL */
const LIMIT = 240000;   /* no single check may take longer than four minutes */
const crash = (m) => /crashed/.test(m) ? 'the browser tab crashed, most likely because the computer ran out of memory. This says nothing about the game. Close other programs, or run again with --copies 1' : m;
const copies = only ? 1 : Math.min(3, Math.max(1, Math.round(+arg('copies') || 3)));
const inTime = (p, what) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(what + ' took too long and was stopped')), LIMIT); })]).finally(() => clearTimeout(t)); };
(async () => {
  console.log('Checking the open world'); console.log('  ok    ' + wholeFiles() + ' files read'); if (problems.length) throw new Error('some files are broken, so the game was not started');
  const browser = await chromium.launch(), t0 = Date.now(), wide = +arg('width') || (pictures == null ? 960 : 1280), size = { width: wide, height: Math.round(wide * 9 / 16) };
  const games = await Promise.all([1, 2, 3].slice(0, copies).map(n => openGame(browser, n, quality, size))); const slow = await games[0].run(() => SSM.modules.filter(m => m.ms > 0).sort((a, b) => b.ms - a.ms).slice(0, 3).map(m => m.name + ' ' + (m.ms / 1000).toFixed(1) + ' s').join(', '));
  console.log('  ok    ' + ['One copy', 'Two copies', 'Three copies'][copies - 1] + ' loaded in ' + secs(t0) + (slow ? ' (longest: ' + slow + ')' : ''));
  const readIssues = async (G) => { (await G.run(() => SSM.issues.splice(0))).forEach(m => { const what = m.slice(m.indexOf(': ') + 2), at = G.places.get(what); fail('while ' + G.doing + ': ' + m + (at ? ' (' + at + ')' : ''), m); }); }; for (const G of games) { G.doing = 'loading'; await readIssues(G); }
  const queue = CHECKS.slice(); if (!only) await Promise.all(games.map(async (G) => { for (let c; !G.dead && (c = queue.shift());) await job.run({ bad: 0 }, async () => { const [name, fn] = c, t = Date.now(); G.bad = 0; G.doing = 'checking: ' + name.toLowerCase(); try { const said = await inTime(fn(G), name); await readIssues(G); console.log(job.getStore().bad + G.bad ? '  bad   ' + name + ': see above. ' + secs(t) : '  ok    ' + name + ': ' + said + '. ' + secs(t)); } catch (e) { fail(name + ': ' + crash(e.message.split('\n')[0])); G.dead = /took too long|closed|crashed/.test(e.message); } }); }));
  if (!only && queue.length) fail('never checked, because every copy of the game had stopped: ' + queue.map(c => c[0]).join(', '));
  if (pictures != null) { const G = games.find(G => !G.dead); if (G) { for (const other of games) if (other !== G) await other.page.context().close(); await takePictures(G); await readIssues(G); } }
  await browser.close();
})().catch(e => fail(e.message)).finally(() => { notes.forEach(m => console.log('  note  ' + m));
  console.log(problems.length ? '\n' + problems.length + (problems.length === 1 ? ' problem' : ' problems') + ' found in ' + secs(began) + ':\n' + problems.map(p => '  - ' + p).join('\n') : '\n' + (only ? 'No errors in ' : 'Everything passed in ') + secs(began) + '.' + (pictures == null ? ' Now look at it: add --pictures <folder>.' : ' Look at the pictures.')); process.exit(problems.length ? 1 : 0); });
