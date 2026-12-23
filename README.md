# Shell Game

**Distant Coding II: a talk the room plays.** A fifteen-minute game that is
also the MLA 2027 presentation on distant coding and the agentic humanities,
by Anastasia Salter and John Murray.

Open `index.html`. Press any key.

There is a second, separate version of the talk in this repository:
**Sunshine State Machine**, a 3D open world that can be played, or can play
itself for ten minutes while you talk. Open `openworld/index.html` and read
`openworld/README.md`. The rest of this page is about the first one.

Every era of coding is a different game genre. The talk starts inside a text
parser that will not understand a humanist, then pulls the camera back six
times. Each pull-back shows that the last game was running on a screen
inside a bigger one, until the code is a speck and the audience is looking
at a pixel version of the room it is sitting in. Then it dives all the way
back down to read one thing closely.

## What is in the box

| | |
| --- | --- |
| Seven shells | A text adventure, a point-and-click lab, a 1990s desktop with a chatbot, a 16-bit battle, an overworld map, a network, and the conference room. |
| Each one plays | The parser parses whatever you type. The lab takes verb-and-object clicks. The slot machine pulls. The battle loop takes turns, and can run by itself. The map's islands answer. |
| One live camera | All seven are drawn every frame, nested inside each other's screens. The zoom is continuous, and text stays sharp at every depth. |
| A soundtrack | Synthesized in the browser. One eight-note tune, played on a different instrument in each shell. It stops in the Net. |
| The room's moves | A show of hands, a choice of quest, two permission votes with **REFUSE** as a full option, and a vote on a butterfly that has no reveal. All of it reaches the scoreboard. |
| A real agent | The room's quest can be built live during the talk (`quest/`). Three rehearsed builds stand behind it, labelled as replays. |
| It reads itself | In the last shell, `LOOK` lists this repository's real files, `READ CLAUDE.md` prints the real instructions file, and `READ js/shells-a.js` prints the lines of the parser that say "I don't know the word." The credits are the real commit log. |

No framework, no library, no build step, no network. About 2,500 lines,
plus the three quest builds.

## Running the talk

Open `index.html` in a browser on the laptop that feeds the projector.
For the live quest, serve the folder instead (`python3 -m http.server 8000`)
and read `quest/README.md`.

| Key | Does |
| --- | --- |
| Right, Space, Enter, Page Down | Advance one beat. A clicker works. |
| Left, Page Up | Back one beat |
| 1 2 3 | Answer a vote for the room |
| Digits, Backspace | Enter the hand count |
| Letters, in the parser shells | Type into the real parser. Enter submits. |
| Mouse | Click things in the lab, the desktop, the battle menu and the map |
| Shift+N | Presenter window: current line, next line, notes, pace against plan |
| Shift+M / Shift+C | Sound off / captions off |
| `[` and `]` | Music quieter / louder |
| Shift+F / Shift+B | Full screen / black out |
| Shift+Q | Force the quest to REPLAY |
| Shift+R | Forget the room's answers and start over |
| `index.html#40` | Open at beat 40 |

Nothing can stall. One press is one beat. Scripted commands type themselves.
A vote nobody answers is recorded as "let the default run," and the talk
moves on. Going back, or jumping to a beat, rebuilds the game by replaying
the script, so it cannot reach a state the script did not make.

Before you present: `node tools/build-meta.js` (refreshes the file list and
credits), then `node tools/check.js` (plays the whole talk in a real browser
and fails on any error).

## The fifteen minutes

| Start | Shell | Genre | The human's verb | The expertise is under | Now out of sight |
| --- | --- | --- | --- | --- | --- |
| 00:00 | Insert prompt | Arcade attract screen | | | |
| 01:00 | 1 The Parser | Text adventure | TYPE | Syntax | |
| 02:30 | 2 The Toolbox | Point and click | CLICK | The toolmaker | The code |
| 04:00 | 3 The Chatbot | 1990s desktop | PASTE | Nothing. The cups are empty | Whose writing trained it |
| 05:45 | Broadcast | A new model launches mid-talk | | | |
| 06:00 | 4 The Agent | 16-bit battle | APPROVE | The plan | Each step it took |
| 08:30 | 5 The Guild | Overworld map | ORCHESTRATE | Context: the file you wrote | Who did which part |
| 10:30 | 6 The Net | The hush, the boss, the dive | | Judgment about evidence | The labor, the power, the water |
| 12:30 | 1 again | Text adventure, from the other side | READ | | |
| 14:00 | 7 The Room | Where you are sitting | | | |

The whole script is in `js/script.js`: 82 beats, about 1,760 spoken words.
That is twelve minutes of speech at an unhurried pace, which leaves three
for the room's moves, the zooms and the door. It is tight. Rehearse it
against the clock. Three passages are marked `cut: true` and go first if you
are behind: the committee joke in the Guild, reading the parser's source at
the end, and the "be fair to this room" beat in the Toolbox.

## Written for a skeptical room

The audience is humanities faculty, many of whom distrust AI. The game is
built around that, not around persuading them otherwise.

- **It starts from agreement.** Round three of the cups says prompt
  engineering was never a skill, "and on that the skeptics in this room were
  right."
- **REFUSE is a move.** It is on every permission vote and on the scoreboard.
  The script does not call refusal costly: "if they get labels, a person
  writes them. For eight photographs that may be the right call." One line
  also says you can refuse the whole thing and the talk will not argue.
- **Every level up names what you can no longer see.** The left-hand gauge
  keeps the list: the code, whose writing trained it ("some of it is yours,
  and nobody asked"), each step, who did what, the labor, the power, the
  water, the bill.
- **The talk goes quiet for the costs.** The Net has no music. It carries the
  accountability rule and the workload warning from MLA 2026, framed as a
  prediction and not as advice.
- **The cups show what each era's table says**, not where expertise really
  was. The last round lifts all three: judgment was never under a cup, and
  "whoever is selling cups this year will tell you otherwise."
- **It applies its own definition to its own best result.** The agent's
  butterfly label is "slop until somebody checks it," and checking takes
  longer than writing it did.
- **It admits what the presenters do not know:** which butterfly it is, and
  how a student learns to check without first doing the slow work.
- **Reading closely is not offered as payment.** "Nothing in this game pays
  for what is on that list."
- **It never tells the room what it will be able to do.** The ending shows
  the hands from minute zero and does not ask for them again.
- **Quotations carry their sources on screen.** The presenters say "the
  agent" and "the model". The tool is named once, in the credits, with the
  statement that the list of costs applies to it too.

### An independent skeptical read

Before hand-off, a separate agent with no knowledge of the design was asked
to read the script as an unconvinced MLA member and report what would lose
the room. Its findings changed about twenty beats: the cups, both refusal
branches, the "one of those names is wrong" claim (we only know two runs
disagreed), "no data center" (true of running a model, not of training it),
the line that made a model launch the hinge of the story, and the ending.
A quotation card that turned out to be nobody's sentence was removed.

It also raised things only the two of you can settle:

1. **No labor, environmental or refusal scholarship is quoted.** Of the
   quotations on screen, most are your own or your co-presenter's from last
   year. One outside voice in the Net would change how that section lands.
   None was added, because it has to be a source you have read.
2. **The terms-of-use card names one company critically**, and that company
   competes with the one whose tool built this game. Cut it, balance it, or
   keep it knowingly.
3. **The butterfly needs an expert, not a close reader.** The script now says
   so. Decide whether to find out before MLA, or to leave it open on purpose.
4. **Refusal mostly lives inside the game.** Refusing the tools altogether
   gets one sentence.
5. **The show of hands can sound like a competence test** to people who have
   written code for decades. Consider how you ask it.

## What is real, what is draft, what is placeholder

**Real:** the engine, the seven shells, the sound, the room inputs, the
presenter window, the live quest rig (tested end to end with a scratch
folder), the repository self-reading, and the butterfly photograph
(Anastasia's own, from the demo repositories).

**Draft, to rewrite in your own voices:** every spoken line in
`js/script.js`. They are assembled from things each of you is on record
saying, but the phrasing is not yours yet.

**Rehearsal builds, unchecked:** the three quests in `quest/rehearsal/` were
made by sub-agents on 22 December 2026 from Project Gutenberg texts. Read
each `NOTES.md`. Replace them with your own rehearsals if you change the
quests.

**Not built:** nothing in the game calls a model. The agent in the battle
is a scripted loop that shows the shape of one. The only real agent is the
one you run for the quest.

## Check before anything goes on a screen

Each of these is also flagged in the beat's `note`, which the presenter
window shows.

- **Autumn 2026 readings** (Martin, Kirschenbaum, Mollick) are quoted from
  the Humanities and AI course slides, not from the originals. The slides
  give the same date, 9 November 2026, for both Kirschenbaum and Mollick.
  The script says Kirschenbaum's piece is a warning, on the strength of its
  title alone.
- **Who built the toolbox.** The script credits Voyant to Sinclair and
  Rockwell, Twine to Klimas, Tracery to Compton and Bitsy to Le Doux. Those
  names are from the agent's memory, not from your materials.
- **DHSI lines** given to John (Java in longhand, "multiple turns taken by
  the AI without human intervention", the time machine, kung fu) come from
  recaps that often do not name the speaker. Confirm who said what.
- **The Copilot terms line** ("for entertainment purposes only") is from the
  DHSI Day 1 recap. Confirm the current wording. It is a liability
  disclaimer, so do not present it as the product's purpose.
- **"Chocolate-covered broccoli."** Your Pragmatic Agents talk credits Brenda
  Laurel. The phrase is more often credited to Amy Bruckman (1999). The
  script now names nobody.
- **"A computer can never be held accountable."** The chain you have is
  Willison, via Fan. It is often traced to a 1979 IBM training slide.
- **"June ninth, Montréal, day two"** for the mid-course model launch is from
  the DHSI course index. Confirm the date.
- **The slop definition** is attributed as it was in the Pragmatic Agents
  talk. Confirm the source you want to name.
- **"I did not catch it. The agent that built this game did."** True as far
  as the agent knows: it found the same photograph under two species names
  in two of your repositories. Change the line if you already knew.
- **The butterfly can probably be checked after all.** The script says "we
  do not know" which label is right. On 23 December 2026 the agent noticed
  that the antenna tips in the photograph are turquoise. The Florida
  Wildflower Foundation calls those the species' "signature" for the Great
  Southern White, and the Alabama Butterfly Atlas lists them as a reliable
  marker. Somebody in the room may well say so. The open-world version now
  uses this. This version's script has not been changed: decide what you want
  beats `butterfly`, `judgment` and `check` to say.
- **Demo Day project titles** are from the public course page. Ask the
  participants before their work appears on an MLA screen.
- **The credits** name the tool that wrote the code, and say "we have not
  read every line; we read the ones that make claims." Both must be true
  when you say them.
- **The hand count from DHSI** ("about eight hands") is from the Day 4 recap.
- **The three rehearsed quests** have not been checked by a person.

## Files

| Path | What it is |
| --- | --- |
| `index.html`, `css/game.css` | The page and the frame around the game |
| `js/script.js` | The talk. Start here. |
| `js/shells-a.js`, `js/shells-b.js` | The seven games and the three cups |
| `js/game.js` | Camera, director, input, cards, clock, quest poller |
| `js/pix.js`, `js/audio.js` | Drawing kit and synthesized sound |
| `js/meta.js` | Generated: the repository's description of itself |
| `presenter.html` | The presenter window (Shift+N) |
| `quest/` | Live quest rig, prompts, and the three rehearsed builds |
| `tools/` | `build-meta.js` and `check.js` |
| `CLAUDE.md` | Instructions for any agent working on this. Its first eleven lines are read aloud in the talk. |
| `concept/` | The original treatment and zoom prototype. It describes an earlier plan to build this on a slide-deck engine. The game replaced that plan. |
| `fonts/` | Press Start 2P, VT323, Silkscreen (SIL Open Font License) |

## Decisions still open

1. **An outside voice in the Net.** See the skeptical read above.
2. **The terms-of-use card.** Keep, balance or cut.
3. **Naming DHSI participants' projects** on screen. Ask first.
4. **Live or replay.** The rig works. Whether to risk it in the room is a
   rehearsal decision.
5. **The quests.** The three here are playful and public-domain. Quests from
   your own research would land harder.
6. **The butterfly.** Find out, or leave it open on purpose.

## Sources

Everything quoted comes from the presenters' own materials: the MLA 2026
session transcript (Fan and Salter), the DHSI 2026 course recaps, the
Humanities and AI course slides, the Pragmatic Agents talk, the Critical
Making exercises, and the butterfly demo repositories.
