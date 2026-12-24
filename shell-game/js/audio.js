/* audio.js: the soundtrack, made in the browser with no audio files.
   One eight-note tune plays in every shell. Each shell plays it on a
   different instrument: the tune is the ghost, the instrument is the shell.
   In the Net it stops. */
'use strict';

const Sound = (() => {
  let ac = null, master = null, muted = false, level = 2.2, voice = null, step = 0, nextT = 0, timer = null;
  const MOTIF = [64, 67, 69, 72, 71, 67, 69, 64];
  const BASS = [45, 45, 41, 41, 48, 48, 43, 43];
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const VOICES = {
    attract: { bpm: 132, lead: 'square', vol: 0.05, bass: 'triangle', bvol: 0.07, arp: true },
    parser: { bpm: 80, lead: 'square', vol: 0.05, sparse: true },
    lab: { bpm: 98, lead: 'triangle', vol: 0.09, bass: 'square', bvol: 0.025 },
    desk: { bpm: 108, lead: 'sine', vol: 0.09, bass: 'triangle', bvol: 0.06, bell: true },
    battle: { bpm: 150, lead: 'sawtooth', vol: 0.055, bass: 'square', bvol: 0.04, hat: true, arp: true },
    map: { bpm: 116, lead: 'triangle', vol: 0.09, bass: 'triangle', bvol: 0.07, arp: true },
    net: null,
    room: { bpm: 66, lead: 'sine', vol: 0.08, bass: 'sine', bvol: 0.06, pad: true }
  };

  function tone(type, f, t, dur, vol, slideTo) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(t, dur, vol, freq) {
    const n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.setValueAtTime(freq || 6000, t);
    s.buffer = buf; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t);
    return f;
  }

  function schedule() {
    if (!ac || !voice) return;
    const v = voice, spb = 60 / v.bpm / 2;
    if (nextT < ac.currentTime) nextT = ac.currentTime + 0.05;
    while (nextT < ac.currentTime + 0.2) {
      const s = step % 16, i = (s / 2) | 0;
      if (s % 2 === 0 && !(v.sparse && i % 2)) tone(v.lead, hz(MOTIF[i]), nextT, spb * (v.pad ? 3.6 : 1.6), v.vol);
      if (v.bell && s % 2 === 0) tone('sine', hz(MOTIF[i] + 12), nextT, spb * 0.8, v.vol * 0.35);
      if (v.arp && s % 2 === 1) tone(v.lead, hz(MOTIF[i] + (s % 4 === 1 ? 12 : 7)), nextT, spb * 0.7, v.vol * 0.45);
      if (v.bass && s % 4 === 0) tone(v.bass, hz(BASS[i]), nextT, spb * 3, v.bvol);
      if (v.hat) noise(nextT, 0.04, s % 4 === 2 ? 0.05 : 0.02, 8000);
      nextT += spb; step++;
    }
  }

  const FX = {
    key: (t) => tone('square', 1100 + Math.random() * 300, t, 0.02, 0.018),
    click: (t) => tone('square', 660, t, 0.04, 0.04),
    ok: (t) => { tone('triangle', 523, t, 0.08, 0.07); tone('triangle', 784, t + 0.08, 0.12, 0.07); },
    error: (t) => { tone('square', 196, t, 0.12, 0.05); tone('square', 147, t + 0.12, 0.22, 0.05); },
    almost: (t) => { [523, 659, 784].forEach((f, i) => tone('triangle', f, t + i * 0.09, 0.1, 0.07)); tone('triangle', 370, t + 0.32, 0.4, 0.07, 185); },
    reel: (t) => { for (let i = 0; i < 16; i++) tone('square', 300 + (i % 4) * 90, t + i * 0.075, 0.03, 0.03); },
    ghost: (t) => tone('sine', 880, t, 0.9, 0.05, 440),
    appear: (t) => { tone('square', 220, t, 0.1, 0.05); tone('square', 330, t + 0.1, 0.1, 0.05); tone('square', 494, t + 0.2, 0.2, 0.05); },
    hit: (t, o) => tone('square', [392, 494, 587, 330][(o && o.n) || 0], t, 0.09, 0.045),
    ask: (t) => { tone('sine', 880, t, 0.12, 0.08); tone('sine', 660, t + 0.14, 0.2, 0.08); },
    vote: (t) => tone('triangle', 988, t, 0.1, 0.08),
    rewind: (t) => tone('sawtooth', 900, t, 0.7, 0.04, 110),
    fanfare: (t) => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone('square', f, t + i * 0.12, i === 5 ? 0.6 : 0.11, 0.06)),
    alarm: (t) => { for (let i = 0; i < 6; i++) tone('square', i % 2 ? 620 : 880, t + i * 0.22, 0.2, 0.05); },
    cup: (t) => { tone('sine', 300, t, 0.08, 0.1, 600); tone('triangle', 1175, t + 0.1, 0.3, 0.06); },
    empty: (t) => tone('sawtooth', 220, t, 0.5, 0.05, 82),
    zoom: (t, o) => { const f = noise(t, (o && o.dur) || 1.6, 0.05, o && o.down ? 2400 : 300); f.frequency.exponentialRampToValueAtTime(o && o.down ? 200 : 2600, t + ((o && o.dur) || 1.6)); },
    hush: (t) => tone('sine', 220, t, 1.8, 0.05, 55)
  };

  return {
    /** Call from a key press: browsers only allow sound after one. */
    start() {
      if (ac) { if (ac.state === 'suspended') { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); } return; }
      try {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        ac = new AC(); master = ac.createGain(); master.gain.value = muted ? 0 : level;
        const limit = ac.createDynamicsCompressor(); limit.threshold.value = -8; limit.ratio.value = 12; limit.attack.value = 0.003; limit.release.value = 0.2;
        master.connect(limit); limit.connect(ac.destination);
        timer = setInterval(schedule, 60);
      } catch (e) { ac = null; }
    },
    shell(name) { const v = VOICES[name] || null; if (v !== voice) { voice = v; step = 0; nextT = 0; } },
    fx(name, o) { if (!ac || muted || !FX[name]) return; try { FX[name](ac.currentTime + 0.01, o); } catch (e) { /* sound is never worth a crash */ } },
    mute(v) { muted = v === undefined ? !muted : v; if (master) master.gain.value = muted ? 0 : level; return muted; },
    /** Turn the music up or down a step. Returns the level from 0 to 10. */
    volume(d) { level = Math.max(0, Math.min(4.4, level + d * 0.44)); if (master && !muted) master.gain.value = level; return Math.round(level / 0.44); },
    get muted() { return muted; }, get on() { return !!ac; }
  };
})();
