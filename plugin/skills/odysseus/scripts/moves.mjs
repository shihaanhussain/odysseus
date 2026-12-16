#!/usr/bin/env node
// Body references fetched one at a time, never bundled:
//   node scripts/moves.mjs sign "<word>" [--rig mixamo|rigify|unreal|metahuman] [--out <folder>] [--list]
//       one American Sign Language sign as real motion capture (suit and gloves), as an FBX for that rig.
//       Sign-Language-Mocap-Archive by StudioGalt, CC0; about 2,700 signs. --list shows the matches and fetches nothing.
//   node scripts/moves.mjs pose "<words>" [--out <folder>] [--list]
//       one pose drawn from five sides (front, three-quarter, side, above, below) as line art, to pose a Blender rig by eye.
//       shisei by wquguru, images CC0. The pictures were drawn by an AI model: a reference to pose by, never a picture in the film.
// Catalogs are cached for a week in ~/.odysseus/moves (or $ODYSSEUS_BRAIN/moves). ODYSSEUS_MOVES_FIXTURES=<dir> reads
// signs.json, poses.json, tree.json (folder path -> its listing) and local files instead of the internet (tests).
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
const [cmd, ...rest] = pos, words = rest.join(' ').trim(), FX = process.env.ODYSSEUS_MOVES_FIXTURES;
const CACHE = path.join(process.env.ODYSSEUS_BRAIN || path.join(os.homedir(), '.odysseus'), 'moves');
const SIGNS = 'https://raw.githubusercontent.com/StudioGalt/Sign-Language-Mocap-Archive/main/catalog/catalog.json';
const POSES = 'https://raw.githubusercontent.com/wquguru/shisei/main/data/catalog.json';
const die = m => { console.error(m); process.exit(1); };
const get = async (u, as = 'json') => { const r = await fetch(u, { headers: { 'user-agent': 'odysseus-moves/1.0 (open-source film tool)' }, signal: AbortSignal.timeout(60000) }); if (!r.ok) throw Error(`${new URL(u).host} answered ${r.status}`); return as === 'json' ? r.json() : Buffer.from(await r.arrayBuffer()); };
const catalog = async (name, url) => {
  if (FX) return JSON.parse(fs.readFileSync(path.join(FX, name + '.json'), 'utf8'));
  const f = path.join(CACHE, name + '.json'); if (fs.existsSync(f) && Date.now() - fs.statSync(f).mtimeMs < 7 * 864e5) return JSON.parse(fs.readFileSync(f, 'utf8'));
  const j = await get(url); fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(f, JSON.stringify(j)); return j;
};
const save = async (src, dest) => { fs.mkdirSync(path.dirname(dest), { recursive: true }); if (FX) fs.copyFileSync(path.join(FX, src), dest); else fs.writeFileSync(dest, await get(src, 'buffer')); return dest; };
// names from a remote catalog never steer where a file lands: one safe file name, kept inside the target folder
const safe = (dir, name) => { const d = path.resolve(dir), f = path.resolve(d, path.basename(String(name).replace(/\\/g, '/')).replace(/[^\w .()-]/g, '_')); if (!f.startsWith(d + path.sep)) die('Refused a file name from the catalog: ' + name); return f; };
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

if (cmd === 'sign' && words) {
  const all = (await catalog('signs', SIGNS)).filter(x => x.status === 'current'), w = norm(words);
  const exact = all.filter(x => [x.name, x.display_name, x.group].some(n => norm(n) === w)), hits = exact.length ? exact : all.filter(x => norm(x.display_name || x.name).includes(w));
  if (!hits.length) die(`No sign for "${words}" in the archive (American Sign Language, about ${all.length} signs). Try a simpler word, or film a signer.`);
  if (o.list || hits.length > 1 && !exact.length) { console.log(hits.slice(0, 20).map(x => `${x.display_name || x.name}  (${x.date}, ${x.frame_count} frames)`).join('\n') + (hits.length > 20 ? `\n...and ${hits.length - 20} more` : '') + `\n\nFetch one: node scripts/moves.mjs sign "<exact name>"`); process.exit(0); }
  const s = hits[0], rig = String(o.rig || 'mixamo').toLowerCase(), want = { mixamo: /mixamo/i, rigify: /rigify/i, unreal: /unreal|manny|quinn|ue_?mannequin/i, metahuman: /metahuman/i }[rig];
  if (!want) die('--rig is mixamo, rigify, unreal or metahuman');
  // the folder layout changed over the years, so the folder is walked, never guessed
  const list = async p => FX ? (JSON.parse(fs.readFileSync(path.join(FX, 'tree.json'), 'utf8'))[p] || []) : get(`https://api.github.com/repos/StudioGalt/Sign-Language-Mocap-Archive/contents/${p.split('/').map(encodeURIComponent).join('/')}`);
  const found = []; const walk = async (p, depth) => { for (const e of await list(p)) { if (e.type === 'dir' && depth < 4 && !/blend|documentation|poses/i.test(e.name)) await walk(e.path, depth + 1); else if (/\.fbx$/i.test(e.name) && (want.test(e.name) || want.test(p))) found.push(e); } };
  await walk(s.folder, 0); if (!found.length) die(`"${s.display_name}" has no ${rig} file in ${s.folder}. Try --rig mixamo or rigify.`);
  const pick = found.sort((a, b) => /no mesh/i.test(b.name) - /no mesh/i.test(a.name) || a.size - b.size)[0];
  if (!FX && !/^https:\/\/raw\.githubusercontent\.com\/StudioGalt\/Sign-Language-Mocap-Archive\//.test(pick.download_url || '')) die('Refused a download from outside the archive: ' + pick.download_url);
  const out = await save(pick.download_url, safe(String(o.out || 'mocap'), pick.name));
  console.log(`Saved ${out}: "${s.display_name}" in American Sign Language, ${s.frame_count} frames, for a ${rig} rig.\nCredit: Sign-Language-Mocap-Archive by StudioGalt (CC0).\nNot yet checked by a Deaf signer (the archive says so): have a fluent signer watch the finished shot before it ships. Hands and face carry the meaning, so keep both in frame.`);
  process.exit(0);
}
if (cmd === 'pose' && words) {
  const W = norm(words).split(' '), all = (await catalog('poses', POSES)).filter(x => x.rating === 'general' && !/chest|cute/i.test(x.class_en));
  const hits = all.map(x => [W.filter(w => norm(`${x.id} ${x.name_en} ${x.class_en} ${x.desc_en}`).includes(w)).length, x]).filter(([n]) => n === W.length).map(([, x]) => x);
  if (!hits.length) die(`No pose matches "${words}". Some there: ${[...new Set(all.map(x => x.class_en))].slice(0, 12).join(', ')}.`);
  if (o.list || hits.length > 1) { console.log(hits.slice(0, 20).map(x => `${x.id}  ${x.name_en} (${x.class_en})`).join('\n') + `\n\nFetch one: node scripts/moves.mjs pose ${hits[0].id}`); if (o.list || !hits.some(x => norm(x.id) === norm(words))) process.exit(0); }
  const p = hits.find(x => norm(x.id) === norm(words)) || hits[0], dir = String(o.out || path.join('refs', 'board')), got = [];
  for (const [view, file] of Object.entries(p.views || {})) { const f = path.basename(String(file).replace(/\\/g, '/')); got.push(await save(FX ? f : `https://raw.githubusercontent.com/wquguru/shisei/main/images/line/w900/${encodeURIComponent(f)}`, safe(dir, `pose-${p.id}-${view}.webp`))); }
  console.log(`Saved ${got.length} views of ${p.id} "${p.name_en}" in ${dir}.\nAn AI-drawn reference (shisei, CC0): pose the rig to it by eye; it never appears in the film.`);
  process.exit(0);
}
console.log('node scripts/moves.mjs sign "<word>" [--rig mixamo|rigify|unreal|metahuman] [--list]  |  pose "<words>" [--list]');
process.exit(1);
