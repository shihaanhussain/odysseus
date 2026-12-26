// Recording from Studio's Talk page: the teleprompter of prompter.mjs, its takes saved in the project with their flubs. Nothing leaves this computer.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { buildPage, takeName } from './prompter.mjs';
import { change, read, studio } from './studio-store.mjs';
import { scriptLines } from './talkcut.mjs';
import { ownFile } from './talkcut-store.mjs';

const LIMIT = 8e9;
function takesDir(root) {
  const real = fs.realpathSync(root), dir = path.join(real, 'takes'); fs.mkdirSync(dir, { recursive: true });
  if (fs.realpathSync(dir) !== dir) throw Error('Linked takes folder refused.'); return dir;
}
const lines = root => scriptLines(ownFile(root, 'script.txt')), list = root => path.join(root, 'takes', 'takes.json');
export function prompterPage(root, key) {
  const L = lines(root), had = {}; if (!L.length) throw Error('The script has no lines to say.'); // the same lines and numbers the proposal uses
  for (const l of read(list(root), {}).lines || []) had[l.n] = l.takes;
  return buildPage(L.map(l => [{ kind: 'say', text: l.text, n: l.n }]), { title: 'script.txt', save: key, had });
}
function note(root, fn) {
  return change(path.join(takesDir(root), 'takes.json'), { script: 'script.txt' }, j => { j.lines ||= []; for (const l of lines(root)) if (!j.lines.some(x => x.n === l.n)) j.lines.push({ ...l, takes: [] }); fn(j); return true });
}
export async function saveTake(root, req) {
  const url = new URL(req.url, 'http://local'), n = Number(url.searchParams.get('line')), ext = url.searchParams.get('ext'), flubs = (url.searchParams.get('flubs') || '').split(',').filter(Boolean).map(Number);
  if (!lines(root).some(l => l.n === n) || !['webm', 'mp4'].includes(ext) || flubs.length > 1000 || !flubs.every(f => f >= 0 && f <= 86400) || !/^(video|audio)\//i.test(req.headers['content-type'] || '')) throw Error('That is not a take of a line in this script.');
  const dir = takesDir(root), hold = path.join(studio(root), 'talk'); fs.mkdirSync(hold, { recursive: true }); const raw = path.join(hold, randomUUID() + '.' + ext), whole = path.join(hold, randomUUID() + '.' + ext); let size = 0;
  try {
    await pipeline(req, new Transform({ transform(c, _, next) { next((size += c.length) > LIMIT ? Error('The take is too large.') : null, c) } }), fs.createWriteStream(raw, { flags: 'wx', mode: 0o600 })); if (!size) throw Error('The take is empty.');
    // A browser writes no length and no index into its recording. The same picture and sound, wrapped again, can be searched.
    const r = spawnSync(process.env.ODYSSEUS_FFMPEG || 'ffmpeg', ['-v', 'error', '-y', '-i', raw, '-c', 'copy', whole], { encoding: 'utf8' }), from = r.status === 0 && fs.statSync(whole, { throwIfNoEntry: false })?.size ? whole : raw;
    for (let k = 1; ; k++) { const file = takeName(n, k, ext); if (['webm', 'mp4'].some(e => fs.existsSync(path.join(dir, takeName(n, k, e))))) continue; fs.copyFileSync(from, path.join(dir, file), fs.constants.COPYFILE_EXCL); note(root, j => j.lines.find(l => l.n === n).takes.push({ file, keep: false, flubs })); return { file } }
  } finally { fs.rmSync(raw, { force: true }); fs.rmSync(whole, { force: true }) }
}
export function keepTake(root, { file, keep }) {
  note(root, j => { const t = j.lines.flatMap(l => l.takes || []).find(t => t.file === file); if (!t || typeof keep !== 'boolean') throw Error('That take is not in the list.'); t.keep = keep }); return { file, keep };
}
