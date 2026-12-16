#!/usr/bin/env node
// Archive and reuse: pack a finished video, keep its reusable parts in a library, and turn it into the next videos. See guides/archive.md.
//   node scripts/archive.mjs --pack <project folder>                         archive.json: files, sizes, checksums, picks, results, licences; lists heavy files (deletes nothing)
//   node scripts/archive.mjs --backup <project folder> --to <second drive folder | rclone remote:path>   copies it off this drive and checks every file
//   node scripts/archive.mjs --keep <file> --as character --name "Mara" [project folder] [--library <dir>]
//   node scripts/archive.mjs --tidy <project folder> [--old <folder>] [--store yes|<file,file>] [--free yes] [--delete "<the size it said>"]
//        when the video is done: every file sorted into keep, reusable and temp, with sizes and what can be freed. A dry run unless told:
//        --store keeps reusable parts in the library (with their licence row); --free yes --old <folder> MOVES the temp files there, only
//        after a checked backup (--backup) newer than them; a real delete needs --free yes and --delete naming the size it showed. Never
//        touches the library, models, links, or anything outside the project. Writes tidy.json, the record of what was done.
//   node scripts/archive.mjs --library [<dir>] [--find <word>]
//   node scripts/archive.mjs --next <project folder>
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
const KINDS = ['character', 'voice', 'music', 'sound', 'title', 'template', 'look', 'footage', 'prompt', 'other'];
const walk = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name.startsWith('.') || e.name === 'node_modules' ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : [];
const mb = n => (n / 1048576).toFixed(1) + ' MB';
const hash = f => { const h = crypto.createHash('sha256'), fd = fs.openSync(f, 'r'), b = Buffer.alloc(1 << 20); let n; while ((n = fs.readSync(fd, b, 0, b.length, null))) h.update(b.subarray(0, n)); fs.closeSync(fd); return h.digest('hex').slice(0, 16); };
const project = d => { const f = path.join(d, 'project.json'); if (!fs.existsSync(f)) { console.error(`No project.json in ${d}.`); process.exit(1); } return JSON.parse(fs.readFileSync(f, 'utf8')); };
const libOf = d => path.resolve(o.library && o.library !== true ? o.library : path.join(d ? path.dirname(path.resolve(d)) : '.', '_library'));
const licenceFor = (d, name) => { const f = path.join(d, 'rights.md'); if (!fs.existsSync(f)) return ''; const r = fs.readFileSync(f, 'utf8').split(/\r?\n/).find(l => /^\|/.test(l) && l.toLowerCase().includes(path.basename(name).toLowerCase())); return r ? r.split('|').slice(1, -1).map(c => c.trim()).slice(2, 5).join(' | ') : ''; };

const inside = (dir, f) => { const r = path.relative(path.resolve(dir), path.resolve(f)); return !!r && !r.startsWith('..') && !path.isAbsolute(r); };
/* a reusable part into the library with its licence row (shared by --keep and --tidy) */
function keepPart(src, d, kind, name) {
  const lib = libOf(d), dest = path.join(lib, kind, path.basename(src)), idx = path.join(lib, 'library.json');
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (fs.statSync(src).isDirectory()) fs.cpSync(src, dest, { recursive: true }); else fs.copyFileSync(src, dest);
  const L = fs.existsSync(idx) ? JSON.parse(fs.readFileSync(idx, 'utf8')) : [];
  const e = { name, kind, file: path.relative(lib, dest).replace(/\\/g, '/'), from: d ? project(d).title : '', licence: d ? licenceFor(d, src) : '', added: new Date().toISOString().slice(0, 10) };
  fs.writeFileSync(idx, JSON.stringify([...L.filter(x => x.file !== e.file), e], null, 1) + '\n'); return e;
}
/* keep, reusable, temp or never: by where a file sits and what it is. Anything not recognised is kept. */
const MODEL = /\.(safetensors|ckpt|gguf|onnx|pt|pth|bin|pb|tflite|engine)$/i;
export function tidyGroup(rel, picked = new Set()) {
  const f = rel.replace(/\\/g, '/').toLowerCase(), base = f.split('/').pop(), dirs = f.split('/').slice(0, -1);
  const under = (...n) => dirs.some(x => n.includes(x));
  if (MODEL.test(f) || under('models', 'checkpoints', 'loras', '_library', 'library')) return { group: 'never', why: 'models and the library are never touched' };
  if (f.startsWith('out/') || ['project.json', 'rights.md', 'facts.md', 'script.txt', 'archive.json', 'tidy.json', 'voices.json'].includes(base) && dirs.length === 0 || under('sources', 'source', 'scripts') || /\.(mjs|js|py|ts|md|txt|srt|vtt|json)$/.test(base) && !under('cache', 'tmp', 'temp', 'frames')) return { group: 'keep' };
  if (picked.has(f)) return { group: 'keep', why: 'a pick' };
  if (under('frames', 'render', 'renders', 'cache', '.cache', '__pycache__', 'tmp', 'temp', 'proxies', 'proxy', 'intermediate', 'scratch') || /\.(tmp|part|partial|log)$/.test(base) || /(\.raw\.|_tmp\.|\.tmp\.|proxy|-intermediate)/.test(base)) return { group: 'temp', why: under('frames', 'render', 'renders') ? 'render frames' : under('proxies', 'proxy') || /proxy/.test(base) ? 'proxy' : 'cache or intermediate' };
  if (under('takes', 'tries', 'rejects', 'failed', 'unused') || /(^|[_-])(take|try|fail|reject)[_-]?\d+/.test(base)) return { group: 'temp', why: 'a take not picked' };
  const kind = under('characters', 'character', 'cast', 'rigs', 'rig') ? 'character' : under('voice', 'voices') || /\.(wav|mp3|flac)$/.test(base) && under('styles') ? 'voice' : under('music', 'cues', 'score') ? 'music' : under('sound', 'sfx', 'foley', 'layers') ? 'sound' : under('looks', 'look', 'luts', 'lut', 'grade') || /\.(cube|3dl|lut)$/.test(base) ? 'look' : under('templates', 'template') ? 'template' : under('titles', 'title', 'cards') ? 'title' : /\.blend$/.test(base) || under('sets', 'set', 'world', 'blender') ? 'template' : '';
  if (kind) return { group: 'reusable', kind };
  return { group: 'keep', why: 'not recognised, so kept' };
}
function tidySort(d) {
  const p = project(d), picked = new Set(Object.values(p.picks || {}).flat().filter(x => typeof x === 'string').map(x => x.replace(/\\/g, '/').toLowerCase())), rows = [];
  const go = dir => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name), rel = path.relative(d, f).replace(/\\/g, '/');
    if (e.isSymbolicLink()) { rows.push({ file: rel, bytes: 0, group: 'never', why: 'a link: never followed' }); continue; }
    if (e.isDirectory()) { if (e.name === 'node_modules' || e.name === '.git') continue; if (tidyGroup(rel + '/x').group === 'never' && /^(models|checkpoints|loras|_library|library)$/i.test(e.name)) { rows.push({ file: rel + '/', bytes: 0, group: 'never', why: 'models and the library are never touched' }); continue; } go(f); continue; }
    const st = fs.statSync(f); rows.push({ file: rel, bytes: st.size, mtime: st.mtimeMs, ...tidyGroup(rel, picked) }); } };
  go(d); return rows;
}

if (o.pack) {
  const d = path.resolve(o.pack === true ? '.' : o.pack), p = project(d);
  const fl = walk(d).filter(f => path.basename(f) !== 'archive.json').map(f => ({ file: path.relative(d, f).replace(/\\/g, '/'), bytes: fs.statSync(f).size }));
  for (const f of fl) f.sha256 = hash(path.join(d, f.file));
  const total = fl.reduce((a, f) => a + f.bytes, 0), out = fl.filter(f => f.file.startsWith('out/'));
  const warn = [];
  if (!out.length) warn.push('no final export in out/');
  if (!fs.existsSync(path.join(d, 'rights.md'))) warn.push('no rights.md: the proof for a claim next year (rights.mjs --sheet)');
  if (!(p.results || []).length) warn.push('no results logged yet (project.mjs log), so the second brain cannot learn from this video');
  const a = { title: p.title, packed: new Date().toISOString().slice(0, 10), picks: p.picks || {}, results: p.results || [], total_bytes: total, files: fl };
  fs.writeFileSync(path.join(d, 'archive.json'), JSON.stringify(a, null, 1) + '\n');
  console.log(`wrote ${path.join(d, 'archive.json')}: ${fl.length} files, ${mb(total)}, ${out.length} in out/`);
  const heavy = fl.filter(f => !f.file.startsWith('out/')).sort((x, y) => y.bytes - x.bytes).slice(0, 8).filter(f => f.bytes > 20 * 1048576);
  if (heavy.length) console.log('Heaviest working files (keep on a backup drive or delete the failed tries; nothing was deleted):\n' + heavy.map(f => `  ${mb(f.bytes).padStart(9)}  ${f.file}`).join('\n'));
  for (const w of warn) console.log('  NOTE ' + w);
  console.log(`Back up the folder now, before deleting anything: node scripts/archive.mjs --backup ${d} --to <a second drive or an rclone remote>`);
} else if (o.backup) {
  // a copy on another drive or in the cloud, checked file by file; heavy files may be deleted only after this passes
  const d = path.resolve(o.backup === true ? '.' : o.backup), p = project(d), to = o.to && o.to !== true ? String(o.to) : '';
  if (!to) { console.error('Where to? --to E:/backups (another drive) or --to remote:videos (rclone)'); process.exit(1); }
  const remote = /^[^\/:]{2,}:/.test(to), dest = remote ? to.replace(/\/?$/, '') + '/' + path.basename(d) : path.join(path.resolve(to), path.basename(d));
  if (!remote && path.parse(path.resolve(to)).root.toLowerCase() === path.parse(d).root.toLowerCase()) console.log('Note: that is the same drive as the project. A dead disk loses both; use another drive or a cloud remote.');
  let bad = [];
  if (remote) { const { spawnSync } = await import('node:child_process'), c = spawnSync('rclone', ['copy', d, dest], { stdio: 'inherit' }), k = spawnSync('rclone', ['check', d, dest], { encoding: 'utf8' }); if (c.status || k.status) bad = ['rclone reported differences: ' + (k.stderr || '').split('\n').slice(-3).join(' ')]; }
  else { fs.cpSync(d, dest, { recursive: true }); bad = walk(d).map(f => path.relative(d, f)).filter(f => !fs.existsSync(path.join(dest, f)) || hash(path.join(d, f)) !== hash(path.join(dest, f))); }
  if (bad.length) { console.log(`Backup NOT complete, ${bad.length} file(s) differ: ${bad.slice(0, 5).join(', ')}. Delete nothing; run it again.`); process.exit(2); }
  p.backups = [...(p.backups || []), { to: dest, date: new Date().toISOString().slice(0, 10), at: Date.now() }]; fs.writeFileSync(path.join(d, 'project.json'), JSON.stringify(p, null, 2) + '\n');
  console.log(`Backed up and checked: ${dest}. Heavy working files may now be deleted, with the maker's yes.`);
} else if (o.keep) {
  const src = path.resolve(o.keep), d = pos[0] ? path.resolve(pos[0]) : null, kind = String(o.as || 'other').toLowerCase();
  if (!fs.existsSync(src)) { console.error(`No ${o.keep}.`); process.exit(1); }
  if (!KINDS.includes(kind)) { console.error('--as ' + KINDS.join('|')); process.exit(1); }
  const e = keepPart(src, d, kind, o.name && o.name !== true ? String(o.name) : path.basename(src)), lib = libOf(d);
  console.log(`kept ${e.name} as ${kind} in ${lib}${e.licence ? ` (licence: ${e.licence})` : d ? ' (no row in rights.md: add one so it keeps its proof)' : ''}`);
} else if (o.library) {
  const lib = path.resolve(o.library === true ? '_library' : o.library), idx = path.join(lib, 'library.json');
  if (!fs.existsSync(idx)) { console.log(`No library at ${lib} yet. Add a part: archive.mjs --keep <file> --as character <project folder>`); process.exit(0); }
  const want = o.find && o.find !== true ? String(o.find).toLowerCase() : '', L = JSON.parse(fs.readFileSync(idx, 'utf8')).filter(e => !want || JSON.stringify(e).toLowerCase().includes(want));
  if (want && !L.length) console.log(`Nothing in the library matches "${o.find}": make it new, then keep it (--keep or --tidy).`);
  for (const k of KINDS) { const x = L.filter(e => e.kind === k); if (x.length) console.log(`${k} (${x.length})\n` + x.map(e => `  ${e.name}  ${e.file}${e.from ? '  from ' + e.from : ''}${e.licence ? '  [' + e.licence + ']' : ''}`).join('\n')); }
} else if (o.tidy) {
  const d = path.resolve(o.tidy === true ? '.' : o.tidy), p = project(d), real = fs.realpathSync(d), lib = libOf(d), rows = tidySort(d);
  const g = k => rows.filter(r => r.group === k), size = a => a.reduce((n, r) => n + r.bytes, 0), temp = g('temp'), reuse = g('reusable'), free = size(temp);
  console.log(`Tidy "${p.title || path.basename(d)}": ${rows.length} files, ${mb(size(rows))}.`);
  for (const [k, what] of [['keep', 'stays: finals, the project file, script, rights, facts, sources, notes, and anything not recognised'], ['reusable', 'worth keeping for the next videos: offer to store each in the library'], ['temp', 'made to get here, not needed again: offer to free the space']]) {
    const x = g(k); console.log(`\n${k.toUpperCase()} (${x.length} files, ${mb(size(x))}): ${what}`); for (const r of x.slice(0, k === 'keep' ? 8 : 40)) console.log(`  ${mb(r.bytes).padStart(9)}  ${r.file}${r.why ? '  (' + r.why + ')' : ''}`); if (x.length > (k === 'keep' ? 8 : 40)) console.log(`  ... and ${x.length - (k === 'keep' ? 8 : 40)} more`); }
  const left = g('never'); if (left.length) console.log(`\nNEVER TOUCHED (${left.length}): models, links and the library, whatever this says.`);
  console.log(`\nTo free: ${mb(free)} in ${temp.length} temp files.`);
  const rec = { date: new Date().toISOString().slice(0, 10), kept: g('keep').map(r => r.file), stored: [], moved: null, deleted: [] }; let did = false;
  // 2. reusable parts into the library, with their licence row, so the next video finds them
  if (o.store && o.store !== true) {
    const pick = o.store === 'yes' ? reuse : String(o.store).split(',').map(x => x.trim().replace(/\\/g, '/')).map(x => reuse.find(r => r.file === x) || (() => { console.error(`${x} is not on the reusable list`); process.exit(1); })());
    for (const r of pick) { const e = keepPart(path.join(d, r.file), d, r.kind, path.basename(r.file)); rec.stored.push({ file: r.file, kind: r.kind, library: path.join(lib, e.file), licence: e.licence || 'NONE: add a row to rights.md' }); console.log(`stored ${r.file} as ${r.kind}${e.licence ? '' : ' (no licence row in rights.md: add one)'}`); }
    did = true;
  }
  // 3. temp files: moved (the user's rule), deleted only on a second yes that names the size; never without a checked backup newer than them
  if (o.free) {
    if (o.free !== 'yes') { console.error('--free yes, after the maker said yes to the list above'); process.exit(1); }
    if (!temp.length) console.log('Nothing to free.');
    else {
      const b = (p.backups || []).at(-1), newest = Math.max(...temp.map(r => r.mtime));
      if (!b) { console.log(`Not freed: no checked backup yet. First: node scripts/archive.mjs --backup ${d} --to <another drive or remote>`); process.exit(2); }
      if (!b.at || b.at < newest) { console.log(`Not freed: the last checked backup (${b.date}) is older than some temp files. Back up again first (--backup).`); process.exit(2); }
      const del = o.delete && o.delete !== true ? String(o.delete).trim() : '';
      if (del) {
        if (del !== mb(free)) { console.log(`Not deleted: --delete must name the size shown, "${mb(free)}", as the maker's second yes. Nothing changed.`); process.exit(2); }
        for (const r of temp) { const f = path.join(d, r.file); if (!inside(real, f)) continue; fs.unlinkSync(f); rec.deleted.push(r.file); }
        console.log(`Deleted ${rec.deleted.length} temp files, ${mb(free)} freed (the backup at ${b.to} still has them).`);
      } else {
        if (!o.old || o.old === true) { console.log(`Where should they go? --old <folder> (the maker names it; they are moved, not deleted). ${mb(free)} would move.`); process.exit(2); }
        const old = path.resolve(String(o.old)), to = path.join(old, path.basename(d) + '-' + rec.date);
        if (inside(real, old) || inside(lib, old) || path.resolve(old) === real) { console.log('Not moved: the Old folder must be outside the project and the library.'); process.exit(2); }
        for (const r of temp) { const f = path.join(d, r.file); if (!inside(real, f)) continue; const t = path.join(to, r.file); fs.mkdirSync(path.dirname(t), { recursive: true }); try { fs.renameSync(f, t) } catch { fs.copyFileSync(f, t); if (fs.statSync(t).size !== r.bytes) throw Error(`${r.file} did not copy whole; it was left in place`); fs.unlinkSync(f) } }
        rec.moved = { to, files: temp.map(r => r.file), bytes: free };
        console.log(`Moved ${temp.length} temp files (${mb(free)}) to ${to}. Nothing was deleted; to really free the space later: --free yes --delete "${mb(free)}".`);
      }
      rec.freed_bytes = free; did = true;
    }
  }
  if (!did) { console.log(`\nDry run: nothing stored, moved or deleted. Ask the maker, then: --store yes (or a list), and once --backup has passed, --free yes --old <folder>.`); process.exit(0); }
  const tf = path.join(d, 'tidy.json'), all = fs.existsSync(tf) ? JSON.parse(fs.readFileSync(tf, 'utf8')) : []; fs.writeFileSync(tf, JSON.stringify([...all, rec], null, 1) + '\n');
  console.log(`Recorded in ${tf}.`);
} else if (o.next) {
  const d = path.resolve(o.next === true ? '.' : o.next), p = project(d), t = p.title || 'this video';
  const r = (p.results || []).slice(-1)[0];
  console.log(`After "${t}"${r ? ` (${r.views ?? '?'} views, retention ${r.retention ?? '?'}%)` : ''}:
  - Part 2: the question the comments asked most about ${t}
  - The opposite: if it showed why something works, why something fails
  - The same format, a new topic: the next idea in ideas.txt, made the same way
  - The deeper cut: the strongest moment of ${t} as a whole video
  - A series: 3 to 5 videos with the same opening, look and promise
  - Other shapes: ${/short|tiktok|reel/.test(p.for || '') ? 'a long video built from this and the next Shorts' : 'Shorts cut from it (promote.mjs --cuts)'}
  - Other languages: dub or subtitle it where your analytics show viewers
Write the best one into ideas.txt and start again: project.mjs new "<title>"`);
} else {
  console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n'));
}
