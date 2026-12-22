# Who gets an epigraph: notes

**Built.** `index.html`, a one-file census of the chapter epigraphs in *Middlemarch*, made by `build.py` from Project Gutenberg ebook #145 alone, with its header, footer and table of contents cut.

**Numbers.** 86 chapters, 86 epigraphs. 35 name a writer (23 names; Shakespeare most, 5). 19 print only a title or label. 32 print no name.

**Parsing.** Epigraph: the block between a chapter heading and the first gap of two blank lines. Attribution: a final long dash followed by CAPITALS (name) or `_italics_` (title). Names are grouped by spelling.

**Spot-check.** I read 22 chapters against the file, including II, V, XIV, XXVI, XLVI, L, LXXI and LXXXI. All matched. A character comparison of all 86 passed.

**Fixed.** The first prose rule called II, XLV and LXXXVI verse.

**Probably wrong or debatable.**
- Title-only attributions get no author. Several look like Shakespeare plays (*Measure for Measure* twice, *Twelfth Night*, *Henry V*), so his 5 is a minimum. *Canterbury Tales* (L) is not added to Chaucer's 3.
- II: the English translation counts as a second part; that rule fires once.
- BOOK OF TOBIT is filed with titles by a one-off rule. *Justice Shallow* and *Italian Proverb* are not titles.
- W. BLAKE and WILLIAM BLAKE are merged; both DANIELs are assumed one person.
- XLVI holds two languages. XIV has two verse lines run together.
- Seven one-line epigraphs get no form guess.
- Nothing was compared with a printed edition.
