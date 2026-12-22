#!/usr/bin/env node
// Review notes at exact times: what the maker, a client or a teammate says about a cut ("0:42 the map moves too fast"),
// kept as a to-do list in the project. A stop is not approved while a note is still open.
//   node scripts/notes.mjs <project> add "0:42 the map moves too fast" [--by client]
//   node scripts/notes.mjs <project>                 the open notes, in time order (the editor's to-do list)
//   node scripts/notes.mjs <project> done 3 [--how "slowed the push to 2 s"]
//   node scripts/notes.mjs <project> --all           every note, done ones too
//   node scripts/notes.mjs <project> page script.txt [--out script-notes.html]
//        the script, brief or any text as a page: click a line, say what to change (or cut it, or keep it), then "Copy my notes".
//        Works offline from a file, sends nothing. Send the page to a client: their notes come back as one block of text
//   node scripts/notes.mjs <project> import notes.txt [--by client]     that block becomes open notes, each tied to its line by its own words,
//        so a line that moved is still found. The words of a line that is gone are shown, never guessed at
//        Ideas from human-review, open-plan-annotator and md-redline (MIT), written fresh.
//   node scripts/notes.mjs test
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';

// "0:42", "1:02:05" or "42s" at the start of a note, in seconds; null when the note has no time
export const timeOf = s => { const m = s.match(/^\s*(?:(\d+):)?(\d+):(\d{2})(?:\.\d+)?\b|^\s*(\d+(?:\.\d+)?)\s*s\b/); return !m ? null : m[4] ? +m[4] : (+(m[1] || 0)) * 3600 + +m[2] * 60 + +m[3]; };
export const open = p => (p.notes || []).filter(n => !n.done);
const clock = s => s === null ? '--:--' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const notesPage = (name, text) => `<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Notes on ${esc(name)}</title><style>
:root{color-scheme:light dark}body{font:17px/1.55 system-ui,sans-serif;max-width:760px;margin:0 auto;padding:28px 16px 120px}h1{font-size:22px}.l{display:grid;grid-template-columns:38px 1fr;gap:8px;width:100%;text-align:left;font:inherit;color:inherit;background:none;border:0;border-radius:6px;padding:5px 6px;cursor:pointer}.l:hover,.l:focus-visible{background:#8882}.l i{font-style:normal;opacity:.55;font-size:13px;padding-top:3px}.l.has{background:#d9a54133}
.n{margin:4px 0 12px 46px;display:grid;gap:8px}.n[hidden]{display:none}textarea{font:inherit;width:100%;box-sizing:border-box;padding:8px;min-height:64px}label{margin-right:14px}footer{position:fixed;inset:auto 0 0 0;padding:12px 16px;background:Canvas;border-top:1px solid #8886;display:flex;gap:14px;align-items:center;justify-content:center}footer button{font:inherit;font-weight:600;min-height:44px;padding:0 18px}</style>
<h1>${esc(name)}</h1><p>Click a line to say what should change. When you are done, press "Copy my notes" and paste them into your reply.</p>
${text.split(/\r?\n/).map((l, i) => l.trim() ? `<button class="l" data-n="${i + 1}" aria-expanded="false"><i>${i + 1}</i><span>${esc(l)}</span></button><div class="n" hidden><div><label><input type="radio" name="k${i + 1}" value="change" checked> change</label><label><input type="radio" name="k${i + 1}" value="cut"> cut this line</label><label><input type="radio" name="k${i + 1}" value="keep"> I love it, keep</label></div><textarea aria-label="Your note on line ${i + 1}" placeholder="What should change?"></textarea></div>` : '').join('\n')}
<footer><span id="c">No notes yet</span><button id="b">Copy my notes</button></footer><script>
const L=[...document.querySelectorAll('.l')],val=b=>{const d=b.nextElementSibling;return{k:d.querySelector('input:checked').value,t:d.querySelector('textarea').value.replace(/\\s+/g,' ').trim()}},on=()=>L.filter(b=>{const v=val(b);return v.t||v.k!=='change'}),say=()=>{const n=on().length;L.forEach(b=>b.classList.toggle('has',on().includes(b)));c.textContent=n?n+(n>1?' notes':' note'):'No notes yet'};
L.forEach(b=>b.onclick=()=>{const d=b.nextElementSibling;d.hidden=!d.hidden;b.setAttribute('aria-expanded',!d.hidden);if(!d.hidden)d.querySelector('textarea').focus()});document.oninput=say;
b.onclick=async()=>{const t='NOTES ON '+${JSON.stringify(name).replace(/</g, '\\u003c')}+'\\n'+on().map(b=>{const v=val(b);return '[line '+b.dataset.n+'] '+v.k+' | "'+b.querySelector('span').textContent.trim()+'" | '+v.t}).join('\\n')+'\\n';try{await navigator.clipboard.writeText(t);c.textContent='Copied. Paste it into your reply.'}catch{const a=document.createElement('textarea');a.value=t;a.rows=8;document.body.append(a);a.select();c.textContent='Copy the text at the bottom of the page.'}};
</script>
`;
export function readNotes(block, text = '') {
  const flat = s => s.replace(/\s+/g, ' ').trim().toLowerCase(), L = text.split(/\r?\n/).map(flat), file = (/^NOTES ON (.+)$/m.exec(block) || [])[1]?.trim() || '';
  return { file, notes: [...block.matchAll(/^\[line (\d+)\] (change|cut|keep) \| "(.*)" \| ?(.*)$/gm)].map(([, n, k, q, t]) => { let line = +n; if (text && L[line - 1] !== flat(q)) { const hits = L.map((l, i) => l === flat(q) ? i + 1 : 0).filter(Boolean); line = hits.sort((a, b) => Math.abs(a - n) - Math.abs(b - n))[0] || null } return { line, k, quote: q, note: t.trim() || (k === 'cut' ? 'cut this line' : k === 'keep' ? 'keep this line as it is' : 'change this line') } }) };
}
const argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
if (pos[0] === 'test') {
  const ok = (c, t) => { if (!c) { console.error('FAIL ' + t); process.exit(1); } };
  ok(timeOf('0:42 too fast') === 42 && timeOf('1:02:05 x') === 3725 && timeOf('42s x') === 42 && timeOf('the music is loud') === null, 'reads times');
  ok(open({ notes: [{ done: '2026-12-07' }, {}] }).length === 1, 'counts open notes');
  const doc = 'HOOK\nA tank burst.\nIt killed 21 people.\n<b>The end</b>\n', pg = notesPage('script.txt', doc);
  ok(/data-n="3"/.test(pg) && !/<b>The end/.test(pg) && /Copy my notes/.test(pg), 'the page numbers each line and shows text as text');
  const block = 'NOTES ON script.txt\n[line 2] change | "A tank burst." | say when it happened\n[line 3] cut | "It killed 21 people." | \n[line 9] change | "A line long gone." | faster\nnot a note\n', got = readNotes(block, 'Boston, 1919.\n' + doc);
  ok(got.file === 'script.txt' && got.notes.length === 3 && got.notes[0].line === 3 && got.notes[1].line === 4 && got.notes[1].note === 'cut this line' && got.notes[2].line === null, 'notes find their line by its words after it moved, and say when it is gone: ' + JSON.stringify(got));
  console.log('notes self-test: ok'); process.exit(0);
}
const d = pos[0], f = d && path.join(d, 'project.json');
if (!f || !fs.existsSync(f)) { console.error('node scripts/notes.mjs <project folder> [add "0:42 note" | done N | --all]'); process.exit(1); }
const p = JSON.parse(fs.readFileSync(f, 'utf8')), save = () => fs.writeFileSync(f, JSON.stringify(p, null, 2) + '\n'), today = new Date().toISOString().slice(0, 10);
if (pos[1] === 'add') {
  const text = pos.slice(2).join(' ').trim(); if (!text) { console.error('Say the note: add "0:42 the map moves too fast"'); process.exit(1); }
  const n = (p.notes || []).length + 1; p.notes = [...(p.notes || []), { n, at: timeOf(text), note: text, by: o.by && o.by !== true ? String(o.by) : 'maker', date: today }]; save();
  console.log(`Note ${n} added${timeOf(text) === null ? ' (no time given: ask where in the film, if it is about one moment)' : ' at ' + clock(timeOf(text))}. ${open(p).length} open.`); process.exit(0);
}
if (pos[1] === 'page') {
  const t = pos[2] && [pos[2], path.join(d, pos[2])].find(x => fs.existsSync(x)); if (!t) { console.error('Which file? notes.mjs <project> page script.txt'); process.exit(1); }
  const out = o.out && o.out !== true ? String(o.out) : path.join(d, path.basename(t).replace(/\.\w+$/, '') + '-notes.html'); fs.writeFileSync(out, notesPage(path.basename(t), fs.readFileSync(t, 'utf8'))); console.log(`Wrote ${out}. Open it, click a line, write, then "Copy my notes". Bring them in: notes.mjs ${d} import <the pasted text in a file>`); process.exit(0);
}
if (pos[1] === 'import') {
  if (!pos[2] || !fs.existsSync(pos[2])) { console.error('Which file? notes.mjs <project> import notes.txt'); process.exit(1); } const block = fs.readFileSync(pos[2], 'utf8'), name = readNotes(block).file, src = name && path.join(d, path.basename(name)), got = readNotes(block, src && fs.existsSync(src) ? fs.readFileSync(src, 'utf8') : '');
  if (!got.notes.length) { console.error('No notes in it. A note looks like: [line 12] change | "the line" | what to change'); process.exit(1); } let n = (p.notes || []).length, add = 0; p.notes = p.notes || [];
  for (const x of got.notes) { const note = `${name}${x.line ? ':' + x.line : ' (this line is gone)'} "${x.quote.slice(0, 80)}": ${x.note}`; if (p.notes.some(q => q.note === note)) continue; p.notes.push({ n: ++n, at: null, note, by: o.by && o.by !== true ? String(o.by) : 'maker', date: today, ...(x.k === 'keep' ? { done: today, how: 'kept' } : {}) }); add++; } save();
  console.log(`${add} notes added, ${got.notes.filter(x => !x.line).length} on lines that are gone. ${open(p).length} open: node scripts/notes.mjs ${d}`); process.exit(0);
}
if (pos[1] === 'done') {
  const x = (p.notes || []).find(n => n.n === +pos[2]); if (!x) { console.error(`No note ${pos[2]}.`); process.exit(1); }
  x.done = today; if (o.how && o.how !== true) x.how = String(o.how); save(); console.log(`Note ${x.n} done. ${open(p).length} open.`); process.exit(0);
}
const L = (o.all ? p.notes || [] : open(p)).slice().sort((a, b) => (a.at ?? 1e9) - (b.at ?? 1e9));
console.log(L.length ? L.map(n => `${String(n.n).padStart(3)}. ${clock(n.at)}  ${n.note.replace(/^\s*(\d+:)?\d+:\d{2}(\.\d+)?\s*|^\s*\d+(\.\d+)?\s*s\s+/, '')}  (${n.by})${n.done ? `  DONE ${n.done}${n.how ? ': ' + n.how : ''}` : ''}`).join('\n') + (o.all ? '' : `\n\nFix each, then: notes.mjs ${d} done <number> --how "what changed". The next stop waits for all of them.`) : 'No open notes.');
