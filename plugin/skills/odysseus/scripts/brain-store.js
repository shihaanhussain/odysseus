// The brain: one SQLite database per maker that outlives every chat, project and reinstall of the skill.
// ODYSSEUS_BRAIN sets its folder (default ~/.odysseus). Built on node:sqlite (Node 22.5 or newer), nothing to install.
//   memory   what was learned, loved, rejected, decided (typed, searchable)
//   taste    per style and per pick, decaying counters of yes and no (half-life 30 days), so taste can change
//   lessons  practices the Archivist proposes; only the maker approves them, and only approved ones steer work
//   studies  reference videos taken apart: shots, pace, colour, matching styles, what to borrow
//   styles   styles the brain proposes (new, or an improvement of one); active ones join the library
//   tools    every skill installed on this machine, sorted by department (scripts/toolbox.mjs)
//   runs     every job, its input and outcome, so the brain can see what repeats
import fs from 'fs';
import os from 'os';
import path from 'path';

export const BRAIN = process.env.ODYSSEUS_BRAIN || path.join(os.homedir(), '.odysseus');
export const DB_FILE = path.join(BRAIN, 'brain.sqlite');
export const dir = (...p) => path.join(BRAIN, ...p);
const DAY = 86400000, HALF_LIFE = 30 * DAY;

let db = null;
export async function open() {
  if (db) return db;
  const quiet = process.emitWarning; process.emitWarning = () => {};   // node:sqlite prints an experimental warning on some versions
  const { DatabaseSync } = await import('node:sqlite').catch(() => { throw new Error('The brain needs Node 22.5 or newer (node:sqlite).') });
  process.emitWarning = quiet;
  fs.mkdirSync(BRAIN, { recursive: true });
  db = new DatabaseSync(DB_FILE);
  db.exec(`PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS memory(id INTEGER PRIMARY KEY, type TEXT NOT NULL, about TEXT, text TEXT NOT NULL, source TEXT, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS taste(key TEXT PRIMARY KEY, yes REAL NOT NULL DEFAULT 0, no REAL NOT NULL DEFAULT 0, updated INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS lessons(id INTEGER PRIMARY KEY, text TEXT NOT NULL UNIQUE, source TEXT, status TEXT NOT NULL DEFAULT 'proposed', at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS studies(id INTEGER PRIMARY KEY, title TEXT, source TEXT, folder TEXT, seconds REAL, shots INTEGER, cuts_per_min REAL,
      avg_shot REAL, palette TEXT, matches TEXT, borrow TEXT, notes TEXT, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS shots(study INTEGER NOT NULL, n INTEGER NOT NULL, start REAL, end REAL, colour TEXT, frame TEXT, note TEXT, PRIMARY KEY(study, n));
    CREATE TABLE IF NOT EXISTS styles(slug TEXT PRIMARY KEY, like TEXT, fields TEXT NOT NULL, why TEXT, status TEXT NOT NULL DEFAULT 'proposed', at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS tools(name TEXT PRIMARY KEY, path TEXT, about TEXT, depts TEXT, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS runs(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, input TEXT, outcome TEXT, at INTEGER NOT NULL);`);
  backup();
  return db;
}
// one copy a day in backups/, the newest 7 kept: everything learned lives in one file. To restore, close every chat and
// copy a backup over brain.sqlite. A failed backup never stops the work.
export function backup(keep = 7) {
  try {
    const d = dir('backups'), f = path.join(d, `brain-${new Date().toISOString().slice(0, 10)}.sqlite`);
    if (fs.existsSync(f)) return f;
    fs.mkdirSync(d, { recursive: true }); db.exec(`VACUUM INTO '${f.replace(/'/g, "''")}'`);
    fs.readdirSync(d).filter(x => /^brain-\d{4}-\d\d-\d\d\.sqlite$/.test(x)).sort().slice(0, -keep).forEach(x => fs.rmSync(path.join(d, x)));
    return f;
  } catch { return null; }
}
export const exists = () => fs.existsSync(DB_FILE);

// ---- memory
export function remember(d, type, text, { about = null, source = null } = {}) {
  const r = d.prepare('INSERT INTO memory(type, about, text, source, at) VALUES (?,?,?,?,?)').run(type, about, text, source, Date.now());
  if (about && (type === 'loved' || type === 'rejected')) vote(d, about, type === 'loved');
  return Number(r.lastInsertRowid);
}
const STOP = new Set('the and for with that this from into about what when your have has was are but not you its our'.split(' '));
const terms = q => [...new Set((q.toLowerCase().match(/[\p{L}\p{N}-]+/gu) || []).filter(w => w.length > 2 && !STOP.has(w)))].slice(0, 12);
// keyword ranking (BM25): a rare word that matches outweighs a common one, short notes are not drowned by long ones,
// and "renders", "rendered", "rendering" all meet "render". Every note is searched, not only the newest 500.
const stem = w => w.length > 4 ? w.replace(/(ings?|edly|ed|ly|es|s)$/, '') : w;
export function rank(docs, q, textOf, limit = 12) {
  const t = terms(q).map(stem); if (!t.length) return docs.slice(0, limit);
  const toks = docs.map(x => (textOf(x).toLowerCase().match(/[\p{L}\p{N}-]+/gu) || []).map(stem));
  const avg = toks.reduce((s, x) => s + x.length, 0) / (toks.length || 1) || 1, N = docs.length;
  const idf = Object.fromEntries(t.map(w => { const n = toks.filter(x => x.includes(w)).length; return [w, Math.log(1 + (N - n + .5) / (n + .5))] }));
  return docs.map((x, i) => ({ x, s: t.reduce((s, w) => { const f = toks[i].filter(k => k === w).length; return s + (f ? idf[w] * f * 2.2 / (f + 1.2 * (.25 + .75 * toks[i].length / avg)) : 0) }, 0) }))
    .filter(r => r.s > 0).sort((a, b) => b.s - a.s || (b.x.at || 0) - (a.x.at || 0)).slice(0, limit).map(r => r.x);
}
export function recall(d, q = '', limit = 12) {
  return rank(d.prepare('SELECT * FROM memory ORDER BY at DESC').all(), q, m => m.text + ' ' + (m.about || '') + ' ' + m.type, limit);
}

// ---- taste: decaying yes/no per style or pick
function decay(row, now) { const k = Math.pow(0.5, (now - row.updated) / HALF_LIFE); return { yes: row.yes * k, no: row.no * k } }
export function vote(d, key, yes, now = Date.now()) {
  const row = d.prepare('SELECT * FROM taste WHERE key = ?').get(key) || { yes: 0, no: 0, updated: now }, v = decay(row, now);
  d.prepare('INSERT INTO taste(key, yes, no, updated) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET yes = excluded.yes, no = excluded.no, updated = excluded.updated')
    .run(key, v.yes + (yes ? 1 : 0), v.no + (yes ? 0 : 1), now);
}
export function taste(d, now = Date.now()) {
  return d.prepare('SELECT * FROM taste').all().map(r => { const v = decay(r, now); return { key: r.key, yes: v.yes, no: v.no, score: v.yes - v.no } })
    .filter(r => Math.abs(r.score) > 0.05).sort((a, b) => b.score - a.score);
}

// ---- lessons: proposed by the Archivist, approved by the maker
export function propose(d, text, source) {
  d.prepare("INSERT INTO lessons(text, source, at) VALUES (?,?,?) ON CONFLICT(text) DO NOTHING").run(text.trim().replace(/\s+/g, ' '), source || null, Date.now());
}
export const lessons = (d, status = 'approved') => d.prepare('SELECT * FROM lessons WHERE status = ? ORDER BY at DESC').all(status);

// ---- self-build: styles the brain adds or improves
export function proposeStyle(d, slug, like, fields, why) {
  d.prepare("INSERT INTO styles(slug, like, fields, why, at) VALUES (?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET like = excluded.like, fields = excluded.fields, why = excluded.why, status = 'proposed', at = excluded.at")
    .run(slug, like || null, JSON.stringify(fields), why || null, Date.now());
}
export const brainStyles = (d, status) => d.prepare('SELECT * FROM styles' + (status ? ' WHERE status = ?' : '')).all(...(status ? [status] : [])).map(r => ({ ...r, fields: JSON.parse(r.fields) }));

// a published video's numbers against its channel's usual (score 1 = usual): every pick it made wins or loses a vote
export function learnResult(d, { title, channel, at, score, picks, result }) {
  const verdict = score >= 1.3 ? 'won' : score <= 0.75 ? 'lost' : 'usual';
  remember(d, 'result', `${title} (${channel}, ${at || 'result'}): ${Math.round((score - 1) * 100)}% against the channel usual, ${verdict}. ${Object.entries(result).filter(([k]) => !['date', 'at'].includes(k)).map(([k, v]) => k + ' ' + v).join(', ')}`, { source: channel });
  if (verdict !== 'usual') for (const [k, v] of Object.entries(picks)) if (v) {
    vote(d, `pick:${k}:${v}`, verdict === 'won');
    // two clear results the same way (votes fade with time, so > 1.5) turn into a lesson the maker approves or rejects (rejected ones are never proposed again)
    const t = d.prepare('SELECT yes, no FROM taste WHERE key = ?').get(`pick:${k}:${v}`);
    if (t.yes - t.no > 1.5) propose(d, `Keep the ${k} "${v}": videos with it beat the channel usual.`, 'results');
    if (t.no - t.yes > 1.5) propose(d, `Avoid the ${k} "${v}": videos with it did worse than the channel usual.`, 'results');
  }
  return verdict;
}
export const sqliteOk = () => +process.versions.node.split('.')[0] > 22 || (+process.versions.node.split('.')[0] === 22 && +process.versions.node.split('.')[1] >= 5);

export function log(d, kind, input, outcome) { d.prepare('INSERT INTO runs(kind, input, outcome, at) VALUES (?,?,?,?)').run(kind, input || null, outcome || null, Date.now()) }

// Merge the brain's active styles into the library: an improvement replaces fields of a style, a new style borrows the
// plan of the style it is "like". Every script that loads styles.json and plans.json passes them through this.
export async function withBrain(S, P) {
  if (!exists()) return { S, P };
  const active = brainStyles(await open(), 'active');
  if (!active.length) return { S, P };
  S = S.slice(); P = P ? { ...P, styles: { ...P.styles } } : P;
  for (const { slug, like, fields: f } of active) {
    const keep = Object.fromEntries(['name', 'section', 'group', 'look', 'avoid', 'palette', 'scene'].filter(k => f[k]).map(k => [k, f[k]]));
    const i = S.findIndex(o => o.slug === slug), base = S.find(o => o.slug === (like || slug));
    if (i >= 0) S[i] = { ...S[i], ...keep, brain: true };
    else if (base) S.push({ ...base, slug, prompt: undefined, ...keep, name: f.name || base.name, brain: true });
    else continue;
    const plan = P && (P.styles[slug] || P.styles[like]);
    // plan = [recipe key, structure key, move, hand, own, not]; a new style never shows its parent's example or moment
    if (plan) { const p = [...plan]; if (f.move || i < 0) p[2] = f.move || f.look; if (f.own || i < 0) p[4] = f.own || f.look; if (f.not) p[5] = f.not; P.styles[slug] = p }
  }
  return { S, P };
}
