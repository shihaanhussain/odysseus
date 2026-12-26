// node scripts/studio.mjs test timeline: the whole timeline and the client review page. Local only, port 4600.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { scan, timeline, serve } from './studio.mjs';
import { openPage } from './browser.mjs';
import { empty, forget, inbox, read, revise, take } from './studio-store.mjs';

// Half a second of a 440 Hz tone, so the browser has a real sound to draw and drag.
function tone(seconds = .5, rate = 8000) {
  const n = Math.round(seconds * rate), b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(9000 * Math.sin(i * 2 * Math.PI * 440 / rate)), 44 + i * 2);
  return b;
}
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
let port = 4600, home;

export async function timelineTest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio timeline ')), root = path.join(tmp, 'film'), bare = path.join(tmp, 'bare');
  const ok = s => console.log('ok   ' + s), put = (name, data, dir = root) => {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true }); fs.writeFileSync(path.join(dir, name), data);
  };
  let server, page;
  try {
    for (const name of ['sfx/door.wav', 'music.wav', 'voice/narration.wav']) put(name, tone());
    for (const name of ['shot01_v01.png', 'shot01_v02.png', 'make/shot01_v01.mp4', 'make/shot02_v01.mp4', 'out/film.mp4']) put(name, name.endsWith('png') ? png : 'film');
    const order = JSON.stringify({
      shots: [{ n: 1, a: 0, b: 4, id: 'Door' }, { n: 2, a: 4, b: 8, id: 'Hall' }],
      audio: [{ file: 'sfx/door.wav', lane: 'SFX', start: 6.25 }, { file: 'sfx/door.wav', lane: 'SFX', start: 1 }, { file: 'music.wav', lane: 'Music', start: 0 }]
    });
    put('order.json', order);
    const stop = { stage: 'purpose', id: 'round1', question: 'Ready?' };
    const project = () => JSON.parse(fs.readFileSync(path.join(root, 'project.json'), 'utf8'));
    put('project.json', JSON.stringify({ title: 'Door film', makerStop: stop }));
    const files = () => scan(root).files, mix = (cards = {}, moves) => timeline(root, files(), cards, undefined, moves);

    // Stills stay reachable when a clip sits on the shot; a rejected still is never offered.
    let t = mix();
    assert.equal(t.shots[0].file.name, 'make/shot01_v01.mp4');
    assert.equal(t.shots[0].still.name, 'shot01_v02.png');
    assert.equal(mix({ 'shot01_v02.png': { state: 'Rejected' } }).shots[0].still.name, 'shot01_v01.png');
    assert.equal(mix({ 'shot01_v01.png': { state: 'Picked' } }).shots[0].still.name, 'shot01_v01.png');
    assert.equal(t.shots[1].file.name, 'make/shot02_v01.mp4');
    assert.equal(t.shots[1].still, undefined, 'a shot with no still says so instead of borrowing one');
    ok('each shot keeps its still beside its clip, picks first, rejected never');

    // Voice, then music, then effects, each cue with its own name and time.
    assert.deepEqual(Object.keys(t.lanes), ['Voice', 'Music', 'SFX']);
    assert.deepEqual(t.lanes.SFX.map(c => [c.cue, c.start]), [['sfx/door.wav#0', 6.25], ['sfx/door.wav#1', 1]]);
    assert.equal(t.lanes.Voice[0].cue, 'voice/narration.wav#0');
    ok('voice, music, effects in that order and every cue named');

    // Planted fault: the voice in two pieces. Good piece: one whole take passes untouched.
    assert.deepEqual(t.warnings, []);
    for (const n of ['voice/line01.wav', 'voice/line02.wav']) put(n, tone());
    assert.match(mix().warnings.join('\n'), /voice is in 2 pieces.*one whole take/i);
    for (const n of ['voice/line01.wav', 'voice/line02.wav']) fs.rmSync(path.join(root, n));
    put('order.json', JSON.stringify({ audio: [{ file: 'voice/narration.wav', lane: 'Voice', start: 0 }, { file: 'voice/narration.wav', lane: 'Voice', start: 9 }] }));
    assert.match(mix().warnings.join('\n'), /voice is in 2 pieces/i, 'one file placed twice is still two pieces');
    put('order.json', order);
    assert.deepEqual(mix().warnings, []);
    ok('a voice in pieces is named, one whole take is left alone');

    // Real project shapes (round 2): copies of one take, an old take in Old/, and a take per cut are not pieces.
    const shape = (names, audio) => {
      const dir = fs.mkdtempSync(path.join(tmp, 'shape '));
      for (const n of names) put(n, tone(), dir);
      if (audio) put('order.json', JSON.stringify({ audio }), dir);
      return timeline(dir, scan(dir).files, {}).warnings;
    };
    const booth = ['sound/voice.mp3', 'sound/voice.wav', 'sound/voice16.wav', 'story/sound/voice.mp3', 'story/sound/voice.wav', 'story/sound/voice16.wav'];
    assert.deepEqual(shape(booth), [], 'one take in three formats, kept twice');
    assert.deepEqual(shape(['sound/voice.mp3', 'sound/voice16.wav']), [], 'one take as mp3 and as 16 kHz wav');
    assert.deepEqual(shape(['vo.wav', 'Old/vo-kokoro.wav']), [], 'an old take in Old/');
    assert.deepEqual(shape(['voice-short.wav', 'voice-long.wav']), [], 'one take for the Short and one for the long form');
    assert.deepEqual(shape([...booth, 'voice/line02.wav'], [{ file: 'sound/voice.wav', lane: 'Voice', start: 0 }]), [], 'only what the edit places is counted');
    assert.match(shape(booth, [{ file: 'sound/voice.wav', start: 0 }, { file: 'sound/voice.mp3', start: 9 }]).join('\n'), /voice is in 2 pieces/i, 'two placed files are two pieces, same take or not');
    assert.match(shape(['voice/line01.wav', 'voice/line02.wav', 'voice/line03.wav', 'Old/line04.wav']).join('\n'), /voice is in 3 pieces/i);
    ok('copies of one take, Old/ and a take per cut are not pieces; placed pieces and line files are');

    // Round 3, the frozen list: with nothing placed, only files in one folder that differ by a running number are pieces.
    for (const [why, names] of [
      ['chainmail, odyssey_120: the take, the tightened take, its 16k copy', ['voice.mp3', 'voice_tight.wav', 'voice_tight16k.wav']],
      ['bridges-2min', ['vo.mp3', 'vo_tight.wav']],
      ['doomsday', ['voice.mp3', 'voice_raw.mp3', 'old_voice_b4fix_1216.mp3']],
      ['odyssey_d: old_* folders', ['voice.mp3', 'old_prebm/voice_a.mp3', 'old_prer2/voice_01.wav', 'old_prer2/voice_02.wav']],
      ['doomsday_ending: _backup folder', ['voice.mp3', '_backup_2026-12-17/voice_01.wav', '_backup_2026-12-17/voice_02.wav']],
      ['floating-shelves-reel', ['voiceover_uwu.mp3', 'voiceover_uwu_old.mp3']],
      ['retakes', ['voice.mp3', 'voice-v2.mp3', 'voice-v3.mp3', 'voice_final.mp3', 'voice_take1.wav', 'voice_take2.wav']],
      ['processed copies', ['voice_raw.wav', 'voice_clean.wav', 'voice_fit.wav', 'voice_slow.wav', 'voice_dry.wav', 'voice_tight1.wav', 'voice_tight2.wav']],
      ['archive and backup folders', ['voice.mp3', 'archive/voice_01.mp3', 'archive/voice_02.mp3', 'Backups/voice_01.mp3', 'Backups/voice_02.mp3']],
      ['sample rates, dates, download copies', ['voice16.wav', 'voice48.wav', 'voice_44100.wav', 'voice_2026-12-17.wav', 'voice_2026-12-18.wav', 'voice (1).wav', 'voice (2).wav']],
      ['one take per numbered Short', ['voice/short1_antman.mp3', 'voice/short2_antman.mp3']],
      ['one numbered file in each of two folders', ['a/voice_01.wav', 'b/voice_02.wav']],
    ]) assert.deepEqual(shape(names), [], why);
    for (const [n, names] of [
      [2, ['voice_01.wav', 'voice_02.wav']], [2, ['vo-part1.mp3', 'vo-part2.mp3']], [2, ['voice-part-one.wav', 'voice-part-two.wav']],
      [3, ['voice/line_16.wav', 'voice/line_24.wav', 'voice/line_32.wav']], [2, ['01_voice.wav', '02_voice.wav']],
      [2, ['line01.wav', 'line01_tight.wav', 'line01_tight16k.wav', 'line02.wav', 'line02_tight.wav', 'line02-v2.wav', 'line03_old.wav'].map(x => 'voice/' + x)],
      [3, ['voice.mp3', 'voice_tight.wav', 'voice/line1.wav', 'voice/line2.wav', 'voice/line3.wav']],
    ]) assert.match(shape(names).join('\n'), new RegExp('voice is in ' + n + ' pieces'), names.join(', '));
    ok('processed copies, retakes and old, backup or archive folders are not pieces; numbered line and part files are');

    // Drag to edit: a request for the agent, the edit file untouched, undo, bad values refused.
    const act = a => revise(root, a, files(), a.kind === 'cue' ? mix({}, read(inbox(root), empty()).cues) : undefined);
    for (const bad of [{ cue: 'sfx/door.wav#1', start: NaN }, { cue: 'sfx/door.wav#1', start: -1 }, { cue: 'sfx/door.wav#1', start: 90000 },
      { cue: 'sfx/door.wav#7', start: 2 }, { cue: '../x.wav#0', start: 2 }, { cue: 'sfx/door.wav#1', start: '3' }, { cue: 'sfx/door.wav#1', start: 1 }])
      assert.throws(() => act({ kind: 'cue', ...bad }), 'refused: ' + JSON.stringify(bad));
    act({ kind: 'cue', cue: 'sfx/door.wav#1', start: 2.5004 });
    const moved = mix({}, read(inbox(root)).cues).lanes.SFX[1];
    assert.deepEqual([moved.start, moved.planned], [2.5, 1]);
    assert.equal(fs.readFileSync(path.join(root, 'order.json'), 'utf8'), order, 'the edit file is left alone');
    const heard = take(root);
    assert.equal(heard.kind, 'cue');
    assert.match(heard.text, /Move sfx\/door\.wav on the SFX lane from 1 s to 2\.5 s/);
    assert.deepEqual([heard.file, heard.from, heard.start], ['sfx/door.wav', 1, 2.5]);
    act({ kind: 'undo' });
    assert.equal(mix({}, read(inbox(root)).cues).lanes.SFX[1].start, 1);
    assert.match(take(root).text, /^Withdrawn: Move sfx\/door\.wav/);
    assert.deepEqual(project(), { title: 'Door film', makerStop: stop }, 'moving a sound approves nothing');
    ok('a moved cue is a request with undo; the edit file and the stop are untouched; bad values refused');

    // Round 2: a move remembers the plan it was made against, and goes when the plan changes.
    const plan = (...starts) => put('order.json', JSON.stringify({ ...JSON.parse(order), audio: [{ file: 'sfx/door.wav', lane: 'SFX', start: 6.25 },
      ...starts.map(start => ({ file: 'sfx/door.wav', lane: 'SFX', start })), { file: 'music.wav', lane: 'Music', start: 0 }] }));
    const now = () => mix({}, read(inbox(root)).cues), door = n => { const c = now().lanes.SFX[n]; return [c.start, c.planned] };
    plan(3);
    act({ kind: 'cue', cue: 'sfx/door.wav#1', start: 5 });
    assert.deepEqual(read(inbox(root)).cues['sfx/door.wav#1'], { to: 5, planned: 3 });
    assert.deepEqual(door(1), [5, 3]);
    assert.deepEqual(now().stale, []);
    plan(5);
    assert.deepEqual(door(1), [5, undefined], 'the agent applied it: no longer shown as moved');
    plan(8);
    assert.deepEqual(door(1), [8, undefined], 'a later re-time by the agent shows where the sound really is');
    plan(1, 8);
    assert.deepEqual([door(1), door(2)], [[1, undefined], [8, undefined]], 'an old move never lands on a different sound');
    assert.deepEqual(now().stale, ['sfx/door.wav#1']);
    assert.deepEqual(mix({}, { 'sfx/door.wav#1': 5 }).lanes.SFX[1].start, 1, 'a move saved without its plan is not trusted');
    forget(root, now().stale);
    assert.deepEqual(read(inbox(root)).cues, {});
    plan(3);
    assert.deepEqual(door(1), [3, undefined], 'a dropped move does not come back when the plan returns');
    // The live page does the dropping itself.
    act({ kind: 'cue', cue: 'sfx/door.wav#1', start: 5 });
    plan(8);
    const live = await new Promise((a, b) => { const s = serve(root, false, 0); s.once('listening', () => a(s)).once('error', b) });
    try {
      const sfx = (await (await fetch('http://127.0.0.1:' + live.address().port + '/state')).json()).lanes.SFX[1];
      assert.deepEqual([sfx.start, sfx.planned], [8, undefined]);
      assert.deepEqual(read(inbox(root)).cues, {}, 'the page drops the stale move from its record');
    } finally { live.close(); live.closeAllConnections?.(); await delay(50) }
    act({ kind: 'undo' });
    assert.deepEqual(read(inbox(root)).cues, {}, 'undo after a drop does not bring the stale move back');
    put('order.json', order);
    fs.rmSync(inbox(root));
    ok('a move is dropped when the plan it was made against changes, also on the live page');

    // The client page is off unless asked for.
    const listen = (dir, extra) => new Promise((a, b) => { const s = serve(dir, false, port, extra); s.once('listening', () => a(s)).once('error', b) });
    // Port 4600 is the job's port. When another program on this computer already holds it, a free port is used and said.
    const up = async (extra, dir = root) => {
      const s = await listen(dir, extra).catch(e => { if (e.code !== 'EADDRINUSE' || !port) throw e; console.log('note port 4600 is held by another program; using a free port'); port = 0; return listen(dir, extra) });
      port = s.address().port; home = 'http://127.0.0.1:' + port; return s;
    };
    const down = async s => { s.close(); s.closeAllConnections?.(); await delay(50) };
    server = await up();
    assert.equal(server.review, undefined);
    assert.equal((await fetch(home + '/review/')).status, 404);
    assert.equal((await fetch(home + '/review/0000')).status, 404);
    await down(server);
    server = await up({ review: true });
    assert.match(server.review, /^\/review\/[0-9a-f]{32}$/);
    const base = home + server.review, key = server.review.split('/')[2];
    const token = /'x-studio':'([0-9a-f]{64})'/.exec(await (await fetch(home + '/')).text())[1];
    const client = await (await fetch(base)).text();
    assert(!client.includes(token), 'the client page never carries the maker token');
    assert.match(client, /Nothing here approves, posts or spends/);
    const post = (url, body, headers = {}) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', origin: home, ...headers }, body: JSON.stringify(body) });
    const note = { at: 12.53, text: 'The door  slams too late.', by: 'Ana' };
    assert.equal((await post(base + '/note', note)).status, 403, 'no key, no note');
    assert.equal((await post(base + '/note', note, { 'x-studio': key, origin: 'http://evil.example' })).status, 403);
    assert.equal((await post(home + '/change', { kind: 'gate', stage: 'purpose', id: 'round1', choice: 'approve', text: 'yes' }, { 'x-studio': key })).status, 403, 'the client key cannot reach the maker route');
    assert.equal((await post(base + '/change', { kind: 'gate', stage: 'purpose', id: 'round1', choice: 'approve', text: 'yes' }, { 'x-studio': key })).status, 404);
    for (const bad of [{ ...note, at: -1 }, { ...note, at: null }, { ...note, at: 90000 }, { ...note, text: ' ' }, { ...note, text: 'x'.repeat(2001) },
      { ...note, by: '' }, { ...note, by: '--by maker' }, { ...note, by: 'maker' }, { ...note, by: 'x'.repeat(61) }])
      assert.equal((await post(base + '/note', bad, { 'x-studio': key })).status, 400, 'refused: ' + JSON.stringify(bad).slice(0, 80));
    assert.equal((await post(base + '/note', { ...note, kind: 'gate', choice: 'approve', stage: 'purpose' }, { 'x-studio': key })).status, 200);
    const record = project();
    assert.deepEqual(record.makerStop, stop);
    assert.deepEqual(Object.keys(record).sort(), ['makerStop', 'notes', 'title'], 'a client note adds a note and nothing else');
    assert.deepEqual([record.notes[0].at, record.notes[0].by, record.notes[0].note], [12.5, 'client (Ana)', '12.5s The door slams too late.']);
    assert(!read(inbox(root)).messages.some(m => m.who === 'maker' && !['cue', 'undo'].includes(m.kind)), 'no maker answer is made up');
    const seen = await (await fetch(base + '/state')).json();
    assert.deepEqual(Object.keys(seen).sort(), ['film', 'notes', 'title']);
    assert.equal(seen.film.name, 'out/film.mp4');
    assert.deepEqual(seen.notes, [{ at: 12.5, text: 'The door slams too late.', by: 'client (Ana)' }]);
    assert.equal((await fetch(home + seen.film.url)).status, 200);
    const state = await (await fetch(home + '/state')).json();
    assert(state.reviewNotes.some(n => n.at === 12.5 && n.by === 'client (Ana)'), 'the maker sees the client note on the ruler');
    ok('client page off by default; its key adds timed notes to the record and can do nothing else');

    // The real pages in the headless browser.
    page = await openPage(home + '/', 1440, 900, { requireChrome: process.platform === 'win32' });
    const { run } = page, until = async (js, why) => { for (let i = 0; i < 100; i++) { if (await run(js)) return; await delay(100) } assert.fail(why) };
    await until('typeof data!=="undefined" && !!data && !data.busy', 'Studio loads');
    await run("go('Timeline')");
    await until("document.querySelectorAll('.wave').length===4", 'four sound blocks are drawn');
    assert.deepEqual(await run("[...document.querySelectorAll('.laneName')].map(e=>e.firstChild.textContent)"), ['Seconds', 'Shots', 'Stills', 'Voice', 'Music', 'SFX']);
    assert.deepEqual(await run("[...document.querySelectorAll('.stillBlock')].map(b=>b.querySelector('img')?.alt||b.textContent)"), ['shot01_v02.png', 'No still yet']);
    await run("document.querySelector('.stillBlock').click()");
    assert.equal(await run("$('modal').open && $('content').querySelector('img').alt"), 'shot01_v02.png', 'the still opens large');
    await run("$('modal').close()");
    assert.deepEqual(await run("[...document.querySelectorAll('.cueRow')].map(r=>r.dataset.cue+' '+r.querySelector('input').value)"),
      ['voice/narration.wav#0 0', 'music.wav#0 0', 'sfx/door.wav#0 6.25', 'sfx/door.wav#1 1']);
    assert(await run("[...document.querySelectorAll('.wave')].every(b=>b.getBoundingClientRect().width>=14&&/ s$/.test(b.querySelector('small').textContent))"), 'every block is wide enough to see and shows its start');
    // Pointer drag, one second to the right.
    const box = await run(`(()=>{const b=[...document.querySelectorAll('.wave')].find(b=>b.dataset.cue==='sfx/door.wav#1');b.scrollIntoView({block:'center'});
      const r=b.getBoundingClientRect(),a=document.querySelector('.band.ruler').getBoundingClientRect();
      const s=[...document.querySelectorAll('.graduation')];return {x:r.x+r.width/2,y:r.y+r.height/2,px:(s[1].getBoundingClientRect().x-s[0].getBoundingClientRect().x)/parseFloat(s[1].textContent),a:a.x}})()`);
    const mouse = (type, x) => page.send('Input.dispatchMouseEvent', { type, x: Math.round(x), y: Math.round(box.y), button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
    await mouse('mousePressed', box.x);
    for (const step of [.3, .6, 1]) await mouse('mouseMoved', box.x + box.px * step);
    await mouse('mouseReleased', box.x + box.px);
    await until("data.lanes.SFX[1].start!==1", 'the drag is saved');
    const dragged = read(inbox(root)).cues['sfx/door.wav#1'].to;
    assert(Math.abs(dragged - 2) < .08, 'one second to the right lands near 2 s, got ' + dragged);
    await until("[...document.querySelectorAll('.wave')].find(b=>b.dataset.cue==='sfx/door.wav#1')?.querySelector('small').textContent.includes('moved from 1 s')", 'the redrawn block says where it came from');
    // Keyboard path: the number in the cue list.
    await run(`(()=>{const i=document.querySelector('.cueRow[data-cue="music.wav#0"] input');i.value='3.2';i.dispatchEvent(new Event('change'))})()`);
    await until("data.lanes.Music[0].start===3.2", 'a typed start is saved');
    assert.equal(fs.readFileSync(path.join(root, 'order.json'), 'utf8'), order);
    assert.deepEqual(project().makerStop, stop);
    assert.equal(page.errors.length, 0, page.errors.join('\n'));
    await page.close(); page = null;
    ok('browser: stills lane, every cue listed, drag and typed moves saved, edit file untouched');

    page = await openPage(base, 390, 844, { requireChrome: process.platform === 'win32' });
    const r = page.run;
    for (let i = 0; i < 100 && !await r("document.querySelectorAll('#notes li').length===1"); i++) await delay(100);
    assert.equal(await r("document.querySelector('#notes li').textContent.includes('The door slams too late.')"), true);
    assert.equal(await r("document.querySelectorAll('button').length-document.querySelectorAll('#notes button').length"), 1, 'one button besides the note times: Add note');
    assert(await r("document.documentElement.scrollWidth<=innerWidth"), 'fits a phone width');
    await r("(()=>{by.value='Ben';at.value='31';at.dispatchEvent(new Event('input'));text.value='Music drowns the line.';add.click()})()");
    for (let i = 0; i < 100 && !await r("document.querySelectorAll('#notes li').length===2"); i++) await delay(100);
    assert.deepEqual(project().notes.map(n => [n.at, n.by]), [[12.5, 'client (Ana)'], [31, 'client (Ben)']]);
    assert.deepEqual(project().makerStop, stop);
    assert.equal(page.errors.length, 0, page.errors.join('\n'));
    await page.close(); page = null;
    await down(server); server = null;
    ok('browser: a client adds a timed note at phone width; the stop stays open');

    // A folder with no project keeps client notes in Studio's own record.
    put('out/film.mp4', 'film', bare);
    server = await up({ review: true }, bare);
    const k2 = server.review.split('/')[2];
    assert.equal((await post(home + server.review + '/note', note, { 'x-studio': k2 })).status, 200);
    assert.equal(fs.existsSync(path.join(bare, 'project.json')), false, 'a note never invents a project');
    assert.deepEqual(read(inbox(bare)).client.map(n => [n.at, n.note, n.by]), [[12.5, 'The door slams too late.', 'client (Ana)']]);
    assert.deepEqual((await (await fetch(home + server.review + '/state')).json()).notes, [{ at: 12.5, text: 'The door slams too late.', by: 'client (Ana)' }]);
    ok('a folder without a project keeps client notes in the Studio record');
    console.log('studio timeline self-test: ok');
  } finally {
    await page?.close();
    server?.close(); server?.closeAllConnections?.();
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 4 });
  }
}
