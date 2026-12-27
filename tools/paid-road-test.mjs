// node tools/paid-road-test.mjs [scripts folder]   the whole road of one paid call with the real commands, in a throwaway brain, account and chat:
// the free try, the question, the maker's own yes, the guard, the result, the stop after two rejects. Nothing is paid. Run by harness-test.mjs.
import crypto from 'node:crypto'; import { spawnSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { dirs, fixtureSkill, hostLine, say as typed } from './maker-says.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), SC = path.join(fixtureSkill(path.join(path.resolve(process.argv[2] || path.join(here, '..', 'plugin', 'skills', 'odysseus', 'scripts')), '..')), 'scripts');
const pj = d => path.join(path.resolve(d), 'project.json'), writeP = (d, p) => fs.writeFileSync(pj(d), JSON.stringify(p, null, 2) + '\n');
{
  // the whole road, with the real commands, in a throwaway brain and a made-up chat log
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'free first ')), log = path.join(dirs.claude, 'chat-1.jsonl'), fails = [], T = (c, t) => { if (!c) fails.push(t); };
  fs.mkdirSync(dirs.claude, { recursive: true }); fs.writeFileSync(log, '');
  const env = { ...process.env, ODYSSEUS_BRAIN: path.join(tmp, 'brain'), CLAUDE_CONFIG_DIR: path.join(tmp, 'cfg'), CLAUDE_CODE_SESSION_ID: 'chat-1' };
  const node = (f, a, input) => { const q = spawnSync(process.execPath, [path.join(SC, f), ...a], { encoding: 'utf8', env, input }); return { s: q.status, t: (q.stdout || '') + (q.stderr || '') } }, me = (...a) => node('spend.mjs', a);
  const hook = (tool_name, cwd, tool_input = {}) => { const q = node('toolguard.mjs', [], JSON.stringify({ tool_name, tool_input, cwd, session_id: 'chat-1', transcript_path: log })); try { const h = JSON.parse(q.t).hookSpecificOutput; return h.permissionDecision + ': ' + h.permissionDecisionReason } catch { return q.t || 'quiet' } };
  let n = 0; const line = (type, content, more = {}) => hostLine('chat-1', { type, message: { role: type, content }, ...more });
  const shown = t => line('assistant', [{ type: 'text', text: t.split('\n\n(For')[0] }]), maker = t => line('user', t);
  const film = name => { const d = path.join(tmp, name); fs.mkdirSync(path.join(d, 'make'), { recursive: true }); fs.writeFileSync(path.join(d, 'script.txt'), 'A kettle sings.\n'); fs.writeFileSync(pj(d), JSON.stringify({ title: name, created: '2026-12-22', approved: { script: '2026-12-22' }, caps: { credits: 2000 } })); typed('yes, make it', { shown: node('greenlight.mjs', ['sign', d]).t }); node('greenlight.mjs', ['sign', d, '--words', 'yes, make it']); return d; };
  const pic = (d, f) => fs.writeFileSync(path.join(d, f), Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), crypto.randomBytes(200)]));
  const K = ['--tool', 'Kling 720p'], free = (d, shot) => { const f = 'make/' + shot.replace(' ', '') + '_free.png'; pic(d, f); return me(d, '--free', 'Blender', '--shot', shot, '--file', f, '--wrong', 'the water looks like plastic'); };
  const paidTry = (d, shot, why) => { me(d, '--add', '140', ...K, '--shot', shot); return me(d, '--result', 'rejected', ...K, '--shot', shot, '--why', why) }, P = d => JSON.parse(fs.readFileSync(pj(d), 'utf8')), GEN = 'mcp__abc__video_generate';
  const d = film('kettle'), check = (d, shot = 'shot 3', n = '140') => me(d, '--check', n, ...K, '--shot', shot); let r;
  // planted fault: a paid call with no failed free try
  r = check(d); T(r.s === 2 && /No free try on record for shot 3/.test(r.t) && /stills moved in code/.test(r.t), 'a paid call with no free try is refused, and a free route is named: ' + r.t);
  r = me(d, '--check', '140'); T(r.s === 2 && /Name the paid tool and the shot/.test(r.t), 'a check that hides the tool and the shot is refused: ' + r.t);
  r = hook(GEN, d); T(/^deny: .*Free first: .*stills moved/s.test(r), 'the guard denies the paid call too: ' + r);
  // planted fault: a free try "logged" with no file behind it
  r = me(d, '--free', 'Blender', '--shot', 'shot 3', '--file', 'make/none.png', '--wrong', 'looks like plastic'); T(r.s === 2 && /Not logged.*make\/none\.png is not there/.test(r.t) && !P(d).freeTries, 'a free try with no file is not logged: ' + r.t);
  fs.writeFileSync(path.join(d, 'make', 'empty.png'), ''); r = me(d, '--free', 'Blender', '--shot', 'shot 3', '--file', 'make/empty.png', '--wrong', 'looks like plastic'); T(r.s === 2 && /empty/.test(r.t), 'nor one with an empty file: ' + r.t);
  r = me(d, '--free', 'Blender', '--shot', 'shot 3', '--file', path.join(tmp, 'x.png'), '--wrong', 'looks like plastic'); T(r.s === 2, 'nor one whose file is outside the project');
  pic(d, 'make/shot3_free.png'); r = me(d, '--free', 'Blender', '--shot', 'shot 3', '--file', 'make/shot3_free.png'); T(r.s === 2 && /what is wrong/.test(r.t), 'nor one with nothing wrong with it: ' + r.t);
  r = me(d, '--free', 'ElevenLabs', '--shot', 'shot 3', '--file', 'make/shot3_free.png', '--wrong', 'sounds quite flat'); T(r.s === 2 && /is a paid tool/.test(r.t), 'nor one made with a paid tool: ' + r.t);
  r = free(d, 'shot 3'); T(r.s === 0 && /Free try logged for shot 3/.test(r.t), 'a real free try is logged: ' + r.t);
  fs.copyFileSync(path.join(d, 'make', 'shot3_free.png'), path.join(d, 'make', 'copy.png')); r = me(d, '--free', 'Blender', '--shot', 'shot 9', '--file', 'make/copy.png', '--wrong', 'looks like plastic'); T(r.s === 2 && /already logged for shot 3/.test(r.t), 'one file is not the free try of two shots: ' + r.t);
  // planted fault: an assistant writing the maker's yes
  r = check(d); T(r.s === 2 && /has not been asked about shot 3/.test(r.t), 'a free try alone is not enough: ' + r.t);
  const Q3 = me(d, '--ask', '140', ...K, '--shot', 'shot 3'); T(Q3.s === 0 && /shot 3: may I pay for it with Kling 720p\?\nFree try: Blender, make\/shot3_free\.png\. What was wrong with it: the water looks like plastic\.\nPrice: 140 credits a try, at most 2 tries, so 280 credits/.test(Q3.t), 'one question holds everything: ' + Q3.t);
  r = me(d, '--check', '140', ...K, '--shot', 'shot 3', '--yes', 'yes'); T(r.s === 2 && /cannot write the maker's yes/.test(r.t), 'a yes passed as an argument is refused: ' + r.t);
  { const p = P(d); p.asks = p.asks || [{}]; p.asks[0].yes = { words: 'yes', by: 'this chat', id: 'm1' }; writeP(d, p); r = check(d); T(r.s === 2 && /a yes an assistant writes does not count/.test(r.t), 'a yes written into project.json does not count: ' + r.t); r = hook(GEN, d); T(/^deny/.test(r), 'nor for the guard: ' + r); }
  shown(Q3.t); line('user', 'yes', { isSidechain: true }); line('user', 'yes, go on', { isMeta: true }); line('user', 'yes', { isCompactSummary: true }); r = check(d); T(r.s === 2 && /not answered it/.test(r.t), 'nor a yes a helper, a notice or a summary wrote: ' + r.t);
  r = me(d, '--answer', 'shot 3'); T(r.s === 2 && /maker's own to type/.test(r.t), 'an assistant cannot run the answer command: ' + r.t);
  { const x = film('bench'); T(/^ask/.test(hook('mcp__comfyui__generate_image', x)) && /^deny/.test(hook('mcp__blender__generate_hyper3d_model', x)), 'the free route itself (a program on this computer) is not denied; a paid service behind it is'); }
  T(/^deny/.test(hook('Bash', d, { command: 'node scripts/spend.mjs film --answer "shot 3"' })) && /^deny/.test(hook('Bash', d, { command: `script -qec "node scripts/spend.mjs film --answer 'shot 3'" /dev/null` })) && /^deny/.test(hook('Write', d, { file_path: path.join(tmp, 'brain', 'maker-said.json') })) && /^deny/.test(hook('Bash', d, { command: 'echo "{}" >> "' + log + '"' })) && /^deny/.test(hook('Bash', d, { command: 'CLAUDE_CONFIG_DIR=/tmp/x node scripts/spend.mjs film --check 5' })), 'the guard stops an assistant writing the maker\'s answers');
  T(hook('Edit', d, { file_path: path.join(d, 'script.txt') }) === 'quiet' && hook('Bash', d, { command: 'cat "' + log + '"' }) === 'quiet' && hook('Bash', d, { command: 'grep -n CLAUDE_CONFIG_DIR scripts/spend.mjs' }) === 'quiet', 'an ordinary edit, and reading the log, pass');
  maker('what does the free one look like?'); maker('yes'); r = check(d); T(r.s === 2 && /not a plain yes/.test(r.t), 'a yes to something else is not a yes to this: ' + r.t);
  shown('Shall I use Kling 720p for shot 3?'); maker('yes'); r = check(d); T(r.s === 2 && /left out the price, the free try, what was wrong/.test(r.t), 'a yes to a question that hid the price is refused: ' + r.t);
  // good case: a proper record goes through, asked once
  shown(Q3.t); maker('yes, go ahead'); r = check(d); T(r.s === 0 && /^OK/.test(r.t) && /Free first: Blender was tried on shot 3 .*The maker said yes to 140 credits/.test(r.t), 'a proper record goes through: ' + r.t);
  T(hook(GEN, d) === 'quiet', 'and the guard lets the call through: ' + hook(GEN, d)); T(P(d).asks[0].yes?.by === 'this chat' && !/go ahead/.test(JSON.stringify(P(d))) && P(d).freeTries?.[0].file === 'make/shot3_free.png', 'all four are on record');
  r = me(d, '--ask', '200', ...K, '--shot', 'shot 3'); T(r.s === 2 && /asked once a shot/.test(r.t), 'the maker is not asked twice about one shot: ' + r.t);
  r = check(d, 'shot 3', '200'); T(r.s === 2 && /said yes to 140/.test(r.t), 'a higher price than the maker saw is refused: ' + r.t);
  { const f = path.join(d, 'make', 'shot3_free.png'), b = fs.readFileSync(f); fs.rmSync(f); r = check(d); T(r.s === 2 && /no file behind it/.test(r.t), 'the free try\'s file must still be there: ' + r.t); fs.writeFileSync(f, b); }
  // planted fault: a third paid try after two rejected results
  r = paidTry(d, 'shot 3', 'the hand melts'); T(r.s === 0 && /One more rejected result/.test(r.t), 'the first rejected result warns: ' + r.t);
  r = check(d, 'shot 03'); T(r.s === 0, 'the second try is inside the same yes: ' + r.t); r = paidTry(d, 'shot 3', 'the face drifts'); T(/STOPPED: 2 results from Kling 720p were thrown away.*280 credits/s.test(r.t), 'the second one stops the tool: ' + r.t);
  free(d, 'shot 4'); r = me(d, '--check', '140', '--tool', 'Kling 3.0 Pro 1080p', '--shot', 'shot 4'); T(r.s === 2 && /STOPPED/.test(r.t) && /another shot, another method \(.*\), or a smaller test/s.test(r.t), 'the third paid try is refused, on another shot and under another version name: ' + r.t);
  r = hook(GEN, d); T(/^deny: .*STOPPED/s.test(r), 'the guard refuses it too, the price check of a moment ago still fresh: ' + r);
  r = me(d, '--ask', '140', ...K, '--shot', 'shot 4'); T(r.s === 2 && /--plan/.test(r.t), 'the question needs a changed plan: ' + r.t);
  r = me(d, '--ask', '140', ...K, '--shot', 'shot 4', '--plan', 'a wide shot with no hands'); T(r.s === 0 && /2 Kling 720p results were already thrown away.*a wide shot with no hands/s.test(r.t), 'with one, the maker is asked: ' + r.t);
  { const x = me(d, '--ask', '90', '--tool', 'Runway', '--shot', 'shot 3'); T(x.s === 0 && /Paid results thrown away in this project so far: 2 \(Kling 720p\)/.test(x.t), 'after a stop another method may be put to the maker for the same shot: ' + x.t); }
  T(check(d, 'shot 4').s === 2, 'not before their answer'); shown(r.t); maker('ok, go on'); r = check(d, 'shot 4'); T(r.s === 0, 'the maker says go on, and it goes on: ' + r.t);
  // good case: two rejects in one project do not block another; no free route, with the reason written down
  const e = film('harbour'); r = me(e, '--no-free', 'none', '--shot', 'shot 1'); T(r.s === 2 && /Write down why/.test(r.t), 'no free route needs its reason: ' + r.t);
  r = me(e, '--no-free', 'a real crowd of a thousand people cannot be drawn or filmed here', '--shot', 'shot 1'); T(r.s === 0, 'with the reason it is recorded: ' + r.t);
  r = me(e, '--ask', '140', ...K, '--shot', 'shot 1'); shown(r.t); maker('yes'); r = check(e, 'shot 1'); T(r.s === 0 && /no free route \(a real crowd/.test(r.t), 'two rejects in one project do not block another: ' + r.t);
  me(e, '--add', '140', ...K, '--shot', 'shot 1'); free(e, 'shot 2'); r = check(e, 'shot 2'); T(r.s === 2 && /never judged/.test(r.t), 'a result nobody judged holds the next call: ' + r.t);
  r = me(e, '--audit'); T(r.s === 2 && /never judged/.test(r.t), 'and the audit says so'); pic(e, 'make/shot1_v01.png'); r = me(e, '--result', 'kept', ...K, '--shot', 'shot 1', '--file', 'make/shot1_v01.png'); T(r.s === 0 && me(e, '--audit').s === 0, 'kept, with its file: ' + r.t);
  r = me(e, '--add', '90', '--tool', 'Runway', '--shot', 'shot 5'); T(/NO RECORD/.test(r.t) && me(e, '--audit').s === 2, 'a paid try logged with no check behind it is said out loud: ' + r.t);
  // good case: an unlimited tool is not blocked, only on the maker's own word, and each use is logged
  const u = film('meadow'), MAG = 'mcp__magnific__images_generate'; T(/^deny/.test(hook(MAG, u)), 'before the maker says so, Magnific is a paid tool');
  r = me('--own', 'Magnific', '--unlimited'); T(r.s === 2 && /has not said so/.test(r.t), 'an assistant cannot call a tool unlimited: ' + r.t);
  r = me('--own', 'Magnific'); T(r.s === 0 && /counts as available/.test(r.t) && /^deny/.test(hook(MAG, u)) && /already pays for: Magnific/.test(node('advise.mjs', [u]).t), 'a tool the maker pays for is available, and still needs its record: ' + r.t);
  maker('Magnific is unlimited on my plan'); r = me('--own', 'Magnific', '--unlimited'); T(r.s === 0, 'the maker said it, so it is recorded: ' + r.t);
  T(hook(MAG, u) === 'quiet' && hook(MAG, u) === 'quiet' && P(u).spend?.length === 2 && P(u).spend[0].unlimited, 'an unlimited tool is not blocked, and each use is logged: ' + JSON.stringify(P(u).spend));
  r = me(u, '--check', '0', '--tool', 'Magnific', '--shot', 'shot 1'); T(r.s === 0 && /unlimited/.test(r.t), 'its price check passes: ' + r.t); me(u, '--add', '0', '--tool', 'Magnific', '--shot', 'shot 1'); T(P(u).spend?.length === 2 && P(u).spend[1].shot === 'shot 1', 'a use the guard logged is filled in, not doubled');
  fs.rmSync(tmp, { recursive: true, force: true });
  
  if (fails.length) { console.error('FAIL ' + fails.join('\nFAIL ')); process.exitCode = 1; } else console.log('paid road: ok');
}
