#!/usr/bin/env node
// The brain: memory that lasts, taste that learns, reference videos studied frame by frame, and a library that grows.
// See "The brain" in SKILL.md. Everything is local (one SQLite file, see brain-store.js); nothing here spends credits or posts.
//   node scripts/brain.mjs status                          what the brain holds, what waits for the maker
//   node scripts/brain.mjs recall [words]                  read this first on every job: memory, approved lessons, taste
//   node scripts/brain.mjs note <type> "text" [--about <slug|pick>] [--source x]
//        types: loved, rejected (both vote on taste), lesson-seen, fact, decision, gap (a style the user wanted and the library lacks)
//   node scripts/brain.mjs study <video file or link> [--title "..."] [--threshold 0.3] [--out <folder>]
//        downloads a link with its thumbnail and stats, cuts at every shot, transcribes every word with its time, measures pace,
//        loudness and palette, and writes study.md: the numbers, the script back, shot by shot, and the breakdown to fill
//   node scripts/brain.mjs spec <study id>                 the measured numbers
//   node scripts/brain.mjs compare <study id> <your video> the same measures on your video, side by side; exit 2 if any misses
//   node scripts/brain.mjs adopt <study id> <channel folder>   lock the format for every future video of that channel
//   node scripts/brain.mjs crew <study id>                 the five agents that turn a study into a rebuild, and what each does
//   node scripts/brain.mjs shot <study id> <n> "what the shot does"     the Scout's notes, one per shot
//   node scripts/brain.mjs match <study id> <slug,slug> [--borrow "what to take from it"]
//   node scripts/brain.mjs lesson "practice" [--source x]  the Archivist proposes; the maker approves or rejects
//   node scripts/brain.mjs approve lesson|style <id|slug>   node scripts/brain.mjs reject lesson|style <id|slug>
//   node scripts/brain.mjs propose-style <slug> --like <slug> --look "..." [--name ..] [--section ..] [--group ..]
//        [--own "one example picture"] [--move "the key moment"] [--avoid ..] [--not ..] [--why ..]   (the rest of the plan comes from --like)
//   node scripts/brain.mjs goal ["the goal" --by <date>]   what all the work aims at (results come in from loop.mjs result)
//   node scripts/brain.mjs suggest                         the goal, the latest results, what is working and what is not, what to build or fix next
//   node scripts/brain.mjs export                          active brain styles, to merge into the library for everyone
//   node scripts/brain.mjs test                            self-check in a throwaway brain
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';

const a = process.argv.slice(2), opt = k => { const i = a.indexOf(k); return i < 0 ? null : a.splice(i, 2)[1] };
if (a[0] === 'test') { await selfTest(); process.exit(0) }
const B = await import('./brain-store.js'), S = await import('./study.js');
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
  const v = a[1]; if (!v || !(/^https?:\/\//.test(v) || fs.existsSync(v))) fail('Give a video file or a link.');
  study(v);
} else if (cmd === 'spec') {
  const s = d.prepare('SELECT * FROM studies WHERE id = ?').get(+a[1]); if (!s) fail('No study #' + a[1]);
  console.log(JSON.stringify(JSON.parse(s.notes || '{}'), null, 2));
} else if (cmd === 'compare') {
  const s = d.prepare('SELECT * FROM studies WHERE id = ?').get(+a[1]), v = a[2];
  if (!s || !v || !fs.existsSync(v)) fail('Use: brain.mjs compare <study id> <your video>');
  const ref = JSON.parse(s.notes || '{}').spec; if (!ref) fail('Study #' + s.id + ' was made before 3.7.0; study the reference again.');
  const tmp = fs.mkdtempSync(path.join((await import('os')).tmpdir(), 'compare-'));
  const mine = S.measure(path.resolve(v), tmp, { frames: true }), r = S.compare(ref, mine.spec);
  say(`# ${path.basename(v)} against study #${s.id} (${s.title})`, '', '| Measure | Reference | Yours | Match |', '|---|---|---|---|',
    ...r.rows.map(([k, x, y, ok]) => `| ${k} | ${x ?? '-'} | ${y ?? '-'} | ${ok == null ? 'not measured' : ok ? 'yes' : 'NO'} |`), '',
    r.pass ? 'PASS on every measured number. Now compare the two contact sheets shot by shot: ' + path.join(s.folder, 'sheet.jpg') + ' and ' + path.join(tmp, 'sheet.jpg')
      : 'FAIL: fix every NO before showing the maker. Your contact sheet: ' + path.join(tmp, 'sheet.jpg'));
  B.remember(d, 'check', `${path.basename(v)} vs study #${s.id}: ${r.pass ? 'pass' : 'fail on ' + r.rows.filter(x => x[3] === false).map(x => x[0]).join(', ')}`, { source: 'compare' });
  process.exitCode = r.pass ? 0 : 2;
} else if (cmd === 'adopt') {
  const s = d.prepare('SELECT * FROM studies WHERE id = ?').get(+a[1]), dir = a[2];
  if (!s || !dir || !fs.existsSync(dir)) fail('Use: brain.mjs adopt <study id> <channel folder>');
  const n = JSON.parse(s.notes || '{}'), ref = n.spec || {};
  fs.copyFileSync(path.join(s.folder, 'study.md'), path.join(dir, 'reference.md'));
  const rule = `\n## Reference format (locked from study #${s.id}: ${s.title})\nEvery video follows reference.md: ${ref.seconds} s, ${ref.width}x${ref.height}, ${ref.avg_shot} s a shot, ${ref.cuts_per_min} cuts a minute${ref.wpm ? ', ' + ref.wpm + ' words a minute, ' + ref.hook_words_3s + ' words in the first 3 s' : ''}${ref.lufs != null ? ', ' + ref.lufs + ' LUFS' : ''}, palette ${(ref.palette || []).join(' ')}.\nOnly the subject and the invented characters change. A video is not shown to the maker until: node scripts/brain.mjs compare ${s.id} <video> passes.\n`;
  fs.appendFileSync(path.join(dir, 'formula.md'), rule);
  const cj = path.join(dir, 'channel.json'); if (fs.existsSync(cj)) { const j = JSON.parse(fs.readFileSync(cj, 'utf8')); j.reference = { study: s.id, title: s.title, source: s.source }; fs.writeFileSync(cj, JSON.stringify(j, null, 2) + '\n') }
  B.remember(d, 'decision', `Channel ${path.basename(path.resolve(dir))} locked to the format of study #${s.id} (${s.title}).`, { source: 'adopt' });
  say(`Locked. ${dir}/reference.md and formula.md now hold the format; every new video there must pass compare ${s.id}.`);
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
} else if (cmd === 'goal') {
  const by = opt('--by'), text = a.slice(1).join(' ');
  if (!text) { const G = d.prepare("SELECT * FROM memory WHERE type = 'goal' ORDER BY at DESC").all(); say(G.length ? G.map(g => `#${g.id} ${g.text}`).join('\n') : 'No goal yet. Set one: node scripts/brain.mjs goal "100k views a month on Shorts" --by 2027-03-01'); }
  else say('Goal #' + B.remember(d, 'goal', text + (by ? ' (by ' + by + ')' : ''), { source: 'maker' }) + ' set. Every suggestion now aims at it.');
} else if (cmd === 'suggest') {
  const out = [], T = B.taste(d), picks = T.filter(t => t.key.startsWith('pick:')), name = k => k.replace(/^pick:/, '').replace(':', ' = ');
  const goals = d.prepare("SELECT text FROM memory WHERE type = 'goal' ORDER BY at DESC").all(), res = d.prepare("SELECT text FROM memory WHERE type = 'result' ORDER BY at DESC LIMIT 5").all();
  if (goals.length) say('Goal: ' + goals.map(g => g.text).join('; '));
  if (res.length) say('Latest results:', ...res.map(r => '  ' + r.text));
  if (picks.some(t => t.score > 0)) say('Working (keep it): ' + picks.filter(t => t.score > 0).slice(0, 6).map(t => name(t.key)).join(', '));
  if (picks.some(t => t.score < 0)) say('Not working (drop it): ' + picks.filter(t => t.score < 0).slice(-6).map(t => name(t.key)).join(', '));
  if (goals.length && !res.length) out.push('No results yet: post, then log the numbers at 2, 7 and 28 days (loop.mjs result) so the brain can see what works.');
  if (res.length) out.push('Next video: node scripts/loop.mjs next <channel> keeps what works and tests one change.');
  for (const t of T.filter(t => t.score <= -1.5 && !t.key.startsWith('pick:'))) out.push(`Fix ${t.key}: rejected more than loved. Re-read its look, test a picture, propose-style ${t.key} --look "...".`);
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

function study(src) {
  const th = +(opt('--threshold') || 0.3), named = opt('--title'), outOpt = opt('--out');
  const id = Number(d.prepare('INSERT INTO studies(title, source, at) VALUES (?,?,?)').run(named || src, src, Date.now()).lastInsertRowid);
  const out = outOpt || B.dir('studies', String(id));
  let video = src, thumb = null, info = {};
  try {
    if (/^https?:\/\//.test(src)) ({ video, thumb, info } = S.fetchLink(src, out));
    else video = path.resolve(src);
    var { spec, shots, lines } = S.measure(video, out, { threshold: th });
  } catch (e) { d.prepare('DELETE FROM studies WHERE id = ?').run(id); fail(e.message) }
  const title = named || info.title || path.basename(video).replace(/\.[^.]+$/, '');
  d.prepare('UPDATE studies SET title = ?, folder = ?, seconds = ?, shots = ?, cuts_per_min = ?, avg_shot = ?, palette = ?, notes = ? WHERE id = ?')
    .run(title, out, spec.seconds, spec.shots, spec.cuts_per_min, spec.avg_shot, spec.palette.join(' '), JSON.stringify({ spec, info, thumb, video }), id);
  const ins = d.prepare('INSERT INTO shots(study, n, start, end, colour, frame, note) VALUES (?,?,?,?,?,?,?)');
  for (const s of shots) ins.run(id, s.n, s.start, s.end, s.colour, s.frame || null, null);
  const k = (x, u = '') => x == null ? 'not measured' : x + u;
  fs.writeFileSync(path.join(out, 'study.md'), [
    `# Study #${id}: ${title}`, '', `Source: ${src}` + (info.by ? `  by ${info.by}` : ''),
    info.views != null ? `Performance: ${info.views} views, ${k(info.likes)} likes, ${k(info.comments)} comments${info.followers ? ', channel ' + info.followers + ' followers' : ''}, posted ${k(info.date)}.` : '',
    thumb ? `Thumbnail: ${path.basename(thumb)}` : 'Thumbnail: none downloaded (take the cover frame from the post).', '',
    '## Measured (a copy must hit these; brain.mjs compare checks them)', '',
    `- Length ${spec.seconds} s, ${spec.width}x${spec.height} (${spec.aspect}), ${spec.fps} fps.`,
    `- ${spec.shots} shots, ${spec.cuts_per_min} cuts a minute, average shot ${spec.avg_shot} s (shortest ${spec.shortest}, longest ${spec.longest}), first cut at ${k(spec.first_cut, ' s')}, ${spec.flash_cuts} flash cuts under 0.3 s.`,
    `- Camera moves that change the framing without a cut: ${spec.moves} (${spec.moves_per_min} a minute, at ${(spec.move_times || []).map(t => t.toFixed(1)).join(", ")} s). Framing changes in all: ${spec.framing_per_min} a minute.`,
    `- Words: ${k(spec.words)} in all, ${k(spec.wpm)} a minute, ${k(spec.hook_words_3s)} in the first 3 s${spec.hook ? ': "' + spec.hook + '"' : ''}.`,
    `- Sound: ${spec.audio ? `loudness ${k(spec.lufs, ' LUFS')}, ${spec.pauses} pauses, music ${spec.transcribed ? (spec.music_heard ? 'heard' : 'not heard by the transcriber (listen to be sure)') : 'not checked'}` : 'no audio track'}.`,
    `- Palette (dark to light, shot averages): ${spec.palette.join(' ')}`, '',
    '## The script back, with times', '', ...(lines.length ? lines.map(l => `- ${l.t.toFixed(1)} s: ${l.text}`) : ['(no words transcribed)']), '',
    '## Shot by shot (frames: shot-NNN.jpg, all of them on sheet.jpg; strip.jpg has a frame every half second with its time)', '', '| Shot | Start | End | Colour | Said | What it shows and does |', '|---|---|---|---|---|---|',
    ...shots.map(s => `| ${s.n} | ${s.start} | ${s.end} | ${s.colour} | ${(s.said || '').replace(/\|/g, '/')} | |`), '',
    '## Breakdown (the Scout fills every heading; each claim points at a time, a shot or a number above)', '',
    '### Hook (0 to 3 s): the first picture, the first words, why a thumb stops', '',
    '### Story technique: the shape (question, stakes, turns, payoff), each beat with its time, and the rehooks', '',
    '### Words: sentence length, person (you, I, they), tense, the repeated phrases, how numbers are said', '',
    '### Voice: who speaks, pace, tone, pauses, emphasis', '',
    '### Music and sound effects: what plays, where it changes, which hits land on which cut or word', '',
    '### Visual world: medium, characters, shapes, palette, light, camera size and moves, how a frame is built', '',
    '### Effects and transitions: every kind used and how often (zooms, shakes, flashes, whips, slow motion, overlays)', '',
    '### Text on screen: captions (font, size, words at a time, colour, position), labels, arrows', '',
    '### Thumbnail and title: what they promise, the words, the faces or objects, the colours, how they match the hook', '',
    '### Why it works: the three to five reasons, each tied to a time or a number, and what the comments say', '',
    '### Copy exactly / change to make it ours', '', 'Copy exactly: the numbers above, the structure, the layers, the pacing. Change: the subject, the people (invented), the words. Never the footage, the music, the characters or the text.', '',
    `Next: node scripts/brain.mjs crew ${id}`].filter(x => x !== '').join('\n').replace(/\n(#+ )/g, '\n\n$1'));
  B.log(d, 'study', title, spec.shots + ' shots');
  say(`Study #${id}: ${title}`, `${spec.seconds} s, ${spec.shots} shots (${spec.cuts_per_min} cuts a minute), ${spec.wpm ? spec.wpm + ' words a minute, ' : ''}palette ${spec.palette.join(' ')}.`,
    `Folder: ${out}  (study.md, sheet.jpg, strip.jpg, a frame per shot${spec.transcribed ? ', words.json' : ''}${thumb ? ', the thumbnail' : ''})`, `Next: node scripts/brain.mjs crew ${id}`);
}

function crew(s) {
  const n = JSON.parse(s.notes || '{}'), spec = n.spec || {};
  say(`# Study #${s.id}: ${s.title}`, `${s.shots} shots, ${s.cuts_per_min} cuts a minute, average shot ${s.avg_shot} s${spec.wpm ? ', ' + spec.wpm + ' words a minute' : ''}. Folder ${s.folder}`, '',
    'Five agents, in order. Hand each to a subagent when the host has them, or do it yourself. The maker approves at the end of 2 and 5.', '',
    `1. SCOUT (study every layer). Read ${path.join(s.folder || '', 'study.md')}, open sheet.jpg, the shot frames${n.thumb ? ' and the thumbnail' : ''}. Then watch and listen to the video with the host's video tools (TikTok, Instagram or YouTube watch-and-ask, or open the file) for what files cannot show: the music, the effects, the tone of voice, the captions in motion, and read the top comments. Fill every heading under "Breakdown" in study.md, each claim tied to a time, a shot or a number. Note each shot too: node scripts/brain.mjs shot ${s.id} <n> "...". Quote what you see and hear; mark anything unsure as unsure.`,
    `   Then split it by department, the way a crew works, each head getting only their part: look (art director), camera (cinematographer), light (gaffer), edit (editor), sound (sound designer), finish (finisher), captions, thumbnail. node scripts/agents.mjs brief <stage> <folder> gives each department its full brief.`,
    `2. MATCHER (find the tool, then the look). First: node scripts/toolbox.mjs pick "<the creator, the format, the medium>". A skill made for exactly this format is the Builder's tool, ahead of any library style. Library styles (node scripts/find.mjs "<medium, mood>") only fill what that skill lacks. Save: node scripts/brain.mjs match ${s.id} <skill or slug> --borrow "<what to copy>". Show the maker the breakdown, the tool and the plan, and wait for a yes.`,
    '3. BUILDER (make it exactly like this). When the maker asked for this format, every measured number, the story shape, the layers, the caption style and the pacing are copied; only the subject, the invented people and the words are theirs. Never the footage, music, characters or text. Use the matched skill (or openmotion-recreate, reanimate, shot-director, or this skill\'s video steps), with study.md as its brief and the shot table as the shot list.',
    `4. CRITIC (a different agent from the Builder). node scripts/brain.mjs compare ${s.id} <their video> must PASS; then compare the two contact sheets shot by shot and the thumbnail with the reference. Send the Builder concrete fixes. After two rejected rounds, stop and ask the maker.`,
    `5. ARCHIVIST. If the maker wants this format from now on: node scripts/brain.mjs adopt ${s.id} <channel folder>. Propose one lesson: node scripts/brain.mjs lesson "..." --source "study ${s.id}". Record the verdict: node scripts/brain.mjs note loved|rejected "..." --about <skill or slug>, and node scripts/toolbox.mjs used <skill> loved|rejected.`);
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
  ok(B.learnResult(d, { title: 'v1', channel: 'c', at: '7d', score: 1.8, picks: { hook: 'question', look: 'tintype' }, result: { views: 9000 } }) === 'won' && B.taste(d).some(t => t.key === 'pick:hook:question' && t.score > 0), 'results vote on the picks');
  ok(B.learnResult(d, { title: 'v2', channel: 'c', score: 0.5, picks: { hook: 'shock' }, result: {} }) === 'lost' && B.taste(d).some(t => t.key === 'pick:hook:shock' && t.score < 0), 'losing picks lose');
  const St = await import('./study.js');
  const ref = { seconds: 44, aspect: 0.563, avg_shot: 3.7, cuts_per_min: 15, moves_per_min: 19, framing_per_min: 34, first_cut: 1.6, wpm: 166, hook_words_3s: 8, lufs: -14, music_heard: false, transcribed: true, palette: ['#3D444C', '#8C98A5'] };
  ok(St.compare(ref, { ...ref, wpm: 170, palette: ['#3E454D', '#8A97A4'] }).pass, 'a close copy passes');
  const bad = St.compare(ref, { ...ref, aspect: 1.778, wpm: 120 }); ok(!bad.pass && bad.rows.filter(r => r[3] === false).length === 2, 'a different shape and pace fail');
  const F = Array.from({ length: 60 }, (_, i) => ({ t: i / 30, s: i === 30 ? 0.15 : 0.01 })); ok(St.spikes(F).length === 1 && Math.abs(St.spikes(F)[0] - 1) < 0.01, 'a soft cut between similar shots is found');
  d.close(); fs.rmSync(tmp, { recursive: true, force: true });
  console.log('brain self-test: ok');
}
