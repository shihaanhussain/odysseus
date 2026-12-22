// node scripts/studio.mjs test tree: the film tree on a finished film, a bare plan and a half-written project. Local only.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { boardShots } from './board-script.js';
import { openPage } from './browser.mjs';
import { serve, scan, inside } from './studio.mjs';
import { inbox, read } from './studio-store.mjs';
import { filmTree, readable, scenesOf, touches } from './studio-tree.mjs';
import { spoken, wordsReader } from './studio-tree-store.mjs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const TEMPLATE = '# Brief: Film\n\nThis is for ______ who want ______; after watching they will ______.\n\n**Who:** \n<!-- One kind of person -->\n\n**Where:** shorts\n\n**The idea in one sentence:** \n<!-- From guides/idea.md -->\n\n**Look:** \n\n**Post date:** \n';
const IDEAS = '# One idea per line. Score each 1-5:  idea | click 4 | make 3 | edge 5\nFilm\n';
const BUDGET = 'video clips, 5 s, 720p     | 12 | 140 | 3\nstart stills               | 12 | 30  | 2\nupscale finished film      | 1  | 200 | 1\n';
const beats = ['CONTEXT', 'LEAN', 'STAKES', 'STAKES', 'PEAK'];
const shotLine = n => '[0:' + String(n * 2 - 2).padStart(2, '0') + '] [' + beats[n % 5] + ']\nSEE: Picture ' + n + ' (at SPACE; -)\nSHOT: ' + ['EWS', 'CU', 'MS', 'WS'][n % 4] + ', still\nHEAR: Spoken line *' + n + '.*\n';
const boardRow = n => '| ' + String(n).padStart(2, '0') + ' | 0:' + String(n * 2 - 2).padStart(2, '0') + ' | 2 s | ' + beats[n % 5] + ' | ' + ['EWS', 'CU', 'MS', 'WS'][n % 4] + ', still | Picture ' + n + ' (at SPACE; -) | Spoken line *' + n + '.* |  |  |';
const numbers = n => Array.from({ length: n }, (_, i) => i + 1);
const put = (root, files) => { for (const [n, v] of Object.entries(files)) { const f = path.join(root, n); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof v === 'object' && !Buffer.isBuffer(v) ? JSON.stringify(v, null, 2) : v) } };
const text = (root, n) => fs.readFileSync(path.join(root, n), 'utf8');
const treeOf = (root, stages = ['idea', 'script', 'board', 'camera', 'plan', 'purpose', 'money', 'research', 'light', 'make', 'look'].map(k => ({ k }))) => {
  const s = scan(root);
  return filmTree(stages, read(path.join(root, 'project.json'), {}), s.files, n => { try { const v = text(root, n); inside(root, n); return n === 'order.json' ? JSON.parse(v) : v } catch { return '' } }, n => inside(root, n), s.drafts);
};

export async function treeTest() {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.resolve('studio tree test '))), old = process.env.ODYSSEUS_BRAIN, ok = s => console.log('ok   ' + s);
  process.env.ODYSSEUS_BRAIN = path.join(tmp, 'brain');
  const cli = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('./studio.mjs', import.meta.url)), ...args], { encoding: 'utf8' });
  let server, page;
  const start = async root => { server = serve(root, false); await new Promise(r => server.once('listening', r)); const url = 'http://127.0.0.1:' + server.address().port; const token = /'x-studio':'([0-9a-f]+)'/.exec(await (await fetch(url)).text())[1];
    return { url, state: async () => (await (await fetch(url + '/state')).json()), act: async body => { const r = await fetch(url + '/change', { method: 'POST', headers: { 'content-type': 'application/json', 'x-studio': token, origin: url }, body: JSON.stringify(body) }); return [r.status, await r.text()] } } };
  const stop = () => { server?.close(); server?.closeAllConnections?.(); server = null };
  try {
    // ---- real words only
    assert.equal(readable(TEMPLATE), '**Where:** shorts'.replaceAll('**', ''));
    assert.equal(readable('| Claim | Source |\n|---|---|\n| e.g. 21 people | https |'), '');
    assert.equal(readable('| Claim | Source |\n|---|---|\n| It rained | A book |'), 'Claim · Source\nIt rained · A book');
    assert.equal(readable('## The rise\n**Key:** the *sun*, `high`\n- none yet'), 'The rise\nKey: the sun, high');
    const plan = path.join(tmp, 'plan');
    put(plan, { 'project.json': { title: 'Film', approved: { idea: 'x', script: 'x' }, auto: { idea: true, script: true } }, 'brief.md': TEMPLATE, 'ideas.txt': IDEAS, 'budget.txt': BUDGET, 'money.md': '# Money: Film\n\nSee guides/money.md and money.mjs --plan.\n\n**Streams:** \n<!-- x -->\n\n**Labels set:** \n',
      'script.txt': numbers(45).map(shotLine).join('\n'), 'board/shots.md': '| # | Time | Length | Beat | Shot | See | Hear | Text | Sound |\n|---|---|---|---|---|---|---|---|---|\n' + numbers(45).map(boardRow).join('\n') });
    const bareTree = treeOf(plan);
    for (const k of ['idea', 'plan', 'money', 'look']) assert.equal(bareTree.nodes[k].text, '', k + ' shows its template');
    assert.doesNotMatch(JSON.stringify(Object.values(bareTree.nodes).map(n => n.text)), /\*\*|____|One idea per line|Score each|# /);
    for (const [said, want] of [['none', ''], ['none (calm pace, one picture holds)', 'Calm pace, one picture holds'], ['none: one camera.', 'One camera.'], ['nonesuch style', 'nonesuch style']]) {
      put(plan, { 'brief.md': TEMPLATE + '\n**Direction:** ' + said + '\n' }); assert.equal(treeOf(plan).nodes.director.text, want);
    }
    put(plan, { 'brief.md': TEMPLATE });
    put(plan, { 'facts.md': '# Fact sheet: Film\n\nThe one surprising fact (the hook): the winner loses.\n' });
    assert.deepEqual([treeOf(plan).nodes.idea.text, treeOf(plan).ideaFrom], ['The winner loses.', 'the research']);
    put(plan, { 'ideas.txt': IDEAS + 'Another\n' }); assert.equal(treeOf(plan).ideaFrom, 'the research', 'two ideas and no choice is not an idea');
    ok('template lines, blanks and raw marks are never shown as content');

    // ---- nothing invented: scenes, shots, ticks
    const long = text(plan, 'script.txt'), all = boardShots(long);
    assert.deepEqual(spoken(long).map(w => [w.shot, w.raw]), all.map((s, i) => [i + 1, s.hear]));
    assert.deepEqual(bareTree.scenes.map(s => s.name).slice(0, 2), ['Shots 1 to 5', 'Shots 6 to 10']);
    assert.equal(bareTree.scenes.flatMap(s => s.shots).length, 45);
    const three = [1, 2, 3].map(n => ({ n }));
    assert.deepEqual(scenesOf(three, new Map([[1, 'Rise'], [2, 'Rise'], [3, 'Fall']])).map(s => [s.name, s.shots]), [['Rise', [1, 2]], ['Fall', [3]]]);
    assert.deepEqual(scenesOf(three, new Map([[1, 'Rise']])).map(s => s.name), ['Shot 1', 'Shot 2', 'Shot 3'], 'half-named scenes fall back to plain numbers');
    const talk = path.join(tmp, 'talk');
    put(talk, { 'project.json': { title: 'Talk' }, 'script.txt': '# Talk\n\nMia starts today.\n[PLANT: bus] She must not be late.\n' });
    assert.equal(treeOf(talk).shots.length, 0, 'narration is not a shot list');
    assert.deepEqual(treeOf(talk).words.map(w => w.text), ['Mia starts today.', 'She must not be late.']);
    const ticks = p => { put(plan, { 'project.json': { title: 'Film', ...p } }); const n = treeOf(plan).nodes; return Object.keys(n).filter(k => n[k].accepted) };
    assert.deepEqual(ticks({ approved: { idea: 'x' }, auto: { idea: true }, makerWords: { idea: 'yes' } }), []);
    assert.deepEqual(ticks({ approved: { idea: 'x' } }), [], 'an approval without his words is not a tick');
    assert.deepEqual(ticks({ approved: { idea: 'x', script: 'x' }, makerWords: { idea: 'yes' } }), ['idea']);
    assert.deepEqual(ticks({ approved: { idea: 'x', script: 'x', light: 'x' }, auto: { idea: true, script: true }, makerWords: { light: 'yes, make it' } }), ['idea', 'script', 'light']);
    assert.deepEqual(ticks({ approved: { idea: 'x' }, makerWords: { idea: 'yes' }, redo: { idea: 'again' } }), []);
    ok('scenes come from his headings or plain numbers; narration makes no shots; a tick needs his recorded words');

    // ---- the finished film, also outside the folder
    const film = path.join(tmp, 'film'), away = path.join(tmp, 'elsewhere', 'the film.mp4');
    put(film, { 'project.json': { title: 'Film' }, 'script.txt': long.replace(/^/, '## The rise\n').replace('[0:20]', '## The fall\n[0:20]'), 'out/test-1.mp4': 'x', 'out/picture.mp4': 'x', 'out/film_seen.jpg': PNG, 'edit/draft2.mp4': 'x', [path.relative(film, away)]: 'film' });
    assert.equal(treeOf(film).final, undefined, 'tests, silent pictures and drafts are not the film');
    assert.deepEqual(treeOf(film).scenes.map(s => [s.name, s.shots.length]), [['The rise', 10], ['The fall', 35]]);
    put(film, { 'final/my film.mp4': 'x' }); assert.equal(treeOf(film).final, 'final/my film.mp4', 'usual places');
    // A half-made film keeps its clips in the same places. A clip is never the finished film.
    const half = path.join(tmp, 'half'), clips = ['renders/shot-01.mp4', 'renders/shot-02.mp4', 'renders/scene-03.mp4', 'exports/sb-04.mp4', 'out/Clip 5.mp4', 'final/film_sh010_v2.mp4', 'renders/s06.mp4', 'renders/07.mp4', 'renders/0001-0240.mp4', 'renders/01-hook.mp4', 'renders/02-peak.mp4', 'shot-08-final.mp4', 'renders/lighthouse.mp4'];
    put(half, { 'project.json': { title: 'Half' }, 'script.txt': numbers(5).map(shotLine).join('\n'), 'order.json': { shots: [{ n: 5, file: 'renders/lighthouse.mp4' }] }, ...Object.fromEntries(clips.map(n => [n, 'x'])) });
    for (const n of clips.filter(n => !/hook|peak/.test(n))) { const t = filmTree([{ k: 'script' }], {}, [{ name: n, kind: 'video' }], x => x === 'order.json' ? { shots: [{ n: 5, file: 'renders/lighthouse.mp4' }] } : '', x => path.join(half, x)); assert.equal(t.final, undefined, n + ' is a clip, not the film') }
    assert.equal(treeOf(half).final, undefined, 'a folder of clips is not a film');
    assert.deepEqual(Object.keys(treeOf(half).nodes.script.checks), ['Hook', 'Loops', 'Structure', 'Cold read'], 'an unfinished film keeps its script checks');
    for (const n of ['renders/The heist.mp4', 'out/07-reel.mp4', 'exports/screenshot 3.mp4', 'final/show s01e02.mp4', 'renders/bringer-journal-2-ranback.mp4']) { put(half, { [n]: 'x' }); assert.equal(treeOf(half).final, n, 'a real film is still found: ' + n); fs.rmSync(path.join(half, n)) }
    ok('a shot, scene or clip is never shown as the finished film');
    let live = await start(film);
    for (const bad of ['elsewhere/the film.mp4', path.join(tmp, 'none.mp4'), path.join(film, 'script.txt'), path.join(tmp, 'elsewhere')]) assert.equal((await live.act({ kind: 'film', path: bad }))[0], 400, bad);
    assert.equal((await live.act({ kind: 'film', path: '"' + away + '"' }))[0], 200);
    const seen = await live.state();
    assert.equal(seen.tree.final, 'film/the film.mp4');
    assert.doesNotMatch(JSON.stringify(seen), /elsewhere/, 'the page never receives a path');
    assert.equal(await (await fetch(live.url + seen.files.find(f => f.name === seen.tree.final).url)).text(), 'film');
    assert.deepEqual(Object.keys(read(path.join(film, 'project.json'))), ['title', 'film']);
    stop();
    ok('the film is found in the usual places, or pointed to once; bad paths refused; no path reaches the page');

    // ---- his words: nothing lost, whoever wrote last
    const root = path.join(tmp, 'words');
    put(root, { 'project.json': { title: 'Words', approved: {}, spend: [] }, 'brief.md': TEMPLATE, 'script.txt': numbers(3).map(shotLine).join('\n').replaceAll('\n', '\r\n').replace('line *2.*', 'line *2.* [OPEN: two]'),
      'board/shots.md': numbers(3).map(boardRow).join('\n') + '\n', 'voice.wav': 'x', 'captions.srt': '1\n00:00:00,000 --> 00:00:01,000\nx', 'make/shot02_v01.png': PNG,
      'rebuild.json': { products: { mix: { cmd: 'x', output: 'm', inputs: ['script.txt'] }, film: { cmd: 'x ${mix}', output: 'f' }, other: { cmd: 'x', output: 'o' } } } });
    { const real = fs.readFileSync; let reads = 0; fs.readFileSync = (f, ...a) => { if (/script\.txt$/.test(f)) reads++; return real(f, ...a) };
      try { const raw = wordsReader(plan); assert.deepEqual(numbers(45).map(n => raw('shot:' + n)), numbers(45).map(n => 'Picture ' + n + ' (at SPACE; -)')) } finally { fs.readFileSync = real }
      assert.equal(reads, 1, 'the script is opened once for 45 shots, not ' + reads + ' times') }
    const project = text(root, 'project.json'), script0 = text(root, 'script.txt'), board0 = text(root, 'board/shots.md');
    live = await start(root);
    let s = await live.state(), w = s.tree.words[1];
    assert.equal(w.raw, 'Spoken line *2.*');
    const reach = touches(s, 'line:' + w.line);
    assert.deepEqual(reach.items, ['the voice take', 'shot 2', 'the captions', 'the build steps mix and film']); assert.deepEqual(reach.steps, ['edit', 'shots']);
    const on = 'line:' + w.line, change = (before, t, where = on) => live.act({ kind: 'words', on: where, before, text: t });
    assert.deepEqual(await change(w.raw, 'His  own *line.*'), [200, 'Saved.']);
    assert.equal(text(root, 'script.txt'), script0.replace('Spoken line *2.*', 'His own *line.*'), 'only those words change: marks, line ends and the rest stay');
    assert.equal(text(root, 'board/shots.md'), board0.replace('Spoken line *2.*', 'His own *line.*'), 'the shot list says the same');
    let e = (await live.state()).edits[0];
    assert.deepEqual([e.who, e.before, e.after, e.state], ['maker', 'Spoken line *2.*', 'His own *line.*', 'saved']);
    assert.deepEqual(e.files.map(f => text(root, f.kept)), [script0, board0], 'the version before is kept whole');
    // Windows refuses to replace a file another program is reading for a moment. His save waits for it.
    { const real = fs.renameSync; let busy = 0; fs.renameSync = (...a) => { if (busy++ % 3 < 2) throw Object.assign(Error('EPERM: busy'), { code: 'EPERM' }); return real(...a) };
      try { assert.deepEqual(await change('Spoken line *1.*', 'Spoken line *1!*', 'line:' + s.tree.words[0].line), [200, 'Saved.']) } finally { fs.renameSync = real }
      const first = (await live.state()).edits.at(-1); assert.equal((await live.act({ kind: 'wordsAnswer', id: first.id, choice: 'undo' }))[0], 200); assert.match(text(root, 'script.txt'), /Spoken line \*1\.\*/) }
    for (const bad of ['', 'HEAR: x', '# x', 'a | b', '[x] y', 'x'.repeat(4001)]) assert.equal((await change('His own *line.*', bad))[0], 400, bad.slice(0, 9));
    assert.equal((await change('x', 'y', '../../secret'))[0], 400);
    // An agent adds a line above and rewrites his: both versions show, and his can go back
    put(root, { 'script.txt': '# note\r\n' + text(root, 'script.txt') });
    e = (await live.state()).edits[0]; assert.equal(e.changed, undefined); assert.equal(e.on, 'line:' + (w.line + 1), 'his line is followed when it moves');
    put(root, { 'script.txt': text(root, 'script.txt').replace('His own *line.*', 'Agent line.') });
    e = (await live.state()).edits[0]; assert.equal(e.changed, 'Agent line.');
    assert.equal((await live.act({ kind: 'wordsAnswer', id: e.id, choice: 'undo' }))[0], 400, 'undo never runs over words written since');
    const answer = (choice, x = {}) => live.act({ kind: 'wordsAnswer', id: e.id, choice, ...x });
    assert.equal((await answer('mine', { now: 'Older words' }))[0], 400, 'he answers only what he was shown');
    assert.equal((await answer('mine', { now: 'Agent line.' }))[0], 200);
    assert.match(text(root, 'script.txt'), /His own \*line\.\*/); assert.doesNotMatch(text(root, 'script.txt'), /Agent line/);
    assert.equal((await answer('undo'))[0], 200); assert.match(text(root, 'script.txt'), /Agent line\./, 'undo gives back what stood there');
    // He was still writing when the line changed: his words are kept, the file is not touched
    const now = text(root, 'script.txt');
    assert.equal((await change('Spoken line *3.*', 'Mine', 'line:1'))[0], 200, 'found by the words he started from');
    assert.match(text(root, 'script.txt'), /HEAR: Mine\r/);
    const kept = text(root, 'script.txt');
    assert.equal((await change('Words that are gone', 'Late words', on))[0], 200);
    assert.equal(text(root, 'script.txt'), kept, 'a clash writes nothing');
    e = (await live.state()).edits.at(-1); assert.deepEqual([e.state, e.after, !!e.now], ['clash', 'Late words', true]);
    assert.equal((await answer('theirs'))[0], 200); assert.equal(text(root, 'script.txt'), kept);
    // The idea and a shot, in the places they already live
    s = await live.state(); assert.equal(s.tree.raw.idea, '');
    assert.equal((await change('', 'A train that never stops', 'idea'))[0], 200);
    assert.equal(text(root, 'brief.md'), TEMPLATE.replace('sentence:** ', 'sentence:** A train that never stops'));
    e = (await live.state()).edits.at(-1); assert.equal((await answer('undo'))[0], 200); assert.equal(text(root, 'brief.md'), TEMPLATE);
    assert.deepEqual(await change('Picture 2 (at SPACE; -)', 'A hand', 'shot:2'), [200, 'Saved.']);
    assert.match(text(root, 'script.txt'), /SEE: A hand\r/); assert.match(text(root, 'board/shots.md'), /\| A hand \|/);
    ok('words change in place, the version before is kept, a clash shows both sides, undo gives back; nothing else moves');

    // ---- needs redo, only when he asks; nothing approved, spent or remade
    e = (await live.state()).edits.at(-1);
    assert.equal((await answer('redo'))[0], 200);
    assert.match((await live.state()).messages.at(-1).text, /Redo these, because I changed what shot 2 shows to "A hand": shot 2\./);
    assert.equal((await answer('redo'))[0], 400, 'asked once');
    assert.equal(cli('say', root, '--kind', 'done', '--about', e.id, '--by', 'Zeus', 'Shot 2 is back.').status, 0);
    assert.equal((await live.state()).edits.at(-1).state, 'done');
    assert.equal(text(root, 'project.json'), project, 'no approval, no spend, no stage moved');
    assert.deepEqual(fs.readdirSync(path.join(root, 'make')), ['shot02_v01.png']);
    ok('a change asks for nothing by itself; Redo these goes to the agent; its done closes it; the project record is untouched');

    // ---- notes anywhere, in the one store
    assert.equal((await live.act({ kind: 'pin', on: 'shot:2', to: 'cinematographer', time: 2, text: 'Closer.' }))[0], 200);
    assert.equal((await live.act({ kind: 'pin', on: '../x', text: 'No' }))[0], 400);
    let n = (await live.state()).notes.at(-1); assert.deepEqual([n.on, n.to, n.time, n.who, n.state], ['shot:2', 'cinematographer', 2, 'maker', 'Open']);
    assert.equal(read(inbox(root)).notes.length, 1, 'the Board and the Timeline read the same notes');
    assert.equal((await live.act({ kind: 'pin', id: n.id, time: 2, text: 'Closer, please.' }))[0], 200);
    n = (await live.state()).notes.at(-1); assert.deepEqual([n.on, n.text], ['shot:2', 'Closer, please.'], 'editing it on the Timeline keeps its place in the tree');
    cli('say', root, '--kind', 'read', '--about', n.id, '--by', 'Zeus', 'I can push in to a close shot.');
    assert.equal((await live.state()).notes.at(-1).state, 'Answered');
    await live.act({ kind: 'noteState', id: n.id, done: true }); assert.equal((await live.state()).notes.at(-1).state, 'Done');
    ok('a note on any part shows open, answered or done, on the Board and Timeline too');

    // ---- another chat holds the work: read only, by name
    const L = who => put(root, { '.leases/make.json': { name: 'make', holder: who, started: new Date().toISOString(), expires: new Date(Date.now() + 6e5).toISOString() } });
    L('Codex Hephaestus'); assert.equal((await live.state()).lock.holder, 'Codex Hephaestus');
    const held = text(root, 'script.txt');
    for (const a of [{ kind: 'words', on: 'idea', before: '', text: 'No' }, { kind: 'pin', on: 'idea', text: 'No' }, { kind: 'film', path: away }]) { const [code, why] = await live.act(a); assert.equal(code, 400); assert.match(why, /Read only: Codex Hephaestus/) }
    assert.equal(text(root, 'script.txt'), held); assert.equal(text(root, 'project.json'), project);
    put(root, { '.leases/make.json': { name: 'make', holder: 'old', started: '2026-01-01T00:00:00Z', expires: '2026-01-01T01:00:00Z' } }); assert.equal((await live.state()).lock, null, 'an ended lease locks nothing');
    stop();
    ok('a film another chat is working on opens read only, with its name');

    // ---- the page itself
    const open = async (root, w, h, features = []) => {
      await page?.close(); page = await openPage(live.url, w, h, { requireChrome: process.platform === 'win32', features });
      for (let i = 0; i < 300 && !await page.run('typeof data!=="undefined"&&!!data&&!data.busy&&!!document.querySelector("#wall")'); i++) await delay(100);
      await delay(400);
    };
    const measure = () => page.run(`(()=>{
      const wall=$('wall'),box=e=>e.getBoundingClientRect(),show=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
      const texts=[...wall.querySelectorAll('.grove h2 .name,.grove p,.scene b,.scene span,.scene img,.scene video,.poster,.castrow,.sizes button,.grove .row button,.wave')].filter(show);
      const over=[];for(const [i,a] of texts.entries())for(const b of texts.slice(i+1)){if(a.contains(b)||b.contains(a))continue;const p=box(a),q=box(b);if(Math.min(p.right,q.right)-Math.max(p.left,q.left)>1&&Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top)>1)over.push([a.textContent.slice(0,30),b.textContent.slice(0,30)])}
      const lines=[...wall.querySelectorAll('.lines .up,.lines .down')].map(p=>{const n=p.getTotalLength();return [p.classList[1],Array.from({length:81},(_,i)=>{const q=p.getPointAtLength(n*i/80);return [q.x,q.y]})]});
      const side=(p,q,r)=>Math.sign((q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]));let cross=0;
      // The shared start on the trunk is not a crossing: the first twentieth of each branch is left out.
      for(const [i,[ka,a]] of lines.entries())for(const [kb,b] of lines.slice(i+1))if(ka===kb)for(let x=5;x<80;x++)for(let y=5;y<80;y++)if(side(a[x],a[x+1],b[y])*side(a[x],a[x+1],b[y+1])<0&&side(b[y],b[y+1],a[x])*side(b[y],b[y+1],a[x+1])<0)cross++;
      // No line runs through a word or a picture.
      const o=box(wall.querySelector('.grove')),inked=innerWidth<1000?[]:lines.flatMap(([k,p])=>p.slice(2,-3).map(q=>[q[0]+o.left,q[1]+o.top]));
      const hit=[...new Set(texts.filter(e=>{const b=box(e);return inked.some(([x,y])=>x>b.left+1&&x<b.right-1&&y>b.top+1&&y<b.bottom-1)}).map(e=>e.textContent.slice(0,30)))];
      const all=[...wall.querySelectorAll('*')].filter(e=>show(e)&&[...e.childNodes].some(n=>n.nodeType===3&&n.data.trim()));
      const lum=c=>{const v=c.match(/[\\d.]+/g).slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2]};
      const ground=e=>{for(;e;e=e.parentElement){const c=getComputedStyle(e).backgroundColor;if(!/, 0\\)$|transparent/.test(c)&&(c.match(/[\\d.]+/g)[3]??1)==1)return c}return 'rgb(234,234,228)'};
      const faint=all.filter(e=>{const a=lum(getComputedStyle(e).color),b=lum(ground(e));return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)<4.5}).map(e=>e.textContent.slice(0,30));
      return {steps:[...wall.querySelectorAll('.grove .name .word')].map(e=>e.textContent),over,cross,hit,branches:lines.length,small:Math.min(...all.map(e=>parseFloat(getComputedStyle(e).fontSize))),faint,sideways:wall.scrollWidth-wall.clientWidth,empty:Math.round(wall.clientHeight-Math.max(...texts.map(e=>box(e).bottom-box(wall).top))),tall:wall.scrollHeight-wall.clientHeight,scenes:wall.querySelectorAll('.scene').length,ticks:wall.querySelectorAll('.chips .yes').length,words:wall.innerText}
    })()`);
    const STEPS = ['Idea', 'Script', 'Screenplay', 'Direction', 'Cinematography', 'Shots', 'Edit and sound', 'Final film'], shots = path.join(tmp, 'shots');
    put(shots, { 'project.json': { title: 'Shots', shape: '9:16' }, 'brief.md': TEMPLATE.replace('**Who:** ', '**Who:** people who saw the first film'), 'facts.md': 'The one surprising fact (the hook): the "happy ending" of the second part is where the tragedy starts; the hero ends blind and walks into the desert alone.\n\nIt rained.', 'lights.md': 'Low sun.', 'money.md': 'Streams: one', 'finish.md': 'Grain.', 'say.md': 'x', 'package/cover.png': PNG, 'cast/hero.png': PNG,
      'script.txt': long.replace('Picture 1 (', 'the red planet turns in space; a gold border rings the planet; the title rises behind it (').replaceAll('Spoken line *2', 'A much longer spoken line that has to wrap onto a second row on a phone, number *2'), 'voice.wav': 'x', 'out/film.mp4': 'x', 'out/cover.jpg': PNG, ...Object.fromEntries(numbers(45).map(n => ['make/shot' + n + '.png', PNG])) });
    put(plan, { 'Frame y.png': PNG }); // a working picture is not a scene of a film that has a shot list
    for (const [root, pictures] of [[plan, false], [shots, true], [talk, false]]) {
      live = await start(root);
      for (const [w, h] of [[1440, 900], [1366, 768], [390, 844]]) {
        await open(root, w, h); const m = await measure(), where = path.basename(root) + ' at ' + w + ': ' + JSON.stringify(m);
        assert.deepEqual(m.steps, STEPS, where); assert.deepEqual(m.over, [], where); assert.equal(m.cross, 0, where); assert.deepEqual(m.hit, [], where); assert.deepEqual(m.faint, [], where);
        assert(m.small >= 11 && m.sideways <= 0, where); if (w > 1000) { assert(m.tall <= 0, 'one screen: ' + where); assert(m.empty < 130, 'the sheet fills the screen: ' + where) }
        assert.equal(m.scenes, pictures ? 9 : 0, where); assert.equal(m.branches, pictures && w > 1000 ? 18 : 0, where); assert.equal(m.ticks, 0, where);
        assert.doesNotMatch(m.words, /not handed in|todo|failed|\*\*|____|NaN|undefined/i); if (root === plan) assert.match(m.words, /45 shots planned/);
        // Every opened step: nothing on top of anything else, nothing past the edge, nothing small or faint
        if (pictures && w !== 1366) for (const [k, act] of [...['idea', 'script', 'board', 'director', 'camera', 'shots', 'edit', 'film'].map(k => [k, '']), ['script', 'document.querySelectorAll(".words")[1].click()'], ['shots', 'at.shot=2;draw()']]) {
          await page.run('treeDrafts.clear();typingAt=null;at.on=null;at.shot=null;at.view="' + k + '";draw();' + act + ';1'); await delay(200);
          const c = await page.run(`(()=>{const wall=$('wall'),box=e=>{const r=document.createRange();r.selectNodeContents(e);return r.getBoundingClientRect()},all=[...wall.querySelectorAll('.leaf *')].filter(e=>e.getClientRects().length&&!e.closest('svg,details:not([open])>:not(summary)')&&(e.matches('textarea,input')||[...e.childNodes].some(n=>n.nodeType===3&&n.data.trim())));
            const rect=e=>e.matches('textarea,input')?e.getBoundingClientRect():box(e),over=[],edge=wall.getBoundingClientRect().right;
            for(const [i,a] of all.entries())for(const b of all.slice(i+1)){if(a.contains(b)||b.contains(a))continue;const p=rect(a),q=rect(b);if(Math.min(p.right,q.right)-Math.max(p.left,q.left)>1&&Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top)>4)over.push([a,b].map(e=>e.className+' '+e.textContent.slice(0,30)))}
            return {over:over.slice(0,4),past:all.filter(e=>rect(e).right>edge+1).map(e=>e.textContent.slice(0,30)),small:all.filter(e=>parseFloat(getComputedStyle(e).fontSize)<11).length,sideways:wall.scrollWidth-wall.clientWidth>0}})()`);
          assert.deepEqual(c, { over: [], past: [], small: 0, sideways: false }, k + ' ' + act + ' open at ' + w + ': ' + JSON.stringify(c));
        }
        if (pictures) await page.run('treeDrafts.clear();typingAt=null;at.on=null;at.shot=null;at.view="whole";draw();1');
        if (pictures && w === 1440) for (const n of [1, 2, 3, 7, 14]) {
          await page.run('data.tree.scenes=Array.from({length:' + n + '},(_,i)=>({name:"A scene with a longer name "+(i+1),shots:[i*3+1,i*3+2,i*3+3]}));draw()'); await delay(200);
          const c = await measure(), say = n + ' scenes: ' + JSON.stringify(c); assert.deepEqual([c.scenes, c.over, c.cross, c.hit, c.sideways > 0, c.tall > 0], [n, [], 0, [], false, false], say);
        }
        assert.deepEqual(page.errors, [], where);
      }
      stop();
    }
    ok('eight steps on one screen: nothing overlaps, no branch crosses, 11 px and 4.5 to 1 or better, empty shots are one line');

    // A finished film whose sound and edit live elsewhere: nothing kept here, never "not started"
    const reel = path.join(tmp, 'reel'); put(reel, { 'project.json': { title: 'Reel', film: { final: away } } });
    const edit = async root => { live = await start(root); await open(root, 1440, 900); const whole = await page.run('document.querySelector(".node[data-k=edit]").innerText'); await page.run('at.view="edit";draw();1'); const leaf = await page.run('document.querySelector(".leaf .say").textContent'); stop(); return [whole.trim().split('\n').at(-1), leaf] };
    assert.deepEqual(await edit(reel), ['Nothing kept in this folder.', 'Nothing kept in this folder.']);
    assert.deepEqual(await edit(half), ['Not started yet.', 'Not started yet.']);
    ok('a finished film never says its edit is not started');

    // The marker follows the work: it stays on Shots until every planned shot is made
    const here = path.join(tmp, 'here'), marked = {}; put(here, { 'project.json': { title: 'Here', shape: '9:16' }, 'brief.md': '**The idea in one sentence:** A bus that takes him home.\n', 'script.txt': long });
    for (const n of [0, 1, 44, 45]) {
      put(here, Object.fromEntries(numbers(n).map(x => ['make/shot' + x + '_v01.png', PNG]))); live = await start(here); marked[n] = [];
      for (const [w, h] of [[1440, 900], [390, 844]]) { await open(here, w, h); marked[n].push(await page.run('[...document.querySelectorAll(".node")].filter(e=>e.querySelector(".now")).map(e=>e.dataset.k).join()')) }
      if (n) assert.match(await page.run('document.querySelector(".node[data-k=shots]").innerText'), new RegExp(n + ' of 45 made')); stop();
    }
    assert.deepEqual(marked, { 0: ['shots', 'shots'], 1: ['shots', 'shots'], 44: ['shots', 'shots'], 45: ['edit', 'edit'] });
    ok('"You are here" stays on Shots with none, one or 44 of 45 shots made, and moves to the edit with all 45');

    live = await start(talk);
    // Typing survives a refresh, a change under his hands shows both sides, and keys reach every step
    await open(talk, 1440, 900, [{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    const key = k => page.run('document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"' + k + '",bubbles:true})),1');
    for (const [i, name] of STEPS.entries()) { await key(String(i + 1)); assert.equal(await page.run('document.querySelector(".leafHead h1 span").textContent'), name) }
    await key('0'); assert.equal(await page.run('document.querySelectorAll(".grove").length'), 1); await key('2');
    await page.run('document.querySelector(".words").click()'); await page.send('Input.insertText', { text: ' Really.' });
    assert.match(await page.run('document.querySelector(".touch").innerText'), /What your change touches/);
    put(talk, { 'script.txt': text(talk, 'script.txt').replace('Mia starts today.', 'Mia begins today.') });
    await page.run('refresh()'); await delay(300);
    assert.deepEqual(await page.run('[document.activeElement.value,document.activeElement.selectionStart]'), ['Mia starts today. Really.', 25], 'his typing and his place stay');
    await page.run('[...document.querySelectorAll(".editable button")].find(b=>b.textContent==="Save my words").click()');
    for (let i = 0; i < 60 && !await page.run('!!document.querySelector(".both")'); i++) await delay(100);
    assert.match(await page.run('document.querySelector(".both").innerText'), /Mia starts today\. Really\.[^]*Mia begins today\./);
    assert.match(text(talk, 'script.txt'), /Mia begins today\./);
    await page.run('[...document.querySelectorAll(".touch button")].find(b=>b.textContent==="Keep mine").click()');
    for (let i = 0; i < 60 && !/Really/.test(text(talk, 'script.txt')); i++) await delay(100);
    assert.match(text(talk, 'script.txt'), /Mia starts today\. Really\./);
    assert.equal(await page.run('getComputedStyle(document.querySelector("#wall button")).transitionDuration'), '0s');
    assert.deepEqual(page.errors, []);
    ok('typing survives a refresh; two changes at once show side by side; every step has a key; no motion when he asks for none');
    console.log('studio tree self-test: ok');
  } finally {
    await page?.close(); stop();
    if (old === undefined) delete process.env.ODYSSEUS_BRAIN; else process.env.ODYSSEUS_BRAIN = old;
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 4 });
  }
}
