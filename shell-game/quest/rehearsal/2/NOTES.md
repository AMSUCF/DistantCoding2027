# Dracula's Paperwork: notes

**Built.** `index.html`: a one-file finding aid to every headed document in *Dracula* (Gutenberg ebook #345), with a chart of words per hand. `build.py` parses the text and fills the page.

**Headline.** 216 documents, 17 hands, 10 heading types: 163 diary and journal entries, 20 letters, 10 ship's log entries, 9 telegrams, 6 newspaper cuttings, 8 memoranda, notes and a report. 160,419 words; Seward and the two Harkers wrote 88%.

**Parsing.** Gutenberg's header, licence, front matter and end advertisements are stripped. A document starts at a heading (capitals or an italic paragraph) or at a paragraph opening with an italic date or time and a dash. Type, author and recipient come from headings, by rule.

**Spot-check.** I read 22 documents against the raw text, 12 chosen at random. All had the right type, author, date, chapter and boundaries. Bugs fixed: the log's last entry swallowed the reporter's closing paragraphs; a place line sat in the wrong cutting; chart bars were off scale.

**Probably wrong or debatable.**
- Quoted documents (Dracula's letter and card, four telegrams, Bloxam's scrap) are not listed. Seven found; probably more.
- 34 "Later" or "Midnight" entries count as documents; merged, the total is 182.
- Four documents are undated; no year is printed.
- The log is quoted inside a newspaper report; its captain is unnamed.
- Recipients come only from headings.
- The name-merging table and three exceptions are hand-written.
- Types follow heading words.
- One edition.
