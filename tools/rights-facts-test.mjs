// node tools/rights-facts-test.mjs [scripts folder]   one rights choice per project, and facts checked before the voice in every mode.
// Every planted fault is its own line; each has a good piece beside it that must pass untouched. No internet, no voice tool. Run by harness-test.mjs.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirs, fixtureSkill, hostLine, newChat, say as typed } from './maker-says.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), SC = path.join(fixtureSkill(path.join(path.resolve(process.argv[2] || path.join(here, '..', 'plugin', 'skills', 'odysseus', 'scripts')), '..')), 'scripts');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rights facts ')), cfg = path.join(tmp, 'cfg'), chats = dirs.claude; fs.mkdirSync(chats, { recursive: true });
const ENV = { ...process.env, ODYSSEUS_BRAIN: path.join(tmp, 'brain'), CLAUDE_CONFIG_DIR: cfg, CLAUDE_CODE_SESSION_ID: '', CLAUDECODE: '' };
const run = (s, a, env = {}) => { const q = spawnSync(process.execPath, [path.join(SC, s), ...a], { cwd: tmp, encoding: 'utf8', timeout: 240000, env: { ...ENV, ...env } }); return { s: q.status, t: (q.stdout || '') + (q.stderr || '') } };
let bad = 0, n = 0; const T = (name, ok, r) => { n++; if (!ok) bad++; console.log((ok ? 'ok    ' : 'FAIL  ') + name + (ok ? '' : '\n' + (typeof r === 'string' ? r : r ? `exit ${r.s}\n${r.t}` : '').slice(0, 1500))) };
const W = (d, f, t) => { const p = path.join(d, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); return p }, J = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const project = title => { const r = run('project.mjs', ['new', title, '--in', tmp]); return { d: ((r.t.match(/^Made (.+)$/m) || [])[1] || '').trim(), r } };
const HEAD = '# Rights\n\n| Asset | Kind | Source | Licence | Proof | Credit |\n|---|---|---|---|---|---|\n', LABELS = '\n## Labels\n\n**AI made or changed something that looks real:** no\n\n**Paid promotion, free product or affiliate links:** no\n';
const sheet = (d, ...rows) => W(d, 'rights.md', HEAD + rows.map(r => '| ' + r.join(' | ') + ' |').join('\n') + '\n' + LABELS);
const film = path.join(tmp, 'film.mp4'); spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=s=160x90:r=24:d=1', '-pix_fmt', 'yuv420p', film]);
const log = (id, ...es) => { newChat(id); es.forEach(e => hostLine(id, e)); }, user = (t, x = {}) => ({ type: 'user', message: { role: 'user', content: t }, ...x });
const choose = (d, words, sid) => run('rights.mjs', ['--choose', 'copyrighted', '--project', d, '--words', words], sid ? { CLAUDE_CODE_SESSION_ID: sid } : {});
const release = d => run('rights.mjs', ['--release', d]);
const CLEAN = [['bed.mp3', 'music', 'YouTube Audio Library', 'free, no credit needed', 'screenshot 2026-12-04', '-'], ['boom.wav', 'sound', 'Freesound', 'CC0', 'https://freesound.org/s/2', '-'], ['harbour.jpg', 'image', 'Wikimedia Commons', 'CC BY 4.0', 'file page', 'Photo: J. Smith, CC BY 4.0'], ['Inter.ttf', 'font', 'rsms.me/inter', 'SIL Open Font License 1.1', 'https://rsms.me/inter', '-'], ['clip.mp4', 'footage', 'my phone', 'my own', '-', '-']];
const FILES = { 'bed.mp3': 'assets/music/bed.mp3', 'boom.wav': 'sound/boom.wav', 'harbour.jpg': 'assets/harbour.jpg', 'Inter.ttf': 'assets/fonts/Inter.ttf', 'clip.mp4': 'make/clip.mp4' };
const filmed = (title, swap = {}, drop = '') => { const { d, r } = project(title); run('project.mjs', ['policy', d, '--credit-ok', 'yes']); for (const f of Object.values(FILES)) W(d, f, 'x'); sheet(d, ...CLEAN.filter(c => c[0] !== drop).map(c => swap[c[0]] ? c.map((x, i) => i === 3 ? swap[c[0]] : x) : c)); return { d, r } };
try {
  // ---- A. one rights choice per project
  { const { d, r } = filmed('clean film'), x = release(d);
    T('rights, good: a clean project passes untouched, with one line in the log', x.s === 0 && /Rights: copyright free/.test(x.t) && /5 items/.test(x.t), x);
    T('rights: nothing chosen is copyright free, said when the project is made and in its status', /Rights: copyright free/.test(r.t) && /Rights: copyright free/.test(run('project.mjs', ['status', d]).t), r);
    T('rights: the choice is one of the questions asked once at the start', /copyright free/i.test(run('project.mjs', ['questions']).t));
    T('rights: every agent brief carries the same choice', ['sound', 'look'].every(k => /Rights: copyright free/.test(run('agents.mjs', ['brief', k, d, '--force']).t)), run('agents.mjs', ['brief', 'sound', d, '--force'])); }
  { const { d } = filmed('nc sound', { 'boom.wav': 'CC BY-NC 4.0' }), x = release(d);
    T('rights, planted: one non-commercial sound blocks release, named with what is wrong', x.s === 2 && /boom\.wav/.test(x.t) && /non-commercial/i.test(x.t) && /--choose copyrighted/.test(x.t) && !/bed\.mp3|harbour|Inter/.test(x.t), x);
    fs.copyFileSync(film, W(d, 'out/film.mp4', '')); const h = run('framegate.mjs', ['handover', path.join(d, 'out', 'film.mp4'), '--project', d]);
    T('rights, planted: the hand-over every film goes through says so by itself', h.s === 2 && /NOT READY TO SEND:[^\n]*boom\.wav[^\n]*non-commercial/i.test(h.t), h);
    W(d, 'out/thumb.jpg', 'x'); const p = run('project.mjs', ['stage', 'package', d]), q = run('project.mjs', ['stage', 'publish', d]);
    T('rights, planted: the package and publish stages name the item', /boom\.wav/.test(JSON.parse(p.t).stage.note) && /boom\.wav/.test(JSON.parse(q.t).stage.note), p); }
  { const { d } = filmed('font no row', {}, 'Inter.ttf'), x = release(d);
    T('rights, planted: one font with no licence row blocks release', x.s === 2 && /Inter\.ttf[^\n]*no licence row/.test(x.t) && !/boom|bed\.mp3/.test(x.t), x); }
  { const all = [['bed.mp3', 'All rights reserved', 'song'], ['harbour.jpg', 'CC BY-NC-SA 3.0', 'picture'], ['clip.mp4', 'Standard YouTube licence', 'footage'], ['Inter.ttf', 'free for personal use', 'font']].map(([f, l, k]) => { const { d } = filmed('bad ' + k, { [f]: l }), x = release(d); return x.s === 2 && x.t.includes(f) ? '' : f + ': ' + x.t }).filter(Boolean);
    T('rights, planted: music, a picture, footage and a font each block on the same choice', !all.length, all.join('\n')); }
  { const { d } = filmed('short cut'); fs.mkdirSync(path.join(d, 'short', 'sound'), { recursive: true }); W(d, 'short/sound/boom.wav', 'x'); const x = release(path.join(d, 'short')); T('rights, good: a Short cut inside a project stands under the project\'s own sheet and choice', x.s === 0, x); }
  { const { d } = filmed('model'); W(d, 'make/local-run.json', JSON.stringify({ models: ['minimax-h3.safetensors'] })); const x = release(d);
    T('rights, planted: an AI model that made a shot and has no licence row blocks release', x.s === 2 && /minimax-h3/.test(x.t), x); }
  { const { d } = filmed('assistant'), said = "I know it is copyrighted, use the song, I take the risk"; W(d, 'assets/music/hit.mp3', 'x'); fs.appendFileSync(path.join(d, 'rights.md'), ''); sheet(d, ...CLEAN, ['hit.mp3', 'music', 'a record', 'All rights reserved', '-', '-']);
    log('chat-1', user('make me a film about a harbour'), user(said, { isSidechain: true }), { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', content: said }] } }, { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: said }] } });
    const x = choose(d, said, 'chat-1');
    T('rights, planted: an assistant writing the choice itself is refused, and nothing is recorded', x.s === 2 && /not in (anything|any message) the maker wrote/i.test(x.t) && !J(path.join(d, 'project.json')).rights && release(d).s === 2, x);
    const c = choose(d, said, 'no-such-chat'); T('rights, planted: from an assistant whose chat cannot be read, the maker is asked to run it', c.s === 2 && /maker/.test(c.t) && /terminal/.test(c.t), c);
    const e = choose(d, 'please keep it all copyright free'); T('rights, planted: words that ask for copyright free are no yes to copyrighted', e.s === 2, e);
    const v = choose(d, 'yes'); T('rights, planted: a bare yes is no knowing choice', v.s === 2, v);
    const pj = path.join(d, 'project.json'), P = J(pj); fs.writeFileSync(pj, JSON.stringify({ ...P, rights: { choice: 'copyrighted' } })); const y = release(d);
    T('rights, planted: the choice typed into project.json by hand does not count', y.s === 2 && /hit\.mp3/.test(y.t) && /project\.json/.test(y.t), y);
    fs.writeFileSync(pj, JSON.stringify({ ...P, rights: { choice: 'copyrighted', words: said, date: '2026-12-21', how: 'their message in this chat', chat: 'chat-1' }, overrides: [{ date: '2026-12-21', stage: 'rights', by: 'rights.mjs --choose', because: said }] })); const z = release(d);
    T('rights, planted: a full record typed by hand is still held against the chat it names', z.s === 2 && /hit\.mp3/.test(z.t), z);
    fs.writeFileSync(pj, JSON.stringify(P)); log('chat-2', user('ok. ' + said + '. Thanks!'));
    const g = choose(d, said, 'chat-2'), k = release(d);
    T('rights, good: a maker\'s own choice is recorded with the risk said in plain words', g.s === 0 && /risk/i.test(g.t) && /take down|taken down/.test(g.t) && J(pj).rights === 'copyrighted' && J(pj).rightsSaid.words === said, g);
    T('rights, good: and release goes on, naming what is copyrighted and whose choice it was', k.s === 0 && /maker's own choice/.test(k.t) && /hit\.mp3/.test(k.t) && !/strike/.test(k.t), k);
    const st = run('project.mjs', ['status', d]); T('rights, good: the choice stands in the project\'s status', /Rights: copyrighted material/.test(st.t) && st.t.includes(said), st);
    const b = run('rights.mjs', ['--choose', 'free', '--project', d]); T('rights, good: the way back to copyright free', b.s === 0 && release(d).s === 2, b);
    log('chat-4', { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't9', content: 'x' }] }, toolUseResult: { answers: { 'Copyright free only?': 'I choose copyrighted material, and I know the risk' } } });
    const forged = choose(d, 'I choose copyrighted material, and I know the risk', 'chat-4'); T('rights, planted: an answer to a question nobody asked in the chat is refused', forged.s !== 0, forged);
    log('chat-3', { type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 't1', name: 'AskUserQuestion', input: { questions: [{ question: 'Copyright free only?' }] } }] } }, { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'x' }] }, toolUseResult: { answers: { 'Copyright free only?': 'I choose copyrighted material, and I know the risk' } } });
    const a = choose(d, 'I choose copyrighted material, and I know the risk', 'chat-3'); T('rights, good: an answer the maker picked when asked counts as their words', a.s === 0, a); }
  { const m = spawnSync(process.execPath, ['--input-type=module', '-e', `const S = await import(${JSON.stringify(pathToFileURL(path.join(SC, 'stock.mjs')).href)}); console.log(JSON.stringify([S.judge('CC BY-NC 4.0', false), S.judge('CC BY-NC 4.0', false, { copyrighted: true }), S.judge('CC BY 4.0', false)]))`], { encoding: 'utf8', env: ENV }); let v = []; try { v = JSON.parse(m.stdout) } catch {}
    T('rights: the stock search judges a licence by the same rule and the same choice', !!v[0]?.stop && !v[1]?.stop && !v[2]?.stop, m.stdout + m.stderr);
    const lib = path.join(tmp, 'lib'); W(lib, 'licences.csv', 'file,licence,source,commercial\nx.wav,CC BY-NC 4.0,a site,no\n'); spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=d=1', path.join(lib, 'x.wav')]); const q = run('music.mjs', ['find', lib]);
    T('rights: and so does the music pick', q.s !== 0 && /x\.wav/.test(q.t) && /non-commercial/i.test(q.t), q); }

  // ---- B. facts before the voice, in every mode
  const SRC = ['https://127.0.0.1:9/none', 'Puleo, Dark Tide, 2003'], F = (d, ...rows) => W(d, 'facts.md', '| Claim | Source 1 | Source 2 | Kind | Note |\n|---|---|---|---|---|\n' + rows.map(r => '| ' + r.join(' | ') + ' |').join('\n') + '\n');
  const ROWS = [['The molasses flood killed 21 people in Boston in 1919', ...SRC, 'primary', ''], ['The tank held 2.3 million gallons of molasses', ...SRC, 'primary', '']];
  const light = (name, script, rows, ...a) => { const d = path.join(tmp, name); fs.mkdirSync(d, { recursive: true }); W(d, 'script.txt', script); if (rows) F(d, ...rows); const r = run('light.mjs', [d, '--style', 'warli', ...a]); return { ...r, d } };
  const GOOD = 'In 1919 a flood of molasses hit Boston.\nIt killed twenty-one people.\nThe tank held 2.3 million gallons.\n';
  { const x = light('light good', GOOD, ROWS); T('facts, good: a light-mode script whose numbers match goes on to the voice question', x.s === 2 && /Which voice\?/.test(x.t) && /Facts:/.test(x.t) && !/STOPPED/.test(x.t), x); }
  { const x = light('light wrong', GOOD.replace('twenty-one', '25'), ROWS, '--voice', 'computer'); T('facts, planted: one wrong number in a light-mode script stops before the voice, the line quoted, the sheet\'s number beside it', x.s === 2 && /STOPPED before the voice/.test(x.t) && x.t.includes('It killed 25 people.') && /killed 21 people/.test(x.t) && !fs.existsSync(path.join(x.d, 'vo.wav')), x); }
  { const x = light('light words', GOOD.replace('twenty-one', 'thirty-one'), ROWS); T('facts, planted: a wrong number written in words is caught too', x.s === 2 && /STOPPED/.test(x.t) && /It killed thirty-one people\./.test(x.t), x); }
  { const x = light('light swapped', 'The tank held 1919 gallons of molasses.\n', ROWS); T('facts, planted: a real number put on the wrong claim is caught', x.s === 2 && /STOPPED/.test(x.t) && /The tank held 1919 gallons/.test(x.t), x); }
  { const x = light('light bare', 'The tower is 330 metres tall.\n', null); T('facts, planted: a claim with no fact sheet at all stops in light mode', x.s === 2 && /STOPPED/.test(x.t) && /The tower is 330 metres tall\./.test(x.t) && /facts\.md/.test(x.t), x); }
  { const x = light('light unsourced', GOOD, [[ROWS[0][0], '-', '', 'primary', ''], ROWS[1]]); T('facts, planted: a claim on the sheet with no source stops, the line quoted', x.s === 2 && /no source/.test(x.t) && /In 1919 a flood of molasses/.test(x.t), x); }
  { const x = light('light chatbot', GOOD, [[ROWS[0][0], 'ChatGPT', '', 'primary', ''], ROWS[1]]); T('facts, planted: a chatbot is no source here either', x.s === 2 && /no source/.test(x.t), x); }
  { const x = light('light story', 'Bridges rarely fall.\nOne small crack does it.\nHere are 10 ways to look.\n', null); T('facts, good: a script that claims nothing needs no fact sheet', /Which voice\?/.test(x.t) && !/STOPPED/.test(x.t), x); }
  { const f = path.join(tmp, 'server.mjs'); fs.writeFileSync(f, "import http from 'node:http'; const s = http.createServer((q, r) => r.end(q.url === '/ok' ? '<p>The molasses flood killed twenty-one people in Boston in 1919. The tank held 2,300,000 gallons.</p>' : '<p>The molasses flood killed 40 people in Boston in 1919.</p>')); s.listen(0, '127.0.0.1', () => console.log(s.address().port));");
    const ch = spawn(process.execPath, [f], { stdio: ['ignore', 'pipe', 'inherit'] }), port = await new Promise(r => ch.stdout.once('data', b => r(String(b).trim())));
    try { const u = p => `http://127.0.0.1:${port}/${p}`, x = light('light source', GOOD, [[ROWS[0][0], u('bad'), '', 'primary', ''], [ROWS[1][0], u('ok'), '', 'primary', '']]);
      T('facts, planted: a number that is not in its own source page stops, the script line quoted', x.s === 2 && /STOPPED/.test(x.t) && /21/.test(x.t) && /It killed twenty-one people\./.test(x.t), x);
      const y = light('light source ok', GOOD, ROWS.map(r => [r[0], u('ok'), '', 'primary', ''])); T('facts, good: the page says it (in words, or with commas) and the script goes on', /Which voice\?/.test(y.t) && !/STOPPED/.test(y.t), y);
    } finally { ch.kill() } }
  { const d = path.join(tmp, 'long'); fs.mkdirSync(d); W(d, 'script.txt', GOOD.replace('twenty-one', '25')); F(d, ...ROWS); const x = run('longform.mjs', [d, '--minutes', '1', '--style', 'warli', '--voice', 'computer']);
    T('facts, planted: the long-form road stops on the same wrong number', x.s === 2 && /STOPPED before the voice/.test(x.t) && x.t.includes('It killed 25 people.') && !fs.existsSync(path.join(d, 'voice-raw.wav')), x); }
  { const { d } = project('full mode'), script = t => W(d, 'script.txt', t), pj = path.join(d, 'project.json'); F(d, ...ROWS); fs.writeFileSync(pj, JSON.stringify({ ...J(pj), approved: { script: '2026-12-21' } }));
    script(GOOD.replace('twenty-one', '25')); typed('yes, make it', { shown: run('greenlight.mjs', ['sign', d]).t }); const g = run('greenlight.mjs', ['sign', d, '--words', 'yes, make it']);
    T('facts, planted: full mode, no Greenlight on a script with a wrong number (the yes every paid voice waits for)', g.s === 2 && g.t.includes('It killed 25 people.') && !fs.existsSync(path.join(d, 'greenlight.json')), g);
    const v = run('say.mjs', [d, '--voice', path.join(d, 'voice-script.txt')]); T('facts, planted: full mode, no script is written out for the voice tool either', v.s === 2 && /STOPPED before the voice/.test(v.t) && !fs.existsSync(path.join(d, 'voice-script.txt')), v);
    script(GOOD); typed('yes, make it', { shown: run('greenlight.mjs', ['sign', d]).t }); const s = run('greenlight.mjs', ['sign', d, '--words', 'yes, make it']); T('facts, good: the right script is signed', s.s === 0 && /Greenlight signed/.test(s.t), s);
    const w = run('say.mjs', [d, '--voice', path.join(d, 'voice-script.txt')]); T('facts, good: and written out for the voice', fs.existsSync(path.join(d, 'voice-script.txt')), w);
    fs.rmSync(path.join(d, 'facts.md')); const q = JSON.parse(run('project.mjs', ['stage', 'script', d]).t).stage; T('facts, planted: with the fact sheet gone the script stage does not pass in silence', q.state === 'started' && /facts\.md|fact sheet/.test(q.note), JSON.stringify(q)); }
} finally { fs.rmSync(tmp, { recursive: true, force: true }) }
console.log(bad ? `rights and facts: ${bad} of ${n} FAILED` : `rights and facts: ok (${n} checks)`); process.exit(bad ? 1 : 0);
