// Tests only (not shipped in the plugin): writes what a host writes when the maker types, so the F8 gates can be tested end to end.
// Give the reader and writer the same disposable account, without a production override.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'ody-profile-')), tag = `ody-selftest-${process.pid}-${crypto.randomBytes(3).toString('hex')}`;
export const dirs = { claude: path.join(home, '.claude', 'projects', tag), codex: path.join(home, '.codex', 'sessions', tag) };
export function fixtureSkill(source, dest = path.join(home, 'odysseus')) {
  fs.cpSync(source, dest, { recursive: true, errorOnExist: true, force: false });
  const reader = path.join(dest, 'scripts', 'makersaid.mjs'), code = fs.readFileSync(reader, 'utf8');
  const account = "import os from 'node:os';";
  if (!code.includes(account)) throw Error('Cannot isolate the approval reader');
  fs.writeFileSync(reader, code.replace(account, () => "import actualOS from 'node:os'; const os = { ...actualOS, userInfo: () => ({ homedir: " + JSON.stringify(home) + " }) };"));
  return dest;
}
const line = o => JSON.stringify({ parentUuid: null, ...o }) + '\n';
// a turn the maker typed and the host's answer to it; origin 'peer' or 'task_notification' for text that is not the maker's;
// project: the chat belongs to another folder (the host's own folder name for it)
export function say(text, { origin = 'human', answered = true, sessionId, project } = {}) {
  const dir = project ? path.join(path.dirname(dirs.claude), project) : dirs.claude; fs.mkdirSync(dir, { recursive: true });
  const sid = sessionId || crypto.randomUUID(), u = crypto.randomUUID(), t = new Date().toISOString(), f = path.join(dir, sid + '.jsonl');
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
process.on('exit', () => fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 }));
