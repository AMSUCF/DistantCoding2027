/* garden-words.js: every true sentence, photograph, stop and number about the real garden, each with its source.

   The garden is real. Everything here comes from its own repository, MiddleGrounds, read on 25 December 2026
   at its last commit, 4005a0a. Two kinds of words are kept apart:
     COPIED   the quotations, each stop's `note` and `review`, each correction's `was` and `now`, and the labels.
              They are word for word, with the file and the line beside them. Do not tidy them.
     OURS     `alt`, `why`, `guess`, `model`, `words`, `say`, `how` and `not`. We wrote these. Never put them in
              quotation marks.

   What is in here
     sources      the citation line for each document
     quotes       sentences in which the model's own notes say what it does not know. Each one is a ready card,
                  the same shape as SSM.QUOTES: hud.card(SSM.gardenWords.quotes.backs)
     stops        twenty things to look at closely, in the order the garden's own guided walk meets them
     corrections  what a later version put right
     counts       numbers that may be said aloud, how each was counted, and what it does NOT mean
     labels       the three words on the plant labels, and the garden's own explanation of them
     stop(id)     one stop by its name, for example SSM.gardenWords.stop('stone-post')
     card(id)     a ready card for one stop: its photograph, its name, and the guide's own sentence with its source.
                  A bird that was only heard has no photograph, so it gets the sentence alone. */
'use strict';
(() => {

/* ---------------------------------------------------------------- SOURCES
   The date is the day of the version we copied from: the last time that file changed. */
const sources = {
  review: { cite: 'MiddleGrounds repository, \u201cGuided walk field review,\u201d version of December 24, 2026', file: 'cartography/walk-review.md', commit: '4005a0a' },
  register: { cite: 'MiddleGrounds repository, \u201cMiddle Grounds garden infrastructure,\u201d version of December 24, 2026', file: 'cartography/infrastructure.md', commit: '4005a0a' },
  mapping: { cite: 'MiddleGrounds repository, \u201cMapping Middle Grounds,\u201d version of December 23, 2026', file: 'cartography/README.md', commit: 'c75fd18' },
  readme: { cite: 'MiddleGrounds repository, README, version of December 24, 2026', file: 'README.md', commit: '4005a0a' },
  loop: { cite: 'MiddleGrounds repository, plant guide, version of December 24, 2026', file: 'app/garden-loop.json', commit: '4005a0a' },
  front: { cite: 'MiddleGrounds repository, plant guide, version of December 24, 2026', file: 'app/front-walk.json', commit: '4005a0a' },
  closeups: { cite: 'MiddleGrounds repository, plant guide, close-ups, version of December 23, 2026', file: 'app/closeups.ts', commit: 'c75fd18' },
  album: { cite: 'MiddleGrounds repository, plant guide, dated album, version of December 24, 2026', file: 'app/album.ts', commit: '4005a0a' },
  tour: { cite: 'MiddleGrounds repository, 3D tour, text above the list of close-ups, version of December 24, 2026', file: 'app/tour/tour.tsx', commit: '4005a0a' },
  birds: { cite: 'MiddleGrounds repository, bird guide, version of December 24, 2026', file: 'app/birds/records.ts', commit: '4005a0a' },
  pots: { cite: 'MiddleGrounds repository, a comment in the code that draws the pots, version of December 24, 2026', file: 'app/tour/ornaments.ts', commit: '4005a0a' }
};

/* ---------------------------------------------------------------- QUOTATIONS
   Word for word. `src` names the source above, `line` is the line of that file. */
const quotes = {
  /* THE card for the back of the statue. */
  backs: { src: 'review', line: 5, text: 'Dimensions, slopes, the backs of objects, foliage between views and the positions of visiting animals are estimates.' },
  crane: { src: 'review', line: 5, text: 'Figment can pass a crane in a scene photographed without one.', about: 'Figment is the dog who leads the walk.' },
  heard: { src: 'review', line: 7, text: 'An audio detection cannot place a bird on a particular perch or confirm the identity of a bird in a photograph.' },
  provisional: { src: 'review', line: 7, text: 'Three feeder photos remain provisional matches.' },
  digging: { src: 'register', line: 3, text: 'These positions are unsuitable for locating utilities or planning excavation.' },
  video: { src: 'mapping', line: 32, text: 'A walking video does not determine individual stem counts, underground routes, exact heights or construction dimensions.' },
  slopes: { src: 'mapping', line: 41, text: 'Relative slopes follow visual evidence. No elevations have been surveyed.' },
  seasons: { src: 'mapping', line: 18, text: 'The tour combines seasons, so flowers and fruit visible together in 3D may have appeared months apart.' },
  sizes: { src: 'readme', line: 14, text: 'Tree sizes, positions, elevations, routes and Figment\u2019s proportions are approximate.' },
  tag: { src: 'readme', line: 28, text: 'A label records the plant\u2019s name on that date. It does not prove later establishment in a particular bed.' },
  trunk: { src: 'loop', line: 63, text: 'The name comes from the walk. The swollen trunk that would confirm it is hidden.', about: 'The plant called Buddha\u2019s belly.' },
  /* In the code this one runs over two lines, 164 and 165. */
  pot: { src: 'pots', line: 164, text: 'The unphotographed side and the hollow stay procedural.', about: 'The glazed pot on the boardwalk. \u201cProcedural\u201d means drawn by rule.' },
  /* Not an admission but an invitation: the tour itself tells its visitors to look round the back. */
  behind: { src: 'tour', line: 288, text: 'Turn a flower or look behind a garden ornament.' }
};
for (const q of Object.values(quotes)) { q.k = 'quote'; q.cite = sources[q.src].cite; }

/* ---------------------------------------------------------------- THINGS TO LOOK AT CLOSELY
   id        as in the repository. Two of the ids (stone-post and yellow-heads) are older than the names: see `corrections`.
   n         its number on the garden's own guided walk of 93 stops
   gx, gz    where it is, in the garden's drawing units (SSM's layout turns them into metres: L.garden.toWorld(gx, gz))
   status    'Identified', 'Likely ID' or 'ID open' for a plant; null for an object or a bird, which have no such label
   note      COPIED from the guide (`noteSrc`, `noteLine`)
   review    COPIED from the field review, line `reviewLine`
   kind      'seen'  what the notes claim can be checked in the photograph
             'part'  there is a photograph, and it does not settle everything: a back, a size, a name
             'guess' there is no photograph of it in the repository at all
   guess     OURS: a few words for the inside of a pair of square brackets; null when there is nothing to bracket
   why       OURS: one plain line, saying which part is a guess and how we know
   photo     the picture, or null when none exists. alt is OURS. `focus` is where the thing is in the picture, 0 to 1.
             The pictures are cut wide on purpose: a photo card shows a strip 2.1 times as wide as it is high.
   model     OURS, and only where it helps: what we saw when we went round it in the original 3D tour */
const P = 'images/garden/';
const stops = [
  { id: 'stone-post', n: 1, name: 'Stone Buddha', zone: 'J', gx: 588, gz: 837, status: null, noteSrc: 'front', noteLine: 26,
    note: 'Look for the coils carved into the topknot. The tall Buddha sits among the shrubs where the blue brick garage wall meets the bay window beside the front entrance. Fallen leaves collect in the terracotta pot at its feet.',
    review: 'The worn topknot rises just above a screen of toothed shoots. Check the wire, changing stone color and blue brick behind it.', reviewLine: 13,
    kind: 'part', guess: 'the back', why: 'Both photographs show one side of it. The back is the model\u2019s own.',
    model: 'From behind, the carved curls leave a smooth, bald patch on the head, and the folds of the robe stop at the shoulders.',
    photo: P + 'stone-post.webp', focus: [0.5, 0.42], alt: 'The head of a weathered stone Buddha, seen from its left side, above leafy shrubs in front of a blue brick wall. Its carved curls run on behind the ear.' },
  { id: 'figure', n: 3, name: 'Small seated figure by the camellias', zone: 'J', gx: 623, gz: 940, status: null, noteSrc: 'front', noteLine: 35,
    note: 'At the bend in the path, two small hands cradle a dark bowl. Folds in the sleeves and crossed legs are carved into the pale stone. A green line passes behind the base.',
    review: 'Check the lowered face, small eyelids, robe creases and hands against the stone base. Keep the mulch and stems in front of the feet.', reviewLine: 15,
    kind: 'part', guess: 'the back', why: 'Both photographs show the front. Only a comment in the code says that the figure is a frog; the guide never does.',
    photo: P + 'figure.webp', focus: [0.45, 0.45], alt: 'A pale stone frog in a carved robe sits cross-legged on a round base, with a small dark bowl in its hands.' },
  { id: 'camellia', n: 4, name: 'Pink camellia', zone: 'J', gx: 594, gz: 949, status: 'Identified', noteSrc: 'front', noteLine: 48,
    note: 'Look for layered pink blooms against a dense hedge of glossy, finely toothed leaves. The December flowers give no reliable cultivar name.',
    review: 'Use the overlapping pink whorls, loose center and lower folded petals to judge the bloom in side light.', reviewLine: 16,
    kind: 'seen', guess: null, why: 'Photographed close up. The name stops at camellia, because the flowers do not show more than that.',
    photo: P + 'camellia.webp', focus: [0.53, 0.43], alt: 'Two bright pink camellia flowers with yellow stamens, among dark glossy leaves.' },
  { id: 'sandhill', n: 7, name: 'Sandhill Crane', zone: 'M', gx: 340, gz: 1123, status: null, noteSrc: 'birds', noteLine: 17,
    note: 'A pair walks beside the copper beds. In another visit, three cranes work the verge. Look for the red forehead, pale cheek and long, drooping feathers over the tail.',
    review: 'A long bare neck and red crown stand above the copper rim. The three wandering paths combine sightings and the birds can change pose.', reviewLine: 24,
    kind: 'part', guess: 'where they walk', why: 'The cranes were photographed on several visits. The guide calls the route they walk in the model illustrative.',
    photo: P + 'sandhill.webp', focus: [0.42, 0.45], alt: 'Two tall gray cranes with red foreheads walk on wood chips beside a ribbed copper-colored garden bed full of white flowers.' },
  { id: 'rebwoo', n: 11, name: 'Red-bellied Woodpecker', zone: 'M', gx: 307.421, gz: 1185.77, status: null, noteSrc: 'birds', noteLine: 50,
    note: 'Black and white bars cross the back. On this male the red crown runs down the nape. The faint blush low on the belly is much harder to spot.',
    review: 'Station recording only. The grip follows the fluted trunk. The side view keeps the bill clear of the bark.', reviewLine: 28,
    kind: 'guess', guess: 'only heard', why: 'There is a sound recording and an automatic match, and no photograph from the garden. The tree it holds on to was chosen for it.',
    photo: null, focus: null, alt: null },
  { id: 'blujay', n: 27, name: 'Blue Jay', zone: 'T', gx: 367, gz: 817, status: null, noteSrc: 'birds', noteLine: 53,
    note: 'Follow the black necklace up to the back of the crest. Black bars and bright white tips break up the blue of the wings and tail.',
    review: 'Station recording only. Check the toes on the metal curve and the silhouette of the crest.', reviewLine: 49,
    kind: 'guess', guess: 'only heard', why: 'There is a sound recording and an automatic match, and no photograph from the garden. The basket frame it sits on was chosen for it.',
    photo: null, focus: null, alt: null },
  { id: 'buddha', n: 39, name: 'Buddha\u2019s belly', zone: 'H', gx: 416, gz: 573, status: 'Likely ID', noteSrc: 'loop', noteLine: 63,
    note: 'A branching, coral-red flower stalk with tiny yellow centers rises above the groundcover. The name comes from the walk. The swollen trunk that would confirm it is hidden.',
    review: 'Small side buds branch from the fork below the red cluster. The name here refers to the plant.', reviewLine: 66,
    kind: 'part', guess: 'the belly', why: 'The flower was photographed. The swollen trunk that gives the plant its name is hidden, so the label says Likely ID.',
    photo: P + 'buddha.webp', focus: [0.4, 0.55], alt: 'A branching coral-red flower stalk, above low green leaves.' },
  { id: 'gargoyle', n: 44, name: 'Gargoyle in the vines', zone: 'H', gx: 470, gz: 509, status: null, noteSrc: 'closeups', noteLine: 31,
    note: 'Look just outside the side screen. A pointed ear and a furrowed brow peek through the leaves. The little stone figure clasps a thin stem in one hand.',
    review: 'The vine winds through the sculpted grip. Check the hollow between the fingers and the weathering in the recesses.', reviewLine: 76,
    kind: 'part', guess: 'the back', why: 'The one photograph shows it from the front. The review calls the backs of objects estimates.',
    photo: P + 'gargoyle.webp', focus: [0.48, 0.45], alt: 'A crouching stone gargoyle with pointed ears and a deep frown holds a thin vine in one hand.' },
  { id: 'planter-face', n: 50, name: 'Terracotta face planter', zone: 'H', gx: 480, gz: 323, status: null, noteSrc: 'closeups', noteLine: 35,
    note: 'A large clay face with lowered eyelids and a rising rim sits in groundcover between the lakeside turn and the orange flower spikes.',
    review: 'Mineral streaks, the raised eyelid and shoots trailing past the ear distinguish this pot from the other terracotta.', reviewLine: 82,
    kind: 'part', guess: 'the back of the head', why: 'The photographs show the face and one ear. The review calls the backs of objects estimates.',
    photo: P + 'planter-face.webp', focus: [0.55, 0.5], alt: 'A large terracotta pot in the shape of a head with closed eyes, partly hidden by low plants.' },
  { id: 'blue-pot', n: 59, name: 'Glazed planter', zone: 'L', gx: 672, gz: 235, status: null, noteSrc: 'loop', noteLine: 18,
    note: 'A pot with bands of blue and green glaze sits on the side platform, below a palm that leans over the rail.',
    review: 'Match the curved blue glaze, pale pattern and rim. The overhanging palm grows outside the rail.', reviewLine: 96,
    kind: 'part', guess: 'the other side', why: 'The glaze was traced from one close photograph. A comment in the code says the side that photograph does not show is drawn by rule.',
    photo: P + 'blue-pot.webp', focus: [0.5, 0.45], alt: 'A large glazed pot with a wavy rim, turquoise running into dark blue above a green base, on a wooden deck.' },
  { id: 'pier', n: 60, name: 'Boardwalk', zone: 'L', gx: 721, gz: 198, status: null, noteSrc: 'loop', noteLine: 37,
    note: 'Pale boards and a timber handrail follow a bend over dark water. Floating leaves reach close to the deck.',
    review: 'The long rail follows a single straight line with short returns. Look for stained wood, fasteners and posts below the deck.', reviewLine: 97,
    kind: 'part', guess: 'how high', why: 'Its outline follows a drawing of the garden. The register says heights and widths are estimates.',
    photo: P + 'pier.webp', focus: [0.5, 0.4], alt: 'A gray wooden boardwalk with a weathered handrail bends over dark water toward steps on the bank.' },
  { id: 'fiscro', n: 61, name: 'Fish Crow', zone: 'L', gx: 721.291, gz: 128, status: null, noteSrc: 'birds', noteLine: 47,
    note: 'Look for a dark bill and a glossy black back. The short, nasal call is a better clue than size for telling a Fish Crow from an American Crow.',
    review: 'Station recording only. Use the boardwalk rail for scale and check the dark plumage against open water.', reviewLine: 98,
    kind: 'guess', guess: 'only heard', why: 'There is a sound recording and an automatic match, and no photograph from the garden. The rail it sits on was chosen for it.',
    photo: null, focus: null, alt: null },
  { id: 'water-lily', n: 63, name: 'White water lily', zone: 'L', gx: 720, gz: 108, status: 'Identified', noteSrc: 'album', noteLine: 23,
    note: 'Pointed outer petals rest almost flat on the water. Shorter inner petals stand upright around yellow stamens. The white blooms sit among floating, deeply notched pads.',
    review: 'Follow the overlapping white petals toward the yellow center. The small insect and reflected light sit above the open pad.', reviewLine: 100,
    kind: 'part', guess: 'which insect', why: 'The flower was photographed, and so was a small dark insect on one of its petals. The model has the insect too. Nothing in the repository says what it is.',
    model: 'Close up it has a round head, two wings and six legs. A comment in the code calls it a small dark visitor.',
    photo: P + 'water-lily.webp', focus: [0.28, 0.49], alt: 'A white water lily with yellow stamens floats on dark blue water. A small dark insect sits on a petal on the left.' },
  { id: 'pied', n: 71, name: 'Downy Woodpecker', zone: 'W', gx: 786, gz: 500.017, status: null, badge: 'Possible match', noteSrc: 'birds', noteLine: 35,
    note: 'White stripes across the head and spots on the dark wing are visible under the roof. The compact shape suggests a Downy, though the feeder hides the tail and much of the bill.',
    review: 'Provisional photo match. Compare the white head stripes and spotted dark wing. The feeder hides part of the bird in the photo.', reviewLine: 113,
    kind: 'part', guess: 'which bird', why: 'There is a photograph, and the feeder hides the tail and much of the bill. The guide calls it a possible match.',
    photo: P + 'pied.webp', focus: [0.6, 0.45], alt: 'A blurred black and white bird, half hidden behind the edge of a green feeder.' },
  { id: 'yellow-heads', n: 72, name: 'Red-stemmed shrub', zone: 'W', gx: 779, gz: 549, status: 'ID open', noteSrc: 'loop', noteLine: 58,
    note: 'Narrow leaves grow in pairs along the slender red stems above the pale pots. A few leaves have turned yellow. No open flowers are visible on these shoots.',
    review: 'Narrow grasses surround reddish stems and paired leaves near a stake. The plant\u2019s identity remains open.', reviewLine: 114,
    kind: 'part', guess: 'its name', why: 'The shrub was photographed. The notes leave its name open instead of guessing.',
    photo: P + 'yellow-heads.webp', focus: [0.5, 0.45], alt: 'Thin, upright red stems with pairs of narrow green leaves, in front of tufts of dark grass.' },
  { id: 'reshaw', n: 78, name: 'Red-shouldered Hawk', zone: 'F', gx: 804, gz: 622.423, status: null, noteSrc: 'birds', noteLine: 59,
    note: 'On this adult, rusty shoulders give way to dark wings checkered with white. Narrow pale bands cross a long dark tail.',
    review: 'Station recording only. Inspect the stance, barred breast, bill and talons. The perch is an estimate.', reviewLine: 125,
    kind: 'guess', guess: 'only heard', why: 'There is a sound recording and an automatic match, and no photograph from the garden. The review says the perch is an estimate.',
    photo: null, focus: null, alt: null },
  { id: 'store', n: 80, name: 'Blue shed', zone: 'F', gx: 804, gz: 650, status: null, noteSrc: 'loop', noteLine: 47,
    note: 'A pale blue outbuilding with white trim stands across the path from the house. A plank ramp leads up to the double doors. Black nursery pots stack under the worktable on the window side.',
    review: 'Compare the ramp, galvanized panels, hinges and stored material with the wider work area.', reviewLine: 127,
    kind: 'part', guess: 'how high', why: 'Its place comes from a drawing of the garden. The register says heights and widths are estimates.',
    photo: P + 'store.webp', focus: [0.35, 0.45], alt: 'The double doors of a pale blue shed with white trim, with a plank ramp in front of them and plant trays beside it.' },
  { id: 'cherry', n: 84, name: 'Grumichama', zone: 'F', gx: 814, gz: 782, status: 'Identified', noteSrc: 'loop', noteLine: 87,
    note: 'A yellow nursery tag on the branch names this Brazilian black cherry. A turquoise tie holds the young tree to a stake between pairs of glossy, wavy-edged leaves.',
    review: 'Look for the tied label against the woody shoot. Keep the lower planting clear of the young tree.', reviewLine: 131,
    kind: 'seen', guess: null, why: 'The nursery tag was photographed, and anybody can read the name on it.',
    photo: P + 'cherry.webp', focus: [0.7, 0.5], alt: 'Glossy green leaves around a yellow plant tag. The words Brazilian Black Cherry can be read on it.' },
  { id: 'arch', n: 86, name: 'Garden arch', zone: 'F', gx: 800, gz: 875, status: null, noteSrc: 'loop', noteLine: 48,
    note: 'Black metal ribs curve above the path, almost concealed by leafless vines.',
    review: 'Thin tendrils weave through the arch without filling the whole opening.', reviewLine: 133,
    kind: 'part', guess: 'its size', why: 'One still from the walk shows part of it, under bare vines. The review calls dimensions estimates.',
    photo: P + 'arch.webp', focus: [0.68, 0.5], alt: 'Two dark metal ribs of a garden arch, almost covered by a tangle of bare, twiggy vines.' },
  { id: 'heron', n: 92, name: 'Metal heron', zone: 'J', gx: 732, gz: 935, status: null, noteSrc: 'front', noteLine: 33,
    note: 'A long-necked metal bird rises above the blue-green border. Look past the rows of overlapping wing feathers to the paired windows and offset roof peaks behind the bed.',
    review: 'The separate metal figure has raised, overlapping wing panels and a narrow curved neck above the low foliage.', reviewLine: 144,
    kind: 'part', guess: 'its size', why: 'It was filmed from more than one side, so do not say its back was made up. Its dimensions are still estimates.',
    photo: P + 'heron.webp', focus: [0.35, 0.4], alt: 'A dark metal sculpture of a long-necked bird stands in grass-like plants, with red flowers behind it.' }
];
const AREAS = { J: 'Japanese Garden', M: 'Meadow', T: 'Trellis Garden', H: 'Habitat Garden', L: 'Lakeside', W: 'Woodland', F: 'Food Forest' };
for (const s of stops) { s.area = AREAS[s.zone]; s.reviewSrc = 'review'; }

/* ---------------------------------------------------------------- PUT RIGHT LATER
   Each one can be checked with `git show <commit>` in the garden's repository. `was` and `now` are copied from the
   records; `words` is ours. Times are the ones written in the commits. */
const corrections = [
  { id: 'buddha', stop: 'stone-post', from: '0148633', commit: 'c75fd18', date: '2026-12-23', was: 'Carved stone column', between: 'Carved stone figure', now: 'Stone Buddha',
    words: 'In the first notes from the walk, the Buddha was a \u201cCarved stone column.\u201d That night it became a \u201cCarved stone figure,\u201d and the next morning a \u201cStone Buddha,\u201d in a new place about nineteen feet along the front of the house. Its file is still called stone-post.' },
  { id: 'shrub', stop: 'yellow-heads', from: '0148633', commit: '10d0409', date: '2026-12-22', was: 'Yellow flower clusters', now: 'Red-stemmed shrub',
    words: 'A shrub first listed as \u201cYellow flower clusters\u201d turned out to have no flowers in sight, only a few leaves that had gone yellow. The label became \u201cRed-stemmed shrub.\u201d Its file is still called yellow-heads.' },
  { id: 'towers', stop: null, from: 'c75fd18', commit: '4005a0a', date: '2026-12-24', was: 'Red and pale planting towers flank the brick paving.', now: 'From the copper beds, the pale tower stands to the left of the red tower. A low red bench sits behind the dark bin on the paved terrace.',
    words: 'Two planting towers, one red and one pale, had been drawn the wrong way round. The last version swaps them, adds a second trellis ring to the map, and adds a red bench that had been missing.' },
  { id: 'cherry', stop: 'cherry', from: '0148633', commit: '10d0409', date: '2026-12-22', was: 'A walker mentions a cherry while passing the staked plant. The name may refer to a nearby tree. Its species and exact location remain open.', now: 'A yellow nursery tag on the branch names this Brazilian black cherry.',
    words: 'A plant first recorded only because somebody on the walk said \u201ccherry\u201d got its full name the same evening. The name was printed on a nursery tag, and the tag could be read less than a second further on in the same film.' },
  { id: 'holly', stop: null, from: '0148633', commit: '10d0409', date: '2026-12-22', was: 'Yaupon holly', now: 'Small-leaved shrub',
    words: 'One name was taken back. \u201cYaupon holly,\u201d marked likely, became \u201cSmall-leaved shrub,\u201d marked open, because several shrubs overlap there. The note now says what would settle it: a clear view of the leaf pairs or fruit.' },
  { id: 'steps', stop: null, from: '0148633', commit: 'c75fd18', date: '2026-12-23', was: 'The dog moves on a level ground plane.', now: 'The flight from the walkable pool deck drops four risers to the turning platform.',
    words: 'In the first tour the dog walked on flat ground, and the stairs were only a picture. Thirty-five minutes later she went down two steps to the dock. The next day she could start on the pool deck, nine steps above the dock.' },
  { id: 'swing', stop: null, from: '3ecefe4', commit: '0148633', date: '2026-12-22', was: 'Teak swing with a custom wood frame.', now: 'The 2019 plan proposed a swing in this part of the garden.',
    words: 'The first map followed a plan from 2019 and had a teak garden swing by the lake. About an hour later the map followed the film instead, and the swing had become a bench.' },
  { id: 'woodpecker', stop: 'pied', from: '221ab75', commit: '10d0409', date: '2026-12-22', was: 'Black-and-white visitor', now: 'Downy Woodpecker',
    words: 'Not every change went toward doubt. A \u201cBlack-and-white visitor\u201d became a \u201cDowny Woodpecker\u201d the same evening, with the same photograph. The small print had said \u201cPossible Downy Woodpecker\u201d from the start, and the guide still marks the picture \u201cPossible match.\u201d' }
];

/* ---------------------------------------------------------------- NUMBERS
   `say` is a way to say it aloud, `how` is how it was counted and by whom, `not` is what it does not mean.
   "By us" here means by the tool that wrote this game, not by the two presenters. So on a stage nobody should say
   "we counted", unless the two of them have done it again themselves. */
const counts = {
  plants: { n: 98, say: 'ninety-eight plant records', how: 'Counted by us from the guide\u2019s own lists, 25 December 2026. The README says the same: 79 with a place on the map and 19 without.', not: 'Not 98 plants, and not 98 species. Some records share a name, and one record can be a whole bed.' },
  identified: { n: 56, say: 'fifty-six of the ninety-eight are marked Identified', how: 'Counted by us from the status of each record.', not: 'It can mean only a family or a genus, and the repository does not say who checked the names.' },
  likely: { n: 33, say: 'thirty-three are marked Likely ID', how: 'Counted by us from the status of each record.', not: 'Not a measured probability.' },
  open: { n: 9, say: 'nine are marked ID open', how: 'Counted by us from the status of each record. All nine have a place on the map.', not: 'Not nine species unknown to science. The notes leave these names open.' },
  features: { n: 68, say: 'sixty-eight other things, such as pots, steps and statues', how: 'Counted by us from the guide\u2019s own lists. The README says the same.', not: 'Not everything in the garden: only what was written down.' },
  stops: { n: 93, say: 'ninety-three stops on the guided walk', how: 'Counted by us in the running code. The README gives 69 close-ups, 15 birds and 9 visits by insects.', not: 'Not 93 things that were checked against the garden itself. The review compares pictures with pictures.' },
  withPhoto: { n: 89, say: 'eighty-nine of the ninety-three stops have a photograph to compare', how: 'From the field review, line 7. We counted the four without one: they are the four birds below.', not: 'Not 89 photographs of the thing from every side.' },
  birds: { n: 15, say: 'fifteen kinds of birds', how: 'Counted by us from the bird guide.', not: 'Not fifteen birds, and not every kind that visits. Each sound match is \u201can automated suggestion,\u201d the README says.' },
  heardOnly: { n: 4, say: 'four birds with a recording and no photograph', how: 'Counted by us from the bird guide: a woodpecker, a jay, a crow and a hawk. The field review says the same.', not: 'It does not mean that nobody ever saw them.' },
  provisional: { n: 3, say: 'three birds at the feeder that are only possible matches', how: 'Counted by us from the bird guide. The field review says the same.', not: 'It does not mean that the names are wrong.' },
  walks: { n: 2, say: 'two filmed walks, six and a half minutes and twenty minutes long', how: 'From the mapping notes, line 47: 6:32 and 20:06.', not: 'Not the only source: a drawing, still photographs of 23 December and older pictures were used too.' },
  statue: { n: 2, say: 'two photographs of the statue, both from the same side', how: 'We looked at both pictures named after it in the repository.', not: 'It does not mean that nobody has ever photographed the back. Ask the presenters.' },
  commits: { n: 13, say: 'thirteen saved versions', how: 'Counted by us with git log.', not: 'Not thirteen sittings or thirteen drafts. The commits do not say what tool, if any, wrote them.' },
  hours: { n: 38, say: 'thirty-eight hours from the first saved version to the last', how: 'From the times in the commits: 22 December 2026, 11:05, to 24 December 2026, 01:07.', not: 'Not 38 hours of work, and not the age of the project. The second version arrived two and a half minutes after the first with 137 files in it, so work had begun before.' },
  triangles: { n: 20.7e6, say: 'about twenty million triangles', how: 'Measured by us in the running tour on 25 December 2026, every copy of every leaf counted: 20,730,570 just after it opens. It would be 23,748,837 if everything were drawn in full.', not: 'Not what one picture draws: that was 1.3 to 3.1 million in the seven places we measured. And not the garden in this game, which is a much lighter copy.' },
  pieces: { n: 451733, say: 'about four hundred and fifty thousand separate pieces', how: 'Measured by us in the same way. About 89,000 of them are one kind of leaf.', not: 'Not 450,000 different shapes: the tour repeats a few hundred. And not a count of the leaves in the real garden.' },
  insects: { n: 12, say: 'twelve insects', how: 'Counted by us in the code that draws them: six butterflies, four bees, one small beetle on a flower, and one small dark insect on a water lily.', not: 'Not twelve kinds, and not every insect in the garden. We did not look through every photograph for insects that were left out.' },
  mosquitoes: { n: 0, say: 'no mention of a mosquito', how: 'We searched the whole repository for the word.', not: 'Do not say \u201cnot one mosquito.\u201d One small dark insect with two wings sits on a water lily, and nobody has written down what it is.' }
};

/* ---------------------------------------------------------------- THE THREE LABELS
   Copied from the mapping notes, line 30. There the three names are in bold type; nothing else is changed. */
const labels = {
  'Identified': { text: 'Identified means visible features, a nursery label or the spoken identification support the displayed level, sometimes only a family or genus.', src: 'mapping', line: 30 },
  'Likely ID': { text: 'Likely ID is tentative.', src: 'mapping', line: 30 },
  'ID open': { text: 'ID open keeps a recognizable plant in the guide without assigning an unsupported botanical name.', src: 'mapping', line: 30 }
};
for (const l of Object.values(labels)) { l.k = 'quote'; l.cite = sources[l.src].cite; }

const stop = (id) => stops.find(s => s.id === id) || null;
const card = (id) => { const s = stop(id); if (!s) return null; const from = { text: s.note, cite: sources[s.noteSrc].cite }; return s.photo ? { k: 'photo', src: s.photo, alt: s.alt, title: s.name, ...from } : { k: 'quote', ...from }; };

SSM.gardenWords = { sources, quotes, stops, corrections, counts, labels, areas: AREAS, stop, card };
})();
