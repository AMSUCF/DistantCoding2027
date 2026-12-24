/* Shell Game: nested-shell zoom sketch.
   Seven code-drawn scenes at 320x180. Each scene shows the previous one on a
   screen inside it, so pulling the camera back reveals shell after shell.
   Plain canvas, no libraries. Sketch art only: nothing here is final. */
(function () {
  'use strict';

  var BW = 320, BH = 180, N = 7;
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 3x5 bitmap font ---------- */
  var F = {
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
    '.': '000000000000010', ',': '000000000010100', "'": '010010000000000', '"': '101101000000000',
    '!': '010010010000010', '?': '110001010000010', ':': '000010000010000', '-': '000000111000000',
    '/': '001001010100100', '>': '100010001010100', '<': '001010100010001', '_': '000000000000111',
    '[': '110100100100110', ']': '011001001001011', '+': '000010111010000', '=': '000111000111000',
    '*': '101010101000000', '(': '010100100100010', ')': '010001001001010', '#': '101111101111101'
  };

  function R(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }

  function T(g, s, x, y, c, sc) {
    sc = sc || 1; s = String(s).toUpperCase(); g.fillStyle = c;
    var cx = Math.round(x); y = Math.round(y);
    for (var k = 0; k < s.length; k++) {
      var b = F[s[k]];
      if (b) for (var i = 0; i < 15; i++) if (b[i] === '1') g.fillRect(cx + (i % 3) * sc, y + ((i / 3) | 0) * sc, sc, sc);
      cx += 4 * sc;
    }
  }

  function S(g, rows, x, y, pal, sc, flip) {
    sc = sc || 1; x = Math.round(x); y = Math.round(y);
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r];
      for (var c = 0; c < row.length; c++) {
        var ch = row[flip ? row.length - 1 - c : c];
        if (ch === '.') continue;
        g.fillStyle = pal[ch]; g.fillRect(x + c * sc, y + r * sc, sc, sc);
      }
    }
  }

  function line(g, x0, y0, x1, y1, c, gap) {
    var dx = x1 - x0, dy = y1 - y0, n = Math.max(Math.abs(dx), Math.abs(dy)) | 0;
    g.fillStyle = c;
    for (var i = 0; i <= n; i++) {
      if (gap && (i % gap) >= gap / 2) continue;
      g.fillRect(Math.round(x0 + dx * i / n), Math.round(y0 + dy * i / n), 1, 1);
    }
  }

  function ell(g, cx, cy, rx, ry, c) {
    for (var y = -ry; y <= ry; y++) {
      var w = Math.round(rx * Math.sqrt(1 - (y * y) / (ry * ry)));
      R(g, cx - w, cy + y, w * 2, 1, c);
    }
  }

  function tri(g, cx, base, h, c) { for (var i = 0; i < h; i++) R(g, cx - i, base - h + i, i * 2 + 1, 1, c); }

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0; var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- sprites ---------- */
  var PERSON = [
    '..HHHH..', '.HHHHHH.', '.HSSSSH.', '.HSESES.', '..SSSS..', '..JJJJ..', '.JJJJJJ.', '.JJJJJJ.',
    'SJJJJJJS', '.JJJJJJ.', '..PPPP..', '..PPPP..', '..P..P..', '..P..P..', '.OO..OO.'
  ];
  var GHOST = ['..WWW..', '.WWWWW.', 'WWKWKWW', 'WWWWWWW', 'WWWWWWW', 'WWWWWWW', 'W.WW.WW'];
  var ARROW = ['K....', 'KK...', 'KWK..', 'KWWK.', 'KWWWK', 'KWKK.', 'KK...'];
  function pal(hair, jacket) { return { H: hair, S: '#f0c8a0', E: '#1a1a2a', J: jacket, P: '#2c2c48', O: '#15121c' }; }
  var SCHOLAR = pal('#6b4a8a', '#2e7a78');
  var GP = { W: '#f4fbff', K: '#1a2030' };

  function ghost(g, x, y, sc, a) { g.globalAlpha = a; S(g, GHOST, x, y, GP, sc); g.globalAlpha = 1; }

  /* ---------- where each scene shows the one inside it (16:9 rects) ---------- */
  var INNER = [
    null,
    { x: 120, y: 39, w: 80, h: 45 },   // lab: the monitor
    { x: 34, y: 21, w: 144, h: 81 },   // desktop: LAB.EXE window
    { x: 128, y: 58, w: 64, h: 36 },   // battle: the scholar's laptop
    { x: 112, y: 63, w: 96, h: 54 },   // overworld: the encounter tile
    { x: 136, y: 52, w: 48, h: 27 },   // net: one node
    { x: 96, y: 14, w: 128, h: 72 }    // room: the projector screen
  ];

  /* ---------- scene 0: the parser ---------- */
  var P_LINES = [
    ['DISTANT CODING II', 1], ['', 0],
    ['YOU ARE STANDING AT A COMMAND LINE.', 0], ['THERE IS A CORPUS HERE.', 0], ['', 0],
    ['> MAKE A WORD CLOUD', 2], ['I DON\'T KNOW THE WORD "MAKE".', 0], ['', 0],
    ['> PLEASE', 2], ['I DON\'T KNOW THE WORD "PLEASE".', 0], ['', 0],
    ['> IMPORT NLTK', 2], ['SYNTAX ERROR ON LINE 1.', 0], ['*** YOU HAVE DIED ***', 3], ['', 0],
    ['RESTORE?  RESTART?  HIRE A DEVELOPER?', 0]
  ];
  var P_TOTAL = P_LINES.reduce(function (n, l) { return n + l[0].length + 6; }, 0);

  function scene0(g, t) {
    R(g, 0, 0, BW, BH, '#020a04');
    var n = still ? 1e9 : Math.floor((t * 26) % (P_TOTAL + 120));
    var y = 9;
    for (var i = 0; i < P_LINES.length; i++) {
      if (n <= 0) break;
      var s = P_LINES[i][0], k = P_LINES[i][1];
      var col = k === 1 ? '#c8ffd8' : k === 2 ? '#8dffb0' : k === 3 ? ((still || Math.floor(t * 3) % 2) ? '#eaffef' : '#33d063') : '#33d063';
      T(g, s.slice(0, n), 10, y, col);
      if (n < s.length + 6 && Math.floor(t * 4) % 2) R(g, 10 + Math.min(n, s.length) * 4, y, 3, 5, '#8dffb0');
      n -= s.length + 6; y += 9;
    }
    if (n > 0) { T(g, '>', 10, y, '#8dffb0'); if (still || Math.floor(t * 2) % 2) R(g, 18, y, 3, 5, '#8dffb0'); }
    g.fillStyle = 'rgba(0,0,0,.22)';
    for (var yy = 0; yy < BH; yy += 2) g.fillRect(0, yy, BW, 1);
  }

  /* ---------- scene 1: the lab (point and click) ---------- */
  var VERBS = [['OPEN', 'RUN', 'EXPORT'], ['LOOK AT', 'USE', 'CLEAN DATA'], ['PICK UP', 'DEBUG', 'WORD CLOUD']];
  var BOOKS = (function () {
    var r = rng(7), out = [], cols = ['#b5524a', '#4a7fb5', '#c9a24a', '#5aa36b', '#8a5ab5', '#c97a4a'];
    for (var s = 0; s < 2; s++) { var x = 18; while (x < 82) { var w = 3 + (r() * 3 | 0), h = 9 + (r() * 7 | 0); out.push([s, x, w, h, cols[r() * cols.length | 0]]); x += w + 1; } }
    return out;
  })();

  function scene1(g, t, inner) {
    R(g, 0, 0, BW, 104, '#2a1f47');
    for (var x = 4; x < BW; x += 8) R(g, x, 0, 1, 100, '#2f2450');
    R(g, 0, 100, BW, 4, '#1b1430');
    R(g, 0, 104, BW, 28, '#4a3424');
    for (var y = 109; y < 132; y += 6) R(g, 0, y, BW, 1, '#3d2a1c');
    // window and moon
    R(g, 244, 20, 52, 44, '#1b1430'); R(g, 247, 23, 46, 38, '#0d1b3a');
    R(g, 277, 29, 8, 8, '#f4f1c9'); R(g, 277, 29, 1, 1, '#0d1b3a'); R(g, 284, 29, 1, 1, '#0d1b3a'); R(g, 277, 36, 1, 1, '#0d1b3a'); R(g, 284, 36, 1, 1, '#0d1b3a');
    R(g, 254, 30, 1, 1, '#fff'); R(g, 262, 48, 1, 1, '#fff'); R(g, 288, 52, 1, 1, '#fff');
    R(g, 269, 23, 2, 38, '#1b1430'); R(g, 247, 41, 46, 2, '#1b1430');
    // shelves
    R(g, 16, 30, 70, 3, '#6b4a2e'); R(g, 16, 60, 70, 3, '#6b4a2e');
    for (var i = 0; i < BOOKS.length; i++) { var b = BOOKS[i], base = b[0] ? 60 : 30; R(g, b[1], base - b[3], b[2], b[3], b[4]); }
    // poster
    R(g, 96, 10, 36, 13, '#e8d9a8'); T(g, 'EST.1987', 98, 14, '#2a1f47');
    // desk and monitor
    R(g, 100, 92, 120, 6, '#7a5533'); R(g, 104, 98, 4, 24, '#5c3f26'); R(g, 212, 98, 4, 24, '#5c3f26');
    R(g, 114, 34, 92, 56, '#cfc8b0'); R(g, 118, 37, 84, 49, '#16161a'); R(g, 150, 90, 20, 2, '#a8a189');
    var q = INNER[1];
    if (inner) g.drawImage(inner, q.x, q.y, q.w, q.h);
    R(g, 196, 86, 3, 2, (still || Math.floor(t * 2) % 2) ? '#5dff8a' : '#2a6a3a');
    // cast
    S(g, PERSON, 58, 90 + (still ? 0 : Math.round(Math.sin(t * 2) * 0.6)), SCHOLAR, 2);
    ghost(g, 226 + (still ? 0 : Math.sin(t * 1.1) * 4), 66 + (still ? 0 : Math.cos(t * 1.7) * 3), 2, 0.85);
    // verb bar
    R(g, 0, 132, BW, 48, '#120d16'); R(g, 0, 132, BW, 1, '#5b4a8a');
    T(g, 'USE GRANT APPLICATION WITH PROJECT', 8, 136, '#ffcc44');
    var hot = still ? 4 : Math.floor(t / 1.2) % 9;
    for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) T(g, VERBS[r][c], 8 + c * 70, 147 + r * 10, (r * 3 + c) === hot ? '#ffffff' : '#55d6c2');
    var inv = ['TW', 'TR', 'BI', 'VO'];
    for (var k = 0; k < 4; k++) { R(g, 228 + k * 22, 146, 19, 26, '#3a2c5a'); R(g, 229 + k * 22, 147, 17, 24, '#1c1430'); T(g, inv[k], 234 + k * 22, 157, '#e8d9a8'); }
  }

  /* ---------- scene 2: the desktop (chatbot years) ---------- */
  function win(g, x, y, w, h, title, active) {
    R(g, x, y, w, h, '#c0c0c0'); R(g, x, y, w, 1, '#ffffff'); R(g, x, y, 1, h, '#ffffff');
    R(g, x + w - 1, y, 1, h, '#404040'); R(g, x, y + h - 1, w, 1, '#404040');
    R(g, x + 2, y + 2, w - 4, 9, active ? '#000080' : '#7a7a7a'); T(g, title, x + 5, y + 4, '#ffffff');
    R(g, x + w - 10, y + 3, 7, 7, '#c0c0c0'); T(g, 'X', x + w - 8, y + 4, '#000000');
  }
  var REEL = ['SLOP', 'SLOP', 'OK?', 'SLOP', 'ALMOST', 'SLOP'];

  function scene2(g, t, inner) {
    R(g, 0, 0, BW, BH, '#0f7a7a');
    var icons = [['CORPUS', '#e8d9a8'], ['TOOLS', '#9fb4ff'], ['README', '#ffffff'], ['BIN', '#b0b0b0']];
    for (var i = 0; i < 4; i++) { R(g, 6, 10 + i * 28, 14, 11, '#0a4f4f'); R(g, 7, 11 + i * 28, 12, 9, icons[i][1]); T(g, icons[i][0], 2, 24 + i * 28, '#ffffff'); }
    // LAB.EXE
    win(g, 30, 8, 152, 99, 'LAB.EXE', true);
    var q = INNER[2];
    R(g, q.x - 1, q.y - 1, q.w + 2, q.h + 2, '#000000');
    if (inner) g.drawImage(inner, q.x, q.y, q.w, q.h);
    // chat window
    win(g, 190, 22, 124, 128, 'CHATBOT', false);
    R(g, 193, 34, 118, 113, '#ffffff');
    T(g, 'YOU: FIX MY CODE', 196, 37, '#000000'); T(g, 'BOT: CERTAINLY!', 196, 46, '#000080');
    R(g, 196, 54, 112, 19, '#101010'); T(g, 'IMPORT PANDAZ', 199, 57, '#33d063'); T(g, 'DF.WORDCLOUD()', 199, 64, '#33d063');
    T(g, 'YOU: ERROR LINE 1', 196, 77, '#000000');
    var dots = still ? 3 : Math.floor(t * 3) % 4;
    T(g, 'BOT: I APOLOGIZE' + '!!!'.slice(0, dots), 196, 86, '#000080');
    R(g, 196, 94, 112, 19, '#101010'); T(g, 'IMPORT PANDAS', 199, 97, '#33d063'); T(g, 'DF.WORD_CLOUD()', 199, 104, '#33d063');
    T(g, 'PULL TO GENERATE', 196, 119, '#505050');
    for (var k = 0; k < 3; k++) {
      R(g, 196 + k * 38, 127, 36, 15, '#404040'); R(g, 197 + k * 38, 128, 34, 13, '#fff8dc');
      var word = REEL[still ? k : (Math.floor(t * (1.6 + k * 0.7)) + k * 2) % REEL.length];
      T(g, word, 197 + k * 38 + Math.floor((34 - (word.length * 4 - 1)) / 2), 132, word === 'SLOP' ? '#a03020' : '#205020');
    }
    // boxed edutainment
    R(g, 40, 114, 22, 28, '#5a2d0c'); R(g, 42, 116, 18, 24, '#7a431a');
    R(g, 46, 120, 10, 7, '#2e8b3d'); R(g, 48, 118, 6, 3, '#3fae52'); R(g, 49, 127, 4, 6, '#9fd08a'); R(g, 44, 124, 14, 4, '#4a2408');
    T(g, 'CHOCO-BROC', 31, 146, '#ffffff'); T(g, 'THE FUN WAY TO LEARN', 2, 154, '#bfeaea');
    // the human clipboard, carrying code one way and errors the other
    var ph = still ? 0.3 : (Math.sin(t * 1.3) + 1) / 2, going = still ? true : Math.cos(t * 1.3) > 0;
    var mx = 96 + ph * 78, my = 118 + (still ? 0 : Math.abs(Math.sin(t * 5.2)) * -2);
    R(g, mx + 5, my + 6, 16, 9, '#101010'); R(g, mx + 7, my + 8, 9, 1, going ? '#33d063' : '#ff6b5a'); R(g, mx + 7, my + 11, 12, 1, going ? '#33d063' : '#ff6b5a');
    S(g, ARROW, mx, my, { K: '#000000', W: '#ffffff' });
    T(g, going ? 'CODE' : 'ERROR', mx + 2, my + 17, '#ffffff');
    // taskbar
    R(g, 0, 166, BW, 14, '#c0c0c0'); R(g, 0, 166, BW, 1, '#ffffff');
    R(g, 2, 168, 28, 10, '#d8d8d8'); R(g, 2, 177, 28, 1, '#404040'); R(g, 29, 168, 1, 10, '#404040'); T(g, 'START', 6, 171, '#000000');
    R(g, 34, 168, 40, 10, '#a8a8a8'); T(g, 'LAB.EXE', 38, 171, '#000000');
    R(g, 78, 168, 40, 10, '#d8d8d8'); T(g, 'CHATBOT', 82, 171, '#000000');
    R(g, 286, 168, 32, 10, '#b0b0b0'); T(g, '11:59', 292, 171, '#000000');
  }

  /* ---------- scene 3: the battle (the agent) ---------- */
  function jwin(g, x, y, w, h) {
    R(g, x, y, w, h, '#0c1c6e'); R(g, x, y, w, Math.floor(h / 2), '#1838a8');
    R(g, x, y, w, 1, '#ffffff'); R(g, x, y + h - 1, w, 1, '#ffffff'); R(g, x, y, 1, h, '#ffffff'); R(g, x + w - 1, y, 1, h, '#ffffff');
  }
  var PARTY = [['READ', '#4fd1c5'], ['WRITE', '#f6ad55'], ['BASH', '#fc8181'], ['SEARCH', '#b794f4']];
  var MSGS = [
    'A WILD FOLDER OF UNLABELED SCREENSHOTS APPEARS!',
    'READ USES LOOK. IT IS A BUTTERFLY.',
    'WRITE USES RENAME. 8 FILES CHANGED.',
    'BASH USES GIT COMMIT. THE GAME IS SAVED.',
    'SEARCH USES FIELD GUIDE. PROBABLY RIGHT.'
  ];
  var SKY = ['#151038', '#1c1648', '#281d5a', '#3a2468', '#562c70', '#7a3a6e'];

  function scene3(g, t, inner) {
    for (var i = 0; i < 6; i++) R(g, 0, i * 14, BW, 14, SKY[i]);
    R(g, 40, 10, 1, 1, '#fff'); R(g, 120, 22, 1, 1, '#fff'); R(g, 210, 8, 1, 1, '#fff'); R(g, 290, 30, 1, 1, '#fff'); R(g, 76, 34, 1, 1, '#fff');
    tri(g, 60, 84, 34, '#241a3f'); tri(g, 130, 84, 22, '#2b1f4a'); tri(g, 230, 84, 40, '#241a3f'); tri(g, 290, 84, 26, '#2b1f4a');
    R(g, 0, 84, BW, 40, '#22382e'); for (var y = 88; y < 124; y += 6) R(g, 0, y, BW, 1, '#2b4638');
    var turn = still ? 1 : Math.floor(t / 0.8), act = turn % 4;
    jwin(g, 6, 4, 308, 15); T(g, MSGS[still ? 0 : Math.floor(t / 2.4) % MSGS.length], 12, 9, '#ffffff');
    // the enemy: a folder of unlabeled screenshots
    var by = still ? 0 : Math.round(Math.sin(t * 2) * 1.5);
    var th = ['#f2b5c4', '#b5d8f2', '#c9f2b5', '#f2e3b5'];
    for (var k = 0; k < 4; k++) { R(g, 32 + k * 13, 44 + by + (k % 2) * 2, 10, 14, th[k]); T(g, '?', 35 + k * 13, 47 + by + (k % 2) * 2, '#5a4a2a'); }
    R(g, 26, 50 + by, 24, 7, '#b8923e'); R(g, 26, 56 + by, 60, 40, '#caa24a'); R(g, 26, 60 + by, 60, 36, '#e0bb62');
    R(g, 42, 72 + by, 5, 5, '#3a2a10'); R(g, 64, 72 + by, 5, 5, '#3a2a10'); R(g, 40, 69 + by, 8, 1, '#3a2a10'); R(g, 63, 69 + by, 8, 1, '#3a2a10'); R(g, 48, 85 + by, 16, 2, '#3a2a10');
    // laptop on a pedestal, with the desktop still running on it
    R(g, 124, 54, 72, 44, '#1c1c24'); R(g, 118, 98, 84, 4, '#3a3a48'); R(g, 150, 102, 20, 20, '#4a4a5a'); R(g, 146, 120, 28, 3, '#3a3a48');
    var q = INNER[3];
    if (inner) g.drawImage(inner, q.x, q.y, q.w, q.h);
    // the scholar steps back; the party of tools acts in a loop
    S(g, PERSON, 202, 92, SCHOLAR, 2, true);
    ghost(g, 222, 74 + (still ? 0 : Math.sin(t * 1.5) * 2), 1, 0.9);
    for (var m = 0; m < 4; m++) {
      var px = 250 + (m % 2) * 20 - (m === act && !still ? 12 : 0), py = 34 + m * 17;
      S(g, PERSON, px, py, pal('#2a2a3a', PARTY[m][1]), 1, true);
      if (m === act && !still) line(g, px - 2, py + 7, 88, 74 + by, PARTY[m][1], 4);
    }
    jwin(g, 6, 128, 92, 48);
    var menu = ['PLAN', 'APPROVE', 'INTERRUPT', 'REWIND'];
    for (var n = 0; n < 4; n++) T(g, menu[n], 22, 134 + n * 10, n === 1 ? '#ffd866' : '#ffffff');
    if (still || Math.floor(t * 3) % 2) T(g, '>', 13, 144, '#ffd866');
    jwin(g, 104, 128, 210, 48);
    for (var p = 0; p < 4; p++) {
      T(g, PARTY[p][0], 110, 134 + p * 10, p === act ? '#ffd866' : '#ffffff');
      R(g, 140, 134 + p * 10, 72, 5, '#0a154a');
      R(g, 140, 134 + p * 10, 72 * (0.55 + 0.4 * Math.sin((still ? 2 : t * 0.7) + p)), 5, PARTY[p][1]);
    }
    T(g, 'TOOLS IN A LOOP', 222, 134, '#ffd866'); T(g, 'TURN ' + (1 + turn % 99), 222, 144, '#ffffff'); T(g, 'YOU: WATCHING', 222, 154, '#9fb4ff');
    T(g, 'TYPED: 0', 222, 164, '#9fb4ff');
  }

  /* ---------- scene 4: the overworld (the guild) ---------- */
  var ISLES = [[48, 38, 'ZOTERO'], [272, 38, 'HUGGING FACE'], [46, 146, 'GITHUB'], [274, 148, 'LOCAL MODEL']];
  var ROAD = ['BRAINSTORM', 'SPEC', 'PLAN', 'SUBAGENTS', 'REVIEW', 'FINALIZE'];
  var WAVES = (function () { var r = rng(11), o = []; for (var i = 0; i < 46; i++) o.push([r() * 316 | 0, 12 + (r() * 164 | 0)]); return o; })();

  function scene4(g, t, inner) {
    R(g, 0, 0, BW, BH, '#1b4b82');
    for (var i = 0; i < WAVES.length; i++) R(g, WAVES[i][0] + (still ? 0 : (Math.floor(t * 2 + i) % 2)), WAVES[i][1], 4, 1, '#2f6aa8');
    // bridges are MCP connections
    for (var b = 0; b < 4; b++) {
      var ix = ISLES[b][0], iy = ISLES[b][1], tx = ix < 160 ? 104 : 216, ty = iy < 90 ? 66 : 116;
      line(g, ix, iy, tx, ty, '#a8763a'); line(g, ix, iy + 1, tx, ty + 1, '#6e4a22');
      T(g, 'MCP', (ix + tx) / 2 - 6, (iy + ty) / 2 + (b === 1 ? 3 : -8), '#ffe9a8');   // b=1 sits under its bridge, clear of the island label
    }
    ell(g, 160, 92, 78, 50, '#d8c17a'); ell(g, 160, 91, 73, 45, '#3f8f4a'); ell(g, 122, 104, 20, 10, '#357d40'); ell(g, 204, 78, 16, 8, '#357d40');
    for (var k = 0; k < 4; k++) {
      var cx = ISLES[k][0], cy = ISLES[k][1];
      ell(g, cx, cy, 36, 19, '#d8c17a'); ell(g, cx, cy - 1, 32, 15, '#3f8f4a');
      if (k === 3) {
        for (var h = 0; h < 3; h++) { R(g, cx - 16 + h * 11, cy - 6, 8, 7, '#8a5a3a'); tri(g, cx - 12 + h * 11, cy - 6, 4, '#c0503a'); R(g, cx - 13 + h * 11, cy - 3, 2, 2, (still || Math.floor(t * 2 + h) % 3) ? '#ffe27a' : '#b98a2a'); }
      } else {
        R(g, cx - 5, cy - 9, 10, 10, '#c9c9d9'); R(g, cx - 3, cy - 5, 2, 3, '#44446a'); R(g, cx + 1, cy - 5, 2, 3, '#44446a'); tri(g, cx, cy - 9, 5, '#6a5acd');
      }
      var name = ISLES[k][2], lx = cx - (name.length * 2), ly = cy + 6;
      T(g, name, lx + 1, ly + 1, '#0b1830'); T(g, name, lx, ly, '#ffffff');
    }
    // skill towers at the corners of the main island
    var tw = [[98, 54], [216, 54], [98, 110], [216, 110]];
    for (var w = 0; w < 4; w++) { var X = tw[w][0], Y = tw[w][1]; R(g, X, Y, 6, 12, '#b9b9c9'); R(g, X - 1, Y, 8, 2, '#8a8a9a'); R(g, X + 2, Y + 7, 2, 5, '#44446a'); R(g, X + 3, Y - 7, 1, 7, '#e8e8e8'); R(g, X + 4, Y - 7, 4, 3, w % 2 ? '#ffd866' : '#ff7a90'); }
    T(g, 'SKILL', 86, 124, '#0b1830'); T(g, 'SKILL', 85, 123, '#ffffff');
    // the encounter in progress
    var q = INNER[4];
    R(g, q.x - 2, q.y - 2, q.w + 4, q.h + 4, '#f0d060'); R(g, q.x - 1, q.y - 1, q.w + 2, q.h + 2, '#3a2a10');
    if (inner) g.drawImage(inner, q.x, q.y, q.w, q.h);
    // subagents going out and reporting back
    for (var s = 0; s < 4; s++) {
      var sx = ISLES[s][0], sy = ISLES[s][1], ex = sx < 160 ? 104 : 216, ey = sy < 90 ? 66 : 116;
      var p = still ? 0.4 + s * 0.12 : (Math.sin(t * 0.8 + s * 1.7) + 1) / 2;
      var ux = sx + (ex - sx) * p, uy = sy + (ey - sy) * p;
      R(g, ux - 1, uy - 3, 3, 3, '#ffffff'); R(g, ux, uy - 6, 1, 3, '#ffffff'); R(g, ux + 1, uy - 6, 2, 2, '#ff7a90');
    }
    // the superpowers road, as signposts
    R(g, 44, 1, 232, 9, '#0b1830');
    var hot = still ? 2 : Math.floor(t / 1.5) % 6, x = 48;
    for (var r = 0; r < 6; r++) {
      T(g, ROAD[r], x, 3, r === hot ? '#ffd866' : (r < hot ? '#7fe0a0' : '#8fa6c8')); x += ROAD[r].length * 4;
      if (r < 5) { T(g, '>', x + 4, 3, '#4a6a9a'); x += 12; }
    }
  }

  /* ---------- scene 5: the net ---------- */
  var NODES = (function () {
    var r = rng(29), o = [];
    while (o.length < 30) {
      var x = 8 + (r() * 304 | 0), y = 8 + (r() * 108 | 0);
      if (x > 122 && x < 198 && y > 40 && y < 92) continue;
      o.push([x, y]);
    }
    return o;
  })();
  var EDGES = (function () {
    var o = [];
    NODES.forEach(function (a, i) {
      var d = NODES.map(function (b, j) { return [j, (a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1])]; })
        .filter(function (e) { return e[0] !== i; }).sort(function (p, q) { return p[1] - q[1]; });
      o.push([i, d[0][0]]); o.push([i, d[1][0]]);
    });
    return o;
  })();
  var RAIN = (function () { var r = rng(5), o = []; for (var x = 5; x < BW; x += 13) o.push([x, 14 + r() * 22, r() * 140]); return o; })();
  var UNSEEN = [['LABOR', 18, 22], ['TRAINING DATA', 232, 18], ['ERRORS', 36, 100], ['COST', 268, 96], ['WHO IS ACCOUNTABLE?', 122, 104]];
  var GLY = '01+=*';

  function scene5(g, t, inner) {
    R(g, 0, 0, BW, BH, '#040908');
    for (var k = 1; k <= 6; k++) R(g, 0, 124 + Math.round(k * k * 1.45), BW, 1, '#0b2f2a');
    for (var j = -6; j <= 6; j++) line(g, 160 + j * 6, 124, 160 + j * 62, 180, '#0b2f2a');
    R(g, 0, 124, BW, 1, '#11463e');
    for (var c = 0; c < RAIN.length; c++) {
      var hy = still ? RAIN[c][2] % 110 : (t * RAIN[c][1] + RAIN[c][2]) % 140 - 12;
      for (var m = 0; m < 5; m++) {
        var yy = hy - m * 7; if (yy < 2 || yy > 116) continue;
        T(g, GLY[(c * 3 + m + (still ? 0 : Math.floor(t * 3))) % GLY.length], RAIN[c][0], yy, m === 0 ? '#3fae9a' : '#103a34');
      }
    }
    for (var e = 0; e < EDGES.length; e++) {
      var a = NODES[EDGES[e][0]], b = NODES[EDGES[e][1]];
      line(g, a[0], a[1], b[0], b[1], '#0f4038');
      if (!still) { var p = (t * 0.45 + e * 0.37) % 1; R(g, a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p, 1, 1, '#9ffbe8'); }
    }
    var q = INNER[5], near = [3, 9, 14, 21];
    for (var n2 = 0; n2 < near.length; n2++) line(g, q.x + q.w / 2, q.y + q.h / 2, NODES[near[n2]][0], NODES[near[n2]][1], '#165a4f');
    for (var n = 0; n < NODES.length; n++) R(g, NODES[n][0] - 1, NODES[n][1] - 1, 3, 3, '#2dd4bf');
    for (var u = 0; u < UNSEEN.length; u++) {
      var lit = still ? u === 4 : (Math.floor(t / 1.8) % UNSEEN.length) === u;
      T(g, UNSEEN[u][0], UNSEEN[u][1], UNSEEN[u][2], lit ? '#57b8a8' : '#184a42');
    }
    g.fillStyle = 'rgba(45,212,191,.3)'; g.fillRect(q.x - 3, q.y - 3, q.w + 6, q.h + 6);
    R(g, q.x - 2, q.y - 2, q.w + 4, q.h + 4, '#2dd4bf'); R(g, q.x - 1, q.y - 1, q.w + 2, q.h + 2, '#040908');
    if (inner) g.drawImage(inner, q.x, q.y, q.w, q.h);
    T(g, 'THE NET IS VAST AND INFINITE', 104, 168, '#8ff5e1');
  }

  /* ---------- scene 6: the room you are sitting in ---------- */
  var CROWD = (function () {
    var r = rng(41), o = [], hair = ['#2a1a12', '#5a3a1a', '#c9a24a', '#8a8a8a', '#1a1a1a', '#7a2a1a', '#d8d8d8'], shirt = ['#3a4a6a', '#6a3a4a', '#3a6a4a', '#5a5a5a', '#7a5a2a', '#4a3a6a'];
    [[126, 10, 18], [144, 11, 6], [162, 12, 14]].forEach(function (row, ri) {
      for (var i = 0; i < row[1]; i++) o.push([row[2] + i * (300 / row[1]) + (r() * 4 | 0), row[0], hair[r() * hair.length | 0], shirt[r() * shirt.length | 0], ri]);
    });
    return o;
  })();

  function scene6(g, t, inner) {
    R(g, 0, 0, BW, 112, '#2c2437'); for (var x = 0; x < BW; x += 40) R(g, x, 0, 1, 96, '#332a40');
    R(g, 0, 96, BW, 16, '#231c2c'); R(g, 0, 96, BW, 1, '#3d3350');
    T(g, 'MLA 2027', 144, 3, '#bfa76a');
    // projector screen
    var q = INNER[6];
    R(g, q.x - 4, q.y - 4, q.w + 8, q.h + 8, '#ece8dc'); R(g, q.x - 1, q.y - 1, q.w + 2, q.h + 2, '#111111');
    if (inner) g.drawImage(inner, q.x, q.y, q.w, q.h);
    // the talk clock
    var left = still ? 180 : 900 - Math.floor(t * 12) % 900, mm = (left / 60) | 0, ss = left % 60;
    R(g, 18, 16, 48, 13, '#0d0d0d'); T(g, 'TIME ' + (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss, 22, 20, '#ff5a4f');
    // easel
    line(g, 30, 78, 22, 104, '#6b4a2e'); line(g, 66, 78, 74, 104, '#6b4a2e');
    R(g, 18, 42, 60, 36, '#efe9d6'); R(g, 18, 42, 60, 2, '#cfc7ae');
    T(g, 'DISTANT', 21, 48, '#2c2437', 2); T(g, 'CODING II', 30, 64, '#8a3a3a');
    // two presenters and a podium
    S(g, PERSON, 236, 70, SCHOLAR, 2);
    S(g, PERSON, 282, 70, pal('#3a2a1a', '#8a3a3a'), 2, true);
    R(g, 254, 80, 24, 26, '#5b3a24'); R(g, 252, 78, 28, 3, '#74502f'); R(g, 262, 74, 9, 5, '#1c1c24');
    // hotel carpet
    R(g, 0, 112, BW, 68, '#5a1f3a');
    for (var y = 116, row = 0; y < 180; y += 10, row++) for (var cx = (row % 2) * 8; cx < BW; cx += 16) { R(g, cx + 2, y, 3, 1, '#c7922e'); R(g, cx + 1, y + 1, 5, 1, '#c7922e'); R(g, cx + 2, y + 2, 3, 1, '#c7922e'); R(g, cx + 9, y + 5, 2, 2, '#1f6f6f'); }
    // the audience, from behind. A few hands, then all of them.
    var cyc = still ? 3 : t % 14;
    for (var i = 0; i < CROWD.length; i++) {
      var c = CROWD[i], up = cyc < 7 ? (i % 5 === 2) : (cyc - 7 > (i % 9) * 0.12);
      if (up) { R(g, c[0] + 8, c[1] - 7, 2, 10, '#f0c8a0'); R(g, c[0] + 7, c[1] - 9, 4, 3, '#f0c8a0'); }
      R(g, c[0] - 3, c[1] + 7, 14, 12, c[3]); R(g, c[0], c[1], 8, 8, c[2]);
    }
  }

  var SCENES = [scene0, scene1, scene2, scene3, scene4, scene5, scene6];

  /* ---------- captions ---------- */
  var SHELLS = [
    { name: 'The Parser', tag: 'SHELL 1 // TEXT ADVENTURE // DISTANCE 0', verb: 'TYPE', cam: 'Inside the text', hides: 'Syntax',
      line: 'A parser that knows about forty words, and none of them are yours. This is where programming lived for decades.' },
    { name: 'The Toolbox', tag: 'SHELL 2 // POINT AND CLICK // DISTANCE 1', verb: 'CLICK', cam: 'Across the desk', hides: 'Whoever made the tool',
      line: 'The parser was running on a monitor in a computer lab. Here you can do anything the verb bar thought of.' },
    { name: 'The Chatbot', tag: 'SHELL 3 // EDUTAINMENT ON A 90S DESKTOP // DISTANCE 2', verb: 'PASTE', cam: 'The whole screen', hides: 'Nowhere. The shells are empty',
      line: 'The lab was a window on a desktop. A cursor carries code one way and errors the other. There is a loop, and you are it.' },
    { name: 'The Agent', tag: 'SHELL 4 // 16-BIT BATTLE // DISTANCE 3', verb: 'APPROVE', cam: 'Above the party', hides: 'The plan',
      line: 'The desktop was a laptop on a pedestal. The tools take their own turns now, and your menu has four words on it.' },
    { name: 'The Guild', tag: 'SHELL 5 // OVERWORLD MAP // DISTANCE 4', verb: 'ORCHESTRATE', cam: 'The map', hides: 'The context you wrote',
      line: 'The battle was one tile. Bridges are connections, towers are skills, and scouts go out and report back.' },
    { name: 'The Net', tag: 'SHELL 6 // THE HUSH // DISTANCE 5', verb: 'ZOOM', cam: 'Orbit', hides: 'Judgment about evidence',
      line: 'The map was one node. From here you cannot see the code, the labor, the data or the errors. The effects stop.' },
    { name: 'The Room', tag: 'SHELL 7 // WHERE YOU ARE SITTING // DISTANCE 6', verb: 'READ', cam: 'Behind the back row', hides: 'You',
      line: 'The net was on a projector at a conference. A few hands are up, then all of them.' }
  ];

  /* ---------- camera and loop ---------- */
  var cv, ctx, bufs = [], z = 2, target = 2, speed = 1.1, tour = null, t0 = 0, last = 0, shown = -1, visible = true, raf = 0;
  var els = {};

  function viewRect(k, u) {            // camera rect in scene k coords; u=0 is tight on the inner screen, u=1 is the whole scene
    var q = INNER[k], w = q.w * Math.pow(BW / q.w, u), f = (w - q.w) / (BW - q.w);
    return { x: q.x * (1 - f), y: q.y * (1 - f), w: w, h: w * BH / BW };
  }

  function render(now) {
    var t = still ? 9 : Math.max(0, (now - t0) / 1000);   // a frame can be stamped before t0
    var top = Math.min(N - 1, Math.ceil(z - 1e-6));
    for (var i = 0; i <= top; i++) SCENES[i](bufs[i].g, t, i ? bufs[i - 1].c : null);
    var W = cv.width, H = cv.height;
    ctx.imageSmoothingEnabled = false;
    if (top === 0 || z <= 0) { ctx.drawImage(bufs[0].c, 0, 0, W, H); return; }
    var u = z - (top - 1), v = viewRect(top, u), sc = W / v.w, q = INNER[top];
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(bufs[top].c, -v.x * sc, -v.y * sc, BW * sc, BH * sc);
    ctx.drawImage(bufs[top - 1].c, (q.x - v.x) * sc, (q.y - v.y) * sc, q.w * sc, q.h * sc);   // keep the inner shell crisp
  }

  function caption() {
    var k = Math.max(0, Math.min(N - 1, Math.round(z)));
    if (k === shown) return; shown = k;
    var s = SHELLS[k];
    els.tag.textContent = '[ ' + s.tag + ' ]'; els.name.textContent = s.name; els.line.textContent = s.line;
    els.verb.textContent = s.verb; els.cam.textContent = s.cam; els.hides.textContent = s.hides;
    els.dive.disabled = k === 0 && target <= 0; els.pull.disabled = k === N - 1 && target >= N - 1;
  }

  function frame(now) {
    raf = 0;
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (tour && Math.abs(z - target) < 0.001) {
      tour.wait -= dt;
      if (tour.wait <= 0) {
        tour.i++;
        if (tour.i >= tour.stops.length) { tour = null; speed = 1.1; els.tour.textContent = 'Play the whole pull-back'; }
        else { target = tour.stops[tour.i]; speed = tour.i === tour.stops.length - 1 ? 2.2 : 0.75; tour.wait = 0.9; }
      }
    }
    if (z !== target) {
      var d = target - z, step = speed * dt;
      z = Math.abs(d) <= step || still ? target : z + Math.sign(d) * step;
      els.range.value = z.toFixed(2);
    }
    caption(); render(now);
    if (visible && (!still || z !== target || tour)) raf = requestAnimationFrame(frame);
  }
  function kick() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  function go(to) { tour = null; speed = 1.1; target = Math.max(0, Math.min(N - 1, to)); els.tour.textContent = 'Play the whole pull-back'; kick(); }

  function start(saved) {
    cv = document.getElementById('shell-canvas'); if (!cv) return;
    ctx = cv.getContext('2d');
    for (var i = 0; i < N; i++) { var c = document.createElement('canvas'); c.width = BW; c.height = BH; var g = c.getContext('2d'); g.imageSmoothingEnabled = false; bufs.push({ c: c, g: g }); }
    ['tag', 'name', 'line', 'verb', 'cam', 'hides', 'dive', 'pull', 'tour', 'range'].forEach(function (id) { els[id] = document.getElementById('shell-' + id); });
    if (saved && typeof saved.z === 'number') z = target = Math.max(0, Math.min(N - 1, saved.z));
    els.range.value = z;
    els.range.addEventListener('input', function () { tour = null; z = target = parseFloat(els.range.value); kick(); });
    els.pull.addEventListener('click', function () { go(Math.floor(target + 1e-6) + 1); });
    els.dive.addEventListener('click', function () { go(Math.ceil(target - 1e-6) - 1); });
    els.tour.addEventListener('click', function () {
      if (tour) { go(Math.round(z)); return; }
      z = target = 0; speed = 0.75; tour = { stops: [0, 1, 2, 3, 4, 5, 6, 0], i: 0, wait: 0.9 }; els.tour.textContent = 'Stop'; kick();
    });
    var stage = document.getElementById('shell-stage');
    stage.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); go(Math.floor(target + 1e-6) + 1); }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); go(Math.ceil(target - 1e-6) - 1); }
    });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) kick(); }).observe(cv);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) kick(); });
    t0 = performance.now(); kick();
  }

  var hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(function () { return { z: Math.round(target) }; });
  function boot(d) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { start(d); }); else start(d); }
  if (hot && hot.ready) hot.ready(boot); else boot((hot && hot.data) || {});
})();
