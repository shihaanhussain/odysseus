// The tidy at the end of a project, by the rules in guides/archive.md ("Temp files and deleting"): sort every file, store reusable
// parts in the library, move temp files to the maker's Old folder, delete only on a second yes, undo from Old. archive.mjs --tidy runs it.
// Nothing here runs on its own: every change needs the maker's yes for this batch (its batch code) and a checked backup.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const WIN = process.platform === 'win32';
export const human = n => n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? (n / 1024).toFixed(1) + ' KB' : n + ' bytes';
export const sha = f => { const h = crypto.createHash('sha256'), fd = fs.openSync(f, 'r'), b = Buffer.alloc(1 << 20); let n; try { while ((n = fs.readSync(fd, b, 0, b.length, null))) h.update(b.subarray(0, n)); } finally { fs.closeSync(fd); } return h.digest('hex').slice(0, 16); };
const norm = p => path.resolve(p);
// a path as the disk sees it: links and junctions followed, a missing tail kept as written
export function realish(p) { try { return fs.realpathSync.native(p); } catch { const up = path.dirname(p); return up === p ? p : path.join(realish(up), path.basename(p)); } }
export const same = (a, b) => WIN ? norm(a).toLowerCase() === norm(b).toLowerCase() : norm(a) === norm(b);
// f is dir itself or inside it (Windows: any letter case)
export const within = (dir, f) => { const r = path.relative(norm(dir), norm(f)); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };
const slug = s => String(s || 'project').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'project';
const stamp = () => new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);

// ---------- sorting: never, keep, reusable, paid, temp. If in doubt, it is not temp. ----------
const MODEL = /\.(safetensors|ckpt|gguf|onnx|pt|pth|bin|pb|tflite|engine|h5|keras|mlmodel|npz)$/i;
const NEVER_DIRS = ['models', 'checkpoints', 'loras', 'lora', 'embeddings', '_library', 'library', 'footage', 'recordings', 'recording', 'rushes', 'raw', 'camera', 'filmed', 'originals', 'sources', 'source'];
const DOC = /\.(md|txt|json|jsonl|srt|vtt|ass|csv|tsv|ya?ml|toml|xml|html?|css|mjs|cjs|js|ts|tsx|jsx|py|sh|ps1|bat|lua|glsl|fountain|pdf|docx?)$/i;
const TOP = ['project.json', 'rights.md', 'facts.md', 'script.txt', 'archive.json', 'tidy.json', 'voices.json', 'backup-manifest.json'];
const WORK = ['frames', 'render', 'renders', 'cache', '.cache', '__pycache__', 'tmp', 'temp', '.tmp', 'proxies', 'proxy', 'previews', 'preview', 'intermediate', 'intermediates', 'scratch'];
const IMG = /\.(png|jpe?g|exr|tiff?|webp|bmp|dpx|tga)$/i, AUD = /\.(wav|mp3|flac|aiff?|ogg|m4a|opus)$/i, VID = /\.(mp4|mov|mkv|webm|avi|mxf|m4v)$/i;
const TAKE_DIRS = ['takes', 'tries', 'generations', 'gens', 'rejects', 'failed', 'fails'], FAILED = ['rejects', 'failed', 'fails'];
export const PAID_TOOLS = ['flow', 'magnific', 'runway', 'kling', 'veo', 'grok', 'seedance', 'minimax', 'hailuo', 'luma', 'pika', 'sora', 'elevenlabs', 'fish', 'openai', 'midjourney', 'ideogram', 'higgsfield', 'topview', 'heygen', 'vidiq', 'suno', 'udio', 'leonardo', 'krea', 'freepik', 'pixverse', 'vidu', 'fal', 'replicate'];
function reuseKind(dirs, base) {
  const u = (...n) => dirs.some(x => n.includes(x));
  return u('characters', 'character', 'cast', 'rigs', 'rig') ? 'character' : u('voice', 'voices') ? 'voice' : u('music', 'cues', 'score', 'stems') ? 'music'
    : u('sound', 'sfx', 'foley', 'layers') ? 'sound' : u('looks', 'look', 'luts', 'lut', 'grade') || /\.(cube|3dl|lut)$/.test(base) ? 'look' : u('templates', 'template') ? 'template'
    : u('titles', 'title-cards', 'cards') ? 'title' : /\.blend$/.test(base) || u('sets', 'blender', 'world') ? 'template' : '';
}
export function classify(rel, ctx = {}) {
  const f = rel.replace(/\\/g, '/').replace(/^\.\//, '').toLowerCase(), base = f.split('/').pop(), dirs = f.split('/').slice(0, -1), stem = base.replace(/\.[^.]+$/, '');
  const picks = ctx.picks || new Set(), pickDirs = ctx.pickDirs || new Set(), paid = ctx.paid || (() => false);
  if (MODEL.test(base) || dirs.some(x => NEVER_DIRS.includes(x))) return { group: 'never', why: MODEL.test(base) ? 'an AI model' : dirs.some(x => ['sources', 'source'].includes(x)) ? 'sources' : dirs.some(x => ['_library', 'library'].includes(x)) ? 'the library' : dirs.some(x => ['models', 'checkpoints', 'loras', 'lora', 'embeddings'].includes(x)) ? 'AI models' : "the maker's own footage or recordings" };
  if (dirs[0] === 'out' || dirs.some(x => x === 'final' || x === 'finals') || /(^|[._ -])final([._ -]|$)/.test(stem) && (VID.test(base) || AUD.test(base))) return { group: 'keep', why: 'a final' };
  if (dirs.length === 0 && TOP.includes(base)) return { group: 'keep' };
  if (DOC.test(base)) return { group: 'keep', why: 'a document, script or data file' };
  if (picks.has(f)) return { group: 'keep', why: 'a pick' };
  if (dirs.some(x => WORK.includes(x))) {
    if (AUD.test(base) || /\.blend\d?$/.test(base)) return { group: 'keep', why: 'sound or a Blender file in a work folder: check it by hand' };
    if (VID.test(base) && dirs.some(x => x === 'render' || x === 'renders')) return { group: 'keep', why: 'a rendered video: check it by hand' };
    return { group: 'temp', why: IMG.test(base) && dirs.some(x => ['frames', 'render', 'renders'].includes(x)) ? 'render frames' : dirs.some(x => /prox|preview/.test(x)) ? 'a proxy or preview' : 'cache or intermediate' };
  }
  const kind = reuseKind(dirs, base); if (kind) return { group: 'reusable', kind };
  if (/\.(tmp|part|partial|crdownload|log)$/.test(base) || /(^|[._-])(proxy|preview|intermediate|tmp)([._-]|$)/.test(stem) || /\.raw\.\w+$/.test(base)) return { group: 'temp', why: 'an intermediate file' };
  if (dirs.some(x => TAKE_DIRS.includes(x)) || /(^|[._-])(take|try|fail|reject|gen)[._-]?\d+$/.test(stem)) {
    const failed = dirs.some(x => FAILED.includes(x));
    if (!failed && !pickDirs.has(dirs.join('/'))) return { group: 'keep', why: 'a take, but no pick is recorded beside it, so kept' };
    if (paid(f)) return { group: 'paid', why: 'an unchosen take from a paid tool: kept unless the maker names it' };
    return { group: 'temp', why: failed ? 'a failed generation' : 'a take not picked' };
  }
  return { group: 'keep', why: 'not recognised, so kept' };
}
// what the project says was picked and paid for
export function context(d, p) {
  const flat = v => typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(flat) : v && typeof v === 'object' ? Object.values(v).flatMap(flat) : [];
  const rel = x => { let s = String(x).replace(/\\/g, '/'); if (path.isAbsolute(s)) { if (!within(d, s)) return ''; s = path.relative(d, s).replace(/\\/g, '/'); } return path.posix.normalize(s).replace(/^\.\//, '').toLowerCase(); };
  const picks = new Set(flat(p.picks || {}).filter(x => /[\/\\]|\.\w{2,5}$/.test(x)).map(rel).filter(Boolean)), pickDirs = new Set([...picks].map(x => path.posix.dirname(x)).map(x => x === '.' ? '' : x));
  const spent = JSON.stringify([p.spend || [], p.paid || [], p.paid_takes || []]).toLowerCase();
  const paid = f => { const parts = f.split('/'), base = parts.at(-1); return parts.slice(0, -1).some(x => PAID_TOOLS.includes(x)) || PAID_TOOLS.some(t => base.startsWith(t + '_') || base.startsWith(t + '-')) || spent.includes(base) || spent.includes(f); };
  return { picks, pickDirs, paid };
}
export function sortProject(d, p) {
  const ctx = context(d, p), rows = [];
  const go = dir => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name), rel = path.relative(d, f).replace(/\\/g, '/');
    if (e.isSymbolicLink()) { rows.push({ file: rel, bytes: 0, group: 'never', why: 'a link: never followed' }); continue; }
    if (e.isDirectory()) { if (e.name === 'node_modules' || e.name === '.git') continue; if (NEVER_DIRS.includes(e.name.toLowerCase())) { rows.push({ file: rel + '/', bytes: 0, group: 'never', why: classify(rel + '/x', ctx).why }); continue; } go(f); continue; }
    if (!e.isFile()) continue;
    const st = fs.statSync(f); rows.push({ file: rel, bytes: st.size, mtime: Math.round(st.mtimeMs), ...classify(rel, ctx) }); } };
  go(d); return rows;
}
// the maker's yes is for this exact list: a code made from every file, its size and its time
export const batchCode = rows => crypto.createHash('sha256').update(rows.map(r => `${r.file}\t${r.bytes}\t${r.mtime}`).sort().join('\n')).digest('hex').slice(0, 8);

// ---------- the library: each part with its licence row, where it came from, and a licence tag ----------
export function licenceTag(text) {
  const t = String(text || '').toLowerCase();
  if (!t.trim()) return 'unknown';
  if (/\bnc\b|non-?commercial|by-nc/.test(t)) return 'NC';
  if (/copyright|all rights reserved|©|editorial|licensed|licence fee|stock|rented|third[- ]party/.test(t) && !/copyright[- ]free/.test(t)) return 'copyrighted';
  if (/\bcc0\b|public domain|\bown\b|\bmade\b|\bmine\b|copyright[- ]free|royalty[- ]free|\bcc[- ]by\b|\bmit\b|apache|\bpd\b/.test(t)) return 'free';
  return 'unknown';
}
export function storePart(src, d, kind, lib, { name, from, licence } = {}) {
  const idx = path.join(lib, 'library.json'), isDir = fs.statSync(src).isDirectory(), base = path.basename(src);
  let dest = path.join(lib, kind, base);
  // the same name from another project or folder never overwrites it: the part gets its project's name in front, then a number
  if (fs.existsSync(dest) && (isDir || !fs.statSync(dest).isFile() || sha(dest) !== sha(src))) { const alt = path.join(lib, kind, `${slug(from)}-${base}`); dest = alt; for (let n = 2; fs.existsSync(dest) && (isDir || sha(dest) !== sha(src)); n++) dest = alt.replace(/(\.[^.\\/]+)?$/, `-${n}$1`); }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (!fs.existsSync(dest)) { if (isDir) fs.cpSync(src, dest, { recursive: true }); else fs.copyFileSync(src, dest, fs.constants.COPYFILE_EXCL); }
  const L = fs.existsSync(idx) ? JSON.parse(fs.readFileSync(idx, 'utf8')) : [], file = path.relative(lib, dest).replace(/\\/g, '/');
  const e = { name: name || base, kind, file, from: from || '', project: d || '', source: d ? path.relative(d, src).replace(/\\/g, '/') : src, licence: licence || '', tag: licenceTag(licence), added: new Date().toISOString().slice(0, 10) };
  fs.writeFileSync(idx, JSON.stringify([...L.filter(x => x.file !== e.file), e], null, 1) + '\n'); return e;
}

// ---------- the backup a free needs: a manifest of every file with its size and checksum ----------
export function manifestOf(d) { const f = path.join(d, 'backup-manifest.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; }
// why these files may not be freed yet; an empty list means the backup holds every one of them, checked
export function backupHolds(d, rows, { hashes = false } = {}) {
  const m = manifestOf(d); if (!m) return [`no checked backup yet: node scripts/archive.mjs --backup ${d} --to <another drive or remote>`];
  const bad = [];
  if (!m.remote && !fs.existsSync(m.to)) bad.push(`the backup at ${m.to} is not there any more: back up again`);
  for (const r of rows) {
    const k = m.files[r.file]; if (!k) { bad.push(`${r.file} is not in the backup of ${m.date}: back up again`); continue; }
    if (k.bytes !== r.bytes) { bad.push(`${r.file} changed since the backup of ${m.date}: back up again`); continue; }
    if (!m.remote && !bad.length) { const b = path.join(m.to, r.file); if (!fs.existsSync(b) || fs.statSync(b).size !== r.bytes) { bad.push(`${r.file} is missing from ${m.to}: back up again`); continue; } }
    if (hashes && sha(path.join(d, r.file)) !== k.sha) bad.push(`${r.file} does not match its checksum in the backup: back up again`);
    if (bad.length > 20) break;
  }
  return bad;
}

// ---------- moving and deleting, one file at a time, every one written down ----------
export function oldFolderProblem(d, lib, old) {
  const R = realish(d), O = realish(old), L = realish(lib);
  if (within(R, O)) return 'the Old folder must be outside the project';
  if (within(L, O) || within(O, L)) return 'the Old folder must be apart from the library';
  if (within(O, R) && same(O, R)) return 'the Old folder cannot be the project';
  return '';
}
export function moveBatch(d, rows, old, yes) {
  const base = path.join(realish(old), `${path.basename(realish(d))}-${stamp()}`); let to = base; for (let n = 2; fs.existsSync(to); n++) to = `${base}-${n}`;
  const done = [], failed = [], R = realish(d);
  for (const r of rows) {
    const f = path.join(d, r.file), t = path.join(to, r.file);
    try {
      if (!within(R, realish(f)) || fs.lstatSync(f).isSymbolicLink()) throw Error('not inside the project');
      fs.mkdirSync(path.dirname(t), { recursive: true });
      try { fs.renameSync(f, t); } catch (e) {
        if (fs.existsSync(t)) throw e;
        fs.copyFileSync(f, t, fs.constants.COPYFILE_EXCL);
        if (fs.statSync(t).size !== r.bytes) { fs.unlinkSync(t); throw Error('the copy was not whole'); }
        try { fs.unlinkSync(f); } catch (u) { fs.unlinkSync(t); throw u; } // the original could not go: the copy goes, so the file is in one place
      }
      done.push({ file: r.file, bytes: r.bytes, action: 'moved', to: t, at: new Date().toISOString(), yes });
    } catch (e) { failed.push({ file: r.file, why: e.code || e.message }); }
  }
  return { to, done, failed };
}
export function deleteBatch(d, rows, yes) {
  const done = [], failed = [], R = realish(d);
  for (const r of rows) { const f = path.join(d, r.file);
    try { if (!within(R, realish(f)) || fs.lstatSync(f).isSymbolicLink()) throw Error('not inside the project'); fs.unlinkSync(f); done.push({ file: r.file, bytes: r.bytes, action: 'deleted', at: new Date().toISOString(), yes }); }
    catch (e) { failed.push({ file: r.file, why: e.code || e.message }); } }
  return { done, failed };
}
export function record(d, rec) { const tf = path.join(d, 'tidy.json'), all = fs.existsSync(tf) ? JSON.parse(fs.readFileSync(tf, 'utf8')) : []; fs.writeFileSync(tf, JSON.stringify([...all, rec], null, 1) + '\n'); return tf; }
// undo: the moved files of one batch back from Old to where they were
export function untidy(d, batch) {
  const tf = path.join(d, 'tidy.json'); if (!fs.existsSync(tf)) return { error: 'No tidy.json here: nothing was moved.' };
  const all = JSON.parse(fs.readFileSync(tf, 'utf8')), rec = [...all].reverse().find(x => (x.files || []).some(f => f.action === 'moved') && (!batch || x.batch === batch));
  if (!rec) return { error: batch ? `No moved batch ${batch} in tidy.json.` : 'No moved files in tidy.json.' };
  const back = [], failed = [], R = realish(d);
  for (const m of rec.files.filter(f => f.action === 'moved')) {
    const f = path.join(d, m.file);
    try { if (!within(R, realish(f))) throw Error('not inside the project'); if (fs.existsSync(f)) throw Error('a file is there again'); if (!fs.existsSync(m.to)) throw Error('not in Old any more'); fs.mkdirSync(path.dirname(f), { recursive: true }); try { fs.renameSync(m.to, f); } catch { fs.copyFileSync(m.to, f, fs.constants.COPYFILE_EXCL); fs.unlinkSync(m.to); } back.push(m.file); }
    catch (e) { failed.push({ file: m.file, why: e.code || e.message }); }
  }
  record(d, { date: new Date().toISOString(), undo: rec.batch, restored: back, failed }); return { batch: rec.batch, back, failed };
}
