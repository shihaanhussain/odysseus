#!/usr/bin/env node
// The trigger test: does the skill's description make Claude open Odysseus when it should, and leave it shut when it should not?
// Each request in evals/triggers.json goes to a fresh headless Claude Code chat (claude -p) in a throwaway folder whose only project skill
// is a stand-in Odysseus with the real name and description (its body says stop, so no work is done). The maker's own skills stay installed,
// so near misses compete with them as they would for real. Uses the maker's Claude plan: about one short chat per request per run.
//   node tools/triggers.mjs [--runs 3] [--only yes|no] [--save]    --save writes evals/results/triggers-<version>.json
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), skill = path.join(root, 'plugin', 'skills', 'odysseus');
const argv = process.argv.slice(2), o = {}; for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
const runs = +(o.runs || 1), T = JSON.parse(fs.readFileSync(path.join(root, 'evals', 'triggers.json'), 'utf8'));
const version = fs.readFileSync(path.join(skill, 'VERSION'), 'utf8').trim();

// the stand-in: the real frontmatter, a body that does nothing
const front = fs.readFileSync(path.join(skill, 'SKILL.md'), 'utf8').match(/^---\n[\s\S]*?\n---\n/)[0];
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'odytrig-')), sk = path.join(work, '.claude', 'skills', 'odysseus');
fs.mkdirSync(sk, { recursive: true });
fs.writeFileSync(path.join(sk, 'SKILL.md'), front + '\n# Trigger test\n\nThis is a trigger test. Do nothing else: reply with the single word OPENED.\n');

// one chat: opened = it called the Skill tool for odysseus before its first answer
function ask(q) {
  return new Promise(res => {
    const p = spawn('claude', ['-p', q, '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--disallowedTools', 'Bash', 'Write', 'Edit', 'PowerShell', 'WebFetch', 'WebSearch', 'Agent'], { cwd: work, shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
    let buf = '', seen = 0, done = false;
    const end = v => { if (done) return; done = true; try { p.kill(); } catch {} res(v); };
    const timer = setTimeout(() => end({ opened: false, why: 'timed out' }), 180000);
    p.stdout.on('data', d => {
      buf += d; let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1); let m; try { m = JSON.parse(line); } catch { continue; }
        if (m.type === 'assistant') for (const c of m.message.content || []) {
          if (c.type === 'tool_use' && c.name === 'Skill') { const n = String(c.input?.skill || c.input?.command || ''); if (/odysseus/i.test(n)) { clearTimeout(timer); return end({ opened: true }); } clearTimeout(timer); return end({ opened: false, why: 'opened ' + n }); }
          if (c.type === 'text' && c.text.trim()) seen++;
        }
        if (m.type === 'result' || seen >= 2) { clearTimeout(timer); return end({ opened: false, why: m.type === 'result' ? 'answered without it' : 'answered' }); }
      }
    });
    p.on('close', () => { clearTimeout(timer); end({ opened: false, why: 'chat ended' }); });
  });
}

const jobs = [...(o.only !== 'no' ? T.yes.map(q => ({ q, want: true })) : []), ...(o.only !== 'yes' ? T.no.map(q => ({ q, want: false })) : [])].flatMap(j => Array.from({ length: runs }, () => j));
const out = []; let next = 0;
await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, async () => { while (next < jobs.length) { const j = jobs[next++], r = await ask(j.q); out.push({ ...j, ...r }); process.stdout.write(r.opened === j.want ? '.' : 'x'); } }));
// shortcut: Windows may still hold the folder for a moment after a chat is closed; a leftover temp folder is harmless

const by = {}; for (const r of out) (by[r.q] ||= { want: r.want, hits: 0, n: 0 }), by[r.q].n++, by[r.q].hits += r.opened ? 1 : 0;
const yes = Object.entries(by).filter(([, v]) => v.want), no = Object.entries(by).filter(([, v]) => !v.want);
const rate = xs => xs.reduce((s, [, v]) => s + v.hits, 0) / Math.max(1, xs.reduce((s, [, v]) => s + v.n, 0));
const R = { version, date: new Date().toISOString().slice(0, 10), runs, opensWhenItShould: +rate(yes).toFixed(2), opensWhenItShouldNot: +rate(no).toFixed(2), misses: yes.filter(([, v]) => v.hits < v.n).map(([q, v]) => `${q} (${v.hits}/${v.n}; ${[...new Set(out.filter(r => r.q === q && !r.opened).map(r => r.why))].join(', ')})`), falseOpens: no.filter(([, v]) => v.hits).map(([q, v]) => `${q} (${v.hits}/${v.n})`) };
console.log(`\n\nOdysseus ${version} trigger test, ${runs} run${runs > 1 ? 's' : ''} each:\n  opens when it should:      ${Math.round(R.opensWhenItShould * 100)}% of ${yes.length} requests\n  opens when it should not:  ${Math.round(R.opensWhenItShouldNot * 100)}% of ${no.length} near misses`);
if (R.misses.length) console.log('Did not open for:\n' + R.misses.map(x => '  - ' + x).join('\n'));
if (R.falseOpens.length) console.log('Opened by mistake for:\n' + R.falseOpens.map(x => '  - ' + x).join('\n'));
if (runs < 3) console.log('One run per request is a rough read; use --runs 3 before changing the description.');
if (o.save) { const f = path.join(root, 'evals', 'results', `triggers-${version}.json`); fs.writeFileSync(f, JSON.stringify(R, null, 2) + '\n'); console.log('Saved ' + path.relative(root, f)); }
try { fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }); } catch {}
