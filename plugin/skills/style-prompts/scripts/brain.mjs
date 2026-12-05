#!/usr/bin/env node
// The brain: memory that lasts, taste that learns, reference videos studied frame by frame, and a library that grows.
// See "The brain" in SKILL.md. Everything is local (one SQLite file, see brain-store.js); nothing here spends credits or posts.
//   node scripts/brain.mjs status                          what the brain holds, what waits for the maker
//   node scripts/brain.mjs recall [words]                  read this first on every job: memory, approved lessons, taste
//   node scripts/brain.mjs note <type> "text" [--about <slug|pick>] [--source x]
//        types: loved, rejected (both vote on taste), lesson-seen, fact, decision, gap (a style the user wanted and the library lacks)
//   node scripts/brain.mjs study <video> [--title "..."] [--threshold 0.3] [--out <folder>]
//        cuts the video at every shot change, keeps one frame per shot, its colour, the pace and a contact sheet
//   node scripts/brain.mjs crew <study id>                 the five agents that turn a study into a rebuild, and what each does
//   node scripts/brain.mjs shot <study id> <n> "what the shot does"     the Scout's notes, one per shot
//   node scripts/brain.mjs match <study id> <slug,slug> [--borrow "what to take from it"]
//   node scripts/brain.mjs lesson "practice" [--source x]  the Archivist proposes; the maker approves or rejects
//   node scripts/brain.mjs approve lesson|style <id|slug>   node scripts/brain.mjs reject lesson|style <id|slug>
//   node scripts/brain.mjs propose-style <slug> --like <slug> --look "..." [--name ..] [--section ..] [--group ..]
//        [--own "one example picture"] [--move "the key moment"] [--avoid ..] [--not ..] [--why ..]   (the rest of the plan comes from --like)
//   node scripts/brain.mjs suggest                         what the brain thinks it should build or fix next
//   node scripts/brain.mjs export                          active brain styles, to merge into the library for everyone
//   node scripts/brain.mjs test                            self-check in a throwaway brain
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';

const a = process.argv.slice(2), opt = k => { const i = a.indexOf(k); return i < 0 ? null : a.splice(i, 2)[1] };
if (a[0] === 'test') { await selfTest(); process.exit(0) }
const B = await import('./brain-store.js');
const cmd = a[0], d = await B.open(), when = t => new Date(t).toISOString().slice(0, 10);
const say = (...l) => console.log(l.join('\n'));

if (cmd === 'status' || !cmd) {
  const n = t => d.prepare('SELECT COUNT(*) c FROM ' + t).get().c, wait = B.lessons(d, 'proposed').length + B.brainStyles(d, 'proposed').length;
  say('Brain: ' + B.DB_FILE, `${n('memory')} memories, ${n('studies')} studies, ${B.lessons(d).length} approved lessons, ${B.brainStyles(d, 'active').length} brain styles in the library.`,
    wait ? `${wait} waiting for the maker's yes: node scripts/brain.mjs status --waiting` : 'Nothing waiting for approval.');
  if (a.includes('--waiting') || wait) {
    for (const l of B.lessons(d, 'proposed')) say(`  lesson ${l.id}: ${l.text}`);
    for (const s of B.brainStyles(d, 'proposed')) say(`  style ${s.slug} (like ${s.like || 'itself'}): ${s.fields.look || ''}${s.why ? '  WHY: ' + s.why : ''}`);
  }
} else if (cmd === 'recall') {
  const q = a.slice(1).join(' '), mem = B.recall(d, q), L = B.lessons(d), T = B.taste(d);
  say('# What the brain knows' + (q ? ' about: ' + q : ''));
  if (L.length) say('\nApproved lessons (follow them):', ...L.slice(0, 15).map(l => '  - ' + l.text));
  if (T.length) say('\nTaste (decays over 30 days):', '  loved: ' + (T.filter(t => t.score > 0).slice(0, 8).map(t => t.key).join(', ') || 'nothing yet'), '  rejected: ' + (T.filter(t => t.score < 0).slice(-8).map(t => t.key).join(', ') || 'nothing yet'));
  if (mem.length) say('\nMemory:', ...mem.map(m => `  ${when(m.at)} ${m.type}${m.about ? ' [' + m.about + ']' : ''}: ${m.text}`));
  const st = d.prepare('SELECT id, title, matches, borrow FROM studies ORDER BY at DESC LIMIT 5').all();
  if (st.length) say('\nRecent studies:', ...st.map(s => `  #${s.id} ${s.title}${s.matches ? ' -> ' + s.matches : ''}${s.borrow ? '; borrow: ' + s.borrow : ''}`));
  if (!L.length && !T.length && !mem.length) say('Empty so far. It fills as you work: note loves and rejections, study references, approve lessons.');
} else if (cmd === 'note') {
  const about = opt('--about'), source = opt('--source'), type = a[1], text = a.slice(2).join(' ');
  if (!type || !text) fail('Use: brain.mjs note <type> "text" [--about slug]');
  say('Remembered #' + B.remember(d, type, text, { about, source }));
} else if (cmd === 'study') {
  const v = a[1]; if (!v || !fs.existsSync(v)) fail('Give a video file. For a link, download it first (yt-dlp, or the reverse-any-video skill), then study the file.');
  study(v);
} else if (cmd === 'crew') {
  const s = d.prepare('SELECT * FROM studies WHERE id = ?').get(+a[1]); if (!s) fail('No study #' + a[1]);
  crew(s);
} else if (cmd === 'shot') {
  const r = d.prepare('UPDATE shots SET note = ? WHERE study = ? AND n = ?').run(a.slice(3).join(' '), +a[1], +a[2]);
  say(r.changes ? 'Noted shot ' + a[2] : 'No shot ' + a[2] + ' in study #' + a[1]);
} else if (cmd === 'match') {
  const borrow = opt('--borrow');
  d.prepare('UPDATE studies SET matches = ?, borrow = COALESCE(?, borrow) WHERE id = ?').run(a[2] || '', borrow, +a[1]);
  B.remember(d, 'study', `Study #${a[1]} matches ${a[2]}` + (borrow ? '; borrow ' + borrow : ''), { source: 'study ' + a[1] });
  say('Saved. Build it with: node scripts/brain.mjs crew ' + a[1]);
} else if (cmd === 'lesson') {
  const source = opt('--source'); B.propose(d, a.slice(1).join(' ').replace(/^LEARNING:\s*/i, ''), source); say('Proposed. The maker approves with: node scripts/brain.mjs approve lesson <id>  (see status)');
} else if (cmd === 'approve' || cmd === 'reject') {
  const st = cmd === 'approve' ? (a[1] === 'style' ? 'active' : 'approved') : 'rejected';
  const r = a[1] === 'style' ? d.prepare('UPDATE styles SET status = ? WHERE slug = ?').run(st, a[2]) : d.prepare('UPDATE lessons SET status = ? WHERE id = ?').run(st, +a[2]);
  if (!r.changes) fail('Nothing called ' + a[2]);
  B.log(d, cmd, a[1] + ' ' + a[2], st);
  say(a[1] + ' ' + a[2] + ': ' + st + (st === 'active' ? '. find.mjs and every plan now use it.' : ''));
} else if (cmd === 'propose-style') {
  const slug = a[1], like = opt('--like'), f = {};
  for (const k of ['name', 'section', 'group', 'look', 'avoid', 'palette', 'own', 'not', 'move']) { const v = opt('--' + k); if (v) f[k] = v }
  if (!slug || !f.look) fail('Use: brain.mjs propose-style <slug> --like <closest slug> --look "..." [--why "..."]');
  const S = JSON.parse(fs.readFileSync(new URL('../styles.json', import.meta.url), 'utf8'));
  if (!S.some(o => o.slug === slug) && !S.some(o => o.slug === like)) fail('A new style needs --like <an existing slug> to borrow its plan.');
  B.proposeStyle(d, slug, like, f, opt('--why')); say('Proposed ' + slug + '. Test one picture, then: node scripts/brain.mjs approve style ' + slug);
} else if (cmd === 'suggest') {
  const out = [];
  for (const t of B.taste(d).filter(t => t.score <= -1.5)) out.push(`Fix ${t.key}: rejected more than loved. Re-read its look, test a picture, propose-style ${t.key} --look "...".`);
  for (const s of d.prepare("SELECT id, title FROM studies WHERE COALESCE(matches, '') = ''").all()) out.push(`Study #${s.id} (${s.title}) has no matching style yet: run the crew, and if nothing fits, propose a new style from it.`);
  for (const g of d.prepare("SELECT text FROM memory WHERE type = 'gap'").all()) out.push('Gap: ' + g.text + ' -> propose-style for it.');
  for (const r of d.prepare('SELECT kind, input, COUNT(*) c FROM runs GROUP BY kind, input HAVING c >= 3').all()) out.push(`Repeated ${r.c} times: ${r.kind} ${r.input || ''}. Worth a helper or a style.`);
  const wait = B.lessons(d, 'proposed').length + B.brainStyles(d, 'proposed').length; if (wait) out.push(wait + ' proposals wait for the maker (status).');
  say(out.length ? out.map(x => '- ' + x).join('\n') : 'Nothing to build yet. Study a reference or note what you love and reject.');
} else if (cmd === 'export') {
  for (const s of B.brainStyles(d, 'active')) console.log(JSON.stringify({ slug: s.slug, like: s.like, ...s.fields, why: s.why }));
} else fail('Unknown command. See the top of scripts/brain.mjs.');

function fail(m) { console.error(m); process.exit(1) }
function ff(args) { return spawnSync('ffmpeg', ['-hide_banner', ...args], { encoding: 'buffer', maxBuffer: 1 << 28 }) }

function study(video) {
  const title = opt('--title') || path.basename(video).replace(/\.[^.]+$/, ''), th = +(opt('--threshold') || 0.3);
  const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video], { encoding: 'utf8' });
  const seconds = +probe.stdout.trim(); if (!seconds) fail('ffprobe could not read ' + video);
  const det = ff(['-i', video, '-vf', `select='gt(scene,${th})',showinfo`, '-an', '-f', 'null', '-']).stderr.toString();
  const cuts = [...det.matchAll(/pts_time:([\d.]+)/g)].map(m => +m[1]).filter(t => t > 0.2 && t < seconds - 0.2);
  const edges = [0, ...cuts, seconds], shots = edges.slice(0, -1).map((s, i) => ({ n: i + 1, start: s, end: edges[i + 1] })).slice(0, 240);
  const id = Number(d.prepare('INSERT INTO studies(title, source, seconds, shots, cuts_per_min, avg_shot, at) VALUES (?,?,?,?,?,?,?)')
    .run(title, path.resolve(video), seconds, shots.length, +(cuts.length / seconds * 60).toFixed(1), +(seconds / shots.length).toFixed(2), Date.now()).lastInsertRowid);
  const out = opt('--out') || B.dir('studies', String(id)); fs.mkdirSync(out, { recursive: true });
  const ins = d.prepare('INSERT INTO shots(study, n, start, end, colour, frame) VALUES (?,?,?,?,?,?)');
  for (const s of shots) {
    const mid = (s.start + s.end) / 2, frame = path.join(out, `shot-${String(s.n).padStart(3, '0')}.jpg`);
    ff(['-y', '-loglevel', 'error', '-ss', String(mid), '-i', video, '-frames:v', '1', '-vf', 'scale=480:-2', '-q:v', '4', frame]);
    const px = ff(['-loglevel', 'error', '-ss', String(mid), '-i', video, '-frames:v', '1', '-vf', 'scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']).stdout;
    const hex = px.length >= 3 ? '#' + [...px.subarray(0, 3)].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase() : null;
    ins.run(id, s.n, +s.start.toFixed(2), +s.end.toFixed(2), hex, frame);
    s.colour = hex;
  }
  const lum = h => { const n = parseInt(h.slice(1), 16); return 0.3 * (n >> 16) + 0.59 * (n >> 8 & 255) + 0.11 * (n & 255) };
  const cols = shots.map(s => s.colour).filter(Boolean).sort((x, y) => lum(x) - lum(y)), palette = [0, 1, 2, 3, 4, 5].map(i => cols[Math.round(i * (cols.length - 1) / 5)]).filter(Boolean);
  const per = 6, sheet = path.join(out, 'sheet.jpg');
  ff(['-y', '-loglevel', 'error', '-framerate', '1', '-i', path.join(out, 'shot-%03d.jpg'), '-vf', `scale=320:-2,pad=iw+6:ih+6:3:3:white,tile=${per}x${Math.ceil(shots.length / per)}`, '-frames:v', '1', '-q:v', '4', sheet]);
  d.prepare('UPDATE studies SET folder = ?, palette = ? WHERE id = ?').run(out, [...new Set(palette)].join(' '), id);
  const lens = shots.map(s => s.end - s.start);
  fs.writeFileSync(path.join(out, 'study.md'), [`# Study #${id}: ${title}`, '', `Source: ${path.resolve(video)}`, `Length ${seconds.toFixed(1)} s, ${shots.length} shots, ${(cuts.length / seconds * 60).toFixed(1)} cuts a minute, average shot ${(seconds / shots.length).toFixed(2)} s (shortest ${Math.min(...lens).toFixed(2)}, longest ${Math.max(...lens).toFixed(2)}).`,
    `Palette (dark to light, from shot averages): ${palette.join(' ')}`, '', 'Contact sheet: sheet.jpg (shots in reading order, six to a row).', '',
    '| Shot | Start | End | Colour | Note |', '|---|---|---|---|---|', ...shots.map(s => `| ${s.n} | ${s.start.toFixed(2)} | ${s.end.toFixed(2)} | ${s.colour} | |`), '',
    `Next: node scripts/brain.mjs crew ${id}`].join('\n'));
  B.log(d, 'study', title, shots.length + ' shots');
  say(`Study #${id}: ${shots.length} shots in ${seconds.toFixed(1)} s (${(cuts.length / seconds * 60).toFixed(1)} cuts a minute). Palette ${palette.join(' ')}.`, `Folder: ${out}  (sheet.jpg, one frame per shot, study.md)`, `Next: node scripts/brain.mjs crew ${id}`);
}

function crew(s) {
  say(`# Study #${s.id}: ${s.title}`, `${s.shots} shots, ${s.cuts_per_min} cuts a minute, average shot ${s.avg_shot} s. Palette ${s.palette}. Folder ${s.folder}`, '',
    'Five agents, in order. Hand each to a subagent when the host has them, or do it yourself. The maker approves at the end of 2 and 5.', '',
    `1. SCOUT (observe). Open ${path.join(s.folder || '', 'sheet.jpg')} and the shot frames. For every shot write what it does: framing, lens, camera move, subject, light, transition, text on screen, sound if known. Record each: node scripts/brain.mjs shot ${s.id} <n> "...". Quote what you see, never guess what you cannot see.`,
    `   Then split the study by department, the way a crew works: each head gets only their part, in their own terms. look (art director): world, shapes, palette ${s.palette}. camera (cinematographer): framing, lens, moves. light (gaffer): key, contrast, time of day. edit (editor): ${s.cuts_per_min} cuts a minute, ${s.avg_shot} s a shot, transitions. sound (sound designer): music, effects, voice, from the audio. finish (finisher): grade, grain, captions. Write these to study.md under one heading each; node scripts/agents.mjs brief <stage> <folder> gives each department its full brief.`,
    `2. MATCHER (plan). Turn the Scout's notes into look words and search: node scripts/find.mjs "<medium, era, mood>"; node scripts/find.mjs --like <best>. Pick one main style and at most two for mixing. Save: node scripts/brain.mjs match ${s.id} <slug,slug> --borrow "<what to take: pace, palette, a move, a structure>". Show the maker the match and the borrow list, and wait for a yes.`,
    `3. BUILDER (produce). Build the maker's own version, never a copy: their subject, invented people, the borrowed pace (${s.avg_shot} s a shot), structure and palette. Route by what it is:`,
    '   - Motion graphics, explainer, title or edit from a video: the openmotion-recreate skill if installed, with the study folder as reference.',
    '   - Web or code animation, a site section or interaction: the reanimate skill if installed.',
    '   - Any style in this library: node scripts/find.mjs --video <match> --subject "..." --seconds <n> and the video steps in SKILL.md, using the study\'s shot timings as the shot list.',
    '   - Shot-by-shot direction of a long film: the shot-director skill if installed, fed the Scout\'s notes.',
    '4. CRITIC (review, never the same agent as the Builder). Render the rebuild\'s frames at the same moments (node scripts/render.mjs film.html sheet.jpg --still <times>) and compare with the study sheet shot by shot: pace, framing, palette, the borrowed moves. Send concrete corrections back to the Builder. After two rejected rounds, stop and ask the maker.',
    `5. ARCHIVIST (publish). Record what worked and what did not: node scripts/brain.mjs lesson "<one reusable practice>" --source "study ${s.id}". If no library style fitted, propose one: node scripts/brain.mjs propose-style <new-slug> --like <closest> --look "<the look in 20-40 words>" --why "study ${s.id}". Note the maker's verdict: node scripts/brain.mjs note loved|rejected "..." --about <slug>.`);
}

async function selfTest() {
  const os = await import('os'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'brain-test-'));
  process.env.STYLE_BRAIN = tmp;
  const B = await import('./brain-store.js?test'), d = await B.open(), ok = (c, m) => { if (!c) { console.error('FAIL ' + m); process.exit(1) } };
  B.remember(d, 'loved', 'the tintype border', { about: 'tintype' }); B.remember(d, 'rejected', 'globe hid the lighthouse', { about: 'snow-globe' }); B.remember(d, 'rejected', 'again', { about: 'snow-globe' });
  ok(B.recall(d, 'lighthouse')[0].about === 'snow-globe', 'recall finds by words');
  const T = B.taste(d); ok(T[0].key === 'tintype' && T.at(-1).key === 'snow-globe' && T.at(-1).score <= -1.9, 'taste ranks');
  B.vote(d, 'old-pick', true, Date.now() - 60 * 86400000); ok(B.taste(d).find(t => t.key === 'old-pick').yes < 0.3, 'taste decays');
  B.propose(d, 'Keep the subject inside the globe.', 'test'); B.propose(d, 'Keep the subject inside the globe.', 'test');
  ok(B.lessons(d, 'proposed').length === 1 && B.lessons(d).length === 0, 'lessons wait for approval, no duplicates');
  B.proposeStyle(d, 'brain-test-style', 'tintype', { look: 'test look', name: 'Brain test' }, 'test');
  const S0 = [{ slug: 'tintype', name: 'Tintype', section: 'Photography', group: 'g', look: 'old' }], P0 = { styles: { tintype: ['r', 's', 'm', 0, 'own', 'not'] } };
  ok((await B.withBrain(S0, P0)).S.length === 1, 'proposed styles stay out of the library');
  d.prepare("UPDATE styles SET status = 'active'").run();
  const { S, P } = await B.withBrain(S0, P0); ok(S.length === 2 && S[1].look === 'test look' && P.styles['brain-test-style'][4] === 'test look' && P.styles['brain-test-style'][5] === 'not', 'active styles join with a plan of their own');
  d.close(); fs.rmSync(tmp, { recursive: true, force: true });
  console.log('brain self-test: ok');
}
