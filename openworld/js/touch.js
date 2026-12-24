/* touch.js: the whole game with fingers, for phones and tablets.

   The rule is that a finger presses the same keys a keyboard does. A button on the
   glass says `KeyE`, and everything after that is the ordinary game, so no mission
   needs to know what it is being played on.

     left half of the picture    put a thumb down anywhere and push: that is the stick.
                                 A gentle push walks, a full push runs. In a car it steers.
     right half                  drag to look around
     lower right                 what your right thumb needs: JUMP and PAPERS on foot,
                                 GAS, BRAKE, HORN and DRIFT in a car
     the yellow prompt           GET IN, TALK TO and so on: tap the words themselves
     the round button at the top everything else: map, radio, reading, the other professor

   On autopilot, tap the picture and a small bar appears: back, hold, on, take the wheel.

   A laptop with a touch screen starts with the keyboard; the first finger on the glass
   brings the buttons out, and the first key press puts them away. */
'use strict';
(() => {
const inp = SSM.input, T = SSM.touch, H = SSM.hud, W = SSM.play, root = document.getElementById('hud'), view = document.getElementById('view');
const clamp = SSM.clamp, act = (el, cls, v) => { if (el.classList.contains(cls) !== !!v) el.classList.toggle(cls, !!v); };

/* ---------- what is on the glass ---------- */
const make = (cls, html, label) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html || ''; if (label) e.setAttribute('aria-label', label); root.appendChild(e); return e; };
const key = (code, word, cls, label) => `<button type="button" class="tb ${cls || ''}" data-code="${code}" aria-label="${label || word}"><span>${word}</span></button>`;
const stick = make('stick rest', '<i></i>');
const right = make('thumb', `<div class="foot">${key('KeyF', 'PAPERS', 'small', 'Syllabus cannon')}${key('Space', 'JUMP', 'big')}</div><div class="car">${key('KeyH', 'HORN', 'small')}${key('Space', 'DRIFT', 'small', 'Handbrake')}${key('brake', 'BRAKE', 'mid', 'Brake, then reverse')}${key('gas', 'GAS', 'big')}</div>`);
const more = make('more', '<button type="button" class="tb round" data-do="tray" aria-label="More"><svg viewBox="0 0 24 24"><path d="M4 7 H20 M4 12 H20 M4 17 H20"/></svg></button>');
const TRAY = [['KeyM', 'MAP'], ['KeyR', 'READ SOMETHING'], ['KeyQ', 'RADIO'], ['Tab', 'PASS THE MIC'], ['KeyC', 'CAMERA'], ['KeyJ', 'QUESTIONS HEARD'], ['Escape', 'PAUSE'], ['KeyP', 'AUTOPILOT']];
const tray = make('tray', TRAY.map(t => key(t[0], t[1], 'wide')).join('') + '<button type="button" class="tb wide leave" data-do="leave"><span>LEAVE THIS JOB</span></button>');
const bar = make('autobar', `${key('ArrowLeft', '<svg viewBox="0 0 24 24"><path d="M19 5 L8 12 L19 19 Z M5 5 V19"/></svg>', 'round', 'Back a beat')}${key('Space', '<svg class="ho" viewBox="0 0 24 24"><path d="M8 5 V19 M16 5 V19"/></svg><svg class="go" viewBox="0 0 24 24"><path d="M7 5 L19 12 L7 19 Z"/></svg>', 'round', 'Hold, or go on')}${key('ArrowRight', '<svg viewBox="0 0 24 24"><path d="M5 5 L16 12 L5 19 Z M19 5 V19"/></svg>', 'round', 'Next beat')}<button type="button" class="tb wide" data-do="wheel"><span>TAKE THE WHEEL</span></button><button type="button" class="tb wide" data-do="pause"><span>PAUSE</span></button>`);

/* ---------- fingers or keys? ---------- */
T.use = (v) => { v = !!v; if (T.on === v && root.classList.contains('fingers') === v) return; T.on = v; root.classList.toggle('fingers', v); document.documentElement.classList.toggle('fingers', v); if (!v) { letGo(); act(tray, 'on', false); act(document.documentElement, 'traying', false); } SSM.emit('fingers', v); };
addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') T.use(true); }, true);
addEventListener('keydown', (e) => { if (T.on && !SSM.device.touch && !inp.typing) T.use(false); });

/* ---------- which finger is doing what ---------- */
const fingers = new Map();   /* pointer number: what it is holding */
let st = null, look = null, gas = 0, brake = 0, tapAt = 0, tapX = 0, tapY = 0, barFor = 0, keyed = false, keyAt = -1e9;
const R = () => clamp(Math.min(innerWidth, innerHeight) * 0.155, 46, 84);   /* how far the stick travels, in dots of the window */
const press = (code, v) => { if (code === 'gas') T.gas = v; else if (code === 'brake') T.brake = v; else inp.key(code, v); };
const letGo = () => { for (const f of fingers.values()) if (f.code) { press(f.code, false); f.el && f.el.classList.remove('down'); } fingers.clear(); st = look = null; T.gas = T.brake = false; inp.hold('run', false); four(0, 0); stick.className = 'stick rest'; stick.style.cssText = ''; };
/* Some jobs read the arrows as keys, some read the stick. Give them both. */
const dirs = { left: false, right: false, up: false, down: false }; const four = (x, y) => { const want = { left: x < -0.5, right: x > 0.5, up: y > 0.5, down: y < -0.5 }; for (const k in dirs) if (dirs[k] !== want[k]) { dirs[k] = want[k]; inp.hold(k, want[k]); if (want[k]) inp.press(k); } };
const over = () => !!(root.classList.contains('screened') || SSM.mode === 'menu');

/* A button acts as soon as the finger comes down. When the finger lifts, the browser also sends a click, and it sends it to
   whatever lies there by then: perhaps a question that has only just opened. That finger has already been used, so the
   click is thrown away. */
let used = false; T.spend = () => { used = true; };
addEventListener('pointerdown', (e) => { used = false; keyed = false; }, true);
addEventListener('click', (e) => { if (!used || !e.detail) return; used = false; e.stopImmediatePropagation(); e.preventDefault(); }, true);
addEventListener('keydown', () => { keyAt = performance.now(); if (!inp.typing) { keyed = true; barFor = 0; } }, true);
/* While somebody is talking, only a few of the buttons behind the round one can do anything. The rest are dim. */
const ours = (b) => b && (T.on || b.closest('.thumb, .tray, .autobar')) && !(b.closest('.tray.busy') && !/^(Escape|KeyP)$/.test(b.dataset.code));

root.addEventListener('pointerdown', (e) => { const b = e.target.closest && e.target.closest('[data-code]'); if (!b) return doing(e); const code = b.dataset.code; if (!code || !ours(b)) return; e.preventDefault();
  fingers.set(e.pointerId, { code, el: b }); b.classList.add('down'); press(code, true); if (b.closest('.tray')) act(tray, 'on', false); if (b.closest('.autobar')) barFor = 5; });
/* The other buttons act when the finger lifts, if it has not wandered off: dragging the view may begin on the little map.
   A browser makes no click for a second finger, and a driver has one on GAS, so the lifting itself is what counts. */
const begun = new Map(), doing = (e) => { const b = e.target.closest && e.target.closest('[data-do]'); if (b && e.pointerType === 'touch') begun.set(e.pointerId, { b, x: e.clientX, y: e.clientY }); };
addEventListener('pointerup', (e) => { const q = begun.get(e.pointerId); begun.delete(e.pointerId); if (!q || Math.hypot(e.clientX - q.x, e.clientY - q.y) > 16) return; used = true; act2(q.b); }); addEventListener('pointercancel', (e) => begun.delete(e.pointerId));
root.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-do], [data-code]'); if (!b) return; if (b.dataset.do) return act2(b);
  /* A click with no finger, mouse or key behind it comes from a screen reader, voice control or a switch. */
  const code = b.dataset.code; if (!ours(b) || performance.now() - keyAt < 500) return; press(code, true); setTimeout(() => press(code, false), code === 'gas' || code === 'brake' ? 700 : 120); if (b.closest('.tray')) act(tray, 'on', false); });
const act2 = (b) => { const d = b.dataset.do; if (d === 'tray') act(tray, 'on', !tray.classList.contains('on')); if (d === 'pause') H.screen('pause'); if (d === 'map' && T.on && !over()) H.screen('map'); if (d === 'wheel') SSM.auto.takeWheel();
  if (d === 'leave') { act(tray, 'on', false); W.leave(); } };
view.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') return; e.preventDefault(); act(tray, 'on', false);
  if (SSM.mode === 'auto') { tapAt = performance.now(); tapX = e.clientX; tapY = e.clientY; fingers.set(e.pointerId, { tap: true }); return; } if (SSM.mode !== 'play' || over()) return;
  const f = { x: e.clientX, y: e.clientY, ox: e.clientX, oy: e.clientY }; if (!T.whole && e.clientX < innerWidth * 0.48 && !st) { const r = R(); f.stick = true; f.ox = Math.max(r * 0.9, f.x); f.oy = Math.min(innerHeight - r * 0.9, f.y); st = f; stick.className = 'stick'; } else if (!look) { f.look = true; look = f; } else return; fingers.set(e.pointerId, f); });
addEventListener('pointermove', (e) => { const f = fingers.get(e.pointerId); if (!f || f.tap) return; if (f.code) { pedal(e, f); return; } if (f.look) { const k = T.turn = 1000 / Math.max(420, Math.min(innerWidth, innerHeight) * 1.25); inp.mx += (e.clientX - f.x) * k; inp.my += (e.clientY - f.y) * k * 0.9; } f.x = e.clientX; f.y = e.clientY;
  if (f.stick) { const r = R(), dx = f.x - f.ox, dy = f.y - f.oy, d = Math.hypot(dx, dy); if (d > r * 1.25) { /* the stick follows a thumb that wanders */ const k = (d - r * 1.25) / d; f.ox += dx * k; f.oy += dy * k; } } }, { passive: true });
/* GAS and BRAKE are neighbours: a thumb can slide from one to the other without lifting. */
const pedal = (e, f) => { if (f.code !== 'gas' && f.code !== 'brake') return; const other = f.code === 'gas' ? 'brake' : 'gas', b = right.querySelector(`[data-code=${other}]`), r = b.getBoundingClientRect(); if (Math.hypot(e.clientX - (r.left + r.right) / 2, e.clientY - (r.top + r.bottom) / 2) > r.width / 2) return; press(f.code, false); f.el.classList.remove('down'); f.code = other; f.el = b; b.classList.add('down'); press(other, true); };
const up = (e) => { const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); if (f.code) { used = true; if (![...fingers.values()].some(q => q.code === f.code)) press(f.code, false); if (f.el) f.el.classList.remove('down'); H.fingerUp(); } if (f === look) look = null; if (f === st) { st = null; inp.hold('run', false); four(0, 0); stick.className = 'stick rest'; stick.style.cssText = ''; }
  if (f.tap && e.type === 'pointerup' && performance.now() - tapAt < 400 && Math.hypot(e.clientX - tapX, e.clientY - tapY) < 20) barFor = barFor > 0 ? 0 : 5; };
addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('blur', letGo); document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); });
/* No menus, no magnifying glass, no zoom from a double tap, no page that slides about. */
for (const e of [view, root]) e.addEventListener('contextmenu', (ev) => { if (T.on) ev.preventDefault(); }); document.addEventListener('gesturestart', (e) => { if (SSM.mode !== 'menu') e.preventDefault(); });
/* The title screen may be zoomed with two fingers, to read it. Nothing could undo that afterwards, so leaving it undoes it. */
{ const vm = document.querySelector('meta[name=viewport]'), was = vm && vm.content; if (vm) SSM.on('mode', (e) => { vm.content = was + (e.to === 'menu' ? '' : ', maximum-scale=1'); }); }
/* A phone's own keyboard may push the page up, and not every phone puts it back. */
addEventListener('focusout', () => { if (T.on) setTimeout(() => scrollTo(0, 0), 80); });
view.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });

/* core.js calls this just after it has read the keyboard and the gamepad. */
T.poll = () => { if (!T.on || SSM.mode !== 'play') return; const car = W.player && W.player.V && !W.locked;
  if (st) { const r = R(); let x = clamp((st.x - st.ox) / r, -1, 1), y = clamp(-(st.y - st.oy) / r, -1, 1); const m = Math.min(1, Math.hypot(x, y)), k = m < 0.12 ? 0 : Math.pow((m - 0.12) / 0.88, 1.25) / m; x *= k; y *= k; four(x, car ? 0 : y); inp.move.x = clamp(x, -1, 1); inp.move.y = car ? 0 : clamp(y, -1, 1); inp.hold('run', !car && m > 0.93);
    const c = (v) => clamp(v, -r, r).toFixed(1); stick.style.cssText = `left:${st.ox}px;top:${st.oy}px;--x:${c(st.x - st.ox)}px;--y:${c(st.y - st.oy)}px`; }
  if (car) { const s = 0.14; gas = T.gas ? Math.min(1, gas + s) : Math.max(0, gas - s * 2); brake = T.brake ? Math.min(1, brake + s) : Math.max(0, brake - s * 2); if (gas > 0.02 || brake > 0.02) inp.pad = { rt: gas, lt: brake }; } else gas = brake = 0; };

/* ---------- the screen stays awake while something is playing ---------- */
let lock = null; const stay = async () => { if (lock || document.hidden || SSM.mode === 'menu' || !navigator.wakeLock) return; try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch (e) { lock = null; /* not allowed here: never mind */ } };
SSM.on('mode', (e) => { letGo(); act(tray, 'on', false); barFor = e.to === 'auto' ? 3 : 0; if (e.to === 'menu') { if (lock) lock.release(); } else stay(); }); document.addEventListener('visibilitychange', stay);

let turned = false;
SSM.module({ name: 'touch', order: 82, label: 'Making room for thumbs', build() { if (SSM.device.touch) T.use(true); }, update(d, t, dt) {
  if (!T.on) return; const play = SSM.mode === 'play', car = play && W.player && W.player.V, free = play && !W.locked && !W.talking && !over();
  act(root, 'thumbs', free); act(right, 'driving', car); if (!W.active) T.stick = T.whole = false; /* a job may ask for the stick, or for the whole picture to drag, while it is in charge */ act(stick, 'off', !play || over() || T.whole || !T.stick && (W.talking || W.locked && !st)); act(tray, 'job', play && !!W.active); act(tray, 'busy', W.locked); const wide = tray.classList.contains('on'); if (more.wide !== wide) { more.wide = wide; more.firstChild.setAttribute('aria-expanded', wide); act(document.documentElement, 'traying', wide); }
  if (SSM.mode === 'auto') { const A = SSM.auto; if (!A.done) barFor -= dt; act(bar, 'on', (barFor > 0 || (A.held || A.done) && !keyed) && !over()); act(bar, 'quiet', A.held && barFor <= 0 && !A.done); /* people hold a card to read it, so the bar shrinks to one button in the corner */ if (bar.held !== A.held) { bar.held = A.held; act(bar, 'held', A.held); bar.querySelector('[data-code=Space]').setAttribute('aria-pressed', !!A.held); } }
  if (play && !turned && W.started && SSM.device.phone && innerHeight > innerWidth && t > 4) { turned = true; if (!SSM.store.get('turned', false)) { SSM.store.set('turned', true); W.wait(7).then(() => H.toast('TURN THE PHONE SIDEWAYS TO SEE MORE.', { kind: 'hint' })); } } } });
})();
