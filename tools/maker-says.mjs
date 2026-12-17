// Tests only (not shipped in the plugin): writes what a host writes when the maker types, so the F8 gates can be tested end to end.
// The lines go in a throwaway folder of the account's real transcript folders (~/.claude/projects/ody-selftest-*, ~/.codex/sessions/
// ody-selftest-*), because the gates read nothing else, and the folder is removed when the test process exits.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
const home = os.userInfo().homedir, tag = `ody-selftest-${process.pid}-${crypto.randomBytes(3).toString('hex')}`;
export const dirs = { claude: path.join(home, '.claude', 'projects', tag), codex: path.join(home, '.codex', 'sessions', tag) };
const line = o => JSON.stringify({ parentUuid: null, ...o }) + '\n';
// a turn the maker typed and the host's answer to it; origin 'peer' or 'task_notification' for text that is not the maker's
export function say(text, { origin = 'human', answered = true, sessionId } = {}) {
  fs.mkdirSync(dirs.claude, { recursive: true });
  const sid = sessionId || crypto.randomUUID(), u = crypto.randomUUID(), t = new Date().toISOString(), f = path.join(dirs.claude, sid + '.jsonl');
  fs.appendFileSync(f, line({ type: 'user', message: { role: 'user', content: text }, uuid: u, timestamp: t, turnOrigin: origin, userType: 'external', sessionId: sid })
    + (answered ? line({ parentUuid: u, type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'On it.' }] }, uuid: crypto.randomUUID(), timestamp: t, sessionId: sid }) : ''));
  return { sid, file: f };
}
// what a critic's host keeps when the model writes its review: claude -p's transcript, or codex exec's rollout
export function criticSaid(tool, review) {
  const sid = crypto.randomUUID(), t = new Date().toISOString();
  if (tool === 'claude') { fs.mkdirSync(dirs.claude, { recursive: true }); fs.writeFileSync(path.join(dirs.claude, sid + '.jsonl'), line({ type: 'user', message: { role: 'user', content: 'the brief' }, uuid: 'u1', timestamp: t, sessionId: sid }) + line({ parentUuid: 'u1', type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: review }] }, uuid: 'a1', timestamp: t, sessionId: sid })); }
  else { fs.mkdirSync(dirs.codex, { recursive: true }); fs.writeFileSync(path.join(dirs.codex, `rollout-${t.slice(0, 19).replace(/:/g, '-')}-${sid}.jsonl`), JSON.stringify({ timestamp: t, type: 'event_msg', payload: { type: 'agent_message', message: review } }) + '\n'); }
  return sid;
}
export const cleanup = () => { for (const d of Object.values(dirs)) fs.rmSync(d, { recursive: true, force: true }); };
process.on('exit', cleanup);
// node tools/maker-says.mjs "<text>" keeps the folder (for a spawned test): the caller removes it with cleanup
if (process.argv[1] && path.resolve(process.argv[1]).endsWith('maker-says.mjs') && process.argv[2]) { process.removeListener('exit', cleanup); console.log(JSON.stringify({ ...say(process.argv[2]), dir: dirs.claude })); }
