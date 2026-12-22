#!/usr/bin/env node
// Finds the signs of AI-written text in anything Odysseus writes: a script's voiceover and dialogue, captions, titles,
// descriptions, posts and replies. The 23 patterns come from blader/humanizer (MIT, scripts/humanizer/SOURCE.md); the
// rewrite method is guides/humanize.md. This finds them; the writer rewrites, then runs it again.
//   node scripts/humanize.mjs check <file> [--kind script|dialogue|caption|title|description|post|reply|prose]
//        [--voice voice.md] [--json]       every tell with its line and the fix; exit 2 while one needs a rewrite
//   node scripts/humanize.mjs check - --kind title < titles.txt      text from stdin
//   node scripts/humanize.mjs kept <before> <after> [--removed "the Boston Globe; 35"] [--cuts] [--json]   (--cuts: only what left is refused; a new fact is listed and left to facts.mjs)
//        after a rewrite or a new draft: every number, date and name of the old text is still there, and none is new.
//        A cut made on purpose is named in --removed, so nothing the maker approved goes missing in silence; exit 2 otherwise.
//   node scripts/humanize.mjs list         the 23 patterns
//   node scripts/humanize.mjs shape <file> [--json]     tells in how the text is built (word lists miss them): every sentence one length,
//        every paragraph one size, the same opening word, a list of three in each paragraph, a short kicker closing each. Marked
//        sentence by sentence; a count, not a probability. One alone is left; two need a rewrite (exit 2). For written text
//        (descriptions, posts, articles, guides); a script's rhythm is script.mjs --check.
//   node scripts/humanize.mjs test         self-check: each "before" example caught, each "after" passes
// --kind is guessed from the file name when left out (script.txt is a script, .srt and .vtt are captions).
// --voice: the maker's own writing (voice.md, or any sample); a habit their sample has, such as dashes, is not a tell.
// Verdict, as the humanizer rules it: patterns 1 to 5 need a rewrite on one sighting; a pattern marked weak counts only
// beside another tell; dialogue and replies are informal, so one tell there is left alone (chatbot residue excepted)
// and two make the line a rewrite. A contrast or a staged reveal is allowed in the hook, a snapback, a headfake or a
// rehook (guides/script.md, step 1): there it corrects what the viewer was just led to believe.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const words = a => new RegExp('\\b(' + a.join('|') + ')\\b', 'i');
// [number, name, weak alone, kinds it applies to ('spoken' = script, dialogue, caption), test, fix]
export const PATTERNS = [
  [1, 'Not X but Y', false, 'all', null, 'Say Y directly. Keep a contrast only when the "not" half corrects something the viewer really believes, or both halves add a fact.'],
  [2, 'One-line closer or dramatic fragments', false, 'all', null, 'Cut a closer that repeats the point; merge a row of fragments into one sentence with a specific claim.'],
  [3, 'A saying that sounds deep', false, 'all', words(['the real question is', 'at its core', 'in reality', 'what really matters', 'fundamentally', 'the deeper issue', 'the heart of the matter', 'is the language of', 'the currency of', 'the architecture of', 'becomes a trap', 'not a tool but a mirror']), 'Replace the saying with the specific claim.'],
  [4, 'A staged run-up before the point', false, 'all', null, 'Remove the run-up and make the point; name "the part" instead of pointing at it.'],
  [5, 'Arguing with no one', false, 'all', words(["this isn'?t (mainly |really |just )?about", "i'?m not saying", 'to be clear', "don'?t get me wrong", 'this is not to say', 'some (might|would|will) say', 'a tempting approach', 'one might be tempted', 'it would be easy to just', 'an obvious approach would be']), 'Drop the defence against an objection nobody raised; keep a real claim inside it.'],
  [6, 'A forced triad', false, 'all', null, 'Check each of the three adds its own idea; merge them or keep the strongest.'],
  [7, 'The same opening word, sentence after sentence', false, 'all', null, 'Merge the sentences, change the subject, or start with the action (unless the repeat is a deliberate rhythm).'],
  [8, 'Dashes as the connector', true, 'all', null, 'Use a full stop, a comma, a colon or brackets. Spoken lines read best with full stops.'],
  [9, 'Stacked qualifiers', true, 'all', words(['could potentially', 'might arguably', 'could possibly', "it'?s also possible", 'to be fair', 'in some cases it may', 'this is an inference']), 'Keep one qualifier, and only where the source supports the doubt.'],
  [10, 'A hyphenated pair after its noun', true, 'written', /\b(is|are|was|were|be|been|seems?|looks?)\s+(high-quality|well-known|well-documented|long-term|real-time|short-term|full-time|up-to-date|world-class|state-of-the-art)\b/i, 'Drop the hyphen after the noun: "the plan is long term".'],
  [11, 'A missing subject', true, 'all', /(^|[.!?]\s+)no \w+ (needed|required)\b/i, 'Say who does it: "You don\'t need a..."'],
  [12, 'A stock AI word', false, 'all', null, 'Use the plain word, or cut it.'],
  [13, 'Inflated significance', false, 'all', words(['stands as a testament', 'a testament to', 'a (pivotal|crucial) (moment|role|step)', 'plays? a (key|crucial|pivotal|vital) role', 'underscores? (its|the) importance', 'reflects a broader', '(enduring|lasting) legacy', 'setting the stage for', 'evolving landscape', 'indelible mark', 'continues to thrive', 'the future looks bright', 'exciting times (lie )?ahead', 'a step in the right direction', 'marking a (new|turning|pivotal)']), 'Keep the fact and drop the significance; end on the last concrete fact.'],
  [14, 'A vague connection', true, 'all', words(['associated with', 'in association with', 'in connection with']), 'Name how they are connected (founded, ran, caused). If you do not know, keep it vague.'],
  [15, 'A shallow -ing phrase', false, 'all', /,\s*(highlighting|underscoring|emphasizing|emphasising|ensuring|reflecting|symbolizing|symbolising|contributing to|cultivating|fostering|encompassing|showcasing)\b/i, 'Keep the fact; cut the -ing phrase unless a source says it.'],
  [16, 'Sales language', false, 'all', words(['nestled', 'in the heart of', 'breathtaking', 'must-visit', 'stunning', 'renowned', 'diverse array', 'rich (cultural )?(heritage|history|tapestry)', 'natural beauty', 'groundbreaking', 'commitment to', 'exemplifies', 'profound']), 'Say what the thing is.'],
  [17, 'Borrowed authority', false, 'all', null, 'Name who said it and what they found, or cut the claim.'],
  [18, 'Avoiding is, are and has', false, 'all', words(['serves as', 'stands as', 'functions as', 'operates as', 'boasts']), 'Use is, are or has.'],
  [19, 'Bold as decoration', false, 'written', null, 'Remove the bold; turn a list of bold labels into a sentence.'],
  [20, 'Decorative headings and emoji', false, 'written', null, 'Sentence case, no emoji or arrows as decoration.'],
  [21, 'Curly quotes', true, 'written', /[“”]/, 'Straight quotes, as typed.'],
  [22, 'Chatbot residue', false, 'all', words(['i hope this helps', 'of course!', 'certainly!', 'great question', "you'?re absolutely right", 'would you like me to', 'want me to', 'should i continue', 'let me know if', 'here is an? (overview|summary|breakdown)', 'as an ai']), 'Remove the wrapper, keep the content.'],
  [23, 'A knowledge-limit disclaimer', false, 'all', words(['as of my last', 'my last training', 'while specific details are limited', 'based on available information', 'not publicly available', 'not widely documented', 'in the (provided|available) sources', 'maintains a low profile', 'it is believed that']), 'Say what is known, or leave it out.'],
];
const AIWORDS = ['additionally', 'align with', 'bolstered', 'crucial', 'deep dive', 'delves?', 'delving', 'enduring', 'enhances?', 'garner(s|ed)?', 'interplay', 'intricate', 'intricacies', 'landscape of', 'meticulous(ly)?', 'pivotal', 'showcas(e|es|ed|ing)', 'tapestry', 'testament', 'underscores?', 'underscored', 'vibrant', 'key (role|factor|takeaway|insight|moment|component)', 'valuable insights?', 'robust (framework|approach|solution)'];
const INFORMAL = new Set(['dialogue', 'reply']);
const SPOKEN = new Set(['script', 'dialogue', 'caption']);
const BEAT = /\[(hook|lean|context|snapback|headfake|head-fake|rehook|re-hook|twist|reveal)\b/i;

function guessKind(f) {
  const b = path.basename(f || '').toLowerCase();
  if (/\.(srt|vtt)$/.test(b)) return 'caption';
  if (/title/.test(b)) return 'title';
  if (/desc/.test(b)) return 'description';
  if (/script|\bvo\b|voice/.test(b)) return 'script';
  if (/post|share|caption/.test(b)) return 'post';
  if (/repl|comment/.test(b)) return 'reply';
  if (/dialog/.test(b)) return 'dialogue';
  return 'prose';
}

// the lines to read, each with its number, the kind it is read as, and whether it sits in a beat where a contrast is allowed
export function units(text, kind) {
  const L = text.split(/\r?\n/), out = [];
  let beat = false, spokenN = 0, see = '', speaker = null, action = false, beatId = 0;
  const screenplay = kind === 'script' && L.some((l, i) => /^\s*[A-Z][A-Z .'-]{1,30}(\s*\([^)]*\))?\s*$/.test(l) && !/^\s*(SEE|HEAR|TEXT)\b/.test(l) && (L[i + 1] || '').trim() && !/^\s*[A-Z][A-Z ,.'-]+$/.test(L[i + 1]));
  L.forEach((raw, i) => {
    let t = raw;
    if (kind === 'caption') { if (/^\s*(\d+|WEBVTT.*|[\d:.,]+\s*-->\s*[\d:.,]+.*)\s*$/.test(t)) return; }
    if (kind === 'script') {
      if (/^\s*#/.test(t)) return;
      if (screenplay && !/\b(HEAR|SEE):/i.test(t)) { // screenplay layout (guides/script.md, step 4): heading, action, NAME, lines
        if (!t.trim()) { speaker = null; return; }
        if (/^\s*(INT\.|EXT\.|[A-Z][A-Z0-9 ]+,\s*[A-Z]+)/.test(t)) { speaker = null; action = true; return; }
        const nm = t.match(/^\s*([A-Z][A-Z .'-]{1,30})(\s*\([^)]*\))?\s*$/);
        if (nm) { speaker = nm[1].trim(); action = false; return; }
        if (/^\s*\(.*\)\s*$/.test(t)) return;
        if (!speaker) { if (action) return; } else {
          const nar = /^(VO|V\.O\.|NARRATOR)$/.test(speaker), txt = t.trim();
          spokenN++; out.push({ line: i + 1, text: txt, kind: nar ? 'script' : 'dialogue', beat: beat || spokenN <= 3, see: '' }); return;
        }
      }
      if (BEAT.test(t)) { beat = true; beatId++; } else if (/^\s*\[[^\]]+\]/.test(t) && !/^\s*\[\d/.test(t)) beat = false;
      const sm = t.match(/\bSEE:\s*(.*?)(\bSHOT:|$)/i); if (sm) see = sm[1];
      const hear = t.match(/\bHEAR:\s*(.*)$/i);
      let k = 'script';
      if (hear) t = hear[1];
      else if (/^\s*(SEE|TEXT|SHOT|AT|WHO)\b/i.test(t) || /^\s*\[\d+:\d+\]\s*SEE:/i.test(t)) return;
      const who = t.match(/^\s*([A-Z][A-Za-z .'-]{1,30}):\s+(.*)$/);
      if (who && !/^(VO|NARRATOR|V\.O\.|HEAR)$/i.test(who[1].trim())) { k = 'dialogue'; t = who[2]; }
      t = t.replace(/\[[^\]]*\]/g, '').replace(/^["“]|["”]$/g, '').trim();
      if (!t) return;
      spokenN++;
      out.push({ line: i + 1, text: t, kind: k, beat: beat || spokenN <= 3 || BEAT.test(raw), beatId: beat || BEAT.test(raw) ? beatId : 0, see: lc(see) });
      return;
    }
    if (t.trim()) out.push({ line: i + 1, text: t, kind, beat: false });
  });
  return out;
}

const sentencesOf = s => s.split(/(?<=[.!?])\s+/).map(x => x.trim()).filter(x => /[a-z0-9]/i.test(x));
const lc = s => s.toLowerCase().replace(/[’]/g, "'").replace(/(\*\*?|__?)([^*_]+)\1/g, '$2'); // *emphasis* marks read as plain words

// every tell in a text: [{n, name, weak, line, quote, fix, note}]
export function tells(text, o = {}) {
  const kind = o.kind || 'prose', U = units(text, kind), found = [], sample = o.sample || '';
  const P = Object.fromEntries(PATTERNS.map(p => [p[0], p]));
  const applies = (n, k) => { const w = P[n][3]; return w === 'all' || (w === 'written' && !SPOKEN.has(k)); };
  const hit = (n, u, quote, note) => found.push({ n, name: P[n][1], weak: P[n][2], line: u.line, kind: u.kind, quote: String(quote).trim().slice(0, 110), fix: P[n][5], beatId: u.beatId, ...(note ? { note } : {}) });
  for (const u of U) {
    const s = lc(u.text), k = u.kind;
    // 1. not X but Y (a contrast in a hook, snapback, headfake or rehook is the device itself: a note there)
    let c = s.match(/\bnot (just |only |merely |simply )?[^.!?;:]{1,60}?,? but\b|\bdoes(n'?t| not) mean [^.!?]{1,80}[.!?]\s+it means\b|, no (guessing|fuss|catch|tricks|strings attached|excuses|filler|fluff)\b/);
    // "X is not A, it is B" / "That's not A. That's B." (across a full stop only when the second sentence repeats the first's opening)
    const c2 = c ? null : [...s.matchAll(/\b([a-z]+)('s|'re| is| are| was| were) not (?:just |only |merely |simply )?[^.!?;]{1,50}?([,;.])\s*(it|that|this|they|he|she)('s|'re| is| are| was| were)\b/g)].find(m => m[3] !== '.' || (m[1] === m[4] && m[2] === m[5]));
    if (c2 && !c) c = c2;
    if (c) { if (u.beat && k !== 'dialogue' && !found.some(x => x.n === 1 && x.note && x.beatId === u.beatId)) hit(1, u, c[0], 'allowed here: a hook, snapback or headfake beat, where the "not" half corrects what the viewer was just led to believe. Once per beat.'); else hit(1, u, c[0]); }
    // 2. closers and fragment rows
    const cl = s.match(/\b(that is the real win|that'?s the real (win|story|point)|that distinction matters|read that again|let that sink in|and that changes everything|and that'?s the (whole )?point|this shows the importance|the message was clear|it was a lesson in|make no mistake)\b/);
    if (cl) hit(2, u, cl[0]);
    // 3
    if (applies(3, k)) { const m = s.match(P[3][4]); if (m) hit(3, u, m[0]); }
    // 4. run-up and "the part"
    const r = s.match(/\b(let'?s (dive|jump) in(to)?|let'?s explore|let'?s break (this|it) down|here'?s what you need to know|here'?s the (catch|kicker|twist|crazy part|wild part)|now let'?s look at|without further ado|heads up|quick note|here'?s the thing|the thing is|let'?s be honest|real talk)\b|^(honestly\?|look,)/) || s.match(/\bthe (hard|slow|easy|new|tricky|best|crazy|wild|scary|weird|strange|real|interesting|funny|surprising|wildest|craziest) part (is|was)\b|\bthe part (that matters|worth)\b/);
    if (r) { if (u.beat && /\bpart\b/.test(r[0]) && k !== 'dialogue') hit(4, u, r[0], 'allowed here: a snapback that turns the viewer (guides/script.md, step 1). Outside the hook, name the thing.'); else hit(4, u, r[0]); }
    // 5
    const a = s.match(P[5][4]) || (u.beat ? null : s.match(/\byou (might|may) (think|be thinking)\b/));
    if (a) hit(5, u, a[0]);
    // 6. forced triad of abstract nouns
    const t3 = s.match(/\b([a-z]+(ion|ity|ness|ment|ship|ance|ence|ights?|ure|ism))s?, ([a-z]+(ion|ity|ness|ment|ship|ance|ence|ights?|ure|ism|th|ose))s?,? and ([a-z-]+ )?([a-z]+(ion|ity|ness|ment|ship|ance|ence|ights?|ure|ism|th|ose))s?\b/);
    if (t3) hit(6, u, t3[0]);
    // 8. dashes (the maker's own sample may use them)
    if (!/[—–]| -- /.test(sample)) { const d = u.text.match(/[—–]| -- /g); if (d) hit(8, u, u.text.slice(Math.max(0, u.text.search(/[—–]| -- /) - 30), u.text.search(/[—–]| -- /) + 30)); }
    for (const n of [9, 10, 11, 13, 14, 15, 16, 18, 21, 22, 23]) { if (!applies(n, k)) continue; const m = (n === 21 ? u.text : s).match(P[n][4]); if (m) hit(n, u, m[0]); }
    // 12. stock AI words; "actually" only as an opener
    const w = s.match(words(AIWORDS)) || s.match(/(^|[.!?]\s+)actually,/);
    if (w) hit(12, u, w[0]);
    // 17. unnamed authority: no name, year or "according to" in the sentence
    for (const se of sentencesOf(u.text)) {
      const m = lc(se).match(/\b(experts (say|argue|believe|agree|warn)|observers have|industry reports|some critics|several publications|studies (show|suggest|have shown)|research (shows|suggests|has shown)|scientists (say|believe|think)|many believe)\b/);
      if (m && !/\b(1[5-9]|20)\d\d\b|according to [A-Z]|\b(University|Institute|Journal|Lancet|Nature|NASA)\b/.test(se)) hit(17, u, m[0]);
    }
    // 19, 20: written kinds only
    if (applies(19, k)) { const b = u.text.match(/\*\*[^*]+\*\*/g); if (b && (b.length >= 2 || /^\s*[-*]\s+\*\*[^*]+:\*\*/.test(u.text))) hit(19, u, b.join(' ')); }
    if (applies(20, k)) { if (/^\s*#{1,6}\s+(\S+\s+){2,}/.test(u.text) && u.text.replace(/^\s*#+\s+/, '').split(/\s+/).filter(x => x.length > 3).every(x => /^[A-Z]/.test(x))) hit(20, u, u.text); else if (/^\s*(\p{Extended_Pictographic}|→)/u.test(u.text)) hit(20, u, u.text); }
  }
  // 7. three sentences in a row opening with the same word (across lines)
  const flat = U.filter(u => !INFORMAL.has(u.kind)).flatMap(u => sentencesOf(u.text).map(x => ({ u, x })));
  for (let i = 2; i < flat.length; i++) {
    const f = j => lc(flat[j].x).match(/^[a-z']+/)?.[0];
    if (f(i) && f(i) === f(i - 1) && f(i) === f(i - 2) && !['the', 'and', 'a', 'in'].includes(f(i)) && !found.some(x => x.n === 7 && x.line === flat[i - 2].u.line)) hit(7, flat[i - 2].u, flat.slice(i - 2, i + 1).map(z => z.x.split(/\s+/).slice(0, 3).join(' ') + '...').join(' / '));
  }
  // 2. a row of three or more fragments (each three words or fewer) in written or narrated text
  for (let i = 2; i < flat.length; i++) {
    // a fragment has no verb: "No nostalgia." is one, "He lets them." is a sentence
    const sh = j => { const w = flat[j].x.replace(/[*_"]/g, '').split(/\s+/); return w.length <= 3 && /[.!]$/.test(flat[j].x) && !/\b(i|you|he|she|it|we|they|is|are|was|were|has|have|had|do|does|did|can|will|won'?t|doesn'?t|don'?t|didn'?t|isn'?t|wasn'?t)\b/i.test(w.join(' ')) && !w.slice(1).some(x => /^[a-z]+(s|ed)[.!]?$/.test(x)); };
    if (!(sh(i) && sh(i - 1) && sh(i - 2)) || found.some(x => x.n === 2 && x.line === flat[i - 2].u.line)) continue;
    const row = flat.slice(i - 2, i + 1);
    if (row.every(z => z.x.replace(/[*_".!]/g, '').split(/\s+/).every(w => /^[A-Z0-9]/.test(w) || /^(the|of|and|a)$/.test(w)))) continue; // a list of names or titles
    const seen = row.filter(z => z.u.see && z.u.see.includes(lc(z.x).replace(/[^a-z' ]/g, '').trim())).length;
    hit(2, row[0].u, row.map(z => z.x).join(' '), seen >= 2 ? 'allowed here: each word lands on its own picture (the SEE line shows them), so the row is cut to the shots.' : row[0].u.beat && row[0].u.kind === 'script' ? 'allowed in the hook: the first lines may punch. Anywhere else, merge them into one sentence.' : undefined);
  }
  // 8. one dash is weak alone; a text with several is not
  const dashes = (text.match(/[\u2014\u2013]| -- /g) || []).length;
  if (dashes >= 2) for (const t of found) if (t.n === 8) t.weak = false;
  return found;
}

// the humanizer's verdict: which tells need a rewrite
export function verdict(list, kind) {
  const real = list.filter(t => !t.note);
  if (INFORMAL.has(kind)) {
    const kinds = new Set(real.map(t => t.n));
    return { rewrite: real.some(t => t.n === 22) || kinds.size >= 2, act: kinds.size >= 2 ? real : real.filter(t => t.n === 22) };
  }
  // per dialogue line inside a script: informal rules; elsewhere a strong tell acts alone, a weak one only beside another
  const dlg = real.filter(t => t.kind === 'dialogue'), rest = real.filter(t => t.kind !== 'dialogue');
  const dKinds = new Set(dlg.map(t => t.n)), dAct = dlg.filter(t => t.n === 22 || dKinds.size >= 2);
  const strong = rest.filter(t => !t.weak), act = strong.length || rest.length >= 2 ? rest : [];
  return { rewrite: act.length + dAct.length > 0, act: [...act, ...dAct] };
}

const TESTS = [
  // [kind, text, pattern it must find (0 = must pass clean)]
  ['prose', "It's not just about the beat; it's part of the aggression. It's not merely a song, it's a statement.", 1],
  ['prose', 'This does not mean every choice is equal. It means no outside system confirms which choice is right.', 1],
  ['prose', 'The options come from the selected item, no guessing.', 1],
  ['post', 'Our new video is not just a story, it is a journey.', 1],
  ['prose', 'He was not there. It was raining.', 0],
  ['prose', 'The heavy beat makes the song sound more aggressive.', 0],
  ['prose', 'Caching cuts repeat work. That is the real win.', 2],
  ['prose', 'It had no preference for symmetry. No aesthetic prior. No nostalgia. Gone.', 2],
  ['prose', 'The real question is whether teams can adapt. At its core, it is about readiness.', 3],
  ['prose', "Let's dive into how caching works. Here's what you need to know.", 4],
  ['prose', 'The slow part is the dependencies.', 4],
  ['prose', "This isn't mainly about prompt length, and I'm not saying documentation doesn't matter.", 5],
  ['prose', 'Attendees can expect innovation, inspiration, and industry insights.', 6],
  ['prose', 'She noted the door. She noted the lock on it. She filed both away.', 7],
  ['prose', 'The new policy — announced without warning — affects thousands. The changes — long overdue — start now.', 8],
  ['prose', 'Additionally, an enduring testament to the colonial era is pasta, showcasing how dishes integrate.', 12],
  ['prose', 'The institute was established in 1989, marking a pivotal moment in regional statistics.', 13],
  ['prose', 'The temple is painted blue and gold, symbolizing the bluebonnets of Texas.', 15],
  ['prose', 'Nestled within the breathtaking region of Gonder, the town has a rich cultural heritage.', 16],
  ['prose', 'Experts believe it plays a crucial role in the regional ecosystem.', 17],
  ['prose', 'Gallery 825 serves as the exhibition space and boasts over 3,000 square feet.', 18],
  ['post', 'It blends **OKRs**, **KPIs** and the **Business Model Canvas**.', 19],
  ['post', '## Strategic Negotiations And Global Partnerships', 20],
  ['prose', 'Great question! The revolution began in 1789. I hope this helps!', 22],
  ['prose', 'While specific details are limited, he likely studied in Paris.', 23],
  ['prose', 'Gallery 825 is the exhibition space for contemporary art. It has four rooms and more than 3,000 square feet.', 0],
  ['prose', 'The French Revolution began in 1789 when a financial crisis and food shortages led to unrest.', 0],
  // spoken video: a snapback contrast in the hook is allowed; the same contrast mid-script is not
  ['script', '[0:00] SEE: a boat on a roof\nHEAR: This boat has sat on a roof for fifty years.\nHEAR: Nobody put it there.\nHEAR: But the boat is not the strange part.\nHEAR: In 1952 a flood lifted it off the river.', 0],
  ['script', 'HEAR: In 1919 a tank burst in Boston.\nHEAR: The wave stood 25 feet high.\nHEAR: It moved at 35 miles an hour.\nHEAR: It was not a flood of water, it was molasses.', 1],
  ['script', 'HEAR: In 1919 a tank burst in Boston.\nHEAR: The wave stood 25 feet high.\nHEAR: Twenty one people died.\nHEAR: Let that sink in.', 2],
  // dialogue is informal: one tell is left alone, two unrelated ones need a rewrite
  ['dialogue', 'Honestly? I hate this town.', 0],
  ['script', "HEAR: This boat sat on a roof for fifty years.\nHEAR: It's not a boat, it's a house.\nHEAR: It's not a house, it's a church.", 1],
  ['script', 'KITCHEN, NIGHT\nRain on the window. Gone. Lost. Over.\n\nMARA\nYour coffee is cold.\n\nTEO\nI was at the harbour.\n\nMARA\nTill two?', 0],
  ['script', 'KITCHEN, NIGHT\nRain on the window.\n\nMARA\nGreat question! I hope this helps.', 22],
  ['dialogue', "Honestly? It's not just a town, it's a trap.", 1],
];

// ---------- kept: the facts of a text (numbers, dates, names), and what a rewrite dropped or added ----------
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'], TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'], BIG = { hundred: 100, thousand: 1e3, million: 1e6, billion: 1e9 };
const NUMW = new RegExp('\\b(?:' + [...ONES, ...TENS, ...Object.keys(BIG)].join('|') + ')(?:[\\s-]+(?:and[\\s-]+)?(?:' + [...ONES, ...TENS, ...Object.keys(BIG)].join('|') + '))*\\b', 'gi');
const wordsToNumber = str => { let total = 0, cur = 0; for (const w of str.toLowerCase().split(/[\s-]+/)) { if (w === 'and') continue; if (ONES.includes(w)) cur += ONES.indexOf(w); else if (TENS.includes(w)) cur += (TENS.indexOf(w) + 2) * 10; else if (w === 'hundred') cur = (cur || 1) * 100; else { total += (cur || 1) * BIG[w]; cur = 0 } } return total + cur };
const COMMON = new Set('a an the in on at it its he she they we you i this that these those and but or so if when then there here his her their our my your to of for from by with as is was were are be been not no yes what who why how where which while after before during since until every each all some many most more less one two also still even just only now once never always however today tomorrow yesterday'.split(' '));
// shape: the tells that sit in how a text is built, which no word list finds. Machine text is even: sentences of one length,
// paragraphs of one size, the same opening word, a list of three in each paragraph, a short kicker closing each one. Counted on
// the whole text and marked sentence by sentence; a count, never a probability. One tell alone is said and left (weak alone);
// two or more need a rewrite. Under 8 sentences there is no shape to judge. Ideas: JensHeitmann/humanizer-stack (structure pass)
// and lynote-ai/ai-text-detector (a mark on each sentence); no code or text of either is used.
export function shape(text) {
  // a board script: only what is heard, as one run. Other text: code blocks, commands, headings, tables and list items are not prose
  let T = String(text).replace(/\r/g, ''); const heard = [...T.matchAll(/^\s*HEAR:\s*(.+)$/gm)].map(m => m[1]);
  T = heard.length ? heard.join(' ') : T.replace(/```[\s\S]*?```/g, '\n\n').replace(/`[^`\n]*`/g, 'x').split('\n').map(l => /^\s*(#|\||>|[-*+] |\d+[.)] |\[\d)/.test(l) || /^ {4}/.test(l) ? '' : l).join('\n');
  const paras = T.split(/\n\s*\n/).map(p => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const split = p => (p.match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g) || []).map(x => x.trim()).filter(x => /\p{L}/u.test(x));
  const P = paras.map(split).filter(a => a.length), S = P.flat().map((t, i) => ({ n: i + 1, text: t, words: (t.match(/[\p{L}\p{N}'’-]+/gu) || []).length, first: ((t.match(/[\p{L}'’]+/u) || [''])[0]).toLowerCase(), flags: [] }));
  if (S.length < 8) return { short: true, rewrite: false, tells: [], sentences: S };
  const tells = [], mean = S.reduce((a, x) => a + x.words, 0) / S.length, cv = Math.sqrt(S.reduce((a, x) => a + (x.words - mean) ** 2, 0) / S.length) / mean;
  if (cv < 0.3) { tells.push({ id: 'even', say: `every sentence is about ${Math.round(mean)} words (they vary by only ${Math.round(cv * 100)} %; people vary by 50 % or more): break one in two, let one run long` }); S.forEach(x => { if (Math.abs(x.words - mean) <= mean * 0.3) x.flags.push('even') }); }
  const counts = P.map(a => a.length), multi = counts.filter(c => c > 1);
  if (P.length >= 4 && multi.length === P.length && new Set(counts).size === 1) { tells.push({ id: 'paragraphs', say: `all ${P.length} paragraphs have ${counts[0]} sentences: give one paragraph a single line, another five` }); S.forEach(x => x.flags.push('paragraphs')); }
  const runs = []; for (let i = 0, j; i < S.length; i = j) { j = i + 1; while (j < S.length && S[j].first === S[i].first) j++; if (j - i >= 3) runs.push([i, j]); }
  const top = Object.entries(S.reduce((m, x) => (m[x.first] = (m[x.first] || 0) + 1, m), {})).sort((a, b) => b[1] - a[1])[0];
  if (runs.length || top[1] / S.length > 0.4) { tells.push({ id: 'opener', say: runs.length ? `${runs[0][1] - runs[0][0]} sentences in a row open on "${S[runs[0][0]].first}" (from sentence ${runs[0][0] + 1}): open one on the action, one on a time or a place` : `${top[1]} of ${S.length} sentences open on "${top[0]}"` }); for (const [a, b] of runs) for (let k = a; k < b; k++) S[k].flags.push('opener'); if (!runs.length) S.forEach(x => { if (x.first === top[0]) x.flags.push('opener') }); }
  const three = /[\p{L}-]+, [\p{L} -]{1,30}, (and|or) [\p{L}-]+/u, withThree = P.filter(a => a.some(t => three.test(t))).length;
  if (P.length >= 3 && withThree >= 3 && withThree / P.length >= 0.6) { tells.push({ id: 'threes', say: `a list of three in ${withThree} of ${P.length} paragraphs: keep the one that is really three things, cut the rest to the one that matters` }); S.forEach(x => { if (three.test(x.text)) x.flags.push('threes') }); }
  const kick = P.filter(a => a.length >= 3 && (a.at(-1).match(/[\p{L}\p{N}'’-]+/gu) || []).length <= 5 && a.slice(0, -1).every(t => (t.match(/[\p{L}\p{N}'’-]+/gu) || []).length > 8)).length;
  if (P.length >= 4 && kick / P.length >= 0.75) { tells.push({ id: 'kicker', say: `${kick} of ${P.length} paragraphs close on a short punch line after long ones: let most paragraphs just end` }); let k = 0; for (const a of P) { k += a.length; if (a.length >= 3) S[k - 1].flags.push('kicker'); } }
  return { short: false, rewrite: tells.length >= 2, tells, sentences: S, marked: S.filter(x => x.flags.length).length };
}
export function facts(text) {
  const t = String(text).replace(/\[\d+:\d+(?:[.:]\d+)?\]/g, ' ').replace(/[’]/g, "'"), numbers = new Set(), names = new Set();
  for (const m of t.matchAll(/\d[\d,]*(?:\.\d+)?(?:\s+(?:hundred|thousand|million|billion)\b)?/gi)) numbers.add(m[0].replace(/,(?=\d{3}\b)/g, '').replace(/,$/, '').replace(/\s+/g, ' ').toLowerCase());
  for (const m of t.matchAll(NUMW)) { if (/^one$/i.test(m[0]) || /\d\s+$/.test(t.slice(Math.max(0, m.index - 3), m.index))) continue; numbers.add(String(wordsToNumber(m[0]))); }
  const numWord = w => ONES.includes(w.toLowerCase()) || TENS.includes(w.toLowerCase()) || w.toLowerCase() in BIG;
  for (const sent of t.split(/(?<=[.!?:])\s+|\n+/)) {
    const startTrim = sent.replace(/^[\s"'“(\-*#>]+/, '');
    for (const m of startTrim.matchAll(/[A-Z][A-Za-z']*[a-z][A-Za-z']*(?:[ -][A-Z][A-Za-z']*[a-z][A-Za-z']*)*|[A-Z]{2,}(?:[ -][A-Z]{2,})*/g)) {
      let ws = m[0].split(/([ -])/), first = m.index === 0; // a capital at the start of a sentence proves nothing by itself
      while (ws.length && (COMMON.has(ws[0].toLowerCase()) || numWord(ws[0]) || (first && ws.length === 1 && !new RegExp('[a-z,;] ' + ws[0] + '\\b').test(t)))) { ws = ws.slice(2); first = false; }
      while (ws.length && (COMMON.has(ws[ws.length - 1].toLowerCase()) || numWord(ws[ws.length - 1]))) ws = ws.slice(0, -2);
      const name = ws.join(''); if (name.length > 1 && !/^(HEAR|SEE|TEXT|SHOT|VO|INT|EXT)$/.test(name)) names.add(name);
    }
  }
  return { numbers: [...numbers], names: [...names] };
}
export function kept(before, after, { removed = '' } = {}) {
  const B = facts(before), A = facts(after), has = (txt, name) => new RegExp('(^|[^A-Za-z])' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\const main = !!process.argv[1]') + '([^A-Za-z]|$)').test(String(txt).replace(/[’]/g, "'"));
  let dropped = [...B.numbers.filter(n => !A.numbers.includes(n)), ...B.names.filter(n => !has(after, n))];
  const added = [...A.numbers.filter(n => !B.numbers.includes(n)), ...A.names.filter(n => !has(before, n))];
  const asked = String(removed === true ? '' : removed).split(/[;\n]/).map(x => x.trim()).filter(Boolean), same = (a, b) => a.toLowerCase() === b.toLowerCase().replace(/^the /, ''), named = [], unknown = [];
  for (const q of asked) { const hit = dropped.filter(d => same(d, q)); if (hit.length) { named.push(...hit); dropped = dropped.filter(d => !same(d, q)); } else unknown.push(q); }
  return { dropped, added, named, unknown };
}

const main = !!process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b); } catch { return path.resolve(a) === b; } })(process.argv[1], fileURLToPath(import.meta.url));
if (main) {
  const [cmd, ...rest] = process.argv.slice(2), o = { _: [] };
  for (let i = 0; i < rest.length; i++) if (rest[i].startsWith('--')) o[rest[i].slice(2)] = rest[i + 1] === undefined || rest[i + 1].startsWith('--') ? true : rest[++i]; else o._.push(rest[i]);
  if (cmd === 'list') {
    for (const p of PATTERNS) console.log(`${String(p[0]).padStart(2)}. ${p[1]}${p[2] ? ' (weak alone)' : ''}${p[3] === 'written' ? ' [written text only]' : ''}\n    ${p[5]}`);
    console.log('\nFrom blader/humanizer (MIT): scripts/humanizer/SOURCE.md. How to rewrite: guides/humanize.md.');
  } else if (cmd === 'check') {
    const f = o._[0];
    if (!f) throw new Error('Which file? node scripts/humanize.mjs check script.txt (or - to read stdin, with --kind)');
    if (f !== '-' && !fs.existsSync(f)) throw new Error(`${f} does not exist.`);
    const text = f === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(f, 'utf8');
    const kind = typeof o.kind === 'string' ? o.kind : guessKind(f);
    const vf = typeof o.voice === 'string' ? o.voice : (f !== '-' ? path.join(path.dirname(f), 'voice.md') : '');
    const sample = vf && fs.existsSync(vf) ? fs.readFileSync(vf, 'utf8') : '';
    const list = tells(text, { kind, sample }), v = verdict(list, kind);
    if (o.json) { console.log(JSON.stringify({ kind, rewrite: v.rewrite, tells: list }, null, 1)); if (v.rewrite) process.exit(2); process.exit(0); }
    const acting = new Set(v.act);
    for (const t of list) console.log(`${acting.has(t) ? '!' : ' '} line ${t.line}  ${t.n}. ${t.name}${t.weak ? ' (weak alone)' : ''}: "${t.quote}"\n      ${t.note || t.fix}`);
    const n = list.filter(t => !t.note).length;
    console.log(v.rewrite
      ? `\nHumanize: REWRITE. ${v.act.length} tell${v.act.length === 1 ? '' : 's'} marked ! need it (${kind}). Rewrite the passage around its point, not phrase by phrase (guides/humanize.md), check no fact, name or number changed, then run this again.`
      : `\nHumanize: clean (${kind}${n ? `; ${n} weak or informal tell${n === 1 ? '' : 's'} left alone, as the rules allow` : ''}).`);
    if (v.rewrite) process.exit(2);
  } else if (cmd === 'shape') {
    const f = o._[0]; if (!f) throw new Error('Which file? node scripts/humanize.mjs shape description.txt (or - to read stdin)');
    if (f !== '-' && !fs.existsSync(f)) throw new Error(`${f} does not exist.`);
    const r = shape(f === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(f, 'utf8'));
    if (o.json) { console.log(JSON.stringify(r, null, 1)); process.exit(r.rewrite ? 2 : 0); }
    if (r.short) { console.log(`Shape: ${r.sentences.length} sentence${r.sentences.length === 1 ? '' : 's'}, too few to have a shape (it takes 8). Use check for the words.`); process.exit(0); }
    for (const t of r.tells) console.log(`${r.rewrite ? '!' : ' '} ${t.id}: ${t.say}`);
    if (r.tells.length) for (const x of r.sentences.filter(x => x.flags.length)) console.log(`    sentence ${String(x.n).padStart(2)}  ${String(x.words).padStart(2)} words  [${x.flags.join(', ')}]  "${x.text.slice(0, 60)}${x.text.length > 60 ? '...' : ''}"`);
    console.log(r.rewrite ? `\nShape: REWRITE. ${r.tells.length} tells in how it is built, ${r.marked} of ${r.sentences.length} sentences marked (a count, not a probability). Change the build, not the words: guides/humanize.md, "Shape". Then run kept, so no fact is lost.`
      : `\nShape: clean (${r.sentences.length} sentences${r.tells.length ? '; one tell alone is left, as the rules allow' : ''}).`);
    if (r.rewrite) process.exit(2);
  } else if (cmd === 'kept') {
    const [bf, af] = o._;
    if (!bf || !af) throw new Error('Which two files? node scripts/humanize.mjs kept old.txt new.txt [--removed "a name; a number"] [--cuts]');
    for (const f of [bf, af]) if (!fs.existsSync(f)) throw new Error(`${f} does not exist.`);
    const r = kept(fs.readFileSync(bf, 'utf8'), fs.readFileSync(af, 'utf8'), { removed: typeof o.removed === 'string' ? o.removed : '' }), cuts = !!o.cuts, badN = r.dropped.length + (cuts ? 0 : r.added.length) + r.unknown.length, pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`; // --cuts (the watchdog, on a new draft of an approved script): a new fact is the maker's to add, and facts.mjs --script asks for its source
    if (o.json) { console.log(JSON.stringify(r, null, 1)); process.exit(badN ? 2 : 0); }
    for (const d of r.dropped) console.log(`- gone from the new text: ${d}`);
    for (const d of r.added) console.log(`+ new in the new text, not in the old: ${d} (${cuts ? 'not a cut, so not refused here; its source is checked by facts.mjs --script' : 'a fact needs its source: facts.mjs'})`);
    for (const d of r.unknown) console.log(`? --removed names "${d}", which the old text did not have or the new text still has`);
    for (const d of r.named) console.log(`  cut on purpose, as named: ${d}`);
    console.log(badN ? `\nKept: NOT YET.${r.dropped.length ? ` ${r.dropped.length} number${r.dropped.length === 1 ? '' : 's'} or name${r.dropped.length === 1 ? '' : 's'} gone: put each back, or name each cut in --removed "a; b" so the maker sees what left.` : ''}${r.added.length && !cuts ? ` ${pl(r.added.length, 'new one')}: take each out, or keep it only if the maker asked for it and facts.md has its source (facts.mjs --script).` : ''}${r.unknown.length ? ` ${pl(r.unknown.length, 'name')} in --removed that ${r.unknown.length === 1 ? 'is' : 'are'} not a cut: take ${r.unknown.length === 1 ? 'it' : 'each'} off the list.` : ''}${r.added.length && cuts ? ` (${pl(r.added.length, 'new one')} listed above: not refused.)` : ''} Names and numbers only: a softened claim still needs a reader.` : `\nKept: every number, date and name of ${path.basename(bf)} is in ${path.basename(af)}${r.named.length ? `, apart from ${r.named.length} cut on purpose` : ''}${r.added.length ? `; ${pl(r.added.length, 'new one')} listed above, left to facts.mjs --script` : ', and none is new'}.`);
    if (badN) process.exit(2);
  } else if (cmd === 'test') {
    const fail = [];
    for (const [kind, text, want] of TESTS) {
      const list = tells(text, { kind }), v = verdict(list, kind);
      if (want === 0 ? v.rewrite : !list.some(t => t.n === want && !t.note) || !v.rewrite) fail.push(`${want ? 'missed ' + want : 'flagged clean text'} (${kind}): ${text.slice(0, 70)}  -> ${list.map(t => t.n + (t.note ? 'n' : '')).join(',') || 'nothing'}`);
    }
    // kept: a rewrite keeps every number, date and name; what was cut on purpose is named
    const B = 'In 1919 a tank burst in Boston. The wave stood 25 feet high and moved at 35 miles an hour. Twenty-one people died, said the Boston Globe. Arthur Jell had signed off the tank for $30,000.';
    const K = (after, removed) => typeof kept === 'function' ? kept(B, after, { removed }) : { dropped: ['kept() is not built'], added: [], named: [] };
    const k1 = K('A tank burst in Boston in 1919. Its wave was 25 feet high. It moved at 35 miles an hour, and twenty-one people died, the Boston Globe said. Arthur Jell had signed the tank off for $30,000.');
    if (k1.dropped.length || k1.added.length) fail.push('kept: a faithful rewrite was flagged: -' + k1.dropped.join(',') + ' +' + k1.added.join(','));
    const k2 = K('A tank burst in Boston in 1919. Its wave was 25 feet high. It moved at 35 miles an hour, and 21 people died, the Boston Globe said. Arthur Jell had signed the tank off for $30,000.');
    if (k2.dropped.length || k2.added.length) fail.push('kept: twenty-one written as 21 was flagged: -' + k2.dropped.join(',') + ' +' + k2.added.join(','));
    const k3 = K('A tank burst in Boston in 1918. Its wave was 25 feet high and fast. Twenty-one people died, the Boston Globe said. Arthur Jell had signed the tank off for $30,000.');
    if (!k3.dropped.includes('1919') || !k3.dropped.includes('35') || !k3.added.includes('1918')) fail.push('kept: planted fault missed (1919 became 1918, 35 miles an hour cut): -' + k3.dropped.join(',') + ' +' + k3.added.join(','));
    const k4 = K('A tank burst in Boston in 1919. Its wave was 25 feet high. It moved at 35 miles an hour, and twenty-one people died. The owner had signed the tank off for $30,000.');
    if (!k4.dropped.includes('Boston Globe') || !k4.dropped.includes('Arthur Jell') || k4.dropped.includes('Boston')) fail.push('kept: planted fault missed (two names cut, Boston kept): -' + k4.dropped.join(','));
    const k5 = K('A tank burst in Boston in 1919. Its wave was 25 feet high. It moved at 35 miles an hour, and twenty-one people died. Arthur Jell had signed the tank off for $30,000.', 'Boston Globe');
    if (k5.dropped.length || !k5.named.includes('Boston Globe')) fail.push('kept: a cut named with --removed was still refused: -' + k5.dropped.join(','));
    const k6 = K('A tank burst in Boston in 1919. The wave stood 25 feet high and moved at 35 miles an hour. Twenty-one people died, said the Boston Globe. Arthur Jell had signed off the tank for $30,000.', 'Paris');
    if (!(k6.unknown || []).includes('Paris')) fail.push('kept: --removed named something the old text never had, and it was not said');
    // shape: tells in the build of a text, not in its words
    const SH = typeof shape === 'function' ? shape : () => ({ tells: [{ id: 'shape() is not built' }], sentences: [], rewrite: false, short: false });
    const even = ['The tank stood by the harbour for three long and quiet years. The steel was thin, cheap, and brittle in the winter cold. The company painted it brown to hide the many leaks.', 'The children came with cans to catch the dripping syrup. The neighbours heard it groan, creak, and shudder each night. The owner never once sent a man to test it.', 'The weather turned warm on the day that it failed. The rivets shot out like bullets across the whole yard. The wave moved faster than a man could ever run.', 'The clean-up took weeks, months, and then many more years. The harbour stayed brown until the end of that summer. The city wrote new rules for every tank after that.'].join('\n\n');
    const human = 'Three years. That is how long the tank stood by the harbour before anyone asked whether it would hold, and by then the company had already painted it brown so the leaks would not show.\n\nKids came with cans.\n\nNobody tested it. Not once. When the weather turned on a January afternoon the rivets went first, and people a street away said it sounded like a machine gun. Then the wave. It moved at 35 miles an hour, which is faster than you can run, and it was 25 feet high.\n\nThe clean-up took months. The harbour stayed brown until summer, and Boston has had rules about tanks ever since.';
    const s1 = SH(even), ids = s1.tells.map(t => t.id).join();
    if (!s1.rewrite || !/even/.test(ids) || !/paragraphs/.test(ids) || !/opener/.test(ids)) fail.push('shape: planted fault missed (four paragraphs of three sentences of about twelve words, each opening on The): ' + ids);
    if (!/threes/.test(ids)) fail.push('shape: a list of three in three paragraphs out of four was not counted: ' + ids);
    const s2 = SH(human); if (s2.rewrite || s2.tells.length) fail.push('shape: a text with long and short sentences and uneven paragraphs was flagged: ' + s2.tells.map(t => t.id).join());
    const s3 = SH('It burst. People ran. The wave was fast.'); if (!s3.short || s3.rewrite) fail.push('shape: three sentences were judged (too short to have a shape)');
    const s4 = SH(human.replace('Kids came with cans.', 'Kids came. Kids ran. Kids hid. Kids cried.')); if (s4.rewrite || s4.tells.length !== 1 || s4.tells[0].id !== 'opener') fail.push('shape: one tell alone must be said and left: ' + JSON.stringify(s4.tells.map(t => t.id)) + ' rewrite ' + s4.rewrite);
    const s5 = SH('# Title\n\n```\nnode a.mjs x. node b.mjs y. node c.mjs z.\n```\n\n- one. two. three.\n\n' + human); if (s5.tells.length || s5.sentences.length !== s2.sentences.length) fail.push('shape: code blocks, headings and list items were read as sentences: ' + s5.sentences.length + ' against ' + s2.sentences.length);
    const s6 = SH('[0:00] SEE: a wave SHOT: WS\nHEAR: In 1919 a wave of molasses swept Boston.\n[0:04] SEE: a tank\nHEAR: A tank burst.'); if (s6.sentences.length !== 2 || /SEE|SHOT/.test(s6.sentences.map(x => x.text).join(' '))) fail.push('shape: a board script must give only its HEAR lines: ' + JSON.stringify(s6.sentences.map(x => x.text)));
    if (s1.sentences.length !== 12 || !s1.sentences.every(x => x.flags.length) || s2.sentences.some(x => x.flags.length)) fail.push('shape: the sentence table is wrong (every even sentence is marked, no human one is): ' + s1.sentences.length);
    if (fail.length) { console.log('humanize self-test: FAIL\n- ' + fail.join('\n- ')); process.exit(1); }
    console.log(`humanize self-test: ok (${TESTS.length} examples: every tell caught, every clean line passed, hook contrast allowed, dialogue read as informal; kept: a faithful rewrite passes, a changed year, a cut number and a cut name are found; shape: an even text is refused, an uneven one passes)`);
  } else console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n'));
}
