# Sunshine State Machine

**Distant Coding II: The Open World.** A 3D comedy set in an invented Central
Florida, and also a ten-minute talk about distant coding and the agentic
humanities. By Anastasia Salter and John Murray, who are its two leads. Made
for MLA 2027.

Open `index.html` in a browser: on a laptop for the talk, on a phone or tablet to
play. No installation, no network.

- **AUTOPILOT** plays the talk by itself in exactly ten minutes. You talk
  along with it.
- **TAKE THE WHEEL** is the same world, playable: drive, walk, argue with
  colleagues, run missions.

You can cross from one to the other at any time, including during the talk.

## The story

Your talk is across town, a hurricane named ELIZA is on the way, and the car
has no roof. Each stop is one way of coding, and the car gains (and loses)
absurd hardware as you go:

| | Stop | What a person does | What the cone game says the expertise is |
| --- | --- | --- | --- |
| 1 | Lot D, the campus | TYPE | Syntax |
| 2 | Toolbox Row, the food trucks | CLICK | The toolmaker |
| 3 | Prompt & Go, the drive-thru | PASTE | Nothing |
| 4 | I-4 (EVENTUALLY) | APPROVE | The plan |
| 5 | Synergy Kingdom, the theme park | ORCHESTRATE | Context |
| 6 | Downtown, in the storm and the eye | JUDGE | |
| 7 | Keynote Plaza, the next morning | READ | Judgment. It was never under a cone. |

The worry about the future of programming is the plot, not a slide: the
career ladder with its bottom rungs gone, the computer science graduate who
did everything right, the toolmaker whose four years were rebuilt in an
afternoon, the CODE BOOTCAMP that goes into the sinkhole, the driver who is
now "a very well-paid Yes button", LEARN TO CODE billboards repapered at
every stop, and a cone of uncertainty whose card quotes the real National
Hurricane Center: hazards can occur outside the cone. Seventy years of real,
dated forecasts that programmers were finished sit in the middle.

Nobody is persuaded of anything. The score is QUESTIONS HEARD.

## Running the talk

| Key, in autopilot | Does |
| --- | --- |
| Space | Hold, and go on. Holding stops the clock. |
| Right, Page Down | Next beat. A clicker works. |
| Left, Page Up | Back one beat |
| Shift + arrows | Next or previous stop |
| 1 2 3 | Answer for the room. The third answer is always a refusal. |
| Shift + N | Presenter window: your line, the next two, notes, how far ahead or behind you are |
| [ and ] | Sound down and up |
| Shift + M | Sound off and on |
| T, or W A S D | Take the wheel |
| Esc | Pause |

`index.html?auto=0` starts the talk at once; `?auto=240` starts it four
minutes in. `presenter.html?rehearse=1` is the script and the clock without
the game, for practising on a train, and `presenter.html?print` prints it.

A vote nobody answers is recorded as "the default ran", and the total stays
ten minutes whatever the room does.

**Before the day,** on the laptop and projector you will use:

- Plug the laptop in. On battery, or in Low Power Mode (Mac) or Energy Saver
  (Windows), many laptops show half as many pictures a second.
- On a Windows laptop with two graphics cards, choose the fast one for your
  browser: Settings, System, Display, Graphics, High performance.
- Load the page and wait for the bar to finish. Nearly everything is drawn once
  behind that bar, so that little is met for the first time in the middle of a
  sentence. (On a very slow machine the last part of this is cut short, and the
  pause screen says so. The whole bar can still take half a minute or more.)
  Keep the page open until you speak.
- Click once in the window, because browsers keep sound off until somebody
  clicks.
- Let AUTOPILOT run through I-4 and the storm, the heaviest parts, then press
  Esc. The pause screen says how many pictures a second you are getting and
  whether anything was made simpler to keep them even. The presenter window
  shows the same line under the clock.
- On the title screen choose AUTOPILOT for the talk. GO ON returns to where a
  rehearsal stopped.

**If it cannot keep up,** it makes the picture simpler by itself, in small steps.
If that is not enough, it shows every second picture, which is an even 30 a
second on most screens, before it will let the picture stumble. You can also
choose LOW. None of this has been tried on a real
graphics card, projector, phone or tablet: the numbers come from a computer
without a graphics card, so your own try is the first real one.

You can start AUTOPILOT and hold on the title with Space while you are being
introduced. If the page is reloaded in the middle, the title screen offers to
go on from where you were, with the room's answers kept, for fifteen minutes.

## Playing it

| Key | Does |
| --- | --- |
| W A S D, arrows | Walk or steer |
| Mouse, right stick | Look |
| Shift / Space | Run / jump or handbrake |
| E | Use, talk, get in, get out |
| Tab | Swap between the two of you |
| F / R | Syllabus cannon / read something (it calms Reviewer 2) |
| Q / H / C | Radio / horn / camera |
| M / J | Map / questions heard |
| P / Esc | Back to autopilot / pause |

### On a phone or tablet

A phone works held either way, and shows more on its side. An iPhone or iPad
needs iOS 16.4 or later; an older one is told so.

| Finger | Does |
| --- | --- |
| Left thumb, anywhere on the left half | Walk; push all the way to run. In a car, steer. |
| Right thumb, anywhere on the right half | Drag to look around |
| Yellow words | Tap them: GET IN, TALK TO and so on |
| JUMP, PAPERS | On foot |
| GAS, BRAKE, HORN, DRIFT | In a car. Slide from GAS to BRAKE without lifting. |
| The round button, top right | Map, radio, reading, the other professor, camera, pause, and leaving a job |
| The little map | Tap for the big one |

START THE CAR; is still typed, but the words are there to tap. The semicolon is
its own button, because it is still the whole problem. On autopilot, tap the
picture for back, hold, next, TAKE THE WHEEL and PAUSE, and tap an answer to vote.

A laptop with a touch screen shows these buttons once somebody touches the
screen, and puts them away at the next key press.

Going to the autopilot does not lose your game. Take the wheel again and what
you had done and heard is still there.

## Making it yours

- **Every word** is in `js/story.js`. All spoken lines are drafts for you to
  rewrite. The timing adjusts itself; it warns above 150 words a minute.
- **The two of you.** Anastasia's look follows the avatar in earlier projects
  (short blond quiff, round glasses, loud purple button-up). John's follows a
  photograph (tousled brown hair, thin glasses, a white shirt with a winter
  print). The photograph shows neither jeans, shoes nor height, so those are
  guesses. Both shirt prints are our own drawings. Change anything on the
  WARDROBE screen, which gives you the lines to paste into `js/cast.js`.
- After any change: `node tools/check.js`, and with
  `--pictures <folder>` for a picture of every beat.

## Check before you say it on a stage

- **The butterfly.** The autopilot now says the photograph shows a Great
  Southern White, because the antenna tips are blue. The agent noticed that
  and looked it up; ask somebody who knows butterflies.
- **John's line in CLICK** ("In June, in front of a class, I said it out loud:
  what did I do with my life all those years?") is from a DHSI recap. Confirm it
  or change it. So is the line on John's name card: "Has read some of the code."
- **Anastasia's line in JUDGE** ("I could have been the one who told you to
  learn to code. I'm sorry.") is a draft of an apology. Say it only if it is true.
- **"June ninth, Montréal"** for the model launch is from the course index.
- **James Martin, 1982:** the wording on the forecast card needs checking
  against a library copy.
- **Studies.** The employment and skills findings on the paired cards are
  quoted with their authors' own cautions. Check for newer versions.
- **The 2025 forecast** comes from the head of the company whose tool wrote this
  game. The card says so. The presenter note has the next sentence of that speech.
- **"We have not read every line. We read the ones that make claims"** is in
  the credits. It has to be true on the day.
- Every note marked VERIFY appears in the presenter window.

## What is invented and what is real

Invented: the county, the storm, the bill, the theme park, and every
character except the two of you. Real: the quotations, the forecasts, the
sentence on the cone card, the three rehearsed builds behind the quest doors,
the photograph, and the instructions file the car's screen shows.

This is an original game in the open-world genre. It has no names,
characters, maps, music or graphics from any existing one.

## What else is in this repository

| Path | What it is |
| --- | --- |
| `index.html`, `presenter.html`, `js/`, `css/`, `fonts/`, `vendor/` | This game |
| `images/`, `quest/rehearsal/` | The butterfly photograph, and the three rehearsed builds behind the quest doors |
| `tools/check.js` | Plays the whole talk in a real browser and fails on any error |
| `CLAUDE.md` | Instructions for any agent working on this. Its first eleven lines are shown in the talk. |
| `shell-game/` | *Shell Game*, the first version of the talk, complete and unchanged: open `shell-game/index.html`. It needs no 3D, so it is also the fallback. |

The 3D is drawn with three.js (`vendor/`, MIT licence). Font licences are in
`fonts/LICENSES.txt`. Everything else, including the music, is made by the
code when the page opens.
