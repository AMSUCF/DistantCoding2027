# Shell Game

**Distant Coding II: a talk the room plays.** A fifteen-minute game that is
also the MLA 2027 presentation on distant coding and the agentic humanities,
by Anastasia Salter and John Murray.

Open `index.html`. Press any key.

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

No framework, no library, no build step, no network. About 2,400 lines.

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

The whole script is in `js/script.js`: 80 beats, about 1,580 spoken words
(roughly eleven minutes of speech, leaving four for the room). Two passages
are marked `cut: true` and go first if you are behind: the committee joke in
the Guild, and reading the parser's source at the end.

## Written for a skeptical room

The audience is humanities faculty, many of whom distrust AI. The game is
built around that, not around persuading them otherwise.

- **It starts from agreement.** Shell 3 says the skeptics are right about
  chatbots, and that if chatbots were the whole story the talk would stop.
- **REFUSE is a move.** It is on every permission vote and on the scoreboard,
  and it changes what happens: refuse the upload and the game uses a model on
  the laptop.
- **Every level up names what you can no longer see.** The left-hand gauge
  keeps the list: the code, whose writing trained it, each step, who did
  what, the labor, the power and the water.
- **The talk goes quiet for the costs.** The Net has no music. It carries the
  accountability rule and the warning about labor from MLA 2026.
- **It never tells the room what it will be able to do.** The ending shows
  the hands from minute zero and does not ask for them again.
- **Nothing is revealed that we do not know.** The butterfly has two labels
  from two runs of the same demo on the same file. Which is right is not
  established, so the game does not say.
- **Quotations carry their sources on screen.** Presenters' own lines use
  "the agent" and "the model". Brand names appear only inside quotations and
  citations.
- **The credits are honest.** They are the commit log, the line count, and a
  statement the presenters must make true: what they did and did not read.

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
  the Humanities and AI course slides, not from the originals.
- **"The skill that survives the shift isn't syntax; it's judgment about
  evidence."** This is the DHSI Day 4 recap writer's sentence, not something
  either presenter said aloud. Decide whose it is before it is a card.
- **DHSI lines** given to John (Java in longhand, "multiple turns taken by
  the AI without human intervention", the time machine, kung fu) come from
  recaps that often do not name the speaker. Confirm who said what.
- **The Copilot terms line** ("for entertainment purposes only") is from the
  DHSI Day 1 recap. Confirm the current wording of the terms.
- **"June ninth, Montréal, day two"** for the mid-course model launch is from
  the DHSI course index. Confirm the date.
- **The slop definition** is attributed as it was in the Pragmatic Agents
  talk. Confirm the source you want to name.
- **Brenda Laurel** and "chocolate-covered broccoli": confirm the citation.
- **Demo Day project titles** are from the public course page. Ask the
  participants before their work appears on an MLA screen.
- **The credits line** "we have not read every line; we read the ones that
  make claims" must be true when you say it.
- **The hand count from DHSI** ("about eight hands") is from the Day 4 recap.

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

1. **Naming DHSI participants' projects** on screen. Ask first.
2. **How sharp Shell 3 is.** "If you hate chatbots the way I hate chatbots"
   and the terms-of-use card are pointed. Keep, soften, or sharpen.
3. **Live or replay.** The rig works. Whether to risk it in the room is a
   rehearsal decision.
4. **The quests.** The three here are playful and public-domain. Quests from
   your own research would land harder.
5. **Whose line is "judgment about evidence."**

## Sources

Everything quoted comes from the presenters' own materials: the MLA 2026
session transcript (Fan and Salter), the DHSI 2026 course recaps, the
Humanities and AI course slides, the Pragmatic Agents talk, the Critical
Making exercises, and the butterfly demo repositories.
