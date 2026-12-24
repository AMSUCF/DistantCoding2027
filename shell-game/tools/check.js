#!/usr/bin/env node
/* check.js: plays the whole talk in a real browser and fails if anything breaks.
     node tools/check.js            walk every beat, write screenshots to tools/shots/
     node tools/check.js --quick    the same, without screenshots
   It presses the same keys a presenter would. It needs Playwright with Chromium. */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'), quick = process.argv.includes('--quick');
const out = path.join(__dirname, 'shots');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.md': 'text/plain' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});

const problems = [];
const fail = (m) => { problems.push(m); console.log('  FAIL ' + m); };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => fail('page error: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/status\.json|404/.test(m.text())) fail('console: ' + m.text()); });
  const game = (fn, arg) => page.evaluate(fn, arg);
  const idx = () => game(() => Game.index);
  const beats = () => game(() => BEATS.map(b => ({ id: b.id, skipTo: b.skipTo, input: b.input && b.input.type, auto: b.auto })));

  await page.goto(base); await page.waitForSelector('body.ready');
  await game(() => { localStorage.removeItem('shellgame.room'); }); await page.reload(); await page.waitForSelector('body.ready');
  await page.addStyleTag({ content: '#card, #stamp { animation: none !important; }' });
  const B = await beats();
  if (!quick) { fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true }); }
  console.log('Walking ' + B.length + ' beats with real key presses');

  // 1. Forward through the whole talk.
  const answers = { hands0: ['1', '2'], quest: ['2'], rename: ['2'], upload: ['3'], butterfly: ['3'] };
  let i = 0, seen = 0;
  while (true) {
    const at = await idx();
    if (at !== i) { fail('expected beat ' + i + ' (' + B[i].id + ') but the game is at ' + at); break; }
    seen++;
    const key = await game(() => (G.input ? G.input.key : null));
    if (key && answers[key]) for (const k of answers[key]) await page.keyboard.press(k);
    await game(() => Game.settle()); await sleep(90);
    if (!quick) await page.screenshot({ path: path.join(out, String(i).padStart(2, '0') + '-' + B[i].id + '.png') });
    const overflow = await game(() => { const c = document.getElementById('card'); if (c.classList.contains('hidden')) return null; const r = c.getBoundingClientRect(), s = document.getElementById('stage').getBoundingClientRect(); return r.left < s.left - 1 || r.right > s.right + 1 || r.top < s.top - 1 || r.bottom > s.bottom + 1 ? Math.round(r.width) + 'x' + Math.round(r.height) : null; });
    if (overflow) fail('the card on beat ' + B[i].id + ' runs off the stage (' + overflow + ')');
    const cap = await game(() => { const e = document.getElementById('cap-say'); return e.scrollHeight > 74 ? e.textContent.length : 0; });
    if (cap) fail('the caption on beat ' + B[i].id + ' is too long to fit (' + cap + ' characters)');
    if (i === B.length - 1) break;
    const next = B[i].skipTo ? B.findIndex(b => b.id === B[i].skipTo) : i + 1;
    await page.keyboard.press('ArrowRight'); await sleep(40);
    i = next;
  }
  console.log('  reached beat ' + i + ' of ' + (B.length - 1) + ' (' + seen + ' beats shown)');
  const room = await game(() => G.room);
  if (room.hands0 !== 12) fail('hand count was not recorded: ' + room.hands0);
  if (room.quest !== 2 || room.votes.rename !== 2 || room.votes.upload !== 3 || room.votes.butterfly !== 3) fail('votes were not recorded: ' + JSON.stringify(room));

  // 2. Backwards from the end, one press at a time.
  for (let k = 0; k < 12; k++) { const before = await idx(); await page.keyboard.press('ArrowLeft'); await sleep(30); if (await idx() !== before - 1) { fail('back did not step back from beat ' + before); break; } }
  console.log('  back navigation: ok');

  // 3. The beats that run themselves really do, and stop where they should.
  const nh = B.findIndex(b => b.id === 'nohands');
  await game(n => Game.goto(n), nh); const t0 = Date.now();
  await page.waitForFunction(id => BEATS[Game.index].id === id, 'interrupt', { timeout: 20000 }).catch(() => fail('the no-hands section did not advance itself'));
  console.log('  self-play: reached INTERRUPT by itself in ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');
  await sleep(600); if (B[await idx()].id !== 'interrupt') fail('self-play ran past INTERRUPT');

  // 4. Deep links, and the room's answers surviving a reload.
  await page.goto(base + '#30'); await page.reload(); await page.waitForSelector('body.ready');
  if (await idx() !== 30) fail('deep link #30 opened beat ' + await idx());
  if ((await game(() => G.room.hands0)) !== 12) fail('the hand count did not survive a reload');
  console.log('  deep link and reload: ok');

  // 5. Each shell really plays.
  const go = async (id) => { await game(n => Game.goto(n, true), B.findIndex(b => b.id === id)); await sleep(60); };
  const click = async (x, y) => { const r = await page.locator('#screen').boundingBox(); await page.mouse.click(r.x + x / 320 * r.width, r.y + y / 180 * r.height); await sleep(40); };
  await go('parser'); await page.keyboard.type('xyzzy'); await page.keyboard.press('Enter');
  if (!(await game(() => G.s[0].lines.some(l => /different cave/.test(l.s))))) fail('the parser did not answer XYZZY');
  await page.keyboard.type('make it work'); await page.keyboard.press('Enter');
  if (!(await game(() => G.s[0].lines.some(l => /I don't know the word "MAKE"/.test(l.s))))) fail('the parser did not refuse MAKE');
  if ((await idx()) !== B.findIndex(b => b.id === 'parser')) fail('typing in the parser moved the talk');
  await go('look'); await page.keyboard.type('read CLAUDE.md'); await page.keyboard.press('Enter');
  if (!(await game(() => G.s[0].lines.some(l => /a talk, not a product/.test(l.s))))) fail('the last parser could not READ CLAUDE.md');
  await go('lab-look'); await click(30, 160); await click(160, 60);
  if (!(await game(() => /MAKE/.test(G.s[1].msg) && G.s[1].sentence === 'LOOK AT MONITOR'))) fail('point and click did not work in the Toolbox: ' + await game(() => G.s[1].sentence + ' / ' + G.s[1].msg));
  await go('desk-slot'); const pulls = await game(() => G.s[2].pulls); await click(250, 132);
  if ((await game(() => G.s[2].pulls)) !== pulls + 1) fail('the slot machine did not pull');
  await go('party'); const turn = await game(() => G.s[3].turn); await click(40, 147);
  if ((await game(() => G.s[3].turn)) !== turn + 1) fail('APPROVE on the battle menu did not take a turn');
  await go('mcp'); await click(48, 38);
  if (!(await game(() => /ZOTERO/.test(G.s[4].tip)))) fail('clicking an island on the map did nothing');
  console.log('  parser, toolbox, slot machine, battle menu and map all respond');

  // 6. Reduced motion: nothing depends on an animation.
  const calm = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  calm.on('pageerror', e => fail('page error (reduced motion): ' + e.message));
  await calm.goto(base + '#' + B.findIndex(b => b.id === 'dive')); await calm.waitForSelector('body.ready');
  if ((await calm.evaluate(() => G.cam.z)) !== 0) fail('reduced motion: the camera did not snap');
  await calm.close();

  const issues = await game(() => Game.issues);
  issues.forEach(m => fail('caught while running: ' + m));
  await browser.close(); server.close();
  console.log(problems.length ? '\n' + problems.length + ' problem(s).' : '\nAll checks passed.' + (quick ? '' : ' Screenshots are in tools/shots/. Look at them.'));
  process.exit(problems.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
