// node scripts/studio.mjs test talk: the talk editor, from takes to a rendered cut. Made-up takes only: a tone is a word, a pause is quiet,
// and a word file beside each take says what was "said". Every picture frame carries its take and frame number, so a cut is checked frame by frame.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { serve } from './studio.mjs';
import { openPage } from './browser.mjs';
import * as store from './talkcut-store.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
export const SCRIPT = ['The walls in this house breathe.', 'We opened one up to see why.', 'Behind it was a room nobody knew.', 'It had one chair and a letter.', 'The letter was addressed to me.'];
// what each take says: [words, pause before in seconds]. "um" is a filler; a line that stops early is a false start.
export const TAKES = [
  [['The walls in this house breathe', .5], ['We opened one', .6], ['We opened one up to see why', .9]],
  [['The walls in this house breathe', .5], ['We opened one up to see why', .6], ['Behind it was um a room nobody knew', .6]],
  [['Behind it was a room nobody', .5], ['It had one chair', .7], ['The letter was addressed to me', .8]],
];
const W = 160, H = 96, RATE = 48000;
// one take: words of 0.22 s as tones, 0.08 s between words, frames that carry the take and frame number as 16 black or white blocks
export function makeTake(file, number, said, { fps = 30, picture = true, words = true, draw } = {}) {
  const list = []; let t = 0;
  for (const [text, pause] of said) { t += pause; for (const w of text.split(' ')) { list.push({ word: w, start: +t.toFixed(3), end: +(t + .22).toFixed(3) }); t += .3 } list.at(-1).word += /um$/.test(text) ? '' : '.' }
  const seconds = Math.ceil((t + .6) * fps) / fps, n = Math.round(seconds * RATE), pcm = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) pcm.writeInt16LE(Math.round(20 * Math.sin(i * 12.9898) * Math.sin(i * 78.233)), i * 2); // the room: quiet, never digital silence
  list.forEach((w, k) => { const a = Math.round(w.start * RATE), b = Math.round(w.end * RATE), f = 220 + 40 * ((k + number) % 9);
    for (let i = a; i < b; i++) { const ramp = Math.min(1, (i - a) / 480, (b - i) / 480); pcm.writeInt16LE(Math.round(9000 * ramp * Math.sin((i - a) * 2 * Math.PI * f / RATE)), i * 2) } });
  const raw = file + '.s16', frames = Math.round(seconds * fps), bytes = draw ? draw.w * draw.h * 3 : W * H;
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(raw, pcm);
  const video = picture ? Buffer.alloc(frames * bytes) : null;
  if (picture) for (let f = 0; f < frames; f++) {
    if (draw) { draw.frame(video.subarray(f * bytes, (f + 1) * bytes), f / fps, list, number); continue }
    const code = number * 4096 + f; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) video[f * bytes + y * W + x] = code >> Math.floor(x / 10) & 1 ? 235 : 16;
  }
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...(picture ? ['-f', 'rawvideo', '-pix_fmt', draw ? 'rgb24' : 'gray', '-s', draw ? draw.w + 'x' + draw.h : W + 'x' + H, '-r', String(fps), '-i', 'pipe:0'] : []),
    '-f', 's16le', '-ar', String(RATE), '-ac', '1', '-i', raw, ...(picture ? ['-c:v', 'libx264', '-crf', '14', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-g', '30', '-c:a', 'aac', '-b:a', '160k', '-shortest'] : []), file], { input: video || undefined, encoding: 'utf8', maxBuffer: 1 << 26 });
  fs.rmSync(raw); assert.equal(r.status, 0, r.stderr);
  if (words) fs.writeFileSync(file + '.words.json', JSON.stringify(list));
  return { list, seconds };
}
export function makeTalk(root, options = {}) {
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'project.json'), JSON.stringify({ title: 'The breathing house', pipeline: 'talk' }));
  fs.writeFileSync(path.join(root, 'script.txt'), SCRIPT.join('\n') + '\n');
  TAKES.forEach((said, i) => makeTake(path.join(root, 'takes', 'take' + (i + 1) + '.mp4'), i + 1, said, options));
  // The maker pressed the flub key during take 1's last line.
  fs.writeFileSync(path.join(root, 'takes', 'takes.json'), JSON.stringify({ script: 'script.txt', takes: [{ file: 'take1.mp4', flubs: [5.2] }] }));
}
// the take and frame number every picture frame of a film carries
export function framesOf(file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', 'scale=' + W + ':' + H, '-pix_fmt', 'gray', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 28 }), out = [];
  for (let o = 0; o + W * H <= r.stdout.length; o += W * H) { let code = 0; for (let b = 0; b < 16; b++) if (r.stdout[o + 48 * W + b * 10 + 5] > 125) code |= 1 << b; out.push([code >> 12, code & 4095]) }
  return out;
}

const ok = s => console.log('ok   ' + s);
const sample = () => ({
  format: 'odysseus-talkcut', version: 1, kind: 'proposal', script: 'script.txt', fps: { num: 30, den: 1 }, air: .3, gap: 1,
  lines: [{ n: 1, text: 'Hello there.' }, { n: 2, text: 'Good bye.' }],
  takes: [{ id: 'take1', file: 'takes/take1.mp4', seconds: 6, picture: true, flubs: [], words: [{ w: 'Hello', a: 1, b: 1.3 }, { w: 'there.', a: 1.4, b: 1.7 }, { w: 'Good', a: 3, b: 3.3 }, { w: 'bye.', a: 3.4, b: 3.7 }] }],
  tries: [{ id: 'take1:0-1', line: 1, take: 'take1', from: 0, to: 1, match: 1, good: true, notes: [] }, { id: 'take1:2-3', line: 2, take: 'take1', from: 2, to: 3, match: 1, good: true, notes: [] }],
  picks: [{ line: 1, try: 'take1:0-1', why: 'The only try.' }], missing: [], changes: [],
  clips: [{ id: 'c1', line: 1, try: 'take1:0-1', take: 'take1', start: .9, end: 1.8 }, { id: 'c2', line: 2, try: 'take1:2-3', take: 'take1', start: 2.9, end: 3.8 }],
});

function fileTest(tmp) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(tmp, 'cut file '))), good = sample();
  fs.mkdirSync(path.join(root, 'takes')); fs.writeFileSync(path.join(root, 'takes', 'take1.mp4'), 'x'); fs.writeFileSync(path.join(tmp, 'outside.mp4'), 'x');
  assert.deepEqual(store.checkCut(good, root), [], 'a good cut passes untouched');
  assert.deepEqual(good, sample(), 'the checker changes nothing');
  for (const [why, spoil] of [
    [/format/, c => c.format = 'other'], [/version/, c => c.version = 9], [/kind/i, c => c.kind = 'final'],
    [/ends before it starts/, c => c.clips[0].end = .5], [/past the end of take1/, c => c.clips[1].end = 7], [/whole frame/, c => c.clips[0].start = .91],
    [/no take called/, c => c.clips[0].take = 'take9'], [/twice/, c => c.clips[1].id = 'c1'], [/no line 7/, c => c.clips[0].line = 7], [/is a try of line 2/, c => c.clips[0].try = 'take1:2-3'],
    [/order/, c => c.takes[0].words[0].a = 2], [/no word 9/, c => c.tries[0].to = 9], [/not a number/, c => c.clips[0].start = null],
    [/outside the project/, c => c.takes[0].file = '../outside.mp4'], [/outside the project/, c => c.takes[0].file = path.join(tmp, 'outside.mp4')], [/outside the project/, c => c.takes[0].file = 'takes\\..\\..\\outside.mp4'],
    [/not found/, c => c.takes[0].file = 'takes/none.mp4'], [/no list called clips/, c => delete c.clips],
  ]) { const bad = sample(); spoil(bad); assert.match(store.checkCut(bad, root).join('\n'), why) }
  if (process.platform !== 'win32') { fs.symlinkSync(path.join(tmp, 'outside.mp4'), path.join(root, 'takes', 'link.mp4')); const bad = sample(); bad.takes[0].file = 'takes/link.mp4'; assert.match(store.checkCut(bad, root).join(), /linked/) }
  ok('cut file: a good cut passes untouched; 18 planted faults, a path that leaves the project and a linked file are each named');

  store.saveProposal(root, good);
  const first = store.current(root), cutFile = path.join(root, 'talk', 'cut.json'), proposal = fs.readFileSync(path.join(root, 'talk', 'proposal.json'), 'utf8');
  assert.equal(first.cut.kind, 'maker'); assert.equal(fs.existsSync(cutFile), false, 'looking writes nothing');
  const trim = end => c => { c.clips[1].end = end; c.changes.push({ what: 'Moved the end of line 2.', line: 2 }) };
  store.edit(root, first.hash, trim(3.7));
  const bytes = fs.readFileSync(cutFile, 'utf8');
  assert.throws(() => store.edit(root, first.hash, trim(3.6)), /changed in another window/);
  assert.throws(() => store.edit(root, store.current(root).hash, trim(99)), /past the end/);
  assert.equal(fs.readFileSync(cutFile, 'utf8'), bytes, 'a refused edit leaves the file alone');
  store.edit(root, store.current(root).hash, trim(3.6));
  const later = fs.readFileSync(cutFile, 'utf8');
  store.undo(root, store.current(root).hash); assert.equal(fs.readFileSync(cutFile, 'utf8'), bytes, 'undo gives back the exact file');
  store.redo(root, store.current(root).hash); assert.equal(fs.readFileSync(cutFile, 'utf8'), later, 'redo too');
  assert.throws(() => store.redo(root, store.current(root).hash), /Nothing left to redo/);
  const again = sample(); again.picks[0].why = 'A second look.'; store.saveProposal(root, again);
  assert.equal(fs.readFileSync(cutFile, 'utf8'), later, 'a new proposal never touches the cut of the maker');
  const kept = fs.readdirSync(path.join(root, 'talk', 'versions'));
  assert.equal(fs.readFileSync(path.join(root, 'talk', 'versions', kept.filter(f => f.startsWith('proposal')).at(-1)), 'utf8'), proposal);
  assert.equal(kept.filter(f => f.startsWith('cut')).length, 3);
  for (let i = 0; i < 40; i++) store.edit(root, store.current(root).hash, trim(i % 2 ? 3.7 : 3.6));
  assert.equal(fs.readdirSync(path.join(root, 'talk', 'versions')).filter(f => f.startsWith('cut')).length, store.KEEP);
  assert.throws(() => store.saveProposal(root, { ...good, kind: 'maker' }), /proposal/i);
  ok('cut file: proposal and maker\'s cut are two files; the last ' + store.KEEP + ' versions stay; undo and redo give back the exact bytes');
}

const cli = (...args) => { const r = spawnSync(process.execPath, [path.join(here, 'talkcut.mjs'), ...args], { encoding: 'utf8', timeout: 240000, env: { ...process.env, ODYSSEUS_WHISPER: path.join(here, 'no whisper here') } }); return { status: r.status, text: r.stdout + r.stderr } }; // as on a computer with no speech model
const talkJson = (root, name) => JSON.parse(fs.readFileSync(path.join(root, 'talk', name), 'utf8'));

async function proposeTest(tmp) {
  const root = path.join(tmp, 'the project'); makeTalk(root);
  const sound = await import('./talkcut-sound.mjs'), r = cli('propose', root); assert.equal(r.status, 0, r.text);
  const cut = talkJson(root, 'proposal.json'), take = id => cut.takes.find(t => t.id === id);
  assert.deepEqual(store.checkCut(cut, root), []);
  assert.deepEqual(cut.picks.map(p => [p.line, p.try.split(':')[0]]), [[1, 'take2'], [2, 'take2'], [3, 'take2'], [5, 'take3']]);
  assert.match(r.text, /Line 2: try 3 of 3, take2 at 0:02\.9\d\. Every word of the line was heard\./);
  assert.match(r.text, /try 1 \(take1 at 0:02\.9\d\) stopped after "one"/); assert.match(r.text, /try 2 \(take1 at 0:04\.7\d\) was marked as a flub/);
  assert.match(r.text, /Line 4: NO GOOD TRY\. .*stopped after "chair"/); assert.deepEqual(cut.missing.map(m => m.line), [4]);
  assert(!cut.clips.some(c => c.line === 4), 'a line with no good try is not slipped in');
  assert.match(r.text, /Left out: "um"/);
  ok('propose: the best try of each line with its reason; the flub is left out; the line with no good try is said');

  const said = cut.clips.map(c => take(c.take).words.filter(w => (w.a + w.b) / 2 >= c.start && (w.a + w.b) / 2 < c.end).map(w => w.w).join(' ')).join(' | ');
  assert.equal(said, 'The walls in this house breathe. | We opened one up to see why. | Behind it was | a room nobody knew. | The letter was addressed to me.');
  for (const c of cut.clips) { const snd = sound.loudness(root, take(c.take)); for (const t of [c.start, c.end]) assert(sound.quietAt(snd, t), c.id + ' has an edge in sound at ' + t) }
  assert.equal(cut.clips[0].end, cut.clips[1].start, 'two lines said straight on in one take play straight on');
  // Word times that run into the pause (as whisper.cpp gives them) still end in quiet: the sound decides, not the word file.
  const loose = path.join(tmp, 'loose words'); makeTalk(loose);
  for (const n of [1, 2, 3]) { const f = path.join(loose, 'takes', 'take' + n + '.mp4.words.json'), L = JSON.parse(fs.readFileSync(f)); L.forEach((w, i) => { w.end = L[i + 1]?.start ?? w.end; w.start += .04 }); fs.writeFileSync(f, JSON.stringify(L)) }
  assert.equal(cli('propose', loose).status, 0);
  const l = talkJson(loose, 'proposal.json'); for (const c of l.clips) { const snd = sound.loudness(loose, l.takes.find(t => t.id === c.take)); assert(sound.quietAt(snd, c.start) && sound.quietAt(snd, c.end)) }
  ok('propose: every edge sits in real quiet, also when the word times are loose');

  store.edit(root, store.current(root).hash, c => { c.clips.pop(); c.changes.push({ what: 'Took out line 5.', line: 5 }) });
  const own = fs.readFileSync(path.join(root, 'talk', 'cut.json'), 'utf8');
  assert.match(cli('propose', root).text, /own cut was left alone/); assert.equal(fs.readFileSync(path.join(root, 'talk', 'cut.json'), 'utf8'), own);
  // A clean single take is proposed whole, with no join and nothing left out.
  const clean = path.join(tmp, 'clean'); makeTake(path.join(clean, 'takes', 'all.mp4'), 1, SCRIPT.map(s => [s.slice(0, -1), .5])); fs.writeFileSync(path.join(clean, 'script.txt'), SCRIPT.map(s => 'SAY: ' + s).join('\n'));
  const c = cli('propose', clean); assert.equal(c.status, 0, c.text); assert.match(c.text, /5 of 5 lines, 0 joins/); assert(!/Left out|NO GOOD/.test(c.text));
  // A take with no words is said, and never guessed.
  fs.rmSync(path.join(root, 'takes', 'take3.mp4.words.json')); assert.match(cli('propose', root).text, /take3: no word times/);
  assert.match(cli('propose', tmp).text, /No script/);
  ok('propose: the own cut is left alone; a clean take stays whole; a take with no words is said');

  // A separate microphone beside the camera, started 0.24 s late: sync.mjs measures it, and the cut uses its sound.
  const mic = path.join(tmp, 'mic'); makeTake(path.join(mic, 'takes', 'a.mp4'), 1, SCRIPT.map(s => [s.slice(0, -1), .5])); fs.writeFileSync(path.join(mic, 'script.txt'), SCRIPT.join('\n'));
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-ss', '0.24', '-i', path.join(mic, 'takes', 'a.mp4'), '-vn', path.join(mic, 'takes', 'a.wav')]);
  const m = cli('propose', mic), t = talkJson(mic, 'proposal.json').takes; assert.equal(m.status, 0, m.text); assert.equal(t.length, 1); assert(Math.abs(t[0].sound.offset - .24) < .015, 'offset ' + t[0].sound?.offset);
  ok('propose: a separate microphone is lined up by sync.mjs, ' + t[0].sound.offset + ' s');
}

// Studio on a free port, and its page in the headless browser
async function studioOn(root, size = [1440, 900], address = '/') {
  const server = await new Promise((a, b) => { const s = serve(root, false, 0); s.once('listening', () => a(s)).once('error', b) }), port = server.address().port, home = 'http://127.0.0.1:' + port;
  const token = /'x-studio':'([0-9a-f]{64})'/.exec(await (await fetch(home + '/')).text())[1];
  const post = (body, headers = {}) => fetch(home + '/talk', { method: 'POST', headers: { 'content-type': 'application/json', origin: home, 'x-studio': token, ...headers }, body: JSON.stringify(body) });
  const page = size && await openPage(home + address, ...size, { requireChrome: process.platform === 'win32' }), run = page?.run;
  const until = async (js, why, tries = 150) => { for (let i = 0; i < tries; i++) { if (await run(js)) return; await delay(100) } assert.fail(why + ' (' + JSON.stringify(await run("$('notice').textContent")) + ')') };
  const key = async (name, mods = 0) => { const code = { ' ': 32, Delete: 46, ArrowLeft: 37, ArrowRight: 39, z: 90 }[name], x = { key: name, code: name === ' ' ? 'Space' : name === 'z' ? 'KeyZ' : name, windowsVirtualKeyCode: code, modifiers: mods }; await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...x }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...x }) };
  const mouse = (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x: Math.round(x), y: Math.round(y), button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  const middle = js => run('(()=>{const e=' + js + ";e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()");
  const click = async js => { const [x, y] = await middle(js); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y) };
  return { server, page, run, until, key, mouse, middle, click, post, home, port, close: async () => { await page?.close(); server.close(); server.closeAllConnections?.() } };
}
const word = text => "[...document.querySelectorAll('#words .w')].find(e=>e.textContent===" + JSON.stringify(text) + ')', press = text => "[...document.querySelectorAll('button')].find(b=>b.offsetParent&&b.textContent.startsWith(" + JSON.stringify(text) + '))';
const saidOnPage = "[...document.querySelectorAll('#words .w')].map(e=>e.textContent).join(' ')";
// the take and frame the picture shows now, read from the blocks in it
const shownFrame = "(()=>{const x=talkAt.player.shows(),c=document.createElement('canvas');c.width=160;c.height=96;const g=c.getContext('2d');g.drawImage(x,0,0,160,96);let n=0;for(let b=0;b<16;b++)if(g.getImageData(b*10+5,48,1,1).data[0]>125)n|=1<<b;return [n>>12,n&4095]})()";

async function pageTest(tmp) {
  const root = path.join(tmp, 'page project'), file = path.join(root, 'talk', 'cut.json'); makeTalk(root);
  let s = await studioOn(root);
  try {
    const { run, until, key, mouse, middle, click } = s;
    await until("tab==='Talk'&&!!document.querySelector('.talkEmpty button')", 'the Talk page shows by itself');
    assert.match(await run("document.querySelector('.talkEmpty').textContent"), /3 takes are here\. No cut yet/); assert.equal(fs.existsSync(path.join(root, 'talk')), false, 'looking writes nothing');
    await run(press('Propose a cut') + '.click()'); await until("document.querySelectorAll('#words .w').length===26", 'the proposed words show');
    assert.equal(await run(saidOnPage), 'The walls in this house breathe. We opened one up to see why. Behind it was a room nobody knew. The letter was addressed to me.');
    assert.match(await run("document.querySelector('.talkLine.missing').textContent"), /Not in the cut\. It had one chair and a letter\..*No good try/);
    assert.equal(await run("document.querySelectorAll('#words .join').length"), 2);
    ok('page: shows by itself with takes, proposes on a press, and says the line with no good try');

    // Click a word: the sound and the picture go there, to the frame.
    const at = async (text, take) => { await click(word(text)); await until("talkAt.player.shows().seeking===false&&talkAt.player.shows().readyState>1", 'the picture arrives'); await delay(150);
      const [w, cut] = [await run("(()=>{const w=talkWords()[talkAt.to],r=talkRow(w.at);return {at:w.at,want:r.start+w.at-r.at,sound:talkAt.player.audio.currentTime}})()")]; assert(Math.abs(w.sound - w.at) < .02, 'sound at ' + w.sound + ' for ' + w.at);
      const got = await run(shownFrame); assert.equal(got[0], take); assert(Math.abs(got[1] - w.want * 30) <= 1, text + ': frame ' + got[1] + ' for ' + w.want * 30); return w };
    await at('opened', 2); await at('addressed', 3);
    ok('page: a click on a word moves picture and sound to it, also into another take');

    // Take words out: the cut closes up. Undo and redo give back the exact file.
    const long = await run('talkAt.view.seconds'); await click(word('in')); await key('ArrowRight', 8); await until("document.querySelectorAll('#words [aria-selected=true]').length===2", 'two words selected');
    await key('Delete'); await until("document.querySelectorAll('#words .w').length===24", 'the words go');
    assert.match(await run(saidOnPage), /^The walls house breathe\./); assert(await run('talkAt.view.seconds') < long - .4, 'the cut closes up');
    assert.equal(await run("document.querySelectorAll('#words .join').length"), 3); assert.equal(await run('Math.round(talkAt.player.bar.querySelector("input").max*1000)'), await run('Math.round(talkAt.view.seconds*1000)'));
    const one = fs.readFileSync(file, 'utf8'); assert.match(one, /Took out \\"in this\\"/);
    await at('house', 2); await key('Delete'); await until("document.querySelectorAll('#words .w').length===23", 'one more goes'); const two = fs.readFileSync(file, 'utf8');
    await key('z', 2); await until("document.querySelectorAll('#words .w').length===24", 'undo'); assert.equal(fs.readFileSync(file, 'utf8'), one, 'undo gives the exact cut');
    await key('z', 10); await until("document.querySelectorAll('#words .w').length===23", 'redo'); assert.equal(fs.readFileSync(file, 'utf8'), two, 'redo gives the exact cut');
    await run(press('Undo') + '.click()'); await until("document.querySelectorAll('#words .w').length===24", 'undo by button'); await run(press('Undo') + '.click()'); await until("document.querySelectorAll('#words .w').length===26", 'back to the proposal');
    assert.deepEqual({ ...talkJson(root, 'cut.json'), kind: 'proposal' }, talkJson(root, 'proposal.json'));
    ok('page: Delete takes the selected words out and closes up; undo and redo return the exact cut, by key and by button');

    // Swap a try, and put one in for the line that has none.
    await run("document.querySelector('.talkLine[data-line=\"1\"] .try').click()"); assert.match(await run("$('content').textContent"), /try 2 of 2, take2.*Every word of the line was heard/s);
    await run(press('Use this try') + '.click()'); await until("talkAt.view.rows[0].take==='take1'", 'the other try is in'); assert.match(await run(saidOnPage), /^The walls in this house breathe\. We/);
    await run("document.querySelector('.talkLine[data-line=\"4\"] .try').click()"); await run(press('Use this try') + '.click()'); await until("document.querySelectorAll('.talkLine.missing').length===0", 'line 4 is in');
    assert.match(await run(saidOnPage), /knew\. It had one chair\. The letter/);
    ok('page: a line changes to another try, and a line with no good try can still take one');

    // Drag an edge and hear it; then open it as far as the full take goes, with the keyboard too.
    await click(word('The')); await until("document.querySelector('.handle.end')", 'the wave shows');
    const box = await run("(()=>{const r=document.querySelector('.talkWave').getBoundingClientRect(),x=talkAt.view.rows[0],t=talkTake(x.take);return {px:r.width/(Math.min(t.seconds,x.end+2)-Math.max(0,x.start-2)),end:x.end}})()"), [hx, hy] = await middle("document.querySelector('.handle.end')"), before = fs.readFileSync(file, 'utf8');
    await mouse('mousePressed', hx, hy); for (const k of [.3, .7, 1]) await mouse('mouseMoved', hx + box.px * k, hy); await mouse('mouseReleased', hx + box.px, hy);
    await until('Math.abs(talkAt.view.rows[0].end-' + (box.end + 1) + ')<.08', 'the edge is moved'); await until('talkAt.playing', 'the edge is heard'); await until('!talkAt.playing', 'and it stops by itself');
    assert.match(await run(saidOnPage), /^The walls in this house breathe\. We opened We opened one/, 'opened again: the words behind the edge come back');
    await run(press('Show the whole take') + '.click()'); await until("[...document.querySelectorAll('.tw')].length===16", 'the full take shows');
    await run("document.querySelector('.handle.end').focus()"); await key('ArrowLeft'); await key('ArrowLeft'); const moved = await run("+document.querySelector('.handle.end').getAttribute('aria-valuenow')"); await until('Math.abs(talkAt.view.rows[0].end-' + moved + ')<.001', 'two frames by key');
    await until('!talkAt.playing', 'quiet again'); await run('talkHalt()'); await run(press('Undo') + '.click()'); await until('Math.abs(talkAt.view.rows[0].end-' + moved + ')>.05', 'undone'); await run(press('Undo') + '.click()'); await until('talkAt.view.rows[0].end===' + box.end, 'undone twice'); assert.equal(fs.readFileSync(file, 'utf8'), before);
    ok('page: a dragged edge is saved and played; it opens again into the full take; the arrows move it a frame');

    // It plays in time, across a join, and a proposal made meanwhile changes nothing here.
    await run('talkHalt();talkGo(0)'); await until("talkAt.player.shows().readyState>2", 'ready'); await key(' '); await until('talkAt.time>3.2', 'it plays'); const drift = await run("(()=>{const r=talkRow(talkAt.player.audio.currentTime),x=talkAt.player.shows();return Math.abs(x.currentTime-(r.start+talkAt.player.audio.currentTime-r.at))})()"); assert(drift < .12, 'the picture follows the sound within ' + drift);
    await key(' '); await until('!talkAt.playing', 'space stops it');
    assert.equal(await run("document.querySelector('#talk').scrollWidth<=innerWidth"), true); assert.equal(s.page.errors.length, 0, s.page.errors.join('\n'));
    ok('page: picture and sound play together through a join; space plays and stops');

    // The same key and folder checks as the rest of Studio.
    const hash = await run('talkAt.view.hash'), own = fs.readFileSync(file, 'utf8');
    for (const [headers, why] of [[{ 'x-studio': '' }, 'no key'], [{ origin: 'http://evil.example' }, 'another origin']]) assert.equal((await s.post({ do: 'undo', hash }, headers)).status, 403, why);
    const raw = (url, host) => new Promise((a, b) => http.get({ port: s.port, host: '127.0.0.1', path: url, headers: { host } }, r => { r.resume(); a(r.statusCode) }).on('error', b)), here_ = '127.0.0.1:' + s.port;
    assert.equal(await raw('/talk', 'evil.example'), 403); assert.equal(await raw('/talk/wave/..%2F..%2Fproject.json', here_), 404); assert.equal(await raw('/talk/sound/..%2f..%2fx.wav', here_), 404);
    for (const bad of [{ do: 'edge', clip: 'c1', side: 'end', time: 'x' }, { do: 'words', words: [{ clip: 'c1', word: 99 }] }, { do: 'swap', line: 1, to: 'take9:0-1' }, { do: 'constructor' }, { do: 'save', cut: {} }, {}]) assert.equal((await s.post({ hash, ...bad })).status, 400, JSON.stringify(bad));
    assert.match(await (await s.post({ do: 'words', hash: 'old', words: [] })).text(), /another window/); assert.equal(fs.readFileSync(file, 'utf8'), own);
    if (process.platform !== 'win32') { const t = path.join(root, 'takes', 'take3.mp4'); fs.renameSync(t, path.join(tmp, 'moved.mp4')); fs.symlinkSync(path.join(tmp, 'moved.mp4'), t); assert.match(await (await s.post({ do: 'undo', hash })).text(), /linked file/); assert.equal((await fetch(s.home + '/talk')).status, 400); fs.rmSync(t); fs.renameSync(path.join(tmp, 'moved.mp4'), t) }
    ok('page: no key, another origin, a bad change, an old cut and a linked take are refused');
  } finally { await s.close() }
  const none = path.join(tmp, 'no takes'); fs.mkdirSync(none); fs.writeFileSync(path.join(none, 'script.txt'), 'Hello.');
  s = await studioOn(none); try { await s.until("typeof data!=='undefined'&&!!data", 'loads'); assert.equal(await s.run("tab==='Film tree'&&[...$('nav').children].find(b=>b.textContent==='Talk').hidden"), true) } finally { await s.close() }
  s = await studioOn(root, [390, 844]); try { await s.until("document.querySelectorAll('#words .w').length>10", 'phone loads'); assert.equal(await s.run('document.documentElement.scrollWidth<=innerWidth'), true, 'fits a phone width') } finally { await s.close() }
  ok('page: a project without takes looks as before; the page fits a phone');
}

async function checkTest(tmp) {
  const { findings } = await import('./talkcut-check.mjs'), root = path.join(tmp, 'check project'); makeTalk(root);
  makeTake(path.join(root, 'takes', 'take4.mp4'), 4, [['It had one chair and a letter', .5]]); assert.equal(cli('propose', root).status, 0);
  const good = store.current(root).cut, look = spoil => { const c = structuredClone(good); spoil?.(c); assert.deepEqual(store.checkCut(c, root), []); return findings(c, root).map(f => f.kind + ' ' + f.text) }, f30 = f => +(f / 30).toFixed(6);
  assert.deepEqual(look(), [], 'the good cut has no finding'); const at = n => good.clips.findIndex(c => c.line === n);
  const only = (list, want) => { assert.equal(list.length, 1, want + ' gave ' + list.join(' / ')); assert.match(list[0], want) };
  only(look(c => c.clips.at(-1).end = f30(200)), /^clipped The end of "me" is cut off in line 5/);
  only(look(c => c.clips.at(-1).start = f30(153)), /^clipped The start of "The" is cut off in line 5/);
  only(look(c => { const c4 = c.clips.at(-2); c4.end = f30(85); c.takes.find(t => t.id === c4.take).words.push({ w: 'The', a: 2.6, b: 2.75 }) }), /^twice "The" is said twice across the join at line 5/);
  only(look(c => { c.lines[3].text = 'It had one chair and a letter, letter.'; c.takes.find(t => t.id === 'take4').words.at(-1).w = 'letter'; c.clips.splice(at(4) + 1, 0, { ...c.clips[at(4)], id: 'c99', start: f30(69) }) }), /^twice The same moment of take4 plays twice/);
  only(look(c => { c.lines[0].text += ' Oh.'; c.gap = .5 }).filter(x => /^gap/.test(x)).slice(0, 1), /^gap A gap of 0\.7 s after "breathe"/);
  only(look(c => { const t = c.tries.find(t => t.line === 4 && t.take === 'take3'), k = at(4); c.clips[k] = { ...c.clips[k], take: 'take3', try: t.id, start: f30(86), end: f30(130) } }), /^try Line 4 is not whole\. Missing: and, a, letter/);
  only(look(c => { const t = c.tries.find(t => t.line === 2 && t.flub), k = at(2); c.clips[k] = { ...c.clips[k], take: 'take1', try: t.id, start: f30(139), end: f30(210) }; c.clips[0].end = f30(77) }), /^try Line 2 uses a try that was marked as a flub/);
  only(look(c => { const k = at(4); c.clips[k] = { ...c.clips[k], take: 'take1', start: f30(13), end: f30(77) }; delete c.clips[k].try }), /^try The part placed for line 4 says line 1/);
  only(look(c => c.clips.splice(at(4), 1)), /^missing Line 4 is not in the cut/);
  ok('check: a cut word end or start, a word or a moment said twice, a gap, a wrong try, a flub and a missing line are each caught alone; the good cut passes');

  // Sound against picture: a microphone moved by 0.2 s after it was lined up.
  const mic = path.join(tmp, 'check mic'); makeTake(path.join(mic, 'takes', 'a.mp4'), 1, SCRIPT.map(s => [s.slice(0, -1), .5])); fs.writeFileSync(path.join(mic, 'script.txt'), SCRIPT.join('\n'));
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-ss', '0.24', '-i', path.join(mic, 'takes', 'a.mp4'), '-vn', path.join(mic, 'takes', 'a.wav')]); cli('propose', mic);
  assert.match(cli('check', mic).text, /the machine found no fault\. 0 of 0 joins heard/); assert.equal(cli('check', mic).status, 0);
  const pf = path.join(mic, 'talk', 'proposal.json'), p = JSON.parse(fs.readFileSync(pf)); p.takes[0].sound.offset += .2; fs.writeFileSync(pf, JSON.stringify(p));
  const late = cli('check', mic); assert.equal(late.status, 2); assert.match(late.text, /Sound and picture of a are 200 ms apart/);
  ok('check: a microphone 200 ms out is measured by sync.mjs and named; the lined-up one passes');

  // Joins heard: only a real play counts, on the server and on the page.
  const s = await studioOn(root), file = path.join(root, 'talk', 'heard.json');
  try {
    const { run, until, click } = s; await until("document.querySelectorAll('#words .join').length===3", 'the joins show'); const v = await run('talkAt.view'), J = v.joins;
    assert.equal(await run("$('talkCount').textContent"), '0 of 3 joins heard');
    const ask = async b => { const r = await s.post({ hash: v.hash, ...b }), t = await r.text(); return { status: r.status, text: t, json: r.ok ? JSON.parse(t) : null } };
    assert.match((await ask({ do: 'heard', key: J[0].key, to: J[0].at + 1 })).text, /another cut/, 'no play, no count');
    const early = (await ask({ do: 'playing', from: J[0].at - 1 })).json.play; assert.match((await ask({ do: 'heard', play: early, key: J[0].key, to: J[0].at + 1 })).text, /too quick to be a real play/);
    assert.match((await ask({ do: 'heard', play: early, key: J[2].key, to: J[0].at + 1 })).text, /not played through/); assert.equal(fs.existsSync(file), false);
    // Started, then stopped too soon; jumped over; and muted: none of them counts.
    await click("document.querySelector('#words .join')"); await until('talkAt.playing', 'a join plays'); await delay(500); await run('talkHalt()');
    await run('talkGo(' + (J[0].at + 1.2) + ')'); await run('void(talkAt.player.audio.muted=true)'); await run("document.querySelector('#words .join').click()"); await until('talkAt.playing', 'plays muted'); await until('!talkAt.playing', 'muted play ends'); await run('void(talkAt.player.audio.muted=false)');
    assert.equal(await run("$('talkCount').textContent"), '0 of 3 joins heard');
    await run("document.querySelector('#words .join').click()"); await until("$('talkCount').textContent==='1 of 3 joins heard'", 'one real play counts one'); await until('!talkAt.playing', 'ends');
    assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(file)).joins), [J[0].key]);
    await run("$('talkRound').click()"); await until("$('talkCount').textContent==='3 of 3 joins heard'", 'every join plays, one after the other', 300); assert.equal(await run("document.querySelectorAll('#words .join.heard').length"), 3);
    await until('!talkAt.playing', 'the round ends'); const line = "document.querySelector('.talkLine[data-line=\"5\"] .w')";
    await click(line); await run("document.querySelector('.handle.start').focus()"); await s.key('ArrowLeft'); await until("$('talkCount').textContent==='2 of 3 joins heard'", 'a changed edge is a join not heard'); await run('talkHalt()');
    await run(press('Undo') + '.click()'); await until("$('talkCount').textContent==='3 of 3 joins heard'", 'undo brings the heard join back');
    await run("(()=>{const h=document.querySelector('.handle.end');h.focus()})()"); await s.key('ArrowLeft', 8); await until("document.querySelectorAll('.finding').length===1", 'the wrong edge is caught on the page'); assert.match(await run("document.querySelector('.finding').textContent"), /The end of "me" is cut off/);
    assert.equal(s.page.errors.length, 0, s.page.errors.join('\n'));
  } finally { await s.close() }
  assert.match(cli('check', root).text, /The end of "me" is cut off[\s\S]*1 thing to look at\. 3 of 3 joins heard by the maker/);
  ok('check: the page plays every join; a stopped, muted, claimed or too quick play does not count; a changed edge must be heard again');
}

async function handoverTest(tmp) {
  const sound = await import('./talkcut-sound.mjs'), hand = (...a) => { const r = spawnSync(process.execPath, [path.join(here, 'handoff.mjs'), ...a], { encoding: 'utf8' }); return { status: r.status, text: r.stdout + r.stderr } };
  const root = path.join(tmp, 'hand over'), out = path.join(root, 'out'); makeTalk(root); makeTake(path.join(root, 'takes', 'take4.mp4'), 4, [['It had one chair and a letter', .5]]); assert.equal(cli('propose', root).status, 0);
  for (const r of [cli('render', root), hand(root, '--from', 'talk')]) { assert.equal(r.status, 1); assert.match(r.text, /not approved\. The maker approves it on the Talk page/) }
  assert.match(cli('approve', root).text, /own press in Studio/); assert.equal(fs.existsSync(out), false);
  const s = await studioOn(root); let cut;
  try {
    const { run, until, click } = s; await until("document.querySelectorAll('#words .join').length===3", 'loads'); const hash = await run('talkAt.view.hash');
    assert.equal(await run("$('talkApprove').disabled"), true); assert.match(await (await s.post({ do: 'approve', hash, text: 'yes' })).text(), /Hear every join first: 3 are left/); assert.equal((await s.post({ do: 'approve', hash, text: 'yes' }, { 'x-studio': '' })).status, 403);
    await click("$('talkRound')"); await until("!$('talkApprove').disabled", 'heard, so it can be approved', 300); await click("$('talkApprove')"); assert.equal(fs.existsSync(path.join(root, 'talk', 'approved.json')), false, 'no words, no approval');
    await run("$('talkYes').value='Good, use it.';$('talkYes').dispatchEvent(new Event('input'))"); await click("$('talkApprove')"); await until('!!talkAt.view.approved', 'approved');
    const a = talkJson(root, 'approved.json'); assert.deepEqual([a.words, a.hash, a.open], ['Good, use it.', hash, []]); assert(JSON.parse(fs.readFileSync(path.join(root, 'studio', 'inbox.json'))).messages.some(m => m.who === 'maker' && m.kind === 'talk' && m.text === 'Good, use it.'), 'the assistant hears of it');
    ok('hand over: nothing leaves before the maker approves on the page, in words, with every join heard; no command approves');
    await run(press('Make the film') + '.click()'); await until("/talk_v01\\.mp4/.test(document.querySelector('.talkSaid')?.textContent||'')", 'the film is made from the page', 600); assert.match(await run("document.querySelector('.talkSaid').textContent"), /In sync: within 1 frame/);
    cut = talkJson(root, 'cut.json'); assert.equal(s.page.errors.length, 0, s.page.errors.join('\n'));
  } finally { await s.close() }

  // Every frame of the film is the frame the cut asks for, and the sound is exactly as long as the picture.
  const film = path.join(out, 'talk_v01.mp4'), want = sound.layout(cut).flatMap(x => Array.from({ length: x.frames }, (_, k) => [+x.clip.take.at(-1), x.from + k])), got = framesOf(film);
  assert.deepEqual(got, want); const snd = sound.soundOf(root, cut); assert.equal(snd.total, want.length * 1600); assert.equal(fs.statSync(path.join(root, 'talk', 'cut.wav')).size, 44 + snd.total * 4);
  const again = cli('render', root); assert.equal(again.status, 0, again.text); assert(fs.existsSync(path.join(out, 'talk_v02.mp4')), 'an older film is never written over');
  // A join in the middle of two loud tones: no step bigger than the tones themselves make.
  const loud = structuredClone(cut), a = loud.clips[0], b = loud.clips.at(-1); loud.clips = [{ ...a, start: 22 / 30, end: 25 / 30 }, { ...b, start: 159 / 30, end: 162 / 30 }].map(c => ({ ...c, start: +c.start.toFixed(6), end: +c.end.toFixed(6) }));
  const j = sound.soundOf(root, loud).read(0, 9600), step = (from, to) => { let m = 0; for (let i = from + 1; i < to; i++) m = Math.max(m, Math.abs(j[i * 2] - j[i * 2 - 2])); return m }; const hard = (() => { const x = sound.soundOf(root, { ...loud, clips: [loud.clips[0]] }).read(0, 4800), y = sound.soundOf(root, { ...loud, clips: [loud.clips[1]] }).read(0, 1); return Math.abs(x.at(-2) - y[0]) })(); // what a plain cut there would jump
  assert(hard > .05, 'the planted join would click: ' + hard); assert(step(4000, 5600) < 1.5 * Math.max(step(500, 3500), step(6200, 9000)), 'no click: ' + step(4000, 5600));
  ok('hand over: ' + got.length + ' of ' + want.length + ' film frames are the frames of the cut; the sound is as long to the sample; no click at a join');

  const srt = fs.readFileSync(path.join(root, 'talk', 'captions.srt'), 'utf8'), { readCues } = await import('./captions.mjs'), cues = readCues(path.join(root, 'talk', 'captions.srt')); assert.equal(srt.replace(/^\d+$|^.*-->.*$/gm, '').split(/\s+/).filter(Boolean).join(' ').toLowerCase(), SCRIPT.join(' ').toLowerCase());
  const letter = store.timeOf(sound.layout(cut).at(-1).at, cut.fps), cue = cues.find(c => /^The letter/i.test(c.text)); assert(Math.abs(cue.start - letter - .06) < .1, 'the last line is captioned when it is said: ' + cue.start + ' near ' + letter);
  ok('hand over: captions carry the same words at their new times');

  const h = hand(root, '--from', 'talk', '--format', 'all'); assert.equal(h.status, 0, h.text); const parts = []; for (const x of sound.layout(cut)) x.on ? parts.at(-1).frames += x.frames : parts.push({ ...x });
  const otio = JSON.parse(fs.readFileSync(path.join(root, 'edit', 'cut.otio'))).tracks.children, edl = fs.readFileSync(path.join(root, 'edit', 'cut.edl'), 'utf8'), tc = f => [0, 0, Math.floor(f / 30), f % 30].map(v => String(v).padStart(2, '0')).join(':'); let at = 0;
  assert.deepEqual(otio[0].children.map(c => [c.name, c.source_range.start_time.value, c.source_range.duration.value]), parts.map(x => [x.clip.take + '.mp4', x.from, x.frames])); assert(otio[0].children.every(c => c.media_references.DEFAULT_MEDIA.available_range.duration.value > c.source_range.duration.value), 'the editor app can open every edge again'); assert.match(otio[1].children[0].name, /^talk-sound-[0-9a-f]{8}\.wav$/);
  for (const x of parts) { assert(edl.includes([x.from, x.from + x.frames, at, at + x.frames].map(tc).join(' ')), 'EDL event at ' + at); at += x.frames }
  assert.match(fs.readFileSync(path.join(root, 'edit', 'cut.fcpxml'), 'utf8'), new RegExp('start="' + (await import('./handoff.mjs')).ftime(parts[1].from, cut.fps) + '"')); assert.match(hand(root, '--from', 'talk', '--format', 'opencut').text, /talkcut\.mjs render/);
  ok('hand over: EDL, Final Cut XML and OTIO place each part at its own start in the full take, over the joined sound');

  // One changed frame and the approval no longer holds. Undo returns it.
  store.edit(root, store.current(root).hash, c => { c.clips.at(-1).end = store.timeOf(store.frameOf(c.clips.at(-1).end, c.fps) - 1, c.fps); c.changes.push({ what: 'x' }) }); assert.match(cli('render', root).text, /not approved/); assert.match(hand(root, '--from', 'talk').text, /not approved/);
  const d = cli('render', root, '--draft', 'yes'); assert.equal(d.status, 0, d.text); assert.match(d.text, new RegExp('Draft: .*' + (want.length - 1) + ' frames'));
  store.undo(root, store.current(root).hash); assert.equal(hand(root, '--from', 'talk').status, 0);
  // Another frame rate and a turned, smaller picture in the same cut: still counted to the frame. NTSC rates too.
  const mix = path.join(tmp, 'mixed'); makeTake(path.join(mix, 'takes', 'a.mp4'), 1, [['The walls in this house breathe', .5]], { fps: 24 }); makeTake(path.join(mix, 'takes', 'b.mp4'), 2, [['We opened one up to see why', .5]], { fps: 30 }); fs.writeFileSync(path.join(mix, 'script.txt'), SCRIPT.slice(0, 2).join('\n'));
  const n = path.join(mix, 'takes', 'a.mp4'); spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', n, '-vf', 'setpts=N/(24000/1001)/TB', '-r', '24000/1001', '-c:v', 'libx264', '-crf', '14', '-c:a', 'copy', path.join(mix, 'n.mp4')]); fs.renameSync(path.join(mix, 'n.mp4'), n); makeWords(n);
  assert.equal(cli('propose', mix).status, 0); const m = cli('render', mix, '--draft', 'yes'), mc = talkJson(mix, 'proposal.json'); assert.equal(m.status, 0, m.text); assert.deepEqual(mc.fps, { num: 24000, den: 1001 });
  const f = framesOf(path.join(mix, 'talk', 'draft.mp4')), l = sound.layout(mc); assert.equal(f.length, sound.cutFrames(mc)); assert.deepEqual(f.slice(0, l[0].frames), Array.from({ length: l[0].frames }, (_, k) => [1, l[0].from + k])); f.slice(l[0].frames).forEach(([t, k], i) => { assert.equal(t, 2); assert(Math.abs(k / 30 - (l[1].from + i) * 1001 / 24000) <= 1 / 30 + 1e-6, 'frame ' + k) });
  ok('hand over: a changed cut needs a new yes, undo returns the old one; 23.976 and 30 fps takes in one film stay on their frames');
}
async function recordTest(tmp) {
  const root = path.join(tmp, 'record'), takes = path.join(root, 'takes'); makeTalk(root); const s = await studioOn(root, null); let page;
  try {
    const ear = "window.ears=[];window.webkitSpeechRecognition=window.SpeechRecognition=function(){ears.push(this);this.start=()=>{this.on=true};this.stop=()=>{this.on=false}}";
    page = await openPage(s.home + '/talk/prompter', 1000, 700, { init: [ear], args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'], requireChrome: process.platform === 'win32' });
    const { run } = page, until = async (js, why) => { for (let i = 0; i < 150; i++) { if (await run(js)) return; await delay(100) } assert.fail(why + ' (' + await run("document.getElementById('msg').textContent") + ')') }, key = k => run("document.dispatchEvent(new KeyboardEvent('keydown',{key:" + JSON.stringify(k) + ',bubbles:true}))');
    assert.equal(await run("document.querySelectorAll('.line').length"), 5); await key('ArrowRight'); assert.equal(await run("document.getElementById('lineno').textContent"), '2 / 5');
    // Two tries of line 2, the first with a flub.
    await key('r'); await until("document.getElementById('rec').classList.contains('on')", 'it records'); await delay(1200); await key('f'); assert.match(await run("document.getElementById('msg').textContent"), /Flub marked at 1\.\d+ s/); await delay(2000); await key('r');
    await until("/Saved in the project: line-0/.test(document.getElementById('msg').textContent)", 'the take is saved'); const first = (await run("document.getElementById('msg').textContent")).split(': ')[1], n = +first.slice(5, 7);
    await run("document.querySelector('.line[data-n=\"" + n + "\"]').click()"); await key('r'); await until("document.getElementById('rec').classList.contains('on')", 'again'); await delay(2500); await key('r'); await until("/take-2/.test(document.getElementById('msg').textContent)", 'the second try is saved');
    assert.equal(await run("document.querySelector('.takes[data-n=\"" + n + "\"] .count').textContent.trim()"), '2 tries, 1 with a flub'); await run("document.querySelectorAll('.takes[data-n=\"" + n + "\"] input')[1].click()"); await delay(300);
    const j = JSON.parse(fs.readFileSync(path.join(takes, 'takes.json'))), mine = j.lines.find(l => l.n === n).takes; assert.deepEqual(mine.map(t => [t.flubs.length, t.keep]), [[1, false], [0, true]]); assert.deepEqual(j.takes, [{ file: 'take1.mp4', flubs: [5.2] }], 'what was in the list stays');
    const { probe } = await import('./talkcut-sound.mjs'), p = probe(path.join(takes, first)); assert(p.picture && p.sound && p.seconds > 1, 'the saved take has picture, sound and a length: ' + JSON.stringify(p));
    ok('record: the teleprompter opens from Studio, R saves a take in the project, F marks a flub, tries are counted per line');
    assert.equal(await run('ears.length'), 0, 'speech recognition is off by default'); assert.match(await run("document.getElementById('follow').parentNode.textContent"), /may send your sound to the maker of this browser/);
    await run("document.querySelector('.line').click();document.getElementById('follow').click()"); assert.equal(await run('ears.length===1&&ears[0].on'), true); await run("ears[0].onresult({results:[[{transcript:'the walls in this house breathe'}]]})"); assert.equal(await run("document.getElementById('lineno').textContent"), '2 / 5');
    await run("document.getElementById('follow').click()"); assert.equal(await run('ears[0].on'), false); assert.equal(page.errors.length, 0, page.errors.join('\n'));
    ok('record: the browser\'s speech recognition stays off until the box is ticked, and the line beside it says what it may send');
    const token = /"save":"([0-9a-f]{64})"/.exec(await (await fetch(s.home + '/talk/prompter')).text())[1], send = (q, headers = {}, body = 'x') => fetch(s.home + '/talk/take?' + q, { method: 'POST', headers: { 'content-type': 'video/webm', origin: s.home, 'x-studio': token, ...headers }, body }), before = fs.readdirSync(takes).length;
    for (const [q, h] of [['line=1&ext=webm', { 'x-studio': '' }], ['line=1&ext=webm', { origin: 'http://evil.example' }]]) assert.equal((await send(q, h)).status, 403); for (const [q, h] of [['line=9&ext=webm'], ['line=1&ext=../x'], ['line=1&ext=webm&flubs=x'], ['line=1&ext=webm', { 'content-type': 'text/plain' }]]) assert.equal((await send(q, h)).status, 400, q);
    assert.equal(fs.readdirSync(takes).length, before); ok('record: no key, another origin, a line or a file type that is not there are refused');
  } finally { await page?.close(); await s.close() }
}
// The faults a separate reviewer found on 23 Dec: each one is planted again here. Sound-only takes where the picture does not matter.
async function faultsTest(tmp) {
  const { bringIn, edits, findTries, norm } = await import('./talkcut-edit.mjs'), { findings } = await import('./talkcut-check.mjs'), { talkAct, talkView } = await import('./studio-talk.mjs');
  const make = (name, script, takes, ext = '.wav') => { const root = path.join(tmp, name); takes.forEach((said, i) => makeTake(path.join(root, 'takes', 'take' + (i + 1) + ext), i + 1, said.map(t => [t, .5]), { picture: ext === '.mp4' })); fs.writeFileSync(path.join(root, 'script.txt'), script.join('\n')); return root };
  // 1. a word that only sounds right never beats the right one, and is named when it is all there is
  const line = 'Always turn the power off before you open the panel', near = line.replace('power', 'tower');
  let root = make('sounds alike', [line], [[line], [near]]), r = cli('propose', root), cut = talkJson(root, 'proposal.json'); assert.equal(cut.picks[0].try.split(':')[0], 'take1', r.text); assert.match(r.text, /Every word of the line was heard\..*take2 at .* says "tower" where the script has "power"/);
  root = make('only the wrong one', [line], [[near]]); r = cli('propose', root); assert.match(r.text, /It says "tower" where the script has "power", the best there is\. Listen to it\./); r = cli('check', root); assert.equal(r.status, 2); assert.match(r.text, /Line 1 says "tower" where the script has "power"/);
  ok('faults: a right word beats one that sounds like it, and the wrong one is named by the proposal and the check');

  // 6 and 7. hyphens, numbers, accents and other alphabets
  for (const l of ['We built a full-time crew', 'Our first-ever long-term plan', 'The boat costs $20,000 today', 'It was 3.5 metres long', 'Il a \u00e9t\u00e9 \u00e0 la f\u00eate', '\u042d\u0442\u043e\u0442 \u0434\u043e\u043c \u0434\u044b\u0448\u0438\u0442 \u043d\u043e\u0447\u044c\u044e', '\u092f\u0939 \u0918\u0930 \u0930\u093e\u0924 \u092e\u0947\u0902 \u0938\u093e\u0901\u0938 \u0932\u0947\u0924\u093e \u0939\u0948', '\u0647\u0630\u0627 \u0627\u0644\u0628\u064e\u064a\u0652\u062a \u0643\u064e\u0628\u0650\u064a\u0631']) {
    const t = findTries([{ n: 1, text: l.normalize('NFD') }], l.split(' ').map((w, i) => ({ w, a: i, b: i + .5 }))); assert.deepEqual([t.length, t[0]?.match, t[0]?.missing, t[0]?.extra, t[0]?.as, t[0]?.from, t[0]?.to], [1, 1, [], [], [], 0, l.split(' ').length - 1], l) }
  assert.equal(norm('20,000'), norm('20000')); assert.deepEqual(findTries([{ n: 1, text: 'We work full time' }, { n: 2, text: 'Time is short' }], ['We', 'work', 'full-time', 'Time', 'is', 'short'].map((w, i) => ({ w, a: i, b: i + .5 }))).map(t => [t.line, t.from, t.to]), [[1, 0, 2], [2, 3, 5]], 'a word belongs to one try');
  root = make('dom', ['\u042d\u0442\u043e\u0442 \u0434\u043e\u043c \u0434\u044b\u0448\u0438\u0442', '\u041c\u044b \u0436\u0438\u0432\u0451\u043c \u0437\u0434\u0435\u0441\u044c'], [['\u042d\u0442\u043e\u0442 \u0434\u043e\u043c \u0434\u044b\u0448\u0438\u0442', '\u041c\u044b \u0436\u0438\u0432\u0451\u043c \u0437\u0434\u0435\u0441\u044c']]); r = cli('propose', root); assert.equal(r.status, 0, r.text); assert.match(r.text, /2 of 2 lines/);
  ok('faults: hyphens, numbers and accents match their script; a talk wholly in Russian is proposed, Hindi and Arabic words match');

  // 2, 3, 4 and 8. after the approval, in a folder with no project.json
  const { approve, approved } = await import('./talkcut-render.mjs'), { joins } = await import('./talkcut-edit.mjs'), hear = root => store.record(root, 'heard', { joins: {} }, h => { for (const j of joins(store.current(root).cut)) h.joins[j.key] = { times: 1 }; return true }), hand = (...a) => { const q = spawnSync(process.execPath, [path.join(here, 'handoff.mjs'), ...a], { encoding: 'utf8' }); return { status: q.status, text: q.stdout + q.stderr } };
  root = make('after the yes', SCRIPT.slice(0, 2), [SCRIPT.slice(0, 2).map(x => x.slice(0, -1))], '.mp4'); assert.equal(cli('propose', root).status, 0); hear(root); approve(root, store.current(root).hash, 'Good.');
  const srt = path.join(root, 'talk', 'captions.srt'); assert.equal(cli('render', root).status, 0); fs.writeFileSync(srt, fs.readFileSync(srt, 'utf8').replace('house', 'House')); const mine = fs.readFileSync(srt, 'utf8');
  r = cli('render', root, '--draft', 'yes'); assert.equal(r.status, 0, r.text); assert.equal(fs.readFileSync(srt, 'utf8'), mine, 'a draft leaves the captions alone'); assert(fs.existsSync(path.join(root, 'talk', 'draft.srt')));
  r = cli('render', root); assert.match(r.text, /Your corrected captions were kept/); assert.equal(fs.readFileSync(srt, 'utf8'), mine);
  r = hand(root, '--from', 'talk', '--format', 'all'); assert.equal(r.status, 0, r.text); assert(r.text.includes(path.join(root, 'takes')), r.text); const snd = path.join(root, 'edit', fs.readdirSync(path.join(root, 'edit')).find(f => /^talk-sound-.*\.wav$/.test(f))), was = fs.readFileSync(snd);
  store.edit(root, store.current(root).hash, c => edits.words(c, root, { words: [{ clip: c.clips[0].id, word: 3 }] })); assert.equal(cli('render', root, '--draft', 'yes').status, 0); assert(was.equals(fs.readFileSync(snd)), 'the editor app keeps its sound');
  hear(root); approve(root, store.current(root).hash, 'Yes.'); r = cli('render', root); assert.equal(r.status, 0, r.text); assert.match(r.text, /kept as talk\/captions-yours-1\.srt/); assert.equal(fs.readFileSync(path.join(root, 'talk', 'captions-yours-1.srt'), 'utf8'), mine);
  const films = fs.readdirSync(path.join(root, 'out')).length; makeTake(path.join(root, 'takes', 'take1.mp4'), 1, [['Something else was said here now', .7], ['We opened nothing at all today', .5]]); assert.equal(approved(root), null);
  for (const q of [cli('render', root), hand(root, '--from', 'talk'), cli('render', root, '--draft', 'yes')]) { assert.equal(q.status, 1, q.text); assert.match(q.text, /take1 was changed after its words were read/) } assert.equal(fs.readdirSync(path.join(root, 'out')).length, films); assert.throws(() => approve(root, store.current(root).hash, 'Yes.'), /was changed/);
  ok('faults: a take recorded again stops the film, the handover and the yes; a draft leaves corrected captions and a handed-over sound alone; no project.json needed');

  // 5. a take the cut does not play may be deleted; one it does play is named, and the maker can still start again
  root = make('deleted', [SCRIPT[0]], [[SCRIPT[0].slice(0, -1)], ['We opened one up']]); assert.equal(cli('propose', root).status, 0); store.edit(root, store.current(root).hash, c => { c.changes.push({ what: 'mine' }) });
  fs.rmSync(path.join(root, 'takes', 'take2.wav')); assert.deepEqual(talkView(root).findings, []); store.undo(root, store.current(root).hash); store.redo(root, store.current(root).hash); assert.equal(cli('render', root, '--draft', 'yes').status, 0);
  makeTake(path.join(root, 'takes', 'take3.wav'), 3, [[SCRIPT[0].slice(0, -1), .5]], { picture: false }); fs.rmSync(path.join(root, 'takes', 'take1.wav')); assert.match(talkView(root).findings[0].text, /take1.*was not found\. Put it back/); assert.equal(cli('propose', root).status, 0); assert.equal(talkAct(root, { do: 'again', hash: talkView(root).hash }).rows[0].take, 'take3');
  ok('faults: deleting a take does not lock the cut; start again works');

  // 9 and 10. a line added on top moves no part; a take recorded again takes the proposal's parts and says so
  root = make('new line', SCRIPT.slice(0, 2), [[SCRIPT[0].slice(0, -1)], [SCRIPT[1].slice(0, -1)]]); assert.equal(cli('propose', root).status, 0); store.edit(root, store.current(root).hash, c => { c.changes.push({ what: 'mine', line: 1 }) }); const parts = store.current(root).cut.clips.map(c => [c.take, c.start, c.end]);
  fs.writeFileSync(path.join(root, 'script.txt'), [SCRIPT[4], ...SCRIPT.slice(0, 2)].join('\n')); makeTake(path.join(root, 'takes', 'take3.wav'), 3, [[SCRIPT[4].slice(0, -1), .5]], { picture: false }); assert.equal(cli('propose', root).status, 0); talkAct(root, { do: 'bring', hash: store.current(root).hash });
  cut = store.current(root).cut; assert.deepEqual(cut.clips.map(c => c.line), [2, 3]); assert.deepEqual(cut.clips.map(c => [c.take, c.start, c.end]), parts); assert(cut.clips.every(c => c.try), 'each keeps its try'); assert.deepEqual(findings(cut, root).map(f => f.kind), ['missing']);
  talkAct(root, { do: 'swap', hash: store.current(root).hash, line: 1, to: cut.tries.find(t => t.line === 1).id }); cut = store.current(root).cut; assert.deepEqual(cut.clips.map(c => c.line), [1, 2, 3]); assert.deepEqual(findings(cut, root), []);
  makeTake(path.join(root, 'takes', 'take1.wav'), 1, [['Oh', .4], [SCRIPT[0].slice(0, -1), 1.2]], { picture: false }); assert.equal(cli('propose', root).status, 0); talkAct(root, { do: 'bring', hash: store.current(root).hash }); cut = store.current(root).cut; assert.match(cut.changes.at(-1).what, /take1 was recorded again, so line 2 now uses the proposal/); assert.deepEqual(findings(cut, root), []); assert.deepEqual(cut.clips.filter(c => c.line !== 2).map(c => c.take), ['take3', 'take2']);
  assert.throws(() => bringIn(cut, { ...cut, lines: cut.lines.slice(1), tries: [], clips: [] }), /no longer in the script/);
  ok('faults: parts follow the words of their line; a take recorded again is replaced and said');
}
const makeWords = file => { const w = file + '.words.json', t = new Date(Date.now() + 1000); fs.utimesSync(w, t, t) }; // the word file must be newer than its take

export async function talkTest(only) {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'studio talk ')));
  try {
    for (const [name, run] of Object.entries({ file: fileTest, propose: proposeTest, page: pageTest, check: checkTest, handover: handoverTest, record: recordTest, faults: faultsTest })) if (!only || only === name) await run(tmp);
    console.log('studio talk self-test: ok');
  } finally { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 4 }) }
}
