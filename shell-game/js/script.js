/* script.js: the talk.
   One beat is one press. A beat can move the camera to a shell (sh), give a
   presenter a line (who, say), make the game do something (do), put a card
   in front of the room (card), and ask the room for a number (input).

   EVERY SPOKEN LINE HERE IS A DRAFT for Anastasia Salter and John Murray to
   rewrite in their own voices. Lines in quotation cards are quoted from the
   sources named on the card. `note` is for the presenters only. */
'use strict';

const A = 'SALTER', J = 'MURRAY';
const sAt = () => G.s.attract, sP = () => G.s[0], sL = () => G.s[1], sD = () => G.s[2], sB = () => G.s[3], sM = () => G.s[4], sN = () => G.s[5], sR = () => G.s[6];
const vote = (k) => G.room.votes[k] || 0;

/* Three projects no one will fund. Each has a rehearsed build in quest/rehearsal/,
   made by an agent from a public-domain text. Swap in your own before the talk. */
const QUESTS = [
  { t: 'EVERY DOOR IN JANE EYRE', d: 'A concordance nobody asked for: each time a door opens, shuts or locks.', s: 'MAKE A CONCORDANCE OF EVERY DOOR IN JANE EYRE' },
  { t: 'DRACULA\u2019S PAPERWORK', d: 'A finding aid for a novel made of documents: every diary, letter and telegram.', s: 'BUILD A FINDING AID FOR EVERY DOCUMENT IN DRACULA' },
  { t: 'WHO GETS AN EPIGRAPH', d: 'A census of who George Eliot quotes at the head of each chapter of Middlemarch.', s: 'COUNT WHO GETS QUOTED IN THE EPIGRAPHS OF MIDDLEMARCH' }
];
const quest = () => QUESTS[(G.room.quest || 1) - 1];

const DEMO_DAY = [
  ['btscan', 'who is broadcasting in this room?'], ['Evil I', 'unreliable narrators in 18th-century texts'],
  ['Penny Runner', 'a very good dog adventure'], ['UMN Ed Tech Transparency', 'campus AI rules, every answer sourced'],
  ['Smash the Patriarchy', 'each monster is a word'], ['Feminist Theory into Practice', 'a problem in, something built out'],
  ['A Local Patent Database', '12M+ patents on your own machine'], ['Archive Prep Tools', 'no audio or data leaves your Mac'],
  ["Pixel's Code Quest", 'learn Python alongside a cat'], ['CMA Education Search', 'museum artworks matched to curriculum']
];

const BEATS = [
  /* ---------- 00:00 INSERT PROMPT ---------- */
  { id: 'attract', sec: 'INSERT PROMPT', at: 0, sh: 'attract', note: 'Any key starts the clock and the sound. Shift+M mutes.' },
  { id: 'welcome', sh: 'attract', who: A, say: 'This is Distant Coding II. Last year in this slot, Lai-Tze Fan and I built two things live. This year the talk is a game. It runs fifteen minutes, and it has started counting.',
    do() { G.startClock(); Attract.act.scores(sAt()); } },
  { id: 'hands', sh: 'attract', who: J, say: 'First, a count. Hands up if you could write a program from scratch, something past Hello World, without AI.',
    card: () => ({ k: 'count', title: 'HOW MANY HANDS?', sub: 'A program from scratch, past Hello World, without AI.', key: 'hands0', foot: 'We asked this at DHSI in June. About eight hands went up.' }),
    input: { type: 'count', key: 'hands0' }, note: 'Type the number of hands. Backspace corrects it. Then advance.' },
  { id: 'moves', sh: 'attract', who: A, say: "We have saved that number. If you walked in skeptical, stay that way. The game has a verb for you, and it counts. You can also refuse the whole thing. We will not argue you out of it.",
    card: { k: 'note', pos: 'low', title: 'THE ROOM HAS THREE MOVES', body: '<b>1</b> APPROVE &nbsp;&nbsp; <b>2</b> READ FIRST &nbsp;&nbsp; <b>3</b> REFUSE', foot: 'Shout a number when the game asks.' } },
  { id: 'quest', sh: 'attract', who: J, say: 'One more thing. Pick a digital humanities project no one will fund. Shout a number. It goes to an agent on my laptop, and we open the door at minute thirteen.',
    card: () => ({ k: 'vote', title: 'A PROJECT NO ONE WILL FUND', key: 'quest', pos: 'low', opts: QUESTS.map(q => q.t + '<small>' + q.d + '</small>') }),
    input: { type: 'pick', key: 'quest', n: 3 }, note: 'Press 1, 2 or 3. John starts the matching prompt on the second laptop. See quest/README.md.' },
  { id: 'con', sh: 'attract', who: A, say: "Those three cups are a shell game. It is a con, so somebody is running the table. One question, all the way up: where is the expertise hiding now?",
    do() { G.fx.ghost = true; } },

  /* ---------- 01:00 SHELL 1: THE PARSER ---------- */
  { id: 'parser', sec: 'THE PARSER', at: 60, sh: 0, who: A, say: 'For most of the history of digital humanities, this was the door. A blinking cursor, and a machine that knew its own language and nothing about what you wanted.',
    do() { Parser.act.print(sP(), ['DISTANT CODING', 'An interactive fiction for one scholar.', '', 'You are standing at a command line. There is a corpus here.', ''], 'h'); },
    note: 'This parser is real. Type anything and press Enter. The arrow key types the scripted line for you.' },
  { id: 'make', sh: 0, who: J, say: 'So you ask it for what you want.', do() { Parser.act.type(sP(), 'make a word cloud'); } },
  { id: 'please', sh: 0, who: J, say: 'You ask nicely.', do() { Parser.act.type(sP(), 'please'); } },
  { id: 'die', sh: 0, who: J, say: 'So you learn its language instead. I was graded on Java written in longhand, on paper. One typo.',
    do() { Parser.act.type(sP(), 'import pandsa'); }, note: 'DHSI Day 4: "I\'m not subjecting any of my humanities students to that hazing."' },
  { id: 'fan', sh: 0, who: A, say: 'Lai-Tze Fan named the questions this screen made us ask. Notice that none of them is about the project.',
    card: { k: 'quote', text: 'Can I code this? Do I have the skills to code this? Who do I have to hire to code this?', cite: 'Lai-Tze Fan, “Distant Coding for the Digital Humanities,” MLA 2026' } },
  { id: 'cups1', sh: 0, who: A, say: "Round one. The table says: syntax. Those of you who wrote code in those years know syntax was the toll, not the work. The work was deciding what to count.",
    cups: { round: 'ROUND 1: THE PARSER YEARS', word: 'SYNTAX', sub: 'SAYS THE TABLE', under: 1 } },

  /* ---------- 02:30 SHELL 2: THE TOOLBOX ---------- */
  { id: 'lab', sec: 'THE TOOLBOX', at: 150, sh: 1, who: J, say: 'Pull back.', lost: 'THE CODE' },
  { id: 'lab-look', sh: 1, who: A, say: "The parser was on a monitor in a lab. Colleagues built us a kinder room: Sinclair and Rockwell\u2019s Voyant, Klimas\u2019s Twine, Compton\u2019s Tracery, Le Doux\u2019s Bitsy. I love this room. I still teach in it.",
    do() { Lab.act.use(sL(), 'LOOK AT', 'MONITOR', null, 96); },
    note: "This room is clickable: a verb, then a thing. VERIFY the four attributions (St\u00e9fan Sinclair and Geoffrey Rockwell; Chris Klimas; Kate Compton; Adam Le Doux): they come from the agent\u2019s memory, not from your materials." },
  { id: 'lab-voyant', sh: 1, who: A, say: 'You click a verb and a thing, and it works. Anything works, as long as the verb bar thought of it first.',
    do() { Lab.act.use(sL(), 'USE', 'VOYANT', null, 180); } },
  { id: 'lab-grant', sh: 1, who: J, say: 'Then you try the thing you actually came for.',
    do() { Lab.act.use(sL(), 'USE', 'GRANT APPLICATION', 'PROJECT', 200); Lab.act.ghosts(sL(), ['YOUR PROJECT']); } },
  { id: 'lab-ghosts', sh: 1, who: A, say: 'In our course we call that a ghost: the project a scholar wants to exist. The shell is whatever software it finally gets to wear. Everybody in this room has a ghost.',
    do() { Lab.act.ghosts(sL(), ['AN ARCHIVE', 'AN EDITION', 'A MAP', 'A CORPUS']); } },
  { id: 'lab-fair', cut: true, sh: 1, who: A, say: 'Be fair to this room. Constraints teach, and I still assign them. But somebody else decided which questions you were allowed to ask.', note: 'THIRD ON THE CUT LIST.' },
  { id: 'cups2', sh: 1, who: J, say: "Round two. The table says: the toolmaker. The toolmakers were our colleagues.",
    cups: { round: 'ROUND 2: THE TOOLBOX YEARS', word: 'THE TOOLMAKER', sub: 'SAYS THE TABLE', under: 2 } },

  /* ---------- 04:00 SHELL 3: THE CHATBOT ---------- */
  { id: 'desk', sec: 'THE CHATBOT', at: 240, sh: 2, who: J, say: 'Pull back again.', lost: 'WHOSE WRITING TRAINED IT' },
  { id: 'desk-chat', sh: 2, who: A, say: 'The lab was a window on a desktop. It is 2023 and there is a new window open. If you hate chatbots the way I hate chatbots, you are in the right session.',
    do() { Desk.act.chat(sD(), 'YOU', 'make me a word cloud'); Desk.act.chat(sD(), 'BOT', 'Certainly! Here you go:', ['import pandsa as pd', 'df.wordcloud()']); Desk.act.box(sD()); } },
  { id: 'desk-slot', sh: 2, who: A, say: 'You pull the lever and you see what comes out.',
    do() { Desk.act.pull(sD(), ['SLOP', 'SLOP', 'ALMOST']); },
    card: { k: 'quote', pos: 'left', text: 'AI slop is something that requires less effort to produce than it does to consume.', cite: 'A definition that circulated on Bluesky. See Furze, “The Effort Economy of Slop.”' },
    note: 'The reels are clickable. Pull as often as you like.' },
  { id: 'desk-lap', sh: 2, who: J, say: 'Now watch the human. Copy the code. Paste it. Run it. Copy the error. Paste that.',
    do() { Desk.act.lap(sD()); Desk.act.chat(sD(), 'YOU', 'error on line 1'); Desk.act.chat(sD(), 'BOT', 'I apologize! Try this:', ['import pandas as pd', 'df.word_cloud()']); } },
  { id: 'desk-lap2', sh: 2, who: J, say: 'There was already a loop in 2023. You were it.',
    do() { Desk.act.lap(sD()); Desk.act.chat(sD(), 'YOU', 'error on line 2'); Desk.act.chat(sD(), 'BOT', 'I apologize for the confusion!'); } },
  { id: 'desk-terms', sh: 2, who: A, say: "The pitch to our campuses was chocolate-covered broccoli: the same vegetable with a chatbot poured over it. Here is a phrase from one licensed chatbot\u2019s own terms of use.",
    card: { k: 'quote', pos: 'left', text: 'for entertainment purposes only', cite: 'Microsoft Copilot terms of use, as read aloud at DHSI 2026' },
    note: "VERIFY the current wording of the Copilot terms. It is a liability disclaimer: do not present it as what the product is for. \u201cChocolate-covered broccoli\u201d: your Pragmatic Agents talk credits Brenda Laurel; it is more often credited to Amy Bruckman (1999). Check before naming anyone. This is the only card that criticizes a company by name: decide whether that is fair, given which tool built this game." },
  { id: 'cups3', sh: 2, who: A, say: "Round three. The table says: prompt engineering. Lift any cup you like. Nothing. It was never a skill, and on that the skeptics in this room were right.",
    cups: { round: 'ROUND 3: THE CHATBOT YEARS', word: 'NOTHING', sub: 'THE TABLE SAYS "PROMPT ENGINEERING"', empty: true } },

  /* ---------- 05:45 WE INTERRUPT THIS TALK ---------- */
  { id: 'broadcast', sec: 'BROADCAST', at: 345, sh: 2, who: J, say: 'Sorry. This happened to us. June ninth, Montr\u00e9al, day two of our DHSI course. A new model launched over lunch.',
    do() { G.fx.broadcast = true; sfx('alarm'); } },
  { id: 'syllabus', sh: 2, who: A, say: 'Every time that happens I rewrite half a syllabus. That is a labor story, not a product story, and we are coming back to it.',
    do() { G.fx.broadcast = true; G.fx.toast = "THE PRESENTERS' SYLLABUS IS OUT OF DATE"; } },

  /* ---------- 06:00 SHELL 4: THE AGENT ---------- */
  { id: 'battle', sec: 'THE AGENT', at: 360, sh: 3, who: J, say: "The launches will keep coming. The change that matters is older than that one, and it is not a better chatbot. Pull back.", lost: 'EACH STEP IT TOOK', do() { G.fx.broadcast = false; G.fx.toast = ''; } },
  { id: 'willison', sh: 3, who: J, say: "This is Simon Willison\u2019s definition, which Fan gave this room last year. Read it as a description of someone playing a text adventure. Look. Take. Use. Look again.",
    card: { k: 'quote', text: 'an LLM agent that runs tools in a loop to achieve goals', cite: 'Simon Willison, as quoted by Lai-Tze Fan, MLA 2026' } },
  { id: 'folder', sh: 3, who: A, say: 'Our demo all year: eight photographs of butterflies from my hikes in Florida, with names like Screenshot 2026-03-12 122511. No labels. No alt text.',
    do() { Battle.act.start(sB()); } },
  { id: 'party', sh: 3, who: J, say: 'Meet the party: Read, Search, Write, Bash. They take their turns without us. Now look at our menu. Plan, approve, interrupt, rewind. Typing code is not on it.',
    do() { Battle.act.run(sB(), 4); }, note: 'The menu is clickable.' },
  { id: 'vote1', sh: 3, who: A, say: 'It is asking permission. Room: one, approve. Two, read it first, which costs us ten seconds. Three, refuse.',
    do() { Battle.act.ask(sB(), 'WRITE asks permission to rename 8 of your files.'); },
    card: () => ({ k: 'vote', title: 'WRITE WANTS TO RENAME 8 FILES', key: 'rename', pos: 'high', opts: ['APPROVE', 'READ FIRST<small>costs ten seconds of this talk</small>', 'REFUSE'] }),
    input: { type: 'vote', key: 'rename', n: 3 } },
  { id: 'vote1-result', sh: 3, who: J,
    say: () => ['No answer, so the default ran, and the default is yes. Eight files renamed.', 'Approved. Eight files renamed. None of us looked at the new names.',
      'Here is what it wants to do. Ten seconds. Read.', 'Refused. The files keep their names, and if they get labels, a person writes them. For eight photographs that may be the right call. To show you what you turned down, we play on as a room that said yes.'][vote('rename')],
    card: () => (vote('rename') === 2 ? { k: 'read', title: 'WHAT IT WANTS TO DO', pos: 'high', secs: 10,
      lines: ['rename  "Screenshot 2026-03-12 122511.png"', '    to  "cabbage-white.png"', 'rename  7 more files the same way', 'write   alt-text.md', 'write   butterfly-catalog.md'] } : null),
    do() { if (vote('rename') === 3) Battle.act.menu(sB(), 1, 'REFUSED. The files keep their names.'); else Battle.act.run(sB(), 4); } },
  { id: 'vote2', sh: 3, who: J, say: 'The next one matters more. Search wants to send your photographs to somebody else\u2019s computer to identify them.',
    do() { Battle.act.ask(sB(), 'SEARCH asks to upload 8 photos to an outside service.'); },
    card: () => ({ k: 'vote', title: 'SEARCH WANTS TO UPLOAD YOUR 8 PHOTOS', key: 'upload', pos: 'high', opts: ['APPROVE', 'READ FIRST<small>costs ten seconds of this talk</small>', 'REFUSE'] }),
    input: { type: 'vote', key: 'upload', n: 3 } },
  { id: 'vote2-result', sh: 3, who: J,
    say: () => ['No answer, so the default ran. Your photographs are on a server you will never see.', 'Approved. Your photographs are now on a server you will never see.',
      'Ten seconds. This is everything the prompt tells you.', 'Refused. Nothing leaves this room, and the photographs can wait for somebody who knows butterflies. To show you what you turned down, we play on as a room that said yes.'][vote('upload')],
    card: () => (vote('upload') === 2 ? { k: 'read', title: 'WHAT IT WANTS TO DO', pos: 'high', secs: 10,
      lines: ['send    8 photographs', '  to    a company\u2019s servers', ' who can see them:   see their terms of service', ' how long they keep them:   see their terms of service', 'or      use a model on this laptop (slower)'] } : null),
    do() { if (vote('upload') === 3) Battle.act.menu(sB(), 1, 'REFUSED. Nothing leaves the room.'); else Battle.act.run(sB(), 4); } },
  { id: 'rewind', sh: 3, who: J, say: 'When it goes wrong, and it does: git is basically a time machine for your agents. Every save point is a commit.',
    do() { Battle.act.run(sB(), 2); Battle.act.rewind(sB()); } },
  { id: 'nohands', sh: 3, who: A, say: 'Now watch what we do.', do() { Battle.act.back(sB(), true); Battle.act.loop(sB(), true); }, auto: 4200, skipTo: 'interrupt',
    note: 'Both of you step away from the laptop. The game advances itself for about twelve seconds. Any key interrupts.' },
  { id: 'nohands2', sh: 3, who: '', say: '(The presenters have stepped away from the keyboard.)', do() { Battle.act.loop(sB(), true); }, auto: 4200, skipTo: 'interrupt' },
  { id: 'nohands3', sh: 3, who: '', say: '(The game is playing itself. Any key interrupts it.)', do() { Battle.act.loop(sB(), true); }, auto: 4200, skipTo: 'interrupt' },
  { id: 'interrupt', sh: 3, who: J, say: 'Interrupt. That is what agentic means: multiple turns taken by the AI without human intervention. It should feel a little uncomfortable.',
    do() { Battle.act.interrupt(sB()); Battle.act.back(sB(), false); } },
  { id: 'victory', sh: 3, who: A, say: "Eight photographs, eight names, alt text, a catalog page, in minutes. Hold on to that fanfare. On another day the same loop gave one of these photographs a different name, and it played the same fanfare.",
    do() { Battle.act.victory(sB()); } },
  { id: 'cups4', sh: 3, who: J, say: "Round four. The table says: the plan. What you asked for, what you allowed, and when you stopped it.",
    cups: { round: 'ROUND 4: THE AGENT YEARS', word: 'THE PLAN', sub: 'SAYS THE TABLE', under: 0 } },

  /* ---------- 08:30 SHELL 5: THE GUILD ---------- */
  { id: 'map', sec: 'THE GUILD', at: 510, sh: 4, who: A, say: 'Pull back.', lost: 'WHO DID WHICH PART' },
  { id: 'mcp', sh: 4, who: J, say: "That battle was one tile on a map. The bridges are a protocol called MCP. Its marketing calls it the USB-C for AI. In practice it is one plug into your Zotero library, a repository, a hub of open models.",
    do() { MapShell.act.show(sM(), 'bridges'); }, note: 'Islands and towers are clickable.' },
  { id: 'skills', sh: 4, who: J, say: 'The towers are skills. A skill is a text file of instructions the agent picks up when it needs it. Remember the Matrix: I know kung fu. That is skills.',
    do() { MapShell.act.show(sM(), 'towers'); } },
  { id: 'claude-md', sh: 4, who: A, say: "Here is one. It is the instructions file in this game\u2019s own repository, under the name our tool looks for. It is prose, written to a reader, and you can judge it as prose.",
    card: () => ({ k: 'file', name: 'CLAUDE.md', lines: (typeof META !== 'undefined' ? META.texts['CLAUDE.md'] : ['(run tools/build-meta.js)']).slice(0, 12), foot: 'The real file. It is in the repository.' }) },
  { id: 'scouts', sh: 4, who: J, say: "The scouts are sub-agents: a copy goes off, does one job, and reports back. And the road has six stops: brainstorm, spec, plan, build, review, finalize.",
    do() { MapShell.act.show(sM(), 'scouts'); MapShell.act.show(sM(), 'road'); } },
  { id: 'demo-day', sh: 4, who: A, say: "In June we spent five days with a room of humanists. Eight hands, remember. This is what they built. It is all public, and we have not checked all of it. Please do.",
    do() { MapShell.act.carry(sM()); },
    card: { k: 'list', title: 'DHSI 2026 DEMO DAY', items: DEMO_DAY, cols: 2, foot: 'Built in one week, by humanists. All public. Not audited by us.' },
    note: 'ASK the participants before their project titles go on an MLA screen.' },
  { id: 'local', sh: 4, who: A, say: "That village with its own generator is a model running on a laptop. A data center trained it, once. Running it needs none, and what you give it stays in the room.",
    do() { MapShell.act.show(sM(), 'village'); },
    card: { k: 'quote', pos: 'top', text: 'these harnesses and local models would still exist if the rest of it shut down tomorrow', cite: 'Salter, “Pragmatic Agents”' } },
  { id: 'mollick', cut: true, sh: 4, who: J, say: 'For anyone here who sits on committees: Ethan Mollick let a team of agents run for twelve days. They invented governance. We felt seen.',
    card: { k: 'quote', text: 'By the next morning there was a rule book (I never asked for one) with 84 sections. Rules were added as the AI encountered issues, and no text was ever cut. After twelve days, it had 204 sections and 87,500 words.', cite: 'Ethan Mollick, One Useful Thing, Nov. 9, 2026' },
    note: "FIRST ON THE CUT LIST. Quoted from the Week 14 slide; check it against the original, add the post\u2019s title to the citation, and check the date (the slides give Nov. 9, 2026 for this and for Kirschenbaum)." },
  { id: 'cups5', sh: 4, who: A, say: "Round five. The table says: context. The file somebody wrote for it to read. That is a writing problem.",
    cups: { round: 'ROUND 5: THE GUILD YEARS', word: 'CONTEXT', sub: 'SAYS THE TABLE', under: 2 } },

  /* ---------- 10:30 SHELL 6: THE NET ---------- */
  { id: 'net', sec: 'THE NET', at: 630, sh: 5, snd: 'net', who: A, say: 'Pull back once more. And stop the music.', lost: 'THE LABOR. THE POWER. THE WATER.', do() { sfx('hush'); } },
  { id: 'unseen1', sh: 5, snd: 'net', who: A, say: "This is distant coding at full distance. Here is what the distance costs. From here you cannot see the code.",
    do() { Net.act.unseen(sN(), 1); } },
  { id: 'unseen2', sh: 5, snd: 'net', who: A, say: "You cannot see whose writing trained the model. Some of it is yours, and nobody asked. You cannot see each step it took, or which part was done by whom.",
    do() { Net.act.unseen(sN(), 4); } },
  { id: 'unseen3', sh: 5, snd: 'net', who: A, say: "You cannot see the labor, the power and the water, or the bill. And you cannot see who answers for any of it.",
    do() { Net.act.unseen(sN(), 7); } },
  { id: 'accountable', sh: 5, snd: 'net', who: J, say: 'There is an old rule of computing for that last one.',
    do() { Net.act.unseen(sN(), 7); },
    card: { k: 'quote', pos: 'low', text: 'A computer can never be held accountable. Therefore, a computer must never make a management decision.', cite: 'An older principle of computing, quoted by Simon Willison (via Fan, MLA 2026)' },
    note: "The chain you have is Willison, via Fan. The line is often traced to a 1979 IBM training slide: VERIFY before you name an origin." },
  { id: 'labor', sh: 5, snd: 'net', who: A, say: "This is how I ended last year. It is a prediction about what will be asked of you, not advice about what you should do. I would be glad to be wrong.",
    do() { Net.act.unseen(sN(), 7); },
    card: { k: 'quote', pos: 'low', text: 'If you\u2019re not using agentic workflows for some of the things you do, you can still expect the labor expectations to increase around you.', cite: 'Salter, MLA 2026' } },
  { id: 'boss', sh: 5, snd: 'net', who: J, say: 'So here is the boss of this game. It is perfectly polite. I ask it one question.',
    do() { Net.act.unseen(sN(), 7); Net.act.boss(sN()); } },
  { id: 'boss1', sh: 5, snd: 'net', who: J, say: 'I try the menu. Plan.', do() { Net.act.ask(sN(), 0); } },
  { id: 'boss2', sh: 5, snd: 'net', who: J, say: 'Approve.', do() { Net.act.ask(sN(), 1); } },
  { id: 'boss3', sh: 5, snd: 'net', who: J, say: 'Rewind.', do() { Net.act.ask(sN(), 2); } },
  { id: 'evidence', sh: 5, snd: 'net', who: A, say: "None of those verbs work on it, and nothing in this game pays for what is on that list. There is one thing we can still do, and this room trains people to do it.",
    do() { Net.act.evidence(sN()); } },
  { id: 'dive', sh: 0, snd: 'net', verb: 5, zoomMs: 5200, who: J, say: 'Show me the evidence.',
    do() { Parser.act.clear(sP()); Parser.act.mode(sP(), 'old');
      Parser.act.print(sP(), ['> SHOW ME THE EVIDENCE', '', 'Opening the folder the agent labeled.', ''], 'i');
      Parser.act.print(sP(), ['> OPEN "Screenshot 2026-03-12 122511.png"', ''], 'i');
      Parser.act.print(sP(), ['This is image 8 of 8. A label was written for it.', 'Nobody in this room has checked it.', '']); } },
  { id: 'butterfly', sh: 0, snd: 'net', verb: 5, who: A, say: 'Photograph eight. One run of our demo called it a Cabbage White. Another run, on the same file, byte for byte, called it a Great Southern White. Both wrote confident alt text.',
    card: () => ({ k: 'photo', src: 'images/screenshot-8.jpg', alt: 'A white butterfly with folded wings perched on a green stem.', key: 'butterfly',
      opts: ['CABBAGE WHITE<small><i>Pieris rapae</i> \u00b7 from one run of our demo</small>', 'GREAT SOUTHERN WHITE<small><i>Ascia monuste</i> \u00b7 from another run, same file</small>', 'I WOULD HAVE TO CHECK'] }),
    input: { type: 'vote', key: 'butterfly', n: 3 }, note: 'Let the room vote 1, 2 or 3. There is no reveal. The two files in the repos are identical.' },
  { id: 'judgment', sh: 0, snd: 'net', verb: 5, who: A, say: "We will not tell you, because we do not know. Both labels sat in my own repositories. I did not catch it. The agent that built this game did, and it cannot say which is right either.",
    note: 'True as far as the agent knows: it found the two identical files under two species names while reading your repositories. Change this line if you already knew.' },
  { id: 'check', sh: 0, snd: 'net', verb: 5, who: J, say: "Checking it is not close reading. It is a field guide, a range map, and somebody who knows butterflies, and it takes longer than the label took to write. By our own definition, that label is slop until somebody does." },
  { id: 'students', sh: 0, snd: 'net', verb: 5, who: A, say: "And I do not know how a student learns to check without first doing the slow work the agent now does for them. I would like this room\u2019s help with that.",
    note: 'A draft of an admission. Say what you actually think here. This room will be waiting for it.' },
  { id: 'cups6', sh: 0, snd: 'net', verb: 5, who: J, say: "Last round. Lift them all. It was never under a cup. Whoever is selling cups this year will tell you otherwise. It stayed where it was: with the reader.",
    cups: { round: 'LAST ROUND', word: 'JUDGMENT', sub: 'IT WAS NEVER UNDER A CUP', empty: true, gold: true } },

  /* ---------- 12:30 THE SHELL (the parser, from the other side) ---------- */
  { id: 'wake', sec: 'THE SHELL', at: 750, sh: 0, snd: 'parser', verb: 5, who: J, say: 'One room left, and it is the first one. But you are not the player now. You are the agent.',
    do() { Parser.act.clear(sP()); Parser.act.mode(sP(), 'wake'); Parser.act.print(sP(), ['You wake up. You have amnesia.', "This is someone else's computer.", 'There is a CLAUDE.md here.', ''], 'h'); },
    note: 'Still a real parser. In this mode it takes LOOK, READ <file>, PWD, WHOAMI, GIT LOG, and any sentence.' },
  { id: 'look', sh: 0, snd: 'parser', verb: 5, who: J, say: "The first thing a good agent does is look around. This whole building is a file system. Directories are rooms. Files are papers lying around in them.",
    do() { Parser.act.type(sP(), 'look'); } },
  { id: 'read', sh: 0, snd: 'parser', verb: 5, who: A, say: "Then it reads what somebody left for it. Now stop being the agent: you are the person who wrote that file. Whether it is clear, and whether it is honest, is on the writer.",
    do() { Parser.act.type(sP(), 'read CLAUDE.md'); } },
  { id: 'martin', sh: 0, snd: 'parser', verb: 5, who: A, say: "Meredith Martin\u2019s phrase, from PMLA. And Matthew Kirschenbaum, this November, on what arrived. Read the title of his piece. He means it as a warning, and so do we.",
    card: { k: 'quotes', items: [
      { text: 'we need a command line for the humanities', cite: 'Meredith Martin, “Command Lines for the Humanities,” PMLA 139.3 (2024)' },
      { text: 'Code no longer needs to \u2018have\u2019 a language (like Python or C), it can just simply be language.', cite: 'Matthew Kirschenbaum, “In the AI Era, Language is Now an Attack Surface,” Tech Policy Press, Nov. 9, 2026' }] },
    note: "Both quoted from course slides. VERIFY against the originals, including that Kirschenbaum\u2019s piece is a warning, and the date (the slides give Nov. 9, 2026 for this and for Mollick)." },
  { id: 'sentence', sh: 0, snd: 'parser', verb: 5, who: J, say: "Then a sentence arrives from outside. It is yours, from minute zero. This parser did not know the word MAKE.",
    do() { Parser.act.type(sP(), quest().s.toLowerCase()); } },
  { id: 'door', sh: 0, snd: 'parser', verb: 5, who: J,
    say: () => (Quest.live && Quest.url ? 'So let us open the door. This is what it built while we talked. Thirty seconds. Help us find what it got wrong.'
      : 'So let us open the door. Nothing is live today, so this is the build an agent made in rehearsal. Nobody has checked it. Thirty seconds. Help us find what it got wrong.'),
    card: () => ({ k: 'door' }), note: 'Read it aloud together and find one real error. If the status says REPLAY, say so.' },
  { id: 'source', cut: true, sh: 0, snd: 'parser', verb: 5, who: A, say: 'And if you want to know why it did not know the word MAKE, you can read that too. These are the actual lines. They are short. Read them.',
    do() { Parser.act.clear(sP()); Parser.act.type(sP(), 'read js/shells-a.js'); }, note: 'SECOND ON THE CUT LIST, with the next beat. Give the room five seconds to read the code.' },
  { id: 'like-a-text', cut: true, sh: 0, snd: 'parser', verb: 5, who: A, say: 'Fan said it last year. That is close reading, and it is still available to you at any distance.',
    do() { Parser.act.clear(sP()); Parser.act.type(sP(), 'read js/shells-a.js'); },
    card: { k: 'quote', text: 'The code itself, and the things that it creates, becomes something we can also read and critique and revise\u2014like a text.', cite: 'Lai-Tze Fan, MLA 2026' },
    note: 'ON THE CUT LIST with the beat before it.' },

  /* ---------- 14:00 SHELL 7: THE ROOM ---------- */
  { id: 'room', sec: 'THE ROOM', at: 840, sh: 6, zoomMs: 6500, who: J, say: 'Pull all the way back.', do() { Room.act.hands(sR()); } },
  { id: 'us', sh: 6, who: A, say: 'That is us. Those are your hands from minute zero. We are not going to ask you to raise them again.', do() { Room.act.hands(sR()); } },
  { id: 'board', sh: 6, who: A, say: 'Here is what this room actually did. And here is the question I ask my own students about every project.',
    do() { Room.act.hands(sR()); }, card: () => ({ k: 'board' }) },
  { id: 'credits', sh: 6, who: J, say: "The credits are this game\u2019s real commit history. A commercial coding agent wrote the code, on our instructions, and everything on that list applies to it too. We have not read every line. We read the ones that make claims.",
    do() { Room.act.hands(sR()); }, card: () => ({ k: 'credits' }), note: 'Say honestly what the two of you did and did not review. Do not use this line unless it is true.' },
  { id: 'end', sh: 6, who: A, say: "Whatever agency there is in agentic humanities is not the software\u2019s. It belongs to the people in this room, including the ones who chose refuse. Thank you.",
    do() { Room.act.hands(sR()); }, card: () => ({ k: 'end' }) }
];
