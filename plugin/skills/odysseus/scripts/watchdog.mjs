#!/usr/bin/env node
// The watchdog: the 27th agent, the studio executive nothing gets past. Every stage's hand-in goes to the watchdog before
// the maker sees it; the next agent starts only on the watchdog's yes. A stage not on the road is the only one it skips.
//   node scripts/watchdog.mjs review <stage> <folder>              the mechanical part: every check that stage must pass, run again
//       by the watchdog itself, plus the cinema for a cut or an export (every frame, flags on a sheet). Writes watchdog/<stage>.md
//       with the results, the hard questions, and a VERDICT: pending line for the executive's notes. Exit 2 = refused already.
//   node scripts/watchdog.mjs verdict <stage> <folder> --approve           the watchdog's yes (only on a clean, fresh review)
//   node scripts/watchdog.mjs verdict <stage> <folder> --back "notes"      sent back to that stage's agent with the notes
//   node scripts/watchdog.mjs log <folder>                                 every verdict so far
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const [cmd, ...rest] = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < rest.length; i++) if (rest[i].startsWith('--')) o[rest[i].slice(2)] = rest[i + 1] === undefined || rest[i + 1].startsWith('--') ? true : rest[++i]; else pos.push(rest[i]);
const usage = () => { console.log('node scripts/watchdog.mjs review <stage> <folder> | verdict <stage> <folder> --approve | --back "notes" | log <folder>'); process.exit(1); };
const run = (script, args) => spawnSync(process.execPath, [path.join(here, script), ...args], { encoding: 'utf8' });
const find = d => { let x = path.resolve(d || '.'); for (let i = 0; i < 4; i++) { if (fs.existsSync(path.join(x, 'project.json'))) return x; const up = path.dirname(x); if (up === x) break; x = up; } console.error('No project.json in ' + path.resolve(d || '.')); process.exit(1); };
const pj = d => JSON.parse(fs.readFileSync(path.join(d, 'project.json'), 'utf8'));
const save = (d, f) => { const p = pj(d); f(p); fs.writeFileSync(path.join(d, 'project.json'), JSON.stringify(p, null, 2) + '\n'); };
const VIDEO = /\.(mp4|mov|mkv|webm)$/i, AUDIO = /\.(wav|mp3|m4a|flac|aac)$/i;
const newest = (d, sub, re) => { const p = path.join(d, sub); if (!fs.existsSync(p)) return null; const fs2 = fs.readdirSync(p).filter(f => re.test(f)).map(f => path.join(p, f)).filter(f => fs.statSync(f).isFile()); return fs2.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] || null; };
const latestChange = (d, files) => Math.max(0, ...files.map(f => path.join(d, f)).filter(fs.existsSync).map(f => fs.statSync(f).isDirectory() ? Math.max(0, ...fs.readdirSync(f).map(x => { try { return fs.statSync(path.join(f, x)).mtimeMs; } catch { return 0; } })) : fs.statSync(f).mtimeMs));

// the hard questions, one set per stage: what a studio executive asks before a cent or a minute more is spent
export const QUESTIONS = {
  purpose: ['Who exactly is this for, and what will they do after watching that they would not have done? If the answer is "everyone" or "enjoy it", refuse it.', 'Is the length honest for the platform, or a wish?'],
  idea: ['Would a stranger click this, and would they feel cheated after? The promise and the payoff must be the same thing.', 'Which of the three titles is the real one, and why are the other two there?', 'Where is the data: is every claim marked DATA or GUESS?'],
  research: ['Open two sources at random: do they say what the fact sheet says they say?', 'What is the one fact the whole video leans on, and how sure are we of it?'],
  plan: ['What is the cheapest way this fails, and what is the test that catches it before money is spent?', 'Is the budget a number with a cap, or a hope?'],
  finance: ['Does every line have a source of money and a date it arrives?'],
  rights: ['Name one asset and show its licence. Name one person and show their release.'],
  crew: ['Why this person for this role and not the cheaper one? Where is the deal memo?'],
  script: ['Read the first eight seconds out loud: does it earn the ninth? Where is the triple hook?', 'Which sentences are the maker\'s own words, and which did a model invent for them?', 'Where does a viewer with no context get lost? Where does a viewer who knows the subject get bored?', 'Is every number and name on the fact sheet, with how it is said?'],
  board: ['Walk the shots in order with the script covered: can you tell the story from the pictures alone?', 'Which shot does nothing, and why is it still here?'],
  look: ['Put the key frame beside the three nearest library styles: is it this style, or a generic AI picture wearing its name?', 'What in this frame could not have come from any other AI video (guides/no-slop.md)?', 'If a face appears: is it the reference face, side by side?'],
  locations: ['Can the crew park, power up and shoot without a neighbour calling the police?'],
  camera: ['Every move: what beat does it serve? A move with no reason is cut.', 'Where does the camera fly through or past repeated things and strobe?', 'Is the point of contact always in frame?'],
  schedule: ['Which day is the one that slips, and what happens to the rest when it does?'],
  light: ['Point at the source of light in every card. If you cannot, it is not lit, it is glowing.', 'Is there a scene where the light tells the viewer nothing?'],
  make: ['The hardest shot: show it alone first. Does it hold up at normal speed and frame by frame?', 'Which shot looks like every other AI video, and what is the retake?', 'Was the price stated before every paid try, and logged after?'],
  edit: ['Sit in the cinema: the whole cut at normal speed, then every flagged frame on the sheet. Any frame that should not be there is a refusal, not a note.', 'Watch it muted: can you explain every change on screen? Watch it at publishing speed: are the important actions still visible?', 'Where is the dead stretch? Where does a cut land off the action?', 'Did the voice or the script change since the picture was locked? Then every cut is checked again, not only the ones that moved.'],
  sound: ['Close your eyes: does every move on screen have its sound, landing on the frame it happens?', 'Is the voice loud enough on a phone speaker, and nothing under it fighting it?', 'Is any of this the model\'s own audio?'],
  finish: ['Is this the exact file that will be delivered, and did the frame audit run on it after the last export?', 'Captions: readable on a phone over the brightest and darkest frame?', 'One frame rate, one colour match to the hero clip?'],
  screen: ['Name the viewers. Which moment did two or more of them lose, and what changed because of it?'],
  package: ['Cover the title: does the thumbnail tell one story? Cover the thumbnail: does the title promise the same thing?', 'Is it a real frame, with the face clear of the text, readable at phone size?', 'Does the handover pass: the audit newer than the file and clean?'],
  deliver: ['Which version goes to which screen, and has each been played through once on that screen?'],
  publish: ['Is this the exact file the handover passed? Is the AI label set where the platform asks?', 'The post plan: day, hour, first comment, pinned reply?'],
  promote: ['Does every cut-down pass its own frame audit, and does each start on a line that stands alone?'],
  measure: ['Where did each number come from: the maker, a stats tool, or a guess? A guess is not logged.'],
  money: ['Is every deal written down with the number, the date and who pays?'],
  archive: ['Was the backup checked file by file before anything was deleted?'],
};

function review(k, dir) {
  const d = find(dir), st = JSON.parse(run('project.mjs', ['stage', k, d]).stdout || '{}'), stage = st.stage || {}, L = [], bad = [], ran = [];
  if (!st.road || !st.road.includes(k)) { console.log(`${k} is not on this project's road: nothing for the watchdog here.`); process.exit(0); }
  const say = (name, r, okRe) => { const ok = r.status === 0 && (!okRe || okRe.test(r.stdout)); ran.push(`${name}: ${ok ? 'pass' : 'FAIL'}`); if (!ok) bad.push(`${name}: ${((r.stdout || '') + (r.stderr || '')).trim().split('\n').slice(-2).join(' ').slice(0, 220)}`); return ok; };
  // 1. the stage's own check, run again by the watchdog, never taken on trust
  ran.push(`stage check (project.mjs stage ${k}): ${stage.state}${stage.note ? ' (' + stage.note + ')' : ''}`);
  if (stage.state !== 'done' && !['publish', 'promote'].includes(k)) bad.push(`the ${k} check is not passed: ${stage.note || stage.state}`);
  // 2. the cinema: a cut or an export is watched every frame, and the flags go on a sheet
  const wd = path.join(d, 'watchdog'); fs.mkdirSync(wd, { recursive: true });
  const film = k === 'edit' ? newest(d, 'edit', VIDEO) : ['finish', 'package', 'publish', 'deliver'].includes(k) ? newest(d, 'out', VIDEO) : k === 'make' ? null : null;
  if (['edit', 'finish', 'package', 'publish'].includes(k) && !film) bad.push(`no video file in ${k === 'edit' ? 'edit/' : 'out/'} to watch`);
  if (film) {
    const sheet = path.join(wd, `${k}-cinema.jpg`);
    const fa = run('framegate.mjs', ['audit', film]); say('frame audit, every frame (framegate.mjs audit)', fa);
    L.push((fa.stdout.match(/^Frame audit:.*$/m) || [''])[0].replace(/ Written:.*$/, ''));
    const fr = run('frames.mjs', [film, '--sheet', sheet]); ran.push(`frame scanner (frames.mjs --sheet): ${(fr.stdout.match(/\d+ frames, \d+ cuts, \d+ flags/) || ['ran'])[0]}`);
    if (fs.existsSync(sheet)) L.push(`The cinema sheet: ${sheet} (every flagged frame with its neighbours). Look at every one; a frame that should not be there is a refusal.`);
    const rv = run('review.mjs', [film]); ran.push(`file facts (review.mjs): ${(rv.stdout.match(/^\d+x\d+.*$/m) || ['ran'])[0]}`);
    const bl = (rv.stdout.match(/^black parts: (.*)$/m) || [])[1], fz = (rv.stdout.match(/^still for over 3 s: (.*)$/m) || [])[1];
    if (bl && bl !== 'none') bad.push('black parts: ' + bl); if (fz && fz !== 'none') L.push('Held still over 3 s at: ' + fz + ' (is each one meant?)');
    if (k !== 'edit') { const h = run('framegate.mjs', ['handover', film, '--project', d]); say('handover (framegate.mjs handover)', h); L.push(...h.stdout.split('\n').filter(l => l.startsWith('- '))); }
  }
  if (k === 'make') { const flagged = fs.existsSync(path.join(d, 'make')) ? fs.readdirSync(path.join(d, 'make')).filter(f => f.endsWith('.audit.json')).filter(f => { try { return !JSON.parse(fs.readFileSync(path.join(d, 'make', f), 'utf8')).clean; } catch { return false; } }) : []; ran.push(`shot audits in make/: ${flagged.length} flagged`); if (flagged.length) bad.push('shots with flags: ' + flagged.map(f => f.replace('.audit.json', '')).join(', ')); }
  if (k === 'sound') { const mix = newest(d, 'sound', /mix\.(wav|mp3|flac|m4a)$/i); if (mix) say('mix check (mix.mjs --check)', run('mix.mjs', ['--check', mix])); else bad.push('no sound/mix.* to check'); }
  if (k === 'script') { const f = path.join(d, 'script.txt'); if (fs.existsSync(f)) { const t = fs.readFileSync(f, 'utf8'); const hype = (t.match(/\b(cinematic|epic|8k|masterpiece|hyperrealistic|stunning|breathtaking|mind-blowing|insane)\b/gi) || []); ran.push(`hype words in the script: ${hype.length}`); if (hype.length) bad.push('hype words: ' + [...new Set(hype.map(x => x.toLowerCase()))].join(', ')); const own = run('script.mjs', ['--check', f]); ran.push(`script check: ${(own.stdout.match(/\d+%[^\n]*/) || [own.status === 0 ? 'pass' : 'see script.mjs --check'])[0]}`); } }
  if (k === 'package') { const th = newest(d, 'out', /thumb|cover/i); if (!th) bad.push('no thumbnail in out/'); else ran.push('thumbnail: ' + path.basename(th)); }
  // 3. write the review page
  const fresh = latestChange(d, stage.files || []), now = Date.now();
  const page = [`# Watchdog review: ${k}`, '', `Reviewed: ${new Date(now).toISOString().slice(0, 16).replace('T', ' ')}`, `Hand-in: ${(stage.files || []).join(', ') || '(no files)'}`, '', '## Checks the watchdog ran', ...ran.map(x => '- ' + x), ...(L.filter(Boolean).length ? ['', ...L.filter(Boolean)] : []), '', '## Refused', ...(bad.length ? bad.map(x => '- ' + x) : ['- nothing: every check passed']), '', '## The hard questions (answer each in one line in your notes)', ...(QUESTIONS[k] || ['Is this the best this stage can be, and what would a stranger say is wrong with it?']).map(q => '- ' + q), '', '## Notes', '(the executive writes here: what is wrong, where, and what "fixed" looks like; numbers and timecodes, not adjectives)', '', `VERDICT: ${bad.length ? 'refused by the checks' : 'pending'}`, ''];
  fs.writeFileSync(path.join(wd, `${k}.md`), page.join('\n'));
  save(d, p => { p.watchdog = { ...(p.watchdog || {}), [k]: { reviewed: now, fresh, clean: !bad.length, verdict: bad.length ? 'refused' : 'pending' } }; });
  console.log(page.join('\n'));
  if (bad.length) { console.log(`REFUSED: ${bad.length} problem(s). Sent back to the ${k} agent; fix them and hand in again. Nothing reaches the maker.`); process.exit(2); }
  console.log(`The checks pass. Now the executive's own look: answer the hard questions in ${path.join('watchdog', k + '.md')}, then node scripts/watchdog.mjs verdict ${k} ${d} --approve, or --back "notes".`);
  process.exit(0);
}

if (cmd === 'review') { if (!pos[0]) usage(); review(pos[0], pos[1]); }

if (cmd === 'verdict') {
  const k = pos[0]; if (!k) usage(); const d = find(pos[1]), p = pj(d), w = (p.watchdog || {})[k];
  const st = JSON.parse(run('project.mjs', ['stage', k, d]).stdout || '{}'), fresh = latestChange(d, (st.stage || {}).files || []);
  if (o.back) {
    if (o.back === true) { console.error('Say what is wrong: --back "0:42 the cut lands two frames late; the hook promises X and the picture shows Y"'); process.exit(1); }
    save(d, q => { q.watchdog = { ...(q.watchdog || {}), [k]: { ...(w || {}), verdict: 'sent back', notes: String(o.back), decided: Date.now() } }; q.redo = { ...(q.redo || {}), [k]: 'The watchdog sent it back: ' + o.back }; const i = KEYS().indexOf(k); for (const x of KEYS().slice(i)) for (const f of ['approved', 'done', 'auto', 'handedIn', 'pendingWatchdog']) if (q[f]) delete q[f][x]; });
    const f = path.join(d, 'watchdog', k + '.md'); if (fs.existsSync(f)) fs.appendFileSync(f, `\nVERDICT: sent back (${new Date().toISOString().slice(0, 10)})\n${o.back}\n`);
    console.log(`Sent back to the ${k} agent with the watchdog's notes. It comes back here after the fix: node scripts/agents.mjs brief ${k} ${d}`); process.exit(0);
  }
  if (o.approve) {
    if (!w || !w.reviewed) { console.error(`No review yet: node scripts/watchdog.mjs review ${k} ${d} first. The watchdog approves nothing it has not checked.`); process.exit(2); }
    if (!w.clean) { console.error('The review refused it: fix the problems in watchdog/' + k + '.md and review again.'); process.exit(2); }
    if (fresh > w.reviewed + 1000) { console.error('The files changed after the review: review again, the watchdog never approves a version it has not seen.'); process.exit(2); }
    const notes = fs.existsSync(path.join(d, 'watchdog', k + '.md')) ? fs.readFileSync(path.join(d, 'watchdog', k + '.md'), 'utf8') : '';
    // the executive's own lines: anything under "## Notes" that is not the placeholder or a verdict line
    const written = notes.split('## Notes').slice(1).join('\n').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('(the executive writes here') && !l.startsWith('VERDICT:'));
    if (!written.length && !o.force) { console.error(`No notes in watchdog/${k}.md: answer the hard questions first (one line each), then approve. An approval with nothing written is a rubber stamp.`); process.exit(2); }
    save(d, q => { q.watchdog = { ...(q.watchdog || {}), [k]: { ...w, verdict: 'approved', decided: Date.now() } }; q.handedIn = { ...(q.handedIn || {}), [k]: new Date().toISOString().slice(0, 10) }; if (q.pendingWatchdog) delete q.pendingWatchdog[k]; });
    fs.appendFileSync(path.join(d, 'watchdog', k + '.md'), `\nVERDICT: approved (${new Date().toISOString().slice(0, 10)})\n`);
    console.log(`The watchdog approved ${k}. It may now reach the maker: node scripts/agents.mjs go ${d}`); process.exit(0);
  }
  usage();
}

if (cmd === 'log') {
  const d = find(pos[0]), w = pj(d).watchdog || {};
  for (const [k, v] of Object.entries(w)) console.log(`${k.padEnd(9)} ${v.verdict}${v.notes ? ': ' + v.notes : ''}${v.decided ? ' (' + new Date(v.decided).toISOString().slice(0, 10) + ')' : ''}`);
  if (!Object.keys(w).length) console.log('The watchdog has reviewed nothing here yet.');
  process.exit(0);
}
usage();

function KEYS() { return ['purpose', 'idea', 'research', 'plan', 'finance', 'rights', 'crew', 'script', 'board', 'look', 'locations', 'camera', 'schedule', 'light', 'make', 'edit', 'sound', 'finish', 'screen', 'package', 'deliver', 'publish', 'promote', 'measure', 'money', 'archive']; }
