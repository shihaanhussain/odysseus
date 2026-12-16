#!/usr/bin/env node
// Archive and reuse: pack a finished video, keep its reusable parts in a library, and turn it into the next videos. See guides/archive.md.
//   node scripts/archive.mjs --pack <project folder>                         archive.json: files, sizes, checksums, picks, results, licences; lists heavy files (deletes nothing)
//   node scripts/archive.mjs --backup <project folder> --to <second drive folder | rclone remote:path>   copies it off this drive and checks every file
//   node scripts/archive.mjs --keep <file> --as character --name "Mara" [project folder] [--library <dir>]
//   node scripts/archive.mjs --tidy <project folder>          when the video is done: every file sorted (never, keep, reusable, paid takes, temp) with
//        sizes, the total to free, and a batch code for this exact list. Changes nothing. Then, with the maker's yes in this chat for this batch:
//        --store yes|<file,file>            reusable parts into the library, with their licence row, where they came from and a licence tag
//        --free yes --batch <code> --old <folder>     temp files MOVED to the maker's Old folder, only when a checked backup holds every one
//        --free yes --batch <code> --delete "<size>"  a real delete: the second yes, naming the size it showed; checksums checked first
//        --paid-takes yes                   also frees unchosen takes from paid tools (kept by default: they cost money to make again)
//        Never touches finals, project files, scripts, rights, facts, sources, the library, models, the maker's footage, links, or anything
//        outside the project. Every move or delete goes into tidy.json; guides/archive.md "Temp files and deleting" has the rules.
//   node scripts/archive.mjs --untidy <project folder> [--batch <code>]   the moved files of the last (or that) batch back from Old
//   node scripts/archive.mjs --library [<dir>] [--find <word>] [--copyright-free yes]   --copyright-free leaves out NC, copyrighted and unknown parts
//   node scripts/archive.mjs --next <project folder>
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { human, sortProject, batchCode, storePart, backupHolds, oldFolderProblem, moveBatch, deleteBatch, record, untidy, licenceTag } from './tidylib.mjs';

const argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
const KINDS = ['character', 'voice', 'music', 'sound', 'title', 'template', 'look', 'footage', 'prompt', 'other'];
const walkAll = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === '.git' || e.name === 'node_modules' || e.isSymbolicLink() ? [] : e.isDirectory() ? walkAll(path.join(d, e.name)) : e.isFile() ? [path.join(d, e.name)] : []) : [];
const walk = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name.startsWith('.') || e.name === 'node_modules' ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : [];
const mb = n => (n / 1048576).toFixed(1) + ' MB';
const hash = f => { const h = crypto.createHash('sha256'), fd = fs.openSync(f, 'r'), b = Buffer.alloc(1 << 20); let n; while ((n = fs.readSync(fd, b, 0, b.length, null))) h.update(b.subarray(0, n)); fs.closeSync(fd); return h.digest('hex').slice(0, 16); };
const project = d => { const f = path.join(d, 'project.json'); if (!fs.existsSync(f)) { console.error(`No project.json in ${d}.`); process.exit(1); } return JSON.parse(fs.readFileSync(f, 'utf8')); };
const libOf = d => path.resolve(o.library && o.library !== true ? o.library : path.join(d ? path.dirname(path.resolve(d)) : '.', '_library'));
const licenceFor = (d, name) => { const f = path.join(d, 'rights.md'); if (!fs.existsSync(f)) return ''; const r = fs.readFileSync(f, 'utf8').split(/\r?\n/).find(l => /^\|/.test(l) && l.toLowerCase().includes(path.basename(name).toLowerCase())); return r ? r.split('|').slice(1, -1).map(c => c.trim()).slice(2, 5).join(' | ') : ''; };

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
  const d = fs.realpathSync.native(path.resolve(o.backup === true ? '.' : o.backup)), p = project(d), to = o.to && o.to !== true ? String(o.to) : '';
  if (!to) { console.error('Where to? --to E:/backups (another drive) or --to remote:videos (rclone)'); process.exit(1); }
  const remote = /^[^\/:]{2,}:/.test(to), dest = remote ? to.replace(/\/?$/, '') + '/' + path.basename(d) : path.join(path.resolve(to), path.basename(d));
  if (!remote && path.parse(path.resolve(to)).root.toLowerCase() === path.parse(d).root.toLowerCase()) console.log('Note: that is the same drive as the project. A dead disk loses both; use another drive or a cloud remote.');
  let bad = [];
  if (remote) { const { spawnSync } = await import('node:child_process'), c = spawnSync('rclone', ['copy', d, dest], { stdio: 'inherit' }), k = spawnSync('rclone', ['check', d, dest], { encoding: 'utf8' }); if (c.status || k.status) bad = ['rclone reported differences: ' + (k.stderr || '').split('\n').slice(-3).join(' ')]; }
  else { fs.cpSync(d, dest, { recursive: true }); bad = walkAll(d).map(f => path.relative(d, f)).filter(f => !fs.existsSync(path.join(dest, f)) || hash(path.join(d, f)) !== hash(path.join(dest, f))); }
  if (bad.length) { console.log(`Backup NOT complete, ${bad.length} file(s) differ: ${bad.slice(0, 5).join(', ')}. Delete nothing; run it again.`); process.exit(2); }
  p.backups = [...(p.backups || []), { to: dest, date: new Date().toISOString().slice(0, 10), at: Date.now() }]; fs.writeFileSync(path.join(d, 'project.json'), JSON.stringify(p, null, 2) + '\n');
  // what this backup holds, file by file: a tidy frees only files listed here with the same size and checksum
  const files = {}; for (const f of walkAll(d)) { const k = path.relative(d, f).replace(/\\/g, '/'); if (k !== 'backup-manifest.json') files[k] = { bytes: fs.statSync(f).size, sha: hash(f) }; }
  fs.writeFileSync(path.join(d, 'backup-manifest.json'), JSON.stringify({ to: dest, remote, date: new Date().toISOString(), same_drive: !remote && path.parse(path.resolve(to)).root.toLowerCase() === path.parse(d).root.toLowerCase(), files }) + '\n');
  console.log(`Backed up and checked: ${dest}. Heavy working files may now be deleted, with the maker's yes.`);
} else if (o.keep) {
  const src = path.resolve(o.keep), d = pos[0] ? path.resolve(pos[0]) : null, kind = String(o.as || 'other').toLowerCase();
  if (!fs.existsSync(src)) { console.error(`No ${o.keep}.`); process.exit(1); }
  if (!KINDS.includes(kind)) { console.error('--as ' + KINDS.join('|')); process.exit(1); }
  const lib = libOf(d), e = storePart(src, d, kind, lib, { name: o.name && o.name !== true ? String(o.name) : path.basename(src), from: d ? project(d).title : '', licence: d ? licenceFor(d, src) : '' });
  console.log(`kept ${e.name} as ${kind} in ${lib}${e.licence ? ` (licence: ${e.licence}, ${e.tag})` : d ? ' (no row in rights.md: add one so it keeps its proof)' : ''}`);
} else if (o.library) {
  const lib = path.resolve(o.library === true ? '_library' : o.library), idx = path.join(lib, 'library.json');
  if (!fs.existsSync(idx)) { console.log(`No library at ${lib} yet. Add a part: archive.mjs --keep <file> --as character <project folder>`); process.exit(0); }
  const want = o.find && o.find !== true ? String(o.find).toLowerCase() : '', L = JSON.parse(fs.readFileSync(idx, 'utf8')).filter(e => !want || JSON.stringify(e).toLowerCase().includes(want)).filter(e => o['copyright-free'] !== 'yes' || (e.tag || licenceTag(e.licence)) === 'free');
  if (want && !L.length) console.log(`Nothing in the library matches "${o.find}": make it new, then keep it (--keep or --tidy).`);
  for (const k of KINDS) { const x = L.filter(e => e.kind === k); if (x.length) console.log(`${k} (${x.length})\n` + x.map(e => `  ${e.name}  ${e.file}${e.from ? '  from ' + e.from : ''}  [${e.tag || licenceTag(e.licence)}${e.licence ? ': ' + e.licence : ''}]`).join('\n')); }
} else if (o.tidy) {
  const d = fs.realpathSync.native(path.resolve(o.tidy === true ? '.' : o.tidy)), p = project(d), lib = libOf(d), rows = sortProject(d, p);
  const g = k => rows.filter(r => r.group === k), size = a => a.reduce((n, r) => n + r.bytes, 0), reuse = g('reusable'), paidOn = o['paid-takes'] === 'yes';
  const freeSet = [...g('temp'), ...(paidOn ? g('paid') : [])], total = size(freeSet), code = batchCode(freeSet), list = (x, n) => { for (const r of x.slice(0, n)) console.log(`  ${human(r.bytes).padStart(10)}  ${r.file}${r.why ? '  (' + r.why + ')' : ''}`); if (x.length > n) console.log(`  ... and ${x.length - n} more`); };
  console.log(`Tidy "${p.title || path.basename(d)}": ${rows.length} files, ${human(size(rows))}.`);
  for (const [k, what, n] of [['never', 'never touched: the library, AI models, sources, the maker\'s own footage and recordings, links', 12], ['keep', 'stays: finals, the project file, scripts, rights, facts, notes, picks, and anything not sure to be temp', 10], ['reusable', 'worth keeping for the next videos: offer to store each in the library', 40], ['paid', 'unchosen takes from paid tools: kept unless the maker says --paid-takes yes', 40], ['temp', 'only things that can be made again: offer to free the space', 60]]) {
    const x = g(k); if (!x.length && (k === 'never' || k === 'paid')) continue; console.log(`\n${k === 'paid' ? 'PAID TAKES' : k.toUpperCase()} (${x.length} files, ${human(size(x))}): ${what}`); list(x, n); }
  const m = fs.existsSync(path.join(d, 'backup-manifest.json')) ? JSON.parse(fs.readFileSync(path.join(d, 'backup-manifest.json'), 'utf8')) : null;
  console.log(`\nTo free: ${human(total)} (${total} bytes) in ${freeSet.length} files${paidOn ? ', paid takes included' : ''}. Backup: ${m ? m.to + ' (' + m.date.slice(0, 10) + ')' : 'none yet'}. Batch code: ${code}`);
  const wantFree = o.free !== undefined, del = o.delete && o.delete !== true ? String(o.delete).trim() : '', yes = { batch: code, said: [o.store && o.store !== true ? '--store ' + o.store : '', wantFree ? '--free ' + o.free : '', del ? '--delete ' + del : ''].filter(Boolean).join(' ') };
  // every condition for freeing is checked before anything at all changes
  if (wantFree) {
    const stop = why => { console.log('Not freed: ' + why + ' Nothing was changed.'); process.exit(2); };
    if (o.free !== 'yes') stop('--free yes, after the maker said yes to the list above.');
    if (!freeSet.length) stop('there is nothing temp to free.');
    if (o.batch !== code) stop(`the maker's yes is for one list: --batch ${code} (this list). A yes for another list, project or day does not count.`);
    const why = backupHolds(d, freeSet, { hashes: !!del }); if (why.length) stop(why.slice(0, 5).join('; ') + '.');
    if (del) { if (del !== human(total) && del !== String(total) && del.replace(/^delete\s+/i, '') !== human(total)) stop(`a delete is the maker's second yes naming the size: --delete "${human(total)}".`); }
    else { if (!o.old || o.old === true) stop(`where to? --old <folder>: the maker names it; they are moved, not deleted. ${human(total)} would move.`); const bad = oldFolderProblem(d, lib, String(o.old)); if (bad) stop(bad + '.'); }
  }
  const rec = { date: new Date().toISOString(), batch: code, yes, stored: [], files: [], failed: [] }; let did = false;
  try {
    if (o.store && o.store !== true) {
      const want = o.store === 'yes' ? reuse : String(o.store).split(',').map(x => x.trim().replace(/\\/g, '/').replace(/^\.\//, '')).map(x => reuse.find(r => r.file === x) || (() => { console.error(`${x} is not on the reusable list`); process.exit(1); })());
      for (const r of want) { const src = path.join(d, r.file), lic = licenceFor(d, src), e = storePart(src, d, r.kind, lib, { name: path.basename(r.file), from: p.title || path.basename(d), licence: lic }); rec.stored.push({ file: r.file, kind: r.kind, library: path.join(lib, e.file), licence: lic || 'none: add a row to rights.md', tag: e.tag }); did = true; console.log(`stored ${r.file} as ${r.kind} [${e.tag}]${lic ? '' : ' (no licence row in rights.md: add one)'}`); }
    }
    if (wantFree) {
      if (del) {
        if (m.same_drive) console.log('Note: the backup is on the same drive as the project; a dead disk would lose both.');
        console.log(`\nDeleting, as the maker said "${del}" for batch ${code}. The backup at ${m.to} keeps a copy of each:`); list(freeSet, 1e9);
        const r = deleteBatch(d, freeSet, yes); rec.files.push(...r.done); rec.failed.push(...r.failed); did = true;
        console.log(`Deleted ${r.done.length} files, ${human(size(r.done))} freed.`);
      } else {
        const r = moveBatch(d, freeSet, String(o.old), yes); rec.files.push(...r.done); rec.failed.push(...r.failed); rec.old = r.to; did = true;
        console.log(`Moved ${r.done.length} files (${human(size(r.done))}) to ${r.to}. Nothing was deleted. Undo: archive.mjs --untidy ${d} --batch ${code}`);
      }
      if (rec.failed.length) { console.log(`${rec.failed.length} could not be freed and were left where they were:`); for (const x of rec.failed.slice(0, 10)) console.log(`  ${x.file}: ${x.why}`); process.exitCode = 2; }
    }
  } finally { if (did) console.log('Recorded in ' + record(d, rec) + '.'); }
  if (!did) console.log(`\nDry run: nothing stored, moved or deleted. Show the maker this list. With their yes for it: --store yes, and once --backup has passed, --free yes --batch ${code} --old <folder>.`);
} else if (o.untidy) {
  const d = fs.realpathSync.native(path.resolve(o.untidy === true ? '.' : o.untidy)); project(d);
  const r = untidy(d, o.batch && o.batch !== true ? String(o.batch) : ''); if (r.error) { console.log(r.error); process.exit(2); }
  console.log(`Put back ${r.back.length} files of batch ${r.batch} from Old.${r.failed.length ? ` ${r.failed.length} could not be: ${r.failed.slice(0, 5).map(x => x.file + ' (' + x.why + ')').join(', ')}` : ''}`); if (r.failed.length) process.exitCode = 2;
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
