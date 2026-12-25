/* cast.js: who is in the game, and what they look like.

   The two leads are stand-ins for the presenters. SALTER follows the avatar
   Anastasia already uses in other projects: short blond quiff with darker
   streaks, round glasses, loud purple button-up, jeans, white sneakers. The
   print is our own drawing. MURRAY follows a reference photo: clean-shaven,
   short dark tousled hair, thin wire glasses, a big smile and a white shirt with
   a winter print (ours again: trees, sleds, snow on a traffic cone). Jeans, shoes
   and height were not in the photo and are guesses. Change either here,
   or in the game's WARDROBE screen, which prints the lines to paste back.
   Everyone else is a fictional composite named by role. Nobody here is a
   portrait of a real colleague or student.

   hair.style: short, crop, bob, long, bun, curly, locs, afro, braid, buzz, bald, wavy, ponytail, undercut, quiff, tousled
   top.type:   blazer, cardigan, tee, hoodie, polo, shirt, dress, vest, windbreaker, hawaiian (print: 'luggage' for the one with suitcases), printed (print: 'winter' for the snowy one)
   legs.type:  pants, jeans, skirt, shorts        extras: lanyard, tote, backpack, scarf, earrings, watch, headphones */
'use strict';
SSM.CAST = {
  salter: { name: 'ANASTASIA SALTER', short: 'SALTER', color: '#4cc9c4', lead: true, tagline: 'Digital humanist. Assigns games as homework.',
    skin: '#f0c9ae', hair: { style: 'quiff', color: '#ebc287', streak: '#b08352' }, top: { type: 'printed', color: '#7d3fb8', trim: '#ffd23f' }, legs: { type: 'jeans', color: '#355b8c' }, shoes: '#ffffff', glasses: '#7a5532', height: 1.7, build: 1, extras: ['watch'] },
  murray: { name: 'JOHN MURRAY', short: 'MURRAY', color: '#ffb24d', lead: true, tagline: 'Has read some of the code. Was graded on Java, on paper.',
    skin: '#efc0a2', hair: { style: 'tousled', color: '#604735', streak: '#a07c5a' }, beard: null, top: { type: 'printed', print: 'winter', collar: 'print', color: '#f8faf9', trim: '#c9d2d8' }, legs: { type: 'jeans', color: '#2b3a58' }, shoes: '#5a3b26', glasses: '#a9adb4', height: 1.8, build: 1.15, extras: ['watch'] },
  victorianist: { name: 'THE VICTORIANIST', short: 'THE VICTORIANIST', color: '#d7b8ff', role: 'back seat. Carries the REFUSE stamp.',
    skin: '#c98f6b', hair: { style: 'bun', color: '#cfccc8', streak: '#f4f2ec' }, top: { type: 'cardigan', color: '#5b2f55', shirt: '#fff4dc' }, legs: { type: 'skirt', color: '#2b2233' }, shoes: '#2b2233', glasses: '#c9a24b', height: 1.63, build: 0.98, extras: ['scarf', 'earrings'], hold: 'stamp' },
  senior: { name: 'THE CS SENIOR', short: 'THE CS SENIOR', color: '#8fe38a', role: 'graduates in May. Was told to learn to code.',
    skin: '#8d5a3c', hair: { style: 'curly', color: '#2a1d18', streak: '#4a3226' }, top: { type: 'hoodie', color: '#ff7a1a' }, legs: { type: 'jeans', color: '#33415f' }, shoes: '#ffffff', height: 1.74, build: 0.94, extras: ['headphones', 'backpack'] },
  labor: { name: 'THE LABOR HISTORIAN', color: '#ff8a6b', role: 'has seen this one before', skin: '#dba784', hair: { style: 'crop', color: '#8b8681', streak: '#c9c5bd' }, beard: '#98938d', top: { type: 'shirt', color: '#3d5a80', shirt: '#fff' }, legs: { type: 'pants', color: '#6b5b45' }, shoes: '#3a2a1d', glasses: '#333', height: 1.77, build: 1.15, extras: ['tote'] },
  poet: { name: 'THE POET', color: '#ff8fb1', role: 'will not be summarized', skin: '#f2d3bf', hair: { style: 'long', color: '#a8402a', streak: '#cf6a3c' }, top: { type: 'dress', color: '#1f2a44' }, legs: { type: 'skirt', color: '#1f2a44' }, shoes: '#111', height: 1.69, build: 0.92, extras: ['scarf', 'earrings'] },
  comp: { name: 'THE COMP DIRECTOR', color: '#ffd23f', role: 'ninety sections, forty instructors', skin: '#70452e', hair: { style: 'locs', color: '#2a1d19', streak: '#4a2f22' }, top: { type: 'blazer', color: '#c94f2e', shirt: '#fff4dc' }, legs: { type: 'pants', color: '#2b2b36' }, shoes: '#5a3b26', glasses: '#c94f2e', height: 1.72, build: 1.08, extras: ['lanyard'], hold: 'clipboard' },
  chair: { name: 'THE CHAIR', color: '#9aa4ad', role: 'has received a mandate', glasses: '#5b4636', skin: '#e6b893', hair: { style: 'bald', color: '#908f8c', streak: '#d2d0ca' }, top: { type: 'blazer', color: '#454a59', shirt: '#dfe7ee' }, legs: { type: 'pants', color: '#454a59' }, shoes: '#222', height: 1.75, build: 1.2, extras: ['watch', 'lanyard'], hold: 'phone' },
  adjunct: { name: 'THE ADJUNCT', color: '#7fd0ff', role: 'three campuses, one car', skin: '#b97a56', hair: { style: 'ponytail', color: '#3a241a', streak: '#6b452c' }, top: { type: 'polo', color: '#2f7d4f' }, legs: { type: 'pants', color: '#8a7a5c' }, shoes: '#3a3a3a', height: 1.66, build: 1, extras: ['tote', 'backpack'], hold: 'coffee' },
  librarian: { name: 'THE LIBRARIAN', color: '#b6d94c', role: 'asked where it got that', skin: '#e8c4a4', hair: { style: 'bob', color: '#262733', streak: '#3d4152' }, top: { type: 'cardigan', color: '#d9a441', shirt: '#2b3a55' }, legs: { type: 'pants', color: '#2b3a55' }, shoes: '#7a2f2f', glasses: '#7a2f2f', height: 1.61, build: 0.97, extras: ['lanyard', 'watch'], hold: 'book' },
  toolmaker: { name: 'THE TOOLMAKER', color: '#ffb24d', role: 'built it in 2009. The grant ended in 2012.', skin: '#d39a72', hair: { style: 'undercut', color: '#a4a8ae', streak: '#dfe1e2' }, beard: '#9a9ea5', top: { type: 'vest', color: '#5a4632', shirt: '#9fb08a' }, legs: { type: 'jeans', color: '#3a4a66' }, shoes: '#6b4a2f', height: 1.79, build: 1.12, extras: ['watch'] },
  evangelist: { name: 'THE EVANGELIST', color: '#4cc9c4', role: 'circles back', skin: '#f3cdb0', hair: { style: 'short', color: '#dba945', streak: '#f3d48a' }, top: { type: 'vest', color: '#16a3b0', shirt: '#ffffff' }, legs: { type: 'pants', color: '#1d3557' }, shoes: '#ffffff', height: 1.82, build: 0.98, extras: ['lanyard', 'watch', 'headphones'], hold: 'phone' },
  firstyear: { name: 'THE FIRST-YEAR', color: '#8fe38a', role: 'first in the family', skin: '#a56a48', hair: { style: 'braid', color: '#271a16', streak: '#432c22' }, top: { type: 'tee', color: '#ffd23f' }, legs: { type: 'shorts', color: '#4b6a9b' }, shoes: '#ff8fb1', height: 1.62, build: 0.93, extras: ['backpack', 'earrings'] },
  grad: { name: 'THE GRAD STUDENT', color: '#c4b5fd', role: 'learned Python over one terrible summer', skin: '#f0cdb4', hair: { style: 'bun', color: '#6a4530', streak: '#94664a' }, top: { type: 'cardigan', color: '#6d7a45', shirt: '#17172a' }, legs: { type: 'jeans', color: '#22283a' }, shoes: '#2f7d4f', glasses: '#17172a', height: 1.68, build: 0.95, extras: ['tote'], hold: 'laptop' },
  driver: { name: 'THE REVIEWER OF CODE', color: '#7fd0ff', role: 'used to write it', skin: '#7b4b33', hair: { style: 'buzz', color: '#211916' }, beard: '#211916', top: { type: 'hawaiian', color: '#1a8aa5' }, legs: { type: 'shorts', color: '#c9b48a' }, shoes: '#8a5a3a', height: 1.83, build: 1.18, extras: ['watch'] },
  quiet: { name: 'THE QUIET ONE', color: '#b9c0d0', role: 'uses it for everything. Has told no one.', skin: '#edc6a3', hair: { style: 'short', color: '#262630', streak: '#3c3e4c' }, top: { type: 'hoodie', color: '#5d6478' }, legs: { type: 'pants', color: '#33363f' }, shoes: '#dcdcdc', height: 1.7, build: 0.92, extras: ['backpack'], hold: 'phone' },
  hustler: { name: 'THE HOUSE', color: '#ff6a13', role: 'runs the cones', skin: '#e2ae88', hair: { style: 'wavy', color: '#2a211d', streak: '#4a382c' }, top: { type: 'hawaiian', print: 'luggage', color: '#ff5d5d' }, legs: { type: 'pants', color: '#fff4dc' }, shoes: '#fff4dc', glasses: '#17172a', hat: 'straw', height: 1.78, build: 1, extras: ['watch'] },
  r2: { name: 'REVIEWER 2', color: '#e23d3d', role: 'major revisions', skin: '#8d8f96', hair: { style: 'bald', color: '#222' }, top: { type: 'windbreaker', color: '#17172a' }, legs: { type: 'pants', color: '#17172a' }, shoes: '#111', glasses: '#000', hat: 'cap', height: 1.88, build: 1.2, extras: [], hold: 'clipboard' }
};
/* Wardrobe choices made in the menu are kept in this browser only. */
(() => { const w = SSM.store.get('wardrobe', null); if (w) for (const k of ['salter', 'murray']) if (w[k]) Object.assign(SSM.CAST[k], w[k]); })();

/* What the game remembers. Nothing leaves this browser. */
SSM.game = { state: 0, votes: {}, approved: 0, read: 0, refused: 0, defaulted: 0, bill: 0, scrutiny: 0, heard: [], butterflies: [], driver: 'salter', done: {} };
SSM.hear = (who, q) => { const g = SSM.game.heard; if (!g.some(h => h.q === q)) { g.push({ who, q }); SSM.emit('heard', { who, q, n: g.length }); } };
