// node tools/harness-test.mjs [--offline yes] : copies the skill alone to a folder with a space in its name and makes one of everything, as any assistant would
import { spawnSync } from 'child_process'; import { createRequire } from 'module'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url';
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'any harness ')), skill = path.join(root, 'odysseus'), S = f => path.join(skill, 'scripts', f);
fs.cpSync(new URL('../plugin/skills/odysseus', import.meta.url), skill, { recursive: true });
process.env.ODYSSEUS_BRAIN = path.join(root, 'brain'); // a throwaway brain: the harness never writes to the maker's own
let bad = 0;
const run = (name, want, ...a) => { const q = spawnSync(process.execPath, a, { cwd: root, encoding: 'utf8', timeout: 240000 }), t = q.stdout + q.stderr, ok = q.status === 0 && want.test(t); if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : '\n' + t.slice(-800)) };
const refuse = (name, want, ...a) => { const q = spawnSync(process.execPath, a, { cwd: root, encoding: 'utf8', timeout: 240000 }), t = q.stdout + q.stderr, ok = q.status !== 0 && want.test(t) && !/\n\s+at /.test(t); if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : '\n' + t.slice(-800)) };
{ // the guard hook: before a tool runs, Claude Code asks the maker when Odysseus's rules would be broken (posting, unpriced paid calls, destructive commands)
  const G = path.join(root, 'guard'); fs.mkdirSync(G, { recursive: true });
  const hook = (input, env = {}) => { const q = spawnSync(process.execPath, [S('guard.mjs')], { input: JSON.stringify({ hook_event_name: 'PreToolUse', ...input }), encoding: 'utf8', env: { ...process.env, ...env } }); let o = null; try { o = q.stdout.trim() ? JSON.parse(q.stdout) : null } catch {} return { status: q.status, out: o, raw: q.stdout + q.stderr } };
  const asks = (r, re) => r.status === 0 && r.out?.hookSpecificOutput?.permissionDecision === 'ask' && re.test(r.out.hookSpecificOutput.permissionDecisionReason || '');
  const quiet = r => r.status === 0 && r.out === null;
  const T = (t, f) => { let ok = false; try { ok = !!f() } catch {} if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' ' + t) };
  T('guard: deleting a folder asks first', () => asks(hook({ tool_name: 'Bash', tool_input: { command: 'rm -rf build/frames' } }), /delet/i));
  T('guard: a force push asks first', () => asks(hook({ tool_name: 'Bash', tool_input: { command: 'git push --force origin main' } }), /force/i));
  T('guard: PowerShell Remove-Item -Recurse asks first', () => asks(hook({ tool_name: 'PowerShell', tool_input: { command: 'Remove-Item -Recurse -Force .\\renders' } }), /delet/i));
  T('guard: an ordinary command passes quietly', () => quiet(hook({ tool_name: 'Bash', tool_input: { command: 'ls -la && git status' } })));
  T('guard: "rm" inside a word or a message passes', () => quiet(hook({ tool_name: 'Bash', tool_input: { command: 'git commit -m "confirm the rm -rf note in the guide"' } })) && quiet(hook({ tool_name: 'Bash', tool_input: { command: 'node scripts/form.mjs --term x' } })));
  T('guard: posting to a platform asks first', () => asks(hook({ tool_name: 'mcp__abc__vidiq_social_post_publish', tool_input: { id: 1 } }), /never posts/i));
  T('guard: a paid generation with no price check asks first', () => asks(hook({ tool_name: 'mcp__abc__images_generate', tool_input: { prompt: 'x' } }), /spend\.mjs .*--check/));
  T('guard: a price quote passes quietly', () => quiet(hook({ tool_name: 'mcp__abc__vidiq_generate_video', tool_input: { prompt: 'x', quoteOnly: true } })) && quiet(hook({ tool_name: 'mcp__abc__estimate_video_generation', tool_input: {} })));
  // after a spend check that passed, the paid call goes through for ten minutes
  const pj = path.join(G, 'film'); fs.mkdirSync(pj, { recursive: true }); fs.writeFileSync(path.join(pj, 'project.json'), JSON.stringify({ name: 'film', stage: 'make' }));
  spawnSync(process.execPath, [S('spend.mjs'), pj, '--cap', '1000'], { encoding: 'utf8' });
  const chk = spawnSync(process.execPath, [S('spend.mjs'), pj, '--check', '140'], { encoding: 'utf8' });
  T('guard: after spend.mjs --check passes, the paid call goes through', () => !chk.status && quiet(hook({ tool_name: 'mcp__abc__images_generate', tool_input: { prompt: 'x' } })));
  T('guard: ODYSSEUS_GUARD=off turns it off', () => quiet(hook({ tool_name: 'Bash', tool_input: { command: 'rm -rf build' } }, { ODYSSEUS_GUARD: 'off' })));
  T('guard: a broken hook input never blocks the tool', () => { const q = spawnSync(process.execPath, [S('guard.mjs')], { input: 'not json', encoding: 'utf8' }); return q.status === 0 });
  // the replay: past commands, how many would have asked
  fs.writeFileSync(path.join(G, 'past.txt'), 'git status\nrm -rf node_modules\nnpm test\ngit reset --hard HEAD~1\nls\n');
  run('guard: replay counts what it would have asked about', /5 commands: 2 would ask/, S('guard.mjs'), '--replay', path.join(G, 'past.txt'));
  // the plugin ships the hook
  T('guard: the plugin\'s hooks.json runs guard.mjs before tools', () => { const h = JSON.parse(fs.readFileSync(new URL('../plugin/hooks/hooks.json', import.meta.url), 'utf8')); return (h.hooks.PreToolUse || []).some(e => e.hooks.some(x => /guard\.mjs/.test(x.command))) });
}
fs.rmSync(root,{recursive:true,force:true,maxRetries:5,retryDelay:300});console.log(bad?bad+" failed":"all passed");process.exit(bad?1:0)