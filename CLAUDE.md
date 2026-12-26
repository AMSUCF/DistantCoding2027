# CLAUDE.md

You are working on a talk, not a product. Two humanities
professors will stand in front of a room at MLA and play
this game for fifteen minutes. Many people in that room
distrust AI, and some of them are right to.

What matters here, in order:
1. Nothing on screen may claim more than we can show.
2. Every quotation names its source.
3. REFUSE is always a move the room can make.
4. The talk must never stall. One press, one beat.
5. If you are not sure something is true, say so.

---

Everything above the line is shown on stage: it is on a card in the talk, and
the first game prints it when a player types `READ CLAUDE.md`. Keep it to
eleven lines of at most 58 characters, keep it true, and keep `SSM.RULES` in
`js/story.js` the same.

## What this is

*Sunshine State Machine: Distant Coding II, The Open World* is a conference
talk for MLA 2027 by Anastasia Salter and John Murray: a 3D comedy set in an
invented Central Florida that can be played, or can play itself for exactly
ten minutes while the two of them talk. It is a static site: open
`index.html`. There is no build step. `README.md` has the story and how to
run the talk.

AUTOPILOT runs the ten-minute talk. TAKE THE WHEEL is the same world,
playable. Seven stops, seven ways of coding, drawn along the top of the
screen as a state machine: TYPE, CLICK, PASTE, APPROVE, ORCHESTRATE, JUDGE,
READ. REFUSE is reachable from every one of them. The last stop, READ, is a real
garden: a lighter copy of a 3D model that has its own repository,
MiddleGrounds. A different agent built that model.

`shell-game/` holds the first version of the talk, *Shell Game*, whole and
separate. It is finished and is not the one being used. Leave it alone unless
asked; its own notes are at the end of this file.

## Where things are

| File in `js/` | What it holds |
| --- | --- |
| `story.js` | Every word: the ten-minute script, quotations, forecasts, what colleagues and students say, radio, credits. Start here. |
| `cast.js` | The eighteen characters and how they look. The two of you are first. |
| `auto.js` | Autopilot: the ten-minute clock, and the camera and staging for each beat. |
| `play.js`, `missions-*.js` | Walking, driving, talking, and the playable missions. |
| `layout.js` | The map: where every road, lake and building is. |
| `core.js` | Drawing, light, the building kit, the frame loop. |
| `pace.js` | Keeping the picture steady: what gets simpler, and when, on a slow machine. |
| `sky.js`, `ground.js`, `flora.js`, `town.js`, `places-a.js`, `places-b.js` | The world. |
| `garden-words.js` | Every quotation, photograph, guess and number about our garden, each with its source. Copied from the garden's own notes by hand. |
| `garden.js`, `garden-birds.js` | Our garden: what stands up in it, and nine of its birds. |
| `garden-brackets.js` | The giant square brackets round the guesses: where each pair stands, and how it comes up. |
| `garden-visit.js` | What a player can do in the garden without a mission: the twenty places to compare, and walks with the dog. |
| `figment.js` | Figment the dog: how she moves. She is real, too. |
| `garden-data.js`, `garden-data-leaves.js`, `garden-ground.js`, `garden-birds-data.js`, `garden-calls.js`, `figment-data.js` | GENERATED from the garden's own repository by the four `tools/build-*.js`. Do not edit them; `README.md` says how to run the tools. |
| `prints.js` | The drawings printed on four shirts: the two of you, the Driver and the Hustler. All original: nobody else's character or mark. |
| `people.js`, `vehicles.js`, `sets-a.js`, `sets-b.js` | What moves in it, and the big set pieces. |
| `hud.js`, `audio.js`, `presenter.js` | The display, the sound, the presenter window. |
| `touch.js`, and `css/phone.css` | Playing with fingers, and the layouts for phones and tablets. |
| `../quest/rehearsal/`, `../images/garden/` | The three rehearsed builds behind the quest doors, and sixteen photographs of the garden. |

## Rules for changing it

- **The audience is skeptical humanities faculty.** Start from what they
  already believe. Never tell the room what it will be able to do. No hype
  words, no vendor names in the presenters' mouths ("the agent", "the model").
  A brand name may appear only inside a quotation or a citation, and in the
  credits, which name the tool that wrote the code.
- **Quotations are verbatim, with a source on the card.** If a line came from
  a course recap rather than a recording, say so in the beat's `note`. Mark
  anything unchecked with `VERIFY` in the note, and put the question in the beat's
  `open` field: the printed script lists those first. Do not tidy a quotation.
- **Spoken lines are drafts.** `say` text is written for the presenters to
  rewrite.
- **Votes always offer REFUSE**, and an unanswered vote is recorded as
  "the default ran", not as approval by the room.
- **The cones show what each era's table *says*.** Judgment was never under a
  cone. Do not turn a round into a promise.
- **Honest labels.** The credits name the tool that wrote the code. The quest
  doors open rehearsed builds and say so.
- **Plain language** in comments, captions and docs, for a reader who is not
  a programmer.
- **One library.** `vendor/three.min.js` (three.js, MIT licence) draws the
  3D. It is a file in the repository, so there is still no network. The only
  picture files are the sixteen photographs of the garden. There are no sound
  files: eight short recorded bird calls are packed into a script, and so are
  the garden's shapes and ground. The code makes everything else.
- **The talk is a clock, not a click.** `auto.js` fits the script to exactly
  600 seconds. Add words and everything is said faster; it warns above 150
  words a minute. Votes have a time limit and the default runs if nobody
  answers, so the total never changes.
- **Everything in autopilot is worked out from the clock**, so any moment can
  be jumped to. Do not start something in a beat that only a later beat can
  finish.
- **Steady beats sharp.** A picture that stumbles is worse than a softer one,
  so when a machine falls behind, `pace.js` makes the picture simpler in small
  steps. On autopilot it waits for a cut to sharpen it again, with three
  exceptions that the top of `pace.js` lists. Do nothing big in the middle of a
  beat: build things while the page loads.
- **Phones let go of things.** To save memory, a phone forgets its own copy of a
  shape once the graphics chip has it. A shape that is read or rewritten while
  the game runs must say so: `geometry.userData.loose = true`. The check runs
  one copy of the game as a phone and stops if somebody forgot.
- **Everything works with a finger.** A button on the glass presses the same
  key a keyboard does, so a job gets touch for free if it uses `hud.prompts`
  and `SSM.input`. Say it both ways with `SSM.tell('Press W', 'Hold GAS')`.
- **Nobody is persuaded.** The score is QUESTIONS HEARD. No character is won
  over, and no mission says a skeptic was wrong.
- **Invented and real are kept apart.** The storm, the county, the bill and
  every character but the two of you and the dog are invented. The seventy years
  of forecasts, the quotations, the sentence on the cone card, and the garden
  with its photographs, notes and bird calls are real. The wood round the garden,
  the far shore of its lake and its place on the map are invented.
- **In the garden, a guess stays marked as a guess.** The garden's notes say what
  is not known: the back of a statue, the height of a roof, the name of a shrub.
  Keep the brackets round such things, and never call one settled because it
  looks finished. ID OPEN is an answer.
  - The notes are quoted word for word, by reference to `garden-words.js`: never
    retype one. `guess`, `why`, `alt` and `model` there are our own words and
    never go in quotation marks.
  - Never repair the back of the statue. It is bare because the model is bare,
    and the talk is about that.
  - "Twelve insects" and "twenty million triangles" are about the full model.
    Ours is a lighter copy, and has neither.
  - The agent that wrote this game did not build the original model. Say "a
    different agent" wherever somebody might think so. The credits and
    `README.md` give the names.
  - The film of the garden was really used to build the model. That was
    Anastasia Salter's decision, and the talk says so. Never write "we" there,
    and add nothing that has not been told to us.
  - Beside a photograph, say which is the photograph and which is the model.
  - It is a private home. The repository may be named and linked. No street,
    number, neighbour, place or station number may be named, in the game, in
    comments or in a commit. It is "our garden".
- **The genre, not a game.** An open world with driving, missions and radio.
  No name, character, logo, lettering, map or tune from an existing one.

## Before you say it works

```
node tools/check.js                      # the clock, votes, sources, missions, fingers
node tools/check.js --pictures <folder>  # a picture of every beat
```

It fails on any error. Look at the pictures as well: a passing check does not
mean the screen reads well from the back of a room.

## The first game (`shell-game/`)

A fifteen-minute talk built as seven small games, each running on a screen
inside the next. `shell-game/README.md` has the argument, the run sheet and the
keys. The words are in `shell-game/js/script.js`. One press is one beat, and
all changes of state go through `do()` and the shells' `act.*` functions, so
that any beat can be reached at once. No library at all. `js/meta.js` in there
is GENERATED by its `tools/build-meta.js`.

```
cd shell-game
node tools/build-meta.js   # refresh the file list, the excerpts and the credits
node tools/check.js        # walk every beat in a real browser; writes screenshots
```
