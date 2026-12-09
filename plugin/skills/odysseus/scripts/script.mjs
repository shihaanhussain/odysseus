#!/usr/bin/env node
// Script beats and script check. See guides/script.md.
//   node scripts/script.mjs --list
//   node scripts/script.mjs --method modern-arc --seconds 60 [--pace 2.5] [--no-hook]
//   node scripts/script.mjs --director nolan --seconds 60     the director's own five beats after the hook (scripts/directors.json)
//   node scripts/script.mjs --writer chekhov                  a writer's rules (scripts/crew.json); add to --check to run the measured ones
//   node scripts/script.mjs --check script.txt --seconds 60 [--topic "word"] [--pace 2.5] [--raw raw.md]   raw.md = the maker's own notes or voice memo (default: raw.md beside the script)
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const M = JSON.parse(fs.readFileSync(path.join(here, 'methods.json'), 'utf8'));
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : (argv[i + 1] ?? true); };
const has = k => argv.includes('--' + k);
const pace = +opt('pace', 2.5);
const clock = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

let writer = null;
if (has('writer')) {
  const WR = JSON.parse(fs.readFileSync(path.join(here, 'crew.json'), 'utf8')).writers, q = String(opt('writer')).toLowerCase();
  writer = WR.find(x => x.id === q) || WR.find(x => x.name.toLowerCase().includes(q));
  if (!writer) { console.error('No writer "' + q + '". See: node scripts/crew.mjs --writer list'); process.exit(1); }
  if (!has('check')) {
    console.log('Write like ' + writer.name + ' (' + writer.known + '):\n' + writer.rules.map(r => '  - ' + r.rule + (r.test ? '  [measured]' : '  [eye]')).join('\n') + '\nAvoid: ' + writer.avoid + '\n');
    if (!has('method') && !has('director')) { console.log('Check a script against it: node scripts/script.mjs --check script.txt --writer ' + writer.id); process.exit(0); }
  }
}

if (has('director') && !has('method')) {
  const DIR = JSON.parse(fs.readFileSync(path.join(here, 'directors.json'), 'utf8')).directors, q = String(opt('director')).toLowerCase();
  const d = DIR.find(x => x.id === q) || DIR.find(x => x.name.toLowerCase().includes(q));
  if (!d) { console.error('No director "' + q + '". See: node scripts/find.mjs --director list'); process.exit(1); }
  const sh = [0.12, 0.18, 0.25, 0.28, 0.17];
  M.methods['director-' + d.id] = { name: 'Directed like ' + d.name, beats: d.beats.map((b, i) => ['Beat ' + (i + 1), sh[i], b]) };
  argv.push('--method', 'director-' + d.id);
  console.log('Direction: ' + d.vision + '\nStory shape: ' + d.story + '\n');
}

if (has('list') || (!has('method') && !has('check'))) {
  console.log('Methods (use the id with --method):\n');
  for (const [id, m] of Object.entries(M.methods)) console.log(`${id.padEnd(16)} ${m.name}  [${m.level}]\n${' '.repeat(17)}${m.for}`);
  console.log('\nEvery method opens with the triple hook unless you add --no-hook.');
  process.exit(0);
}

if (has('method')) {
  const id = opt('method'), m = M.methods[id];
  if (!m) { console.error(`No method "${id}". Run --list.`); process.exit(1); }
  const secs = +opt('seconds', 60);
  const rows = [];
  let t = 0;
  const add = (name, dur, what) => { rows.push([t, dur, name, what]); t += dur; };
  if (!has('no-hook')) {
    const h = Math.min(30, Math.max(5, secs * 0.1));
    for (const [n, f, w] of M.hook.beats) add(n, h * f, w);
  }
  const body = secs - t;
  if (m.loop) {
    const endS = body * m.endShare, loops = Math.max(1, Math.round((body - endS) / m.loopSeconds));
    const each = (body - endS) / loops;
    for (let i = 1; i <= loops; i++) for (const [n, f, w] of m.loop) add(`${n} ${i}`, each * f, i === 1 ? w : '');
    for (const [n, f, w] of m.end) add(n, endS * f, w);
  } else for (const [n, f, w] of m.beats) add(n, body * f, w);
  console.log(`${m.name}, ${secs} seconds, about ${Math.round(secs * pace)} words at ${pace} words a second\n`);
  for (const [s, d, n, w] of rows) console.log(`[${clock(s)}] ${n.padEnd(20)} ${String(Math.max(1, Math.round(d * pace))).padStart(4)} words${w ? '  ' + w : ''}`);
  console.log('\nWrite each line as SEE (picture) and HEAR (words). Label lines with [Beat] so --check can read them.');
  process.exit(0);
}

// --check
const file = opt('check');
if (!fs.existsSync(file)) { console.error(`No file ${file}`); process.exit(1); }
const raw = fs.readFileSync(file, 'utf8');
// spoken text: HEAR lines if any, otherwise every line that is not SEE, TEXT, a heading or a name in capitals
const lines = raw.split(/\r?\n/);
const hear = lines.filter(l => /\bHEAR:/i.test(l)).map(l => l.replace(/.*\bHEAR:\s*/i, ''));
const spoken = (hear.length ? hear : lines.filter(l => l.trim() && !/^\s*(SEE|TEXT|#)/i.test(l) && !/^\s*[A-Z][A-Z .,'()0-9-]+$/.test(l.trim())))
  .map(l => l.replace(/\[[^\]]*\]/g, '').replace(/\b(SEE|TEXT):.*$/i, '').replace(/["“”]/g, '').trim()).filter(Boolean).join(' ');
const words = spoken.split(/\s+/).filter(w => /[a-z0-9]/i.test(w));
const sentences = spoken.split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(s => /[a-z0-9]/i.test(s));
const syl = w => { w = w.toLowerCase().replace(/[^a-z]/g, ''); if (!w) return 0; if (w.length <= 3) return 1; w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, ''); return Math.max(1, (w.match(/[aeiouy]{1,2}/g) || []).length); };
const sy = words.reduce((a, w) => a + syl(w), 0);
const grade = 0.39 * (words.length / Math.max(1, sentences.length)) + 11.8 * (sy / Math.max(1, words.length)) - 15.59;
const out = [], warn = m => out.push('! ' + m), ok = m => out.push('  ' + m);
const secs = opt('seconds') ? +opt('seconds') : 0, need = words.length / pace;
ok(`${words.length} words, ${sentences.length} sentences, about ${Math.round(need)} seconds at ${pace} words a second`);
if (secs) { const d = need - secs; if (Math.abs(d) > secs * 0.1) warn(`${d > 0 ? 'Too long' : 'Short'} for ${secs} seconds by about ${Math.abs(Math.round(d))} seconds (${Math.abs(Math.round(d * pace))} words). ${d > 0 ? 'Cut.' : 'Leave gaps for pictures, or add a beat.'}`); else ok(`Fits ${secs} seconds.`); }
const first = sentences[0] || '';
if (first.split(/\s+/).length > 14) warn(`First sentence has ${first.split(/\s+/).length} words. Keep the hook under 14.`);
if (/^(hi|hey|hello|welcome|so,? today|in this video|today (i|we))/i.test(first)) warn('The video opens with a greeting or "in this video". Open with the topic and the lean.');
const topic = opt('topic');
if (typeof topic === 'string') {
  const half = first.split(/\s+/).slice(0, Math.max(6, Math.ceil(first.split(/\s+/).length / 2))).join(' ');
  if (half.toLowerCase().includes(topic.toLowerCase())) ok(`Topic "${topic}" is in the first half of the first sentence.`);
  else warn(`Topic "${topic}" is not in the first half of the first sentence. Say what it is about at once.`);
}
const long = sentences.filter(s => s.split(/\s+/).length > 20);
if (long.length) { warn(`${long.length} sentences over 20 words. Split them:`); for (const s of long.slice(0, 5)) out.push('    ' + s.slice(0, 110) + (s.length > 110 ? '...' : '')); }
(grade > 9 ? warn : ok)(`Reading level about school year ${Math.max(1, Math.round(grade))}${grade > 9 ? '. Aim for 6 to 8: shorter words and sentences.' : '.'}`);
const low = ' ' + spoken.toLowerCase().replace(/[’]/g, "'") + ' ';
const found = M.slop.filter(p => low.includes(p));
if (found.length) warn(`Chatbot phrases: ${found.join('; ')}. Say it the way you would to a friend.`); else ok('No chatbot phrases found.');
const andThen = (low.match(/\band then\b/g) || []).length;
if (andThen > 1) warn(`"and then" ${andThen} times. Join beats with "but" or "therefore".`);
const dash = (raw.match(/—/g) || []).length;
if (dash > 2) warn(`${dash} long dashes. Spoken scripts read better with full stops.`);
const vague = ['massive', 'countless', 'huge amount', 'a lot of', 'many people', 'very', 'really', 'incredibly', 'literally'].filter(v => low.includes(' ' + v + ' '));
if (vague.length) warn(`Vague words: ${vague.join(', ')}. Use a number or an exact word.`);
const rq = sentences.filter(s => s.endsWith('?')).length;
if (rq > Math.max(3, sentences.length / 5)) warn(`${rq} questions. Too many asked and answered at once sounds like a chatbot.`);
if (/(thanks for watching|see you (next time|in the next)|that's (it|all) for)/i.test(sentences.slice(-2).join(' '))) warn('Ends with a goodbye. End on the payoff and one line pointing to the next video.');
const lens = sentences.map(s => s.split(/\s+/).length), mean = lens.reduce((a, b) => a + b, 0) / Math.max(1, lens.length);
const sd = Math.sqrt(lens.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, lens.length));
if (lens.length > 6 && sd < 2.5) warn('Every sentence is about the same length. Mix very short ones with longer ones.');
const slots = raw.match(/\[YOU:[^\]]*\]/gi) || [];
if (slots.length) warn(`${slots.length} [YOU: ...] left open. Only the maker can answer these: ${slots.slice(0, 3).join(' ')}`);
const rawFile = typeof opt('raw') === 'string' ? opt('raw') : path.join(path.dirname(file), 'raw.md');
if (fs.existsSync(rawFile)) {
  const tri = s => { const w = s.toLowerCase().replace(/[’]/g, "'").match(/[a-z0-9']+/g) || []; const t = new Set(); for (let i = 0; i + 2 < w.length; i++) t.add(w[i] + ' ' + w[i + 1] + ' ' + w[i + 2]); return t; };
  const mine = tri(fs.readFileSync(rawFile, 'utf8')), ours = [...tri(spoken)], share = ours.length ? ours.filter(t => mine.has(t)).length / ours.length : 0;
  (share < 0.15 ? warn : ok)(`About ${Math.round(share * 100)}% of the script is in the maker's own words (${path.basename(rawFile)})${share < 0.15 ? '. It reads like the model, not them: put their phrases, stories and opinions back in.' : '.'}`);
} else warn("No raw.md from the maker (their notes or a voice memo transcript). A script with nothing of theirs in it is a draft, not the script.");
if (writer) {
  out.push('', 'Writer: ' + writer.name);
  const last = sentences.slice(-2).join(' '), lw = words.map(w => w.toLowerCase().replace(/[^a-z'-]/g, ''));
  const count = re => (spoken.match(re) || []).length;
  const T = {
    plants: () => { const p = [...raw.matchAll(/\[plant:\s*([^\]]+)\]/gi)].map(m => [m[1].trim().toLowerCase(), m.index]), o = [...raw.matchAll(/\[payoff:\s*([^\]]+)\]/gi)].map(m => [m[1].trim().toLowerCase(), m.index]);
      if (!p.length) return 'No [plant: name] marks. Mark each thing set up early, and its [payoff: name] where it returns.';
      const lost = p.filter(([n, i]) => !o.some(([m, j]) => m === n && j > i)).map(x => x[0]), stray = o.filter(([n, j]) => !p.some(([m, i]) => m === n && i < j)).map(x => x[0]);
      return [lost.length && 'Set up and never paid off: ' + lost.join(', '), stray.length && 'Paid off but never set up: ' + stray.join(', ')].filter(Boolean).join('. ') || null; },
    'late-start': () => /^(hi|hey|hello|welcome|so,? today|in this video|today (i|we)|once upon a time|let me tell you|have you ever wondered|before we (start|begin)|first,? let'?s)/i.test(first) ? 'The opening warms up. Cut to where something is already happening.' : null,
    abstract: () => { const W = ['beautiful','amazing','incredible','wonderful','terrible','horrible','sad','happy','scary','interesting','fascinating','stunning','emotional','heartbreaking','awesome','nice','great']; const f = lw.filter(w => W.includes(w)); return f.length > 2 ? f.length + ' named feelings or judgments (' + [...new Set(f)].join(', ') + '). Show the detail that makes us feel it.' : null; },
    'no-moral': () => /(the (lesson|moral|takeaway)|so remember|in conclusion|this (teaches|shows) us|we (should|must) all|never forget that)/i.test(last) ? 'The ending explains its meaning. Stop on the image or the event.' : null,
    'short-sentences': () => mean > 15 ? 'Sentences average ' + mean.toFixed(1) + ' words. Bring it under 15.' : null,
    adverbs: () => { const ok = ['only','early','family','really','likely','daily','holy','ugly','lonely','friendly','lovely','reply','fly','july','italy','supply','apply','belly','rely','ally','silly','jelly','bully','early','oily','hilly','chilly','curly','elderly','monthly','weekly','yearly']; const f = lw.filter(w => w.length > 4 && w.endsWith('ly') && !ok.includes(w)); return f.length / Math.max(1, lw.length) > 0.02 ? f.length + ' adverbs (' + [...new Set(f)].slice(0, 6).join(', ') + '). Find the stronger verb.' : null; },
    passive: () => { const n = count(/\b(is|are|was|were|be|been|being)\s+(\w+ed|\w+en)\b/gi); return n > 2 ? n + ' passive phrases. Say who did it.' : null; },
    cliche: () => { const L = ['at the end of the day','game changer','game-changer','think outside the box','only time will tell','in the blink of an eye','the tip of the iceberg','a perfect storm','needle in a haystack','against all odds','last but not least','push the envelope','light at the end of the tunnel','stood the test of time','paradigm shift','rabbit hole','buckle up','little did they know']; const f = L.filter(c => spoken.toLowerCase().includes(c)); return f.length ? 'Worn phrases: ' + f.join('; ') + '.' : null; },
    filler: () => { const F = ['very','really','just','actually','basically','literally','quite','rather','somewhat','totally','simply']; const f = lw.filter(w => F.includes(w)); return f.length / Math.max(1, lw.length) > 0.01 ? f.length + ' filler words (' + [...new Set(f)].join(', ') + '). Cut them.' : null; },
    'long-words': () => { const f = words.filter(w => syl(w) >= 4 && w.replace(/[^a-z]/gi, '').length >= 10); return f.length / Math.max(1, words.length) > 0.05 ? f.length + ' words of four syllables or more (' + [...new Set(f.map(w => w.toLowerCase().replace(/[^a-z]/g, '')))].slice(0, 6).join(', ') + '). Use the short word.' : null; },
    exclaim: () => { const n = count(/!/g); return n > 1 ? n + ' exclamation marks. Let the words carry it.' : null; },
    suddenly: () => /\b(suddenly|all of a sudden|all hell broke loose)\b/i.test(spoken) ? '"Suddenly" found. Just show the thing happening.' : null,
    'weather-open': () => /\b(rain|raining|sun|sunny|wind|windy|snow|storm|weather|cloud|cloudy|fog)\b/i.test(first) ? 'Opens with the weather. Open with a person or an event.' : null,
    vary: () => lens.length > 6 && sd < 3 ? 'Sentence lengths barely change. Put short against long.' : null,
  };
  for (const r of writer.rules) {
    if (!r.test) { out.push('  eye: ' + r.rule); continue; }
    const m = T[r.test](); (m ? warn : ok)(m ? writer.name + ': ' + m : writer.name + ' passes: ' + r.rule);
  }
}
console.log(out.join('\n'));
const todo = out.filter(l => l.startsWith('!')).length;
console.log(todo ? `\n${todo} things to fix. Then read it aloud with a timer.` : '\nNothing to fix. Read it aloud with a timer.');
process.exitCode = todo ? 1 : 0; // a warning is a fail: the script is not ready while any line above starts with !
