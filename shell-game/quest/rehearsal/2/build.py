#!/usr/bin/env python3
"""
DRACULA'S PAPERWORK -- build script.

What this does, in plain English
--------------------------------
Bram Stoker's Dracula is printed as a bundle of papers: journal entries,
letters, telegrams, newspaper cuttings, a ship's log and so on.  This script
reads the Project Gutenberg plain text of the novel (ebook #345) and makes a
list of those papers by looking at the HEADINGS the book itself prints.  It
does not "read" the story.  Everything it knows about who wrote a document,
and what kind of document it is, comes from a heading that matched one of
the patterns written out below.

How to run it
-------------
    python3 -I build.py /path/to/pg345.txt

It prints a summary, then rewrites the marked blocks inside index.html (the
file next to this script) with the fresh numbers and the full list.

    python3 -I build.py /path/to/pg345.txt --json     print the list only
    python3 -I build.py /path/to/pg345.txt --dump 57  print document 57 in
                                                      full, to check by eye

Only the Python standard library is used.

The rules, in the order they are applied
----------------------------------------
1. STRIP.  Keep only the lines between Project Gutenberg's "*** START" and
   "*** END" markers.  Then drop everything before the line "CHAPTER I"
   (title page, dedication, table of contents, and the unsigned prefatory
   note) and everything from the line "THE END" onwards (in this file that
   is a page of publisher's advertisements).

2. PARAGRAPHS.  The text is cut into paragraphs at blank lines.

3. HEADINGS.  A paragraph is a document heading if it matches one of the
   patterns under HEADING RULES below.  Some are in capitals ("DR. SEWARD'S
   DIARY"); most are a whole paragraph in italics, which Gutenberg marks
   with underscores ("_Letter, Lucy Westenra to Mina Murray_.").  Type,
   author and recipient are read from the heading and from nowhere else.
   A paragraph wholly in brackets straight after a heading ("(Kept in
   phonograph)", "(Unopened by her.)") is kept as a note on the heading.

4. DATED OPENINGS.  A paragraph that opens with an italic phrase followed
   by a dash, such as "_3 May. Bistritz._--" or "_Later._--", starts a new
   document under the current heading, provided the italic phrase contains
   a month name, a clock time, or one of the words Later / Midnight /
   Same day.  The italic phrase is kept as the "date as given".  Under a
   letter, telegram, report or note heading nothing is split.

5. ONE DOCUMENT is therefore: one dated (or timed) entry under a diary,
   journal, log, memorandum or newspaper heading; or the whole text under a
   heading that has no dated openings (a letter, a telegram, a report).

6. "--continued".  A heading that ends "--continued" re-opens the most
   recent document by the same author of the same type.  Any text that
   follows before the next dated opening is added to that document.  This
   is how an entry that runs across a chapter break stays one document.

7. Three hand-written exceptions, each marked EXCEPTION in the code:
   a. a dated opening whose text begins "Telegram." is filed as a telegram;
   b. in the ship's log, the undated text after the last entry goes back to
      the newspaper report that quotes the log;
   c. the closing "NOTE" takes its author from the signature beneath it.

8. DATES OF LETTERS AND TELEGRAMS.  A letter's date is its first italic
   line that names a month or a weekday ("“_Buda-Pesth, 24 August._").  A
   telegram's date is the italic phrase it opens with, or the date in its
   heading.  A newspaper cutting takes the date in its heading.

9. NAMES.  The headings call the same person different things ("Mina
   Murray", "Mrs. Harker", "Wilhelmina Harker").  The table PEOPLE below
   merges them.  It was written by hand.

10. WORDS.  A word is anything between spaces that contains a letter or a
    digit.  Headings, chapter titles and bracketed heading notes are not
    counted.  Date lines, salutations and signatures are.

What the rules cannot see
-------------------------
A letter or telegram quoted in the middle of somebody's diary has no
heading, so it is not listed; its words are counted in the diary entry.
The script does not know what any document says.
"""

import html
import json
import os
import re
import sys

# --------------------------------------------------------------------------
# Small vocabulary lists
# --------------------------------------------------------------------------

MONTHS = ["January", "February", "March", "April", "May", "June", "July",
          "August", "September", "October", "November", "December"]
WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday",
            "Saturday", "Sunday"]
MONTH_ALT = "|".join(MONTHS)

# An italic opening counts as a date or time only if it contains one of these.
DATE_WORDS = re.compile(
    r"\b(?:" + MONTH_ALT + r")\b"       # a month name
    r"|\bLater\b|\bMidnight\b|\bSame day\b"
    r"|\b[ap]\. m\.|o’clock"             # a clock time
)
# In a letter's date line a weekday alone ("Wednesday") is also accepted.
MONTH_OR_WEEKDAY = re.compile(
    r"\b(?:" + MONTH_ALT + "|" + "|".join(WEEKDAYS) + r")\b")

ROMAN = {"I": 1, "V": 5, "X": 10, "L": 50}


def roman_to_int(s):
    total = 0
    for i, ch in enumerate(s):
        v = ROMAN[ch]
        total += -v if (i + 1 < len(s) and ROMAN[s[i + 1]] > v) else v
    return total


# --------------------------------------------------------------------------
# PEOPLE: the hand-written table that merges name variants.
# Each row is (pattern looked for in the name as a heading gives it,
#              the single name used in the finding aid).
# The first pattern that matches wins, so order matters.
# --------------------------------------------------------------------------

PEOPLE = [
    (r"Mina|Wilhelmina|Mrs\. Harker", "Mina Harker (née Murray)"),
    (r"Jonathan Harker",              "Jonathan Harker"),
    (r"Lucy",                         "Lucy Westenra"),
    (r"Seward",                       "Dr. John Seward"),
    (r"Van Helsing",                  "Abraham Van Helsing"),
    (r"Holmwood|Godalming",           "Arthur Holmwood (Lord Godalming)"),
    (r"Quincey",                      "Quincey P. Morris"),
    (r"Billington",                   "Samuel F. Billington & Son"),
    (r"Carter, Paterson",             "Carter, Paterson & Co."),
    (r"Sister Agatha",                "Sister Agatha"),
    (r"Hennessey",                    "Patrick Hennessey"),
    (r"Mitchell, Sons",               "Mitchell, Sons and Candy"),
    (r"Rufus Smith",                  "Rufus Smith, Lloyd’s"),
    # The three newspapers and the ship's log name no writer.  The label
    # in brackets is mine, not the text's.
    (r"Dailygraph",                   "“The Dailygraph” (correspondent, unnamed)"),
    (r"Pall Mall Gazette",            "“The Pall Mall Gazette” (reporter, unnamed)"),
    (r"Westminster Gazette",          "“The Westminster Gazette” (unsigned)"),
    (r"Demeter",                      "Captain of the “Demeter” (unnamed)"),
]


def person(name_as_given):
    """Turn a name as a heading prints it into the one name used in the list."""
    for pattern, canonical in PEOPLE:
        if re.search(pattern, name_as_given, re.I):
            return canonical
    # Never guess: an unknown name stops the build so that a human looks.
    raise SystemExit("No entry in PEOPLE for the name: %r" % name_as_given)


# --------------------------------------------------------------------------
# Steps 1 and 2: strip the file and cut it into paragraphs
# --------------------------------------------------------------------------

def load_paragraphs(path):
    """Return (paragraphs, facts).  Each paragraph is (line_number, text).
    Line numbers count from 1 in the original file, so a reader can open
    the Gutenberg text and find the place."""
    with open(path, encoding="utf-8-sig") as f:
        lines = f.read().split("\n")

    start = next(i for i, l in enumerate(lines)
                 if l.startswith("*** START OF THE PROJECT GUTENBERG EBOOK"))
    end = next(i for i, l in enumerate(lines)
               if l.startswith("*** END OF THE PROJECT GUTENBERG EBOOK"))
    # The novel proper runs from the line "CHAPTER I" (it appears once as a
    # line on its own; the table of contents writes "CHAPTER I. Jonathan
    # Harker's Journal") to the line "THE END".
    first = next(i for i in range(start, end) if lines[i].strip() == "CHAPTER I")
    last = next(i for i in range(first, end) if lines[i].strip() == "THE END")

    paragraphs = []
    current, current_start = [], None
    for i in range(first, last):
        text = lines[i].strip()
        if text == "":
            if current:
                paragraphs.append((current_start + 1, " ".join(current)))
                current = []
        else:
            if not current:
                current_start = i
            current.append(text)
    if current:
        paragraphs.append((current_start + 1, " ".join(current)))

    facts = {
        "lines_in_file": len(lines),
        "first_line_kept": first + 1,
        "last_line_kept": last,
        "lines_dropped_before": first,
        "lines_dropped_after": len(lines) - last,
        "words_kept": sum(count_words(t) for _, t in paragraphs),
    }
    return paragraphs, facts


def count_words(text):
    """A word is any run of characters between spaces that contains a letter
    or a digit.  Italic underscores are removed and a double hyphen (this
    file's dash) is treated as a space, so "afflicted--or" is two words."""
    text = text.replace("_", "").replace("--", " ").replace("—", " ")
    return sum(1 for tok in text.split() if re.search(r"[A-Za-z0-9]", tok))


def plain(text):
    """Remove the underscores that mark italics."""
    return text.replace("_", "")


def italic_whole(text):
    """If the whole paragraph is in italics, return its words without the
    underscores and without the final full stop; otherwise return None.
    An opening quotation mark before the italics is allowed, because
    letters print their date lines like this:  “_9 May._  """
    t = text[1:] if text.startswith("“") else text
    if not t.startswith("_"):
        return None
    t = re.sub(r"[._,]+$", "", t[1:])      # closing underscore, stop, comma
    if "_" in t:
        return None                         # italics end before the paragraph does
    return t.strip()


# --------------------------------------------------------------------------
# Step 3: HEADING RULES
# Each pattern is tried in turn on a paragraph.  A match returns a small
# record describing the heading; no match returns None.
#   splits=False  means dated openings do not start new documents under it
#   continued     means rule 6 applies
# --------------------------------------------------------------------------

def match_heading(text):
    # ---- headings printed in capitals --------------------------------
    m = re.match(r"^([A-Z][A-Z. ]+)’S PHONOGRAPH DIARY, SPOKEN BY ([A-Z ]+)$", text)
    if m:
        return dict(type="Phonograph diary", author_given=m.group(2).title(),
                    splits=False,
                    note="Spoken into %s’s phonograph" % m.group(1).title())

    m = re.match(r"^([A-Z][A-Z. ]+)’S (JOURNAL|DIARY)(--_continued_)?\.?$", text)
    if m:
        return dict(type=m.group(2).title(), author_given=m.group(1).title(),
                    continued=bool(m.group(3)))

    m = re.match(r"^CUTTING FROM “([^”]+?),?” (.+)$", text)
    if m:
        return dict(type="Newspaper cutting", author_given=m.group(1).title(),
                    heading_date=m.group(2).title())

    m = re.match(r"^LOG OF THE “([^”]+?)\.?”$", text)
    if m:
        return dict(type="Ship’s log", author_given=m.group(1).title(),
                    nested=True)

    if text == "NOTE":
        # EXCEPTION 7c: the author is read later from the signature.
        return dict(type="Note", author_given=None, splits=False)

    # ---- headings printed as a whole paragraph in italics --------------
    inner = italic_whole(text)
    if inner is None:
        return None

    m = re.match(r"^(.+?)’s (Diary|Journal)(--continued)?$", inner)
    if m:
        return dict(type=m.group(2), author_given=m.group(1),
                    continued=bool(m.group(3)))

    m = re.match(r"^Letter(?: \(([^)]+)\))?(?:,| from) (.+?),? to (.+)$", inner)
    if m:
        return dict(type="Letter", author_given=m.group(2),
                    recipient_given=m.group(3), splits=False,
                    note=("Sent " + m.group(1)) if m.group(1) else None)

    m = re.match(r"^Telegram(?:,| from) (.+?),? to (.+)$", inner)
    if m:
        return dict(type="Telegram", author_given=m.group(1),
                    recipient_given=m.group(2), splits=False)

    m = re.match(r"^Telegram, (.+)$", inner)
    if m:
        # "_Telegram, October 24th._"  The sender and receiver are printed
        # on the next italic line, which the main loop picks up.
        return dict(type="Telegram", author_given=None,
                    heading_date=m.group(1), wants_names=True, splits=False)

    m = (re.match(r"^Memorandum left by (.+)$", inner)
         or re.match(r"^Memorandum by (.+)$", inner)
         or re.match(r"^(.+?)’s Memorandum$", inner))
    if m:
        return dict(type="Memorandum", author_given=m.group(1))

    m = re.match(r"^Report from (.+?),? to (.+)$", inner)
    if m:
        return dict(type="Report", author_given=m.group(1),
                    recipient_given=m.group(2), splits=False)

    m = re.match(r"^Note left by (.+?) in .*?directed to (.+)$", inner)
    if m:
        return dict(type="Note", author_given=m.group(1),
                    recipient_given=m.group(2), splits=False)

    m = re.match(r"^“([^”]+?),?” (.+)$", inner)
    if m and re.search(MONTH_ALT, m.group(2)):
        # _“The Pall Mall Gazette,” 18 September._
        return dict(type="Newspaper cutting", author_given=m.group(1),
                    heading_date=m.group(2))

    return None          # an italic paragraph, but not a heading we know


# A dated opening NOT inside quotation marks:   _3 May. Bistritz._--Left ...
OPENING = re.compile(r"^_([^_]{1,60})_[.,]?\s*--\s*(.*)$", re.S)
# The same inside quotation marks (telegrams):  “_4 September._--Patient ...
QUOTED_OPENING = re.compile(r"^“_([^_]{1,60})_[.,]?\s*--\s*(.*)$", re.S)
CHAPTER = re.compile(r"^CHAPTER ([IVXL]+)$")
STARS = re.compile(r"^\*(\s+\*)+$")


# --------------------------------------------------------------------------
# Steps 4 to 7: walk through the paragraphs and build the list
# --------------------------------------------------------------------------

def build_documents(paragraphs):
    docs = []            # the finished list, in the order of the book
    audit = {"rejected_openings": [],   # italic-dash openings not taken as dates
             "openings_not_split": [],  # dated openings inside a letter etc.
             "place_lines_moved": [],   # see the note on place lines below
             "italic_lines_kept_as_text": [],   # italic paragraphs that are
                                                # NOT headings: check these
             "heading_runs": 0,         # headings that started a fresh run
             "continued_headings": 0}   # headings that say "continued"
    ctx = None           # the heading we are currently under
    cur = None           # the document currently being filled, or None
    chapter = None
    after_stars = False  # was the previous paragraph a row of asterisks?
    body_just_added = False   # was the previous paragraph added to a document?

    def new_doc(line, date_given=None, **override):
        """Start a document under the current heading."""
        nonlocal cur
        d = {
            "type": ctx["type"],
            "author_given": ctx.get("author_given"),
            "recipient_given": ctx.get("recipient_given"),
            "heading": ctx["heading"],
            "date": date_given,
            "chapter": chapter,
            "chapters": [chapter],
            "line": line,
            "note": None,
            "flags": [],
            "paras": [],          # the text itself, kept for counting
            "opening_skip": 0,    # characters of paras[0] taken up by the date
        }
        d.update(override)
        # The first document under a heading takes the heading's own date
        # ("CUTTING FROM THE DAILYGRAPH, 8 AUGUST") if it has no other, and
        # the heading's bracketed note ("Kept in shorthand").
        if not ctx.get("started"):
            ctx["started"] = True
            if d["date"] is None and ctx.get("heading_date"):
                d["date"] = ctx["heading_date"]
            d["note"] = ctx.get("note")
        docs.append(d)
        cur = d
        return d

    def dated_entry_ahead(i):
        """Is there another dated opening before the next heading?"""
        for _, later in paragraphs[i + 1:]:
            if CHAPTER.match(later) or match_heading(later):
                return False
            m = OPENING.match(later)
            if m and DATE_WORDS.search(m.group(1)):
                return True
        return False

    for index, (line, text) in enumerate(paragraphs):

        m = CHAPTER.match(text)
        if m:
            chapter = m.group(1)
            continue          # the open document is NOT closed here: rule 6

        if STARS.match(text):
            after_stars = True
            body_just_added = False
            continue
        was_after_stars, after_stars = after_stars, False
        previous_was_body, body_just_added = body_just_added, False

        h = match_heading(text)
        if h:
            h["heading"] = plain(text)        # the heading as printed
            if h.get("continued"):
                # RULE 6.  Re-open the most recent document by this author
                # of this type.  If a dated opening follows at once, nothing
                # is added to it and a new document starts as usual.
                who = person(h["author_given"])
                earlier = [d for d in docs
                           if d["type"] == h["type"] and d["author_given"]
                           and person(d["author_given"]) == who]
                if not earlier:
                    raise SystemExit("Line %d: nothing to continue" % line)
                cur = earlier[-1]
                ctx = dict(h, started=True, reopened=cur)
                audit["continued_headings"] += 1
            else:
                if h.get("nested"):
                    # The ship's log is quoted inside a newspaper report.
                    # Remember where to go back to (EXCEPTION 7b).
                    h["parent"] = (ctx, cur)
                ctx, cur = h, None
                audit["heading_runs"] += 1
            continue

        if ctx is None:
            raise SystemExit("Line %d: text before any heading" % line)

        inner = italic_whole(text)

        # "_Telegram, October 24th._" is followed by an italic line naming
        # the sender and the receiver.
        if ctx.get("wants_names") and cur is None and inner and " to " in inner:
            sender, receiver = inner.split(" to ", 1)
            ctx["author_given"] = sender.rstrip(",")
            ctx["recipient_given"] = receiver
            ctx["heading"] += " " + plain(text)
            ctx["wants_names"] = False
            continue

        # A paragraph wholly in brackets, straight after a heading, is a note
        # on the heading and not part of any document.
        if cur is None and re.match(r"^\(.*\)$", text):
            note = plain(text)[1:-1].rstrip(".")
            ctx["note"] = (ctx["note"] + "; " + note) if ctx.get("note") else note
            continue

        # RULE 4: a dated opening starts a new document.
        m = OPENING.match(text)
        if m and not DATE_WORDS.search(m.group(1)):
            audit["rejected_openings"].append((line, m.group(1)))
            m = None
        if m and not ctx.get("splits", True):
            audit["openings_not_split"].append((line, m.group(1)))
            m = None
        if m:
            date_given, rest = m.group(1).strip(), m.group(2)
            if rest.startswith("Telegram."):
                # EXCEPTION 7a.  "_28 October._--Telegram. _Rufus Smith,
                # London, to Lord Godalming, ..._" stands under a diary
                # heading.  File it as a telegram; this paragraph acts as
                # its heading, so its words are not counted.
                names = re.search(r"_([^_]+?),? to ([^_]+?)\.?_", rest)
                if not names:
                    raise SystemExit("Line %d: telegram without names" % line)
                d = new_doc(line, date_given, type="Telegram",
                            author_given=names.group(1),
                            recipient_given=names.group(2),
                            heading=plain(rest))
                d["flags"].append("Has no heading of its own; it stands under "
                                  "“%s”" % ctx["heading"])
            else:
                # A one- or two-word italic line printed just above a dated
                # opening ("_Whitby_" above "_9 August._--") is a place line
                # for the entry that follows, so it moves with it.
                place = None
                if cur is not None and cur["paras"] and previous_was_body:
                    last = italic_whole(cur["paras"][-1])
                    if last is not None and len(last.split()) <= 2:
                        place = cur["paras"].pop()
                d = new_doc(line, date_given)
                d["paras"].append(text)
                d["opening_skip"] = len(text) - len(rest)
                if place:
                    d["place_line"] = place
                    audit["place_lines_moved"].append((line, place))
            ctx["has_dated"] = True
            continue

        # EXCEPTION 7b: the ship's log is quoted inside a newspaper report,
        # and the reporter adds two paragraphs after it with no heading.
        # Text in the log that follows a row of asterisks, has no date, and
        # has no further dated entry between it and the next heading, is
        # given back to the newspaper report.
        if (ctx.get("nested") and was_after_stars and ctx.get("has_dated")
                and ctx["parent"][1] is not None
                and not dated_entry_ahead(index)):
            ctx, cur = ctx["parent"]
            cur["flags"].append("Quotes the log of the “Demeter”, which is "
                                "listed separately, and resumes after it")

        if cur is None:
            new_doc(line)

        # Notes for the reader when a document was re-opened.
        if chapter not in cur["chapters"]:
            cur["chapters"].append(chapter)
            cur["flags"].append("Runs on from chapter %s into chapter %s"
                                % (cur["chapter"], chapter))
            ctx["reopened"] = None
        elif ctx.get("reopened") is cur:
            cur["flags"].append("Interrupted by another document, then resumed "
                                "under “%s”" % ctx["heading"])
            ctx["reopened"] = None

        cur["paras"].append(text)
        body_just_added = True
        if inner is not None:
            audit["italic_lines_kept_as_text"].append((line, text))

    return docs, audit


# --------------------------------------------------------------------------
# Finishing: dates, authors, word counts, opening words
# --------------------------------------------------------------------------

def read_day_and_month(date_given):
    """Read a day and a month out of a date as given, for sorting only.
    Returns [month, day] or None.  The novel never prints a year."""
    if not date_given:
        return None
    m = re.search(r"(\d{1,2})(?:st|nd|rd|th)? (" + MONTH_ALT + ")", date_given)
    if m:
        return [MONTHS.index(m.group(2)) + 1, int(m.group(1))]
    m = re.search(r"(" + MONTH_ALT + r") (\d{1,2})", date_given)
    if m:
        return [MONTHS.index(m.group(1)) + 1, int(m.group(2))]
    return None


def finish(docs):
    last_date = {}       # (author, type) -> last [month, day] seen
    for n, d in enumerate(docs, 1):
        d["n"] = n
        paras = d["paras"]
        if not paras:
            raise SystemExit("Document %d (line %d) has no text" % (n, d["line"]))
        lead = 0         # how many leading paragraphs are address or date lines

        # EXCEPTION 7c: the closing NOTE is signed, not headed.
        if d["author_given"] is None:
            signature = paras[-1].rstrip(".")
            if not re.match(r"^[A-Z ]+$", signature):
                raise SystemExit("Document %d has no author and no signature" % n)
            d["author_given"] = signature.title()
            d["flags"].append("Author taken from the signature, not from a heading")
            d["flags"].append("Printed after the end of chapter %s" % d["chapter"])

        # A document that did not start at a dated opening may still carry
        # a date line of its own.
        own_date = None
        m = QUOTED_OPENING.match(paras[0])
        if m:
            # a telegram:  “_4 September._--Patient still better to-day.”
            own_date = m.group(1).strip()
            d["opening_skip"] = len(paras[0]) - len(m.group(2))
        elif d["opening_skip"] == 0:
            # a letter: look at up to three leading italic lines and take
            # the first that names a month or a weekday.
            for i, p in enumerate(paras[:3]):
                it = italic_whole(p)
                if it is None:
                    break
                if MONTH_OR_WEEKDAY.search(it):
                    it = it.lstrip("“")
                    if len(it.split()) > 6:      # a long italic sentence:
                        it = it.split(",")[0]    # keep up to the first comma
                    own_date, lead = it, i + 1
                    break
        if own_date:
            d["date"] = own_date
        if d["date"]:
            d["date"] = d["date"].rstrip(".")     # "4 May." is shown as "4 May"
            if re.search(r"\b[ap]\. m$", d["date"]):
                d["date"] += "."                  # but "6:30 p. m." keeps its stop

        d["words"] = count_words(" ".join(paras + [d.get("place_line", "")]))

        # Opening words: the first twelve after the date.  Letters and
        # telegrams are printed inside quotation marks, one opening mark per
        # paragraph; those marks are left out of this short extract.
        body = [paras[lead][d["opening_skip"]:]] + paras[lead + 1:] \
            if len(paras) > lead else []
        quoted = paras[0].startswith("“")
        if quoted:
            body = [p.lstrip("“") for p in body]
        toks = plain(" ".join(body)).replace("--", "—").split()
        d["opening"] = " ".join(toks[:12])
        if len(toks) > 12:
            d["opening"] += " …"
        elif quoted:
            d["opening"] = d["opening"].rstrip("”")

        d["author"] = person(d["author_given"])
        d["recipient"] = person(d["recipient_given"]) if d["recipient_given"] else None
        d["chapter_n"] = roman_to_int(d["chapter"])

        # A [month, day] for sorting.  "Later", "Midnight" and the like have
        # none of their own, so they borrow the date of the previous
        # document by the same author of the same type, and say so.
        key = read_day_and_month(d["date"])
        who = (d["author"], d["type"])
        d["date_borrowed"] = False
        if key is None and d["date"] and who in last_date \
                and not MONTH_OR_WEEKDAY.search(d["date"]):
            key, d["date_borrowed"] = last_date[who], True
        d["sort_date"] = key
        if key is not None:
            last_date[who] = key
    return docs


# --------------------------------------------------------------------------
# Counting things up
# --------------------------------------------------------------------------

# For the headline the ten heading types are shown in six groups.
TYPE_GROUPS = [
    ("diary and journal entries",    ["Journal", "Diary", "Phonograph diary"]),
    ("letters",                      ["Letter"]),
    ("ship’s log entries",           ["Ship’s log"]),
    ("telegrams",                    ["Telegram"]),
    ("newspaper cuttings",           ["Newspaper cutting"]),
    ("memoranda, notes and a report", ["Memorandum", "Note", "Report"]),
]
THREE_DIARISTS = ["Dr. John Seward", "Jonathan Harker", "Mina Harker (née Murray)"]


def summarise(docs, facts, audit):
    by_type, by_author = {}, {}
    for d in docs:
        by_type[d["type"]] = by_type.get(d["type"], 0) + 1
        a = by_author.setdefault(d["author"], {"docs": 0, "words": 0})
        a["docs"] += 1
        a["words"] += d["words"]
    words_in_docs = sum(d["words"] for d in docs)
    return {
        "documents": len(docs),
        "hands": len(by_author),
        "types": len(by_type),
        "by_type": dict(sorted(by_type.items(), key=lambda kv: -kv[1])),
        "by_group": [(label, sum(by_type.get(t, 0) for t in types))
                     for label, types in TYPE_GROUPS],
        "by_author": dict(sorted(by_author.items(), key=lambda kv: -kv[1]["words"])),
        "words_in_documents": words_in_docs,
        "words_kept": facts["words_kept"],
        "words_in_headings": facts["words_kept"] - words_in_docs,
        "words_three_diarists": sum(by_author[a]["words"] for a in THREE_DIARISTS),
        "heading_runs": audit["heading_runs"],
        "continued_headings": audit["continued_headings"],
        "with_day_and_month": sum(1 for d in docs
                                  if d["sort_date"] and not d["date_borrowed"]),
        "time_only": sum(1 for d in docs if d["date_borrowed"]),
        "undated": sum(1 for d in docs if not d["sort_date"]),
        "across_chapters": sum(1 for d in docs if len(d["chapters"]) > 1),
        "with_recipient": sum(1 for d in docs if d["recipient"]),
        "longest": max(docs, key=lambda d: d["words"]),
        "shortest": min(docs, key=lambda d: d["words"]),
        "facts": facts,
        "audit": audit,
    }


def page_record(d):
    """The fields the web page needs, with short names to keep it small.
    The file's double hyphen is shown as a dash."""
    return {
        "n": d["n"], "ch": d["chapter"], "cn": d["chapter_n"],
        "type": d["type"], "au": d["author"], "to": d["recipient"],
        "date": d["date"], "sd": d["sort_date"], "sb": d["date_borrowed"],
        "w": d["words"], "open": d["opening"],
        "head": d["heading"].replace("--", "—"),
        "note": d["note"],
        "flags": [f.replace("--", "—") for f in d["flags"]],
        "line": d["line"],
    }


# --------------------------------------------------------------------------
# Writing the results into index.html
# The page holds markers like  <!--[documents]-->216<!--[/documents]-->  and
# this script replaces what stands between each pair.  The page's own words,
# layout and code are written by hand in index.html and are not touched.
# --------------------------------------------------------------------------

def commas(n):
    return format(n, ",")


def esc(text):
    return html.escape(text, quote=True)


def tiles_html(s):
    return "\n".join(
        '      <li><span class="k">%d</span> <span class="l">%s</span></li>'
        % (count, esc(label)) for label, count in s["by_group"])


def chart_html(s):
    """One table row per hand.  The bar is a plain box.  Its length is the
    hand's word count divided by the largest hand's word count (the value
    --v, between 0 and 1), which the page's style sheet multiplies by the
    room available, so every bar is drawn to the same scale."""
    biggest = max(a["words"] for a in s["by_author"].values())
    rows = []
    for name, a in s["by_author"].items():
        share = 100.0 * a["words"] / s["words_in_documents"]
        length = a["words"] / biggest
        # whole per cents for the big hands, more decimals for the small
        share_text = ("%.0f%%" if share >= 9.95 else
                      "%.1f%%" if share >= 0.095 else "%.2f%%") % share
        rows.append(
            '      <tr role="row">'
            '<th role="rowheader" scope="row"><button type="button" class="pick" '
            'data-author="%s" title="Show this hand’s documents in the list below">%s</button></th>'
            '<td role="cell" class="bar"><span class="b" aria-hidden="true" style="--v:%.4f"></span>'
            '<span class="pct">%s</span></td>'
            '<td role="cell" class="num">%s</td>'
            '<td role="cell" class="num">%d</td></tr>'
            % (esc(name), esc(name), length, share_text, commas(a["words"]), a["docs"]))
    return "\n".join(rows)


def write_page(page_path, docs, s):
    with open(page_path, encoding="utf-8") as f:
        page = f.read()

    three = s["words_three_diarists"]
    fills = {
        "documents": str(s["documents"]),
        "hands": str(s["hands"]),
        "types": str(s["types"]),
        "tiles": "\n" + tiles_html(s) + "\n    ",
        "chart": "\n" + chart_html(s) + "\n      ",
        "words_docs": commas(s["words_in_documents"]),
        "words_kept": commas(s["words_kept"]),
        "words_headings": commas(s["words_in_headings"]),
        "words_three": commas(three),
        "share_three": "%.0f" % (100.0 * three / s["words_in_documents"]),
        "heading_runs": str(s["heading_runs"]),
        "continued_headings": str(s["continued_headings"]),
        "dated": str(s["with_day_and_month"]),
        "time_only": str(s["time_only"]),
        "undated": str(s["undated"]),
        "without_time_only": str(s["documents"] - s["time_only"]),
        "across_chapters": str(s["across_chapters"]),
        "with_recipient": str(s["with_recipient"]),
        "longest_words": commas(s["longest"]["words"]),
        "longest_n": str(s["longest"]["n"]),
        "shortest_words": commas(s["shortest"]["words"]),
        "shortest_n": str(s["shortest"]["n"]),
        "first_line": commas(s["facts"]["first_line_kept"]),
        "last_line": commas(s["facts"]["last_line_kept"]),
    }
    # Every marker in the page must have a value here; a marker this script
    # does not know stops the build rather than leaving an old number behind.
    for key in sorted(set(re.findall(r"<!--\[([a-z_]+)\]-->", page))):
        if key not in fills:
            raise SystemExit("index.html has a marker this script cannot fill: %r" % key)
        pattern = re.compile(r"(<!--\[%s\]-->).*?(<!--\[/%s\]-->)" % (key, key), re.S)
        page = pattern.sub(lambda m: m.group(1) + fills[key] + m.group(2), page)

    # The full list goes into the page as JSON inside a <script> element.
    data = json.dumps([page_record(d) for d in docs], ensure_ascii=False,
                      separators=(",", ":"))
    data = data.replace("</", "<\\/").replace("<!--", "<\\!--")
    pattern = re.compile(r'(<script type="application/json" id="data">).*?(</script>)', re.S)
    if not pattern.search(page):
        raise SystemExit("index.html has no data block")
    page = pattern.sub(lambda m: m.group(1) + "\n" + data + "\n" + m.group(2), page)

    with open(page_path, "w", encoding="utf-8") as f:
        f.write(page)


def main(argv):
    if len(argv) < 2:
        raise SystemExit(__doc__)
    paragraphs, facts = load_paragraphs(argv[1])
    docs, audit = build_documents(paragraphs)
    finish(docs)
    s = summarise(docs, facts, audit)

    if "--dump" in argv:
        d = docs[int(argv[argv.index("--dump") + 1]) - 1]
        print(json.dumps(page_record(d), ensure_ascii=False, indent=1))
        print()
        print("\n\n".join(([d["place_line"]] if "place_line" in d else []) + d["paras"]))
        return
    if "--json" in argv:
        print(json.dumps([page_record(d) for d in docs], ensure_ascii=False, indent=1))
        return

    print("Lines kept: %d to %d of %d" % (facts["first_line_kept"],
          facts["last_line_kept"], facts["lines_in_file"]))
    print("Documents: %d   Hands: %d   Heading types: %d"
          % (s["documents"], s["hands"], s["types"]))
    for label, count in s["by_group"]:
        print("  %4d  %s" % (count, label))
    print("By heading type:", s["by_type"])
    print("Words in documents: %d of %d kept (%d in headings and notes)"
          % (s["words_in_documents"], s["words_kept"], s["words_in_headings"]))
    for name, a in s["by_author"].items():
        print("  %7d words  %3d documents  %s" % (a["words"], a["docs"], name))
    print("Headings that start a run: %d; headings that say 'continued': %d"
          % (s["heading_runs"], s["continued_headings"]))
    print("With day and month: %d; time only: %d; no date: %d"
          % (s["with_day_and_month"], s["time_only"], s["undated"]))
    print("Documents that cross a chapter break:", s["across_chapters"])
    print("Italic-dash openings NOT taken as dates:", audit["rejected_openings"])
    print("Place lines moved to the entry below:", audit["place_lines_moved"])
    print("Italic paragraphs kept as text (not headings): %d"
          % len(audit["italic_lines_kept_as_text"]))

    page_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "index.html")
    if os.path.exists(page_path):
        write_page(page_path, docs, s)
        print("Wrote the numbers and the list into", page_path)
    else:
        print("No index.html next to this script; nothing written.")


if __name__ == "__main__":
    main(sys.argv)
