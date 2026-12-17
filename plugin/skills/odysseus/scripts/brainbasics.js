// The maker's own brain, as notes a person can open (Obsidian-style markdown in ~/.odysseus/notes). Every install starts with a
// small blank seed: nothing personal ships in the repo, and nothing leaves the machine. Read first on every job (the light brief
// costs a few dozen lines, far less than re-asking the maker or redoing a stage); learns from each finished project.
//   brain.mjs init                           the seed notes, if they are not there yet (also made on the first open)
//   brain.mjs brief [--light | --heavy] [words]   read first: light = the rules and the newest notes (at most 40 lines);
//                                            heavy = the same plus the full recall (memory, Megamind) for a big or new job
//   brain.mjs learn <project>                what this project taught: its picks (taste), stages that passed first time (worked),
//                                            every send-back (didn't work)
import fs from 'fs';
import path from 'path';

export const NOTES = ['taste', 'voices', 'channels', 'worked', 'didnt'];
const HEAD = {
  taste: 'What the maker likes and dislikes: looks, pace, styles. One line each, newest last.',
  voices: 'Voices the maker picked or turned down, and the tool each came from.',
  channels: 'Each channel or client: who it is for, its format, what it must never do.',
  worked: 'What worked: stages that passed first time, picks that did well.',
  didnt: 'What did not work: every send-back, and why.',
};
export const LIGHT_MAX = 40;
const notesDir = brain => path.join(brain, 'notes');
export function seed(brain) {
  const dir = notesDir(brain), made = []; fs.mkdirSync(dir, { recursive: true });
  for (const n of NOTES) { const f = path.join(dir, n + '.md'); if (!fs.existsSync(f)) { fs.writeFileSync(f, `# ${n === 'didnt' ? "Didn't work" : n[0].toUpperCase() + n.slice(1)}\n\n${HEAD[n]}\n\n`); made.push(f) } }
  return made;
}
const bullets = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(l => /^- /.test(l)) : [];
export function add(brain, note, line) {
  seed(brain); const f = path.join(notesDir(brain), note + '.md'), l = '- ' + String(line).replace(/\s+/g, ' ').trim();
  if (bullets(f).includes(l)) return false; fs.appendFileSync(f, l + '\n'); return true;
}
// the light brief: rules with checks first (they bind), then the newest lines of each note; never over LIGHT_MAX lines
export function brief(d, brain, { heavy = false, recall = '' } = {}) {
  seed(brain);
  let rules = []; try { rules = d.prepare("SELECT id, text, check_cmd FROM lessons WHERE status = 'approved' ORDER BY at DESC").all() } catch { rules = d.prepare("SELECT id, text FROM lessons WHERE status = 'approved' ORDER BY at DESC").all() }
  const L = ['# The maker\'s brain (read this first)', ''];
  if (rules.length) L.push('Rules:', ...rules.slice(0, 10).map(r => `- ${r.text.slice(0, 160)}`));
  for (const n of NOTES) { const b = bullets(path.join(notesDir(brain), n + '.md')).slice(-4); if (b.length) L.push(`${n === 'didnt' ? "Didn't work" : n[0].toUpperCase() + n.slice(1)}:`, ...b.map(x => x.slice(0, 160))) }
  if (L.length === 2) L.push('Nothing learned yet: this brain is new. Ask the maker, and it fills in as projects finish.');
  const light = L.slice(0, LIGHT_MAX);
  return heavy && recall ? [...light, '', '## Full recall (heavy mode)', recall] : light;
}
// what a finished (or sent back) project teaches: picks -> taste, voices, channels; first-time passes -> worked; send-backs -> didnt
export function learn(brain, folder) {
  const p = JSON.parse(fs.readFileSync(path.join(folder, 'project.json'), 'utf8')), name = p.title || path.basename(path.resolve(folder)), n = { taste: 0, voices: 0, channels: 0, worked: 0, didnt: 0 };
  const put = (note, line) => { if (add(brain, note, line)) n[note]++ };
  for (const [k, v] of Object.entries(p.picks || {})) { if (!v) continue; put(/voice/i.test(k) ? 'voices' : 'taste', `${k}: ${v} (${name})`) }
  if (p.channel || p.for) put('channels', `${p.channel || p.for}: ${p.shape || ''} ${p.seconds ? 'about ' + p.seconds + ' s' : ''}`.replace(/\s+/g, ' ').trim());
  const back = p.sentBack || [], backK = new Set(back.map(x => x.k));
  for (const x of back) put('didnt', `${x.k} sent back by the ${x.by}: ${x.why.slice(0, 140)} (${name})`);
  const passed = Object.keys(p.approved || {}).filter(k => !backK.has(k));
  if (passed.length) put('worked', `passed first time: ${passed.join(', ')} (${name})`);
  return n;
}
