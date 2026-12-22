#!/usr/bin/env python3
"""
WHO GETS AN EPIGRAPH: the build script
======================================

This script reads one plain-text copy of George Eliot's Middlemarch
(Project Gutenberg ebook #145) and makes a census of the epigraphs, the
short quotations printed at the head of each chapter. For every chapter it
records the epigraph, the attribution printed under it (if any), the name
that attribution was grouped under, and a rule-based guess at the form
(verse, prose, dramatic dialogue) and the language.

It is kept beside the page so that a reader can check how every number was
produced. It uses only the Python standard library.

How to run it (the -I flag runs Python in isolated mode, so that it loads
no code from the current folder or from the user's settings; the downloaded
text is only ever read as text, never run):

    python3 -I build.py /path/to/pg145.txt              # rebuild the data in index.html
    python3 -I build.py /path/to/pg145.txt --print      # only print the census, write nothing

What it does, in order:

    1. Read the file and remember every line's original line number.
    2. Cut off the Project Gutenberg header and footer.
    3. Cut out the table of contents.
    4. Find the chapter headings (and the BOOK headings above them).
    5. For each chapter, take the epigraph: the block of lines between the
       heading and the first gap of two blank lines.
    6. Split the attribution off the end of that block.
    7. Read the attribution: a name in capitals and/or a title in italics.
    8. Guess the form and the language by simple rules.
    9. Group the names, count, and write the result into index.html.

Nothing here knows anything about the novel or its sources. Every
attribution is copied from the file. Where the file prints only a title
(for example a play) and no author, the census records the title and does
not supply the author.
"""

import json
import os
import re
import sys

EM_DASH = "\u2014"          # the long dash that introduces an attribution
MAX_EPIGRAPH_LINES = 30     # a "block" longer than this is not an epigraph (see step 5)
WRAP_WIDTH = 71             # this edition wraps prose so that no line is longer than this (see step 8)


# ---------------------------------------------------------------------------
# Step 1. Read the file
# ---------------------------------------------------------------------------

def read_source(path):
    """Return the file as a list of (line_number, text) pairs.

    Line numbers start at 1 and refer to the file exactly as downloaded, so
    that anyone can open the file and find the place. The file is only ever
    read as text; nothing in it is executed.
    """
    with open(path, encoding="utf-8-sig", newline="") as f:
        raw = f.read()
    raw = raw.replace("\r\n", "\n").replace("\r", "\n")
    if raw.endswith("\n"):
        raw = raw[:-1]                    # the last line break ends the last line; it does not start another
    return [(i + 1, text) for i, text in enumerate(raw.split("\n"))]


# ---------------------------------------------------------------------------
# Step 2. Cut off the Project Gutenberg header and footer
# ---------------------------------------------------------------------------

def strip_gutenberg(lines):
    """Keep only the lines between the two '*** START OF' / '*** END OF' markers."""
    starts = [k for k, (_, t) in enumerate(lines) if t.startswith("*** START OF THE PROJECT GUTENBERG EBOOK")]
    ends = [k for k, (_, t) in enumerate(lines) if t.startswith("*** END OF THE PROJECT GUTENBERG EBOOK")]
    if len(starts) != 1 or len(ends) != 1:
        sys.exit("Expected exactly one START marker and one END marker; found %d and %d." % (len(starts), len(ends)))
    return lines[starts[0] + 1:ends[0]]


# ---------------------------------------------------------------------------
# Step 3. Cut out the table of contents
# ---------------------------------------------------------------------------

def strip_contents(lines):
    """Remove the table of contents and return (remaining lines, number of chapters it lists).

    In this edition the table of contents begins with a line that says only
    'Contents'. Every entry under it is indented by one space (' CHAPTER I.').
    The table ends at the first line that is neither blank nor indented,
    which is the real 'PRELUDE.' heading. The number of chapter entries is
    kept so it can be compared with the number of chapter headings found in
    the body of the book.
    """
    at = [k for k, (_, t) in enumerate(lines) if t.strip() == "Contents"]
    if len(at) != 1:
        sys.exit("Expected exactly one 'Contents' line; found %d." % len(at))
    start = at[0]
    end = start + 1
    while end < len(lines) and (lines[end][1].strip() == "" or lines[end][1].startswith(" ")):
        end += 1
    listed = sum(1 for _, t in lines[start:end] if t.strip().startswith("CHAPTER "))
    return lines[:start] + lines[end:], listed


# ---------------------------------------------------------------------------
# Step 4. Find the headings
# ---------------------------------------------------------------------------

CHAPTER_HEADING = re.compile(r"CHAPTER ([IVXLC]+)\.")   # the whole line, starting at the left margin
BOOK_HEADING = re.compile(r"BOOK ([IVXLC]+)\.")

def roman_to_int(roman):
    values = {"I": 1, "V": 5, "X": 10, "L": 50, "C": 100}
    total = 0
    for k, ch in enumerate(roman):
        v = values[ch]
        if k + 1 < len(roman) and values[roman[k + 1]] > v:
            total -= v
        else:
            total += v
    return total

def is_blank(text):
    return text.strip() == ""


# ---------------------------------------------------------------------------
# Step 5. Take the epigraph that follows a heading
# ---------------------------------------------------------------------------

def epigraph_after(body, h):
    """Return the epigraph block that follows the heading at position h, or None.

    THE RULE. In this edition a chapter heading is followed by one blank
    line, then the epigraph, then a gap of TWO blank lines, then the first
    paragraph of the chapter. Ordinary paragraphs are separated by ONE blank
    line. So the epigraph is everything between the heading and the first
    two-blank-line gap.

    Two guards say "no epigraph here":
      * the heading is followed at once by two or more blank lines
        (this is what the PRELUDE looks like), or
      * no two-blank-line gap turns up within MAX_EPIGRAPH_LINES lines
        (this is what the FINALE looks like: its text simply begins).

    ONE EXTENSION (the "second part" rule). If the single block that comes
    straight after the gap is itself closed by another two-blank-line gap,
    it is set off in the same way as the epigraph, and it is kept as a
    second part of the epigraph. In this file that happens once, in
    Chapter II, where an English translation follows the Spanish.

    The result is a dictionary with the lines of the block (single blank
    lines inside it are kept, because they separate stanzas, speakers or
    parts) and the lines of the second part, if there is one.
    """
    k = h + 1
    blanks = 0
    while k < len(body) and is_blank(body[k][1]):
        blanks += 1
        k += 1
    if blanks >= 2:
        return None                                   # guard 1: wide gap straight after the heading

    block = []
    closed = False
    while k + 1 < len(body):
        if is_blank(body[k][1]) and is_blank(body[k + 1][1]):
            closed = True                             # the two-blank-line gap that closes the epigraph
            break
        block.append(body[k])
        k += 1
        if len(block) > MAX_EPIGRAPH_LINES:
            return None                               # guard 2: this is running text, not an epigraph
    if not closed:
        return None

    while k < len(body) and is_blank(body[k][1]):     # step over the gap
        k += 1

    # The "second part" rule. Read the next block, up to its first blank line...
    second = []
    j = k
    while j < len(body) and not is_blank(body[j][1]):
        second.append(body[j])
        j += 1
    # ...and count the blank lines that follow it. Exactly two means it is set
    # off like an epigraph. (Four blank lines would mean the chapter has ended.)
    blanks_after = 0
    while j < len(body) and is_blank(body[j][1]):
        blanks_after += 1
        j += 1
    if blanks_after == 2 and len(second) <= MAX_EPIGRAPH_LINES:
        return {"block": block, "second": second}
    return {"block": block, "second": []}


# ---------------------------------------------------------------------------
# Step 6. Split the attribution off the end of the block
# ---------------------------------------------------------------------------

ITALIC = re.compile(r"_([^_]+)_")       # this edition marks italics with underscores: _Paradise Lost_

def has_capitals_word(text):
    """True if the text has a word of three or more letters printed all in capitals."""
    for word in re.findall(r"[^\W\d_]+", text):
        if len(word) >= 3 and word.isupper():
            return True
    return False

def split_attribution(block_text):
    """Return (epigraph text, attribution). The attribution is '' if there is none.

    THE RULE. Look at the LAST long dash in the block. It introduces an
    attribution only if all three of these hold:

      (a) the dash begins a line, or comes straight after closing
          punctuation ( . ! ? or a closing quotation mark ), so that a dash
          in the middle of a sentence is not mistaken for one;
      (b) what follows the dash runs to the end of the block and is short:
          at most 80 characters and at most one line break;
      (c) what follows contains a word in CAPITALS (how this plain-text
          edition prints an author's name) or a phrase in _italics_
          (how it prints a title).

    Anything else is left in the epigraph, and the epigraph is recorded as
    unattributed.
    """
    k = block_text.rfind(EM_DASH)
    if k == -1:
        return block_text, ""
    before, tail = block_text[:k], block_text[k + 1:]
    before_trimmed = before.rstrip(" ")
    begins_line = before_trimmed == "" or before_trimmed.endswith("\n")
    after_stop = before[-1:] in (".", "!", "?", "\u201d", "\u2019")
    short = len(tail) <= 80 and tail.count("\n") <= 1
    looks_like_credit = has_capitals_word(ITALIC.sub(" ", tail)) or bool(ITALIC.search(tail))
    if (begins_line or after_stop) and short and looks_like_credit:
        return before.rstrip(), EM_DASH + tail.strip()
    return block_text, ""


# ---------------------------------------------------------------------------
# Step 7. Read the attribution
# ---------------------------------------------------------------------------

def parse_attribution(attribution):
    """Pull the printed name and the printed title(s) out of an attribution.

    The NAME is the run of words printed entirely in capitals, outside any
    italics: SHAKESPEARE, BEN JONSON, BEAUMONT AND FLETCHER. At least one
    word in the run must have three or more letters, so that references such
    as 'B. vii.' or 'P. I, s. 2.' are not read as names.

    The TITLES are the phrases between underscores (italics).

    The attribution is then put into one of two kinds:
      'name'  a name in capitals is printed (with or without a title);
      'work'  only a title or label in italics is printed, such as
              _Twelfth Night_ or _Italian Proverb_.
    One exception: a name in capitals that begins 'BOOK OF' is a book, not a
    person, so it is filed under 'work'. This fires once (BOOK OF TOBIT).
    """
    flat = " ".join(attribution.split())          # undo the line wrap inside the attribution
    after_dash = flat[1:]
    titles = [t.strip().rstrip(":,").strip() for t in ITALIC.findall(after_dash)]

    outside_italics = ITALIC.sub(" | ", after_dash)
    best, run = [], []
    for token in outside_italics.split() + ["|"]:
        letters = [c for c in token if c.isalpha()]
        if letters and all(c.isupper() for c in letters):
            run.append(token)
        else:
            if any(sum(c.isalpha() for c in t) >= 3 for t in run) and len(run) > len(best):
                best = run
            run = []
    printed_name = " ".join(best).rstrip(":,")
    if printed_name.endswith("."):
        printed_name = printed_name[:-1]          # the full stop that ends the attribution

    if printed_name and not printed_name.startswith("BOOK OF"):
        kind = "name"
    else:
        kind = "work"
    return {"raw": flat, "kind": kind, "printed_name": printed_name, "titles": titles}


HONORIFICS = ("SIR", "DR.", "DR")
SMALL_WORDS = ("AND", "DE", "OF")

def tidy_name(printed_name):
    """Turn the printed capitals into a plain name: 'SIR HENRY WOTTON' -> 'Henry Wotton'.

    Steps: drop a possessive ending (BURTON'S -> BURTON); drop the
    honorifics SIR and DR.; put the rest in ordinary capitalisation, with
    'and', 'de' and 'of' in lower case. Nothing is added: a surname printed
    alone stays a surname alone.
    """
    name = re.sub(r"[\u2019']S$", "", printed_name)
    words = [w for w in name.split() if w not in HONORIFICS]
    return " ".join(w.lower() if w in SMALL_WORDS else w.capitalize() for w in words)

def group_names(records):
    """Give every 'name' record the name it is counted under.

    Two printed names are counted as the same name when the surname (the
    last word) is the same and the forenames do not disagree: one may be
    missing, or one may be an initial of the other (W. BLAKE and WILLIAM
    BLAKE). A joint name such as BEAUMONT AND FLETCHER is kept whole and
    counted once. The group is labelled with its fullest printed form.
    This is a rule about spelling only; it cannot know whether two
    epigraphs signed DANIEL are by one person.
    """
    def parts(tidy):
        words = tidy.split()
        if "and" in words:
            return tidy, []                       # joint name: the whole string is the key
        return words[-1], words[:-1]

    def agree(a, b):
        if not a or not b:
            return True
        if len(a) != len(b):
            return False
        for x, y in zip(a, b):
            x0, y0 = x.rstrip("."), y.rstrip(".")
            if not (x0 == y0 or (x.endswith(".") and y0.startswith(x0)) or (y.endswith(".") and x0.startswith(y0))):
                return False
        return True

    groups = []                                   # each: {"surname", "forms": [tidy names]}
    for r in records:
        if r["attr_kind"] != "name":
            continue
        tidy = tidy_name(r["printed_name"])
        surname, given = parts(tidy)
        for g in groups:
            if g["surname"] == surname and all(agree(given, parts(f)[1]) for f in g["forms"]):
                if tidy not in g["forms"]:
                    g["forms"].append(tidy)
                r["_group"] = g
                break
        else:
            g = {"surname": surname, "forms": [tidy]}
            groups.append(g)
            r["_group"] = g
    for r in records:
        if "_group" in r:
            g = r.pop("_group")
            r["group"] = max(g["forms"], key=lambda f: len(f.replace(".", "")))
            r["sort_key"] = g["surname"]


# ---------------------------------------------------------------------------
# Step 8. Guess the form and the language
# ---------------------------------------------------------------------------

# A speaker label at the start of a line: a short italic abbreviation with a
# full stop, optionally after a numeral: '1_st Gent_.'  '2_d Gent._'  '_Clown_.'
SPEAKER = re.compile(r"^\s*[\u201c\"]?\d?_[^_\n]{1,12}(\._|_\.)\s")

def guess_form(text, block_as_printed):
    """Guess the form from the way the lines are laid out. Returns one of:

      'dramatic dialogue'  two or more lines begin with a speaker label;
      'single line'        the epigraph is one line long, so the layout
                           cannot show whether it is verse or prose;
      'prose'              the lines are filled out to the right margin;
      'verse'              anything else: the lines break early, as verse
                           is printed.

    "Filled out to the margin" is tested like this. This edition wraps prose
    at WRAP_WIDTH characters, so a prose line ends only because the next
    word would not fit. A line is "filled" if its length, plus one space,
    plus the first word of the next line, would be longer than WRAP_WIDTH.
    An epigraph is prose if, in every paragraph, every line but the last is
    filled. (The first word of the next line is read from the block as
    printed, attribution included, because an attribution that runs on at
    the end, such as 'Quijote."-CERVANTES.', is part of what was wrapped.)

    This is a guess from layout only. It does not read metre or rhyme.
    """
    lines = text.split("\n")
    printed = block_as_printed.split("\n")
    if sum(1 for ln in lines if SPEAKER.match(ln)) >= 2:
        return "dramatic dialogue"
    if sum(1 for ln in lines if not is_blank(ln)) == 1:
        return "single line"
    inner_lines = 0
    for k in range(len(lines) - 1):
        if is_blank(lines[k]) or is_blank(lines[k + 1]):
            continue                              # the last line of a paragraph is not tested
        inner_lines += 1
        next_word = printed[k + 1].split()[0]
        if len(lines[k].rstrip()) + 1 + len(next_word) <= WRAP_WIDTH:
            return "verse"                        # this line stopped short of the margin
    return "prose" if inner_lines else "verse"


# Very common small words in each language. A paragraph is given to the
# language whose list it hits most often. These lists are short and
# home-made; they are enough to tell five languages apart in a few lines of
# text, and nothing more. They cannot tell Middle English from modern
# English: both are reported as English.
FUNCTION_WORDS = {
    "English": "the and of to a in that is it he she his her with for as not but be are was you they i we my "
               "their this which have had by on or all no thou thy thee hath doth me him them what who when where "
               "how than then so if shall would could may must can do at from an one our us there were been its".split(),
    "French": "le la les de des du un une et est que qui je ne pas il elle en ou où on se me mon ma son sa ses ce "
              "cette ces au aux pour dans sur comme avec sans tout plus y lui leur nous vous d l n c j qu s sont".split(),
    "Italian": "il lo la le gli di che e è non per un una del della alla si sua suo mia mio ch chi cui ogni lei "
               "nel con ed a da in o ha fa più tutto poco quel ov ella uom ciò".split(),
    "Spanish": "el la los las de que y no es un una en se lo por con como su sobre mi mio mío pues aquello aquel "
               "ese dijo sino hacia nosotros del al".split(),
    "German": "der die das und zu mit auch du mich mir ein eine nicht ist schon diese zum zur den dem des von auf "
              "sich neu immer meinen ich".split(),
}

def guess_language(paragraph):
    """Return the best-scoring language for one paragraph, or 'undetermined'."""
    words = re.findall(r"[^\W\d_]+", paragraph.lower())
    scores = {lang: sum(1 for w in words if w in vocab) for lang, vocab in FUNCTION_WORDS.items()}
    ranked = sorted(scores.items(), key=lambda kv: -kv[1])
    if ranked[0][1] < 2 or ranked[0][1] == ranked[1][1]:
        return "undetermined", scores
    return ranked[0][0], scores


# ---------------------------------------------------------------------------
# Putting the steps together
# ---------------------------------------------------------------------------

def build_census(path):
    lines = read_source(path)                         # step 1
    total_lines = len(lines)
    body = strip_gutenberg(lines)                     # step 2
    body, chapters_in_contents = strip_contents(body) # step 3

    records = []
    controls = []
    book = {"roman": "", "title": ""}
    for h, (lineno, text) in enumerate(body):         # step 4
        m = BOOK_HEADING.fullmatch(text)
        if m:
            # The book's title is the next line: 'BOOK I.' / 'MISS BROOKE.' It is kept as printed.
            book = {"roman": m.group(1), "title": body[h + 1][1].strip().rstrip(".")}
            continue
        if text in ("PRELUDE.", "FINALE."):
            # Not chapters. The same test is run on them as a control.
            controls.append({"heading": text.rstrip("."), "line": lineno,
                             "epigraph_found": epigraph_after(body, h) is not None})
            continue
        m = CHAPTER_HEADING.fullmatch(text)
        if not m:
            continue

        rec = {
            "n": roman_to_int(m.group(1)),
            "roman": m.group(1),
            "book": book["roman"],
            "book_title": book["title"],
            "line": lineno,
        }
        found = epigraph_after(body, h)               # step 5
        if found is None:
            rec.update({"has_epigraph": False})
            records.append(rec)
            continue

        block_text = "\n".join(t.rstrip() for _, t in found["block"])
        epigraph, attribution = split_attribution(block_text)     # step 6
        second_text = "\n".join(t.rstrip() for _, t in found["second"])
        if found["second"] and not attribution:
            # (does not happen in this file) an attribution under the second part
            second_text, attribution = split_attribution(second_text)

        if attribution:                               # step 7
            a = parse_attribution(attribution)
            rec.update({"attr_raw": a["raw"], "attr_kind": a["kind"],
                        "printed_name": a["printed_name"], "titles": a["titles"]})
        else:
            rec.update({"attr_raw": "", "attr_kind": "none", "printed_name": "", "titles": []})

        full_text = epigraph if not second_text else epigraph + "\n\n" + second_text
        paragraphs = [p for p in re.split(r"\n\s*\n", full_text) if p.strip()]
        langs = []                                    # step 8
        for p in paragraphs:
            lang, _ = guess_language(p)
            if lang != "undetermined" and lang not in langs:
                langs.append(lang)
        flags = []
        if found["second"]:
            flags.append("second part: a further block, set off by blank lines after the attribution, is counted as part of this epigraph")
        if len(langs) > 1:
            flags.append("two languages: " + " and ".join(langs))
        if re.search(r"^\s*(\. ?){3,}\s*$", full_text, re.M):
            flags.append("a line of dots marks an omission")
        if full_text.count("_") % 2:
            flags.append("unbalanced italics marker in the source")

        last = (found["second"] or found["block"])[-1][0]
        rec.update({
            "has_epigraph": True,
            "epigraph_lines": [found["block"][0][0], last],
            "text": full_text,
            "form": guess_form(full_text, block_text if not second_text else block_text + "\n\n" + second_text),
            "langs": langs or ["undetermined"],
            "parts": len(paragraphs),
            "flags": flags,
        })
        records.append(rec)

    # Names: tidy and group them (step 9).
    group_names(records)
    for r in records:
        if not r.get("has_epigraph"):
            continue
        if r["attr_kind"] == "work":
            # Counted under the title as printed, with anything printed before
            # it (the "2" of '2 _Henry VI_'); or under the capitals, for BOOK OF TOBIT.
            before_title = r["attr_raw"][1:].split("_")[0].strip()
            r["group"] = tidy_name(r["printed_name"]) if r["printed_name"] else (before_title + " " + r["titles"][0]).strip()
            r["sort_key"] = r["group"]
        elif r["attr_kind"] == "none":
            r["group"] = "Unattributed"
            r["sort_key"] = ""

    # A cross-reference, made from the file alone: where a title printed
    # without an author is printed WITH a name in another chapter, say so.
    # The record is still counted under the title, not under that name.
    title_to_name = {}
    for r in records:
        if r.get("attr_kind") == "name":
            for t in r["titles"]:
                title_to_name.setdefault(t, []).append((r["printed_name"], r["roman"]))
    for r in records:
        if r.get("attr_kind") == "work":
            for t in r["titles"]:
                for printed, roman in title_to_name.get(t, []):
                    r["flags"].append("the same title is printed with the name %s at Chapter %s; this entry is still counted under the title" % (printed, roman))

    return {
        "records": records,
        "controls": controls,
        "chapters_in_contents": chapters_in_contents,
        "source_lines": total_lines,
    }


def summarise(census):
    """Count everything the page reports. All headline numbers come from here."""
    records = census["records"]
    with_epi = [r for r in records if r.get("has_epigraph")]
    named = [r for r in with_epi if r["attr_kind"] == "name"]
    works = [r for r in with_epi if r["attr_kind"] == "work"]
    unattributed = [r for r in with_epi if r["attr_kind"] == "none"]

    def tally(rows, key):
        out = {}
        for r in rows:
            for value in (r[key] if isinstance(r[key], list) else [r[key]]):
                out.setdefault(value, []).append(r["roman"])
        return out

    by_name = [{"name": name, "count": len(ch), "chapters": ch,
                "printed": sorted({r["printed_name"] for r in named if r["group"] == name}),
                "sort_key": next(r["sort_key"] for r in named if r["group"] == name)}
               for name, ch in tally(named, "group").items()]
    by_name.sort(key=lambda g: (-g["count"], g["sort_key"]))
    by_work = [{"title": title, "count": len(ch), "chapters": ch} for title, ch in tally(works, "group").items()]
    by_work.sort(key=lambda g: (-g["count"], g["title"]))

    top_count = by_name[0]["count"] if by_name else 0
    return {
        "chapters": len(records),
        "chapters_in_contents": census["chapters_in_contents"],
        "numbering_is_1_to_n": [r["n"] for r in records] == list(range(1, len(records) + 1)),
        "with_epigraph": len(with_epi),
        "named": len(named),
        "names": len(by_name),
        "work_only": len(works),
        "works": len(by_work),
        "unattributed": len(unattributed),
        "top_names": [g["name"] for g in by_name if g["count"] == top_count],
        "top_count": top_count,
        "by_name": by_name,
        "by_work": by_work,
        "forms": {k: len(v) for k, v in sorted(tally(with_epi, "form").items(), key=lambda kv: -len(kv[1]))},
        "languages": {k: len(v) for k, v in sorted(tally(with_epi, "langs").items(), key=lambda kv: -len(kv[1]))},
        "two_language_chapters": [r["roman"] for r in with_epi if len(r["langs"]) > 1],
        "second_part_chapters": [r["roman"] for r in with_epi if any(f.startswith("second part") for f in r["flags"])],
        "controls": census["controls"],
        "source_lines": census["source_lines"],
    }


# ---------------------------------------------------------------------------
# Step 9 (continued). Write the data into the page
# ---------------------------------------------------------------------------

DATA_BLOCK = re.compile(r'(<script type="application/json" id="census-data">)(.*?)(</script>)', re.S)

def write_into_page(page_path, data):
    """Replace the JSON block inside index.html. Nothing else in the page is touched."""
    with open(page_path, encoding="utf-8") as f:
        page = f.read()
    if len(DATA_BLOCK.findall(page)) != 1:
        sys.exit("Could not find exactly one census-data block in " + page_path)
    # '<' is escaped so that nothing in the text can close the script block early.
    payload = json.dumps(data, ensure_ascii=False, indent=1).replace("<", "\\u003c")
    page = DATA_BLOCK.sub(lambda m: m.group(1) + "\n" + payload + "\n" + m.group(3), page)
    with open(page_path, "w", encoding="utf-8") as f:
        f.write(page)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if len(args) != 1:
        sys.exit(__doc__)
    census = build_census(args[0])
    summary = summarise(census)

    # A plain audit listing, one line per chapter, printed every time.
    for r in census["records"]:
        if not r.get("has_epigraph"):
            print("%-8s line %-6d NO EPIGRAPH FOUND" % (r["roman"], r["line"]))
            continue
        print("%-8s line %-6d %-5s %-18s %-22s %-28s %s" % (
            r["roman"], r["line"], r["attr_kind"], r["form"], "+".join(r["langs"]), r["group"], r["attr_raw"]))
    printable = {k: v for k, v in summary.items() if k not in ("by_name", "by_work")}
    print(json.dumps(printable, ensure_ascii=False, indent=1))
    for g in summary["by_name"]:
        print("%2d  %-24s %s  printed as: %s" % (g["count"], g["name"], " ".join(g["chapters"]), "; ".join(g["printed"])))
    for g in summary["by_work"]:
        print("%2d  [work] %-24s %s" % (g["count"], g["title"], " ".join(g["chapters"])))

    if "--print" in sys.argv:
        return
    # Fields used only while building are dropped before the data is written.
    for r in census["records"]:
        r.pop("sort_key", None)
    for g in summary["by_name"]:
        g.pop("sort_key", None)
    page = os.path.join(os.path.dirname(os.path.abspath(__file__)), "index.html")
    write_into_page(page, {"summary": summary, "chapters": census["records"]})
    print("Wrote the census into", page)


if __name__ == "__main__":
    main()
