/* hud.js: everything flat. The signs, captions, cards, map, menus and buttons
   that sit in front of the 3D world. All of it is ordinary HTML drawn over the
   picture; the looks are in css/world.css.

   The idea: the game is a STATE MACHINE, so the screen is a state diagram. Seven
   circles joined by arrows run along the top. The state we are in is ringed
   twice, the way a diagram marks an accepting state. A dashed line runs under
   all seven to REFUSE, because that move is available from every one of them.

   Other files talk to this one through SSM.hud: caption, card, choice, toast,
   title, intro, objective, prompts, state, clock, screen, and so on. All sizes
   are in rem, and one rem is a hundred-and-twenty-eighth of the screen's width,
   so the whole thing grows with the projector. */
'use strict';
(() => {
const { clamp, lerp, damp, smooth } = SSM, L = SSM.layout, C = SSM.C, ST = SSM.STATES;
const H = SSM.hud = {};
const root = document.getElementById('hud');
/* Make an element: el('div.card.quote', parent, html). */
const el = (sel, parent, html) => { const p = sel.split('.'), e = document.createElement(p[0] || 'div'); if (p.length > 1) e.className = p.slice(1).join(' '); if (html != null) e.innerHTML = html; if (parent) parent.appendChild(e); return e; };
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const put = (e, s) => { if (e.textContent !== s) e.textContent = s; };
const on = (e, cls, v) => { if (e.classList.contains(cls) !== !!v) e.classList.toggle(cls, !!v); };
const replay = (e, cls) => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); };
const fx = (n, o) => { if (SSM.audio && SSM.audio.fx) SSM.safe('hud.fx', () => SSM.audio.fx(n, o || {})); };
const seeking = () => !!(SSM.auto && SSM.auto.seeking);
/* The shape of the screen. 'tall' is a phone or tablet held upright, 'small' is a phone on its side: css/phone.css says what changes. */
const page = document.documentElement.classList, shape = () => { const w = innerWidth, h = innerHeight; page.toggle('tall', w < h); page.toggle('small', w >= h && h < 500); }; shape(); SSM.on('resize', shape); const isTall = () => page.contains('tall');
/* Things that happen later, on the game's own clock, so they wait when it waits. */
const later = []; const after = (secs, fn) => { const o = { at: SSM.wall + secs, fn }; later.push(o); return o; }; const forget = (o) => { const i = later.indexOf(o); if (i >= 0) later.splice(i, 1); };

/* ---------- the sun: our mark ----------
   A double-ringed accepting state. Its rays are arrows leading out of it.
   One of them is dashed: that one is REFUSE. */
const sunMark = (o = {}) => { const n = o.n || 12, R = o.r || [52, 63, 71, 88], len = R[3] - R[2], hw = o.hw || 6.5; let g = '';
  for (let i = 0; i < n; i++) { const no = i === (o.no == null ? 4 : o.no), tip = R[3] + (o.even || i % 2 ? 0 : 9); g += `<g class="ray${no ? ' no' : ''}" transform="rotate(${((i + (o.turn || 0)) / n * 360).toFixed(1)})"><path class="shaft" d="M0 ${-R[2]} V${-tip}"${no ? ` stroke-dasharray="${len * 0.29} ${len * 0.26}"` : ''}/><path class="head" d="M${-hw} ${-tip + 1} L0 ${-tip - hw * 1.55} L${hw} ${-tip + 1} Z"/></g>`; }
  const v = R[3] + 22; return `<svg class="sun ${o.cls || ''}" viewBox="${-v} ${-v} ${v * 2} ${v * 2}" aria-hidden="true"><g class="rays">${g}</g><circle class="outer" r="${R[1]}"/><circle class="inner" r="${R[0]}"/></svg>`; };

/* ---------- the layers, back to front ---------- */
root.className = 'hud'; root.dataset.mode = 'none';
const live = el('div.sr', root); live.setAttribute('aria-live', 'polite');
const bars = el('div.bars', root, '<i class="bar t"></i><i class="bar b"></i>');
const tags = el('div.tags', root);
const margin = el('div.margin', root); margin.setAttribute('aria-hidden', 'true');
const top = el('div.top', root);
const leftZone = el('div.zone.left', root), rightZone = el('div.zone.right', root), wideZone = el('div.zone.wide', root);
const coneBox = el('div.conebox', root);
const mapBox = el('div.minimap', root); mapBox.dataset.do = 'map'; /* with fingers, tap the little map for the big one: a tap, not a touch, or a thumb that lands there to look around would open it */
const radioBox = el('div.radio', root);
const veil = el('div.veil', root);
const toasts = el('div.toasts', root);
const bottom = el('div.bottom', root);
const menuBox = el('div.menu', root);
const shade = el('div.screens', root);

/* ---------- the state diagram ---------- */
const fsm = el('div.fsm', top); fsm.setAttribute('role', 'img');
fsm.innerHTML = '<i class="go"></i>' + ST.map((s, i) => `<div class="st" style="--c:${s.color}"><b><span>${i + 1}</span><svg viewBox="0 0 24 24"><path d="M5 12.8 L10 17.6 L19.4 6.8"/></svg></b><em>${s.name}</em></div>` + (i < 6 ? '<i class="ar"></i>' : '')).join('') + '<i class="rail"></i><u>REFUSE</u>';
const nodes = [...fsm.querySelectorAll('.st')];
let nowState = -2;
H.state = (i, done = []) => { nodes.forEach((n, k) => { on(n, 'now', k === i); on(n, 'done', !!done[k] && k !== i); }); on(fsm, 'before', i < 0); fsm.setAttribute('aria-label', i < 0 ? 'State machine: not started' : 'State ' + (i + 1) + ' of 7: ' + ST[i].name); root.style.setProperty('--now', i < 0 ? C.lemon : ST[i].color); if (i !== nowState) { nowState = i; if (nodes[i]) replay(nodes[i], 'pop'); } };

/* ---------- what is being counted ---------- */
const stats = el('div.stats', top);
const heardBox = el('div.stat.heard', stats, '<i>?</i><b>0</b><span>QUESTIONS <br>HEARD</span>'), billBox = el('div.stat.bill', stats, '<span>INVENTED <br>BILL</span><b>$0.00</b>'), clockBox = el('div.stat.clock', stats, '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><path d="M12 6.6 V12 L15.6 14.4"/></svg><b>10:00</b>');
const heardN = heardBox.querySelector('b'), billN = billBox.querySelector('b'), clockN = clockBox.querySelector('b');
const money = (v) => '$' + (v < 1000 ? v.toFixed(2) : Math.floor(v).toLocaleString('en-US') + (v % 1).toFixed(2).slice(1));
const mmss = (s) => { s = Math.max(0, Math.ceil(s - 0.001)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
H.clock = (s) => { on(clockBox, 'on', s != null); if (s != null) { put(clockN, mmss(s)); on(clockBox, 'low', s < 11 && SSM.mode === 'play'); } };
SSM.on('hold', (v) => on(clockBox, 'held', v));
SSM.on('heard', (e) => { if (seeking()) return; replay(heardBox, 'pop'); if (SSM.mode === 'play') H.toast(e.n === 1 ? 'ONE QUESTION HEARD' : e.n + ' QUESTIONS HEARD', { kind: 'heard' }); });

/* ---------- what we are doing ---------- */
const goal = el('div.goal', top, '<i></i><span></span>'), goalText = goal.querySelector('span');
H.objective = (t) => { on(goal, 'on', !!t); if (t && goalText.textContent !== t) { const same = goalText.textContent.replace(/\d+/g, '') === String(t).replace(/\d+/g, ''); goalText.textContent = t; if (!same) replay(goal, 'pop'); } };

/* ---------- the bottom of the screen: one column, so nothing in it can overlap ---------- */
const choiceBox = el('div.choice', bottom), extraBox = el('div.prompts.extra', bottom), promptBox = el('div.prompts', bottom), ticker = el('div.ticker', bottom), capBox = el('div.cap', bottom, '<strong></strong><p></p>');
const capWho = capBox.querySelector('strong'), capText = capBox.querySelector('p');
H.caption = (c) => { if (!c || !c.text) { on(capBox, 'on', false); return; } const same = capBox.classList.contains('on') && capText.textContent === c.text; put(capWho, c.who || ''); on(capWho, 'none', !c.who); capText.textContent = c.text; capBox.style.setProperty('--c', c.color || C.cream); on(capBox, 'on', true); if (!same) { hug(); replay(capBox, 'pop'); live.textContent = (c.who ? c.who + ': ' : '') + c.text; } };
/* Shrink the caption's box to the width of its longest line. */
const hug = () => { capBox.style.width = ''; if (!capText.firstChild || !capBox.offsetWidth) return; const r = document.createRange(); r.selectNodeContents(capText); const w = r.getBoundingClientRect().width, cs = getComputedStyle(capBox); if (w) capBox.style.width = Math.ceil(Math.max(w, capWho.offsetWidth) + parseFloat(cs.paddingLeft) * 2 + 2) + 'px'; };
SSM.on('resize', hug);
/* Each prompt names a key, and is also a button that presses it (see touch.js). If only the words change, the button
   stays the same one, because a finger may be resting on it. */
const CODES = { E: 'KeyE', W: 'KeyW', R: 'KeyR', F: 'KeyF', H: 'KeyH', X: 'KeyX', SPACE: 'Space', 1: 'Digit1', 2: 'Digit2', 3: 'Digit3', '\u2190': 'ArrowLeft', '\u2192': 'ArrowRight' }; let promptKeys = '';
const chips = (list) => list.map(p => { const k = String(p.key).split(' '), one = k.length === 1; return `<span class="${one ? CODES[k[0]] ? /^\d$/.test(k[0]) ? 'n' : 'tap' : 'only' : 'two'}"${one && CODES[k[0]] ? ` data-code="${CODES[k[0]]}" role="button"` : ''}>${k.map(q => `<kbd${!one && CODES[q] ? ` data-code="${CODES[q]}" role="button"` : ''}>${esc(q)}</kbd>`).join('')}<em>${esc(p.label)}</em></span>`; }).join('');
let owed = null; const lateList = () => { if (owed && !promptBox.querySelector('.down')) { const l = owed[0]; owed = null; H.prompts(l); } };
H.fingerUp = lateList;   /* touch.js says when a finger has left a prompt */
/* For fingers only: buttons for things that a keyboard player is told about in words. */
H.extra = (list) => { on(extraBox, 'on', list && list.length); extraBox.innerHTML = list ? chips(list) : ''; };
H.prompts = (list) => { list = list || []; if (promptBox.querySelector('.down')) { owed = [list]; return; } owed = null; on(promptBox, 'on', list.length); const ks = list.map(p => p.key).join('|'); if (!list.length) { promptKeys = ''; return; } if (ks === promptKeys) { [...promptBox.children].forEach((e, i) => put(e.querySelector('em'), list[i].label)); return; } promptKeys = ks;
  promptBox.innerHTML = chips(list); };

/* ---------- LOCAL NEWS ---------- */
let tickerOff = null;
H.headline = (text, secs = 6.5) => { if (tickerOff) forget(tickerOff); if (!text) { on(ticker, 'on', false); return; } ticker.innerHTML = `<b>LOCAL NEWS</b><p><span>${esc(text)}</span></p>`; (SSM.mode === 'play' ? top : bottom).insertBefore(ticker, SSM.mode === 'play' ? null : capBox); on(ticker, 'on', true); replay(ticker, 'pop'); tickerOff = after(secs, () => on(ticker, 'on', false)); };

/* ---------- short messages ---------- */
const TOAST = { approve: '<svg viewBox="0 0 24 24"><path d="M4.5 12.8 L10 18 L19.8 6.4"/></svg>', heard: '<i>?</i>', question: '<i>?</i>', lap: '<svg viewBox="0 0 24 24"><path d="M19 12 A7 7 0 1 1 15.6 6"/><path d="M12.4 5.2 L16.4 6.2 L15.2 10.2"/></svg>', hold: '<svg viewBox="0 0 24 24"><path d="M8 5 V19 M16 5 V19"/></svg>', warn: '<i>!</i>', stunt: '<svg viewBox="0 0 24 24"><path d="M3 18 C8 5 15 4 20 11"/><path d="M20.6 4.8 V11.4 H14"/></svg>' };
/* 'E to use.' becomes a picture of the E key, then 'to use.' */
const keys = (s) => s.replace(/\b((?:[A-Z] )*[A-Z])(?= (?:to|for) )/g, (m) => m.split(' ').map(k => `<kbd>${k}</kbd>`).join(''));
H.toast = (text, o = {}) => { if (!text) return; const kind = o.kind || 'hint'; if (seeking() && kind !== 'approve') return;
  if (kind === 'hold') toasts.querySelectorAll('.t-hold').forEach(e => e.remove()); const go = kind === 'hold' && text === 'GO';
  const t = el('div.toast.t-' + kind, null, (go ? '<svg viewBox="0 0 24 24"><path d="M7 4.5 L19.5 12 L7 19.5 Z"/></svg>' : TOAST[kind] || '') + `<span>${o.who ? '<small>' + esc(o.who) + '</small>' : ''}${kind === 'hint' ? keys(esc(text)) : esc(text)}</span>`); toasts.appendChild(t);
  const all = [...toasts.children]; for (let i = 0; i < all.length - (SSM.mode === 'play' ? 4 : 5); i++) all[i].remove(); live.textContent = text;
  const secs = o.secs || (kind === 'question' ? 6 : clamp(1.6 + text.length * 0.05, 2.2, 5)); after(go ? 1 : secs, () => { t.classList.add('out'); after(0.35, () => t.remove()); }); };

/* ---------- names, big ---------- */
const titleBox = el('div.title', leftZone), introBox = el('div.intro', root);
let titleOff = null, introOff = null;
H.title = (t, secs = 2.6) => { if (titleOff) forget(titleOff); titleOff = null; if (!t) { on(titleBox, 'on', false); on(wideZone, 'logo', false); return; }
  /* The name of the game gets the whole mark, not just the words. */
  if (t.big === 'SUNSHINE STATE MACHINE') { titleBox.className = 'title lock'; titleBox.innerHTML = `${sunMark()}<div><small>${esc(t.small)}</small><h1><span>SUNSHINE</span><span>STATE MACHINE</span></h1><p>${esc(t.kicker)}</p></div>`; }
  else { const n = ST.findIndex(s => s.name === t.big), long = t.big.length, two = long > 15 && / /.test(t.big);
    let cut = -1; if (two) for (let i = 0; i < long; i++) if (t.big[i] === ' ' && Math.abs(i - long / 2) < Math.abs(cut - long / 2)) cut = i; const words = two ? esc(t.big.slice(0, cut)) + '<br>' + esc(t.big.slice(cut + 1)) : esc(t.big); titleBox.className = 'title' + (two ? ' two' : ''); titleBox.style.setProperty('--c', n >= 0 ? ST[n].color : C.lemon); titleBox.innerHTML = `<small>${esc(t.kicker || '')}</small><h2 style="--n:${long}">${n >= 0 ? '<b><i>' + (n + 1) + '</i></b>' : ''}<span>${words}</span></h2>${t.small ? '<p>' + esc(t.small) + '</p>' : ''}`; }
  on(titleBox, 'on', true); replay(titleBox, 'pop'); live.textContent = t.big + '. ' + (t.small || ''); titleOff = after(secs, () => { on(titleBox, 'on', false); }); titleOff.waits = true; };
H.intro = (p, secs = 2.4) => { if (introOff) forget(introOff); if (!p) { on(introBox, 'on', false); return; } introBox.style.setProperty('--c', p.color || C.lemon); introBox.innerHTML = `<div class="slab"></div><h2>${esc(p.name)}</h2><p>${esc(p.role || '')}</p>`; on(introBox, 'on', true); replay(introBox, 'pop'); introOff = after(secs, () => on(introBox, 'on', false)); introOff.waits = true; };

/* ---------- the picture itself: black bars, fades ---------- */
H.letterbox = (k) => root.style.setProperty('--lb', clamp(+k || 0));
H.fade = (k, color) => { veil.style.opacity = clamp(+k || 0); if (color) veil.style.background = color; };

/* ---------- radio ---------- */
let radioOff = null;
H.radio = (r) => { if (radioOff) forget(radioOff); if (!r) { on(radioBox, 'on', false); return; } const say = SSM.RADIO && SSM.RADIO[r.id], line = say ? say[Math.floor(SSM.wall * 7) % say.length] : ''; radioBox.innerHTML = `<div class="dial"><i style="left:${12 + (r.id ? Object.keys(SSM.RADIO || {}).indexOf(r.id) + 1 : 0) * 14}%"></i></div><h3>${esc(r.name)}</h3><p>${esc(r.tag || '')}</p>${line ? '<q>' + esc(line) + '</q>' : ''}`; on(radioBox, 'on', true); replay(radioBox, 'pop'); radioOff = after(4.5, () => on(radioBox, 'on', false)); };

/* ================================================================ CARDS
   One card at a time. It slides in on the right, and the picture moves over to
   make room for it (see `slide` below), so a card never lands on a face. */
const q1 = (t) => /^[\u201c"]/.test(t) ? esc(t) : '\u201c' + esc(t) + '\u201d';
const paper = (q) => `<blockquote class="${q.text.length > 130 ? 'long' : q.text.length < 60 ? 'brief' : ''}">${q1(q.text)}</blockquote><cite>${esc(q.cite)}</cite>${q.flag ? '<mark>' + esc(q.flag) + '</mark>' : ''}`;
const foot = (c) => c.foot ? `<footer>${esc(c.foot)}</footer>` : '';
const nl = (s) => esc(s).replace(/\n/g, '<br>');
const carLine = (s) => s.startsWith('>') ? `<li class="me">${esc(s.slice(1).trim())}</li>` : `<li>${esc(s)}</li>`;
const KIND = {
  quote: (c) => paper(c) + foot(c),
  pair: (c) => `<article class="paper">${paper(c.a)}</article><article class="paper">${paper(c.b)}</article>`,
  note: (c) => `<h3>${esc(c.title)}</h3><p>${nl(c.body || '')}</p>${foot(c)}`,
  file: (c) => /^THE (CAR|BOOTH)$/.test(c.name) ? `<header>${sunMark()}<span>${esc(c.name)}</span></header><ul>${c.lines.map(carLine).join('')}</ul>${foot(c)}` : `<header><i></i><span>${esc(c.name)}</span></header><ol>${c.lines.map(l => `<li>${esc(l) || '&nbsp;'}</li>`).join('')}</ol>${foot(c)}`,
  list: (c) => `<h3>${esc(c.title)}</h3><dl>${c.items.map(i => Array.isArray(i) ? `<div><dt>${esc(i[0])}</dt><dd>${esc(i[1] || '')}</dd></div>` : `<div><dt>${esc(i)}</dt></div>`).join('')}</dl>${foot(c)}`,
  forecast: (c) => `<h3>${esc(c.title)}</h3><ol>${c.rows.map(r => `<li><b>${esc(r[0])}</b><p>${esc(r[1])}<cite>${esc(r[2])}</cite></p></li>`).join('')}</ol>${foot(c)}`,
  photo: (c) => `<figure><img src="${esc(c.src)}" alt="${esc(c.alt)}"${c.zoom ? ` class="zoom" style="--zx:${c.zoom[0] * 100}%;--zy:${c.zoom[1] * 100}%;--z:${c.zoom[2]}"` : ''}></figure>${c.title ? '<h3>' + esc(c.title) + '</h3>' : ''}${c.text ? `<blockquote>\u201c${esc(c.text)}\u201d</blockquote><cite>${esc(c.cite || '')}</cite>` : ''}${(c.options || []).map((o, i) => `<button data-n="${i + 1}"><kbd>${i + 1}</kbd><span>${esc(o)}</span></button>`).join('')}${foot(c)}`,
  board: (c) => `<h3>${esc(c.title)}</h3>${(c.rows || []).length ? '<dl>' + c.rows.map(r => `<div><dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd></div>`).join('') + '</dl>' : ''}<ul>${(c.quotes || []).map((q, i) => `<li style="--i:${i}"><p>${esc(q.q)}</p><small>${esc(q.who)}</small></li>`).join('')}</ul>${foot(c)}`,
  door: (c) => `<h3>${esc(c.title)}</h3><div class="pane"><iframe src="${esc(c.src)}" title="${esc(c.title)}"></iframe></div>${foot(c)}`,
  credits: (c) => `${sunMark()}<div>${c.lines.map((l, i) => i === 0 ? `<h2>${esc(l)}</h2>` : l ? `<p>${esc(l)}</p>` : '<br>').join('')}</div>${foot(c)}`,
  unseen: (c) => `<ol>${(c.items || SSM.UNSEEN).map((t, i) => `<li><i></i><span>${esc(t)}</span></li>`).join('')}</ol>`,
  vote: (c) => `<h3>${esc(c.title)}</h3>${c.sub ? '<p>' + esc(c.sub) + '</p>' : ''}<div class="opts">${c.options.map((o, i) => `<span class="${c.picked === i + 1 ? 'picked' : ''}"><kbd>${i + 1}</kbd>${esc(o.label || o)}</span>`).join('')}</div>`
};
let cardNow = null, cardEl = null, leaving = false;
const sameCard = (a, b) => a && b && a.k === b.k && (a.k === 'file' ? a.name === b.name : a.k === 'unseen' ? true : JSON.stringify(a) === JSON.stringify(b));
/* Make a tall card a little smaller until it fits between the diagram and the caption. */
const fit = () => { if (!cardEl) return; const z = cardEl.parentNode, room = z.clientHeight; let k = 1; cardEl.style.fontSize = ''; for (let i = 0; i < 9 && cardEl.offsetHeight > room && room > 60; i++) { k *= 0.95; cardEl.style.fontSize = k + 'rem'; } };
const drop = () => { leaving = false; if (!cardEl) return; const e = cardEl; cardEl = null; cardNow = null; e.classList.add('out'); setTimeout(() => e.remove(), 320); on(root, 'has-card', false); on(root, 'has-wide', false); };
let cardWas = ''; H.card = (c) => {
  /* The director clears a card and puts up the next one in the same breath, so wait one breath before taking it down. */
  if (!c) { if (cardEl && !leaving) { leaving = true; queueMicrotask(() => { if (leaving) drop(); }); } return; }
  leaving = false; const make = KIND[c.k]; if (!make) return;
  /* The seven words stand in the lake, ten metres tall. If they are there, a list here would only get in their way. */
  if (c.k === 'unseen' && SSM.sets && SSM.sets.unseen && !isTall()) { drop(); return; }
  if (cardEl && sameCard(cardNow, c)) { cardNow = c; if (c.k === 'file') { const box = cardEl.querySelector('ul,ol'), have = box.children.length; if (JSON.stringify(c) !== cardWas) { cardWas = JSON.stringify(c); cardEl.innerHTML = make(c); [...cardEl.querySelectorAll('li')].slice(have).forEach(l => l.classList.add('new')); fit(); } } if (c.k === 'unseen') lightUnseen(c.n); return; }
  if (cardEl) { cardEl.remove(); cardEl = null; } const wide = ['pair', 'board', 'door', 'credits'].includes(c.k); cardWas = JSON.stringify(c);
  const car = c.k === 'file' && /^THE (CAR|BOOTH)$/.test(c.name); cardNow = c; cardEl = el('div.card.k-' + c.k + (car ? '.car' : '') + (c.k === 'quote' ? '.paper' : '') + (c.big ? '.big' : ''), wide ? wideZone : c.k === 'unseen' ? leftZone : rightZone, make(c));
  on(root, 'has-card', !wide && c.k !== 'unseen'); on(root, 'has-wide', wide); if (c.k === 'unseen') lightUnseen(c.n); fit(); if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(fit);
  cardEl.querySelectorAll('button[data-n]').forEach(answer);
  if (picking && c.k === 'photo') pairPhoto(); live.textContent = cardEl.innerText;
};
const lightUnseen = (n) => [...cardEl.querySelectorAll('li')].forEach((l, i) => on(l, 'lit', i < n));

/* ================================================================ 1, 2, 3
   A question for the room. In autopilot the director listens to the keys, so
   here only a click counts; in the open world the keys are read here too. */
/* A browser makes a click only when one finger is on the glass, and somebody driving has two or three. So an answer counts
   when its own finger lifts, and the click that may follow is ignored. A thumb that was already there when the question
   appeared does not answer it by accident. */
let lifted = 0, shown = 0; const answer = (b) => { let from = 0; b.onpointerdown = (e) => { e.preventDefault(); from = performance.now(); };
  b.onpointerup = (e) => { if (e.pointerType === 'mouse') return; lifted = performance.now(); const r = b.getBoundingClientRect(); if (!from || from - shown < 250 || e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return; from = 0; if (SSM.touch.spend) SSM.touch.spend(); pickNow(+b.dataset.n); };
  b.onclick = () => { if (performance.now() - lifted > 600) pickNow(+b.dataset.n); }; };
let picking = null; const RING = 2 * Math.PI * 20;
const ringOf = (secs) => secs ? `<svg class="ring" viewBox="0 0 48 48"><circle r="20" cx="24" cy="24"/><circle class="left" r="20" cx="24" cy="24" stroke-dasharray="${RING}"/><text x="24" y="31">${Math.ceil(secs)}</text></svg>` : '';
H.choice = (c) => {
  if (!c) { if (seeking()) wipe(); picking = null; on(choiceBox, 'on', false); return; }
  const opts = c.options.map(o => typeof o === 'string' ? { label: o } : o), long = opts.some(o => o.label.length > 34) || opts.length > 3, vote = !long && !!c.secs;
  if (SSM.mode === 'auto' && cardEl) drop(); /* a vote gets the screen to itself */
  picking = { c, opts, left: c.secs || 0, secs: c.secs || 0, done: false }; choiceBox.className = 'choice' + (long ? ' long' : '') + (vote ? ' vote' : '');
  choiceBox.innerHTML = `<header><div>${c.title ? '<h3>' + esc(c.title) + '</h3>' : ''}${c.sub ? '<p>' + esc(c.sub) + '</p>' : ''}</div>${ringOf(c.secs)}</header><div class="opts">${opts.map((o, i) => `<button data-n="${i + 1}" class="${/^REFUSE/i.test(o.label) ? 'no' : ''}"><kbd>${i + 1}</kbd><span>${esc(o.label)}${o.small ? '<small>' + esc(o.small) + '</small>' : ''}</span></button>`).join('')}</div>`;
  on(choiceBox, 'on', true); replay(choiceBox, 'pop'); shown = performance.now(); choiceBox.querySelectorAll('button').forEach(answer);
  if (cardEl && cardNow.k === 'photo') pairPhoto(); if (SSM.mode === 'play' && document.pointerLockElement) document.exitPointerLock(); live.textContent = (c.title || 'Choose') + '. ' + opts.map((o, i) => (i + 1) + ', ' + o.label).join('. ');
};
/* A photograph carries its own three answers, so the panel steps aside for it. */
const pairPhoto = () => { on(choiceBox, 'on', false); if (picking.secs && !cardEl.querySelector('.ring')) cardEl.insertAdjacentHTML('beforeend', ringOf(picking.secs)); fit(); };
const mark = (n) => { for (const box of [choiceBox, cardEl]) if (box) box.querySelectorAll('button[data-n]').forEach(b => { on(b, 'picked', +b.dataset.n === n); on(b, 'not', +b.dataset.n !== n); }); };
const pickNow = (n) => { const p = picking; if (!p || p.done || n < 1 || n > p.opts.length) return; p.done = true; mark(n); if (p.c.onPick) SSM.safe('hud.pick', () => p.c.onPick(n)); };
SSM.on('vote', (v) => { if (cardNow && cardNow.k === 'photo') { if (picking) picking.done = true; mark(v.n); } });
const choiceTick = (dt) => { const p = picking; if (!p) return; const pad = SSM.input;
  if (SSM.mode === 'play' && !p.done && !open.name) { const n = pad.pressed('one') ? 1 : pad.pressed('two') ? 2 : pad.pressed('three') ? 3 : numpad; if (n) { pickNow(n); return; } }
  if (!p.secs || p.done) return; p.left = Math.max(0, p.left - dt * (SSM.mode === 'auto' && SSM.auto ? smooth(SSM.auto.rate) : 1)); const holder = cardEl && cardEl.querySelector('.ring') || choiceBox.querySelector('.ring'); if (!holder) return;
  holder.querySelector('.left').style.strokeDashoffset = RING * (1 - p.left / p.secs); const t = holder.querySelector('text'); put(t, String(Math.ceil(p.left))); on(holder, 'low', p.left < 2.5); };
let numpad = 0; SSM.on('key', (e) => { if (/^Numpad[123]$/.test(e.code) && !e.repeat) numpad = +e.code.slice(-1); });
/* Jumping about in the talk: nothing from the moment we left may stay on screen. */
const wipe = () => { H.title(null); H.intro(null); H.headline(null); toasts.innerHTML = ''; };

/* ================================================================ THE MAP
   Drawn like a transit map: every road is a coloured line, every state of the
   machine is a station with two rings. One painter, used small and large. */
const LINE = { ring: '#7fe08a', semicolon: '#ffd23f', causeway: '#ffd23f', prompt: '#ff8fb1', citation: '#fff4dc', swamp: '#9fb08a', merge: '#ff8f73', legacy: '#c4b5fd', iteration: '#4cc9c4', exception: '#58b7ee', deadline: '#ff5d5d', i4w: '#ff7a1a', i4e: '#ff7a1a', plaza: '#fff4dc', middle: '#d3e58f' };
const B = L.bounds, MW = B.x1 - B.x0, MH = B.z1 - B.z0;
const paintMap = (g, s, big) => { const X = (x) => (x - B.x0) * s, Z = (z) => (z - B.z0) * s, S = L.sites; g.save(); g.lineJoin = g.lineCap = 'round';
  g.fillStyle = '#26284a'; g.fillRect(0, 0, MW * s, MH * s); g.fillStyle = '#1a4f6e'; g.beginPath(); g.moveTo(X(L.shore), 0); for (let z = 0; z <= 20; z++) g.lineTo(X(L.shore + 7 * Math.sin(z * 0.9)), z / 20 * MH * s); g.lineTo(MW * s, MH * s); g.lineTo(MW * s, 0); g.fill();
  const blob = (x, z, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(X(x), Z(z), r * s, 0, 7); g.fill(); }, box = (o, c, r = 10) => { if (!o) return; g.save(); g.translate(X(o.x), Z(o.z)); g.rotate(-(o.ry || 0)); g.fillStyle = c; g.beginPath(); g.roundRect(-o.w / 2 * s, -o.d / 2 * s, o.w * s, o.d * s, r * s); g.fill(); g.restore(); };
  blob(S.launch.x, S.launch.z, S.launch.r, '#33365f'); g.fillStyle = '#244a45'; g.beginPath(); g.roundRect(0, Z(L.swamp.z0), (L.swamp.x1 - B.x0) * s, (B.z1 - L.swamp.z0) * s, [0, 60 * s, 0, 0]); g.fill(); blob(-380, -240, 112, '#2c4a48');
  box(S.kingdom, '#463a68', 24); box(S.citrus, '#4a4a34', 8); box(S.estates, '#33365f', 14); blob(S.slop.x, S.slop.z, S.slop.r, '#4a4038'); blob(S.slop.x, S.slop.z, S.slop.r * 0.5, '#5a4c40'); box(S.convention, '#4d4f86', 8); box(S.trucks, '#3d3f6c', 8); box(S.datacenter, '#3d3f6c', 4);
  /* the garden, its lake, and the lane that leads to it */ const shape = (P, c) => { g.fillStyle = c; g.beginPath(); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](X(p[0]), Z(p[1]))); g.closePath(); g.fill(); }; shape(L.garden.lot, '#4c8a55'); shape(L.garden.lake, '#1a4f6e'); shape([[477, 552], [749, 552], [749, 877], [477, 877]].map(q => { const w = L.garden.toWorld(q[0], q[1]); return [w[0], w[2]]; }), '#d8cba6'); /* and its house */
  for (const w of L.waters) { blob(w.x, w.z, w.r, '#1a4f6e'); if (w.inner) blob(w.x, w.z, w.inner, '#6b5796'); }
  const route = (r) => { g.beginPath(); r.pts.forEach((p, i) => i ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1]))); if (r.closed) g.closePath(); }; const wide = big ? 1.05 : 1.2, order = [...L.lanes, ...L.roads].sort((a, b) => (a.deck ? 1 : 0) - (b.deck ? 1 : 0));
  for (const r of order) { route(r); g.strokeStyle = '#17172a'; g.lineWidth = (r.w * wide + 7) * s; g.stroke(); } for (const r of order) { route(r); g.strokeStyle = LINE[r.id] || '#fff4dc'; g.lineWidth = r.w * wide * s; g.stroke(); if (/^i4/.test(r.id)) { g.strokeStyle = '#17172a'; g.lineWidth = 2.2 * s; g.setLineDash([9 * s, 9 * s]); g.stroke(); g.setLineDash([]); }
    if (r.round) for (const [c, more] of [['#17172a', 3.5], [LINE[r.id], 0]]) { g.fillStyle = c; g.beginPath(); g.arc(X(r.round.x), Z(r.round.z), (r.round.r * wide + more) * s, 0, 7); g.fill(); if (more) continue; route(r); g.stroke(); } }
  /* the part of I-4 that is not there yet */ g.setLineDash([3 * s, 13 * s]); g.strokeStyle = '#ff7a1a'; g.lineWidth = 8 * s; g.beginPath(); g.moveTo(X(152), Z(120)); g.lineTo(X(206), Z(120)); g.stroke(); g.restore(); };
/* A station: two rings, and a number or a tick. r is in pixels. */
const station = (g, x, y, r, m) => { g.beginPath(); g.arc(x, y, r * 1.42, 0, 7); g.fillStyle = '#17172a'; g.fill(); g.beginPath(); g.arc(x, y, r * 1.2, 0, 7); g.strokeStyle = m.color || '#fff4dc'; g.lineWidth = r * 0.22; g.stroke(); g.beginPath(); g.arc(x, y, r * 0.88, 0, 7); g.fillStyle = m.done ? '#17172a' : m.color || '#fff4dc'; g.fill(); g.fillStyle = m.done ? m.color : '#17172a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${r * 1.2}px Anton`; g.fillText(m.done ? '\u2713' : m.state != null ? String(m.state + 1) : '?', x, y + r * 0.08); };
const spot = (g, x, y, r, m) => { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillStyle = '#17172a'; g.fillRect(-r, -r, r * 2, r * 2); g.fillStyle = m.done ? '#8a87a0' : m.color || '#fff4dc'; g.fillRect(-r * 0.66, -r * 0.66, r * 1.32, r * 1.32); g.restore(); };
const pinOf = (m) => m.kind === 'state' || m.state != null;

/* the little one in the corner: the way you face is always up */
mapBox.innerHTML = '<canvas></canvas><b></b><i>N</i>'; mapBox.setAttribute('role', 'button'); mapBox.setAttribute('aria-label', 'Map'); const mapC = mapBox.querySelector('canvas'), mapName = mapBox.querySelector('b'), mapN = mapBox.querySelector('i'); let sheet = null, marks = [], mapDpr = 0, roadT = 0, mapA = 0; const MS = 1.4;
const SPOTS = { pond: 'THE POND', library: 'THE LIBRARY', cs: 'COMPUTER SCIENCE', humanities: 'HUMANITIES', union: 'THE STUDENT UNION', oak: 'THE BIG OAK', ladder: 'THE JOB MARKET', memorial: 'THE MEMORIAL', lot: 'THE PARKING LOT', arena: 'THE ARENA', trucks: 'TOOLBOX ROW', drive: 'PROMPT & GO', lake: 'DOWNTOWN LAKE', bandshell: 'THE BANDSHELL', screen: 'STORM CENTRAL', bootcamp: 'THE CODE BOOTCAMP', sinkhole: 'THE CODE BOOTCAMP', toll: 'THE TOLL PLAZA', datacenter: 'THE DATA CENTER', gator: 'THE GATOR', dock: 'THE DOCK', slop: 'THE LANDFILL', citrus: 'THE CITRUS GROVE', stand: 'THE CITRUS STAND', estates: 'RECURSION ESTATES', convention: 'THE CONVENTION', keynote: 'KEYNOTE PLAZA', launch: 'LAUNCH ISLAND', pad: 'THE LAUNCH PAD', pier: 'THE PIER', motel: 'THE MOTEL', lighthouse: 'THE LIGHTHOUSE', kingdom: 'SYNERGY KINGDOM', castle: 'SYNERGY KINGDOM', gate: 'SYNERGY KINGDOM', wheel: 'SYNERGY KINGDOM', garden: 'MIDDLE GROUNDS' };
const placeAt = (x, z) => SPOTS[SSM.inSite(x, z, 3)] || (Math.hypot(x + 380, z + 240) < 112 ? 'CAMPUS' : x > L.shore ? 'THE ATLANTIC' : x < L.swamp.x1 && z > L.swamp.z0 ? 'THE SWAMP' : L.garden.inLake(x, z) ? 'THE LAKE' : 'THE GRASS');
const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
const roadAt = (x, z, y = 0) => { let best = null, bd = 26; for (const r of L.garden.inLot(x, z) || L.garden.inLake(x, z) ? [] : [...L.roads, ...L.lanes]) { if (r.deck && y < 1 && r.id !== 'causeway') continue; for (let i = 0; i < r.pts.length - (r.closed ? 0 : 1); i++) { const d = segD(x, z, r.pts[i], r.pts[(i + 1) % r.pts.length]) - r.w / 2 - (r.deck ? 4 : 0); if (d < bd) { bd = d; best = r; } } } return best; };
H.marker = (list) => { marks = list || []; };
/* What there is to look at in our garden, and how much of it has been compared with its photograph (see garden-visit.js). */
const plot = () => SSM.play && SSM.play.garden, compared = () => SSM.game.garden.length + ' of ' + SSM.gardenWords.stops.length + ' compared';
const mini = { near: 0, w: 0, h: 0, size: 0, wait: 0, still: 0, x: 0, z: 0, a: 0, dt: 0 };
const drawMini = (dt) => { const p = SSM.play && SSM.play.player; if (!p) return; const n = mini, d = Math.min(2, devicePixelRatio || 1);
  n.dt += dt; n.wait -= dt; n.still -= dt; n.size -= dt; if (n.size <= 0 || !n.w) { n.size = 0.5; n.w = mapC.clientWidth; n.h = mapC.clientHeight; } const w = n.w, h = n.h; if (!w) return;
  /* thirty times a second is plenty for something this small, and when nobody moves four times will do */
  { const dir = SSM.camera.getWorldDirection(fwd), a = p.V ? p.ry : Math.atan2(dir.x, dir.z); if (n.wait > 0.004) return; if (n.still > 0 && Math.hypot(p.x - n.x, p.z - n.z) < 0.15 && Math.abs(p.ry - n.r) < 0.01 && Math.abs(SSM.dampAngle(mapA, a, 99, 1) - mapA) < 0.01) return; n.wait = 1 / 30; n.still = 0.25; n.x = p.x; n.z = p.z; n.r = p.ry; dt = n.dt; n.dt = 0; }
  if (!sheet) { sheet = document.createElement('canvas'); sheet.width = MW * MS; sheet.height = MH * MS; paintMap(sheet.getContext('2d'), MS, false); } if (mapC.width !== Math.round(w * d)) { mapC.width = Math.round(w * d); mapC.height = Math.round(h * d); }
  const g = mapC.getContext('2d'), u = w / 100, x = p.x, z = p.z, c = SSM.camera, dir = c.getWorldDirection(fwd), want = p.V ? p.ry : Math.atan2(dir.x, dir.z); mapA = SSM.dampAngle(mapA, want, 9, dt); /* in the garden, on foot, it looks closer */ const home = plot(), inside = home && home.inside && !p.V; n.near = damp(n.near, inside ? 1 : 0, 4, dt); const zoom = w / lerp(lerp(310, 460, clamp(Math.abs(p.speed || 0) / 30)), 84, n.near); const cx = w / 2, cy = h * 0.64, a = mapA + Math.PI, cs = Math.cos(a), sn = Math.sin(a);
  g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#26284a'; g.fillRect(0, 0, w, h); g.save(); g.translate(cx, cy); g.rotate(a); g.scale(zoom / MS, zoom / MS); g.drawImage(sheet, -(x - B.x0) * MS, -(z - B.z0) * MS); g.restore();
  const at = (mx, mz) => { const dx = (mx - x) * zoom, dz = (mz - z) * zoom; return [cx + dx * cs - dz * sn, cy + dx * sn + dz * cs]; }, pad = 4.6 * u; const near = marks.filter(m => !m.done || pinOf(m)).map(m => { let [px, py] = at(m.x, m.z); const off = px < pad || px > w - pad || py < pad || py > h - pad; return { m, px: clamp(px, pad, w - pad), py: clamp(py, pad, h - pad), off }; });
  if (inside && !SSM.play.active) { for (const s of home.left()) { const [px, py] = at(s.x, s.z); if (px < 0 || px > w || py < 0 || py > h) continue; g.save(); g.translate(px, py); g.fillStyle = '#17172a'; g.fillRect(-2.6 * u, -2.2 * u, 5.2 * u, 4.4 * u); g.strokeStyle = '#ffd23f'; g.lineWidth = 0.9 * u; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(k * 0.8 * u, -1.5 * u); g.lineTo(k * 1.8 * u, -1.5 * u); g.lineTo(k * 1.8 * u, 1.5 * u); g.lineTo(k * 0.8 * u, 1.5 * u); g.stroke(); } g.restore(); }
    const dog = SSM.figment; if (dog && dog.group.visible) { const [px, py] = at(dog.x, dog.z); if (px > 0 && px < w && py > 0 && py < h) { g.beginPath(); g.arc(px, py, 2.6 * u, 0, 7); g.fillStyle = '#17172a'; g.fill(); g.beginPath(); g.arc(px, py, 1.7 * u, 0, 7); g.fillStyle = '#ff9d4a'; g.fill(); } } }
  const next = nextMark(); for (const q of near) { if (q.off && q.m !== next && SSM.play.active == null) continue; pinOf(q.m) ? station(g, q.px, q.py, q.m === next ? 5.6 * u : 4.4 * u, q.m) : spot(g, q.px, q.py, 3 * u, q.m); }
  const car = SSM.vehicles && SSM.vehicles.hero; if (car && !p.V && car.group && car.group.visible) { const [px, py] = at(car.x, car.z); if (px > 0 && px < w && py > 0 && py < h) { g.save(); g.translate(px, py); g.rotate(a - car.ry + Math.PI); g.fillStyle = '#17172a'; g.beginPath(); g.roundRect(-2.9 * u, -4.4 * u, 5.8 * u, 8.8 * u, 1.6 * u); g.fill(); g.fillStyle = '#f0dcae'; g.beginPath(); g.roundRect(-2 * u, -3.5 * u, 4 * u, 7 * u, 1 * u); g.fill(); g.restore(); } }
  g.save(); g.translate(cx, cy); g.rotate(a - p.ry + Math.PI); g.beginPath(); g.moveTo(0, -6.6 * u); g.lineTo(4.8 * u, 5 * u); g.lineTo(0, 2.4 * u); g.lineTo(-4.8 * u, 5 * u); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 3.4 * u; g.strokeStyle = '#17172a'; g.stroke(); g.fillStyle = p.P && SSM.CAST[SSM.play.lead] ? SSM.CAST[SSM.play.lead].color : '#fff'; g.fill(); g.restore();
  mapN.style.transform = `translate(-50%,-50%) translate(${(cx + clamp(-sn * -w, -w * 0.43, w * 0.43)).toFixed(1)}px,${(cy + clamp(-cs * h, -h * 0.55, h * 0.27)).toFixed(1)}px)`; roadT -= dt; if (roadT <= 0) { roadT = 0.4; const r = roadAt(x, z, p.y); put(mapName, r ? r.name : placeAt(x, z)); mapBox.style.setProperty('--c', r ? LINE[r.id] : '#fff4dc'); } };
const fwd = new THREE.Vector3();
const nextMark = () => { let b = null; for (const m of marks) if (!m.done && m.kind === 'state' && (!b || m.state < b.state)) b = m; return b; };

/* ================================================================ SIGNS THAT FLOAT IN THE WORLD
   Where to go next, and what passers-by shout. */
const v = new THREE.Vector3(); const pool = []; const barks = [];
const project = (x, y, z) => { const c = SSM.camera; v.set(x, y, z).project(c); const w = innerWidth, h = innerHeight; return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, back: v.z > 1 }; };
const drawPins = () => { const p = SSM.play && SSM.play.player, show = SSM.mode === 'play' && p && !SSM.play.locked && !open.name && !cardEl; const list = !show ? [] : SSM.play.active ? marks.slice(0, 5) : [nextMark()].filter(Boolean); while (pool.length < list.length) pool.push(el('div.pin', tags, '<b></b><span></span><i></i>'));
  pool.forEach((e, i) => { const m = list[i]; on(e, 'on', !!m); if (!m) return; const dist = Math.hypot(m.x - p.x, m.z - p.z), q = project(m.x, (m.y == null ? SSM.groundY(m.x, m.z) : m.y) + 3.4 + Math.min(9, dist * 0.02), m.z), w = innerWidth, h = innerHeight, r = rem, mx = 7 * r, my0 = (isTall() ? 36 : 21) * r, my1 = isTall() ? bottom.offsetTop + bottom.offsetHeight - 10 * r : h - 14 * r, side = SSM.touch.on && !isTall() && !page.contains('small') /* a tablet on its side has the map in one corner and the thumb's buttons in another */; let { x, y } = q; if (q.back) { x = x < w / 2 ? w : 0; y = my1; } const cx = clamp(x, mx, w - mx), cy = clamp(y, side && cx < 30 * r ? 41 * r : my0, side && cx > w - 32 * r ? h - 34 * r : my1), off = cx !== x || q.back; on(e, 'off', off); on(e, 'near', dist < 9);
    e.style.transform = `translate(${cx.toFixed(1)}px,${cy.toFixed(1)}px) translate(-50%,-100%)`; if (e.m !== m.label) { e.m = m.label; e.style.setProperty('--c', m.color || C.cream); e.firstChild.textContent = m.state != null ? m.state + 1 : m.num || '\u2022'; } put(e.children[1], dist < 1000 ? Math.round(dist) + ' m' : ''); if (off) e.lastChild.style.transform = `rotate(${Math.atan2(y - cy, x - cx).toFixed(2)}rad)`; }); };
H.bark = (P, text, color) => { if (!P || !P.head || !text || seeking()) return; const old = barks.find(b => b.P === P); if (old) { old.e.remove(); barks.splice(barks.indexOf(old), 1); } if (barks.length > 3) barks.shift().e.remove(); const e = el('div.bark', tags, `<p>${esc(text)}</p>`); if (color) e.style.setProperty('--c', color); barks.push({ P, e, end: SSM.wall + 1.8 + text.length * 0.04 }); };
SSM.on('bark', (b) => H.bark(b.p, b.text, b.color));
const drawBarks = () => { for (let i = barks.length - 1; i >= 0; i--) { const b = barks[i], h = SSM.safe('hud.bark', () => b.P.head()); if (SSM.wall > b.end || !h) { b.e.remove(); barks.splice(i, 1); continue; } const d = Math.hypot(h.x - SSM.camera.position.x, h.y - SSM.camera.position.y, h.z - SSM.camera.position.z), q = project(h.x, h.y + 0.34, h.z); const hide = q.back || d > 34; b.e.style.opacity = hide ? 0 : 1; b.e.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) translate(-50%,-100%) scale(${clamp(9 / d, 0.62, 1).toFixed(2)})`; } };

/* ================================================================ SCRUTINY
   A strip of manuscript slides out at the left, and somebody marks it in red pen. */
const PEN = [['?', 6, 12, -8], ['awk.', 4, 24, 6], ['O', 0, 34, 0], ['cite!', 3, 45, -7], ['vague', 2, 55, 5], ['~', 0, 63, 0], ['so what?', 2, 71, -9], ['see me', 2, 82, 4], ['X', 0, 91, 0]];
const SCRIB = { O: 'M8 14 C6 4 34 1 38 11 C41 22 10 25 7 15 C5 8 26 3 36 7', '~': 'M4 8 C10 2 13 14 19 8 S28 14 34 7 S42 12 44 8 M6 17 C16 13 30 20 42 15', X: 'M9 4 L37 24 M36 3 L10 25' };
margin.innerHTML = '<div class="strip"></div>' + PEN.map(([t, x, y, r]) => SCRIB[t] ? `<svg class="pen" viewBox="0 0 48 28" style="top:${(y * 0.36).toFixed(1)}rem"><path pathLength="1" d="${SCRIB[t]}"/></svg>` : `<span class="pen" style="left:${x * 0.1}rem;top:${(y * 0.36).toFixed(1)}rem;--r:${r}deg">${t}</span>`).join('') + '<em>SCRUTINY</em>'; const pens = [...margin.querySelectorAll('.pen')]; let penN = -1;
const drawMargin = () => { const k = SSM.game.scrutiny || 0, show = (SSM.mode === 'play' && k > 0.03) || (SSM.mode === 'auto' && k > 0.5 && SSM.game.state === 5), n = show ? Math.ceil(k * pens.length - 0.02) : 0; if (n === penN) return; penN = n; on(margin, 'on', show); pens.forEach((p, i) => on(p, 'on', i < n)); on(margin, 'hot', k > 0.6); margin.style.height = Math.max(9, 3.4 + (n ? PEN[Math.min(n, 9) - 1][2] * 0.36 : 0) + 1.6) + 'rem'; };

/* ================================================================ ROOM FOR A CARD
   When a card is up, the lens itself shifts so that whatever the camera was
   looking at sits in the middle of the space that is left. */
let slideX = 0, slideY = 0, slideWas = '', rem = 10;
/* On a tall screen a card lies across the bottom, so there the lens shifts down instead of sideways, and takes in a wider view. */
const roomBelow = () => { let typed; const tall = isTall(), h = innerHeight, play = SSM.mode === 'play'; if (!tall && !page.contains('small')) return 0; let top = h, head = play ? 0 : rem * 10;
  if (tall && open.name === 'wardrobe' && shade.firstChild) top = shade.firstChild.offsetTop; else if (tall && cardEl && cardNow.k !== 'unseen') top = cardEl.parentNode.offsetTop + cardEl.offsetTop; else if (tall && SSM.play.typingBox && (typed = document.querySelector('.ma-car.up'))) { top = typed.offsetTop; head = rem * 13; } else if (picking && choiceBox.classList.contains('on')) top = bottom.offsetTop; else if (tall && SSM.mode === 'menu') return -0.24; else if (tall && play && !root.classList.contains('busy')) return 0.12;
  return top < h ? clamp((h - top - head) / 2 / h, 0, 0.3) : 0; };
/* Asking the browser how big something is makes it lay the whole display out there and then, so ask when something has
   changed, and otherwise only four times a second. */
let roomX = 0, roomY = 0, roomAt = -1, roomFor = []; const roomNow = () => { const f = [cardEl, picking, open.name, SSM.mode, root.className, SSM.play.typingBox, innerWidth, innerHeight]; if (SSM.wall - roomAt < 0.25 && SSM.wall >= roomAt && f.every((q, i) => q === roomFor[i])) return; roomFor = f; roomAt = SSM.wall; let want = 0;
  if (!isTall() && cardEl && root.classList.contains('has-card')) want = cardEl.offsetWidth / 2 + rem * 1.3; want = want / innerWidth * (SSM.mode === 'play' ? 0.6 : 1); if (SSM.mode === 'menu' && !isTall()) want = -0.2; if (page.contains('small') && SSM.play.typingBox) { const t = document.querySelector('.ma-car.up'); if (t) want = t.offsetWidth / 2 / innerWidth; /* the car goes beside the panel you type on */ } if (open.name === 'wardrobe' && !isTall()) { const b = shade.firstChild && shade.firstChild.getBoundingClientRect(); if (b) want = -(b.right / 2) / innerWidth; } roomX = want; roomY = roomBelow(); };
const slide = (dt) => { const c = SSM.camera; if (!c) return; roomNow(); const want = roomX; slideX = seeking() || dt === 0 ? want : damp(slideX, want, 5.5, dt); if (Math.abs(slideX) < 0.0008 && !want) slideX = 0; const wantY = roomY, zoom = !isTall() ? 1 : open.name === 'wardrobe' ? 0.56 /* the whole person, in the half that is left */ : 0.72; slideY = seeking() || dt === 0 ? wantY : damp(slideY, wantY, 5.5, dt); if (Math.abs(slideY - wantY) < 0.0008) slideY = wantY;
  const now = [slideX, slideY, zoom, innerWidth, innerHeight].join(); if (now === slideWas) return; slideWas = now; c.zoom = zoom; if (!slideX && !slideY) { c.clearViewOffset(); c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); } else c.setViewOffset(innerWidth, innerHeight, Math.round(slideX * innerWidth * 10) / 10, Math.round(slideY * innerHeight * 10) / 10, innerWidth, innerHeight); };

/* ================================================================ THE CONE OF UNCERTAINTY */
const coneArt = (id = 'c') => `<svg class="cone" viewBox="0 0 600 400" aria-label="A forecast cone. It starts narrow at now and opens until it is wider than the page."><defs><clipPath id="${id}clip"><path class="body" d="M66 334 C180 250 300 110 540 6 L596 236 C420 262 250 330 70 346 Z"/></clipPath></defs><g clip-path="url(#${id}clip)"><path class="fill" d="M66 334 C180 250 300 110 540 6 L596 236 C420 262 250 330 70 346 Z"/><path class="hatch" d="M-100 400 L300 0 M-60 400 L340 0 M-20 400 L380 0 M20 400 L420 0 M60 400 L460 0 M100 400 L500 0 M140 400 L540 0 M180 400 L580 0 M220 400 L620 0 M260 400 L660 0 M300 400 L700 0 M340 400 L740 0 M380 400 L780 0"/></g><path class="track" d="M68 340 C200 288 340 200 566 112"/>${[[68, 340, 'NOW'], [206, 277, 'MAY'], [354, 200, 'THE JOB AD'], [540, 122, '?']].map(([x, y, t], i) => `<g class="fix" style="--i:${i}"><circle cx="${x}" cy="${y}" r="${i ? 9 : 15}"/><text x="${x + (i === 3 ? 0 : 18)}" y="${y + (i === 3 ? -20 : 30)}">${t}</text></g>`).join('')}</svg>`;
coneBox.innerHTML = coneArt('h');
H.cone = (k) => { k = clamp(+k || 0); on(coneBox, 'on', k > 0); coneBox.style.setProperty('--k', k); coneBox.querySelectorAll('.fix').forEach((f, i) => on(f, 'on', k > 0.05 + i * 0.28)); };

/* ================================================================ SCREENS
   Map, journal, wardrobe, pause and the rest. While one is open the keyboard
   belongs to it: Tab and the arrows move, Enter chooses, Escape closes. */
const open = { name: null, back: null, held: false, t: 0 };
const KEYS_PLAY = [['W A S D', 'walk, or steer'], ['MOUSE', 'look around'], ['E', 'use, talk, get in or out'], ['SPACE', 'jump, or handbrake'], ['SHIFT', 'run'], ['TAB', 'pass the microphone'], ['F', 'syllabus cannon'], ['R', 'read something (it calms the reviewers)'], ['Q', 'radio'], ['H', 'horn'], ['C', 'camera'], ['M', 'map'], ['J', 'questions heard'], ['P', 'back to autopilot'], ['BACKSPACE', 'walk away from a job (not the typed one)'], ['ESC', 'pause']];
const KEYS_AUTO = [['1 2 3', 'the room votes'], ['SPACE', 'hold, or go on'], ['RIGHT', 'next beat (a clicker works)'], ['LEFT', 'back a beat'], ['SHIFT + ARROWS', 'next or last chapter'], ['W A S D', 'take the wheel'], ['SHIFT + N', 'presenter notes'], ['[ and ]', 'sound down, up'], ['SHIFT + M', 'sound off, on'], ['ESC', 'pause']];
/* The same two lists for somebody with a phone. */
const TAPS_PLAY = [['LEFT THUMB', 'walk. Push all the way to run. In a car, steer'], ['RIGHT THUMB', 'drag to look around'], ['YELLOW WORDS', 'tap to use, talk, get in or out'], ['GAS, BRAKE', 'hold. Brake backs up once you have stopped'], ['PAPERS', 'syllabus cannon'], ['\u2261', 'map, radio, pass the microphone, read something, leave a job, pause'], ['SIDEWAYS', 'a phone shows more turned on its side']];
const TAPS_AUTO = [['TAP', 'on the picture, for back, hold, next and pause'], ['1 2 3', 'tap the answer: the room votes'], ['TAKE THE WHEEL', 'play from here']];
const CHAPTERS = ['The blinking cursor', 'Somebody made a menu', 'Copy, drive round, paste', 'It asks. You say yes.', 'Twelve cars and a castle', 'The eye of the storm', 'Morning, in a real garden'];
const btn = (act, label, small, cls) => `<button data-act="${act}" class="${cls || ''}"><span>${label}</span>${small ? '<small>' + small + '</small>' : ''}</button>`;
const heads = (title, sub) => `<header><h2>${title}</h2>${sub ? '<p>' + sub + '</p>' : ''}<button class="shut" data-act="close"><kbd>ESC</kbd>close</button></header>`;
const volume = () => { try { return SSM.audio && SSM.audio.volume ? SSM.audio.volume(0) : null; } catch (e) { return null; } };
const volRow = () => { const n = volume(); return n == null ? '' : `<div class="vol"><span>SOUND</span><button data-act="vol-" aria-label="Quieter">\u2212</button><i>${Array.from({ length: 10 }, (_, i) => `<b class="${i < n ? 'f' : ''}"></b>`).join('')}</i><button data-act="vol+" aria-label="Louder">+</button></div>`; };
const qRow = () => `<div class="qual"><span>PICTURE</span>${['auto', 'low', 'medium', 'high'].map(q => `<button data-act="q-${q}" aria-pressed="${SSM.qualityPick === q}">${q.toUpperCase()}</button>`).join('')}<small>changing this reloads the game</small></div>`;
const paceLine = () => SSM.pace && SSM.pace.now ? `Just now: ${SSM.paceWords()}${SSM.qualityPick === 'auto' ? '. AUTO chose ' + SSM.qualityName.toUpperCase() : ''}.` : '';
const SOFT = 'This browser is drawing without the graphics card, so the game will be slow. Turning on \u201chardware acceleration\u201d in the browser\u2019s settings, or trying another browser, may help.';
const doneCount = () => ST.filter((s, i) => (SSM.missions || []).some(d => d.state === i && SSM.game.done[d.id])).length;

/* Our garden's part of the journal: every stop by its name in the notes. Once somebody has compared it, it is bright, and what is a guess about it stands behind it in square brackets. */
const gardenRow = () => { const W = SSM.gardenWords, done = SSM.game.garden, n = done.length; return `<li class="plot"><div><h3>OUR GARDEN<small>${compared()}${n ? '' : '. It is at the end of Middle Ground Lane.'}</small></h3><p>${W.stops.map(s => done.includes(s.id) ? `<b>${esc(s.name)}${s.guess ? ` <i>[ ${esc(s.guess)} ]</i>` : ''}</b>` : `<span>${esc(s.name)}</span>`).join('')}</p></div></li>`; };
const VIEW = {
  pause: () => `<div class="sheet pause">${heads('PAUSED', open.back === 'auto' ? 'The clock is waiting. ' + mmss(SSM.auto.total - SSM.auto.t) + ' to go.' : 'The hurricane is waiting. It is very polite.')}<nav>${btn(open.back === 'auto' ? 'goon' : 'close', open.back === 'auto' ? 'GO ON' : 'KEEP DRIVING', '', 'main')}${open.back !== 'auto' && SSM.play.active ? btn('leave', 'LEAVE THIS JOB', 'it will keep') : ''}${open.back === 'auto' ? '' : btn('map', 'MAP') + btn('journal', 'QUESTIONS HEARD', String(SSM.game.heard.length)) + btn('wardrobe', 'WARDROBE')}${btn('controls', 'CONTROLS')}${btn('credits', 'CREDITS AND SOURCES')}${open.back === 'auto' ? btn('wheel', 'TAKE THE WHEEL') : btn('resume', 'AUTOPILOT', SSM.auto && SSM.auto.left ? 'from ' + mmss(SSM.auto.left) : 'ten minutes')}${btn('menu', 'TITLE SCREEN')}</nav><aside>${sunMark()}${volRow()}${qRow()}<small class="pace">${paceLine()}</small></aside></div>`,
  map: () => `<div class="sheet map">${heads('THE COUNTY, COMPRESSED', 'Not to scale. Neither is the anxiety.')}<div class="chart"><canvas></canvas></div><ol>${ST.map((s, i) => `<li style="--c:${s.color}" class="${doneAt(i) ? 'done' : ''}"><b>${doneAt(i) ? '\u2713' : i + 1}</b><span>${s.name}<small>${s.place}</small></span></li>`).join('')}<li class="job"><b>\u25c6</b><span>ODD JOBS<small>no state at all</small></span></li><li class="job plot"><b>[ ]</b><span>OUR GARDEN<small>${compared()}</small></span></li></ol></div>`,
  journal: () => { const h = SSM.game.heard; return `<div class="sheet journal">${heads('QUESTIONS HEARD', h.length ? h.length + ' so far. ' + (h.length === 1 ? 'It is' : 'They are') + ' still open.' : 'None yet.')}${h.length ? `<ul tabindex="0">${h.map((q, i) => `<li><b>${i + 1}</b><p>${esc(q.q)}<small>${esc(q.who)}</small></p></li>`).join('')}${gardenRow()}</ul>` : '<p class="none">Nobody has asked you anything. Go and stand near somebody, ' + SSM.tell('press E', 'tap TALK') + ', and ask what they want to know.</p><ul tabindex="0">' + gardenRow() + '</ul>'}</div>`; },
  controls: () => `<div class="sheet controls">${heads('CONTROLS', SSM.touch.on ? 'A keyboard or a gamepad works too.' : 'Gamepad: stick to move, Y to use, A to jump, triggers to drive, D-pad up, left, right for 1, 2, 3, START to pause.')}<div><h3>AT THE WHEEL</h3><dl>${SSM.tell(KEYS_PLAY, TAPS_PLAY).map(k => `<div><dt><kbd>${k[0]}</kbd></dt><dd>${k[1]}</dd></div>`).join('')}</dl></div><div><h3>ON AUTOPILOT</h3><dl>${SSM.tell(KEYS_AUTO, TAPS_AUTO).map(k => `<div><dt><kbd>${k[0]}</kbd></dt><dd>${k[1]}</dd></div>`).join('')}</dl></div></div>`,
  chapters: () => `<div class="sheet chapters">${heads('CHAPTERS', 'Start the autopilot at any state.')}<nav>${ST.map((s, i) => { const sc = (SSM.SCENES || []).find(q => q.state === i); return `<button data-act="ch${i}" style="--c:${s.color}"><b>${i + 1}</b><span>${s.name}<small>${CHAPTERS[i]}</small></span><i>${sc && sc.t0 != null ? mmss(sc.t0) : ''}</i></button>`; }).join('')}</nav></div>`,
  credits: () => `<div class="sheet credits">${heads('CREDITS AND SOURCES')}<div class="roll" tabindex="0"><section><h3>SUNSHINE STATE MACHINE</h3><p>Distant Coding II: The Open World</p><p><b>Anastasia Salter and John Murray</b></p>${SSM.CREDITS ? SSM.CREDITS.map(l => `<p>${esc(l)}</p>`).join('') : '<p>An AI agent wrote this game\u2019s code, on their instructions.</p>'}<p>Apart from the two of them and Figment, the dog, everyone in the game is invented. So are the storm, the county and the bill.</p><p>The garden is real. Some of its 3D model is a guess, and its own notes say so${SSM.GARDEN_REPO ? `: <a href="https://${SSM.GARDEN_REPO}" target="_blank" rel="noopener" style="color:var(--lemon);overflow-wrap:anywhere">${SSM.GARDEN_REPO}</a>` : ''}. The outline of the house and of the land follows a plan that landscape designers drew for the garden in 2019. The wood around it, the bottom of the lake and its place on the map are invented.</p><p>Drawn with three.js r188 (MIT licence). Lettering in Anton, Barlow, Bowlby One, IBM Plex Mono (SIL Open Font License) and Permanent Marker (Apache License 2.0).</p><p>The shapes of the garden, its birds and its dog were taken from that repository and made lighter. The photographs, and the pictures painted on the ground, the birds and the dog, come from there too. So do eight bird calls, recorded in the garden by a BirdWeather listening station, which also matched them to the names of birds, automatically. Everything else is made in the browser as it runs, Figment\u2019s bark included.</p></section><section><h3>EVERY QUOTATION, WITH ITS SOURCE</h3>${Object.values(SSM.QUOTES || {}).map(q => `<blockquote>${q1(q.text)}<cite>${esc(q.cite)}</cite></blockquote>`).join('')}${(SSM.FORECASTS || []).map(f => `<blockquote>${esc(f[0])}: ${esc(f[1])}<cite>${esc(f[2])}</cite></blockquote>`).join('')}${gardenNotes()}</section></div></div>`,
  quality: () => `<div class="sheet small">${heads('PICTURE AND SOUND')}${qRow()}${volRow()}<p>AUTO chooses by looking at the machine. Whichever you choose, the game times two busy places while it loads. If it falls behind, it draws fewer dots, plainer things in the distance, or every second picture, before it will let the picture stumble. ${paceLine()}</p>${SSM.device.software ? '<p class="warn">' + SOFT + '</p>' : ''}</div>`,
  wardrobe: () => wardrobeView()
};
/* The garden's own notes: every sentence that a card or a caption can show, and some more that nothing shows yet, each with the document it comes from.
   The words are copied in garden-words.js. What was put right later names both versions, with their days: all but one of the first ones are from
   December 22. Most of it stood in the plant guide; FOUND names the three that stood somewhere else. */
const FOUND = { steps: '\u201cMapping Middle Grounds,\u201d', swing: 'garden map and plant guide,', woodpecker: 'bird guide,' }, dayOf = (d) => 'December ' + +d.slice(-2) + ', ' + d.slice(0, 4);
const gardenNotes = () => { const G = SSM.gardenWords; if (!G) return ''; const by = {}, add = (src, text) => { (by[src] = by[src] || new Set()).add(text); }; for (const q of [...Object.values(G.quotes), ...Object.values(G.labels)]) add(q.src, q.text); for (const s of G.stops) { add(s.noteSrc, s.note); if (s.review) add(s.reviewSrc, s.review); }
  return '<h3>THE GARDEN\u2019S OWN NOTES</h3>' + Object.entries(by).map(([src, texts]) => [...texts].map(t => `<blockquote>${q1(t)}<cite>${esc(G.sources[src].cite)}</cite></blockquote>`).join('')).join('') + '<h3>WHAT THE NOTES SAID FIRST, AND WHAT THEY SAY NOW</h3>' + G.corrections.map(c => `<blockquote>${q1(c.was)}<br>${q1(c.now)}<cite>MiddleGrounds repository, ${FOUND[c.id] || 'plant guide,'} versions of ${dayOf(c.from === 'c75fd18' ? '2026-12-23' : '2026-12-22')} (${esc(c.from)}) and ${dayOf(c.date)} (${esc(c.commit)})</cite></blockquote>`).join(''); };
const doneAt = (i) => (SSM.missions || []).some(d => d.state === i && SSM.game.done[d.id]);

let lastFocus = null, unpause = 0;
H.screen = (name, o = {}) => {
  if (!name) { if (!open.name) return; const was = open.name; if (was === 'wardrobe') wardrobeShut(); if (open.prev && !o.all) { const p = open.prev; open.prev = null; open.name = null; return H.screen(p); } open.name = null; open.prev = null; shade.innerHTML = ''; on(shade, 'on', false); on(root, 'screened', false); if (SSM.mode !== 'menu') SSM.input.typing = false; if (SSM.play && open.back === 'play') { unpause = 2; SSM.slow = 1; } if (open.held && SSM.auto) { open.held = false; if (SSM.mode === 'auto') SSM.auto.hold(false); } fx('ui'); if (lastFocus && lastFocus.isConnected) lastFocus.focus(); return; }
  if (!VIEW[name]) return; if (open.name === name) return H.screen(null); if (!open.name) { lastFocus = document.activeElement; open.back = SSM.mode; if (SSM.mode === 'play' && SSM.play) { SSM.play.paused = true; unpause = 0; SSM.slow = 0.0001; if (document.pointerLockElement) document.exitPointerLock(); } if (SSM.mode === 'auto' && SSM.auto && !SSM.auto.held) { open.held = true; SSM.auto.hold(true); toasts.innerHTML = ''; } } else if (open.name === 'pause') open.prev = 'pause';
  if (open.name === 'wardrobe') wardrobeShut(); open.name = name; open.t = 0; shade.innerHTML = VIEW[name](); on(shade, 'on', true); shade.dataset.name = name; on(root, 'screened', true); SSM.input.typing = true; fx('ui'); if (name === 'map') bigMap(); if (name === 'wardrobe') wardrobeOpen(); const f = shade.querySelector('nav button, .sheet button:not(.shut)') || shade.querySelector('button'); if (f) f.focus();
};
const act = (a) => { if (a === 'close') return H.screen(null); if (a === 'goon') { H.screen(null, { all: true }); if (SSM.auto.held) SSM.auto.hold(false); return; } if (VIEW[a]) return H.screen(a); const go = (pick, i) => { H.screen(null, { all: true }); SSM.emit('menu', { pick, i }); };
  if (a === 'vol+' || a === 'vol-') { SSM.audio.volume(a === 'vol+' ? 1 : -1); fx('ui'); const r = shade.querySelector('.vol'); if (r) { r.outerHTML = volRow(); shade.querySelector(`[data-act="${a}"]`).focus(); } return; }
  if (/^q-/.test(a)) { SSM.store.set('quality', a.slice(2)); const u = new URLSearchParams(location.search); if (SSM.store.get('quality', '') === a.slice(2)) u.delete('q'); else u.set('q', a.slice(2)); /* some embedded pages may not keep anything, so the address remembers instead */ location.search = u.toString(); if (!u.toString()) location.reload(); return; }
  if (/^ch\d/.test(a)) { wake(); return go('chapter', +a.slice(2)); } if (a === 'full') { const d = document; d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen && d.documentElement.requestFullscreen().catch(() => {}); return; }
  if (a === 'leave') { H.screen(null, { all: true }); SSM.play.wait(0.15).then(() => SSM.play.leave()); return; }
  if (a === 'wheel') { H.screen(null, { all: true }); if (SSM.auto) SSM.auto.takeWheel(); return; } if (['auto', 'play', 'resume', 'menu'].includes(a)) { wake(); return go(a); } if (/^w:/.test(a)) return wardrobeAct(a.slice(2)); };
root.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-act]'); if (b) act(b.dataset.act); });
/* Sound may only start after a click or a key press: browsers insist. */
let awake = false; const wake = () => { if (awake) return; awake = true; if (SSM.audio && SSM.audio.start) SSM.safe('audio.start', () => SSM.audio.start()); };
addEventListener('pointerdown', () => { if (SSM.ready) wake(); }); addEventListener('keydown', () => { if (SSM.ready) wake(); });
/* Moving about with the arrows, inside whichever box is in front. */
const step = (d, row) => { const box = open.name ? shade : menuBox, list = [...box.querySelectorAll('button, [tabindex="0"], input, select')].filter(b => b.offsetParent); if (!list.length) return; const i = list.indexOf(document.activeElement); list[(i + d + list.length) % list.length].focus(); };
addEventListener('keydown', (e) => { if (!open.name && SSM.mode !== 'menu') { if (SSM.mode === 'auto' && e.code === 'Escape' && !e.repeat) { H.screen('pause'); e.preventDefault(); } return; } if (!SSM.ready || e.metaKey || e.ctrlKey || e.altKey) return; const t = e.target.tagName;
  if (e.code === 'Escape' || (open.name === 'map' && e.code === 'KeyM') || (open.name === 'journal' && e.code === 'KeyJ')) { if (open.name && open.t > 0.05) { H.screen(null); e.preventDefault(); } return; } if (t === 'INPUT' || t === 'SELECT' || t === 'TEXTAREA') return; if (e.code === 'PageDown' && !open.name) { act('auto'); e.preventDefault(); return; } const scroll = document.activeElement && document.activeElement.matches && document.activeElement.matches('.roll, .journal ul, pre');
  if ((e.code === 'ArrowDown' || e.code === 'ArrowRight') && !scroll) { step(1); e.preventDefault(); } if ((e.code === 'ArrowUp' || e.code === 'ArrowLeft') && !scroll) { step(-1); e.preventDefault(); } });
const screenTick = () => { open.t += 0.016; if (unpause && --unpause === 0 && SSM.play) SSM.play.paused = false; if (open.name || SSM.mode === 'menu') { const p = SSM.input; if (p.pressed('swap')) step(1); if (p.pressed('one')) step(-1); if (p.pressed('jump') && document.activeElement && document.activeElement.click) document.activeElement.click(); else if (p.pressed('horn') && open.name) H.screen(null); } };

/* ---------- the big map ---------- */
const PLACES = [['CAMPUS', -380, -262, 1], ['TOOLBOX ROW', -50, -186, 1], ['PROMPT & GO', -50, -62], ['SYNERGY KINGDOM', 155, -120, 1], ['DOWNTOWN', 345, -186, 1], ['RECURSION ESTATES', -270, 62], ['THE CODE BOOTCAMP', 178, 152], ['THE LANDFILL', -50, 356], ['THE CONVENTION', 345, 362, 1], ['LAUNCH ISLAND', 640, -210], ['THE DATA CENTER', -470, 60], ['THE SWAMP', -516, 384, 1], ['THE ATLANTIC', 612, 120, 1], ['THE CITRUS STAND', -46, 60], ['MIDDLE GROUNDS', 160, 398]];
const bigMap = () => { const cv = shade.querySelector('canvas'), box = cv.parentNode, d = Math.min(2, devicePixelRatio || 1), w = box.clientWidth, h = box.clientHeight, s = Math.min(w / MW, h / MH); cv.style.width = MW * s + 'px'; cv.style.height = MH * s + 'px'; cv.width = MW * s * d; cv.height = MH * s * d; const g = cv.getContext('2d'); g.scale(d, d); paintMap(g, s, true); const X = (x) => (x - B.x0) * s, Z = (z) => (z - B.z0) * s, tight = w < 560, u = tight ? 0.62 : w / 1000; /* a small map keeps its lettering readable and leaves most names to the list */
  /* the storm's own opinion about where it is going */ g.fillStyle = 'rgba(255,244,220,.13)'; g.strokeStyle = 'rgba(255,244,220,.6)'; g.lineWidth = 2 * u; g.setLineDash([8 * u, 7 * u]); g.beginPath(); g.moveTo(0, Z(150)); g.bezierCurveTo(X(-300), Z(60), X(60), Z(-190), X(560), Z(-400)); g.lineTo(X(700), Z(330)); g.bezierCurveTo(X(260), Z(300), X(-300), Z(210), 0, Z(186)); g.closePath(); g.fill(); g.stroke(); g.setLineDash([]);
  const word = (t, x, y, size, col, bg) => { g.font = `${size}px Anton`; g.textAlign = 'center'; g.textBaseline = 'middle'; const tw = g.measureText(t).width; x = clamp(x, tw / 2 + 10 * u, MW * s - tw / 2 - 10 * u); if (bg) { g.fillStyle = bg; g.beginPath(); g.roundRect(x - tw / 2 - 7 * u, y - size * 0.72, tw + 14 * u, size * 1.4, 5 * u); g.fill(); } g.fillStyle = col; g.fillText(t, x, y + size * 0.05); };
  const places = () => { for (const [t, x, z, bigger] of PLACES) if (bigger || !tight) word(t, X(x), Z(z), (bigger ? 21 : 16) * u, '#fff4dc', 'rgba(23,23,42,.82)'); };
  const roadName = (t, x, z, r) => { if (tight) return; g.save(); g.translate(X(x), Z(z)); g.rotate(r); word2(t); g.restore(); }, word2 = (t) => { g.font = `700 ${14.5 * u}px "Barlow Condensed"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#17172a'; const tw = g.measureText(t).width; g.save(); g.beginPath(); g.roundRect(-tw / 2 - 5 * u, -8 * u, tw + 10 * u, 16 * u, 8 * u); g.fill(); g.restore(); g.fillStyle = '#fff4dc'; g.fillText(t, 0, 0.5 * u); };
  roadName('SEMICOLON BLVD', -150, -240, 0); roadName('PROMPT STREET', -270, 0, 0); roadName('CITATION NEEDED AVE', -60, 240, 0); roadName('I-4 (EVENTUALLY)', -190, 120, 0); roadName('DEADLINE EXPRESSWAY', 440, 40, -Math.PI / 2); roadName('ITERATION DRIVE', 60, -110, -Math.PI / 2); roadName('LEGACY CODE LANE', -160, -110, -Math.PI / 2); roadName('MERGE CONFLICT TRAIL', -380, 130, -Math.PI / 2); roadName('EXCEPTION WAY', 250, 160, -Math.PI / 2); roadName('MIDDLE GROUND LANE', 160, 276, 0); roadName('WHILE TRUE CIRCLE', -464, -323, -0.79);
  /* our garden, in a pair of brackets */ g.strokeStyle = '#ffd23f'; g.lineWidth = 3.4 * u; g.lineCap = 'butt'; for (const k of [-1, 1]) { const x = X(160) + k * Math.max(36 * s, 15 * u), y0 = Z(300), y1 = Z(380), f = k * 7 * u; g.beginPath(); g.moveTo(x - f, y0); g.lineTo(x, y0); g.lineTo(x, y1); g.lineTo(x - f, y1); g.stroke(); }
  places(); if (!tight) word('ELIZA IS SOMEWHERE IN HERE', X(-520), Z(168), 15 * u, '#17172a', '#fff4dc');
  const all = (SSM.missions || []).map(m => ({ x: m.x, z: m.z, state: m.state, done: !!SSM.game.done[m.id], color: m.state != null ? ST[m.state].color : '#fff4dc' })); L.markers.forEach((m, i) => all.some(a => a.state === i) || all.push({ x: m.x, z: m.z, state: i, color: ST[i].color, done: doneAt(i) })); all.sort((a, b) => (a.state == null ? 0 : 1) - (b.state == null ? 0 : 1)); for (const m of all) m.state != null ? station(g, X(m.x), Z(m.z), 15 * u, m) : spot(g, X(m.x), Z(m.z), 9 * u, m);
  const p = open.back === 'play' && SSM.play && SSM.play.player; if (p) { g.save(); g.translate(X(p.x), Z(p.z)); g.rotate(Math.PI - p.ry); g.beginPath(); g.moveTo(0, -17 * u); g.lineTo(12 * u, 13 * u); g.lineTo(0, 6 * u); g.lineTo(-12 * u, 13 * u); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 9 * u; g.strokeStyle = '#17172a'; g.stroke(); g.fillStyle = '#ffffff'; g.fill(); g.restore(); } };
SSM.on('resize', () => { if (open.name === 'map') bigMap(); });

/* ================================================================ THE TITLE SCREEN
   One enormous sun, which is also the accepting state of the machine. While the
   county is being built its rays fill in one by one: that is the progress bar.
   Then the choices appear inside it and the world shows behind. */
menuBox.innerHTML = `<div class="night"></div>${sunMark({ cls: 'huge', n: 16, r: [88, 97, 103, 112], hw: 5.4, even: true, no: 5, turn: 0.5 })}<div class="face"><p class="kick">DISTANT CODING II: THE OPEN WORLD</p><h1><span>SUNSHINE</span><span>STATE MACHINE</span></h1><p class="by">Anastasia Salter and John Murray</p><div class="wait"><b></b><p></p></div><nav class="picks"><button class="pick auto" data-act="auto"><b><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="17"/><path d="M24 24 V13 M24 24 L32 29"/></svg></b><span>AUTOPILOT<small>ten minutes, hands off</small></span></button><button class="pick play" data-act="play"><b><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="17"/><circle cx="24" cy="24" r="4.5"/><path d="M7.6 21 L19.6 22.6 M40.4 21 L28.4 22.6 M24 28.5 V41"/></svg></b><span>TAKE THE WHEEL<small>play and explore</small></span></button><button class="again" data-act="resume"></button></nav><nav class="links">${[['chapters', 'CHAPTERS'], ['wardrobe', 'WARDROBE'], ['controls', 'CONTROLS'], ['credits', 'CREDITS'], ['quality', 'QUALITY'], ['full', 'FULL SCREEN']].filter(l => l[0] !== 'full' || document.fullscreenEnabled || document.webkitFullscreenEnabled).map(l => `<button data-act="${l[0]}">${l[1]}</button>`).join('')}</nav></div>`;
const waitBox = menuBox.querySelector('.wait'), waitText = waitBox.querySelector('p'), waitN = waitBox.querySelector('b'), rays = [...menuBox.querySelectorAll('.huge .ray')], again = menuBox.querySelector('.again');
H.loading = (k, what) => { if (k == null) { on(menuBox, 'loading', false); on(menuBox, 'on', SSM.mode === 'menu' && root.dataset.mode === 'menu'); return; } root.dataset.mode = 'menu'; on(menuBox, 'on', true); on(menuBox, 'loading', true); k = clamp(+k || 0); rays.forEach((r, i) => on(r, 'lit', i < k * rays.length + 0.01)); put(waitN, Math.round(k * 100) + '%'); const say = SSM.LOADING || []; put(waitText, what === 'ready' ? 'Ready, probably' : say.length ? say[Math.min(say.length - 1, Math.floor(k * say.length))] + '\u2026' : what || ''); };
SSM.on('loading', (e) => H.loading(e.k, e.what));
/* Browsers keep a page silent until somebody clicks in it. If the talk was started from the other window, say so, briefly. */
let quiet = 0; const ask = document.createElement('div'); ask.className = 'asksound'; ask.textContent = 'TAP OR CLICK ONCE FOR SOUND'; root.appendChild(ask);
setInterval(() => { const a = SSM.audio, need = !SSM.params.has('step') && a && !a.muted && a.state !== 'on' && (SSM.mode === 'auto' || SSM.mode === 'play'); quiet = need ? quiet + 1 : 0; on(ask, 'on', quiet > 1 && quiet < 14); }, 1000);
const openMenu = () => { SSM.input.typing = true; if (document.pointerLockElement) document.exitPointerLock(); on(menuBox, 'loading', false); on(menuBox, 'on', true); const left = SSM.auto && SSM.auto.left < SSM.auto.total - 1 ? SSM.auto.left : 0; again.innerHTML = left ? 'GO ON FROM ' + mmss(SSM.auto.total - left) + ' TO GO' : ''; on(again, 'on', left); replay(menuBox, 'arrive'); const f = menuBox.querySelector('.pick'); if (f) f.focus({ preventScroll: true }); };
const closeMenu = () => { on(menuBox, 'on', false); on(menuBox, 'loading', false); if (!open.name) SSM.input.typing = false; if (document.activeElement && menuBox.contains(document.activeElement)) document.activeElement.blur(); };
SSM.on('ready', () => { if (SSM.mode === 'menu') H.mode('menu'); if (SSM.device.software && !SSM.dev) { const w = document.createElement('p'); w.className = 'slowcard'; w.textContent = SOFT; menuBox.querySelector('.face').appendChild(w); } });
SSM.on('bootfail', (e) => { root.dataset.mode = 'menu'; on(menuBox, 'on', true); on(menuBox, 'loading', true); on(menuBox, 'broken', true); waitBox.innerHTML = '<h2>THIS BROWSER COULD NOT START 3D</h2><p>The county needs WebGL 2, which is switched off or missing here. Things that usually help: a recent Chrome, Edge, Firefox or Safari; turning on \u201chardware acceleration\u201d in the browser\u2019s settings; closing other heavy tabs; then loading this page again.</p><p><a href="shell-game/index.html">The first game, Shell Game, needs no 3D and runs here.</a></p><small>' + esc(e && e.message || '') + '</small>'; });

/* ================================================================ THE WARDROBE
   (filled in by the next part) */
const LOOK = { hair: ['short', 'crop', 'bob', 'long', 'bun', 'curly', 'locs', 'afro', 'braid', 'buzz', 'bald', 'wavy', 'ponytail', 'undercut', 'quiff', 'tousled'], top: ['blazer', 'cardigan', 'tee', 'hoodie', 'polo', 'shirt', 'dress', 'vest', 'windbreaker', 'hawaiian', 'printed'], legs: ['pants', 'jeans', 'skirt', 'shorts'], hat: [null, 'cap', 'straw', 'sunhat'], extras: ['lanyard', 'tote', 'backpack', 'scarf', 'earrings', 'watch', 'headphones'] };
const DYE = { skin: ['#f7dcc8', '#f0c9ae', '#e2ae88', '#c98f6b', '#a56a48', '#8d5a3c', '#70452e', '#4f2f20'], hair: ['#1a1210', '#4a3524', '#8a5a34', '#c9964f', '#e3bb70', '#a33b2b', '#8a8480', '#e3e0da', '#6b4a8a', '#138f96', '#ff8fb1'], cloth: ['#17172a', '#4b4d55', '#2a3350', '#7d3fb8', '#138f96', '#2f7d4f', '#8a3a3a', '#5b2f55', '#ff7a1a', '#ffd23f', '#f6e3c5'], frame: ['#17172a', '#7a2f2f', '#c9a24b', '#4cc9c4'] };
/* Each row: a name, a style to step through (or none), and colours to dip it in. */
const ROWS = [['SKIN', null, 'skin', 'skin'], ['HAIR', 'hair.style', 'hair.color', 'hair'], ['BEARD', 'beard?', 'beard', 'hair'], ['TOP', 'top.type', 'top.color', 'cloth'], ['SHIRT', null, 'top.shirt', 'cloth'], ['LEGS', 'legs.type', 'legs.color', 'cloth'], ['SHOES', null, 'shoes', 'cloth'], ['GLASSES', 'glasses?', 'glasses', 'frame'], ['HAT', 'hat', null, null]];
let who1 = 'salter', born = null, shoot = 0;
const got = (path) => path.split('.').reduce((o, k) => o && o[k], SSM.CAST[who1]);
const wear = (path, v) => { const [a, b] = path.split('.'); const patch = {}; patch[a] = b ? { [b]: v } : v; const C1 = SSM.CAST[who1]; if (SSM.people && SSM.people.wardrobe && SSM.people.cast && SSM.people.cast[who1]) SSM.safe('wardrobe', () => SSM.people.wardrobe(who1, patch)); else C1[a] = b ? Object.assign({}, C1[a], { [b]: v }) : v;
  const keep = SSM.store.get('wardrobe', null) || {}; keep[who1] = Object.assign(keep[who1] || {}, { [a]: C1[a] }); SSM.store.set('wardrobe', keep); fx('pick'); fillWardrobe(); };
const lit = (v) => v == null ? 'null' : typeof v === 'string' ? `'${v.replace(/'/g, "\\'")}'` : Array.isArray(v) ? '[' + v.map(lit).join(', ') + ']' : typeof v === 'object' ? '{ ' + Object.keys(v).map(k => k + ': ' + lit(v[k])).join(', ') + ' }' : String(v);
const paste = () => { const c = SSM.CAST[who1], f = ['name', 'short', 'color', 'lead', 'tagline'], g = ['skin', 'hair', 'beard', 'top', 'legs', 'shoes', 'glasses', 'hat', 'height', 'build', 'extras']; const p = (l) => l.filter(k => c[k] !== undefined && !(k === 'hat' && !c[k]) && !(k === 'beard' && !c[k])).map(k => k + ': ' + lit(c[k])).join(', '); return `  ${who1}: { ${p(f)},\n    ${p(g)} },`; };
const row = ([name, style, tint, dye]) => { let mid = '<i></i>'; if (style) { const flag = style.endsWith('?'), v = got(flag ? style.slice(0, -1) : style); mid = `<span class="step"><button data-act="w:${style}<" aria-label="${name}: previous">\u2039</button><b>${esc(flag ? (v ? 'yes' : 'none') : v || 'none')}</b><button data-act="w:${style}>" aria-label="${name}: next">\u203a</button></span>`; }
  const now = tint && got(tint); return `<div class="wrow"><em>${name}</em>${mid}<span class="dips">${tint ? DYE[dye].map(c => `<button data-act="w:${tint}=${c}" style="background:${c}" aria-label="${name} ${c}" aria-pressed="${now === c}"></button>`).join('') + `<label style="background:${now || 'transparent'}" title="any colour"><input type="color" data-tint="${tint}" value="${/^#[0-9a-f]{6}$/i.test(now || '') ? now : '#888888'}" aria-label="${name}: any colour"></label>` : ''}</span></div>`; };
const amount = (name, k, show) => `<span class="amt"><em>${name}</em><button data-act="w:${k}-" aria-label="${name}: less">\u2212</button><b>${show}</b><button data-act="w:${k}+" aria-label="${name}: more">+</button></span>`;
const wardrobeView = () => `<div class="sheet wardrobe"></div>`;
const fillWardrobe = () => { const box = shade.querySelector('.wardrobe'); if (!box) return; const was = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.act : null, c = SSM.CAST[who1], ex = c.extras || [];
  box.innerHTML = `${heads('WARDROBE')}<nav class="who">${['salter', 'murray'].map(id => `<button data-act="w:who=${id}" aria-pressed="${id === who1}" style="--c:${SSM.CAST[id].color}">${esc(SSM.CAST[id].name)}</button>`).join('')}</nav>${ROWS.map(row).join('')}<div class="wrow"><em>WITH</em><span class="with">${LOOK.extras.map(x => `<button data-act="w:extra=${x}" aria-pressed="${ex.includes(x)}">${x}</button>`).join('')}</span></div><div class="wrow last">${amount('HEIGHT', 'height', (c.height || 1.7).toFixed(2) + ' m')}${amount('BUILD', 'build', (c.build || 1).toFixed(2))}</div>
    <details${born && born.more ? ' open' : ''}><summary>LINES FOR js/cast.js</summary><pre tabindex="0">${esc(paste())}</pre></details><footer><button data-act="w:copy">COPY THE LINES</button><button data-act="w:reset">START OVER</button><small>Kept in this browser. Paste the lines into js/cast.js to keep them for good.</small></footer>`;
  box.querySelectorAll('input[type=color]').forEach(i => { i.onchange = () => wear(i.dataset.tint, i.value); }); const d = box.querySelector('details'); d.ontoggle = () => { if (born) born.more = d.open; }; if (was) { const f = [...box.querySelectorAll('button')].find(b => b.dataset.act === was); if (f) f.focus(); } };
/* The first look, before anybody changed anything, for START OVER. */
const FIRST = JSON.parse(JSON.stringify({ salter: SSM.CAST.salter, murray: SSM.CAST.murray }));
const wardrobeAct = (a) => { let m;
  if ((m = a.match(/^who=(\w+)$/))) { who1 = m[1]; pose(); return fillWardrobe(); } if (a === 'copy') { const t = paste(), done = () => { const b = shade.querySelector('[data-act="w:copy"]'); if (b) b.textContent = 'COPIED'; }; if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, () => byHand(done)); else byHand(done); return; }
  if (a === 'reset') { SSM.store.set('wardrobe', null); for (const id of ['salter', 'murray']) { const f = JSON.parse(JSON.stringify(FIRST[id])); if (!('hat' in f)) f.hat = null; if (!('beard' in f)) f.beard = null; if (SSM.people && SSM.people.wardrobe) SSM.safe('wardrobe', () => SSM.people.wardrobe(id, f)); else Object.assign(SSM.CAST[id], f); } pose(); return fillWardrobe(); }
  if ((m = a.match(/^extra=(\w+)$/))) { const e = (SSM.CAST[who1].extras || []).slice(), i = e.indexOf(m[1]); i < 0 ? e.push(m[1]) : e.splice(i, 1); return wear('extras', e); }
  if ((m = a.match(/^(height|build)([+-])$/))) { const h = m[1] === 'height', v = (SSM.CAST[who1][m[1]] || (h ? 1.7 : 1)) + (m[2] === '+' ? 1 : -1) * (h ? 0.02 : 0.05); return wear(m[1], +clamp(v, h ? 1.4 : 0.75, h ? 2.05 : 1.5).toFixed(2)); }
  if ((m = a.match(/^(beard|glasses)\?[<>]$/))) return wear(m[1], got(m[1]) ? null : m[1] === 'beard' ? got('hair.color') : DYE.frame[0]);
  if ((m = a.match(/^([a-z.]+)([<>])$/))) { const list = LOOK[m[1].split('.')[0]], i = Math.max(0, list.indexOf(got(m[1]) || null)); return wear(m[1], list[(i + (m[2] === '>' ? 1 : -1) + list.length) % list.length]); } if ((m = a.match(/^([a-z.]+)=(#\w+)$/))) return wear(m[1], m[2]); };
const byHand = (done) => { const d = shade.querySelector('details'), p = shade.querySelector('pre'); if (!p) return; d.open = true; const r = document.createRange(); r.selectNodeContents(p); const s = getSelection(); s.removeAllRanges(); s.addRange(r); try { if (document.execCommand('copy')) done(); } catch (e) { /* the lines are selected: copy them with the keyboard */ } };
/* A fitting room by the campus pond, with a real person in it. */
const ROOM = { x: -372.5, z: -213.5, ry: 0.12 };
const pose = () => { const K = SSM.people && SSM.people.cast; if (!K) return; for (const id of ['salter', 'murray']) { const P = K[id]; if (!P) continue; SSM.safe('wardrobe.pose', () => { P.stop(); P.show(id === who1); if (id === who1) { P.stand(ROOM.x, ROOM.z, ROOM.ry); P.anim('idle'); P.face('smile'); P.look(null); } }); } shoot = 0; };
const wardrobeOpen = () => { born = { more: false }; if (SSM.mode === 'play' && SSM.play) who1 = SSM.play.lead; pose(); fillWardrobe(); shoot = 0; };
const wardrobeShut = () => { born = null; const K = SSM.people && SSM.people.cast; if (!K) return; SSM.safe('wardrobe.shut', () => { const W = SSM.play, p = W && W.player; if (open.back === 'play' && p && p.P) { const lead = K[W.lead], mate = K[W.lead === 'salter' ? 'murray' : 'salter']; for (const P of [lead, mate]) if (P) { P.stop(); P.show(true); } if (p.V) { lead.sit(p.V, 0); lead.anim('drive'); if (mate && p.V.seats && p.V.seats[1]) mate.sit(p.V, 1); } else { lead.place(p.x, p.z, p.ry, p.y); if (mate) mate.place(p.x + 1.2, p.z - 0.8, p.ry); } } else for (const id of ['salter', 'murray']) if (K[id]) K[id].show(false); }); };
/* This runs after everyone else has finished with the camera. */
SSM.module({ name: 'fitting', order: 99, label: 'Taking in the sleeves', update(d, t, dt) { if (open.name !== 'wardrobe') return; const c = SSM.camera, h = SSM.CAST[who1].height || 1.7; shoot += dt; const a = ROOM.ry + 0.25 * Math.sin(shoot * 0.45), r = 4.1, y = SSM.groundY(ROOM.x, ROOM.z); c.position.set(ROOM.x + Math.sin(a) * r, y + h * 0.72, ROOM.z + Math.cos(a) * r); c.lookAt(ROOM.x, y + h * 0.5, ROOM.z); if (c.fov !== 31) { c.fov = 31; c.updateProjectionMatrix(); } SSM.focus.set(ROOM.x, y, ROOM.z);
  const P = SSM.people && SSM.people.cast && SSM.people.cast[who1]; if (P && P.update && SSM.slow < 0.01) SSM.safe('wardrobe.move', () => P.update(dt)); } });

/* ================================================================ EVERY FRAME */
H.mode = (m) => { root.dataset.mode = m; document.body.dataset.mode = m; if (m !== 'menu' && open.name) H.screen(null, { all: true }); if (m !== 'auto') H.letterbox(0); if (m === 'menu') { wipe(); H.card(null); H.choice(null); H.caption(null); H.fade(0); H.clock(null); openMenu(); } else closeMenu(); if (m === 'auto') { H.prompts([]); H.marker([]); } barks.splice(0).forEach(b => b.e.remove()); };
let bhWas = -1, quietT = 0, newsT = 40, newsN = 0; addEventListener('mousemove', () => { quietT = 0; on(document.body, 'quiet-mouse', false); });
const measure = () => { const b = bottom.offsetHeight; if (b !== bhWas) { bhWas = b; document.documentElement.style.setProperty('--bh', b + 'px'); fit(); } };
if (window.ResizeObserver) new ResizeObserver(measure).observe(bottom); const sizes = () => { rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 10; }; sizes(); SSM.on('resize', () => { sizes(); slideWas = ''; measure(); fit(); });
SSM.module({ name: 'hud', order: 70, label: 'Lettering the signs you read through', api: H, build() { measure(); }, update(d, t, dt) {
  /* a held talk keeps its title and its names on screen */ if (SSM.mode === 'auto' && SSM.auto && SSM.auto.held) for (const o of later) if (o.waits) o.at += dt;
  for (let i = later.length - 1; i >= 0; i--) if (later[i] && SSM.wall >= later[i].at) later.splice(i, 1)[0].fn();
  screenTick(); choiceTick(dt); numpad = 0; if (SSM.mode === 'menu') { slide(dt); return; } const g = SSM.game, play = SSM.mode === 'play';
  put(heardN, String(g.heard.length)); on(heardBox, 'on', play || g.heard.length); put(billN, play && g.bill >= 100 ? money(Math.floor(g.bill)).slice(0, -3) /* no cents on a big bill, or its box would cover the end of the bar */ : money(g.bill)); on(billBox, 'on', play || g.bill > 0.005); drawMargin(); if (play) { if (!open.name) drawMini(dt); } on(root, 'busy', play && SSM.play && SSM.play.locked); drawPins(); drawBarks(); slide(dt);
  if (SSM.mode === 'auto') { quietT += dt; if (quietT > 2) on(document.body, 'quiet-mouse', true); on(root, 'dark', SSM.u.uPower.value < 0.2 && g.state === 5); } else { on(root, 'dark', false); on(document.body, 'quiet-mouse', false); }
  /* In the open world the local news has something to say every minute or so. */
  if (play && !SSM.play.active && !SSM.play.locked && !open.name) { newsT -= dt; if (newsT < 0 && SSM.HEADLINES) { newsT = 75; H.headline(SSM.HEADLINES[newsN++ % SSM.HEADLINES.length]); fx('ding', { vol: 0.5 }); } } } });
})();
