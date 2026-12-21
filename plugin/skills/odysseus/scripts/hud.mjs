#!/usr/bin/env node
// The status line: one line under the chat with where the open project stands. Reads files only, runs in milliseconds.
//   Claude Code runs it as its statusLine command (it passes {cwd, model} on stdin):
//   Odysseus | lantern film | stage look | render 180/720 | 151k tokens | cache warm to 14:32
//   node scripts/hud.mjs setup     prints the lines to add to the maker's Claude Code settings; changes nothing (a settings change
//                                  is the maker's, made with their yes: guides/permissions.md)
// The project: the nearest project.json in the folder Claude works in or above it. The stage: the one a chat is working on,
// else the first not done. Render progress: watch.mjs's last report in the brain, while it is under two minutes old.
// Built from: jarrodwatts/claude-hud (MIT): the session's state in the status line instead of in the chat.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ORDER = 'purpose idea research plan finance rights crew script board look locations camera schedule light make edit sound finish screen package deliver publish promote measure money archive'.split(' ');
// only an Odysseus project counts: other tools (Nx, for one) also keep a project.json
const ours = f => { try { const p = JSON.parse(fs.readFileSync(f, 'utf8')); return !!p && typeof p === 'object' && !('targets' in p) && ('done' in p || 'answers' in p || 'shape' in p) } catch { return false } };
export function find(dir) { let d = path.resolve(dir || '.'); for (let i = 0; i < 6; i++) { const f = path.join(d, 'project.json'); if (fs.existsSync(f) && ours(f)) return d; const up = path.dirname(d); if (up === d) break; d = up } return null }
export function where(d) {
  const p = JSON.parse(fs.readFileSync(path.join(d, 'project.json'), 'utf8')), done = { ...(p.done || {}), ...(p.approved || {}) };
  const road = Array.isArray(p.road) && p.road.length ? p.road : ORDER;
  const stage = p.working?.stage && !/^watchdog/.test(p.working.stage) ? p.working.stage : road.find(k => !done[k]) || 'done';
  const tokens = Object.values(p.tokens || {}).reduce((n, s) => n + (s.fresh || 0), 0);
  return { title: p.title || path.basename(d), stage, tokens };
}
// the prompt cache: warm for 5 minutes after the last reply (an hour when the log shows the long cache). A reply after that
// sends the whole chat again at the full price, so the line says until when it is warm. Reads only the end of the chat's log.
export function cacheNote(transcript, now = Date.now()) {
  try {
    const fd = fs.openSync(transcript, 'r'), size = fs.fstatSync(fd).size, n = Math.min(size, 400000), buf = Buffer.alloc(n); fs.readSync(fd, buf, 0, n, size - n); fs.closeSync(fd);
    const rows = buf.toString('utf8').split('\n').filter(l => l.includes('"usage"')); let at = 0, hour = false;
    for (const l of rows) { let j; try { j = JSON.parse(l) } catch { continue } if (j.type !== 'assistant' || !j.message?.usage) continue; const t = Date.parse(j.timestamp || ''); if (t) at = t; if (j.message.usage.cache_creation?.ephemeral_1h_input_tokens > 0) hour = true }
    if (!at) return '';
    const until = at + (hour ? 60 : 5) * 60000, d = new Date(until), hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    return now < until ? `cache warm to ${hm}` : 'cache cold (the next reply re-sends the chat at full price)';
  } catch { return '' }
}
const k = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n);
export function line(input) {
  const d = find(input?.cwd || input?.workspace?.current_dir || process.cwd()); if (!d) return 'Odysseus';
  const w = where(d), parts = ['Odysseus', w.title, 'stage ' + w.stage];
  try { const g = JSON.parse(fs.readFileSync(path.join(process.env.ODYSSEUS_BRAIN || path.join(os.homedir(), '.odysseus'), 'progress.json'), 'utf8')); if (Date.now() - g.at < 120000) parts.push(`render ${g.files}${g.done ? '/' + g.done : ' files'}`) } catch {}
  if (w.tokens) parts.push(k(w.tokens) + ' tokens');
  { const c = input?.transcript_path ? cacheNote(input.transcript_path) : ''; if (c) parts.push(c) }
  return parts.join(' | ');
}

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  if (process.argv[2] === 'setup') {
    const me = fileURLToPath(import.meta.url).replace(/\\/g, '/');
    console.log(`To show Odysseus's line under the chat, add this to your Claude Code settings (~/.claude/settings.json), only if you say yes:\n\n  "statusLine": { "type": "command", "command": "node \\"${me}\\"" }\n\nNothing was changed. Remove the line to turn it off.`);
    process.exit(0);
  }
  let input = {}; try { input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}') } catch {}
  try { console.log(line(input)) } catch { console.log('Odysseus') }
}
