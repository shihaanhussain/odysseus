#!/usr/bin/env node
// Other languages: subtitle files per language from one master, checked so they read in time, plus what each platform needs.
// The agent translates (or a connected translation or voice tool does, quoted first); this script makes the sheets and checks them.
//   node scripts/translate.mjs --sheet words.srt --to es,hi,pt     words.es.srt ... with every line marked [TRANSLATE], and translate.md (how to)
//   node scripts/translate.mjs --check words.es.srt [--from words.srt]   same cues and times as the master, nothing left untranslated, short enough to read
//   node scripts/translate.mjs test
// shortcut: SRT only (VTT: convert with ffmpeg -i in.vtt out.srt first)
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
const MARK = '[TRANSLATE] ';
// languages read in characters, not words, get shorter lines and fewer characters a second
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
    const long = c.lines.find(l => [...l].length > L.line); if (long) bad.push(`cue ${n}: a line of ${[...long].length} characters; ${L.line} at most`);
    const cps = [...txt.replace(/\s/g, '')].length / Math.max(dur, 0.1); if (dur > 0 && cps > L.cps) bad.push(`cue ${n}: ${cps.toFixed(0)} characters a second, too fast to read (${L.cps} at most): shorten the words, never the time`);
  });
  return bad;
}

if (pos[0] === 'test') {
  const ok = (c, t) => { if (!c) { console.error('FAIL ' + t); process.exit(1); } };
  const m = parse('1\n00:00:00,000 --> 00:00:02,000\nThe flood came at noon.\n\n2\n00:00:02,000 --> 00:00:04,000\nBoston\n');
  ok(m.length === 2 && m[1].start === 2, 'parse');
  ok(check(parse('1\n00:00:00,000 --> 00:00:02,000\nLa inundación llegó a mediodía.\n\n2\n00:00:02,000 --> 00:00:04,000\nBoston\n'), m, 'es').length === 0, 'a good translation passes (names may stay)');
  ok(check(parse('1\n00:00:00,000 --> 00:00:02,000\n[TRANSLATE] The flood came at noon.\n\n2\n00:00:02,000 --> 00:00:04,000\nBoston\n'), m, 'es').some(x => /not translated/.test(x)), 'an untranslated line fails');
  ok(check(parse('1\n00:00:00,000 --> 00:00:00,500\nUna frase demasiado larga para leerla en medio segundo.\n\n2\n00:00:02,000 --> 00:00:04,000\nBoston\n'), m, 'es').some(x => /characters a second/.test(x)), 'too fast fails');
  console.log('translate self-test: ok'); process.exit(0);
}
if (o.sheet) {
  const src = String(o.sheet), cues = parse(fs.readFileSync(src, 'utf8')), langs = String(o.to === true || !o.to ? '' : o.to).split(',').map(x => x.trim()).filter(Boolean);
  if (!cues.length || !langs.length) { console.error('translate.mjs --sheet words.srt --to es,hi,pt'); process.exit(1); }
  const base = src.replace(/\.srt$/i, ''), made = langs.map(l => { const f = `${base}.${l}.srt`; fs.writeFileSync(f, write(cues.map(c => ({ ...c, lines: [MARK + c.lines.join(' ')] })))); return f; });
  const how = [`# Translating "${path.basename(src)}"`, '', `${cues.length} cues into ${langs.map(l => NAMES[l] || l).join(', ')}. One file per language, every line marked [TRANSLATE].`, '',
    '## Translate', '', '- Replace each [TRANSLATE] line with its meaning in the language, said the way a native speaker would say it, not word for word. Keep every time as it is.',
    '- Keep names, brand words and on-screen titles the maker wants kept. Translate numbers and dates into the local way of writing them.',
    '- Short enough to read: two lines at most, 42 characters a line and 17 a second (Chinese, Japanese, Korean: 16 and 9). Cut words, never the time.',
    '- A connected translation or voice tool may do it: name it and its price first. A native speaker reading it once is the best check; say when no one did.',
    '- Check each: `node scripts/translate.mjs --check <file> --from ' + path.basename(src) + '` until it passes.', '',
    '## Put it out', '', '- **YouTube:** upload each file as a subtitle track (YouTube Studio > Subtitles > Add language); translate the title and description there too. A dubbed voice goes in as an extra audio track where the channel has it.',
    '- **Shorts, Reels, TikTok:** subtitles burn in (`captions.mjs words.es.srt caps --video film.mp4`), so each language is its own post, best on its own account for that language.',
    '- **A dubbed voice:** a connected voice tool reads each cue at its time (quote it first), mixed under the same music and effects (`mix.mjs`). Label an AI voice where the platform asks (`rights.mjs --disclose`).', '',
    '## Which languages', '', '- The ones the channel\'s viewers already speak (the platform\'s audience numbers), then the biggest audiences for the topic. Start with one; add more when it earns its time.', ''];
  fs.writeFileSync(path.join(path.dirname(path.resolve(src)), 'translate.md'), how.join('\n'));
  console.log(`Wrote ${made.join(', ')} and translate.md.\nTranslate every [TRANSLATE] line (keep the times), then check each: node scripts/translate.mjs --check ${made[0]} --from ${src}`); process.exit(0);
}
if (o.check) {
  const f = String(o.check), cues = parse(fs.readFileSync(f, 'utf8')), master = o.from && o.from !== true ? parse(fs.readFileSync(String(o.from), 'utf8')) : null, bad = check(cues, master, langOf(f));
  console.log(bad.length ? bad.map(x => 'FIX   ' + x).join('\n') : `ok    ${cues.length} cues, all translated, readable in time${master ? ', on the master\'s times' : ''}`); process.exit(bad.length ? 2 : 0);
}
console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//   node')).map(l => l.slice(3)).join('\n'));
