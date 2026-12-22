/* pix.js: the drawing kit.
   Two kinds of drawing happen in this game. Pixel art is painted onto small
   320x180 buffers with the helpers in Pix. Text the room has to read is drawn
   with real fonts by Tx, straight onto the big canvas, so it stays sharp while
   the camera moves. */
'use strict';

const BW = 320, BH = 180;

const Pix = (() => {
  // 3x5 bitmap font, for signs painted into the world
  const F = {
    A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110',
    E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101',
    I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
    M: '101111111101101', N: '110101101101101', O: '111101101101111', P: '110101110100100',
    Q: '111101101111001', R: '110101110101101', S: '011100010001110', T: '111010010010010',
    U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101',
    Y: '101101010010010', Z: '111001010100111',
    0: '010101101101010', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110',
    4: '101101111001001', 5: '111100110001110', 6: '011100110101010', 7: '111001010010010',
    8: '010101010101010', 9: '010101011001110',
    '.': '000000000000010', '!': '010010010000010', '?': '110001010000010', ':': '000010000010000',
    '-': '000000111000000', '/': '001001010100100', '>': '100010001010100', '_': '000000000000111',
    '+': '000010111010000', '=': '000111000111000', '*': '101010101000000', '#': '101111101111101'
  };

  function R(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }

  function T(g, s, x, y, c, sc) {
    sc = sc || 1; s = String(s).toUpperCase(); g.fillStyle = c;
    let cx = Math.round(x); y = Math.round(y);
    for (const ch of s) {
      const b = F[ch];
      if (b) for (let i = 0; i < 15; i++) if (b[i] === '1') g.fillRect(cx + (i % 3) * sc, y + ((i / 3) | 0) * sc, sc, sc);
      cx += 4 * sc;
    }
  }

  /** Sprite from rows of palette letters. '.' is empty. */
  function S(g, rows, x, y, pal, sc, flip) {
    sc = sc || 1; x = Math.round(x); y = Math.round(y);
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      for (let c = 0; c < row.length; c++) {
        const ch = row[flip ? row.length - 1 - c : c];
        if (ch === '.') continue;
        g.fillStyle = pal[ch]; g.fillRect(x + c * sc, y + r * sc, sc, sc);
      }
    }
  }

  function line(g, x0, y0, x1, y1, c, gap) {
    const dx = x1 - x0, dy = y1 - y0, n = Math.max(1, Math.max(Math.abs(dx), Math.abs(dy)) | 0);
    g.fillStyle = c;
    for (let i = 0; i <= n; i++) {
      if (gap && (i % gap) >= gap / 2) continue;
      g.fillRect(Math.round(x0 + dx * i / n), Math.round(y0 + dy * i / n), 1, 1);
    }
  }

  function ell(g, cx, cy, rx, ry, c) {
    for (let y = -ry; y <= ry; y++) {
      const w = Math.round(rx * Math.sqrt(1 - (y * y) / (ry * ry)));
      R(g, cx - w, cy + y, w * 2, 1, c);
    }
  }

  function tri(g, cx, base, h, c) { for (let i = 0; i < h; i++) R(g, cx - i, base - h + i, i * 2 + 1, 1, c); }

  /** Seeded random, so the same skyline is drawn on every load. */
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0; let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const PERSON = [
    '..HHHH..', '.HHHHHH.', '.HSSSSH.', '.HSESES.', '..SSSS..', '..JJJJ..', '.JJJJJJ.', '.JJJJJJ.',
    'SJJJJJJS', '.JJJJJJ.', '..PPPP..', '..PPPP..', '..P..P..', '..P..P..', '.OO..OO.'
  ];
  const WALK = [
    '..HHHH..', '.HHHHHH.', '.HSSSSH.', '.HSESES.', '..SSSS..', '..JJJJ..', '.JJJJJJ.', '.JJJJJJ.',
    'SJJJJJJS', '.JJJJJJ.', '..PPPP..', '..PPPP..', '.P....P.', '.P....P.', 'OO....OO'
  ];
  const GHOST = ['..WWW..', '.WWWWW.', 'WWKWKWW', 'WWWWWWW', 'WWWWWWW', 'WWWWWWW', 'W.WW.WW'];
  const ARROW = ['K....', 'KK...', 'KWK..', 'KWWK.', 'KWWWK', 'KWKK.', 'KK...'];
  const FLY = ['A..A', 'AAAA', '.KK.', 'AAAA', 'A..A'];
  const pal = (hair, jacket, skin) => ({ H: hair, S: skin || '#f0c8a0', E: '#1a1a2a', J: jacket, P: '#2c2c48', O: '#15121c' });
  const SALTER = pal('#6b4a8a', '#2e7a78');
  const MURRAY = pal('#4a3524', '#8a3a3a');
  const GP = { W: '#f4fbff', K: '#1a2030' };

  function ghost(g, x, y, sc, a) { const o = g.globalAlpha; g.globalAlpha = o * a; S(g, GHOST, x, y, GP, sc); g.globalAlpha = o; }

  /** A 90s OS window frame. */
  function win(g, x, y, w, h, active) {
    R(g, x, y, w, h, '#c0c0c0'); R(g, x, y, w, 1, '#ffffff'); R(g, x, y, 1, h, '#ffffff');
    R(g, x + w - 1, y, 1, h, '#404040'); R(g, x, y + h - 1, w, 1, '#404040');
    R(g, x + 2, y + 2, w - 4, 9, active ? '#000080' : '#7a7a7a');
    R(g, x + w - 10, y + 3, 7, 7, '#c0c0c0');
  }

  /** A 16-bit menu window. */
  function jwin(g, x, y, w, h) {
    R(g, x, y, w, h, '#0c1c6e'); R(g, x, y, w, Math.floor(h / 2), '#1838a8');
    R(g, x, y, w, 1, '#ffffff'); R(g, x, y + h - 1, w, 1, '#ffffff'); R(g, x, y, 1, h, '#ffffff'); R(g, x + w - 1, y, 1, h, '#ffffff');
  }

  return { R, T, S, line, ell, tri, rng, ghost, win, jwin, pal, PERSON, WALK, GHOST, ARROW, FLY, SALTER, MURRAY, GP };
})();

/* Sharp text, drawn in world units (320x180) on the main canvas. */
const FONTS = { ps: '"Press Start 2P"', vt: 'VT323', sk: 'Silkscreen' };
function Tx(c, s, x, y, o) {
  o = o || {};
  c.font = (o.size || 5) + 'px ' + FONTS[o.f || 'sk'] + ', monospace';
  c.textBaseline = 'top'; c.textAlign = o.align || 'left';
  if (o.shadow) { c.fillStyle = o.shadow; c.fillText(s, x + (o.sd || 0.5), y + (o.sd || 0.5)); }
  c.fillStyle = o.c || '#ffffff';
  c.fillText(s, x, y);
}
/** Break a string into lines no longer than n characters. */
function wrap(s, n) {
  const out = [];
  for (const para of String(s).split('\n')) {
    if (para.length <= n) { out.push(para); continue; }
    let cur = '';
    for (const w of para.split(' ')) {
      if ((cur + ' ' + w).trim().length > n && cur) { out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
    }
    out.push(cur);
  }
  return out;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (k) => k * k * (3 - 2 * k);
