#!/usr/bin/env node
// Checks for realistic AI video, one per stage (guides/ai-video.md, "Stage gates for realistic AI video").
//   node scripts/gate.mjs brief                         a blank shot brief to fill for every clip
//   node scripts/gate.mjs briefs shots.md               every brief has all five parts, and each start matches the last end
//   node scripts/gate.mjs odds shots.md                each shot's odds of coming out right in one or two tries, why, and what raises them; under 70 it stops
//   node scripts/gate.mjs face still.png ref.jpg [ref2.jpg] [--out face-check.jpg]   the still beside the references, same height
//   node scripts/gate.mjs clip clip.mp4 [--fps 4] [--out clip-sheet.jpg]             every frame at 4 a second on one sheet, and what to reject
//   node scripts/gate.mjs cut a.mp4 b.mp4 [--out cut-check.jpg]                      the last frame of a beside the first frame of b
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

const [cmd, ...args] = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : String(args[i + 1] ?? d); };
const pos = args.filter((a, i) => !a.startsWith('--') && !(i && args[i - 1].startsWith('--')));
const ff = x => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...x], { encoding: 'utf8' }); if (r.error || r.status) { console.error('ffmpeg failed: ' + ((r.stderr || '').trim() || r.error) + ' (node scripts/doctor.mjs says if ffmpeg is installed)'); process.exit(1); } };
const need = (...f) => f.forEach(x => { if (!x || !fs.existsSync(x)) { console.error('No file ' + (x || '(missing)')); process.exit(1); } });
const PARTS = ['Starting state', 'Visible action', 'Ending state', 'Camera and pace', 'Reject if'], ALL = [...PARTS, 'Seconds', 'References', 'Says', 'Risks', 'Not a risk'].map(x => x.toLowerCase());
// the shots of a brief file and one line of a shot: a byte order mark, bold labels, a list dash and text on the lines under its label all read the same
const shotsOf = f => fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '').split(/^##\s+/m).slice(1);
const LABEL = /^[ \t]*(?:[-*][ \t]+)?\*{0,2}([A-Z][\w ]{1,24}?)\*{0,2}[ \t]*:\*{0,2}[ \t]*(.*)$/i;
const line = (shot, p) => {
  const ls = shot.split(/\r?\n/).slice(1), at = ls.findIndex(l => l.match(LABEL)?.[1].toLowerCase() === p.toLowerCase()); if (at < 0) return '';
  const own = [ls[at].match(LABEL)[2].trim()]; for (const l of ls.slice(at + 1)) { const k = l.match(LABEL)?.[1].toLowerCase(); if ((k && ALL.includes(k)) || (!l.trim() && own.some(Boolean))) break; own.push(l.trim()) }
  return own.filter(Boolean).join(' ');
};
const FLAGS = 'Reject or trim if you see: face drift (face, hair or body changes), an extra person or stray hand, melting (objects, walls or fingers warp or merge), a pop-in (a tool or object from nowhere), floating, fake contact (the tool does not touch the surface), a pose snap or a look at the camera, wrong physics (liquid, cloth, debris), a glossy look (plastic skin, over-sharp, over-saturated), or a change before the tool reaches the spot.';

// What usually goes wrong, what it costs out of 100, and the free fix. An estimate from the words of the brief, not a measurement.
// The risks and their weights: postory-agent (MIT, Copyright (c) 2026 Postory; CREDITS.md). s = { get, all, many, sec }: the brief's lines, its text without what it says is not there, more than one shot, its seconds.
// about 2.5 spoken words a second; Chinese, Japanese and Korean have no spaces to count, so two letters stand for a word
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu, spoken = t => (t.match(CJK) || []).length / 2 + t.replace(CJK, ' ').split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;
const RISKS = {
  unlocked: [20, 'no "References:" line, so a person, place or prop in more than one shot has no saved picture', 'make its sheet first (cast.mjs) and name the file on a References: line', s => s.many && s.get('References').length < 4],
  reflection: [25, 'a face or thing and its reflection in one frame', 'let them turn and look instead', s => /\b(mirror|reflection|reflected)\b/i.test(s.all)],
  words: [20, 'words the model must spell', 'draw the words into a still, or add them in the edit', s => /\b(sign|label|screen|page|banner|title|letters?)\b[^.;]{0,25}\b((reads?|says?|spells?)\b|shows?\b[^.;]{0,25}(\b(words?|text|names?|numbers?|prices?)\b|["\u201c\u2018]))|\btext on\b/i.test(s.all)],
  logo: [15, 'a logo described in words', 'give its file on the References: line and tie it to one object', s => /\blogo\b/i.test(s.all) && !/logo/i.test(s.get('References'))],
  'two-things': [10, 'more than one main action', 'split it into two shots', s => /\b(and then|then|after that)\b/i.test(s.get('Visible action'))],
  short: [10, 'under a second', 'fewer, longer shots', s => s.sec !== null && s.sec < 1],
  stunt: [10, 'a stunt in a close shot', 'a wide stunt, then a close reaction', s => /\bclose\b/i.test(s.get('Camera and pace')) && /\b(jumps?|leaps?|flips?|falls?|crash(es)?|tumbles?|fights?)\b/i.test(s.get('Visible action'))],
  hidden: [10, 'it opens with someone hidden', 'open on them in plain view', s => /\b(hidden|unseen|out of (frame|sight)|not yet visible)\b/i.test(s.get('Starting state'))],
  'camera-named': [10, 'a filming device is named, and models draw it', 'describe only the angle and height', s => /\b(phone|tripod|dash ?cam|go ?pro|webcam|selfie stick)\b/i.test(s.get('Camera and pace'))],
  'wide-line': [5, 'a spoken line in a wide shot', 'a medium shot, or the speaker out of frame', s => /\bwide\b/i.test(s.get('Camera and pace')) && s.get('Says')],
  'long-line': [10, 'more words than the seconds hold (about 2.5 a second)', 'fewer words, or a longer shot', s => s.get('Says') && s.sec > 0 && spoken(s.get('Says')) > 2.7 * s.sec],
  speakers: [10, 'more than two faces speaking', 'fewer lines, one speaker a shot'],
  clothes: [15, 'clothes that cannot be worn together', 'pick one'],
  change: [10, 'a change or effect with no start and end written', 'its own shot, with both states described'],
  landing: [5, 'it must land on one exact spot', 'write it so either result works'],
  named: [10, 'a film, game, brand or real person is named', 'describe the look instead'],
};

// "no reflection", "without a logo": said to be absent, so not a risk
const NOT = /\b(?:no|without(?: any| an?)?)\s+(?:[\w-]+\s+){0,2}?(?=(?:mirror|reflection|text|logo|sign|label|phone|tripod|dash ?cam|go ?pro|webcam|selfie stick)s?\b)[\w-]+(?: (?:cam|pro|stick))?/gi;
if (cmd === 'odds') {
  const [f] = pos; need(f);
  const shots = shotsOf(f);
  if (!shots.length) { console.error('No "## Shot" headings in ' + f + '. Start from: node scripts/gate.mjs brief'); process.exit(1); }
  let low = 0, worst = null, typo = 0;
  for (const t of shots) {
    const name = t.split('\n')[0].trim(), get = p => { const v = line(t, p); return /^(none|no|nobody|nothing|n\/a|-+)\.?$/i.test(v) ? '' : v };
    if (get('Visible action').length < 4) { typo++; console.log(`${name}: no "Visible action:" to read, so it has no odds. Fill the brief first: node scripts/gate.mjs briefs ${f}`); continue }
    const s = { get, many: shots.length > 1, sec: get('Seconds').match(/\d+(\.\d+)?|\.\d+/) ? +get('Seconds').match(/\d+(\.\d+)?|\.\d+/)[0] : null, all: ['Starting state', 'Visible action', 'Ending state', 'Camera and pace'].map(get).join('. ').replace(NOT, ' ') }, seen = p => get(p).replace(NOT, ' '); s.get = p => ['Starting state', 'Visible action', 'Camera and pace'].includes(p) ? seen(p) : get(p);
    const named = get('Risks').split(/[,;]/).map(x => x.trim().toLowerCase().replace(/\.$/, '')).filter(Boolean);
    const cleared = {}, aside = /([\w-]+)\s*\(([^)]{4,})\)/g, left = get('Not a risk').replace(aside, (_, k, why) => { cleared[k.toLowerCase()] = why; return '' }).replace(/[\s,;.]+/g, ' ').trim();
    if (left) { typo++; console.log(`${name}: "Not a risk: ${left}" was not read. Write the name and why in brackets: reflection (it is covered); words (added in the edit)`) }
    const wrong = [...named, ...Object.keys(cleared)].filter(k => !Object.hasOwn(RISKS, k)); if (wrong.length) { typo++; console.log(`${name}: no risk is called ${wrong.join(', ')}. The names: ${Object.keys(RISKS).join(', ')}`); }
    const hit = Object.keys(RISKS).filter(k => named.includes(k) || (!cleared[k] && RISKS[k][3]?.(s)));
    const odds = Math.max(5, (hit.length ? 100 : 95) - hit.reduce((n, k) => n + RISKS[k][0], 0));
    console.log(`${name}: ${odds} in 100${odds >= 85 ? '' : odds >= 70 ? ', fix these first or expect a few tries' : ', REWORK before any paid try'}`);
    for (const k of hit) console.log(`  -${RISKS[k][0]} ${k}: ${RISKS[k][1]}. Fix: ${RISKS[k][2]}`);
    for (const k in cleared) console.log(`  (${k} set aside: ${cleared[k]})`);
    if (odds < 70) low++; if (!worst || odds < worst[1]) worst = [name, odds];
  }
  console.log(`\n${worst ? `The set is as strong as its weakest shot: ${worst[0]}, ${worst[1]} in 100. ` : ''}A guess from the words of the brief, not a measurement.` + (low ? ` ${low} under 70: words are free to fix, tries are not. A shot that cannot get above 70 is told to the maker with the closest version that can.` : ''));
  process.exit(low || typo ? 2 : 0);
}
if (cmd === 'brief') {
  console.log(`## Shot NN
Starting state: what the object looks like now; "same outfit, same tools as the last clip"
Visible action: what the left hand does, what the right hand does; one main action
Ending state: what is now visible, and what stays in place
Camera and pace: an angle a person could set up, normal speed, what must stay in frame (the point of contact)
Reject if: the concrete failures for this shot (the mark appears before the tool reaches it, something moves by itself, the outfit changes, a wrong grip)
Seconds: 4
References: the files that hold what must stay the same (person, place, prop, logo)
Says: the exact words spoken in this shot (leave the line out when nobody speaks)
Risks: none, or names from "gate.mjs odds" it cannot see for itself: speakers, clothes, change, landing, named`);
} else if (cmd === 'briefs') {
  const [f] = pos; need(f);
  const shots = shotsOf(f);
  if (!shots.length) { console.error('No "## Shot" headings in ' + f + '. Start from: node scripts/gate.mjs brief'); process.exit(1); }
  let bad = 0, lastEnd = '';
  shots.forEach((s, i) => {
    const name = s.split('\n')[0].trim(), get = p => line(s, p);
    const miss = PARTS.filter(p => get(p).length < 4);
    const acts = (get('Visible action').match(/\b(then|after that|and then)\b/gi) || []).length;
    const w = [];
    if (miss.length) w.push('missing: ' + miss.join(', '));
    if (acts > 1) w.push(`${acts + 1} actions in sequence: one main action per clip`);
    if (i && lastEnd && get('Starting state') && !/same|as the last|as before|from shot|continues/i.test(get('Starting state'))) w.push('the starting state does not say it carries on from the last clip (outfit, tools, marks): ' + lastEnd.slice(0, 60));
    lastEnd = get('Ending state');
    if (w.length) bad++;
    console.log(`${name}: ${w.length ? w.join('; ') : 'ok'}`);
  });
  console.log(bad ? `\n${bad} of ${shots.length} briefs need work before any clip is made.` : `\nAll ${shots.length} briefs are complete.`);
  if (!bad) console.log('Next, before any paid try: node scripts/gate.mjs odds ' + f);
  process.exit(bad ? 2 : 0);
} else if (cmd === 'face') {
  const [still, ...refs] = pos; need(still, ...refs);
  if (!refs.length) { console.error('Usage: gate.mjs face still.png ref.jpg [ref2.jpg]'); process.exit(1); }
  const out = opt('out', 'face-check.jpg'), all = [still, ...refs];
  ff([...all.flatMap(x => ['-i', x]), '-filter_complex', all.map((_, i) => `[${i}]scale=-2:1200[v${i}]`).join(';') + ';' + all.map((_, i) => `[v${i}]`).join('') + `hstack=inputs=${all.length}`, '-frames:v', '1', out]);
  console.log(`Face check: ${out} (the still on the left). Same face shape, hair and parting, body and outfit? Five fingers, a real grip? No border, rounded frame or warped corner? Show it to the maker and wait for their yes before any clip.`);
} else if (cmd === 'clip') {
  const [clip] = pos; need(clip);
  const fps = +opt('fps', 4), out = opt('out', 'clip-sheet.jpg');
  const d = +(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', clip], { encoding: 'utf8' }).stdout || 0) || 6;
  const n = Math.max(1, Math.ceil(d * fps)), cols = Math.min(n, 6), rows = Math.ceil(n / cols);
  ff(['-i', clip, '-vf', `fps=${fps},scale=320:-2,tile=${cols}x${rows}`, '-frames:v', '1', out]);
  console.log(`Clip sheet: ${out} (${n} frames at ${fps} a second, left to right). ${FLAGS}\nThen watch it once at normal speed, pausing where the tool touches the material. Most clips have two good seconds: keep those. Three failed tries: change the shot (wider, another angle, hide the hands), not the words.`);
} else if (cmd === 'cut') {
  const [a, b] = pos; need(a, b);
  const out = opt('out', 'cut-check.jpg'), la = out + '.a.png', fb = out + '.b.png';
  ff(['-sseof', '-0.2', '-i', a, '-update', '1', '-frames:v', '1', la]);
  ff(['-i', b, '-frames:v', '1', fb]);
  ff(['-i', la, '-i', fb, '-filter_complex', '[0]scale=-2:900[x];[1]scale=-2:900[y];[x][y]hstack', '-frames:v', '1', out]);
  fs.rmSync(la, { force: true }); fs.rmSync(fb, { force: true });
  console.log(`Cut check: ${out} (end of the first clip, start of the next). Same outfit and dirt, the object facing the same way, the same stage of work or a time jump the viewer can account for? Tools where they were left?`);
} else {
  console.log('node scripts/gate.mjs brief | briefs shots.md | odds shots.md | face still ref [ref2] | clip clip.mp4 [--fps 4] | cut a.mp4 b.mp4');
}
