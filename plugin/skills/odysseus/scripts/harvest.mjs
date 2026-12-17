#!/usr/bin/env node
// Harvest: what the maker said outside the gates ("no, slower", "use the Fish voice, not Kokoro", "never a whoosh on every
// cut") read from a chat log and proposed as lessons. Nothing is used until the maker says yes (brain.mjs status, approve).
//   node scripts/harvest.mjs <session.jsonl> [--propose]   list the corrections and decisions; --propose adds them as proposed lessons
//   node scripts/harvest.mjs --hook                        the plugin's Stop hook: reads {transcript_path} from stdin, only the part
//        that is new since the last run, only in a chat that worked on Odysseus; proposes quietly, prints nothing, never blocks.
//        ODYSSEUS_HARVEST=off turns it off.
// Pattern pick-out only: no model, no tokens, nothing leaves the machine. Chat logs: ~/.claude/projects/<folder>/<session>.jsonl.
// Built from: thedotmack/claude-mem (Apache-2.0, a hook that turns a session into memory) and zhayujie/CowAgent (MIT, the
// maker's corrections harvested from a finished job into proposed lessons).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { noise, dedupe } from './lessonkey.js';

const BRAIN = process.env.ODYSSEUS_BRAIN || path.join(os.homedir(), '.odysseus');
// what a correction or a decision sounds like
const SAYS = [/^(no|nope|not that|wrong)\b[,.!:\s]/i, /\b(don'?t|do not|never|always|stop|avoid)\b/i, /\buse\b[^.]{1,60}\b(not|instead of|rather than)\b/i, /\btoo (fast|slow|loud|quiet|long|short|dark|bright|big|small|busy|much|many|chubby|skinny|thin|generic|glossy|ai|stiff)\b/i,
  /\b(slower|faster|louder|quieter|darker|brighter|bigger|smaller|shorter|longer)\b/i, /\bfrom now on\b/i, /\bi (love|loved|hate|hated|like|liked|don'?t like|prefer)\b/i, /\b(approved?|that's it|perfect, keep)\b/i, /\binstead\b/i, /\bmust (look|be|sound|stay)\b/i];
const ODY = /odysseus/i; // every Odysseus chat runs the skill's own scripts by their path, which names it; "project.json" alone is any Node repo
const clean = s => s.replace(/<(system-reminder|command-[\w-]+|local-command-stdout)>[\s\S]*?<\/\1>/g, '').replace(/\s+/g, ' ').trim();
export function said(jsonl) {
  const out = [];
  for (const line of jsonl.split('\n')) {
    let e; try { e = JSON.parse(line) } catch { continue }
    if (e.type !== 'user' || e.isMeta || e.toolUseResult) continue;
    const c = e.message?.content, text = clean(typeof c === 'string' ? c : Array.isArray(c) ? c.filter(p => p.type === 'text').map(p => p.text).join(' ') : '');
    if (!text || text.length > 400 || text.length < 6) continue;
    if (SAYS.some(r => r.test(text)) && !noise(text)) out.push(text); // chat noise (approvals, task notices, questions, talk about the computer) is never a lesson
  }
  return dedupe(out); // the same correction in other words is one lesson
}
async function propose(list, source) {
  const B = await import('./brain-store.js'), d = await B.open(); let n = 0;
  for (const t of list) { const text = `The maker said: "${t}"`.replace(/\s+/g, ' ').trim(); if (B.propose(d, text, source)) n++ } // propose() skips one already in the brain, in any words
  return n;
}

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  const a = process.argv.slice(2);
  if (a[0] === 'test') {
    // the 24 lines that filled the brain with noise before this filter (real chat lines, 2026-12), the same correction said
    // twice, and a send-back that must become exactly one lesson
    const NOISE = ['no the one u made', 'Approved, send it', 'sure and u always ahve my yes', 'good but pick up the phone ironing these dont yhappen',
      '<task-notification> <task-id>bxsf2zy48</task-id> <tool-use-id>x</tool-use-id> </task-notification>', '<task-notification> <task-id>b5jvzvj8n</task-id> </task-notification>',
      'i was out of usage for 6 days so do dont delete stuff', 'Approve script', 'i have mid journey can you use mid journey instead', 'we dont ned it', 'dont need',
      'no open in chrome seperate window', 'lets do it in phases and stop and do it. so i have like a look at each', 'no everything', 'dont use the app use the browser, chrome',
      'skip 30 marvel movies and watch these 2 and dont put them all', 'Error: Project names can be up to 100 characters long', 'i dont see any of m renamed chats and the names i gave',
      'also whenever temp files that will never be used pile up, clean them', 'Approve the script', 'Approve at 900 s', 'Approve, test a clip', 'Yes, stop it', 'signed in inside claude dont work',
      'i dont gon do anything right', 'i dont understand', 'I am right now outside and I don\'t have access to my computer', 'Status Count | Built and proven | 122', 'But do not forget, we need everything. We need everything', 'Approve the cut'];
    const J = t => JSON.stringify({ type: 'user', message: { role: 'user', content: t } });
    const ok = [], bad = [], T = (name, f) => { let r = false; try { r = !!f() } catch (e) { name += ' (' + e.message + ')' } (r ? ok : bad).push(name) };
    T(`${NOISE.length} lines of chat noise propose 0 lessons`, () => said(NOISE.map(J).join('\n')).length === 0);
    const twice = said([J('doesnt look great make the characters bigger'), J('the characters are too small, make them bigger please')].join('\n'));
    T('the same correction said twice in other words is 1 lesson', () => twice.length === 1);
    const real = said([J('no, slower. the cuts are too fast in the hook'), J('use the Fish voice, not Kokoro'), J('dont use seedance'), J('too chubby, she must look fit')].join('\n'));
    T('real corrections still come through (4 of 4)', () => real.length === 4);
    let n = 0; try { const B = await import('./brain-store.js'); n = B.sqliteOk() ? 1 : 0 } catch { }
    if (n) {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ody-harvest-')); process.env.ODYSSEUS_BRAIN = tmp;
      const B = await import('./brain-store.js?t=' + Date.now()), d = await B.open();
      const id = B.failLesson(d, { stage: 'edit', who: 'watchdog', what: 'the hook lands two frames late at 0:01', project: 'fixture' });
      T('a send-back proposes 1 lesson with what happened, the cause and a proposed rule', () => id && /sent back by the watchdog: the hook lands.*Cause:.*Proposed rule:/.test(d.prepare('SELECT text FROM lessons WHERE id = ?').get(id).text));
      T('the same send-back again proposes nothing new', () => B.failLesson(d, { stage: 'edit', who: 'watchdog', what: 'the hook lands two frames late at 0:01' }) === null);
      B.propose(d, 'The maker said: "make the characters bigger"', 'fixture'); d.prepare("UPDATE lessons SET status = 'rejected' WHERE text LIKE '%characters bigger%'").run();
      T('a rejected lesson is never proposed again, in any words', () => B.propose(d, 'The maker said: "characters are too small, bigger"', 'fixture') === null);
      T('a second send-back with another complaint is its own lesson', () => !!B.failLesson(d, { stage: 'sound', who: 'maker', what: 'the music drowns the voice' }));
      T('results lessons for different picks are both kept', () => !!B.propose(d, 'Keep the style "inked": videos with it beat the channel usual.', 'results') && !!B.propose(d, 'Keep the voice "Fish": videos with it beat the channel usual.', 'results'));
      B.propose(d, 'The maker said: "use seedance for the clips"', 'fixture'); d.prepare("UPDATE lessons SET status = 'rejected' WHERE text LIKE '%use seedance for%'").run();
      T('the opposite of a rejected lesson is still proposed ("dont" is kept)', () => !!B.propose(d, 'The maker said: "dont use seedance for the clips"', 'fixture'));
      T('only proposed: nothing becomes a rule on its own', () => B.lessons(d).length === 0);
    } else bad.push('brain parts not checked: needs Node 22.5 (node:sqlite)');
    console.log([...ok.map(x => 'ok   ' + x), ...bad.map(x => 'FAIL ' + x)].join('\n'));
    console.log(bad.length ? `harvest self-test: ${bad.length} failed` : 'harvest self-test: ok'); process.exit(bad.length ? 1 : 0);
  }
  if (a[0] === '--hook') {
    // never stops the chat: any fault is swallowed and the exit is 0
    try {
      if (String(process.env.ODYSSEUS_HARVEST || '').toLowerCase() !== 'off') {
        const inp = JSON.parse(fs.readFileSync(0, 'utf8')), f = inp.transcript_path;
        if (f && fs.existsSync(f)) {
          const sf = path.join(BRAIN, 'harvest.json'); let st = {}; try { st = JSON.parse(fs.readFileSync(sf, 'utf8')) } catch {}
          const seen = st[f] || { at: 0, ody: false }, size = fs.statSync(f).size;
          if (size > seen.at) {
            // the place is saved first, so a failure never makes the next run read the whole log again
            const save = ody => { st[f] = { at: size, ody }; fs.mkdirSync(BRAIN, { recursive: true }); fs.writeFileSync(sf, JSON.stringify(st)) };
            const MAX = +process.env.ODYSSEUS_HARVEST_MAX || 4e6, fd = fs.openSync(f, 'r');
            try {
              // did this chat touch Odysseus? read in 1 MB pieces, never the whole log as one string
              let ody = seen.ody; for (let p = seen.at, b = Buffer.alloc(1 << 20); !ody && p < size; p += b.length - 256) { const n = fs.readSync(fd, b, 0, b.length, p); ody = ODY.test(b.toString('utf8', 0, n)); if (n < b.length) break }
              save(ody);
              if (ody) { const from = Math.max(seen.at, size - MAX), buf = Buffer.alloc(size - from); fs.readSync(fd, buf, 0, buf.length, from); await propose(said(buf.toString('utf8')), 'harvest ' + path.basename(f)) } // only the newest MAX bytes
            } finally { fs.closeSync(fd) }
          }
        }
      }
    } catch {}
    process.exit(0);
  }
  try {
    const f = a.find(x => !x.startsWith('--')); if (!f || !fs.existsSync(f)) throw Error('node scripts/harvest.mjs <session.jsonl> [--propose]  |  --hook');
    const list = said(fs.readFileSync(f, 'utf8'));
    console.log(list.length ? `${list.length} correction(s) or decision(s):\n${list.map(t => '  - ' + t).join('\n')}` : 'Nothing that reads as a correction or a decision.');
    if (a.includes('--propose')) { const n = await propose(list, 'harvest ' + path.basename(f)); console.log(`${n} proposed as new lessons (the rest were already in the brain). The maker approves or drops each: node scripts/brain.mjs status`) }
  } catch (e) { console.error(String(e?.message || e).replace(/\.$/, '')); process.exit(1) }
}
