# Script guide

How to write the words of a video: the hook, the shape, the lines, the dialogue, and the check. It works for a 15 second reel and a 20 minute film. Names in `code` are styles in this library.

The tool does the counting for you:

```sh
node scripts/script.mjs --list
node scripts/script.mjs --method modern-arc --seconds 60
node scripts/script.mjs --check script.txt --seconds 60 --topic "Odyssey"
```

The first lists the methods. The second prints the beats with their times and how many words fit in each. The third checks a finished script: length, hook, sentence length, reading level, chatbot phrases, open `[YOU: ...]` questions and how much of it is the maker's own words.

<!-- contents -->
**Contents:** Before you write: five answers · The maker writes, the model edits · Step 1. The opening: triple hook · Step 2. Pick a shape · Step 3. Write the lines · Step 4. Dialogue · Step 5. The ending · Step 6. Check · No slop in scripts · Levels
<!-- /contents -->

## Before you write: five answers

1. **The promise.** What will the viewer get? One sentence. The title and thumbnail make this promise; the script must keep it.
2. **The viewer.** Who exactly, and what do they already know?
3. **The feeling.** One word: wonder, fear, laughter, anger, calm, hope.
4. **The surprise.** The one fact or turn they will not expect. Without one, find one before writing.
5. **The length.** From the platform (see `guides/lifecycle.md`). Then words: about 2.5 spoken words per second, so 60 seconds is about 150 words. Fast shorts reach 3 per second; calm documentaries 2.

## The maker writes, the model edits

No model writes an enjoyable script on its own: it writes a clean, forgettable average. What makes a script worth watching is the maker's: what they saw, what they think, how they talk, what makes them laugh. So the order is fixed:

1. **Raw material first.** Before any draft, ask the maker for it in one message: a two-minute voice memo or rough notes telling it as they would to a friend, the one thing only they know or saw, their opinion, and any line they would really say. Save it as `raw.md` beside the script (a voice memo goes through `captions.mjs` or any transcriber first).
2. **The model shapes, never invents.** It finds the hook in their material, orders it on the method, cuts, tightens and times it, and keeps their words and phrasing wherever they work. It never makes up their experiences, opinions, results or jokes. Where only the maker can answer, it writes `[YOU: the question]` ("[YOU: what did you think when the door opened?]") and leaves it open.
3. **Rounds led by the maker, at least two.** They read it aloud and mark lines `cut`, `flat`, `not me` or `love`; the model rewrites only the marked lines and keeps the loved ones untouched. A script nobody has read aloud is not ready.
4. **The checker holds it to this.** `script.mjs --check` flags any `[YOU: ...]` left open and says how much of the script is the maker's own words (from `raw.md`); under about 15% it reads as the model's voice, not theirs.

A maker with no material yet still gets a draft, marked as a draft, full of `[YOU: ...]` questions instead of invented colour. A handwritten script from the maker skips step 1 and 2: the model only checks, times and labels it, and suggests cuts.

### Voice DNA

Before writing for a channel, read the maker's last five videos (transcripts) or, with no channel yet, one paragraph they write the way they talk. Write `voice.md`: eight rules they can edit (how they open, their average sentence length, words they repeat, how they joke, how they explain, how they close, what they never say, how they address the viewer). Every script is checked against those rules before it is shown, and a line that breaks one is rewritten.

## Step 1. The opening: triple hook

Every video opens with three moves, before any method:

1. **Context.** Say what the video is about in the first half of the first sentence. Show it and write it on screen at the same moment. The later the topic arrives, the more people leave.
2. **Lean.** One or two sentences that tip the viewer one way: a number, a pain, a benefit, a shock.
3. **Snapback.** Tip them the other way. "But the wall is not the strange part." Change the picture hard at the same moment.

Test it: read only the first two sentences. Is the topic clear? Do you want to know more? If not, rewrite before going on.

Weak: "So today I wanted to talk about something really interesting that happened a long time ago."
Strong: "The Odyssey took ten years. The war before it took ten too. But the ten years at sea were mostly spent in one place."

### Kinds of hook

| Hook | Shape | Example opening |
|---|---|---|
| Flip a belief | "You think X. It is Y." | "Goldfish do not have a three second memory." |
| Exact number | A number too big or too small | "This bridge moved 40 centimetres and nobody died." |
| Result first | Show the end, then go back | "This room cost 80 dollars." |
| Stakes | Someone could lose something | "She had nine minutes of air left." |
| Question with a gap | Ask what they cannot answer | "Why do all pirate maps have an X?" |
| Odd picture | Show something that should not be | A boat on a roof, then: "This is in Iceland." |
| Pain | Their problem, in their words | "Your phone dies by lunch." |
| Warning | A mistake they are making | "Stop rinsing rice like this." |
| Challenge | A test or a bet | "I tried to live on one dollar a day." |
| In the middle | Start inside the action, explain later | See `in-medias-res`. |

Never open with a greeting, your name, "in this video", or a long build-up. Say who you are later, if at all.

### Find the key picture first

Before writing a word of the hook, find the picture for the first three to five seconds. The hook is written to that picture, not the other way round. If you cannot show the idea (only abstract words like "the future of storytelling"), make a picture that shows it, or choose another idea. A hit and a flop by the same maker differed mostly here: "life-size floor plans" showed exactly what was said; "generative world models" showed rooms that did not match the words.

### Four layers say one thing

A hook has four layers, and they must agree:

| Layer | What it is | Rule |
|---|---|---|
| Picture | The first frame and its motion | Enough motion to catch the eye, not so much it confuses |
| Words on screen | Three to five big words | The spoken hook boiled down, placed on the thing they name |
| Spoken | The first one to three sentences | Short, plain, staccato |
| Sound | Music and effects | Fits the mood; one hit on the turn |

People look, then hear, then look back to check. If the picture says one thing and the voice another, they get lost and leave.

### Six stances for the same idea

Any topic can open from any of these. Pick the one that gives the biggest contrast with the key picture:

| Stance | The contrast | Example (a new backpack) |
|---|---|---|
| Future | Now versus what is coming | "This backpack changes how people travel." |
| Test | I tried it, here is what happened | "I carried it 7,000 miles. It has three flaws." |
| Lesson | Here is how to do it right | "Pack for a summer abroad like this." |
| Stun | A picture or sound that stops the thumb, then any other stance | Fast match cuts of ten backpacks: "Which one is best?" |
| Secret | You do not know this yet | "The company is not telling you about this flaw." |
| Against | Everyone believes X, I say Y | "Everyone loves this bag. Daily, it is overrated." |

### Order of the opening

Lead with **what is happening and why it matters**, then **who and how we know**, then **where and when** as colour. "The future of film is changing. A studio head is worried. He said it on stage last week." Not "Last week, at a conference, ..."

### Common ground

Start where the viewer already is: their pain or the benefit ("If you want better sleep..."), or wrap the strange thing in something they know (a famous place, film or object as a comparison). New words with no anchor make people feel lost, and they leave.

### Curiosity, not bait

A good hook opens a gap the video really closes, early. Bait is a promise the video does not keep. Viewers leave, and platforms measure whether people were satisfied, not only whether they clicked. The test: would the viewer say "that was worth it" at the end?

### What is proven, and what is folklore

| Claim you will hear | What is true |
|---|---|
| "Curiosity is a gap between what you know and want to know" | Yes, a well-tested idea in psychology since 1994. Curious brains also remember more |
| "Pictures are 100 times stronger than words" | The number is invented. Pictures are understood before speech, so lead with them |
| "Attention spans are now shorter than a goldfish's" | A myth from a marketing report. People switch screens more often; they can still watch an hour if it is good |
| "The classic story arc is dead online" | Too strong. The opening must be strong; the middle can still be a classic shape |
| "Half your viewers leave in 30 seconds" | Often true on YouTube, but read your own retention graph |
| "Each step releases more dopamine" | A teaching picture. Anticipation and reward are real; the exact ladder is not measured |

Use the rules; do not repeat the folklore to your audience.

## Step 2. Pick a shape

Choose one method for the body. Run `--method <id>` to get its beats and word counts for your length.

| Method (id) | Level | Best for |
|---|---|---|
| Hook, middle, payoff (simple) | First video | Anything short when starting out |
| Three acts (three-act) | First video | Stories with a person who wants something. See `three-act-structure`. |
| Problem, agitate, solve (pas) | First video | Adverts, offers |
| Before, after, bridge (before-after) | First video | Transformations |
| Ranked list, best last (countdown) | First video | Top fives, tools, places |
| Myth, then fact (myth-fact) | First video | Busting a belief |
| Tutorial (tutorial) | First video | How to make or fix something |
| Verdict first (verdict-first) | First video | Reviews, comparisons |
| Day or journey (journey) | First video | Vlogs, travel, routes |
| Modern story arc, in loops (modern-arc) | Getting good | Shorts that must hold every second; long videos, a loop per section |
| Explainer curve (explainer-curve) | Getting good | How and why videos |
| But and therefore (but-therefore) | Getting good | Anything that feels like a list |
| Story circle (story-circle) | Getting good | Character stories. See `story-circle`. |
| Kishotenketsu (kishotenketsu) | Getting good | Calm, surprising stories with no villain. See `kishotenketsu`. |
| Mystery (mystery) | Getting good | True crime, unsolved history. See `mystery-clue-chain`. |
| Comedy escalation (escalation) | Getting good | Sketches, skits. See `comedy-of-escalation`. |
| Hero's journey (heros-journey) | Pro | Epics, myths, long docs. See `hero-s-journey`. |
| Video essay (essay) | Pro | Arguments and analysis |
| What is, what could be (sparkline) | Pro | Talks, pitches, causes. See `sparkline-what-is-what-could-be`. |

Not sure? For a short, use **modern-arc**. For a how or why video, **explainer-curve**. For a story with a person, **three-act**. For an advert, **pas**.

### The modern story arc, in more detail

Old stories climb slowly to one climax. Short videos cannot wait. Start at 70 out of 100, jump to 90 fast, then peak and release every 10 to 15 seconds. Each peak is a loop:

1. **Stakes:** someone to root for, something at risk, a clock.
2. **Question:** the one thing the viewer now needs to know.
3. **Headfake:** the answer they expect, then the opposite.
4. **Rehook:** answer part of it and open the next question straight away.

Put the biggest change of picture, camera or sound on each headfake. Several loops make the video; the last one closes with the payoff.

### Five things every story needs online

1. **A villain.** Not always a person: a rule, a myth, the sea, the old way. Hero against nothing is dull.
2. **Someone to root for.** Make the viewer see themselves in the hero or the cause.
3. **Rehooks.** Close one question and open the next before the energy drops.
4. **One line people can repeat.** The whole story in a sentence a viewer could tell a friend. Say a hard point twice: once plainly, once as to a child.
5. **Pictures for every point.** If you have to describe a picture in words, show it instead.

### The attention ladder

Check every video climbs these steps: **catch** the eye (colour, motion, light, in your own look, not the same as everyone), **ask** a question in the viewer's head, let them **guess** (and headfake), **answer** with something they did not expect, then earn **liking** (a real person, a voice, taste) and **trust** (useful again and again). Faceless channels find the last two hard: give them a recognisable voice, style and point of view.

### But and therefore

Read your beats with "and then" between them. If that sounds right, the story is a list. Rewrite so each beat joins the last with "but" (something goes wrong) or "therefore" (so they do something). Lists bore; causes pull.

## Step 3. Write the lines

### Rules for every line

- **One idea per sentence.** Mostly short sentences, with a longer one now and then for rhythm.
- **Words a 12 year old knows.** Say a hard word once, then say it simply: "the keel, the spine of the boat".
- **Active voice.** "The wave hit the ship", not "the ship was hit by a wave".
- **Exact beats vague.** "40 centimetres", not "a lot". "A rusted Ford", not "an old car".
- **Say the key point twice,** once in its own words and once in the plainest way.
- **Cut what they do not need.** Then cut a third more.
- **Write for the ear.** Read it aloud. Where you stumble, rewrite.
- **Show it, then stop talking.** If the picture says it, delete the words.
- **Tease, then pay.** Promise a reveal ("the third one is the strange one"), and deliver it later.

### Two columns: what we see, what we hear

Write every script as two columns, or as pairs of lines. It is the storyboard's first draft.

```
[0:00] SEE: a boat on a house roof, wide.  TEXT: "Iceland, 1973"
       HEAR: "This boat has sat on a roof for fifty years."
[0:03] SEE: close on the rusted hull.
       HEAR: "Nobody put it there."
```

Each SEE must add something the HEAR does not say. If they say the same thing, change the picture.

### Labels

Label each line with its beat (Context, Lean, Snapback, Stakes, Headfake...). The checker reads lines that start with `[Beat]` or `[0:12]` and checks the timing against your method.

## Step 4. Dialogue

When people speak to each other on screen.

### What dialogue is for

Every line must do at least one of: move the story, show who the speaker is, raise the tension, or get a laugh. A line that only passes on facts is usually better as a picture.

### Rules

- **People rarely say what they mean.** They talk around it. "Your coffee is cold" can mean "you have been gone too long". This is subtext. Let the viewer work it out.
- **Say it straight only at the turn.** One plain, true line at the biggest moment hits hard because the rest was hidden.
- **Each person sounds different.** Different word length, different rhythm, a word only they use. Test: cover the names. Can you still tell who speaks?
- **Cut the hellos and goodbyes.** Enter late, leave early. Start the scene in the middle of the talk.
- **Do not explain what both know.** "As you know, we have been married ten years" is for the audience and sounds false.
- **Interrupt.** Real people cut in, trail off, answer the wrong question.
- **Short lines.** Most lines under 12 words. A speech is a special event.
- **Actions speak too.** A look, a door closing, a cup put down hard can replace a line.
- **Read it aloud with other people** (a table read). Lines that make readers trip or laugh by accident get rewritten.

### Format

For a scene with several speakers, use screenplay order: the place, what we see, then each name and line.

```
KITCHEN, NIGHT
Rain on the window. MARA (60s) dries one plate, over and over.

MARA
Your coffee's cold.

TEO
I was at the harbour.

MARA
Till two?
```

### Narration and voice-over

- Talk to one person, not "you guys".
- Do not describe the picture. Add to it: the why, the feeling, the number.
- Leave gaps. Two seconds of only picture and sound after a big line lets it land.
- Write the stress you want. If one word must hit, put it at the end of the sentence.

### Dialogue for AI video and lip-sync

- Keep one line to the length of one clip: about 2.5 words per second, so a 6 second clip holds about 15 words.
- One speaker per clip. Say who speaks and how ("she says quietly, without looking up").
- Write numbers and odd names the way they sound, or the voice will misread them.
- Keep the same voice and the same words in every take; change only the direction.

## Step 5. The ending

- **Pay the promise.** The best line of the video goes here, not in the middle.
- **Stop soon after.** Once the promise is kept, viewers leave. One more line at most.
- **Send them on.** Name the next video, or ask one question that is easy to answer in a comment.
- **Echo the hook.** A phrase planted early pays off word for word at the end (a curse that comes true, the opening line said again with new weight). It makes the ending feel earned.
- **Loop (shorts).** Make the last line run into the first, so a replay feels natural.

Never end with a summary of what they just watched, or with "thanks for watching, see you next time".

## Step 6. Check

Run `node scripts/script.mjs --check script.txt --seconds <length>`. It prints:

- the word count and the time it takes to say at your pace, against your length
- whether the topic is in the first sentence (`--topic`)
- sentences over 20 words
- the reading level (aim for school year 6 to 8)
- chatbot phrases and how many "and then" joins

### Check it against a writer

Add `--writer <id>` to hold the script to one writer's working rules: `node scripts/script.mjs --check script.txt --writer chekhov`. `node scripts/crew.mjs --writer list` shows the 18 (Chekhov, Hemingway, Vonnegut, Orwell, Elmore Leonard, Twain, Carver, Le Guin, Saunders, Didion, Ephron, Billy Wilder, Sorkin, McKee, the Pixar story rules, Poe, Aristotle, Rod Serling). Each rule is either measured (it can fail the check) or an eye rule (listed for you to read against). Examples:

- **Chekhov:** mark everything set up early as `[plant: the key]` and where it returns as `[payoff: the key]`. The check fails a plant that never pays off and a payoff that was never set up. It also fails a warm-up opening, feelings named instead of shown, and an ending that explains its moral.
- **Hemingway:** sentences averaging over 15 words, too many adverbs, named feelings.
- **Orwell:** worn phrases, long words, filler words, the passive.
- **Elmore Leonard:** opening on the weather, exclamation marks, "suddenly", adverbs.

Borrow the rules, never the writer's lines, plots or characters, and do not say a script is "by" them.

Then ask yourself:

1. Read only the first two sentences. Clear topic? Curious?
2. Where is the surprise? Is it in the first third?
3. Is there a change (question, turn, reveal) at least every 15 seconds in a short, every minute in a long video?
4. Does every SEE add to its HEAR?
5. Cover the speaker names. Can you tell who speaks?
6. Is the best line at the end?
7. Read it aloud at the real pace with a timer. Does it fit?

## No slop in scripts

A chatbot first draft is easy to spot. Leave these out:

- **Stock phrases:** "let's dive in", "in today's fast-paced world", "buckle up", "game-changer", "unlock the secrets", "a testament to", "rich tapestry", "embark on a journey", "without further ado". The checker lists them all.
- **The "not just X, it's Y" pattern** in every paragraph.
- **Lists of three adjectives** ("bold, vibrant and timeless").
- **Questions it answers at once,** again and again ("The answer? Simple.").
- **Fake drama:** "you won't believe", "mind-blowing", "everything changed".
- **Vague size words** where a number should be: "massive", "countless", "a huge amount".
- **Same rhythm every sentence.** Real speech changes speed.
- **No point of view.** A script that never says what you think is a summary, not a video.

What to bring instead: one thing only you know or saw, exact numbers with sources, your own opinion, and words you would say to a friend.

## Levels

- **First video:** triple hook, one method from the "First video" rows, 150 words a minute, read it aloud once.
- **Getting good:** two-column script, labelled beats, a rehook every 10 to 15 seconds, the checker clean, a second draft a third shorter.
- **Pro:** an outline approved before writing, a table read, an animatic with a scratch voice to test the timing, and a retention graph from the last video used to decide where this one must turn.
