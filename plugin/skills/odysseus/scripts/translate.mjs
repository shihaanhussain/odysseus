#!/usr/bin/env node
// Other languages: subtitle files per language from one master, checked so they read in time, plus what each platform needs.
// The agent translates (or a connected translation or voice tool does, quoted first); this script makes the sheets and checks them.
//   node scripts/translate.mjs --split words.json [--lang en] [--out words.srt]   subtitles from word timings, the Netflix way: one idea a cue,
//        two lines at most, readable in time, broken at sentence and clause ends and at pauses (words.json [{w,s,e}], WhisperX JSON, or
//        whisper.cpp JSON made with word times: whisper-cli -ojf -ml 1 -sow)
//   node scripts/translate.mjs --terms words.srt --to es,hi     terms.json: names and key words to translate one way everywhere (fill it in)
//   node scripts/translate.mjs --sheet words.srt --to es,hi,pt     words.es.srt ... with every line marked [TRANSLATE], and translate.md (how to)
//   node scripts/translate.mjs --passes words.es.srt --from words.srt   a three-pass sheet: literal, then what reads wrong, then native
//   node scripts/translate.mjs --apply words.es.passes.md        the native pass into words.es.srt, once all three passes are written
//   node scripts/translate.mjs --check words.es.srt [--from words.srt]   same cues and times as the master, nothing left untranslated, short enough to read
//   node scripts/translate.mjs --dub words.es.srt [--clips <folder>]   lines for a voice tool, each said in its time; then the clips joined on the film's times
//   node scripts/translate.mjs test
// shortcut: SRT only (VTT: convert with ffmpeg -i in.vtt out.srt first)
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
const MARK = '[TRANSLATE] ';
// languages read in characters, not words, get shorter lines and fewer characters a second
const SEG = new Intl.Segmenter(undefined, { granularity: 'grapheme' }), chars = t => [...SEG.segment(t)].length; // letters as a reader sees them: Hindi vowel signs are not counted twice
const WIDE = /^(zh|ja|ko)/, limits = lang => WIDE.test(lang || '') ? { line: 16, cps: 9 } : { line: 42, cps: 17 };
const NAMES = { es: 'Spanish', pt: 'Portuguese', hi: 'Hindi', ar: 'Arabic', fr: 'French', de: 'German', id: 'Indonesian', ja: 'Japanese', ko: 'Korean', zh: 'Chinese', ru: 'Russian', it: 'Italian', tr: 'Turkish', ur: 'Urdu', bn: 'Bengali', ta: 'Tamil', ms: 'Malay', vi: 'Vietnamese', th: 'Thai', pl: 'Polish', nl: 'Dutch' };

const sec = t => { const m = t.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000 : NaN; };
export function parse(s) {
  return s.replace(/\r/g, '').split(/\n\s*\n/).map(b => b.trim().split('\n')).filter(b => b.length >= 2 && b.some(l => l.includes('-->'))).map(b => {
    const i = b.findIndex(l => l.includes('-->')), [a, z] = b[i].split('-->'); return { time: b[i], start: sec(a), end: sec(z), lines: b.slice(i + 1) };
  });
}
const write = cues => cues.map((c, i) => `${i + 1}\n${c.time}\n${c.lines.join('\n')}`).join('\n\n') + '\n';
const langOf = f => (path.basename(f).match(/\.([a-z]{2}(?:-[A-Za-z]{2})?)\.srt$/i) || [])[1] || '';

export function check(cues, master, lang) {
  const L = limits(lang), bad = [];
  if (master && master.length !== cues.length) bad.push(`${cues.length} cues, the master has ${master.length}: keep one translated cue per master cue`);
  cues.forEach((c, i) => {
    const n = i + 1, txt = c.lines.join(' '), dur = c.end - c.start, m = master?.[i];
    if (m && Math.abs(m.start - c.start) > 0.05) bad.push(`cue ${n}: its time moved (${c.time.trim()}); keep the master's times`);
    if (c.lines.some(l => l.startsWith(MARK.trim()))) bad.push(`cue ${n}: not translated yet`);
    else if (m && txt === m.lines.join(' ') && txt.split(/\s+/).length > 2) bad.push(`cue ${n}: same as the master ("${txt.slice(0, 40)}"); translate it, or leave it only if it is a name`);
    if (c.lines.length > 2) bad.push(`cue ${n}: ${c.lines.length} lines; two at most`);
    const long = c.lines.find(l => chars(l) > L.line); if (long) bad.push(`cue ${n}: a line of ${chars(long)} characters; ${L.line} at most`);
    const cps = chars(txt.replace(/\s/g, '')) / Math.max(dur, 0.1); if (dur > 0 && cps > L.cps) bad.push(`cue ${n}: ${cps.toFixed(0)} characters a second, too fast to read (${L.cps} at most): shorten the words, never the time`);
  });
  return bad;
}

// ---------- subtitles from word timings, the Netflix way ----------
// words.json [{w,s,e}], whisper.cpp JSON (transcription[] with offsets in ms) or WhisperX JSON (segments[].words[] or word_segments)
export function wordsOf(j) {
  const W = Array.isArray(j) ? j.map(x => ({ w: x.w ?? x.word ?? x.text, s: x.s ?? x.start, e: x.e ?? x.end }))
    : j.transcription ? j.transcription.map(x => ({ w: x.text, s: (x.offsets?.from ?? 0) / 1000, e: (x.offsets?.to ?? 0) / 1000 }))
    : (j.word_segments || (j.segments || []).flatMap(g => g.words || [])).map(x => ({ w: x.word ?? x.text, s: x.start, e: x.end }));
  const A = W.map(x => ({ w: String(x.w ?? '').trim(), s: x.s == null ? NaN : +x.s, e: x.e == null ? NaN : +x.e })).filter(x => x.w), out = [];
  A.forEach((x, i) => { // a word the aligner could not time (WhisperX leaves numbers untimed) sits between its neighbours
    if (!Number.isFinite(x.s)) x.s = out.length ? out.at(-1).e : (A.slice(i + 1).find(y => Number.isFinite(y.s))?.s ?? 0);
    if (!Number.isFinite(x.e) || x.e < x.s) x.e = Math.max(x.s, A.slice(i + 1).find(y => Number.isFinite(y.s))?.s ?? x.s);
    if (!/[\p{L}\p{N}]/u.test(x.w)) { if (out.length) { out.at(-1).w += x.w; out.at(-1).e = Math.max(out.at(-1).e, x.e); } return; } // "noon" + "." keeps its full stop
    if (out.length && x.s < out.at(-1).e) out.at(-1).e = Math.max(out.at(-1).s, x.s); // touching or overlapping times: the earlier word ends where the next starts
    out.push(x);
  });
  return out;
}
const END = /[.?!…。？！]["'”’)\]]*$/, CLAUSE = /[,;:，、；：–—]["'”’)\]]*$/, JOIN = /^(and|but|or|so|because|which|who|that|when|while|if|then|until|after|before|y|o|pero|que|porque|cuando|et|mais|ou|parce|und|aber|oder|weil|e|ma|perché|और|लेकिन|कि)$/i;
const fmt = t => { const ms = Math.max(0, Math.round(t * 1000)); return new Date(ms).toISOString().slice(11, 23).replace('.', ','); };
// one cue's words into one or two lines: the most even break, at a comma or before a joining word when one is near
export function twoLines(words, max, wide) {
  const j = a => a.join(wide ? '' : ' '), all = j(words); if (chars(all) <= max || words.length < 2) return [all];
  let best = null; for (let i = 1; i < words.length; i++) { const a = j(words.slice(0, i)), b = j(words.slice(i)); if (chars(a) > max || chars(b) > max) continue; const cost = Math.abs(chars(a) - chars(b)) - (CLAUSE.test(words[i - 1]) || END.test(words[i - 1]) ? 12 : 0) - (JOIN.test(words[i]) ? 6 : 0) + (words.slice(i).length === 1 ? 20 : 0); if (!best || cost < best.cost) best = { cost, l: [a, b] }; }
  return best ? best.l : null;
}
export function splitCues(words, lang) {
  const L = limits(lang), wide = WIDE.test(lang || ''), most = L.line * 2, cues = []; let cur = [];
  const text = ws => ws.map(x => x.w).join(wide ? '' : ' ');
  const close = () => { if (cur.length) cues.push(cur); cur = []; };
  for (let i = 0; i < words.length; i++) {
    const x = words[i], next = words[i + 1], trial = [...cur, x];
    if (cur.length && (chars(text(trial)) > most || x.e - cur[0].s > 7 || !twoLines(trial.map(y => y.w), L.line, wide))) {
      // too long: go back to the last clause end or joining word in this cue, if there is one worth keeping
      let k = -1; for (let m = cur.length - 1; m >= 1; m--) if (CLAUSE.test(cur[m - 1].w) || JOIN.test(cur[m].w)) { k = m; break; }
      if (k > 0 && k >= cur.length / 3) { const rest = cur.slice(k); cur = cur.slice(0, k); close(); cur = rest; if (x.e - cur[0].s > 7) close(); } else close();
    }
    cur.push(x);
    if (!next || END.test(x.w) || next.s - x.e > 0.6) close();
  }
  close();
  // a lone short word does not get its own cue when it fits on the one before
  for (let i = cues.length - 1; i > 0; i--) if (cues[i].length === 1 && cues[i][0].s - cues[i - 1].at(-1).e < 0.6 && !END.test(cues[i - 1].at(-1).w) && cues[i][0].e - cues[i - 1][0].s <= 7) { const m = [...cues[i - 1], ...cues[i]]; if (chars(text(m)) <= most && twoLines(m.map(y => y.w), L.line, wide)) { cues[i - 1] = m; cues.splice(i, 1); } }
  const notes = [];
  const out = cues.map((ws, i) => {
    const start = ws[0].s, gapEnd = cues[i + 1] ? cues[i + 1][0].s - 0.084 : Infinity, t = text(ws), need = Math.max(5 / 6, chars(t.replace(/\s/g, '')) / L.cps);
    // shown long enough to read: up into the pause after, never over the next cue, never past 7 s
    let end = Math.min(Math.max(ws.at(-1).e, Math.min(start + need, gapEnd, start + 7)), Math.max(gapEnd, start + 0.1));
    if (end - start > 7) notes.push(`cue ${i + 1}: ${(end - start).toFixed(1)} s on screen, past 7 s (one long word); shorten it by hand`);
    if (chars(t.replace(/\s/g, '')) / Math.max(end - start, 0.1) > L.cps) notes.push(`cue ${i + 1}: spoken faster than it can be read (${(chars(t.replace(/\s/g, '')) / (end - start)).toFixed(0)} characters a second); fine for the voice, but the translation must cut`);
    return { start, end, time: `${fmt(start)} --> ${fmt(end)}`, lines: twoLines(ws.map(y => y.w), L.line, wide) || [t] };
  });
  return { cues: out, notes };
}

// ---------- a terms list: names and key words said one way in every cue ----------
// terms.json { "Odysseus": { "es": "Ulises", "hi": "ओडिसियस" }, "Ithaca": { "es": "" } }: an empty one is not decided yet; the word itself means keep it
export function termCandidates(cues) {
  // a capitalised word seen inside a sentence (not only as its first word) and said at least twice, or a name of two words, or an acronym
  const mid = new Set(), n = new Map(), add = w => n.set(w, (n.get(w) || 0) + 1);
  for (const c of cues) { const t = c.lines.join(' ');
    for (const m of t.matchAll(/(^|[.?!…]\s+|\s)(\p{Lu}[\p{L}'’-]+(?:\s+\p{Lu}[\p{L}'’-]+)*)/gu)) { let w = m[2], inside = !!m[1] && /^\s$/.test(m[1]); if (!inside && /\s/.test(w)) { w = w.replace(/^\S+\s+/, ''); inside = true; } add(w); if (inside) mid.add(w); } // 'Then Odysseus': the first word only starts the sentence
    for (const m of t.matchAll(/\b(\p{Lu}{2,}\d*)\b/gu)) mid.add(m[1]); }
  return [...n.keys()].filter(w => mid.has(w) && !/^I['’]/.test(w) && (n.get(w) >= 2 || /\s/.test(w) || /^\p{Lu}{2,}/u.test(w))).sort();
}
export function termCheck(cues, master, lang, terms) {
  const bad = [], open = new Set(), code = (lang || '').slice(0, 2);
  master.forEach((m, i) => { const src = m.lines.join(' '), out = cues[i]?.lines.join(' ') || '';
    for (const [term, tr] of Object.entries(terms || {})) { if (!new RegExp(`(?<![\\p{L}])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'iu').test(src)) continue;
      const want = tr?.[lang] ?? tr?.[code]; if (!want) { open.add(term); continue; }
      if (!out.toLowerCase().includes(String(want).toLowerCase())) bad.push(`cue ${i + 1}: "${term}" is "${want}" in terms.json, not found here`); } });
  return { bad, open: [...open] };
}
const termsBeside = (f, given) => { const t = given && given !== true ? String(given) : path.join(path.dirname(path.resolve(f)), 'terms.json'); return fs.existsSync(t) ? JSON.parse(fs.readFileSync(t, 'utf8')) : null; };

// ---------- three passes: literal, then what reads wrong, then how a native speaker says it ----------
export function passSheet(cues, master, lang) {
  const L = limits(lang); return [`# Three passes: ${NAMES[lang] || lang || 'the translation'}`, '', 'Under each cue write all three, in order. **Literal:** the meaning word for word, nothing left out. **Reflect:** what in the literal sounds foreign, stiff or wrong in this language, and what has to go to fit. **Native:** the line as a native speaker would say it, inside its length. Then: translate.mjs --apply <this file>.', '',
    ...cues.map((c, i) => { const m = master?.[i], d = c.end - c.start, room = Math.floor(Math.min(L.cps * Math.max(d, 0.1), L.line * 2)); return [`## ${i + 1} · ${c.time.trim()} · ${d.toFixed(1)} s, ${room} characters at most`, `Original: ${(m || c).lines.join(' ').replace(MARK, '')}`, 'Literal: ', 'Reflect: ', 'Native: ', ''].join('\n'); })].join('\n');
}
export function readPasses(md) {
  return md.replace(/\r/g, '').split(/^## /m).slice(1).map(b => { const get = k => ((b.match(new RegExp(`^${k}:[ \\t]*([\\s\\S]*?)(?=^(?:Literal|Reflect|Native|Original):|$(?![\\s\\S]))`, 'm')) || [])[1] || '').split('\n').map(l => l.trim()).filter(Boolean).join(' '); return { n: +b.match(/^(\d+)/)?.[1], literal: get('Literal'), reflect: get('Reflect'), native: get('Native') }; });
}

// can each cue be said in its time? about 2.8 words a second (Chinese, Japanese, Korean: 6 characters)
export const dubFit = (cues, lang) => cues.map((c, i) => { const t = c.lines.join(' '), d = c.end - c.start, need = WIDE.test(lang || '') ? [...t.replace(/\s/g, '')].length / 6 : t.split(/\s+/).filter(Boolean).length / 2.8;
  return need > d * 1.15 ? `cue ${i + 1}: needs about ${need.toFixed(1)} s, has ${d.toFixed(1)} s` : ''; }).filter(Boolean);

if (pos[0] === 'test') {
  const ok = (c, t) => { if (!c) { console.error('FAIL ' + t); process.exit(1); } };
  ok(dubFit(parse('1\n00:00:00,000 --> 00:00:01,000\nuna frase con demasiadas palabras para decirla en un segundo\n'), 'es').length === 1 && !dubFit(parse('1\n00:00:00,000 --> 00:00:02,000\nHola a todos\n'), 'es').length, 'a dub line that cannot be said in time is flagged');
  const m = parse('1\n00:00:00,000 --> 00:00:02,000\nThe flood came at noon.\n\n2\n00:00:02,000 --> 00:00:04,000\nBoston\n');
  ok(m.length === 2 && m[1].start === 2, 'parse'); ok(chars('शीरे की टंकी') < [...'शीरे की टंकी'].length, 'Hindi letters are counted as a reader sees them');
  ok(check(parse('1\n00:00:00,000 --> 00:00:02,000\nLa inundación llegó a mediodía.\n\n2\n00:00:02,000 --> 00:00:04,000\nBoston\n'), m, 'es').length === 0, 'a good translation passes (names may stay)');
  ok(check(parse('1\n00:00:00,000 --> 00:00:02,000\n[TRANSLATE] The flood came at noon.\n\n2\n00:00:02,000 --> 00:00:04,000\nBoston\n'), m, 'es').some(x => /not translated/.test(x)), 'an untranslated line fails');
  ok(check(parse('1\n00:00:00,000 --> 00:00:00,500\nUna frase demasiado larga para leerla en medio segundo.\n\n2\n00:00:02,000 --> 00:00:04,000\nBoston\n'), m, 'es').some(x => /characters a second/.test(x)), 'too fast fails');
  { const W = wordsOf([['The', 0, .2], ['flood', .25, .6], ['came', .65, .9], ['at', .95, 1], ['noon.', 1.05, 1.5], ['By', 3, 3.2], ['night', 3.25, 3.6], ['the', 3.65, 3.7], ['whole', 3.75, 4], ['street', 4.05, 4.4], ['was', 4.45, 4.6], ['under', 4.65, 4.9], ['water,', 4.95, 5.3], ['and', 5.35, 5.45], ['the', 5.5, 5.55], ['shops', 5.6, 5.9], ['on', 5.95, 6], ['both', 6.05, 6.3], ['sides', 6.35, 6.7], ['were', 6.75, 6.9], ['gone', 6.95, 7.3], ['too.', 7.35, 7.8]].map(([w, s, e]) => ({ w, s, e }))), S = splitCues(W, 'en');
    ok(S.cues.length >= 3 && S.cues[0].lines.join(' ') === 'The flood came at noon.' && S.cues.every(c => c.lines.length <= 2 && c.lines.every(l => chars(l) <= 42)), 'split: a sentence ends a cue, two lines of 42 at most');
    ok(S.cues.some(c => /^and the shops/.test(c.lines.join(' '))) || S.cues.some(c => /water,$/.test(c.lines.join(' '))), 'split: a long sentence breaks at its comma');
    ok(S.cues.every((c, i) => !S.cues[i + 1] || c.end <= S.cues[i + 1].start) && S.cues[0].end - S.cues[0].start >= 5 / 6, 'split: no overlap, shown long enough to read');
    ok(wordsOf({ transcription: [{ text: ' Hi', offsets: { from: 0, to: 300 } }, { text: '!', offsets: { from: 300, to: 310 } }] }).length === 1 && wordsOf({ segments: [{ words: [{ word: 'Hi', start: 0, end: .3 }] }] }).length === 1, 'word timings from whisper.cpp and WhisperX'); }
  { const w = (a) => a.map(([w, s, e]) => ({ w, s, e }));
    let S = splitCues(wordsOf(w([...Array(14)].map((_, i) => ['wd' + i, i * .5, i * .5 + .45]).concat([['x.', 7, 7.3], ['Next', 8.5, 8.8]]))), 'en'); ok(S.cues.every(c => c.end - c.start <= 7 + 1e-9), 'split: a lone word is not folded back past 7 s');
    S = splitCues(wordsOf(w([['Hello', 0, 1], ['there.', .9, 1.3], ['Bye.', 1.2, 1.6]])), 'en'); ok(S.cues.every((c, i) => !S.cues[i + 1] || c.end <= S.cues[i + 1].start), 'split: overlapping word times never make cues overlap');
    ok(wordsOf({ segments: [{ words: [{ word: 'In', start: 0, end: .2 }, { word: '1945' }, { word: 'war.', start: .9, end: 1.2 }] }] }).map(x => x.w).join(' ') === 'In 1945 war.', 'split: an untimed WhisperX word is kept');
    ok(wordsOf({ transcription: [{ text: ' noon', offsets: { from: 0, to: 300 } }, { text: '.', offsets: { from: 300, to: 320 } }, { text: ' Then', offsets: { from: 900, to: 1100 } }] }).map(x => x.w).join(' ') === 'noon. Then', 'split: a whisper.cpp full stop stays on its word');
    ok(readPasses('## 1 · t\nOriginal: a\nLiteral: b\nReflect: c\nNative: first line\nsecond line\n')[0].native === 'first line second line', 'passes: a native line written over two lines is read whole');
    ok(!termCandidates(parse("1\n00:00:00,000 --> 00:00:02,000\nWell I'm tired and I'm cold.\n")).length, "terms: I'm is not a name"); }
  { const mm = parse('1\n00:00:00,000 --> 00:00:02,000\nOdysseus sails home.\n\n2\n00:00:02,000 --> 00:00:04,000\nThen Odysseus sleeps.\n\n3\n00:00:04,000 --> 00:00:06,000\nIthaca waits.\n'), es = parse('1\n00:00:00,000 --> 00:00:02,000\nUlises vuelve a casa.\n\n2\n00:00:02,000 --> 00:00:04,000\nLuego Odiseo duerme.\n\n3\n00:00:04,000 --> 00:00:06,000\nÍtaca espera.\n');
    ok(termCandidates(mm).includes('Odysseus'), 'terms: a name said twice is a candidate'); const tc = termCheck(es, mm, 'es', { Odysseus: { es: 'Ulises' }, Ithaca: { es: '' } });
    ok(tc.bad.length === 1 && /cue 2/.test(tc.bad[0]) && tc.open.includes('Ithaca'), 'terms: a name translated another way is caught; an undecided one is listed');
    const P = readPasses(passSheet(es, mm, 'es').replace('## 1 ·', '## 1 ·').replace(/Literal: \n/, 'Literal: Ulises navega a casa.\n').replace(/Reflect: \n/, 'Reflect: navegar suena raro\n').replace(/Native: \n/, 'Native: Ulises vuelve a casa.\n'));
    ok(P.length === 3 && P[0].native === 'Ulises vuelve a casa.' && P[0].literal && !P[1].native, 'passes: the sheet reads back, an empty pass is seen'); }
  console.log('translate self-test: ok'); process.exit(0);
}
if (o.split) {
  const f = String(o.split), lang = o.lang && o.lang !== true ? String(o.lang) : 'en', W = wordsOf(JSON.parse(fs.readFileSync(f, 'utf8')));
  if (!W.length) { console.error(`No timed words in ${f}: words.json [{"w","s","e"}], or whisper.cpp / WhisperX JSON with word times`); process.exit(1); }
  const { cues, notes } = splitCues(W, lang), out = o.out && o.out !== true ? String(o.out) : f.replace(/(\.transcript)?\.json$/i, '') + '.srt';
  fs.writeFileSync(out, write(cues)); const bad = check(cues, null, lang).filter(x => !/characters a second/.test(x));
  console.log(`Wrote ${out}: ${W.length} words in ${cues.length} cues, one idea each, ${limits(lang).line} characters a line, two lines at most.` + (notes.length ? '\nSpoken too fast to read (the translation must be shorter):\n' + notes.map(x => '  ' + x).join('\n') : '') + (bad.length ? '\n' + bad.map(x => 'FIX   ' + x).join('\n') : '') + `\nRead it once against the film, then: node scripts/translate.mjs --terms ${out} --to <languages>`); process.exit(bad.length ? 2 : 0);
}
if (o.terms && !o.check && !o.passes && !o.apply && !o.sheet && !o.split) {
  const src = String(o.terms), cues = parse(fs.readFileSync(src, 'utf8')), langs = String(o.to === true || !o.to ? '' : o.to).split(',').map(x => x.trim()).filter(Boolean), tf = path.join(path.dirname(path.resolve(src)), 'terms.json');
  const old = fs.existsSync(tf) ? JSON.parse(fs.readFileSync(tf, 'utf8')) : {}, found = termCandidates(cues), all = { ...old };
  for (const t of found) { all[t] = all[t] && typeof all[t] === 'object' ? { ...all[t] } : typeof all[t] === 'string' ? Object.fromEntries(langs.map(l => [l, all[t]])) : {}; for (const l of langs) if (all[t][l] === undefined) all[t][l] = ''; }
  fs.writeFileSync(tf, JSON.stringify(all, null, 1));
  console.log(`${tf}: ${Object.keys(all).length} terms (${found.filter(t => !old[t]).length} new). Fill in how each is said in each language, once: the same word then goes in every cue. The term itself means keep it as is; delete a row that is not a term. --check then holds every cue to it.`); process.exit(0);
}
if (o.passes) {
  const f = String(o.passes), cues = parse(fs.readFileSync(f, 'utf8')), master = o.from && o.from !== true ? parse(fs.readFileSync(String(o.from), 'utf8')) : null, out = f.replace(/\.srt$/i, '.passes.md');
  if (fs.existsSync(out) && !(o.again === 'yes')) { console.log(`${out} is already there (work in it may be kept). Fill it in, then --apply it; --again yes starts it fresh.`); process.exit(2); }
  fs.writeFileSync(out, passSheet(cues, master, langOf(f))); console.log(`Wrote ${out}: ${cues.length} cues, each with Literal, Reflect and Native to write in that order. Then: node scripts/translate.mjs --apply ${out}`); process.exit(0);
}
if (o.apply) {
  const md = String(o.apply), f = md.replace(/\.passes\.md$/i, '.srt'); if (f === md || !fs.existsSync(f)) { console.error(`${md} should sit beside its subtitles (words.es.passes.md beside words.es.srt)`); process.exit(1); }
  const cues = parse(fs.readFileSync(f, 'utf8')), P = readPasses(fs.readFileSync(md, 'utf8')), miss = [];
  cues.forEach((c, i) => { const p = P.find(x => x.n === i + 1); if (!p) miss.push(`cue ${i + 1}: not in the sheet`); else for (const k of ['literal', 'reflect', 'native']) if (!p[k]) miss.push(`cue ${i + 1}: no ${k} pass`); });
  if (miss.length) { console.log('Not applied: every cue needs all three passes, in order.\n' + miss.slice(0, 20).map(x => 'FIX   ' + x).join('\n')); process.exit(2); }
  fs.writeFileSync(f, write(cues.map((c, i) => { const n = P.find(x => x.n === i + 1).native; return { ...c, lines: twoLines(WIDE.test(langOf(f)) ? [...SEG.segment(n.replace(/\s+/g, ''))].map(g => g.segment) : n.split(/\s+/), limits(langOf(f)).line, WIDE.test(langOf(f))) || [n] }; })));
  console.log(`Wrote the native pass into ${f}. Check it: node scripts/translate.mjs --check ${f} --from <the master>`); process.exit(0);
}
if (o.sheet) {
  const src = String(o.sheet), cues = parse(fs.readFileSync(src, 'utf8')), langs = String(o.to === true || !o.to ? '' : o.to).split(',').map(x => x.trim()).filter(Boolean);
  if (!cues.length || !langs.length) { console.error('translate.mjs --sheet words.srt --to es,hi,pt'); process.exit(1); }
  const base = src.replace(/\.srt$/i, ''), made = langs.map(l => { const f = `${base}.${l}.srt`; fs.writeFileSync(f, write(cues.map(c => ({ ...c, lines: [MARK + c.lines.join(' ')] })))); return f; });
  const how = [`# Translating "${path.basename(src)}"`, '', `${cues.length} cues into ${langs.map(l => NAMES[l] || l).join(', ')}. One file per language, every line marked [TRANSLATE].`, '',
    '## Translate', '', ...(termsBeside(src) ? ['- **terms.json** beside the master holds how each name and key word is said: use it in every cue. --check holds you to it.'] : ['- Names and key words said several times: `translate.mjs --terms ' + path.basename(src) + ' --to ' + langs.join(',') + '` lists them in terms.json to decide once.']),
    '- **Three passes** for anything that matters: `translate.mjs --passes <file> --from ' + path.basename(src) + '` writes a sheet; for each cue a literal pass, then what reads wrong, then the native line. `--apply` puts the native lines in.',
'- Replace each [TRANSLATE] line with its meaning in the language, said the way a native speaker would say it, not word for word. Keep every time as it is.',
    '- Keep names, brand words and on-screen titles the maker wants kept. Translate numbers and dates into the local way of writing them.',
    '- Short enough to read: two lines at most, 42 characters a line and 17 a second (Chinese, Japanese, Korean: 16 and 9). Cut words, never the time.',
    '- A connected translation or voice tool may do it: name it and its price first. A native speaker reading it once is the best check; say when no one did.',
    '- Check each: `node scripts/translate.mjs --check <file> --from ' + path.basename(src) + '` until it passes.', '',
    '## Put it out', '', '- **YouTube:** upload each file as a subtitle track (YouTube Studio > Subtitles > Add language); translate the title and description there too. A dubbed voice goes in as an extra audio track where the channel has it.',
    '- **Shorts, Reels, TikTok:** subtitles burn in (`captions.mjs words.es.srt caps --video film.mp4`), so each language is its own post, best on its own account for that language.',
    '- **A dubbed voice:** `dub.mjs voice` then `dub.mjs join` do it free on this machine, over the same music and effects (guides/dub.md). Or a connected voice tool reads each cue at its time (quote it first). Label an AI voice where the platform asks (`rights.mjs --disclose`).', '',
    '## Which languages', '', '- The ones the channel\'s viewers already speak (the platform\'s audience numbers), then the biggest audiences for the topic. Start with one; add more when it earns its time.', ''];
  fs.writeFileSync(path.join(path.dirname(path.resolve(src)), 'translate.md'), how.join('\n'));
  console.log(`Wrote ${made.join(', ')} and translate.md.\nTranslate every [TRANSLATE] line (keep the times), then check each: node scripts/translate.mjs --check ${made[0]} --from ${src}`); process.exit(0);
}
if (o.check) {
  const f = String(o.check), cues = parse(fs.readFileSync(f, 'utf8')), master = o.from && o.from !== true ? parse(fs.readFileSync(String(o.from), 'utf8')) : null, tm = master ? termCheck(cues, master, langOf(f), termsBeside(f, o.terms)) : { bad: [], open: [] }, bad = [...check(cues, master, langOf(f)), ...tm.bad], mbad = master ? check(master, null, 'en').filter(x => /characters/.test(x)) : [];
  if (tm.open.length) console.log(`NOTE  terms.json has no ${langOf(f) || 'language'} word yet for ${tm.open.slice(0, 8).join(', ')}: decide it once there, so every cue says it the same way`);
  if (mbad.length) console.log(mbad.map(x => `NOTE  the master's ${x} (fix the master first, then make the sheets again)`).join('\n'));
  console.log(bad.length ? bad.map(x => 'FIX   ' + x).join('\n') : `ok    ${cues.length} cues, all translated, readable in time${master ? ', on the master\'s times' : ''}`); process.exit(bad.length ? 2 : 0);
}
if (o.dub) {
  // a voice in another language: each checked cue becomes one line for the voice tool, said inside its own time
  const f = String(o.dub), lang = langOf(f), cues = parse(fs.readFileSync(f, 'utf8')), base = f.replace(/\.srt$/i, ''), fit = dubFit(cues, lang);
  if (!o.clips || o.clips === true) {
    fs.writeFileSync(`${base}.dub.txt`, cues.map((c, i) => `${String(i + 1).padStart(3, '0')}  ${c.start.toFixed(2)} s, at most ${(c.end - c.start).toFixed(1)} s:  ${c.lines.join(' ')}`).join('\n') + '\n');
    console.log(`Wrote ${base}.dub.txt: ${cues.length} lines for the voice tool (quote its price first). Save each as cue_001.wav, cue_002.wav ... in one folder, then:\n  node scripts/translate.mjs --dub ${f} --clips <that folder>` + (fit.length ? '\n\nShorten these first, or they will not fit their time:\n' + fit.map(x => '  ' + x).join('\n') : ''));
    process.exit(fit.length ? 2 : 0);
  }
  const { spawnSync } = await import('node:child_process'), dir = String(o.clips), dur = w => +spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', w], { encoding: 'utf8' }).stdout.trim();
  const clips = cues.map((c, i) => ({ c, w: path.join(dir, `cue_${String(i + 1).padStart(3, '0')}.wav`) })).filter(x => fs.existsSync(x.w));
  if (clips.length < cues.length) { console.log(`${cues.length - clips.length} of ${cues.length} clips are missing in ${dir} (cue_001.wav ...).`); process.exit(2); }
  // a line a little long is sped up to 15% to fit; longer than that must be shortened and said again
  const over = [], filt = clips.map(({ c, w }, i) => { const k = dur(w) / Math.max(c.end - c.start, 0.1); if (k > 1.15) over.push(`cue ${i + 1}: ${(k * 100 - 100).toFixed(0)}% too long`); return `[${i}:a]${k > 1 ? `atempo=${Math.min(k, 1.15).toFixed(3)},` : ''}adelay=${Math.round(c.start * 1000)}:all=1[a${i}]`; });
  if (over.length) { console.log('Too long to fit even sped up; shorten the words and record again:\n' + over.map(x => '  ' + x).join('\n')); process.exit(2); }
  const out = `${base}.dub.wav`, r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...clips.flatMap(x => ['-i', x.w]), '-filter_complex', filt.join(';') + ';' + clips.map((_, i) => `[a${i}]`).join('') + `amix=inputs=${clips.length}:normalize=0`, out], { stdio: 'inherit' });
  if (r.status) process.exit(1);
  console.log(`Wrote ${out}: the ${NAMES[lang] || lang} voice on the film's times. Mix it under the same music and effects (mix.mjs), and label an AI voice where the platform asks (rights.mjs --disclose).`); process.exit(0);
}
console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//   node')).map(l => l.slice(3)).join('\n'));
