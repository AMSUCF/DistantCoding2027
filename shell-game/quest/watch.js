#!/usr/bin/env node
/* watch.js: connects a real agent to the game while the talk is running.

     node quest/watch.js /path/to/the/folder/the/agent/is/working/in

   Every three seconds it looks at that folder. It reads the folder's commit
   messages, copies the folder's files into quest/live/, and writes
   quest/status.json. The game reads that file: the badge turns to LIVE, the
   ghost's shell fills in one piece per commit, and the door at minute
   thirteen opens on quest/live/index.html.

   Stop it with Ctrl+C. It then marks the quest as not live, and the game
   goes back to REPLAY by itself. */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const work = process.argv[2] && path.resolve(process.argv[2]);
if (!work || !fs.existsSync(work)) { console.error('Give the folder the agent is working in:\n  node quest/watch.js /path/to/folder'); process.exit(1); }
const here = __dirname, live = path.join(here, 'live'), status = path.join(here, 'status.json');
const SKIP = new Set(['.git', 'node_modules', '.venv', '__pycache__']);

function commits() {
  try {
    return cp.execFileSync('git', ['-C', work, 'log', '--reverse', '--pretty=format:%s'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split('\n').filter(Boolean).map(msg => ({ msg: msg.slice(0, 60) }));
  } catch (e) { return []; } // no commits yet
}
function copy(from, to, depth) {
  if (depth > 6) return;
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(from)) {
    if (SKIP.has(name) || name.startsWith('.')) continue;
    const a = path.join(from, name), b = path.join(to, name), st = fs.lstatSync(a);
    if (st.isSymbolicLink()) continue;
    if (st.isDirectory()) copy(a, b, depth + 1);
    else if (st.size < 20 * 1024 * 1024) fs.copyFileSync(a, b);
  }
}
function write(obj) { fs.writeFileSync(status + '.tmp', JSON.stringify(obj)); fs.renameSync(status + '.tmp', status); }

let last = -1;
function tick() {
  try {
    const list = commits();
    copy(work, live, 0);
    const page = fs.existsSync(path.join(live, 'index.html'));
    write({ live: true, commits: list, url: page ? 'quest/live/index.html' : null, updated: new Date().toISOString() });
    if (list.length !== last) { last = list.length; console.log(new Date().toLocaleTimeString() + '  ' + list.length + ' commits' + (page ? ', page ready' : ', no index.html yet') + (list.length ? '  "' + list[list.length - 1].msg + '"' : '')); }
  } catch (e) { console.error('watch: ' + e.message); }
}
function stop() { try { write({ live: false, commits: [], url: null }); } catch (e) { /* ignore */ } console.log('\nStopped. The game is back on REPLAY.'); process.exit(0); }
process.on('SIGINT', stop); process.on('SIGTERM', stop);
fs.rmSync(live, { recursive: true, force: true });
console.log('Watching ' + work + '\nThe game will show LIVE within five seconds. Ctrl+C to stop.');
tick(); setInterval(tick, 3000);
