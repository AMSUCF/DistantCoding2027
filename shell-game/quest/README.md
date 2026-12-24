# The quest

At minute zero the room picks one of three "digital humanities projects no
one will fund." An agent builds it while the talk runs. At minute thirteen
the presenters open a door on what it made and ask the room to find what it
got wrong.

The game always says which of two things the room is looking at:

- **LIVE**: an agent is working right now, on a laptop in the room.
- **REPLAY**: nothing is live. The door opens on a build an agent made in
  rehearsal, kept in `quest/rehearsal/`.

It never shows one and calls it the other.

## The three quests

| Key | Quest | Source text | Rehearsed build |
| --- | --- | --- | --- |
| 1 | Every door in *Jane Eyre* (a concordance) | Project Gutenberg #1260 | `rehearsal/1/` |
| 2 | Dracula's paperwork (a finding aid) | Project Gutenberg #345 | `rehearsal/2/` |
| 3 | Who gets an epigraph in *Middlemarch* (a citation census) | Project Gutenberg #145 | `rehearsal/3/` |

Each rehearsal folder holds what the agent wrote, unedited:

- `index.html`: the page the door opens on.
- `build.py`: the script that did the counting, so anyone can check the method.
- `log.json`: the steps the agent says it took. The game shows these beside the door.
- `NOTES.md`: what the agent thinks is probably wrong. **Read this before the
  talk.** It is your list of things to find "live" in front of the room.

These three were built by sub-agents on 22 December 2026 while the game
itself was being written. Nobody has checked them. That is the point of the
door, but check them anyway before you stand up, so that you know at least
one real error in each.

To use your own quests, change `QUESTS` in `js/script.js`, replace the
rehearsal folders, and run `node tools/build-meta.js`.

## Running it live

You need the game served from a local web server (opening `index.html`
straight from the disk works for everything except LIVE).

1. In the repository folder: `python3 -m http.server 8000`, then open
   `http://localhost:8000` in the browser that is on the projector.
2. Make an empty folder for the agent and run `git init` in it.
3. In a second terminal: `node quest/watch.js /path/to/that/folder`.
   The badge on the right of the game turns to LIVE.
4. When the room shouts a number, press it, then start the agent in that
   folder with the matching prompt from `prompts.md`.
5. Each commit the agent makes fills in one piece of the ghost's shell.
6. At the door, the game shows `index.html` from the agent's folder.

The game only says LIVE while the watcher is still writing. If the watcher
dies, the badge drops back to REPLAY within fifteen seconds.

If the network drops, the agent stalls, or the page is not ready, press
**Shift+Q**. The game switches to REPLAY and says so. Stop the watcher with
Ctrl+C and the same thing happens by itself.

## Before the talk

- Run each quest live at least twice and time it. An agent should finish a
  first version in four to eight minutes. If it cannot, simplify the prompt.
- Decide who starts the agent and who keeps talking.
- Decide now what you will say if the live build is wrong in an embarrassing
  way. That outcome is the best version of the talk, if you are ready for it.
