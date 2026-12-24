#!/usr/bin/env python3
"""
EVERY DOOR IN JANE EYRE: the counting script.

This script reads a plain-text copy of Jane Eyre (Project Gutenberg ebook
#1260), finds every mention of a door, guesses what is happening to the door
from the words around it, and writes the results into index.html.

It is kept beside the page so that a reader can check how the counting was
done. It uses only the Python standard library.

How to run it:

    python3 -I build.py /path/to/pg1260.txt            (print the counts only)
    python3 -I build.py /path/to/pg1260.txt --write    (also refresh index.html)
    python3 -I build.py /path/to/pg1260.txt --list     (also print every line)

The -I flag tells Python to ignore its surroundings. The novel is treated as
data: it is read, never run.

What the script does, in order:

  1. Cuts away the Project Gutenberg header and footer.
  2. Cuts away the title page, the Preface and the Note to the Third Edition,
     so that counting starts at "CHAPTER I".
  3. Splits the rest into the 38 chapters.
  4. Splits each chapter into words.
  5. Keeps every word that contains "door", with the exceptions listed below.
  6. Looks at the few words either side of each one for a verb such as
     "opened" or "locked", and labels the mention accordingly.
  7. Saves 12 words of context either side of each mention.

Every rule below is a blunt instrument. The labels are a rough sort, not a
reading of the novel.
"""

import hashlib
import json
import re
import sys
from collections import Counter
from pathlib import Path


# ---------------------------------------------------------------------------
# THE RULES. Everything that decides a count is in this block.
# ---------------------------------------------------------------------------

# A mention is any word that contains these four letters. That takes in
# "door" and "doors", compounds that end in door ("side-door", "trap-door",
# "folding-doors") and compounds that begin with it ("door-bell",
# "door-handle", "doorstep", "door-stones").
STEM = "door"

# These words contain "door" but name a place, not a door. They are left out.
EXCLUDED_WORDS = {"indoor", "indoors", "outdoor", "outdoors"}

# "Out of doors" means "outside". It is left out when "doors" follows the
# two words "out of".
EXCLUDED_PHRASE = ("out", "of", "doors")

# How many words either side of the mention are searched for a cue word.
# The search never crosses the end of a sentence.
#
# This number was chosen by trial. Windows of 4 to 10 words were tried and
# every line whose labels changed was read. Six words missed "The hall-door,
# which was half of glass, stood open". Nine or more picked up verbs that
# belong to something else ("I'll shut up Thornfield Hall: I'll nail up the
# front door"). Eight made the fewest mistakes on that reading. It is
# therefore tuned to this novel and is not a general rule.
WINDOW = 8

# How many words of context are kept either side for the concordance line.
CONTEXT_WORDS = 12

# The cue words. If one of them is found inside the window, the mention gets
# that label. A mention can get more than one label ("opened and closed").
# These lists were written first from common sense and then extended after
# reading the lines: "slapped" and "clapped" were added because Brontë
# writes "the door was slapped to" and "clapped the door to".
CUES = {
    "open": [
        "open", "opens", "opened", "opening",
        "unclose", "unclosed", "unclosing",
        "ajar",
    ],
    "shut": [
        "shut", "shuts", "shutting",
        "close", "closes", "closed", "closing",
        "slapped", "clapped",
    ],
    "lock": [
        "lock", "locks", "locked", "locking", "unlocked",
        "bolt", "bolts", "bolted", "bolting", "unbolt",
        "fasten", "fastened", "fastening",
        "barred",
        "key", "keys",
    ],
    "knock": [
        "knock", "knocks", "knocked", "knocking", "knocker",
        "rap", "raps", "tap", "taps", "tapped",
        "ring", "rang", "rung", "ringing", "bell",
    ],
}

# The word "close" also means "near" ("close up to your door"). It is not
# treated as a cue when the next word is one of these.
CLOSE_MEANS_NEAR_BEFORE = {"to", "up", "by", "behind", "beside", "at"}

# A full stop after one of these short forms does not end a sentence.
ABBREVIATIONS = {"mr", "mrs", "messrs", "dr", "st", "esq"}

# The order in which labels are shown.
LABEL_ORDER = ["open", "shut", "lock", "knock"]


# ---------------------------------------------------------------------------
# STEP 1 AND 2. Cut the file down to the novel itself.
# ---------------------------------------------------------------------------

def strip_gutenberg(text):
    """Return only the text between the Project Gutenberg START and END lines."""
    lines = text.split("\n")
    start = next(i for i, line in enumerate(lines)
                 if line.startswith("*** START OF THE PROJECT GUTENBERG EBOOK"))
    end = next(i for i, line in enumerate(lines)
               if line.startswith("*** END OF THE PROJECT GUTENBERG EBOOK"))
    return "\n".join(lines[start + 1:end])


# A chapter heading is a line that holds only "CHAPTER" and a Roman numeral.
# The last one in this edition reads "CHAPTER XXXVIII—CONCLUSION".
CHAPTER_HEADING = re.compile(r"^CHAPTER ([IVXLC]+)(?:—CONCLUSION)?$", re.MULTILINE)


def split_chapters(body):
    """
    Split the novel into chapters.

    Everything before the first chapter heading (title page, dedication,
    Preface, Note to the Third Edition) is thrown away. The heading lines
    themselves are not counted as part of the text.

    Returns a list of (chapter number, Roman numeral, chapter text) and the
    front matter that was dropped.
    """
    headings = list(CHAPTER_HEADING.finditer(body))
    front_matter = body[:headings[0].start()]
    chapters = []
    for number, heading in enumerate(headings, start=1):
        text_start = heading.end()
        text_end = headings[number].start() if number < len(headings) else len(body)
        chapters.append((number, heading.group(1), body[text_start:text_end]))
    return chapters, front_matter


# ---------------------------------------------------------------------------
# STEP 4. Split a chapter into words.
# ---------------------------------------------------------------------------

# A word is a run of letters. A hyphen or an apostrophe between letters keeps
# the word together, so "side-door" and "don't" are one word each. A long
# dash (—) always separates words.
LETTERS = "A-Za-zÀ-ÖØ-öø-ÿ"
WORD = re.compile("[%s]+(?:[-’'][%s]+)*" % (LETTERS, LETTERS))


def tidy(chapter_text):
    """
    Prepare a chapter for counting. Underscores mark italics in Project
    Gutenberg files ("_Speak_"), so they are removed. Line breaks and runs
    of spaces become single spaces.
    """
    return re.sub(r"\s+", " ", chapter_text.replace("_", "")).strip()


def split_words(text):
    """
    Return the words of a chapter, each with its position in the text, and a
    parallel list saying whether a sentence ends just before each word.

    A sentence ends at a full stop, a question mark or an exclamation mark.
    A full stop after "Mr", "Mrs", "St" and the like does not count.
    """
    words = [(m.group(0), m.start(), m.end()) for m in WORD.finditer(text)]
    sentence_ends_before = [False] * len(words)
    for i in range(1, len(words)):
        previous_word, _, previous_end = words[i - 1]
        gap = text[previous_end:words[i][1]]
        if previous_word.lower() in ABBREVIATIONS and gap.startswith("."):
            gap = gap[1:]
        if re.search(r"[.!?]", gap):
            sentence_ends_before[i] = True
    return words, sentence_ends_before


def pieces(word):
    """
    Break a word into the pieces that are compared with the cue lists:
    lower case, split at hyphens, with a possessive ending removed.
    "Master-key" gives ["master", "key"]; "half-open" gives ["half", "open"].
    """
    word = re.sub(r"[’']s$", "", word.lower())
    return word.split("-")


# ---------------------------------------------------------------------------
# STEP 5. Decide whether a word is a mention of a door.
# ---------------------------------------------------------------------------

def reason_to_exclude(words, i):
    """Return a short reason if this word is left out of the count, else None."""
    word = words[i][0].lower()
    if word in EXCLUDED_WORDS:
        return "names a place (inside or outside), not a door"
    if i >= 2 and (words[i - 2][0].lower(), words[i - 1][0].lower(), word) == EXCLUDED_PHRASE:
        return "the phrase “out of doors” means outside"
    return None


# ---------------------------------------------------------------------------
# STEP 6. Label a mention from the words around it.
# ---------------------------------------------------------------------------

def find_cues(words, sentence_ends_before, i):
    """
    Look up to WINDOW words either side of word number i, staying inside the
    sentence, and return a list of (label, position of the cue word).

    The mention itself is checked too, so that "door-bell" counts as a ring.
    """
    # How far left and right can we go before leaving the sentence?
    first = i
    while first > 0 and i - first < WINDOW and not sentence_ends_before[first]:
        first -= 1
    last = i
    while (last + 1 < len(words) and last - i < WINDOW
           and not sentence_ends_before[last + 1]):
        last += 1

    found = []
    for j in range(first, last + 1):
        for piece in pieces(words[j][0]):
            if j == i and STEM in piece:
                continue  # the word "door" itself is never a cue
            for label in LABEL_ORDER:
                if piece not in CUES[label]:
                    continue
                if piece == "close" and j + 1 < len(words) \
                        and words[j + 1][0].lower() in CLOSE_MEANS_NEAR_BEFORE:
                    continue  # "close to", "close up": near, not shut
                found.append((label, j))
    return found


# ---------------------------------------------------------------------------
# STEP 7. Cut out the context line.
# ---------------------------------------------------------------------------

def context(text, words, i, cue_positions):
    """
    Return the text to the left of the mention, the mention itself, and the
    text to the right, CONTEXT_WORDS words each way, with the punctuation
    that sits between them. Also return where the cue words fall inside the
    left and right text, so that the page can underline them.
    """
    first = max(0, i - CONTEXT_WORDS)
    last = min(len(words) - 1, i + CONTEXT_WORDS)
    left_start, left_end = words[first][1], words[i][1]
    right_start, right_end = words[i][2], words[last][2]
    left, right = text[left_start:left_end], text[right_start:right_end]

    cues_left, cues_right = [], []
    for j in sorted(set(cue_positions)):
        start, end = words[j][1], words[j][2]
        if first <= j < i:
            cues_left.append([start - left_start, end - left_start])
        elif i < j <= last:
            cues_right.append([start - right_start, end - right_start])
    return left, words[i][0], right, cues_left, cues_right


# ---------------------------------------------------------------------------
# Put it all together.
# ---------------------------------------------------------------------------

def build(source_path):
    raw_bytes = Path(source_path).read_bytes()
    raw = raw_bytes.decode("utf-8").replace("\r\n", "\n")

    body = strip_gutenberg(raw)
    chapters, front_matter = split_chapters(body)

    hits, excluded, chapter_rows = [], [], []
    forms = Counter()

    for number, roman, chapter_text in chapters:
        text = tidy(chapter_text)
        words, sentence_ends_before = split_words(text)
        count_here = 0

        for i, (word, _, _) in enumerate(words):
            if STEM not in word.lower():
                continue

            reason = reason_to_exclude(words, i)
            if reason:
                left, keyword, right, _, _ = context(text, words, i, [])
                excluded.append({"ch": number, "l": left, "k": keyword,
                                 "r": right, "why": reason})
                continue

            cues = find_cues(words, sentence_ends_before, i)
            labels = [label for label in LABEL_ORDER
                      if any(found == label for found, _ in cues)]
            left, keyword, right, cues_left, cues_right = context(
                text, words, i, [position for _, position in cues])

            hits.append({
                "id": len(hits) + 1,   # running number through the novel
                "ch": number,          # chapter
                "l": left,             # context to the left
                "k": keyword,          # the word as printed
                "r": right,            # context to the right
                "t": labels,           # labels given by the rule (may be empty)
                "cl": cues_left,       # where the cue words are, left side
                "cr": cues_right,      # where the cue words are, right side
            })
            forms[word.lower()] += 1
            count_here += 1

        chapter_rows.append({"n": number, "roman": roman,
                             "count": count_here, "words": len(words)})

    totals = {"mentions": len(hits)}
    for label in LABEL_ORDER:
        totals[label] = sum(1 for hit in hits if label in hit["t"])
    totals["none"] = sum(1 for hit in hits if not hit["t"])
    totals["several"] = sum(1 for hit in hits if len(hit["t"]) > 1)

    return {
        "title": "EVERY DOOR IN JANE EYRE",
        "source": {
            "name": "Project Gutenberg ebook #1260",
            "sha256": hashlib.sha256(raw_bytes).hexdigest(),
            "chapters": len(chapters),
            "words_counted": sum(row["words"] for row in chapter_rows),
            "front_matter_words_dropped": len(WORD.findall(front_matter)),
        },
        "rules": {
            "window": WINDOW,
            "context_words": CONTEXT_WORDS,
            "cues": CUES,
            "excluded_words": sorted(EXCLUDED_WORDS),
            "excluded_phrase": " ".join(EXCLUDED_PHRASE),
        },
        "totals": totals,
        "forms": forms.most_common(),
        "chapters": chapter_rows,
        "hits": hits,
        "excluded": excluded,
    }


# ---------------------------------------------------------------------------
# Writing the data into the page.
# ---------------------------------------------------------------------------

# index.html holds the data between these two lines. Nothing else in the page
# is touched when the data is refreshed.
DATA_START = "<!-- DATA:START (written by build.py; do not edit by hand) -->"
DATA_END = "<!-- DATA:END -->"


def write_into_page(data, page_path):
    page = Path(page_path).read_text(encoding="utf-8")
    if page.count(DATA_START) != 1 or page.count(DATA_END) != 1:
        raise SystemExit("index.html does not contain the two DATA marker lines.")
    before, rest = page.split(DATA_START)
    _, after = rest.split(DATA_END)
    # "</" is escaped so that nothing in the novel's text can close the
    # script block early.
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    payload = payload.replace("</", "<\\/")
    block = ('\n<script type="application/json" id="door-data">\n'
             + payload + "\n</script>\n")
    Path(page_path).write_text(before + DATA_START + block + DATA_END + after,
                               encoding="utf-8")


def main(arguments):
    paths = [a for a in arguments if not a.startswith("--")]
    if len(paths) != 1:
        print(__doc__)
        return 2
    data = build(paths[0])

    totals, source = data["totals"], data["source"]
    print("Source file sha256:", source["sha256"])
    print("Chapters:", source["chapters"])
    print("Words counted (chapters only):", source["words_counted"])
    print("Front-matter words dropped:", source["front_matter_words_dropped"])
    print("Door mentions:", totals["mentions"])
    for label in LABEL_ORDER:
        print("  labelled %-6s %d" % (label + ":", totals[label]))
    print("  no label:       %d" % totals["none"])
    print("  more than one:  %d" % totals["several"])
    print("Left out:", len(data["excluded"]))
    print("Word forms:", ", ".join("%s %d" % pair for pair in data["forms"]))
    print("Per chapter:", " ".join("%d:%d" % (row["n"], row["count"])
                                   for row in data["chapters"]))

    if "--list" in arguments:
        for hit in data["hits"]:
            print("%3d ch%-2d [%-15s] %s [[%s]]%s" % (
                hit["id"], hit["ch"], ",".join(hit["t"]),
                hit["l"], hit["k"], hit["r"]))

    if "--write" in arguments:
        page = Path(__file__).resolve().parent / "index.html"
        write_into_page(data, page)
        print("Wrote the data into", page)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
