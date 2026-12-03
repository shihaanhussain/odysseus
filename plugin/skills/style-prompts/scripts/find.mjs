// node find.mjs <words> [--limit 8]
// node find.mjs --prompt <slug> --subject "..." [--shape 16:9] [--short yes]
// node find.mjs --video <slug> --subject "..." [--seconds 30] [--shape 16:9]
import fs from 'fs';
import { detail, video } from './plan.js';
const S = JSON.parse(fs.readFileSync(new URL('../styles.json', import.meta.url), 'utf8'));
const a = process.argv.slice(2), opt = k => { const i = a.indexOf(k); return i < 0 ? null : a.splice(i, 2)[1] };
const limit = +(opt('--limit') || 8), vid = opt('--video'), slug = vid || opt('--prompt'), subject = opt('--subject'), seconds = +(opt('--seconds') || 30), shape = opt('--shape') || '16:9', short = opt('--short');
const plans = () => JSON.parse(fs.readFileSync(new URL('../plans.json', import.meta.url), 'utf8'));
// same wording as mine() in docs/lib.js
const mine = (o, s) => {
  const t = o.look.replace(/\.$/, ''), cap = s[0].toUpperCase() + s.slice(1);
  if (o.meme) return 'A 16:9 internet meme about ' + s + '. Meme style: ' + t + '. Use an invented character in the spirit of the format, no real person and no trademarked character. Keep the layout instantly readable. Only short caption words the format needs. Edge to edge, no watermark.';
  if (o.scene) return cap + ', shown as an explainer picture in the "' + o.name + '" format: ' + t[0].toLowerCase() + t.slice(1) + '. Layout idea, adapted to the subject: ' + o.scene + '. Clear, readable, 16:9, artwork edge to edge, invented people only, no watermark.';
    const bare = o.bare || t.toLowerCase().startsWith(o.name.toLowerCase());
  const ctx = o.context ? ' (' + o.group + ')' : '';
  return cap + '. Visual style: ' + (bare ? '' : o.name + ', ') + t + ctx + '.' + (o.palette ? ' Palette: ' + o.palette + '.' : '') + (o.avoid ? ' Avoid: ' + o.avoid + '.' : '') + " Make the style's materials, marks and layout obvious. Keep the subject readable. 16:9, artwork edge to edge, invented people only, no watermark or frame, and do not write the style name.";
};
if (slug) {
  const o = S.find(x => x.slug === slug);
  if (!o) { console.error('No style with slug ' + slug + '. Search for it first.'); process.exit(1) }
  if (vid) { if (!subject) { console.error('Add --subject "what the video is about".'); process.exit(1) } console.log(video(o, plans(), subject, { seconds, shape })) }
  else if (short) console.log(subject ? mine(o, subject) : o.prompt);
  else { const d = detail(o, plans(), subject || 'the user\'s subject', shape); console.log(d.prompt + '\n\nNEGATIVE: ' + d.negative) }
} else {
  const w = a.join(' ').toLowerCase().split(/\s+/).filter(Boolean);
  if (!w.length) { console.error('Give some words to search for.'); process.exit(1) }
  const q = w.join(' ');
  const hits = S.map(o => {
    const n = o.name.toLowerCase(), all = [n, o.group, o.section, o.look, /^Explainer/.test(o.section) ? 'explainer explainers' : '', o.best || '', o.reference || ''].join(' ').toLowerCase();
    let s = n === q ? 100 : n.includes(q) ? 40 : 0;
    for (const x of w) s += n.split(/[^\p{L}\p{N}]+/u).includes(x) ? 10 : n.includes(x) ? 5 : all.includes(x) ? 2 : 0;
    return { o, s };
  }).filter(h => h.s).sort((x, y) => y.s - x.s).slice(0, limit);
  if (!hits.length) console.log('No match.');
  for (const { o } of hits) console.log(`${o.slug} | ${o.name} | ${o.section}, ${o.group} | ${o.look}`);
}
