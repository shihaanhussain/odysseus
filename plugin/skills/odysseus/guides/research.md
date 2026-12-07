# Research and fact-check guide

Viewers forgive a plain edit; they do not forgive a wrong fact. One wrong number in a video becomes the top comment, and a channel known for errors loses trust it rarely gets back. Research also makes better videos: the surprising detail nobody else used is found here, not in the edit. This guide covers the question, sources, the two-source rule, studies and numbers, quotes, pictures and footage, chatbots, the fact sheet, saying what is uncertain, citing, corrections, and the legal basics, at three levels.

```sh
node scripts/facts.mjs --sheet "the Great Molasses Flood" facts.md      # a blank fact sheet
node scripts/facts.mjs --check facts.md                                 # every claim has two independent sources, a primary one for numbers
node scripts/facts.mjs --script script.txt --facts facts.md             # every number, year, name, quote and "biggest" in the script is on the sheet
node scripts/facts.mjs --cite facts.md                                  # on-screen source lines and the description source list
```

<!-- contents -->
**Contents:** Start with the question · The source ladder · The two-source rule · Reading a study · Numbers · Quotes · Pictures, footage and maps · Chatbots and AI search · The fact sheet · Saying what is uncertain · Citing on screen and in the description · Corrections · Legal basics (not legal advice) · No slop in research · Check before the script is final · Levels
<!-- /contents -->

## Start with the question

Write the one question the video answers before you read anything ("why did a tank of molasses kill 21 people?"). Research to answer that question, not to collect everything about the topic. Keep a second list for the surprises you find on the way; one of them is usually the hook.

## The source ladder

| Rung | What it is | Examples | Use it for |
|---|---|---|---|
| Primary | The thing itself | The study, the court record, the census table, the letter, the patent, the archive film, the person who was there | Every number, date, quote and key claim |
| Secondary | Someone careful reporting it | A history book with footnotes, a review paper, a newspaper of record, a museum page | Context, the story, finding the primary |
| Tertiary | A summary of summaries | Encyclopedias, Wikipedia, textbooks | A starting map; follow its footnotes |
| Leads | Where you heard it | Videos, blogs, forums, social posts, list sites, chatbots | Ideas of what to check, never as proof |

Climb the ladder: start anywhere, but end on a primary source for everything that matters. A good secondary source shows its sources; a bad one does not.

## The two-source rule

Every number, date, name, quote, and every "first", "only", "biggest" or "never" needs **two sources that did not copy each other**.

- **Independent means a different origin.** Five news sites quoting the same press release are one source. List sites copy each other constantly.
- **Watch for circular reporting.** A fact enters Wikipedia without a source, a newspaper copies it, and Wikipedia then cites the newspaper. Trace each fact back to where it began.
- **When sources disagree,** say so in the video, or choose the better source and say why ("the official count was 21; some accounts say more").

## Reading a study

- **Read the study, not the headline about it.** Headlines turn "linked to" into "causes".
- **Who, how many, how long?** A study of 20 students for a week is not a study of everyone forever.
- **Linked or caused?** Most studies find a link. Only an experiment, or very strong evidence, shows a cause.
- **How big is the effect?** "Doubles the risk" of something very rare is still rare. Give the plain numbers ("from 1 in 10,000 to 2 in 10,000").
- **Peer reviewed or preprint?** Preprints are not yet checked by other scientists; say so.
- **Has it been repeated?** One surprising result is a maybe. Look for reviews that combine many studies.
- **Who paid?** Note funding, and be careful when the funder sells the answer.

## Numbers

- **Check units and dates.** Miles or kilometres, US or imperial gallons, which year's money, which year's population.
- **Compare fairly.** Totals or per person? A big country has more of almost everything.
- **Round honestly.** If the source says "about", say "about". Do not turn an estimate into an exact number for drama.
- **Money over time** needs inflation: say "about $X in today's money" and name how you converted it.
- **Picture the number.** After checking it, show it against something known (see the scale angle in `guides/idea.md`).

## Quotes

- **Word for word,** from the original speech, book, letter or recording. If you shorten it, show the cut.
- **Famous quotes are often wrong.** Many lines attributed to famous people were never said by them. Find the first time the words appear; quote researchers and archives help.
- **Context.** A quote must mean in your video what it meant when it was said.

## Pictures, footage and maps

- **Check where a picture came from.** A reverse image search finds older copies. Old photos are often mislabeled, cropped or from another event.
- **Check what it shows.** Date, place, and whether it shows what your words say. If it is an illustration or a reconstruction, label it.
- **Licence every asset.** Public domain (many government and very old works), Creative Commons with the right terms, licensed stock, or your own. Record each in the fact sheet with its credit line. Fair use is narrow and depends on the country; do not rely on it for whole clips or music.
- **Maps:** borders and names change. Use a map from the period, or say the map shows today's borders.

## Chatbots and AI search

- **Use them for leads,** never as a source. Ask "where could I find the original record of X?", then go there.
- **Check that every citation exists.** Chatbots invent studies, books, page numbers and quotes that look real. Open each one.
- **Do not let a chatbot summarise a study for you as the final word.** Read the abstract, the method and the results yourself.
- **AI pictures of real events or people** must be labelled as illustrations, never passed off as records.

## The fact sheet

Keep one fact sheet per video (`facts.mjs --sheet` makes it): a table of every claim, its two sources, the kind (primary, secondary, estimate) and where exactly in the source (page, table, timestamp). It also has rows for disputed claims, people you quote, and every picture, clip and map with its licence.

```
| Claim | Source 1 | Source 2 | Kind | Note |
|---|---|---|---|---|
| 21 people died | Puleo, Dark Tide, 2003 | https://www.mass.gov/... | primary | death records |
```

`facts.mjs --check` flags claims with no source, one source, sources from the same place, numbers with no primary source, weak sources (chatbots, social posts, list sites, blogs), Wikipedia cited directly, hidden sources ("studies show", "experts say") and round numbers that might need "about".

Then check the script against the sheet: `facts.mjs --script script.txt --facts facts.md` lists every number, year, name, quote and strong word ("first", "biggest", "invented") in the script that is not on the sheet. Add each with its sources, or cut it. A fact added during the edit goes on the sheet before it goes in the video.

## Saying what is uncertain

Honest uncertainty is more interesting than false certainty:

| Instead of | Say |
|---|---|
| "It was 25 feet high" (one witness) | "Witnesses said it was about 25 feet high" |
| "Scientists proved" | "A 2016 study found" |
| "This caused that" | "This is linked to that; here is why it might be the cause" |
| "Nobody knows" | "There are two explanations, and here is the evidence for each" |
| Presenting one side of a real debate | Both sides, and which has the stronger evidence |

## Citing on screen and in the description

- **On screen:** a small source line in a lower corner while the fact is shown ("Source: Puleo, 2003"). Keep it inside the safe area (see `guides/captions.md`).
- **In the description:** a "Sources" list with links (see `guides/publishing.md`). `facts.mjs --cite` prints both from the sheet.
- **For Shorts and Reels:** sources in the caption or a pinned comment.

## Corrections

- **Pin a correction** in the comments, and add it to the description, as soon as you know.
- **For a serious error,** add an on-screen correction if the platform's editor allows it, or re-upload.
- **Thank the person who found it.** Viewers trust channels that correct themselves.

## Legal basics (not legal advice)

- **Living people:** saying something false and damaging about a real person can be defamation. Stick to what records show; use "accused", "charged" or "alleged" until a court decides.
- **Crimes and victims:** be careful with names of victims and of people never convicted. Do not show addresses or private details.
- **Copyright:** licence what you use (above). Quoting a short piece to discuss it may be allowed in some countries; using it as decoration usually is not.
- **Health, money and law topics** get checked more strictly by platforms and viewers: use primary sources and say what you are not (a doctor, a lawyer).

## No slop in research

- No chatbot as the only source, and no citation that you have not opened.
- No "studies show" without the study, no "experts say" without the expert.
- No fact copied from another video or a list site without tracing it to the origin.
- No made-up precision: no exact numbers for things that are estimates.
- No misattributed quotes, no mislabeled old photos, no AI pictures of real events passed off as real.
- No folklore repeated as fact (the classic myths in `guides/script.md` "What is proven, and what is folklore").

## Check before the script is final

1. `node scripts/facts.mjs --check facts.md` shows no problems.
2. `node scripts/facts.mjs --script script.txt --facts facts.md` finds nothing missing.
3. Every quote is word for word from the original.
4. Every picture, clip and map has a source and a licence on the sheet.
5. Uncertain things are worded as uncertain.
6. The sources list is ready for the description.

**Hand on to the plan and the script:** the fact sheet, the one surprise, and the list of assets with their licences.

## Levels

**First video.** Write three facts and where each came from. Open every source yourself. If a fact has only one source, say "according to ___".

**Getting good.** A fact sheet for every video, checked with `facts.mjs --check`. Two independent sources for every number, name and date, a primary source for numbers, and the script checked against the sheet. Sources on screen and in the description.

**Pro.** Go to the first sources: archives, court records, datasets, the study's own data, interviews with the people involved. Find the detail nobody else used. Keep a source library across videos, have a second person check the sheet before the edit locks, and publish corrections openly.
