// The studio's own test: every agent's row, card and hand-off on its normal entry point (agents.mjs brief / gate / go, spend.mjs),
// each with a planted fault, then one brief run twice to a real delivery. Run by agents.mjs test (all of it) and agents.mjs coverage (--rows-only).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)); // import.meta.dirname needs Node 20.11, and Node 18 is promised

import { checkCoverage, agentFolder, checkOriginal, rows, handoff, finishing, callCrew } from './crewcall.mjs';

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-'));
process.env.ODYSSEUS_BRAIN = path.join(temp, 'memory');
// Athena's engine is its own theme. Here its contract stands in for it: "film <project>" exits 0 with the engine's line only when a
// review of that exact file is on record, and refuses the old test-only "judge" as the engine does. A real engine, when the caller
// set ODYSSEUS_ATHENA, is called at the end.
const realEngine = process.env.ODYSSEUS_ATHENA && fs.existsSync(process.env.ODYSSEUS_ATHENA) ? process.env.ODYSSEUS_ATHENA : '';
const stub = path.join(temp, 'athena-stub.mjs');
fs.writeFileSync(stub, `import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto';
const [cmd, d] = process.argv.slice(2);
if (cmd !== 'film') { console.error('Legacy scoring is test-only. Use brief T2 and check T2 with independent readers.'); process.exit(2); }
const out = path.join(d, 'out'), film = fs.readdirSync(out).filter(f => /\\.mp4$/.test(f)).map(f => path.join(out, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
const sha = createHash('sha256').update(fs.readFileSync(film)).digest('hex'), note = path.join(d, 'stub-review.json');
if (!fs.existsSync(note) || JSON.parse(fs.readFileSync(note, 'utf8')).sha256 !== sha) { console.error('Missing athena timecoded picture and sound review for ' + sha.slice(0, 12)); process.exit(2); }
console.log('Athena reviewed picture and audio on 1 copies. Owner approval is separate.');
`);
process.env.ODYSSEUS_ATHENA = stub;
const run = (script, args, status = 0, env = {}) => {
  const r = spawnSync(process.execPath, [path.join(HERE, script + '.mjs'), ...args], { cwd: temp, encoding: 'utf8', env: { ...process.env, ...env }, maxBuffer: 64 * 1024 * 1024 });
  assert.equal(r.status, status, script + ' ' + args.join(' ') + '\n' + (r.stdout + r.stderr).slice(-1500));
  return r.stdout + r.stderr;
};
// the maker's typed yes: only node tools/crew-test.mjs crewcall-test can write one (its throwaway account)
const SAYS = process.env.ODYSSEUS_TEST_SAYS ? await import(process.env.ODYSSEUS_TEST_SAYS) : null; let nth = 0;
const typedYes = (text = 'yes, that is approved, number ' + ++nth) => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1100); SAYS.say(text); return ['--maker-said', text]; };
const make = title => run('project', ['new', title, '--in', temp]).match(/^Made (.+)$/m)[1];
const ff = (...args) => { const r = spawnSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args], { maxBuffer: 64 * 1024 * 1024 }); assert.equal(r.status, 0, String(r.stderr)); return r.stdout; };
const sha256 = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const castSay = text => text.split('\n').find(l => l.startsWith('Cast for ')) + ' ' + text.split('\n').find(l => l.startsWith('Their agent files'));
const thumbFor = (at, out) => { ff('-f', 'lavfi', '-i', 'color=c=0x203040:s=720x1280', '-frames:v', '1', path.join(at, 'frame.png')); run('thumb', ['--pic', path.join(at, 'frame.png'), '--text', 'Who|*DID IT?*', '--look', 'yellow-box', '--for', 'vertical', path.join(at, out)]); }; // a real thumbnail, as every job for the internet has one
const read0 = file => fs.readFileSync(file, 'utf8');
const json = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const sealed = file => { const { digest, ...data } = json(file); assert.equal(createHash('sha256').update(JSON.stringify(data)).digest('hex'), digest, file); return data; };

// ---- what a normal project brings to the finish gate: shots graded to a hero, every sound layer mixed in one pass with its stems
// and receipt, and one master per platform. Made with the skill's own tools (grade.mjs, mix.mjs --stems, export.mjs).
const lav = (src, ...to) => ff('-f', 'lavfi', '-i', src, ...to);
const SCENE = 'testsrc2=size=270x480:rate=30', OFF = SCENE + ',colorbalance=rs=0.3:bs=-0.3:rm=0.3:bm=-0.3,eq=brightness=0.08';
const SPEECH = '(0.3*sin(2*PI*220*t)+0.2*sin(2*PI*440*t)+0.1*sin(2*PI*1200*t))';
const TONE = { voice: 'aevalsrc=' + SPEECH + '*lt(mod(t\\,0.4)\\,0.28)*(1-0.85*between(t\\,5\\,10)):s=48000', // syllables, with a quiet aside in the middle
  flat: 'aevalsrc=' + SPEECH + ':s=48000', // one unbroken level: the lifeless mix
  steady: 'aevalsrc=' + SPEECH + '*lt(mod(t\\,0.4)\\,0.28)*lt(mod(t\\,3)\\,2.4):s=48000', // a narrator at one level who only breathes: under 3 LU, and normal
  music: 'aevalsrc=(0.25*sin(2*PI*110*t)+0.2*sin(2*PI*165*t)+0.15*sin(2*PI*330*t))*(0.6+0.4*sin(2*PI*t/7)):s=48000',
  sfx: 'aevalsrc=0.6*sin(2*PI*1800*t)*lt(mod(t\\,0.6)\\,0.05):s=48000', room: 'anoisesrc=color=pink:amplitude=0.02:sample_rate=48000' };
const stems = (dir, seconds = 11, from = 0) => { fs.mkdirSync(path.join(dir, 'sound'), { recursive: true });
  for (const [k, src] of Object.entries(TONE)) lav(src, '-ss', String(from), '-t', String(seconds), path.join(dir, 'sound', k + '.wav')); };
const mixdown = (dir, o = {}) => run('mix', ['--voice', path.join(dir, 'sound', (o.voice || 'voice') + '.wav'), '--music', path.join(dir, 'sound/music.wav'), '--sfx', path.join(dir, 'sound/sfx.wav'),
  ...(o.noRoom ? [] : ['--ambience', path.join(dir, 'sound/room.wav')]), path.join(dir, 'sound/mix.wav'), '--for', 'shorts', '--stems', path.join(dir, 'sound/stems'), ...(o.more || [])]);
const shot = (dir, name, src = SCENE) => { fs.mkdirSync(path.join(dir, 'make'), { recursive: true }); lav(src, '-t', '2', '-pix_fmt', 'yuv420p', path.join(dir, 'make', name)); return path.join(dir, 'make', name); };
// the cut with the locked mix on it, then one master per platform
const master = (dir, picture = SCENE, seconds = 11, name = 'cut') => { const cut = path.join(dir, 'edit', name + '.mp4'); fs.mkdirSync(path.dirname(cut), { recursive: true });
  ff('-f', 'lavfi', '-i', picture, '-i', path.join(dir, 'sound/mix.wav'), '-t', String(seconds), '-ac', '2', '-pix_fmt', 'yuv420p', cut);
  run('export', [cut, path.join(dir, 'out'), '--for', 'shorts']); return path.join(dir, 'out', 'shorts.mp4'); };

// ---- the crew called only when a job needs it (roles.mjs), each on the real gate of a made-up project: the planted fault is refused in plain
// words, the good case goes through and is locked, and the run log says why each role was or was not called. --roles-only runs just this.
if (!process.argv.includes('--rows-only') && !process.argv.includes('--crew-only') && !process.argv.includes('--cast-only')) {
  const t = make('Called crew'), T = f => path.join(t, f), put = (f, text) => { fs.mkdirSync(path.dirname(T(f)), { recursive: true }); fs.writeFileSync(T(f), text); };
  const pj0 = json(T('project.json')), set = change => fs.writeFileSync(T('project.json'), JSON.stringify({ ...json(T('project.json')), ...change }));
  const ask = (...args) => { const r = spawnSync(process.execPath, [path.join(HERE, 'agents.mjs'), ...args], { cwd: temp, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); return { code: r.status, text: r.stdout + r.stderr }; };
  const gate = k => ask('gate', k, t), log = () => fs.readFileSync(T('studio/run.log'), 'utf8'), last = who => log().trim().split('\n').filter(l => l.split(' ')[1] === who).at(-1) || '';
  const locked = f => sealed(T('studio/' + f + '.json')), ok = k => console.log('PASS + FAULT ' + k);
  const RIGHTS = (assets = '', people = '') => '# Rights\n\n| Asset | Kind | Source | Licence | Proof | Credit |\n|---|---|---|---|---|---|\n| voice.wav | voice | my own recording | my own | - | - |\n' + assets
    + '\n## People and voices\n\n| Who | In which shot | Consent | Where it is kept |\n|---|---|---|---|\n' + people + '\n## Labels\n\n**AI made or changed something that looks real:** no\n**Paid promotion, free product or affiliate links:** no\n**Made for kids:** no\n';
  const CLEAN = 'HEAR: The lamp in the tower went dark at midnight.\nSHOT: the tower, wide\nHEAR: By morning the harbour was full of boats.\nHEAR: Nobody ever lit it again.\n';

  // Solon: a named person accused with nothing that proves it is stopped; the same line with the court record, or an invented character, goes on
  put('script.txt', CLEAN + 'HEAR: Everyone knows that Marcus Vell stole the widows fund.\n');
  let r = gate('script');
  assert.equal(r.code, 2, r.text);
  assert.match(r.text, /Solon: script\.txt says "Everyone knows that Marcus Vell stole the widows fund\.".*accuses Marcus Vell.*facts\.md has no row that proves it/s);
  assert.match(last('Solon'), / script - - "refused: /);
  assert.ok(!fs.existsSync(T('studio/legal.json')), 'a refused claim was locked');
  put('facts.md', '| Claim | Source 1 | Source 2 | Kind | Note |\n|---|---|---|---|---|\n| Marcus Vell stole the widows fund | https://court.example.org/vell | Hall, The Vell Trial, 1931 | secondary | |\n');
  assert.match(gate('script').text, /Solon: script\.txt says/); // hearsay is no proof
  put('facts.md', read0(T('facts.md')).replace('| secondary |', '| primary |'));
  r = gate('script');
  assert.doesNotMatch(r.text, /Solon: script/);
  assert.equal(locked('legal').claims[0].name, 'Marcus Vell');
  put('facts.md', read0(T('facts.md')).replace('| primary |', '| secondary |').replace('widows fund |', 'widows fund in 1893 |'));
  assert.doesNotMatch(gate('script').text, /Solon: script\.txt says/); // long dead: a sourced row with its year
  fs.rmSync(T('facts.md')); put('rights.md', RIGHTS('', '| Marcus Vell | all | invented | - |\n'));
  assert.doesNotMatch(gate('script').text, /Solon: script/);
  fs.rmSync(T('rights.md')); put('script.txt', CLEAN);
  gate('script');
  assert.match(last('Solon'), / script - - "not called: nobody named is accused/);
  // at the greenlight: music with nothing that proves the licence, and a deal with holes in it
  put('rights.md', RIGHTS('| theme.mp3 | music | a site | found online | - | - |\n'));
  assert.match(gate('light').text, /Solon: rights\.md: theme\.mp3: "found online" is not a permission/);
  put('rights.md', RIGHTS('| theme.mp3 | music | https://example.org/theme | CC0 | page saved 2026-12-01 | - |\n'));
  put('money.md', '## Deal: Acme\n\nThey pay later.\n');
  assert.match(gate('light').text, /Solon: money\.md: a deal is not written down in full/);
  fs.rmSync(T('money.md'));
  assert.doesNotMatch(gate('light').text, /Solon: (rights|money|script)/);
  assert.match(last('Solon'), / light studio\/legal\.json [0-9a-f]{64} /);
  // the off switch is the maker's, logged each time; an empty reason is no reason
  put('script.txt', CLEAN + 'HEAR: Marcus Vell stole the widows fund.\n');
  set({ solon: { off: '' } }); assert.match(gate('script').text, /Solon: script/);
  set({ solon: { off: 'the paper has its own lawyer' } }); assert.match(gate('script').text, /Solon is switched off for this project by the maker/);
  assert.match(last('Solon'), /"off by the maker: the paper has its own lawyer"/);
  set({ solon: undefined }); put('script.txt', CLEAN);
  ok('solon');

  // Aristarchus: a misspelling, a doubled word, a name spelled unlike the fact sheet, a caption that differs from the script
  put('facts.md', '| Claim | Source 1 | Source 2 | Kind | Note |\n|---|---|---|---|---|\n| Stephen Puleo wrote about the harbour | https://a.example.org | https://b.example.com | primary | |\n');
  for (const [line, want] of [['They recieve no answer.', /"recieve" \(receive\)/], ['The lighthosue stood alone.', /"lighthosue" \(lighthouse\)/], ['It fell into the the sea.', /"the the"/], ['Stephen Puelo saw it.', /"Puelo" \(Puleo, as in facts\.md\)/]]) {
    put('script.txt', CLEAN + 'HEAR: ' + line + '\n'); r = gate('script');
    assert.equal(r.code, 2, r.text); assert.match(r.text, /Aristarchus: script\.txt/); assert.match(r.text, want);
  }
  put('script.txt', CLEAN + 'HEAR: Stephen Puleo saw it.\n');
  assert.doesNotMatch(gate('script').text, /to correct/);
  assert.equal(locked('proof').read[0].file, 'script.txt');
  put('script.txt', CLEAN + 'HEAR: The bridle hung by the kettle.\n'); r = gate('script'); // good words the guides never use: shown to read, never refused
  assert.doesNotMatch(r.text, /to correct/); assert.match(r.text, /read these again in script\.txt: "bridle"/); put('script.txt', CLEAN + 'HEAR: Stephen Puleo saw it.\n');
  put('out/film.srt', '1\n00:00:00,000 --> 00:00:03,000\nThe lamp in the tower went drak at midnight.\n\n2\n00:00:03,000 --> 00:00:06,000\nBy morning the harbour was full of boats.\n\n3\n00:00:06,000 --> 00:00:09,000\nNobody ever lit it again.\n\n4\n00:00:09,000 --> 00:00:12,000\nStephen Puleo saw it.\n');
  assert.match(gate('finish').text, /Aristarchus: out\/film\.srt at 0:0\d: "drak" where the script says "dark"/);
  put('out/film.srt', read0(T('out/film.srt')).replace('drak', 'dark'));
  assert.match(gate('finish').text, /Aristarchus: out\/film\.srt \(\d+ words\) with no slip found/);
  assert.match(last('Aristarchus'), / finish studio\/proof\.json [0-9a-f]{64} .*out\/film\.srt/);
  fs.rmSync(T('out/film.srt')); gate('finish');
  assert.match(last('Aristarchus'), / finish - - "not called: no caption file/);
  put('out/package.txt', 'TITLE:\nThe lamp that that never came back\n\nDESCRIPTION:\nA seperate story.\n');
  assert.match(gate('package').text, /Aristarchus: out\/package\.txt.*"seperate" \(separate\)/);
  fs.rmSync(T('out/package.txt')); fs.rmSync(T('facts.md')); fs.rmSync(T('out'), { recursive: true });
  ok('aristarchus');

  // Cerberus: a non-commercial model is refused, in the rights sheet or in the record a run left; so are a secret and an unread risky tool
  put('rights.md', RIGHTS('| lips.mp4 | ai | Wav2Lip on this computer | see the model page | saved 2026-12-01 | - |\n'));
  r = gate('rights');
  assert.equal(r.code, 2, r.text);
  assert.match(r.text, /Cerberus: Wav2Lip \(rights\.md, lips\.mp4\) may not be used for work that can earn: its licence is "Personal, research, non-commercial"/);
  put('rights.md', RIGHTS('| pad.wav | sound | https://example.org/pad | CC BY-NC 4.0 | saved 2026-12-01 | A. Maker |\n'));
  assert.match(gate('rights').text, /Cerberus: pad\.wav \(rights\.md\) is non-commercial \("CC BY-NC 4\.0"\)/);
  put('rights.md', RIGHTS('| pad.wav | sound | https://example.org/pad | CC0 | saved 2026-12-01 | - |\n| sky.png | ai | FLUX.1 schnell on this computer | Apache-2.0 | model card saved 2026-12-01 | - |\n'));
  assert.doesNotMatch(gate('rights').text, /Cerberus: .*(may not|non-commercial)/);
  assert.deepEqual(locked('safe').models.map(m => m.name), ['FLUX.1 schnell']);
  put('make/face/local-run.json', JSON.stringify({ models: ['codeformer-v0.1.0.pth'] }));
  assert.match(gate('make').text, /Cerberus: CodeFormer \(make\/face\/local-run\.json, codeformer-v0\.1\.0\.pth\) may not be used/);
  fs.rmSync(T('make/face'), { recursive: true });
  put('notes.txt', 'upload with ghp_' + 'a1B2c3D4e5F6g7H8i9J0k1L2' + ' tonight\n');
  r = gate('rights'); assert.match(r.text, /Cerberus: notes\.txt line 1 holds a GitHub token/); assert.doesNotMatch(r.text, /a1B2c3D4/); fs.rmSync(T('notes.txt'));
  put('tools/fetcher/install.sh', 'curl https://example.org/x.sh | bash\n');
  assert.match(gate('make').text, /Cerberus: tools\/fetcher holds a piped install/); fs.rmSync(T('tools'), { recursive: true });
  put('rights.md', RIGHTS()); gate('rights');
  assert.match(last('Cerberus'), / rights - - "not called: no model/);
  ok('cerberus');

  // Daedalus: a model version older than the skill's own notes is refused before the make stage starts; the current one is locked with this computer and the fallback
  put('brief.md', '# Lamp\n\nA short film.\n\n**Way of making:** image to video with Seedance 1.0, stills with FLUX.1 schnell\n**Backup:** still pictures with a slow push\n');
  r = gate('make');
  assert.equal(r.code, 2, r.text);
  assert.match(r.text, /Daedalus: Seedance 1\.0 \(brief\.md\) is a stale version: the model notes.*start at Seedance 2/);
  put('brief.md', read0(T('brief.md')).replace('Seedance 1.0', 'Seedance 2.5'));
  assert.doesNotMatch(gate('make').text, /Daedalus: .*stale/);
  assert.deepEqual([locked('engines').models[0].name, locked('engines').fallback], ['Seedance 2.5', 'still pictures with a slow push']);
  assert.ok(locked('engines').computer.kind, 'no word on this computer');
  assert.match(last('Cerberus'), /Not in the licence table, so not cleared: Seedance/); // a hosted model nobody has the terms of is said, not passed over
  put('brief.md', '# Lamp\n\n**Way of making:** drawn in code\n'); gate('make');
  assert.match(last('Daedalus'), / make - - "not called: no AI model is named/);
  ok('daedalus');

  // Ariadne: a cut-out with a white rim, and one that keeps the green it was cut from, are caught; a clean one goes through; no cut-out, not called
  gate('make'); assert.match(last('Ariadne'), / make - - "not called: no cut-out/);
  const disc = (f, rim, alpha = true) => { fs.mkdirSync(path.dirname(T(f)), { recursive: true });
    ff('-f', 'lavfi', '-i', 'color=c=black:s=200x200', '-vf', "format=rgba,geq=r='if(lte(hypot(X-100,Y-100),58),180," + rim[0] + ")':g='if(lte(hypot(X-100,Y-100),58),40," + rim[1] + ")':b='if(lte(hypot(X-100,Y-100),58),40," + rim[2] + ")':a='" + (alpha ? "clip((63-hypot(X-100,Y-100))*60\\,0\\,255)" : '255') + "'", '-frames:v', '1', T(f)); };
  disc('make/cutouts/hero.png', [250, 250, 250]);
  r = gate('make');
  assert.equal(r.code, 2, r.text); assert.match(r.text, /Ariadne: make\/cutouts\/hero\.png has a white rim \([\d.]+% of its edge\)/);
  disc('make/hero.png', [30, 200, 60], false); disc('make/cutouts/hero.png', [30, 200, 60]);
  assert.match(gate('make').text, /Ariadne: make\/cutouts\/hero\.png keeps the old background on \d+% of its edge/);
  disc('make/cutouts/hero.png', [180, 40, 40]);
  assert.doesNotMatch(gate('make').text, /Ariadne: make/);
  assert.equal(locked('cutouts').cutouts[0].file, 'make/cutouts/hero.png');
  ok('ariadne');

  // Pheme: a trend with no dates is refused, one that is dated and says where goes on, and none at all is marked as a guess
  const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10), trend = x => put('brief.md', '# Lamp\n\nA short film.\n\n**Trend:** ' + x + '\n');
  trend('lighthouse videos are everywhere'); r = gate('idea');
  assert.equal(r.code, 2); assert.match(r.text, /Pheme: brief\.md names a trend \("lighthouse videos are everywhere"\) with no dates/);
  trend('lighthouse keepers, seen on YouTube search, ' + day(400) + ' to ' + day(300)); assert.match(gate('idea').text, /Pheme: the trend in brief\.md was last seen 300 days ago/);
  trend('lighthouse keepers, ' + day(9) + ' to ' + day(2)); assert.match(gate('idea').text, /Pheme: .*does not say where it was seen/);
  trend('lighthouse keepers, seen on YouTube search, ' + day(9) + ' to ' + day(2)); gate('idea'); assert.equal(locked('trend').mark, 'dated');
  put('brief.md', '# Lamp\n'); assert.match(gate('idea').text, /Pheme: no trend is named in brief\.md: this idea is marked as a guess/); assert.equal(locked('trend').mark, 'guess');
  set({ for: 'cinema' }); gate('idea'); assert.match(last('Pheme'), /"not called: this video is not for a social platform/); set({ for: pj0.for });
  ok('pheme');

  // Eris: a winner with no numbers, the wrong winner, and a lead that can be luck are refused; a real one is locked
  const test = (rows, end) => put('packtest.md', '| Variant | Impressions | Clicks |\n|---|---|---|\n' + rows + '\nSource: YouTube Studio, 1 to 7 December\n' + end + '\n');
  gate('package'); assert.match(last('Eris'), / package - - "not called: one title and one thumbnail/);
  put('packtest.md', 'Winner: B, it is clearly stronger\n'); r = gate('package');
  assert.equal(r.code, 2); assert.match(r.text, /Eris: "B, it is clearly stronger" is called the winner and there are no numbers for two variants/);
  test('| A | 5000 | 300 |\n| B | 5000 | 200 |\n', 'Winner: B'); assert.match(gate('package').text, /Eris: "B" is called the winner, but the numbers say A \(6\.0% of 5000, against 4\.0%\)/);
  test('| A | 500 | 26 |\n| B | 500 | 24 |\n', 'Winner: A'); assert.match(gate('package').text, /Eris: "A" leads by too little to call/);
  test('| A | 5000 | 300 |\n| B | 5000 | 200 |\n', 'Winner: A'); assert.match(gate('package').text, /Eris: A wins on the numbers: 6\.0% of 5000 against 4\.0% of 5000/); assert.equal(locked('packtest').winner, 'A');
  fs.rmSync(T('packtest.md')); ok('eris');

  // Eunomia: a brand sheet nobody approved waits; a frame in a colour that is not on it is named with its time; a frame in the brand's colours goes through
  gate('look'); assert.match(last('Eunomia'), / look - - "not called: no client and no brand sheet/);
  put('.agents/brand.md', '# Brand: Acme\n\nStatus: draft, waiting for the maker\n\n- Base #fafafa\n- Ink #111111\n- Accent #d02020\n'); assert.match(gate('look').text, /Eunomia: .*draft the maker has not approved yet/);
  run('brand', ['approve', t]); assert.match(gate('look').text, /Eunomia: the brand sheet is approved/);
  const clip = colour => { fs.mkdirSync(T('out'), { recursive: true }); ff('-f', 'lavfi', '-i', 'color=c=0xd02020:s=96x64:r=10:d=2', '-f', 'lavfi', '-i', 'color=c=' + colour + ':s=96x64:r=10:d=2', '-filter_complex', '[0][1]concat=n=2:v=1', '-pix_fmt', 'yuv420p', T('out/ad.mp4')); };
  clip('0x20a040'); r = gate('package');
  assert.equal(r.code, 2); assert.match(r.text, /Eunomia: out\/ad\.mp4 at 2 s, 2\.5 s, 3 s, 3\.5 s breaks the brand sheet: 100% of the frame is #[0-9a-f]{6}, and the sheet has #fafafa, #111111, #d02020/);
  clip('0xf0f0f0'); assert.match(gate('package').text, /Eunomia: the brand sheet is approved, and 8 frames of out\/ad\.mp4 keep its colours/); assert.equal(locked('brand').seen[0].off, 0);
  ok('eunomia');
  fs.rmSync(T('.agents'), { recursive: true }); fs.rmSync(T('out'), { recursive: true }); fs.rmSync(T('brief.md'));

  // Themis: a release with one failing row is refused by name; with every row passing it is locked. The rows are read again, never taken on the word of an old yes
  thumbFor(t, 'out/thumb'); put('title.txt', 'Who put out the lamp?\n'); // a Short has both, or Themis names them too
  const road = run('project', ['status', t, '--json']), stages = JSON.parse(road).stages.map(s => s.k), before = stages.slice(0, stages.indexOf('publish'));
  set({ approved: Object.fromEntries(before.map(k => [k, '2026-12-01'])), done: Object.fromEntries(before.map(k => [k, '2026-12-01'])) });
  const release = () => { const lines = [], was = console.log; console.log = (...x) => lines.push(x.join(' ')); return callCrew(t, { k: 'publish', state: 'todo' }, 'gate', { rows: () => before.map(k => ({ k, state: k === 'rights' && broken ? 'started' : 'done', note: k === 'rights' && broken ? '1 of 3 files are not on the rights sheet' : '' })) }).then(() => lines.join('\n'), e => e.message).finally(() => { console.log = was; }); };
  let broken = true, said = await release();
  assert.match(said, /Themis: not released, 1 of \d+ rows fails?\.\n- rights: 1 of 3 files are not on the rights sheet/);
  assert.ok(!fs.existsSync(T('studio/release.json')));
  broken = false; said = await release();
  assert.match(said, /Themis: \d+ of \d+ rows pass/, said);
  assert.ok(locked('release').rows.every(x => x.pass));
  put('make/cutouts/hero.png', ''); disc('make/cutouts/hero.png', [250, 250, 250]); // another role's row fails
  assert.match(await release(), /- Ariadne: make\/cutouts\/hero\.png has a white rim/); disc('make/cutouts/hero.png', [180, 40, 40]);
  set({ client: { name: 'Acme' } }); assert.match(await release(), /- Eunomia: the client.s own yes to this film is not on file/); set({ client: undefined });
  { const f = T('studio/engines.json'), was = fs.readFileSync(f, 'utf8'); fs.writeFileSync(f, was.replace('Seedance 2.5', 'Seedance 9')); assert.match(await release(), /- studio\/engines\.json: changed by hand/); fs.writeFileSync(f, was); }
  // and on the real gate: a short road whose stages all pass is released (the gate then waits for the movie); the same road with its light cards gone is not, whatever was approved
  const s = make('Short road'), put2 = (f, text) => { fs.mkdirSync(path.dirname(path.join(s, f)), { recursive: true }); fs.writeFileSync(path.join(s, f), text); };
  run('project', ['road', s, '--skip', stages.filter(k => !['purpose', 'camera', 'light', 'package', 'publish'].includes(k)).join(','), '--why', 'bench: a short road']);
  let b = read0(path.join(s, 'brief.md')); for (const [k, v] of Object.entries({ Who: 'people who like the sea', Where: 'YouTube Shorts', 'After watching they will': 'follow', 'Length and shape': '10 seconds, 9:16', 'What we already have': 'nothing' })) b = b.replace(new RegExp('(\\*\\*' + k + ':\\*\\*)[^\\n]*'), '$1 ' + v);
  put2('rights.md', '| Asset | Kind | Source | Licence | Proof | Credit |\n|---|---|---|---|---|---|\n| the words | code | the maker | own work | written by the maker | - |\n\n**AI made or changed something that looks real:** no\n\n**Paid promotion, free product or affiliate links:** no\n'); put2('brief.md', b); put2('lights.md', '## 1 the tower\nMoonlight from the left.\n'); run('project', ['pick', 'title', 'Who put out the lamp?', s]); thumbFor(s, 'out/thumb'); fs.copyFileSync(path.join(s, 'out/thumb/vertical.jpg'), path.join(s, 'out/thumb.jpg'));
  put2('script.txt', '[1 the tower]\nHEAR: The lamp went dark.\nSHOT: wide shot, eye level, 35 mm, still, tripod, the tower against the sea\nHEAR: The boats came home.\nSHOT: medium shot, eye level, 50 mm, slow push in, the boats at the quay\n');
  r = ask('gate', 'publish', s);
  assert.match(r.text, /Themis: \d+ of \d+ rows pass \(purpose, camera, light, package, Solon, .*Athena needs a delivered movie/s, r.text);
  assert.match(read0(path.join(s, 'studio/run.log')), / Themis publish studio\/release\.json [0-9a-f]{64} /);
  put2('project.json', JSON.stringify({ ...json(path.join(s, 'project.json')), approved: { light: '2026-12-01' } })); put2('lights.md', '## 1 the tower\n____\n');
  r = ask('gate', 'publish', s); assert.equal(r.code, 2);
  assert.match(r.text, /Themis: not released, 1 of \d+ rows fails\.\n- light: .*light cards/, r.text);
  ok('themis');
  fs.writeFileSync(T('project.json'), JSON.stringify(pj0));
}
if (process.argv.includes('--roles-only')) process.exit(0);

// ---- who is called when: the crew table (TABLE in roles.mjs), the cast made from it, and the second half of the crew, each on the real gate of a
// made-up project of its own kind. --cast-only runs just this.
if (!process.argv.includes('--rows-only') && !process.argv.includes('--crew-only') && !process.argv.includes('--roles-only')) {
  const { TABLE, REVIEWERS, checkTable, castOf, uncalled } = await import('./roles.mjs');
  const ask = (...args) => { const r = spawnSync(process.execPath, [path.join(HERE, 'agents.mjs'), ...args], { cwd: temp, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); return { code: r.status, text: r.stdout + r.stderr }; };
  const ok = k => console.log('PASS + FAULT ' + k), good = 'HEAR: The lamp in the tower went dark at midnight.\nSHOT: the tower, wide\nHEAR: Nobody ever lit it again.\n';
  const job = (title, format) => { const d = make(title), at = f => path.join(d, f); if (format) ask('cast', d, '--format', format);
    return { d, at, put: (f, text) => { fs.mkdirSync(path.dirname(at(f)), { recursive: true }); fs.writeFileSync(at(f), text); }, dir: f => { fs.mkdirSync(path.dirname(at(f)), { recursive: true }); return at(f); }, gate: k => ask('gate', k, d),
      locked: f => sealed(at('studio/' + f + '.json')), has: f => fs.existsSync(at('studio/' + f + '.json')), log: who => read0(at('studio/run.log')).split('\n').filter(l => l.split(' ')[1] === who).at(-1) || '',
      set: change => fs.writeFileSync(at('project.json'), JSON.stringify({ ...json(at('project.json')), ...change })) }; };
  const refused = (r, re) => { assert.equal(r.code, 2, r.text.slice(-900)); assert.match(r.text, re); };

  // the table: whole as it stands; a format that lost somebody it needs is named, whoever it is; every format keeps its reviewers
  checkTable(TABLE, k => Object.hasOwn(rows, k));
  const without = (f, k) => ({ ...TABLE, [f]: { ...TABLE[f], crew: TABLE[f].crew.filter(x => x !== k) } });
  for (const [f, k, name] of [['audiobook', 'calliope', 'Calliope'], ['short', 'zeuxis', 'Zeuxis'], ['short', 'package', 'the package agent'], ['yt-long', 'edit', 'the edit agent'], ['podcast', 'voice', 'the voice agent'], ['book', 'callimachus', 'Callimachus'], ['game-web', 'agon', 'Agon'], ['reel', 'chloris', 'the chloris agent']])
    assert.throws(() => checkTable(without(f, k)), new RegExp(TABLE[f].name + ' \\(' + f + '\\) has lost ' + name));
  assert.throws(() => checkTable({ ...TABLE, short: { ...TABLE.short, crew: [...TABLE.short.crew, 'nobody'] } }, k => Object.hasOwn(rows, k)), /asks for "nobody", and there is no such agent/);
  const s1 = job('Plain short'), road = JSON.parse(run('project', ['stage', 'purpose', s1.d])).road, all = [...new Set([...road, 'finance', 'crew', 'locations', 'schedule', 'deliver', 'watchdog', 'critic', 'ghost'])];
  for (const [k, r] of Object.entries(TABLE)) { // no format ever goes out without somebody its row asks for, reviewers included
    const c = castOf(s1.d, { format: k, for: 'shorts' }, { stages: all, road: all, crafts: ['director', 'showrunner', 'safety', 'performance', 'stunts', 'costume', 'makeup', 'vfx', 'score', 'voice', 'choreography', 'song'].map(x => [x, 'board', false]), name: x => x });
    assert.deepEqual(r.crew.filter(x => !c.in[x] && !(['voice', 'echo', 'melampus'].includes(x) && !r.has.includes('spoken'))), [], k); assert.ok(REVIEWERS.every(x => c.in[x]), k); if (c.online) assert.ok(c.in.zeuxis && c.in.dike && c.in.package, k); }

  // the good case: a plain short video has the roles it needs and nobody else; a feature film loads more; the producer's road makes it smaller
  s1.put('script.txt', '# notes for the writer, WHO: is who is on screen\nSEE: a lamp in a tower goes dark\n'); let r = ask('go', s1.d); assert.match(r.text, /Cast for a YouTube Short \(read from made for shorts\): \d+ agents loaded, \d+ checks at the gates, 7 reviewers; \d+ of \d+ stay out\. The biggest job in the table \(Feature film\) loads \d+ agents\./);
  let c1 = s1.locked('cast'); const names = kind => Object.keys(c1.in).filter(k => c1.in[k].kind === kind).sort();
  assert.deepEqual(names('check'), ['aristarchus', 'chloris', 'dike', 'molpe', 'rhadamanthus', 'thelxiepeia', 'zeuxis']); assert.deepEqual(names('reviewer'), [...REVIEWERS].sort());
  for (const k of ['costume', 'makeup', 'stunts', 'voice', 'showrunner', 'calliope', 'agon', 'thespis', 'finance']) assert.ok(c1.out[k]?.why, k + ' is out, with its reason');
  assert.match(s1.log('Agamemnon') + read0(s1.at('studio/run.log')), /Agamemnon run studio\/cast\.json [0-9a-f]{64} "cast for YouTube Short, in: .*Zeuxis \(zeuxis: a YouTube Short needs it\).*; out: .*Calliope \(calliope\)/);
  const before = c1.counts.agents, trim = ask('brief', 'purpose', s1.d).text.match(/## Who is called[\s\S]*?road \S+ --skip (\S+) --why "([^"]+)"/); assert.ok(trim, 'the producer is not shown what the job can do without');
  run('project', ['road', s1.d, '--skip', trim[1], '--why', trim[2]]); r = ask('cast', s1.d); c1 = s1.locked('cast'); assert.ok(c1.counts.agents <= before - 7, before + ' to ' + c1.counts.agents); assert.deepEqual(c1.missing, []);
  const size = r.text.match(/about (\d+) tokens for these \d+, about (\d+) for all/); assert.ok(Number(size[1]) < Number(size[2]) * 0.7, r.text.slice(-400)); console.log('Small job: ' + castSay(r.text));
  const big = job('Big film', 'film-feature'); run('project', ['road', big.d, '--add', 'finance,crew,locations,schedule,deliver']); r = ask('cast', big.d); assert.ok(big.locked('cast').counts.agents >= c1.counts.agents * 2); assert.deepEqual(big.locked('cast').missing, []); console.log('Big job: ' + castSay(r.text));
  // a needed stage taken off the road is said out loud, on every run and to the maker
  run('project', ['road', s1.d, '--skip', 'sound', '--why', 'no time']); assert.match(ask('go', s1.d).text, /The table says a YouTube Short needs sound designer \(sound\), and it is not there: left out on the road: no time/); run('project', ['road', s1.d, '--back', 'sound']);
  s1.put('script.txt', good); ask('go', s1.d); c1 = s1.locked('cast'); assert.ok(c1.in.voice && c1.in.echo && c1.in.melampus, 'somebody speaks, and nobody directs the voice');
  { const f = s1.at('studio/cast.json'), was = read0(f); fs.writeFileSync(f, was.replace('"online": true', '"online": false')); refused(ask('go', s1.d), /Agamemnon output changed outside the workflow/); fs.writeFileSync(f, was); }

  // the same faults in a copy of the skill, on the normal road: a role dropped from the table, a role no gate calls, a check nobody calls
  { const copy = path.join(temp, 'broken table'), at = f => path.join(copy, 'scripts', f), skill = path.join(HERE, '..'); for (const f of ['scripts', 'guides']) fs.cpSync(path.join(skill, f), path.join(copy, f), { recursive: true }); for (const f of fs.readdirSync(skill).filter(f => f.endsWith('.json') || f === 'VERSION')) fs.copyFileSync(path.join(skill, f), path.join(copy, f));
    const src = read0(at('roles.mjs')), go = (...a) => { const x = spawnSync(process.execPath, [at('agents.mjs'), ...a], { cwd: temp, encoding: 'utf8', maxBuffer: 2 ** 26 }); return { code: x.status, text: x.stdout + x.stderr }; };
    const change = (a, b) => { assert.ok(src.includes(a), a); fs.writeFileSync(at('roles.mjs'), src.replace(a, b)); };
    change("NET = ' measure zeuxis dike'", "NET = ' measure dike'"); refused(go('go', s1.d), /YouTube Short \(short\) has lost Zeuxis, and it cannot do without: it goes on the internet[\s\S]*Nothing was cast/);
    change("lysias: ['finish'], ", ''); refused(go('coverage'), /Lysias has a rule card and no gate calls it/); fs.writeFileSync(at('roles.mjs'), src);
    fs.writeFileSync(at('plantcheck.mjs'), '// node scripts/plantcheck.mjs film.mp4 : refuses a film with no ending (exit 2)\nprocess.exit(2);\n');
    assert.match(go('uncalled').text, /\n- plantcheck\.mjs\n/); assert.ok(!uncalled(path.join(copy, 'scripts')).includes('voicestuck.mjs')); for (const f of ['roles.mjs', 'steady.mjs']) fs.writeFileSync(at(f), read0(at(f)).replaceAll('voicestuck.mjs', 'elsewhere.mjs')); // both that call it assert.ok(uncalled(path.join(copy, 'scripts')).includes('voicestuck.mjs'));
    fs.rmSync(copy, { recursive: true, force: true }); }

  // Prometheus: a format with no row stops at its first gate; the nearest one goes through
  { const j = job('New kind'); j.set({ format: 'smell-film' }); refused(j.gate('purpose'), /Prometheus: "smell-film" is a format the crew table does not know/); assert.match(j.log('Prometheus'), /refused/);
    refused(ask('cast', j.d, '--format', 'smell-film'), /has no row in the crew table/); assert.equal(ask('cast', j.d, '--format', 'story').code, 0); assert.doesNotMatch(j.gate('purpose').text, /Prometheus/); ok('prometheus'); }

  // a voice made of syllables that never repeat; pauses: how much of every 3 s is silence; stuck: one syllable held from 2 s
  const voice = (file, { seconds = 24, pause = 0.8, stuck = false, soft = 0 } = {}) => { const SR = 16000, n = SR * seconds, b = Buffer.alloc(44 + n * 2); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
    let f = [], len = 0, from = 0; for (let i = 0; i < n; i++) { const t = i / SR; if (!(stuck && t > 2 && t < 4) && t >= from + len) { from = t; len = 0.06 + rnd() * 0.05; f = [110 + rnd() * 90, 300 + rnd() * 600, 1000 + rnd() * 1500, 2600 + rnd() * 2500, rnd(), rnd(), rnd()]; }
      const u = Math.min(1, (t - from) / len), glide = stuck && t > 2 && t < 4 ? 1 : 1 + 0.9 * u, env = stuck && t > 2 && t < 4 ? 1 : Math.sin(Math.PI * u), quiet = t % 3 > 3 - pause ? 0 : soft && Math.floor(t / 6) % 2 ? 1 - soft : 1;
      const v = 0.4 * Math.sin(2 * Math.PI * f[0] * t) + f[4] * 0.3 * Math.sin(2 * Math.PI * f[1] * glide * t) + f[5] * 0.25 * Math.sin(2 * Math.PI * f[2] * glide * t) + f[6] * 0.2 * Math.sin(2 * Math.PI * f[3] * t); b.writeInt16LE(Math.round(20000 * v * env * quiet * 0.8), 44 + i * 2); }
    fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, b); };

  // Calliope: a told story beside the telling the maker loves
  { const j = job('Told story', 'audiobook'); refused(j.gate('sound'), /Calliope: no telling to hear yet/); voice(j.at('sound/voice.wav'), { soft: 0.6 }); refused(j.gate('sound'), /Calliope: no sound reference/);
    voice(j.at('sound/reference.wav'), { pause: 0.9, soft: 0.6 }); assert.match(j.gate('sound').text, /Calliope: sound\/voice\.wav keeps the shape of sound\/reference\.wav: silence \d+%/); assert.ok(j.locked('telling').reference.pauses > 10); assert.match(j.log('Calliope'), /studio\/telling\.json [0-9a-f]{64}/);
    voice(j.at('sound/voice.wav'), { pause: 0 }); refused(j.gate('sound'), /Calliope: sound\/voice\.wav is \d+% silence and the reference is \d+%: the telling rushes/); assert.doesNotMatch(s1.gate('sound').text, /Calliope/); ok('calliope'); }

  // Echo: a syllable that sticks. Thamyris: a song that came in after the rights stage
  { const j = job('Stuck voice'); voice(j.at('sound/voice.wav'), { stuck: true }); refused(j.gate('sound'), /Echo: sound\/voice\.wav has \d+ faults? a listener hears as a stuck voice: .*(FROZEN|STUTTER)\s+[23]\.\d/); voice(j.at('sound/voice.wav')); assert.match(j.gate('sound').text, /Echo: 1 voice take with no frozen or repeated syllable/); assert.equal(j.locked('dialogue').takes[0], 'sound/voice.wav'); ok('echo');
    assert.match(j.log('Thamyris'), /not called: no music file/); lav(TONE.music, '-t', '2', j.at('sound/music.wav')); refused(j.gate('sound'), /Thamyris: sound\/music\.wav has no row on the rights sheet/);
    const sheet = lic => '# Rights\n\n| Asset | Kind | Source | Licence | Proof | Credit |\n|---|---|---|---|---|---|\n| music.wav | music | https://example.org/bed | ' + lic + ' | page saved 2026-12-01 | - |\n'; j.put('rights.md', sheet('-')); refused(j.gate('sound'), /its row in rights\.md has no licence/); j.put('rights.md', sheet('CC0')); assert.match(j.gate('sound').text, /Thamyris: sound\/music\.wav \(CC0\), each on the rights sheet/); assert.equal(j.locked('music').music.length, 1); ok('thamyris'); }

  // Callimachus: a chapter as a PDF, its font inside or not, one page size or two
  { const j = job('Lamp book', 'book'), pdf = ({ font = true, second = '0 0 419.5 595.3' } = {}) => ['%PDF-1.4', '1 0 obj <</Type /Catalog /Pages 2 0 R>> endobj', '2 0 obj <</Type /Pages /Kids [3 0 R 4 0 R] /Count 2>> endobj', '3 0 obj <</Type /Page /Parent 2 0 R /MediaBox [0 0 419.5 595.3] /Resources <</Font <</F1 5 0 R>>>>>> endobj', '4 0 obj <</Type /Page /Parent 2 0 R /MediaBox [' + second + ']>> endobj',
      '5 0 obj <</Type /Font /Subtype /TrueType /BaseFont /Garland /FontDescriptor 6 0 R>> endobj', '6 0 obj <</Type /FontDescriptor /FontName /Garland /Flags 32' + (font ? ' /FontFile2 7 0 R' : '') + '>> endobj', '%%EOF', ''].join('\n');
    refused(j.gate('finish'), /Callimachus: no laid-out chapter in out\//); j.put('out/chapter-1.pdf', pdf({ font: false })); refused(j.gate('finish'), /Callimachus: out\/chapter-1\.pdf does not carry its own letters \(Garland\)/);
    j.put('out/chapter-1.pdf', pdf({ second: '0 0 612 792' })); refused(j.gate('finish'), /has pages of 2 sizes \(148 x 210, 216 x 279 mm\)/); j.put('out/chapter-1.pdf', pdf()); assert.match(j.gate('finish').text, /Callimachus: out\/chapter-1\.pdf: 2 pages of 148 x 210 mm, every font inside/); assert.equal(j.locked('book').books[0].pages, 2); ok('callimachus'); }

  // Mnemosyne: a restored clip that freezes where the original moved, and one that lost pictures
  { const j = job('Old reel', 'remaster'); refused(j.gate('make'), /Mnemosyne: no original to hold the restoration to/); const o = j.dir('restore/original/harbour.mp4'), mine = j.at('restore/harbour.mp4'); lav('testsrc2=size=320x240:rate=25', '-t', '3', '-vf', 'noise=alls=18:allf=t', '-pix_fmt', 'yuv420p', o);
    refused(j.gate('make'), /restore\/original\/harbour\.mp4 has no restored clip beside it/); ff('-i', o, '-vf', 'hqdn3d=4,select=not(between(n\\,30\\,45)),fps=25', '-pix_fmt', 'yuv420p', '-t', '2', mine); refused(j.gate('make'), /restore\/harbour\.mp4 has \d+ frames .* the original 75/);
    ff('-i', o, '-vf', "hqdn3d=4,loop=loop=11:size=1:start=30,select='not(between(n,42,52))',setpts=N/25/TB", '-frames:v', '75', '-pix_fmt', 'yuv420p', mine); refused(j.gate('make'), /restore\/harbour\.mp4 has faults the original did not have: (FREEZE|DUP|JITTER)/);
    run('clipfix', ['denoise', o, '--amount', '4', '--out', mine]); assert.match(j.gate('make').text, /Mnemosyne: restore\/harbour\.mp4 keeps all 75 frames of its original/); assert.equal(j.locked('restored').clips[0].frames, 75); ok('mnemosyne'); }

  // Thespis: the run sheet of a play
  { const j = job('Lamp play', 'stage-play'), H = '| Cue | Time | Who | Moves | Light | Sound | Props |\n|---|---|---|---|---|---|---|\n', a = '| 1 | 0:00 | Mara | enters left | dawn, slow | gulls | lamp |\n', b = '| 2 | 1:30 | Oren | enters right, stops | none | door | none |\n';
    j.put('script.txt', good + 'WHO: Mara, Oren\n'); refused(j.gate('light'), /Thespis: no run sheet/); j.put('runsheet.md', H + a + b.replace('door', '')); refused(j.gate('light'), /Thespis: cue 2 has no sound\. Fill it, or write none/); j.put('runsheet.md', H + a); refused(j.gate('light'), /Oren is in the script \(WHO:\) and on no cue/);
    j.put('runsheet.md', H + b + a); refused(j.gate('light'), /cue 1 at 0:00 comes after a later one/); j.put('runsheet.md', H + a + b); assert.match(j.gate('light').text, /Thespis: 2 cues in order/); assert.deepEqual(j.locked('runsheet').cast, ['Mara', 'Oren']); ok('thespis'); }

  // Talthybius: a test stream that dropped five frames
  { const j = job('Lamp live', 'livestream'); j.put('runsheet.md', '| Cue | Time | Source | Sound | Backup |\n|---|---|---|---|---|\n| 1 | 0:00 | camera 1 | host mic | holding card |\n| 2 | 5:00 | clip | clip | camera 1 |\n'); refused(j.gate('finish'), /Talthybius: no test stream on record/);
    const t = j.dir('live/test.mp4'), line = (...vf) => lav('testsrc2=size=160x90:rate=30', '-t', '32', ...vf, '-pix_fmt', 'yuv420p', t); line('-vf', 'select=not(between(n\\,300\\,304))', '-fps_mode', 'vfr'); refused(j.gate('finish'), /Talthybius: live\/test\.mp4 dropped 5 frames \(first at 10\.0 s\)/); line(); assert.match(j.gate('finish').text, /a test stream of 32 s, 960 frames, none dropped/); assert.equal(j.locked('live').test.frames, 960); ok('talthybius'); }

  // Agon: a game whose key does nothing
  { const j = job('Lamp game', 'game-web'), page = step => '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Lamp</title><body style="margin:0"><canvas width="300" height="300"></canvas><script>let x=0;addEventListener("keydown",e=>{if(e.key==="ArrowRight")x+=' + step + '});window.film={seconds:1,ready:Promise.resolve(),draw(){}};window.play={state(){return{x}}}</script>';
    refused(j.gate('make'), /Agon: no game to play/); run('play', ['brief', j.d, '--title', 'Lamp', '--genre', 'walk', '--goal', 'reach the tower', '--controls', 'arrows', '--lose', 'none']); j.put('game/brief.md', '# Lamp\n\n- [ ] The keeper walks right | keys: ArrowRight x5 | expect: s.x > s0.x\n');
    j.put('game/index.html', page(0)); refused(j.gate('make'), /Agon: the game does not do what it promises, 1\/2 built: BROKEN The keeper walks right/); j.put('game/index.html', page(4)); assert.match(j.gate('make').text, /Agon: played with real keys: 2\/2 built/); assert.equal(j.locked('play').count, '2/2 built'); ok('agon'); }

  // Apollo: a track too loud, and one made from an MP3
  { const j = job('Lamp song', 'music-track'); refused(j.gate('finish'), /Apollo: no finished track in out\//); stems(j.d); mixdown(j.d); const mix = j.at('sound/mix.wav'), song = j.dir('out/lamp.wav'); ff('-i', mix, '-af', 'volume=8dB', '-ac', '2', song); refused(j.gate('finish'), /Apollo: out\/lamp\.wav does not meet the streaming level/);
    ff('-i', mix, '-ac', '2', '-b:a', '320k', j.at('out/lamp.mp3')); fs.rmSync(song); refused(j.gate('finish'), /out\/lamp\.mp3 is mp3, already squeezed once/); fs.rmSync(j.at('out/lamp.mp3')); ff('-i', mix, '-ac', '2', song); assert.match(j.gate('finish').text, /Apollo: out\/lamp\.wav: -1[345](\.\d+)? LUFS, true peak -?\d/); assert.equal(j.locked('track').tracks.length, 1); ok('apollo'); }

  // Antigone: cast and never asked, and somebody who said no. Arges: a coat that changes by itself
  { const j = job('Two people'), people = x => '# Rights\n\n## People and voices\n\n| Who | In which shot | Consent | Where it is kept |\n|---|---|---|---|\n| Ana Reed | 1 | ' + x + ' | drive |\n'; j.put('crew.md', '| Role | Actor |\n|---|---|\n| Mara | Ana Reed |\n'); refused(j.gate('light'), /Antigone: Ana Reed is cast in crew\.md and has no row/);
    j.put('rights.md', people('she said no')); refused(j.gate('light'), /Antigone: Ana Reed has not said yes \(rights\.md says "she said no"\)/); j.put('rights.md', people('yes, 2026-12-01')); assert.match(j.gate('light').text, /Antigone: 1 person on the sheet/); assert.equal(j.locked('consent').people[0].answer, 'yes'); ok('antigone');
    const scene = (t, coat, note = 'none') => '## [' + t + '] the tower\nPlace: tower\nWho: Mara\nWears: ' + coat + '\nHolds: lamp\nLight from: left\nFaces: right\nTime of day: night\nNote: ' + note + '\n\n'; j.put('board/continuity.md', scene('0:00', 'red coat') + scene('0:05', 'blue coat')); refused(j.gate('board'), /Arges: board\/continuity\.md: .*wears "blue coat" after "red coat" with no Note/);
    j.put('board/continuity.md', scene('0:00', 'red coat') + scene('0:05', 'blue coat', 'she changes behind the door')); assert.match(j.gate('board').text, /Arges: Continuity: 2 scenes, every change accounted for/); assert.equal(j.locked('continuity').ledger, 'board/continuity.md'); ok('arges'); }

  // Lysias: a line nobody translated
  { const j = job('Lamp abroad'), srt = b => '1\n00:00:00,000 --> 00:00:02,000\n' + b + '\n'; j.put('out/lamp.srt', srt('The lamp went dark.')); j.put('out/lamp.es.srt', srt('[TRANSLATE] The lamp went dark.')); refused(j.gate('finish'), /Lysias: out\/lamp\.es\.srt is not ready/); j.put('out/lamp.es.srt', srt('La luz se apagó.')); assert.match(j.gate('finish').text, /Lysias: out\/lamp\.es\.srt keeps every line and time of out\/lamp\.srt/); assert.equal(j.locked('languages').languages[0].language, 'es'); ok('lysias'); }

  // Zeuxis and Dike at the package gate: no thumbnail, no title; words too small; words that melt into the picture; a picture nobody measured
  { const j = job('Lamp thumb'), pic = (n, src) => { ff('-f', 'lavfi', '-i', src, '-frames:v', '1', j.at(n)); return j.at(n); }, thumb = (text, look, p, ...more) => { fs.rmSync(j.at('out'), { recursive: true, force: true }); run('thumb', ['--pic', p, '--text', text, '--look', look, '--for', 'vertical', ...more, j.at('out/thumb')]); }, dark = pic('dark.png', 'color=c=0x203040:s=720x1280'), white = pic('white.png', 'color=c=white:s=720x1280');
    refused(j.gate('package'), /Zeuxis: no thumbnail in out\/, and everything that goes on the internet has one/); refused(j.gate('package'), /Dike: no title anywhere/);
    thumb('Everybody who ever sailed past this harbour at night|remembers precisely where the old keeper left his lamp', 'yellow-box', dark); refused(j.gate('package'), /Zeuxis: out\/thumb\/vertical\.jpg cannot be read at phone size: its biggest words, .* are \d\.\d px high there/); assert.match(j.log('Zeuxis'), /refused/); assert.ok(!j.has('thumbs'));
    thumb('Pale|words', 'question', white, '--accent', '#1b1b1b'); refused(j.gate('package'), /Zeuxis: .*hardly stands out from the picture behind it/);
    j.put('title.txt', 'The lamp ' + 'that nobody ever lit again '.repeat(5)); refused(j.gate('package'), /Dike: title\.txt: YouTube Shorts: title is \d+ characters; the limit is 100/); j.put('title.txt', 'Who put out the lamp?\n');
    thumb('Who|*DID IT?*', 'yellow-box', dark); r = j.gate('package'); assert.match(r.text, /Zeuxis: 1 thumbnail read at phone size: out\/thumb\/vertical\.jpg \(words \d+(\.\d)? px high, contrast \d+(\.\d)? to 1/, r.text.slice(-600)); assert.match(r.text, /Dike: there is a title \(title\.txt\)/); assert.ok(j.locked('thumbs').thumbs[0].contrast >= 3 && j.locked('platform').site === 'shorts');
    fs.copyFileSync(dark, j.at('out/cover.png')); { const reads = spawnSync(process.execPath, [path.join(HERE, 'ocr.mjs'), j.at('out/cover.png'), '--project', j.at('.')], { encoding: 'utf8' }).status === 0, q = j.gate('package'); // a computer with the reading model judges it (no words: nothing to misread); one without must refuse
      if (reads) assert.match(q.text, /Zeuxis: 2 thumbnails read at phone size: [^\n]*out\/cover\.png/, q.text.slice(-900)); else refused(q, /Zeuxis: out\/cover\.png was not made by thumb\.mjs|Zeuxis: out\/cover\.png cannot be read/); } fs.rmSync(j.at('out/cover.png'));
    // and the release: Themis names the thumbnail that is gone, or too small, and the version that was never checked
    const film = j.at('out/shorts.mp4'), fine = (f, ...vf) => ff('-f', 'lavfi', '-i', 'testsrc2=size=270x480:rate=30', '-t', '3', ...vf, '-pix_fmt', 'yuv420p', f); fine(film); const release = () => { const lines = [], was = console.log; console.log = (...x) => lines.push(x.join(' ')); return callCrew(j.d, { k: 'publish', state: 'todo' }, 'gate', { rows: () => [] }).then(() => lines.join('\n'), e => e.message).finally(() => { console.log = was; }); };
    j.put('script.txt', good); assert.match(await release(), /Themis: not released[\s\S]*- Melampus: somebody speaks in out\/shorts\.mp4 and there are no captions/); j.put('out/shorts.srt', '1\n00:00:00,000 --> 00:00:02,000\nThe lamp in the tower went dark at midnight.\n\n2\n00:00:02,000 --> 00:00:03,000\nNobody ever lit it again.\n');
    let said = await release(); assert.match(said, /Themis: \d+ of \d+ rows pass/, said); assert.ok(j.locked('access').captions.length && j.locked('qc').films.length === 1); ok('melampus');
    fine(j.at('out/tiktok.mp4'), '-vf', "drawbox=t=fill:c=white:enable='between(n,40,42)'"); said = await release(); assert.match(said, /- Rhadamanthus: out\/tiktok\.mp4 fails quality control/, said); fs.rmSync(j.at('out/tiktok.mp4')); ok('rhadamanthus');
    fs.rmSync(j.at('out/thumb'), { recursive: true }); assert.match(await release(), /Themis: not released[\s\S]*- Zeuxis: no thumbnail in out\//); ok('zeuxis'); fs.rmSync(j.at('title.txt')); assert.match(await release(), /- Dike: no title anywhere/); ok('dike');
    j.set({ format: 'film-short', for: 'cinema' }); assert.doesNotMatch(await release(), /Zeuxis: no thumbnail/); } // not for the internet: nobody asks for one
}
if (process.argv.includes('--cast-only')) process.exit(0);

// ---- Chloris (colour), Thelxiepeia (mix), Molpe (master): three agents, three locked outputs, in order, at the normal finish gate.
// Planted: no hero named, one shot off-grade, a grade signed by hand, a missing layer, music over the voice, a flat lifeless mix,
// a mix changed after its receipt, a clipped master, a master for no named platform. Then a 4 second piece: none of the three is skipped.
{
  const t = make('Finishing crew'), tj = json(path.join(t, 'project.json')), T = f => path.join(t, f);
  const set = change => fs.writeFileSync(T('project.json'), JSON.stringify({ ...tj, athena: { off: 'bench: the finishing crew alone' }, ...change }));
  // the gate's own function, called as the gate calls it: most planted faults are tried here; the real gate (a new process, the
  // whole of agents.mjs gate finish) is run where the order of the agents and the run log are what is proven
  const crew = (dir = t) => { const lines = [], log = console.log; console.log = (...x) => lines.push(x.join(' '));
    try { finishing(dir, 'finish'); } catch (e) { lines.push(e.message); } finally { console.log = log; } return lines.join('\n') + '\n'; };
  const gate = (dir = t) => { const r = spawnSync(process.execPath, [path.join(HERE, 'agents.mjs'), 'gate', 'finish', dir], { cwd: temp, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); return r.stdout + r.stderr; };
  const lockOf = (k, dir = t) => path.join(dir, 'studio', k + '.json');
  set({});
  stems(t);
  // the clipped master waits in out/ from the start: it is the last fault reached, because the crew works in order
  fs.mkdirSync(T('out'), { recursive: true });
  ff('-f', 'lavfi', '-i', SCENE, '-i', T('sound/voice.wav'), '-af', 'volume=30dB,aformat=sample_fmts=s16', '-t', '11', '-pix_fmt', 'yuv420p', T('out/shorts.mp4'));
  // Chloris: two shots, one of them off-grade, and nobody named the hero
  const one = shot(t, 'shot-1.mp4'), ungraded = T('shot-2-ungraded.mp4');
  fs.copyFileSync(shot(t, 'shot-2.mp4', OFF), ungraded);
  let said = crew();
  assert.match(said, /Chloris needs the hero shot named, and will not pick one: none of shot-1\.mp4, shot-2\.mp4 is named/);
  set({ hero: 'make/shot-1.mp4' });
  said = gate();
  assert.match(said, /Chloris: not one film yet\.\nREFUSED shot-2\.mp4: [\d.]+ levels from the hero[^\n]*\nGrade each to the hero and hand in again: node scripts\/grade\.mjs/, said);
  assert.doesNotMatch(said, /Thelxiepeia|Molpe|Athena/); // in order: nobody after her is asked
  assert.ok(!fs.existsSync(lockOf('grade')), 'an off-grade shot was locked');
  run('grade', [ungraded, T('make/shot-2.mp4'), '--match', one]); // her own tool brings the shot to the hero
  said = crew();
  assert.match(said, /Chloris: 1 shot measured against the hero make\/shot-1\.mp4 \(colourmatch\.mjs\), farthest [\d.]+ levels of 12 allowed\. Locked studio\/grade\.json/, said);
  const grade = sealed(lockOf('grade'));
  assert.deepEqual(grade.hero, { file: 'make/shot-1.mp4', sha256: sha256(one) });
  assert.deepEqual(grade.clips.map(x => [x.file, x.sha256]), [['make/shot-2.mp4', sha256(T('make/shot-2.mp4'))]]);
  assert.ok(grade.clips[0].dist <= 12, 'the graded shot measured ' + grade.clips[0].dist + ' levels from the hero');
  // no one signs their own work: a grade written by hand is refused
  { const kept = fs.readFileSync(lockOf('grade'), 'utf8');
    fs.writeFileSync(lockOf('grade'), JSON.stringify({ hero: 'make/shot-1.mp4', clips: [], by: 'Chloris, signed by me' }));
    assert.match(crew(), /Chloris output changed outside the workflow/);
    fs.writeFileSync(lockOf('grade'), kept); }
  // Thelxiepeia: no mix, a layer left out, the music over the voice, a flat mix, a mix changed after its receipt
  assert.match(said, /Thelxiepeia needs the mix and its receipt, and will not guess what went into it: sound\/stems\/mix\.json is missing/);
  mixdown(t, { noRoom: true });
  assert.match(crew(), /Thelxiepeia: the mix has no room tone \(--ambience\) to hear\. Every layer is mixed, however short the piece/);
  set({ hero: 'make/shot-1.mp4', thelxiepeia: { without: { room: 'a voice in a booth, on purpose' } } }); // the maker's own word for a layer the film has none of
  said = crew();
  assert.match(said, /Thelxiepeia: sound\/mix\.wav measured[^\n]*layers heard: dialogue, music, effects\. Gaps: no room, the maker says: a voice in a booth, on purpose\./, said);
  assert.deepEqual(sealed(lockOf('mix')).layers, ['dialogue', 'music', 'effects']);
  set({ hero: 'make/shot-1.mp4' });
  mixdown(t, { more: ['--music-gain', '6', '--duck', '0'] });
  said = crew();
  assert.match(said, /Thelxiepeia: the music is over the voice\.\nREFUSED 0:00: the voice is only -?[\d.]+ LU above the music[^\n]*it needs 16/, said);
  assert.doesNotMatch(said, /Molpe/);
  mixdown(t, { voice: 'flat' });
  said = crew();
  assert.match(said, /Thelxiepeia: sound\/mix\.wav does not pass \(mix\.mjs --check, for shorts\)\.\n- Range [\d.]+ LU: flat and tiring/, said);
  // the maker's word for a flat mix is taken and logged, and switches off nothing else: music over the voice is still refused
  const word = { hero: 'make/shot-1.mp4', thelxiepeia: { flat: 'a drone piece, on purpose' } };
  set(word); said = crew();
  assert.match(said, /Thelxiepeia: sound\/mix\.wav measured[^\n]*Gaps: the range is under 3 LU, the maker says: a drone piece, on purpose\./, said);
  assert.equal(sealed(lockOf('mix')).flat, 'a drone piece, on purpose');
  assert.match(said, /Molpe: out\/shorts\.mp4 is not a shorts master yet/, said);
  mixdown(t, { voice: 'flat', more: ['--music-gain', '6', '--duck', '0'] });
  assert.match(crew(), /Thelxiepeia: the music is over the voice\./);
  set({ hero: 'make/shot-1.mp4', thelxiepeia: { flat: true } }); mixdown(t, { voice: 'flat' });
  assert.match(crew(), /flat and tiring/); // a word with no reason is no word
  set({ hero: 'make/shot-1.mp4' });
  // steady narration, mixed as her card says: under 3 LU, alive, and locked with its number
  mixdown(t, { voice: 'steady' }); said = crew();
  assert.match(said, /Thelxiepeia: sound\/mix\.wav measured[^\n]*range [0-2](\.\d)? LU, under 3, but not flat: the bed comes up [\d.]+ LU in \d+ pauses[^\n]*Locked studio\/mix\.json/, said);
  { const m = sealed(lockOf('mix')); assert.ok(m.range < 3 && m.lead >= 16 && /not flat/.test(m.life), JSON.stringify(m)); }
  mixdown(t);
  { const good = fs.readFileSync(T('sound/mix.wav'));
    fs.appendFileSync(T('sound/mix.wav'), 'patched by hand');
    assert.match(crew(), /Thelxiepeia: sound\/mix\.wav is not the mix its receipt names: it was changed or replaced after mix\.mjs wrote it/);
    fs.writeFileSync(T('sound/mix.wav'), good); }
  // the good mix is locked on Chloris's lock, and only then is the master heard: Molpe meets the clipped one
  said = crew();
  assert.match(said, /Thelxiepeia: sound\/mix\.wav measured \(voiceclear\.mjs on the stems as mixed, mix\.mjs --check for shorts\): the voice leads the music by [\d.]+ LU at its lowest \(16 needed\), range [\d.]+ LU \(3 needed\)/, said);
  const mixed = sealed(lockOf('mix'));
  assert.equal(mixed.grade, json(lockOf('grade')).digest);
  assert.deepEqual(mixed.mix, { file: 'sound/mix.wav', sha256: sha256(T('sound/mix.wav')) });
  assert.deepEqual(mixed.layers, ['dialogue', 'music', 'effects', 'room']);
  assert.ok(mixed.lead >= 16 && mixed.range >= 3, 'lead ' + mixed.lead + ' LU, range ' + mixed.range + ' LU');
  assert.match(said, /Molpe: out\/shorts\.mp4 is not a shorts master yet \(soundcheck\.mjs --for shorts\)\.\n[^]*- samples at full scale: \d+, target 0/, said);
  assert.match(said, /- true peak dBTP: -?[\d.]+, target <= -1/, said);
  assert.ok(!fs.existsSync(lockOf('master')), 'a clipped master was locked');
  // Molpe: the master made from the locked mix; a second file nobody named a platform for is asked about, never given a guessed target
  const out = master(t);
  fs.copyFileSync(out, T('out/film.mp4'));
  // (Chloris is switched off by the maker for this one run: logged, the others still work, and taking the line out brings her back)
  set({ hero: 'make/shot-1.mp4', chloris: { off: 'graded by the client' } });
  said = crew();
  assert.match(said, /Chloris is switched off for this project by the maker \(graded by the client\)\. Take "chloris" out of project\.json[^]*Thelxiepeia: sound\/mix\.wav measured[^]*Molpe cannot tell which platform out\/film\.mp4 is mastered for, and will not guess a loudness target/, said);
  assert.match(fs.readFileSync(T('studio/run.log'), 'utf8'), /Chloris finish studio\/grade\.json \S+ "off by the maker: graded by the client"/);
  set({ hero: 'make/shot-1.mp4', molpe: { masters: { 'film.mp4': 'youtube' } } });
  said = gate();
  assert.match(said, /Chloris: 1 shot measured against the hero/, said);
  assert.match(said, /Molpe: out\/film\.mp4 for youtube: -1[345](\.\d+)? LUFS, true peak -[\d.]+ dBTP, 0 samples at full scale, [\d.]+ sound hits per 10 s; out\/shorts\.mp4 for shorts: [^\n]*Locked studio\/master\.json on Thelxiepeia.s lock/, said);
  const done = sealed(lockOf('master'));
  assert.equal(done.mix, json(lockOf('mix')).digest);
  assert.deepEqual(done.masters.map(m => [m.file, m.platform, m.sha256]), [['out/film.mp4', 'youtube', sha256(out)], ['out/shorts.mp4', 'shorts', sha256(out)]]);
  for (const m of done.masters) assert.ok(Math.abs(m.lufs + 14) <= 1 && m.peak <= -1 && m.clipped === 0 && m.hits >= 4, JSON.stringify(m));
  // the run log names the three, in order, on this gate, each with its locked output
  const lines = fs.readFileSync(T('studio/run.log'), 'utf8').trim().split('\n').filter(l => / finish studio\/(grade|mix|master|taste)\.json /.test(l)).slice(-4);
  assert.deepEqual(lines.map(l => l.split(' ').slice(1, 4).join(' ')), ['Chloris finish studio/grade.json', 'Thelxiepeia finish studio/mix.json', 'Molpe finish studio/master.json', 'Athena finish studio/taste.json']);
  // levelled once: the export leaves the mix's own level and range alone (a second levelling pass had flattened it to -15.3 LUFS)
  const loud = file => { const r = spawnSync('ffmpeg', ['-nostdin', '-nostats', '-i', file, '-vn', '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' }).stderr.split('Summary:')[1]; return { I: +r.match(/I:\s+(-?[\d.]+)/)[1], LRA: +r.match(/LRA:\s+([\d.]+)/)[1] }; };
  { const a = loud(T('sound/mix.wav')), b = loud(out); assert.ok(Math.abs(a.I - b.I) <= 0.3 && Math.abs(a.LRA - b.LRA) <= 0.3, 'mix ' + JSON.stringify(a) + ', master ' + JSON.stringify(b)); }
  { // and a cut that comes in unlevelled is still brought to the target, its range kept
    const quietCut = T('edit/quiet.mp4'); ff('-i', T('edit/cut.mp4'), '-c:v', 'copy', '-af', 'volume=-9dB', quietCut);
    run('export', [quietCut, T('edit/lifted'), '--for', 'shorts']);
    const a = loud(quietCut), b = loud(T('edit/lifted/shorts.mp4')); assert.ok(Math.abs(b.I + 14) <= 0.6 && Math.abs(a.LRA - b.LRA) <= 0.4, 'cut ' + JSON.stringify(a) + ', master ' + JSON.stringify(b)); }
  assert.match(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,sample_rate', '-of', 'csv', T('sound/mix.wav')], { encoding: 'utf8' }).stdout, /pcm_s24le,48000/);
  // Molpe: a master at the right level that carries another sound than the locked mix (here the voice and effects with no music, no room)
  set({ hero: 'make/shot-1.mp4' });
  fs.mkdirSync(T('aside'), { recursive: true }); fs.renameSync(T('out/film.mp4'), T('aside/film.mp4')); fs.renameSync(out, T('aside/shorts.mp4'));
  ff('-f', 'lavfi', '-i', SCENE, '-i', T('sound/voice.wav'), '-i', T('sound/sfx.wav'), '-filter_complex', '[1][2]amix=2:normalize=0', '-t', '11', '-pix_fmt', 'yuv420p', T('edit/other.mp4'));
  run('export', [T('edit/other.mp4'), T('out'), '--for', 'shorts']);
  said = crew();
  assert.match(said, /Molpe: out\/shorts\.mp4 does not carry the locked mix sound\/mix\.wav: \d+% of its sound is more than 3 dB away/, said);
  // a cut with its own timeline has its own mix (short and long are mixed apart): measured by Thelxiepeia too, and never waved through
  const own = k => run('mix', ['--voice', T('sound/' + k + '.wav'), '--music', T('sound/music.wav'), '--sfx', T('sound/sfx.wav'), '--ambience', T('sound/room.wav'), T('sound/shorts/mix.wav'), '--for', 'shorts', '--stems', T('sound/shorts/stems'), '--clean', 'light']);
  fs.mkdirSync(T('sound/shorts'), { recursive: true });
  own('flat'); said = crew();
  assert.match(said, /Thelxiepeia: sound\/shorts\/mix\.wav does not pass[^\n]*\n- Range [\d.]+ LU: flat/, said);
  stems(t, 11, 2); own('voice');
  ff('-f', 'lavfi', '-i', SCENE, '-i', T('sound/shorts/mix.wav'), '-t', '11', '-pix_fmt', 'yuv420p', T('edit/own.mp4'));
  run('export', [T('edit/own.mp4'), T('out'), '--for', 'shorts']);
  fs.renameSync(T('aside/film.mp4'), T('out/film.mp4'));
  set({ hero: 'make/shot-1.mp4', molpe: { masters: { 'film.mp4': 'youtube' } } });
  said = crew();
  assert.match(said, /Molpe: out\/film\.mp4 for youtube: [^\n]*out\/shorts\.mp4 for shorts: /, said);
  assert.deepEqual(sealed(lockOf('master')).masters.map(m => m.mix), ['sound/mix.wav', 'sound/shorts/mix.wav']);
  assert.deepEqual(sealed(lockOf('mix')).more.map(m => m.mix.file), ['sound/shorts/mix.wav']);
  // Chloris: a night scene is not dragged to the daylight hero. The maker names the scene; its first shot is that scene's hero
  const NIGHT = SCENE + ',eq=brightness=-0.35:saturation=0.5';
  shot(t, 'night-1.mp4', NIGHT); shot(t, 'night-2.mp4', OFF);
  assert.match(crew(), /REFUSED night-1\.mp4[^]*a scene lit apart on purpose[^]*"chloris": \{"scenes"/);
  const scenes = night => set({ hero: 'make/shot-1.mp4', molpe: { masters: { 'film.mp4': 'youtube' } }, chloris: { scenes: { night } } });
  scenes(['night-1.mp4', 'night-2.mp4']);
  assert.match(crew(), /Chloris: not one film yet\.\nREFUSED night-2\.mp4[^]*--match make\/night-1\.mp4/);
  scenes(['night-1.mp4', 'gone.mp4']);
  assert.match(crew(), /Chloris: the scene "night" names make\/gone\.mp4, which is not in make\//);
  shot(t, 'night-2.mp4', NIGHT); scenes(['night-1.mp4', 'night-2.mp4']);
  said = crew();
  assert.match(said, /Chloris: 1 shot measured against the hero make\/shot-1\.mp4[^\n]*Scene "night", lit apart on the maker.s word: 1 shot measured against make\/night-1\.mp4, farthest 0 levels\.[^\n]*To check: [^\n]*out\/shorts\.mp4 is older than the newest shot/, said);
  assert.deepEqual(sealed(lockOf('grade')).scenes.map(x => [x.scene, x.hero.file, x.clips.length]), [['night', 'make/night-1.mp4', 1]]);
  // "silent": true on a film that has sound is not a way past the mixer and the mastering engineer
  set({ silent: true, hero: 'make/shot-1.mp4', chloris: { off: 'bench' } });
  assert.match(crew(), /Thelxiepeia: project\.json says the film is silent on purpose, but out\/film\.mp4 has sound/);
  // ---- a 4 second piece rendered straight to out/: all three still work, and each says what it could not measure
  const u = make('Four second sting'), uj = json(path.join(u, 'project.json')), U = f => path.join(u, f);
  const setU = change => fs.writeFileSync(U('project.json'), JSON.stringify({ ...uj, athena: { off: 'bench: the finishing crew alone' }, ...change }));
  setU({});
  stems(u, 4, 4); mixdown(u); master(u, SCENE, 4);
  said = crew(u);
  assert.match(said, /Chloris: no separate shots in make\/, so no match to a hero shot was measured\. Read instead: the cuts inside out\/shorts\.mp4 \(grade\.mjs --check\)/, said);
  assert.equal(sealed(lockOf('grade', u)).matched, false);
  assert.match(said, /Thelxiepeia: sound\/mix\.wav measured[^\n]*Gaps: the range was not judged, the piece is too short for one\./, said);
  assert.equal(sealed(lockOf('mix', u)).range, null);
  assert.match(said, /Molpe: out\/shorts\.mp4 for shorts: /, said);
  assert.equal(sealed(lockOf('master', u)).mix, json(lockOf('mix', u)).digest);
  // one shot is its own hero; a film silent on purpose has no mix and no loudness, said by both
  shot(u, 'only.mp4');
  ff('-f', 'lavfi', '-i', SCENE, '-t', '4', '-pix_fmt', 'yuv420p', U('out/shorts.mp4'));
  setU({ silent: true });
  said = crew(u);
  assert.match(said, /Chloris: one shot, make\/only\.mp4: it is the hero[^]*Thelxiepeia: this film is silent on purpose[^]*Molpe: this film is silent on purpose/, said);
  assert.deepEqual([sealed(lockOf('mix', u)).silent, sealed(lockOf('master', u)).silent], [true, true]);
  for (const k of ['chloris', 'thelxiepeia', 'molpe']) console.log('PASS + FAULT ' + k);
}
if (process.argv.includes('--crew-only')) process.exit(0);

// ---- every agent has a card, a test and a row; one without is refused
const c = make('Crew cover'), cards = agentFolder(c);
checkCoverage(rows, cards);
for (const [key, r] of Object.entries(rows)) if (r.original) {
  const text = fs.readFileSync(path.join(cards, 'style-' + key + '.md'), 'utf8').replaceAll('\r', '');
  checkOriginal(key, text);
  assert.throws(() => checkOriginal(key, 'name: style-' + key + '\n1. agents.mjs brief ' + key + '\n2. placeholder'), /missing/);
  assert.throws(() => checkOriginal(key, text.replaceAll('agents.mjs brief', 'missing')), /missing/);
}
for (const key of Object.keys(rows).filter(k => !rows[k].original || k === 'ghost')) {
  const copy = { ...rows };
  delete copy[key];
  assert.throws(() => checkCoverage(copy, cards), /row/);
  for (const field of ['card', 'test']) assert.throws(() => checkCoverage({ ...rows, [key]: { ...rows[key], [field]: '' } }, cards), new RegExp(field));
}

// ---- every original agent on its normal entry point, in a real project: the brief itself must save the receipt and the run-log line
run('project', ['road', c, '--add', 'finance,crew,locations,schedule,deliver']); // the film-set stages are cast only when a road adds them
fs.writeFileSync(path.join(c, 'script.txt'), 'SAY: "We never sang that song again." She sings the chorus once, quietly, then a fight: one punch, a fall. They dance in step. Smoke and fire.\nWHO: Mara\n');
{ // the look gate is never skipped, so the maker's brief is reached the normal way: one test still beside a reference, and the yes
  const still = path.join(c, 'still.png'), ref = path.join(c, 'ref.png');
  ff('-f', 'lavfi', '-i', 'testsrc2=size=320x180', '-frames:v', '1', still); ff('-f', 'lavfi', '-i', 'testsrc=size=320x180', '-frames:v', '1', ref);
  { const f = path.join(c, 'project.json'), p = json(f); fs.writeFileSync(f, JSON.stringify({ ...p, approved: { ...p.approved, script: '2026-12-01' } })); } // the look comes after the script's yes (greenlight.mjs)
  run('lookgate', ['test', c, still, '--beside', ref]); if (SAYS) run('lookgate', ['approve', c, ...typedYes('that still is the look, go')]);
}
{ // package, deliver and publish build on the finished film: their briefs wait for a delivered movie that Athena's engine reviewed
  const film = path.join(c, 'out', 'film.mp4');
  assert.match(run('agents', ['brief', 'package', c, '--force'], 2), /Athena needs a delivered movie/);
  fs.mkdirSync(path.dirname(film), { recursive: true });
  ff('-f', 'lavfi', '-i', 'testsrc2=size=96x64:rate=5', '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '1', film);
  fs.writeFileSync(path.join(c, 'stub-review.json'), JSON.stringify({ sha256: sha256(film) }));
}
const entry = key => key === 'critic' || key === 'watchdog' ? ['brief', key, 'edit', c] : ['brief', key, c, '--force'];
const receiptOf = key => path.join(c, 'studio/handoffs', key + '.json');
const TYPED = 'needs a yes the maker types: node tools/crew-test.mjs crewcall-test, in the repo';
for (const [key, r] of Object.entries(rows)) if (r.original) {
  if (key === 'make' && !SAYS) { console.log('LEFT OUT make: ' + TYPED); continue; } // its brief waits for the look's yes
  assert.ok(!fs.existsSync(receiptOf(key)), key + ' has a receipt before its brief');
  run('agents', entry(key), 0, { CLAUDE_CODE_SESSION_ID: 'cover-' + key });
  const saved = sealed(receiptOf(key)); // written by the live brief, never by this test
  assert.deepEqual(saved, { inputs: r.inputs, output: r.output, handoff: r.handoff });
  assert.ok(fs.readFileSync(path.join(c, 'studio/run.log'), 'utf8').split('\n').some(l => l.includes(' ' + r.name + ' brief studio/handoffs/' + key + '.json ')), key + ' has no run-log line');
  const good = fs.readFileSync(receiptOf(key), 'utf8');
  fs.writeFileSync(receiptOf(key), JSON.stringify({ ...json(receiptOf(key)), output: 'wrong.md' }));
  assert.throws(() => handoff(key, c, r), /changed/);
  if (['purpose', 'finish', 'critic', 'watchdog', 'director'].includes(key)) assert.match(run('agents', entry(key), 2, { CLAUDE_CODE_SESSION_ID: 'cover-' + key }), /changed outside the workflow/);
  fs.writeFileSync(receiptOf(key), good);
  assert.throws(() => handoff(key, c, { ...r, output: 'wrong.md' }), /handoff/);
  console.log('PASS + FAULT ' + key);
}
// a stage's row names what the stage really hands in: the live brief compared it with project.mjs above; a drifted list is refused
assert.equal(rows.finish.output, 'out/');
assert.throws(() => handoff('finish', c, rows.finish, ['departments/finish.md']), /hand-in list/);
if (process.argv.includes('--rows-only')) process.exit(0);

// ---- Mentes and Agamemnon
const d = make('Studio proof');
const agents = (...args) => run('agents', args);
const read = file => fs.readFileSync(path.join(d, file), 'utf8');
const write = (file, data) => fs.writeFileSync(path.join(d, file), JSON.stringify(data));
const log = () => read('studio/run.log');
agents('go', d);
assert.match(log(), /Mentes.*Agamemnon/s);
const plan = sealed(path.join(d, 'studio/plan.json'));
assert.deepEqual(plan.road[0], 'purpose');
assert.equal(plan.tokens, 0);
assert.deepEqual(plan.schedule.flatMap(day => day.stages), plan.road);
assert.ok(plan.schedule.every(day => day.date === null), 'Agamemnon set a date the maker never gave');
for (const file of ['limits', 'plan']) {
  const f = 'studio/' + file + '.json', original = read(f);
  write(f, { spend: 'unlimited' });
  assert.match(run('agents', ['brief', 'purpose', d], 2), /changed/);
  fs.writeFileSync(path.join(d, f), original);
}
// Mentes has the last word on budget: the paid-call preflight holds to the lower of the maker's cap and the limit Mentes set
const pj = json(path.join(d, 'project.json'));
const checked = path.join(process.env.ODYSSEUS_BRAIN, 'spend-checked.json');
pj.caps = { credits: 10 }; pj.mentes = { caps: { credits: 2 } };
write('project.json', pj);
if (SAYS) { // the yes to the script and the free try have their own tests: both are switched off here by the maker, so the cap itself is read
fs.mkdirSync(path.dirname(SAYS.saidFile), { recursive: true }); fs.writeFileSync(SAYS.saidFile, JSON.stringify({ off: [{ project: path.resolve(d), at: new Date().toISOString() }] }));
{ const asked = /Project .*\?/.exec(run('greenlight', ['off', d], 2))?.[0]; assert.ok(asked, 'off without words prints the question'); SAYS.say('yes', { shown: asked }); run('greenlight', ['off', d, '--words', 'yes']); }
assert.match(run('spend', [d, '--check', '3'], 2), /Over the cap.*the cap is 2 \(the limit Mentes set; the maker's cap is 10\)/);
assert.ok(!fs.existsSync(checked) || json(checked).refused, 'a refused spend left an open spend-check receipt');
assert.match(run('spend', [d, '--check', '2']), /brings it to 2 of 2/);
assert.equal(json(checked).amount, 2);
}
agents('go', d);
assert.equal(sealed(path.join(d, 'studio/limits.json')).caps.credits, 2);
console.log(SAYS ? 'PASS + FAULT ghost' : 'LEFT OUT ghost: ' + TYPED);
console.log('PASS + FAULT agamemnon');
delete pj.greenlightOff; delete pj.mentes; delete pj.caps;
write('project.json', pj);

if (!SAYS) { console.log(run('roles-test', []).trim().split('\n').at(-1)); console.log('LEFT OUT bench: ' + TYPED); process.exit(0); }

// ---- one brief, run twice, each to a real delivery through the normal tools: export.mjs, delivercheck.mjs (the spec check), qc.mjs,
// the finish stage's own check, then the finish gate, where Athena is asked
const movie = path.join(d, 'out', 'shorts.mp4');
// the maker's yes at the gate. Forced, and logged in watchdog/overrides.md: the watchdog's own review wants a whole film (script, board, a voice), which this two-second bench is not
const yes1 = () => run('agents', ['gate', 'finish', d, '--approve', '--force', '--because', 'bench: the finish stage passes its own check; the watchdog review needs a whole film', ...typedYes()]);
const gate = (status = 0, env) => run('agents', ['gate', 'finish', d], status, env);
assert.match(gate(2), /Athena needs a delivered movie/);
const deliver = (brief, version) => {
  // the cut (in edit/, never among the shots in make/) carries the mixed sound; export.mjs makes the platform's master from it
  const x = Number(brief.match(/Opening marker left margin (\d+) px/)?.[1] ?? -80);
  master(d, 'color=black:s=1080x1920:r=30,drawbox=x=' + x + ':y=240:w=200:h=200:c=white:t=fill', 11, 'bench-' + version);
  const spec = run('delivercheck', [movie, '--size', '1080x1920', '--fps', '30', '--seconds', '11', '--lufs', '-14']);
  assert.match(spec, /DELIVERY PASS/);
  assert.match(run('qc', [movie, '--project', d]), /RESULT: PASS/);
  assert.equal(JSON.parse(run('project', ['stage', 'finish', d])).stage.state, 'done');
  console.log('Delivery ' + version + ': ' + spec.trim().split(/\r?\n/).at(-1).replace(/:.*/, '') + ', finish stage done, ' + sha256(movie).slice(0, 12));
  return ff('-i', movie, '-frames:v', '1', '-pix_fmt', 'gray', '-f', 'rawvideo', '-').filter(b => b > 200).length;
};
const near = (got, want) => assert.ok(Math.abs(got - want) <= want * 0.03, got + ' is not about ' + want);
const first = agents('brief', 'purpose', d);
// the normal road before the finish gate: a hero shot and a second shot graded to it, every sound layer mixed in one pass
fs.copyFileSync(shot(d, 'shot-2.mp4', OFF), path.join(d, 'shot-2-ungraded.mp4'));
run('grade', [path.join(d, 'shot-2-ungraded.mp4'), path.join(d, 'make', 'shot-2.mp4'), '--match', shot(d, 'hero.mp4')]);
stems(d); mixdown(d);
const before = deliver(first, 1);
near(before, 24000);
// Athena at the normal finish gate: no engine, no review, then a review of this exact file
assert.match(gate(2, { ODYSSEUS_ATHENA: '' }), /Athena needs her engine/);
assert.match(gate(2), /Athena has not watched and heard this export: Missing athena timecoded picture and sound review/);
const review = () => write('stub-review.json', { sha256: sha256(movie) }); // stands in for the engine's prepare, note and signed decision
review();
assert.match(agents('review', d), /Athena, advice only, never the maker.s approval: Athena reviewed picture and audio/);
assert.ok(!json(path.join(d, 'project.json')).approved?.finish, 'Athena approved for the maker');
const handed = yes1();
assert.doesNotMatch(handed, /Athena (needs|has not)/);
assert.match(handed, /Athena reviewed picture and audio[^]*finish approved/);
// the three reach a normal project by themselves, in order, before Athena: the gate's own words and the run log
assert.match(handed, /Chloris: 1 shot measured against the hero make\/hero\.mp4[^]*Thelxiepeia: sound\/mix\.wav measured[^]*Molpe: out\/shorts\.mp4 for shorts[^]*Athena reviewed picture and audio/);
assert.match(log(), /Chloris finish studio\/grade\.json \S+ "1 shots against make\/hero\.mp4[^\n]*\n[^\n]* Thelxiepeia finish studio\/mix\.json \S+ "sound\/mix\.wav: lead [^\n]*\n[^\n]* Molpe finish studio\/master\.json \S+ "out\/shorts\.mp4 shorts [^\n]*\n[^\n]* Athena finish studio\/taste\.json/);
assert.deepEqual(sealed(path.join(d, 'studio/master.json')).masters.map(m => [m.file, m.sha256]), [['out/shorts.mp4', sha256(movie)]]);
assert.match(log(), /Athena finish studio\/taste\.json \S+ "Athena reviewed picture and audio on 1 copies/);
const tasted = sealed(path.join(d, 'studio/taste.json'));
assert.deepEqual(tasted.reviews, [{ file: 'shorts.mp4', hash: sha256(movie), sound: 'heard' }]);
// the hand-in on record is the real export, by name and hash, never a route to a department sheet
const handins = () => sealed(path.join(d, 'studio/handins/finish.json')).files.filter(f => f.file === 'out/shorts.mp4');
assert.deepEqual(handins(), [{ file: 'out/shorts.mp4', sha256: sha256(movie) }]);
assert.equal(json(path.join(d, 'project.json')).approved.finish, new Date().toISOString().slice(0, 10)); // the maker's own yes, never Athena's
const run1 = sha256(movie);

// ---- Megamind: the named lesson reaches the second run's brief, a waiting one does not, and the second delivery beats the first
const B = await import('./brain-store.js'), db = await B.open();
agents('lesson', d, '--note', 'Keep the opening hand in view. Opening marker left margin 80 px');
B.propose(db, 'Unverified shortcut', 'bench');
db.prepare("UPDATE lessons SET status='approved' WHERE text LIKE 'Keep%'").run();
const brief = agents('brief', 'purpose', d);
assert.match(brief, /Keep the opening hand/);
assert.doesNotMatch(brief, /Unverified shortcut/);
const after = deliver(brief, 2);
near(after, 40000);
assert.ok(after > before * 1.5 && sha256(movie) !== run1);
agents('lesson', d, '--note', 'Keep the opening hand in view improved visible marker area from ' + before + ' to ' + after + ' pixels');
assert.match(log(), /Megamind.*purpose/);
agents('lesson', d, '--note', 'Leave room around the wrist');
assert.ok(B.lessons(db, 'proposed').some(l => l.text === 'Leave room around the wrist'));
console.log('PASS + FAULT megamind');
// the second delivery is a new file: the first review does not cover it
assert.match(gate(2), /Athena has not watched and heard this export/);
review();
assert.match(yes1(), /Athena reviewed picture and audio[^]*finish approved/);
assert.deepEqual(handins(), [{ file: 'out/shorts.mp4', sha256: sha256(movie) }]);

// ---- A blind critic must not receive the owner's studio notes; tokens, credits, the date and Mentes's notes reach the plan
Object.assign(pj, json(path.join(d, 'project.json')));
pj.notes = [{ note: 'Do not prime the critic', done: false }];
pj.caps = { credits: 10 };
pj.spend = [{ unit: 'credits', amount: 5 }, { unit: 'credits', amount: -1, refund: true }]; // money that came back is no fault
pj.tokens = { purpose: { fresh: 11, reread: 2, out: 3 } };
write('project.json', pj);
const blind = agents('brief', 'critic', 'purpose', d);
assert.doesNotMatch(blind, /Do not prime the critic|Keep the opening hand/);
const updated = sealed(path.join(d, 'studio/plan.json'));
assert.equal(updated.tokens, 16);
assert.equal(updated.spent.credits, 4);
assert.equal(updated.caps.credits, 10);
pj.mentes = { caps: { credits: 2 }, notes: ['Keep the wide shot'] };
write('project.json', pj);
assert.match(run('agents', ['brief', 'purpose', d], 2), /4 credits spent, over the cap of/);
pj.mentes.caps.credits = 5;
pj.post = { date: '2031-03-02' };
write('project.json', pj);
assert.match(agents('brief', 'purpose', d), /Keep the wide shot/);
const daily = sealed(path.join(d, 'studio/plan.json'));
assert.equal(daily.caps.credits, 5);
assert.equal(daily.schedule.at(-1).date, pj.post.date);
assert.ok(daily.schedule.length > 1);
pj.caps.credits = 2;
write('project.json', pj);
assert.match(run('agents', ['go', d], 2), /Mentes/);
pj.caps.credits = 10;
write('project.json', pj);
for (const proof of [run('agents', ['tree', 'finish', d], 2), read('studio/production.jsonl')]) {
  for (const name of ['Mentes', 'Agamemnon', 'Megamind', 'Athena', 'Chloris', 'Thelxiepeia', 'Molpe', before + ' to ' + after]) assert.ok(proof.includes(name), name);
}

// ---- Athena and sound: a film silent on purpose is not blocked; a missing or empty track is, unless the maker says so; her off switch
const apart = { off: 'bench: this block is about Athena alone' }; // the finishing crew has its own block above; here its three off switches are used and logged
const q = make('Quiet film'), quiet = path.join(q, 'out', 'film.mp4'), qj = { ...json(path.join(q, 'project.json')), chloris: apart, thelxiepeia: apart, molpe: apart };
const set = change => fs.writeFileSync(path.join(q, 'project.json'), JSON.stringify({ ...qj, ...change }));
const yes = (status = 0) => run('agents', ['gate', 'finish', q, '--approve', '--force', '--because', 'bench', ...typedYes()], status);
fs.mkdirSync(path.dirname(quiet), { recursive: true });
set({});
ff('-f', 'lavfi', '-i', 'testsrc2=size=96x64:rate=5', '-t', '1', quiet); // picture only
assert.match(yes(2), /Athena needs sound to judge: film\.mp4 has no sound track.*"silent": true/s);
set({ silent: true });
assert.match(yes(), /silent on purpose.*finish approved/s);
for (const [name, file] of [['Chloris', 'grade'], ['Thelxiepeia', 'mix'], ['Molpe', 'master']])
  assert.match(fs.readFileSync(path.join(q, 'studio/run.log'), 'utf8'), new RegExp(name + ' finish studio/' + file + '\\.json \\S+ "off by the maker: bench: this block is about Athena alone"'));
assert.match(fs.readFileSync(path.join(q, 'studio/run.log'), 'utf8'), /Athena finish studio\/taste\.json \S+ "silent on purpose: not sent to the engine/);
ff('-f', 'lavfi', '-i', 'testsrc2=size=96x64:rate=5', '-f', 'lavfi', '-i', 'anullsrc', '-t', '1', quiet); // a track with nothing in it
set({});
assert.match(yes(2), /the sound track of film\.mp4 has nothing to hear/);
set({ athena: { off: '' } });
assert.match(yes(2), /nothing to hear/);
set({ athena: { off: 'a client film, judged by the client' } });
assert.match(yes(), /Athena is switched off for this project by the maker \(a client film, judged by the client\)/);
assert.match(fs.readFileSync(path.join(q, 'studio/run.log'), 'utf8'), /Athena finish studio\/taste\.json \S+ "off by the maker: a client film/);
console.log('PASS + FAULT athena');
console.log('Bench evidence', d);

// ---- a skill installed alone (no plugin/agents beside it) makes its own cards; a missing or failing test file is refused;
// and with the live hand-off call taken out of agents.mjs, coverage goes red
const standalone = path.join(temp, 'skill alone', 'odysseus', 'scripts');
fs.mkdirSync(standalone, { recursive: true });
fs.copyFileSync(path.join(HERE, '../VERSION'), path.join(standalone, '../VERSION'));
for (const name of fs.readdirSync(HERE)) {
  if (/\.(mjs|js|json)$/.test(name)) fs.copyFileSync(path.join(HERE, name), path.join(standalone, name));
}
const alone = cmd => spawnSync(process.execPath, [path.join(standalone, 'agents.mjs'), cmd], { cwd: temp, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const isolated = alone('coverage');
assert.equal(isolated.status, 0, (isolated.stdout + isolated.stderr).slice(-1500));
{
  const file = path.join(standalone, 'agents.mjs'), source = fs.readFileSync(file, 'utf8'), call = /^\s*handoff\(role,s\.folder,.*\n/m;
  assert.match(source, call);
  fs.writeFileSync(file, source.replace(call, ''));
  const cut = alone('coverage');
  assert.notEqual(cut.status, 0, 'coverage stayed green with the live hand-off removed');
  assert.match(cut.stdout + cut.stderr, /has a receipt before its brief|A file or folder is missing \(purpose\.json\)/);
  fs.writeFileSync(file, source);
}
for (const [source, code] of [['// empty', 2], ['process.exitCode=1', 1]]) {
  fs.writeFileSync(path.join(standalone, 'crewcall-test.mjs'), source);
  for (const cmd of ['test', 'coverage']) {
    const result = alone(cmd);
    assert.equal(result.status, code, result.stdout + result.stderr);
  }
}
// ---- the README's own install paths (~/.claude/skills, ~/.agents/skills, ~/.config/opencode/skills): the skill sits under a folder
// named "skills" with no plugin beside it. The folder next to "skills" is then the maker's own, never ours: with none there, with only
// the maker's own agent in it, or with an older release's cards in it, every command still runs on the project's own cards and
// leaves that folder alone. A real plugin (its manifest beside "skills") is still held to its shipped cards.
{ // installPaths
  const install = (root, ...at) => {
    const scripts = path.join(temp, root, ...at, 'skills', 'odysseus', 'scripts');
    fs.mkdirSync(scripts, { recursive: true });
    for (const name of fs.readdirSync(HERE)) if (/\.(mjs|js|json)$/.test(name)) fs.copyFileSync(path.join(HERE, name), path.join(scripts, name));
    fs.copyFileSync(path.join(HERE, '../VERSION'), path.join(scripts, '../VERSION'));
    return (args, status = 0) => {
      const r = spawnSync(process.execPath, [path.join(scripts, 'agents.mjs'), ...args], { cwd: temp, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
      assert.equal(r.status, status, root + ': agents ' + args.join(' ') + '\n' + (r.stdout + r.stderr).slice(-1500));
      return r.stdout + r.stderr;
    };
  };
  const sets = p => fs.existsSync(path.join(p, 'studio/agents')) ? fs.readdirSync(path.join(p, 'studio/agents')).filter(x => !/-/.test(x)) : []; // one finished set of cards per skill version
  const ownCards = p => sets(p).length > 0;
  // 1. no agents folder at all
  const bare = install('home bare', '.claude'), p1 = make('Install bare');
  bare(['go', p1]); bare(['brief', 'purpose', p1]);
  assert.ok(ownCards(p1), 'no cards made for the project');
  assert.ok(!fs.existsSync(path.join(temp, 'home bare', '.claude', 'agents')), 'the skill wrote into the folder beside "skills"');
  // 2. the maker's own agent lives beside "skills"
  const mine = path.join(temp, 'home own', '.agents', 'agents');
  fs.mkdirSync(mine, { recursive: true }); fs.writeFileSync(path.join(mine, 'my-agent.md'), 'mine');
  const own = install('home own', '.agents'), p2 = make('Install own');
  own(['go', p2]);
  assert.deepEqual(fs.readdirSync(mine), ['my-agent.md']);
  // 3. an older release's cards live beside "skills"
  const old = install('home old', '.config', 'opencode'), released = path.join(temp, 'home old', '.config', 'opencode', 'agents'), p3 = make('Install old');
  old(['write', released]);
  const stale = path.join(released, 'style-ghost.md');
  fs.writeFileSync(stale, 'name: style-ghost\nan older release');
  old(['brief', 'purpose', p3]);
  assert.equal(fs.readFileSync(stale, 'utf8'), 'name: style-ghost\nan older release');
  // 4. the skill was updated after the project was made: a new set of cards is made beside the old one, never a stop
  const [before] = sets(p3), oldSkill = path.join(temp, 'home old', '.config', 'opencode', 'skills', 'odysseus', 'scripts', 'agents.mjs');
  fs.writeFileSync(path.join(p3, 'studio/agents', before, 'style-ghost.md'), 'name: style-ghost\nan older release');
  fs.appendFileSync(oldSkill, '\n// a later release\n');
  old(['go', p3]);
  assert.equal(sets(p3).length, 2);
  checkCoverage(rows, path.join(p3, 'studio/agents', sets(p3).find(x => x !== before)));
  // 5. a real plugin: its own cards are used, nothing is made in the project, and a stale shipped card is still refused
  const plug = install('plug'), shipped = path.join(temp, 'plug', 'agents'), p5 = make('Install plugin');
  fs.mkdirSync(path.join(temp, 'plug', '.claude-plugin'), { recursive: true });
  fs.writeFileSync(path.join(temp, 'plug', '.claude-plugin', 'plugin.json'), '{"name":"odysseus"}');
  plug(['write', shipped]);
  plug(['go', p5]);
  assert.ok(!ownCards(p5), 'a real plugin made project cards');
  fs.writeFileSync(path.join(shipped, 'style-ghost.md'), 'name: style-ghost\nstale');
  assert.match(plug(['go', p5], 2), /ghost missing or stale card/);
  console.log('PASS + FAULT install paths');
}
const { spawn } = await import('node:child_process');
for (let i = 0; i < 3; i++) {
  const project = make('race film ' + i);
  fs.writeFileSync(path.join(project, 'script.txt'), 'SAY: "We never sang that song again." She sings the chorus once, quietly.\n');
  await Promise.all([['brief', 'voice'], ['brief', 'song'], ['team', 'sound']].map(([cmd, k]) => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(standalone, 'agents.mjs'), cmd, k, project], { cwd: temp, env: { ...process.env, CLAUDE_CODE_SESSION_ID: k } });
    let err = '';
    child.stdout.resume();
    child.stderr.on('data', chunk => err += chunk);
    child.on('close', code => code === 0 ? resolve() : reject(Error(k + ': ' + err)));
  })));
  const p = json(path.join(project, 'project.json'));
  assert.ok(p.deptWork?.voice && p.deptWork?.song && p.team?.sound);
  assert.ok(!fs.existsSync(path.join(project, 'project.json.lock')));
}

// ---- the ways a role was once fooled, and the honest work it once refused (roles-test.mjs), a case each
console.log(run('roles-test', []).trim().split('\n').at(-1));

// ---- the real engine, when the caller connected one: the same gate reaches its supported "film" command, never the test-only "judge"
if (realEngine) {
  const said = gate(2, { ODYSSEUS_ATHENA: realEngine });
  assert.match(said, /Athena has not watched and heard this export: /);
  assert.doesNotMatch(said, /Legacy scoring|Use brief T2 PROJECT/);
  console.log('Real Athena engine reached: ' + said.match(/Athena has not watched and heard this export: (.*)/)[1]);
} else console.log('Real Athena engine not connected (ODYSSEUS_ATHENA unset): her contract was proven on the stand-in only');

console.log('Studio integration passed');
