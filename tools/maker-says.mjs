// Tests only (not shipped in the plugin): writes what a host writes when the maker types, so the F8 gates can be tested end to end.
// Give the reader and writer the same disposable account, without a production override.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto'; import { pathToFileURL } from 'node:url';
const given = process.env.ODY_TEST_HOME || ''; // a test started by crew-test.mjs writes in its runner's disposable account
const home = given || fs.mkdtempSync(path.join(os.tmpdir(), 'ody-profile-')), tag = `ody-selftest-${process.pid}-${crypto.randomBytes(3).toString('hex')}`;
export const home_ = home, saidFile = path.join(home, '.odysseus', 'maker-said.json');
export const dirs = { claude: path.join(home, '.claude', 'projects', tag), codex: path.join(home, '.codex', 'sessions', tag) };
export function fixtureSkill(source, dest = path.join(home, 'odysseus')) {
  fs.cpSync(source, dest, { recursive: true, errorOnExist: true, force: false });
  const reader = path.join(dest, 'scripts', 'makersaid.mjs'), code = fs.readFileSync(reader, 'utf8');
  const account = /^import (?:os|actualOS) from 'node:os';.*$/m; // a copy already given an account gets this one instead
  if (!account.test(code)) throw Error('Cannot isolate the approval reader');
  fs.writeFileSync(reader, code.replace(account, () => "import actualOS from 'node:os'; const os = { ...actualOS, userInfo: () => ({ homedir: " + JSON.stringify(home) + " }) };"));
  return dest;
}
const line = o => JSON.stringify({ parentUuid: null, ...o }) + '\n';
// a turn the maker typed and the host's answer to it; origin 'peer' or 'task_notification' for text that is not the maker's;
// project: the chat belongs to another folder (the host's own folder name for it); shown: what the assistant put in front of them just before
export function say(text, { origin = 'human', answered = true, sessionId, project, shown = '' } = {}) {
  const dir = project ? path.join(path.dirname(dirs.claude), project) : dirs.claude; fs.mkdirSync(dir, { recursive: true });
  const sid = sessionId || crypto.randomUUID(), u = crypto.randomUUID(), t = new Date().toISOString(), f = path.join(dir, sid + '.jsonl');
  fs.appendFileSync(f, (shown ? line({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: shown }] }, uuid: crypto.randomUUID(), timestamp: t, sessionId: sid }) : '') + line({ type: 'user', message: { role: 'user', content: text }, uuid: u, timestamp: t, turnOrigin: origin, userType: 'external', sessionId: sid })
    + (answered ? line({ parentUuid: u, type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'On it.' }] }, uuid: crypto.randomUUID(), timestamp: t, sessionId: sid }) : ''));
  return { sid, file: f };
}
// one line of a chat as the host writes it: entry is { type, message, ... }. A maker's line is followed by the assistant taking it up, as it is by the
// time any script runs (taken: false leaves it unanswered)
const lastOf = new Map(); let clock = 0;
export function hostLine(sid, entry, { taken = true, at } = {}) {
  fs.mkdirSync(dirs.claude, { recursive: true }); const f = path.join(dirs.claude, sid + '.jsonl'), c = entry.message?.content, tool = Array.isArray(c) && c.some(b => b.type === 'tool_result');
  const put = e => { const uuid = crypto.randomUUID(); clock = Math.max(clock + 1, at || Date.now()); fs.appendFileSync(f, JSON.stringify({ parentUuid: lastOf.get(sid) || null, ...e, uuid, timestamp: new Date(clock).toISOString(), sessionId: sid }) + '\n'); lastOf.set(sid, uuid); };
  put({ ...(entry.type === 'user' && !tool ? { turnOrigin: 'human' } : {}), ...entry }); if (entry.type === 'user' && taken) put({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 'x' + clock, name: 'Bash', input: {} }] } });
  return f;
}
export const newChat = sid => { fs.rmSync(path.join(dirs.claude, sid + '.jsonl'), { force: true }); lastOf.delete(sid); clock = 0; };
// what a critic's host keeps when the model writes its review: claude -p's transcript, or codex exec's rollout
export function criticSaid(tool, review) {
  const sid = crypto.randomUUID(), t = new Date().toISOString();
  if (tool === 'claude') { fs.mkdirSync(dirs.claude, { recursive: true }); fs.writeFileSync(path.join(dirs.claude, sid + '.jsonl'), line({ type: 'user', message: { role: 'user', content: 'the brief' }, uuid: 'u1', timestamp: t, sessionId: sid }) + line({ parentUuid: 'u1', type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: review }] }, uuid: 'a1', timestamp: t, sessionId: sid })); }
  else { fs.mkdirSync(dirs.codex, { recursive: true }); fs.writeFileSync(path.join(dirs.codex, `rollout-${t.slice(0, 19).replace(/:/g, '-')}-${sid}.jsonl`), JSON.stringify({ timestamp: t, type: 'event_msg', payload: { type: 'agent_message', message: review } }) + '\n'); }
  return sid;
}
// the sealed result a watchdog's yes leaves behind (reviews.mjs): scripts is the folder the tested copy runs from
export async function keptYes(scripts, d, k) {
  const R = await import(pathToFileURL(path.join(scripts, 'reviews.mjs')).href), V = R.survey(d), now = Date.now();
  R.keep(d, { stage: k, inputs: R.resultRests(V, k), checks: R.checksFor(k), film: null, files: [], verdict: 'approved', clean: true, refused: [], toName: [], unchecked: [], covers: [], made: now, decided: now });
}
export const cleanup = () => { for (const d of Object.values(dirs)) fs.rmSync(d, { recursive: true, force: true }); };
if (!given) process.on('exit', () => fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 }));
