/* pace.js: keeping the picture steady.
   A steady 30 pictures a second looks better than 60 with a stumble in it, and a
   slightly softer picture looks better than either stumbling. So this file does
   three things.
   1. It finds out how often this screen shows a new picture. If the screen is very
      quick, it draws every second or third time: 60 a second at 120, 72 at 144. A
      phone that could show 120 stays cooler.
   2. When the machine falls behind it takes one small step down a ladder, starting
      with what nobody will notice. When there is room to spare it takes a step back
      up, but in autopilot only at a cut from one scene to the next, where nobody
      can see it happen. (Three things do not wait for a cut: taking back a step that
      was a mistake, going over to every second picture, which leaves room for a
      sharper one, and finding out that the screen itself has changed speed.)
   3. If the bottom of the ladder is still too much, it draws every second picture,
      evenly, and says so. It goes back to every picture, at a cut, once that fits.
   SSM.pace.make() is only arithmetic, with no screen in it, so that
   tools/check.js can try it on make-believe machines. */
'use strict';
(() => {
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sorted = (a) => [...a].sort((x, y) => x - y), pick = (s, k) => s[Math.min(s.length - 1, Math.floor(s.length * k))];

/* The ladder. Each rung says what it changes, compared with the setting the game was
   opened in: `px` is the share of the width and height that is really drawn, `plain`
   how soon distant things become simpler, `shade` how often the sharp shadows are
   redrawn (1 is every picture), `range` how far they reach, `aa` whether edges are
   smoothed. `for` is what the rung saves: work for the processor or for the
   graphics card. */
const PIXELS = [1, 0.88, 0.78, 0.69, 0.61, 0.54, 0.48];
const DETAIL = [{ plain: 1, face: 1, shade: 1, range: 1, aa: true }, { plain: 1.6, face: 0.75, shade: 1, range: 1, aa: true }, { plain: 2.1, face: 0.6, shade: 2, range: 0.8, aa: true }, { plain: 2.8, face: 0.45, shade: 2, range: 0.65, aa: false }];

/* o.hz: how often the screen shows a picture, timed while loading with nothing being drawn.
   o.floor: the last rung of PIXELS allowed. o.cost: {fix, pix}, milliseconds for one picture
   as measured while loading: the part that stays, and the part that shrinks with the pixels.
   o.dear: the same for our garden, which costs a good deal more than the town. Call enter(true) when the
   garden begins and enter(false) when it is over: the step that is needed is then taken at that moment, all
   at once and behind the cut, and not in four stumbles in front of everybody.
   step({dt, cpu, gpu, cut, anytime}) takes one drawn picture: how long since the one before
   it, how long our own code took, how long the graphics card took if it will say (else 0),
   all in milliseconds, whether a new scene has just begun, and whether we may sharpen the
   picture at any moment. It returns true when something should change; then read .px,
   .detail and .every. */
const LEFT = [1, 0.8, 0.62, 0.5];   /* roughly how much of the fixed work is left at each step of DETAIL */
const ORDER = [[0, 0], [0, 1], [1, 1], [2, 1], [3, 1], [3, 2], [4, 2], [4, 3], [5, 3], [6, 3]];   /* best first: sharpness goes before detail only down to a point */
const SCREENS = [24, 25, 30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165];   /* how often screens show a new picture */
const make = (o = {}) => {
  const floor = o.floor == null ? PIXELS.length - 1 : o.floor;
  const S = { hz: o.hz || 60, every: 1, half: false, p: 0, d: 0, floor, stuck: false, log: [], ms: 0, late: 0, cpu: 0, gpu: 0, n: 0, cost: o.cost || null, dear: false, slowly: false };
  let win = [], cpus = [], gpus = [], span = 0, bad = 0, good = 0, skip = 0, clock = 0, last = 0, noHelp = 0, tried = null, fails = 0, leak = 0, leaks = 0, stray = 0, peakG = 0, peakC = 0, trust = 1, wasD = 0, town = null; const shut = {};   /* shut: rungs that failed, and until when */
  /* Draw every picture on a 60 or 75 a second screen, every second one at 120 or 144. */
  const usual = () => Math.max(1, Math.round(S.hz / 66)), canHalve = () => S.hz / (usual() * 2) > 23.9;   /* 24 even pictures a second is what films have */
  S.want = () => 1000 / S.hz * S.every; S.setHz = (hz) => { S.hz = hz; S.half = S.half && canHalve(); S.every = usual() * (S.half ? 2 : 1); }; S.every = usual();
  /* The screen is quicker than it seemed. Safari shows an embedded page only 30 pictures a second until somebody touches it,
     and a phone saving its battery does the same, so what fitted before the first tap may not fit after it: choose again. */
  S.quicker = (hz) => { S.setHz(hz); S.stuck = false; noHelp = 0; tried = null; last = 0; S.half = false; S.every = usual(); if (S.cost) S.start(); settle(); };
  const say = (what) => { S.log.push([Math.round(clock / 100) / 10, what, 'p' + S.p, 'd' + S.d, S.half ? 'half' : 'full']); if (S.log.length > 60) S.log.shift(); };
  const settle = () => { win = []; cpus = []; gpus = []; span = 0; bad = good = 0; skip = S.d !== wasD && S.slowly ? 1.2 : 0.6; wasD = S.d; leak = 0; };   /* the pictures just after a change do not count. A change of detail in the garden takes longer: the leaves glide to it over most of a second (js/garden.js) */
  const cost = (p, d, c) => c.fix * LEFT[d] + c.pix * PIXELS[p] ** 2, guess = (p, d) => S.cost ? cost(p, d, S.dear ? o.dear : S.cost) : 0, key = (p, d) => p + '/' + d + (S.half ? 'h' : '') + (S.dear ? 'g' : '');
  /* Before the first picture: the best rung that should fit, going by the measurement. */
  S.start = () => { if (!S.cost) return; const T = S.want() * 0.8, order = ORDER.filter(r => r[0] <= floor); let r = order.find(q => guess(q[0], q[1]) <= T);
    if (!r && canHalve()) { S.half = true; S.every = usual() * 2; r = order.find(q => guess(q[0], q[1]) <= S.want() * 0.8); } r = r || order[order.length - 1]; S.p = r[0]; S.d = r[1]; town = null; say('to begin with'); };
  /* Going over to every second picture also closes the door behind us for a while, longer each time. */
  const setHalf = (v) => { S.half = v; S.every = usual() * (v ? 2 : 1); if (v) { const w = shut.full ? shut.full.wait : 30000; shut.full = { until: clock + w, wait: Math.min(400000, w * 2) }; } };
  /* What a rung would cost, judged by the heaviest scene of the last minute or two, not by this one. If the graphics card will not
     say how busy it is, all there is to go by is the timing made while loading, which may have been too gloomy: the computer was
     busy, or two kinds of work were added up that really overlap. So that timing is trusted a little less with every good second. */
  const heavy = (p, d) => Math.max(S.gpu ? peakG * Math.max(PIXELS[p] ** 2, p === S.p ? LEFT[d] / LEFT[S.d] * PIXELS[p] ** 2 : 0) : guess(p, d) * trust, peakC * LEFT[d]);
  const down = (why) => { const ours = S.cpu > S.ms * 0.62 && S.cpu > S.gpu;   /* is it our code, or the graphics card? */
    const k = key(S.p, S.d), w = shut[k] ? shut[k].wait : 45000; shut[k] = { until: clock + w, wait: Math.min(400000, w * 2) }; trust = 1;
    if (tried && clock < tried.until) { S.p = tried.p; S.d = tried.d; if (tried.half !== S.half) setHalf(tried.half); tried = null; last = 0; fails++; settle(); say('no, too much'); return true; } tried = null;
    const pix = S.p < floor, det = S.d < DETAIL.length - 1;
    if (!pix && !det) { if (S.half || !canHalve()) return false; setHalf(true); S.p = Math.max(0, S.p - 2); S.d = Math.max(0, S.d - 1); last = 0; settle(); say('every second picture'); return true; }
    if (ours ? det : !pix || det && (S.d === 0 || S.p >= 3 && S.d < 2)) S.d++; else S.p = Math.min(floor, S.p + (S.ms > S.want() * 1.5 ? 2 : 1));
    last = S.ms; settle(); say(why); return true; };
  /* Into the garden, and out of it again. Going in, look for the best rung that should fit there and is no sharper than this one: go by
     the graphics card if it says how busy it is, or else by the timings made while loading. Coming out, go back to where we were, or
     to something better if even the garden could do with that. The heaviest scene so far belongs to the other place, so forget it. */
  S.enter = (dear) => { S.slowly = dear; if (dear === S.dear || !o.dear || !S.cost) return false; const T = S.want() * 0.8, rung = () => [S.p, S.d, S.half].join(), was = rung(), times = S.gpu ? S.gpu / cost(S.p, S.d, S.cost) : (1 + trust) / 2;
    if (dear) { town = { p: S.p, d: S.d, half: S.half }; const price = (q) => cost(q[0], q[1], o.dear) * times, less = ORDER.filter(q => q[0] <= floor && q[0] >= S.p && q[1] >= S.d); let r = less.find(q => price(q) <= T);
      if (!r && less.length) { r = less[less.length - 1]; if (!S.half && canHalve() && price(r) > S.want()) { S.half = true; S.every = usual() * 2; r = less.find(q => price(q) <= S.want() * 0.8) || r; } } if (r) { S.p = r[0]; S.d = r[1]; } }
    else if (town) { S.p = Math.min(S.p, town.p); S.d = Math.min(S.d, town.d); S.half = S.half && town.half; S.every = usual() * (S.half ? 2 : 1); town = null; }
    S.dear = dear; tried = null; last = 0; peakG = peakC = 0; settle(); if (rung() === was) return false; say(dear ? 'into the garden' : 'out of the garden'); return true; };
  const up = () => {
    const T = S.want(), open = (p, d) => { const x = shut[key(p, d)]; return !(x && x.until > clock) && heavy(p, d) < T * 0.8; }, was = { p: S.p, d: S.d, half: S.half, until: clock + 12000, late: 0, fair: 0, stray };
    if (S.half && !(shut.full && shut.full.until > clock)) { const r = ORDER.find(q => q[0] <= floor && heavy(q[0], q[1]) < T * 0.4); if (r) { setHalf(false); S.p = r[0]; S.d = r[1]; tried = was; last = 0; settle(); say('every picture again'); return true; } }
    if (fails >= 3) return false;   /* three tries that failed are enough for one sitting */
    if (S.p > 0 && open(S.p - 1, S.d)) S.p--; else if (S.d > 0 && open(S.p, S.d - 1)) S.d--; else return false; tried = was; last = 0; settle(); say('room to spare'); return true; };
  S.step = (f) => { clock += f.dt; S.n++; if (f.dt > 400) { settle(); return false; }   /* the window was hidden, or something was loading: that is not slowness */
    if (skip > 0) { skip -= f.dt / 1000; return false; }
    win.push(f.dt); cpus.push(f.cpu || 0); if (f.gpu) gpus.push(f.gpu); span += f.dt;
    if (span < 1000 || win.length < 12) return f.cut && good >= 3 && !S.stuck ? up() : false;
    const s = sorted(win), T = S.want(); S.ms = span / win.length; S.late = win.filter(v => v > T * 1.4).length / win.length; const n = win.length; S.cpu = pick(sorted(cpus), 0.6); S.gpu = gpus.length > 4 ? pick(sorted(gpus), 0.7) : 0; const even = pick(s, 0.9) < pick(s, 0.1) * 1.18;
    win = []; cpus = []; gpus = []; span = 0; peakG = Math.max(S.gpu / PIXELS[S.p] ** 2, peakG * 0.992); peakC = Math.max(S.cpu / LEFT[S.d], peakC * 0.992);
    const behind = S.ms > T * 1.14 || S.late > 0.16; if (behind) { bad += S.ms > T * 1.6 ? 1.5 : 1; good = 0; } else { bad = Math.max(0, bad - 0.5); good++; trust = Math.max(0.6, trust * 0.995); }
    if (S.stuck) { if (S.ms > 1000 / S.hz * 1.3) { S.stuck = false; noHelp = 0; bad = 1; } return false; }
    /* Four steps down and not a bit faster, every picture taking the same time, and that time is one that screens have: the
       screen itself has become slower, as when a laptop is plugged into a projector or a phone starts to save its battery.
       Take that rate, and put the detail back. */
    if (last && behind) { const now = SCREENS.find(k => Math.abs(S.ms * k / 1000 - 1) < 0.02); noHelp = now && S.ms > last * 0.96 && even && Math.max(S.cpu, S.gpu) < S.ms * 0.6 ? noHelp + 1 : 0; last = 0; if (noHelp >= 4) { S.stuck = true; S.setHz(now); S.p = Math.min(S.p, 1); S.d = Math.min(S.d, 1); settle(); say('the screen now shows ' + S.hz); return true; } } else if (last) { noHelp = 0; last = 0; }
    /* A step up is on trial for twelve seconds, and four late pictures end it, or more than that on a computer that had stray
       late ones before the step: those are somebody else's doing. */
    if (tried && clock < tried.until) { tried.late += Math.round(S.late * n); tried.fair += tried.stray * n * 2.5; if (tried.late >= 4 + tried.fair) return down('behind'); }
    if (S.late < 0.16) stray += (S.late - stray) * 0.1;
    /* Otherwise a few late ones are let pass, but not one in twenty-five, second after second. It may not help, so it costs three steps at most. */
    leak += (Math.min(S.late, 0.12) - leak) * 0.12; if (leak > 0.04 && leaks < 3 && (S.p < floor || S.d < DETAIL.length - 1)) { leaks++; return down('a few late'); }
    if (bad >= (tried && clock < tried.until ? 1 : 2)) return down('behind'); return good >= (f.anytime ? 6 : 3) && (f.cut || f.anytime) ? up() : false; };
  Object.defineProperties(S, { px: { get: () => PIXELS[S.p] }, detail: { get: () => DETAIL[S.d] } });
  return S;
};

SSM.pace = { make, PIXELS, DETAIL };
if (typeof module !== 'undefined') module.exports = SSM.pace;
})();
