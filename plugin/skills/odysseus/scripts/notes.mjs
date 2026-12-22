#!/usr/bin/env node
// Review notes at exact times: what the maker, a client or a teammate says about a cut ("0:42 the map moves too fast"),
// kept as a to-do list in the project. A stop is not approved while a note is still open.
//   node scripts/notes.mjs <project> add "0:42 the map moves too fast" [--by client]
//   node scripts/notes.mjs <project>                 the open notes, in time order (the editor's to-do list)
//   node scripts/notes.mjs <project> done 3 [--how "slowed the push to 2 s"]
//   node scripts/notes.mjs <project> --all           every note, done ones too
// A client or a partner writes notes on a page, and the file they send back becomes notes here:
//   node scripts/notes.mjs <project> page [film.mp4] [--send]   review/<film>.html: the film, a note at the exact frame, one file to save.
//        agents.mjs makes it at the last stop. --send puts page and film in one folder for the maker to send; nothing is uploaded
//   node scripts/notes.mjs <project> take [file.json]           their file (or every new one in review/back/) into the list; twice adds nothing
//   node scripts/notes.mjs <project> price 3 140 [--unit credits]   what a client's change costs (0 = free); a change is not made before it has a price
//   node scripts/notes.mjs <project> yes 3 --said "their words"     the maker's yes to a paid change
//   node scripts/notes.mjs <project> drop 3 --said "their words"    the maker declines it
//   node scripts/notes.mjs <project> ignore <file> --because "why"  a file in review/back/ that is not notes
//   node scripts/notes.mjs test
import './oops.js'; // plain-English errors
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// "0:42", "0:42.5", "1:02:05" or "42s" at the start of a note, in seconds; null when the note has no time
export const timeOf = s => { const m = s.match(/^\s*(?:(\d+):)?(\d+):(\d{2}(?:\.\d+)?)\b|^\s*(\d+(?:\.\d+)?)\s*s\b/); return !m ? null : m[4] ? +m[4] : (+(m[1] || 0)) * 3600 + +m[2] * 60 + +m[3]; };
export const open = p => (p.notes || []).filter(n => !n.done);
const clock = s => s === null || s === undefined ? '--:--' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}${s % 1 ? (s % 1).toFixed(2).slice(1).replace(/0$/, '') : ''}`;
const bare = t => t.replace(/^\s*(\d+:)?\d+:\d{2}(\.\d+)?\s*|^\s*\d+(\.\d+)?\s*s\s+/, '');
// what a client's change still waits for, and one line of the to-do list
export const waits = n => !n.request || n.done ? '' : !n.price ? 'needs a price' : n.price.amount > 0 && !n.yes ? `${n.price.amount} ${n.price.unit}, waits for the maker's yes` : n.price.amount > 0 ? `${n.price.amount} ${n.price.unit}, yes given` : 'free';
export const line = n => `${String(n.n).padStart(3)}. ${clock(n.at)}  ${bare(n.note)}  (${n.by}${waits(n) ? '; ' + waits(n) : ''}${n.otherCut ? '; made on another version, so the time may have moved' : ''})${n.done ? `  ${n.declined ? 'DECLINED' : 'DONE'} ${n.done}${n.how || n.declined ? ': ' + (n.how || n.declined) : ''}` : ''}`;
const hash = f => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0, 16);
// which version of a film a note was made on: its size with its first and last megabyte (a long film is not read whole)
export function cutId(f) {
  const n = fs.statSync(f).size, h = crypto.createHash('sha1').update(String(n)), fd = fs.openSync(f, 'r'), b = Buffer.alloc(Math.min(n, 1 << 20));
  try { fs.readSync(fd, b, 0, b.length, 0); h.update(b); fs.readSync(fd, b, 0, b.length, n - b.length); h.update(b); } finally { fs.closeSync(fd); }
  return h.digest('hex').slice(0, 16);
}
// files in review/back/ nobody has read or put aside
export function unread(d) {
  const dir = path.join(d, 'review', 'back'); if (!fs.existsSync(dir)) return [];
  let seen = []; try { seen = JSON.parse(fs.readFileSync(path.join(d, 'project.json'), 'utf8')).notesTaken || []; } catch { }
  return fs.readdirSync(dir).filter(f => !f.startsWith('.') && fs.statSync(path.join(dir, f)).isFile()).map(f => path.join(dir, f)).filter(f => !seen.some(x => x.hash === hash(f)));
}
// a returned file, checked whole before a word of it is kept: what a stranger wrote is text, never a command
export function readNotes(text, long = Infinity) {
  let j; try { j = JSON.parse(String(text).replace(/^\uFEFF/, '')); } catch { return { bad: ['it is cut short, or not a notes file'] }; }
  if (!j || j.odysseus !== 'notes' || !Array.isArray(j.notes)) return { bad: ['it is not a file saved from the notes page'] };
  if (j.notes.length > 500) return { bad: ['it holds more than 500 notes'] };
  const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n), bad = [];
  const notes = j.notes.map((x, i) => {
    const at = x && x.at, t = clean(x && x.text, 2000);
    if (typeof at !== 'number' || !(at >= 0)) bad.push(`note ${i + 1} has no time`); else if (at > long + 0.5) bad.push(`note ${i + 1} is at ${clock(at)}, after the end of the film (${clock(+long.toFixed(2))})`);
    if (!t) bad.push(`note ${i + 1} is empty`);
    return { id: clean(x && x.id, 60) || `${at}:${t}`, at: +(+at).toFixed(3), text: t };
  });
  if (!notes.length) bad.push('it holds no notes');
  return { bad, notes, by: clean(j.by, 60) || 'client', cut: clean(j.cut, 40), film: clean(j.film, 200) };
}

export function pageHtml(o) {
  const data = JSON.stringify({ film: o.film, cut: o.cut, fps: o.fps, title: o.title }).replace(/</g, '\\u003c'), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Notes: ${esc(o.title)}</title>
<style>
:root{color-scheme:light dark;--bg:#f4f3ef;--fg:#1b1c1e;--soft:#62656b;--line:#d5d3cb;--act:#8a3412;--on:#fff;--card:#fff}
@media(prefers-color-scheme:dark){:root{--bg:#17181a;--fg:#ececea;--soft:#a2a5ab;--line:#34363b;--act:#e08a5b;--on:#17181a;--card:#1f2124}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,sans-serif}
main{display:grid;grid-template-columns:minmax(0,3fr) minmax(290px,2fr);gap:28px;max-width:1240px;margin:0 auto;padding:24px 20px 48px}
h1{font-size:20px;margin:0;grid-column:1/-1;overflow-wrap:anywhere}video{width:100%;max-height:72vh;background:#000;display:block}
.step{display:flex;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap}#at{font-variant-numeric:tabular-nums;min-width:8ch;margin-right:auto;font-size:18px}
button{font:inherit;min-height:44px;padding:8px 14px;border:1px solid var(--line);background:var(--card);color:inherit;border-radius:4px;cursor:pointer}
button.main{background:var(--act);border-color:var(--act);color:var(--on)}button:focus-visible,input:focus-visible,textarea:focus-visible{outline:2px solid var(--act);outline-offset:2px}
button:disabled{opacity:.5;cursor:default}label{display:block;font-size:14px;color:var(--soft);margin-bottom:4px}
input,textarea{width:100%;font:inherit;color:inherit;background:var(--card);border:1px solid var(--line);border-radius:4px;padding:10px;margin-bottom:12px}textarea{min-height:88px;resize:vertical}
ol{list-style:none;margin:20px 0;padding:0;border-top:1px solid var(--line)}li{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:start;padding:10px 0;border-bottom:1px solid var(--line)}
li span{overflow-wrap:anywhere;padding-top:9px}li button{font-variant-numeric:tabular-nums}p{color:var(--soft);font-size:14px;margin:10px 0 0}
@media(max-width:820px){main{grid-template-columns:minmax(0,1fr);gap:16px;padding:16px}}
</style>
<main><h1>${esc(o.title)}</h1>
<section><video id="v" src="${esc(o.src)}" controls playsinline preload="metadata"></video>
<div class="step"><output id="at">0:00.00</output><button id="b">One frame back</button><button id="f">One frame on</button></div><p id="err" role="alert"></p></section>
<section><label for="who">Your name</label><input id="who" autocomplete="name" maxlength="60">
<label for="t">What should change here? Stop the film where you see it, then write.</label><textarea id="t" maxlength="2000"></textarea>
<button class="main" id="add">Add note at 0:00.00</button><ol id="l"></ol>
<button class="main" id="save" disabled>Save my notes</button><p id="msg" role="status">Your notes stay in this browser until you save them as a file and send that file back.</p></section></main>
<script>
const D=${data},$=i=>document.getElementById(i),v=$('v'),K='notes-'+D.cut;let N=[];
try{const s=JSON.parse(localStorage.getItem(K));if(s){N=s.N||[];$('who').value=s.who||''}}catch(e){}
const clock=s=>Math.floor(s/60)+':'+(Math.floor(s%60*100)/100).toFixed(2).padStart(5,'0');
const frame=()=>Math.floor(v.currentTime*D.fps+1e-3)/D.fps;
const keep=()=>{try{localStorage.setItem(K,JSON.stringify({N,who:$('who').value}))}catch(e){}};
const tick=()=>{const c=clock(frame());$('at').textContent=c;$('add').textContent='Add note at '+c};
const seek=s=>{v.pause();v.currentTime=Math.min(v.duration||s,Math.max(0,s))};
function show(){const l=$('l');l.textContent='';N.sort((a,b)=>a.at-b.at);for(const n of N){const li=document.createElement('li'),go=document.createElement('button'),s=document.createElement('span'),x=document.createElement('button');
go.textContent=clock(n.at);go.onclick=()=>seek(n.at+.5/D.fps);s.textContent=n.text;x.textContent='Remove';x.setAttribute('aria-label','Remove the note at '+clock(n.at));x.onclick=()=>{N=N.filter(y=>y!==n);keep();show()};li.append(go,s,x);l.append(li)}
$('save').disabled=!N.length;$('save').textContent=N.length?'Save my '+N.length+(N.length===1?' note':' notes'):'Save my notes'}
$('b').onclick=()=>seek(frame()-.5/D.fps);$('f').onclick=()=>seek(frame()+1.5/D.fps);
$('add').onclick=()=>{const t=$('t').value.trim();if(!t){$('t').focus();$('msg').textContent='Write the note first.';return}
N.push({id:Date.now().toString(36)+Math.random().toString(36).slice(2,8),at:+frame().toFixed(3),text:t});$('t').value='';$('msg').textContent='Added.';keep();show()};
$('who').oninput=keep;['timeupdate','seeked','loadedmetadata'].forEach(e=>v.addEventListener(e,tick));
v.addEventListener('error',()=>{$('err').textContent='The film did not open. Keep '+D.film+' in the same place it was sent in, beside this page.'});
$('save').onclick=()=>{const who=$('who').value.trim();if(!who){$('who').focus();$('msg').textContent='Add your name first, so they know whose notes these are.';return}
const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({odysseus:'notes',film:D.film,cut:D.cut,by:who,notes:N},null,1)],{type:'application/json'}));
a.download='notes-'+(who.toLowerCase().replace(/[^a-z0-9]+/g,'-')||'client')+'.json';a.click();$('msg').textContent='Saved as '+a.download+' in your downloads. Send that file back.'};
show();tick();
</script></html>
`;
}

const MAIN = !!process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b); } catch { return path.resolve(a) === b; } })(process.argv[1], fileURLToPath(import.meta.url));
if (MAIN) {
  const argv = process.argv.slice(2), o = {}, pos = [];
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i] === '--send' || argv[i] === '--all' || argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
  const word = k => o[k] && o[k] !== true ? String(o[k]).trim() : '', out = (s, code = 0) => { (code === 1 ? console.error : console.log)(s); process.exit(code); };
  if (pos[0] === 'test') {
    const ok = (c, t) => { if (!c) { console.error('FAIL ' + t); process.exit(1); } };
    ok(timeOf('0:42 too fast') === 42 && timeOf('0:42.5 x') === 42.5 && timeOf('1:02:05 x') === 3725 && timeOf('42s x') === 42 && timeOf('the music is loud') === null, 'reads times');
    ok(open({ notes: [{ done: '2026-12-07' }, {}] }).length === 1, 'counts open notes');
    ok(clock(42.5) === '0:42.5' && clock(42) === '0:42' && clock(null) === '--:--', 'writes times');
    const J = x => JSON.stringify({ odysseus: 'notes', by: 'Dana', cut: 'c', notes: [{ id: 'a', at: 2, text: 'x' }], ...x });
    ok(!readNotes(J(), 5).bad.length && readNotes(J({ notes: [{ at: 9, text: 'x' }] }), 5).bad.length === 1 && readNotes(J({ notes: [{ at: '2', text: 'x' }] }), 5).bad.length === 1 && readNotes(J({ notes: [] })).bad.length === 1 && readNotes('{').bad.length === 1 && readNotes('null').bad.length === 1, 'a returned file is checked whole');
    ok(readNotes(J({ notes: [{ at: 1, text: 'a\n\u0007b' }] })).notes[0].text === 'a b', 'control marks are taken out');
    ok(waits({ request: true }) === 'needs a price' && /waits for the maker/.test(waits({ request: true, price: { amount: 5, unit: 'credits' } })) && waits({ request: true, price: { amount: 0, unit: 'credits' } }) === 'free' && waits({}) === '', 'what a change still waits for');
    ok(!/<script>alert/.test(pageHtml({ title: '</script><script>alert(1)</script>', film: 'a', src: 'a"b', cut: 'x', fps: 24 })), 'a title stays text');
    console.log('notes self-test: ok'); process.exit(0);
  }
  const d = pos[0], f = d && path.join(d, 'project.json'), act = pos[1];
  if (!f || !fs.existsSync(f)) out('node scripts/notes.mjs <project folder> [add "0:42 note" | done N | page | take | price N <amount> | yes N | drop N | --all]', 1);
  const p = JSON.parse(fs.readFileSync(f, 'utf8')), save = () => fs.writeFileSync(f, JSON.stringify(p, null, 2) + '\n'), today = new Date().toISOString().slice(0, 10);
  const next = () => Math.max(0, ...(p.notes || []).map(n => n.n || 0)) + 1, one = () => (p.notes || []).find(n => n.n === +pos[2]) || out(`No note ${pos[2]}.`, 1);
  const newest = () => ['out', 'edit'].flatMap(s => { const x = path.join(d, s); return fs.existsSync(x) ? fs.readdirSync(x).filter(n => /\.(mp4|webm|mov)$/i.test(n)).map(n => path.join(x, n)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs).slice(0, 1) : []; })[0];
  const probe = film => { const q = spawnSync(process.env.ODYSSEUS_FFPROBE || 'ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate:format=duration', '-of', 'json', film], { encoding: 'utf8' }); try { const j = JSON.parse(q.stdout), [a, b] = j.streams[0].r_frame_rate.split('/').map(Number); return +j.format.duration > 0 && a > 0 ? { secs: +j.format.duration, fps: a / (b || 1) } : null; } catch { return null; } };
  const read = (file, what) => { p.notesTaken = [...(p.notesTaken || []), { file: path.basename(file), hash: hash(file), date: today, what }]; };
  if (act === 'add') {
    const text = pos.slice(2).join(' ').trim(); if (!text) out('Say the note: add "0:42 the map moves too fast"', 1);
    const n = next(), by = word('by') || 'maker'; p.notes = [...(p.notes || []), { n, at: timeOf(text), note: text, by, date: today, ...(/client|customer/i.test(by) ? { request: true } : {}) }]; save();
    out(`Note ${n} added${timeOf(text) === null ? ' (no time given: ask where in the film, if it is about one moment)' : ' at ' + clock(timeOf(text))}. ${open(p).length} open.`);
  }
  if (act === 'done') {
    const x = one(); if (x.request && !x.price) out(`Note ${x.n} is a client's change with no price yet: notes.mjs ${d} price ${x.n} <amount, 0 when free>.`, 1);
    if (x.request && x.price.amount > 0 && !x.yes) out(`Note ${x.n} costs ${x.price.amount} ${x.price.unit} and the maker has not said yes: ask them, then notes.mjs ${d} yes ${x.n} --said "their words".`, 1);
    x.done = today; if (word('how')) x.how = word('how'); save(); out(`Note ${x.n} done. ${open(p).length} open.`);
  }
  if (act === 'price') {
    const x = one(), a = pos[3] === undefined ? NaN : +String(pos[3]).replace(/[,$£€]/g, ''), unit = word('unit') || 'credits'; if (!(a >= 0)) out(`Say what it costs: notes.mjs ${d} price ${x.n} 140 --unit credits (0 when it is free).`, 1);
    x.price = { amount: a, unit }; delete x.yes; save();
    const spent = (p.spend || []).filter(s => s.unit === unit).reduce((s, y) => s + y.amount, 0), waiting = open(p).filter(n => n.price && n.price.unit === unit).reduce((s, n) => s + n.price.amount, 0), cap = (p.caps || {})[unit];
    out(a ? `Note ${x.n}: ${a} ${unit}. Tell the maker: the open changes come to ${waiting} ${unit}, ${spent} spent so far${cap === undefined ? ', no cap set' : spent + waiting > cap ? `, OVER THE CAP of ${cap}` : `, cap ${cap}`}. Their yes: notes.mjs ${d} yes ${x.n} --said "their words"; a no: drop ${x.n} --said "...".` : `Note ${x.n}: free.`);
  }
  if (act === 'yes' || act === 'drop') {
    const x = one(); if (!word('said')) out(`In the maker's own words: notes.mjs ${d} ${act} ${x.n} --said "..."`, 1);
    if (act === 'yes' && !x.price) out(`Note ${x.n} has no price yet, so there is nothing to say yes to: price ${x.n} <amount>.`, 1);
    if (act === 'yes') x.yes = { said: word('said'), date: today }; else { x.done = today; x.declined = word('said'); }
    save(); out(act === 'yes' ? `Note ${x.n}: yes to ${x.price.amount} ${x.price.unit}. Still run spend.mjs --check before the paid call.` : `Note ${x.n} declined. Tell whoever wrote it. ${open(p).length} open.`);
  }
  if (act === 'page') {
    const film = pos[2] || newest(); if (!film || !fs.existsSync(film)) out('No notes page yet: no film in out/ or edit/ (or name the file).', 1);
    const q = probe(film); if (!q) out(`No notes page: ffprobe could not read ${film}, so the frame of a note would be a guess (node scripts/doctor.mjs says if ffmpeg is installed).`, 1);
    const stem = path.parse(film).name, dir = path.join(d, 'review'), base = { title: p.title || stem, film: path.basename(film), cut: cutId(film), fps: q.fps }, link = s => s.split(path.sep).map(x => x === '..' ? x : encodeURIComponent(x)).join('/');
    fs.mkdirSync(path.join(dir, 'back'), { recursive: true }); const page = path.join(dir, stem + '.html'), html = pageHtml({ ...base, src: link(path.relative(dir, film)) });
    if (!fs.existsSync(page) || fs.readFileSync(page, 'utf8') !== html) fs.writeFileSync(page, html);
    if (!o.send) out(`Notes page: ${page} (open it in a browser). A file that comes back goes in ${path.join(dir, 'back')}, then: notes.mjs ${d} take`);
    const box = path.join(dir, 'send-' + stem); fs.mkdirSync(box, { recursive: true }); fs.copyFileSync(film, path.join(box, path.basename(film))); fs.writeFileSync(path.join(box, 'index.html'), pageHtml({ ...base, src: link(path.basename(film)) }));
    out(`Ready to send: ${box} (the page and the film together). You send it, the way you like; nothing was uploaded. Their file goes in ${path.join(dir, 'back')}, then: notes.mjs ${d} take`);
  }
  if (act === 'ignore') {
    const x = pos[2]; if (!x || !fs.existsSync(x)) out('Which file? ignore <file> --because "why"', 1); if (!word('because')) out('Say why: --because "not notes"', 1);
    read(x, 'put aside: ' + word('because')); save(); out(`Put aside: ${path.basename(x)} (${word('because')}).`);
  }
  if (act === 'take') {
    const L = pos[2] ? [pos[2]] : unread(d), film = newest(), q = film && probe(film), now = film && cutId(film), say = []; let bad = 0;
    if (!L.length) out(`Nothing new in ${path.join(d, 'review', 'back')}.`);
    for (const x of L) {
      if (!fs.existsSync(x)) out('No file ' + x, 1);
      const text = fs.readFileSync(x, 'utf8'); let r = readNotes(text); const same = !!r.cut && r.cut === now; if (same && q) r = readNotes(text, q.secs); // a note is held to the length of the film it was made on
      if (r.bad.length) { bad++; say.push(`REFUSED ${path.basename(x)}, nothing of it was taken: ${r.bad.join('; ')}. Ask for the file again, or put it aside: notes.mjs ${d} ignore "${x}" --because "why".`); continue; }
      const have = new Set((p.notes || []).filter(n => n.id).map(n => n.by + '\t' + n.id)), fresh = r.notes.filter(n => !have.has(r.by + '\t' + n.id)), mine = /^(the )?maker$/i.test(r.by);
      p.notes = p.notes || []; for (const n of fresh) p.notes.push({ n: next(), at: n.at, note: n.text, by: r.by, date: today, id: n.id, ...(mine ? {} : { request: true }), ...(same ? {} : { otherCut: true }) });
      if (!(p.notesTaken || []).some(t => t.hash === hash(x))) read(x, `${fresh.length} notes from ${r.by}`);
      say.push(`${path.basename(x)}: ${fresh.length} note${fresh.length === 1 ? '' : 's'} from ${r.by}${fresh.length < r.notes.length ? `, ${r.notes.length - fresh.length} already here` : ''}.${same || !fresh.length ? '' : ` They were made on another version of the film (${r.film || 'no name'}), so check each time against the picture.`}`);
    }
    save(); const priced = open(p).filter(n => waits(n) === 'needs a price');
    out([...say, '', ...open(p).map(line), ...(priced.length ? ['', `Give each client change a price before it is made (${priced.map(n => n.n).join(', ')}): notes.mjs ${d} price <number> <amount, 0 when free>.`] : [])].join('\n'), bad ? 2 : 0);
  }
  if (act) out(`Unknown: ${act}. Use add, done, page, take, price, yes, drop or ignore.`, 1);
  const L = (o.all ? p.notes || [] : open(p)).slice().sort((a, b) => (a.at ?? 1e9) - (b.at ?? 1e9));
  console.log(L.length ? L.map(line).join('\n') + (o.all ? '' : `\n\nFix each, then: notes.mjs ${d} done <number> --how "what changed". The next stop waits for all of them.`) : 'No open notes.');
}
