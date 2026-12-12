#!/usr/bin/env node
// Character lock for local models: a LoRA trained on a character's approved pictures, so a recurring face stays one face in every
// local still and clip (guides/local-ai.md, "Character LoRA"). Nothing is installed or trained without the maker's yes.
//   node scripts/lora.mjs dataset <project> <cast id> [--trigger word] [--from folder] [--real yes]
//        pictures from cast/<id>-*/ (and --from): exact repeats and blurred or flat pictures dropped, 15 to 40 kept, one caption each
//        starting with the trigger word, in <project>/lora/<id>/dataset/. A real person (--real yes, or a cast sheet that says so)
//        needs a consent row under People and voices in <project>/rights.md first.
//   node scripts/lora.mjs config <project> <cast id> --base flux-schnell|wan22|zimage [--vram 16]
//        an ai-toolkit config sized to the card (rank, steps, resolution), in <project>/lora/<id>/config.yaml
//   node scripts/lora.mjs train <project> <cast id> --toolkit <ai-toolkit folder> [--go yes]
//        prints the training command; runs it only with --go yes (the maker's yes) and an installed ai-toolkit
//   node scripts/lora.mjs check <project> <cast id> --ref <reference face> --stills <folder of test stills>
//        test stills made with the LoRA, through the face gate (face.mjs); fails when the face drifts
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PIC = /\.(png|jpe?g|webp)$/i, MIN = 15, MAX = 40, BLUR = 12;
const opts = list => { const o = { _: [] }; for (let i = 0; i < list.length; i++) { const k = list[i]; if (!k.startsWith('--')) { o._.push(k); continue } const v = list[++i]; if (v === undefined) throw Error(`${k} needs a value after it`); o[k.slice(2)] = v } return o };

export function castFolder(project, id) {
  const dir = path.join(project, 'cast'); let e = []; try { e = fs.readdirSync(dir, { withFileTypes: true }) } catch { }
  const d = e.find(x => x.isDirectory() && (x.name === id || x.name.startsWith(id + '-')));
  if (!d) throw Error(`No picture folder for ${id} in ${dir} (node scripts/cast.mjs new makes one)`);
  const sheet = path.join(dir, d.name + '.md');
  return { pics: path.join(dir, d.name), sheet: fs.existsSync(sheet) ? sheet : null, name: d.name.replace(id + '-', '').replace(/-/g, ' ') };
}
// how blurred a picture is (ffmpeg blurdetect; 5 is sharp, 25 is soft); null when the picture has no detail at all
export function blur(file) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-vf', 'blurdetect', '-f', 'null', '-'], { encoding: 'utf8' });
  if (r.error) return undefined; // no ffmpeg: blur is not checked
  const m = /blur mean:\s*([\d.]+|nan)/.exec(r.stderr || ''); return !m || m[1] === 'nan' ? null : Number(m[1]);
}
// the rights sheet's table rows, as trimmed cells (guides/rights.md)
export function rightsRows(project) {
  const f = path.join(project, 'rights.md'); if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, 'utf8').split(/\r?\n/).filter(l => l.trim().startsWith('|') && !/^\|[\s|:-]+\|?$/.test(l.trim())).map(l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
}
// any word saying no makes the whole row a no: a gate fails safe
export const SAYS_NO = /\b(no|not|none|never|un\w+|refused|declined|denied|pending|withdrawn|revoked|expired|without|awaiting|tbc|tbd)\b/i;
// a real person's yes: a row whose name cell is exactly them, one cell that starts with a yes, and no word saying no
export function consented(project, name) {
  const n = String(name || '').trim().toLowerCase(); if (!n) return false;
  return rightsRows(project).some(c => c.some(x => x.toLowerCase() === n) && c.some(x => /^(yes|signed|written|email|release)\b/i.test(x)) && !c.some(x => SAYS_NO.test(x)));
}

function dataset(o) {
  const [, project, id] = o._; if (!project || !id) throw Error('node scripts/lora.mjs dataset <project> <cast id> [--trigger word]');
  const c = castFolder(project, id), trigger = o.trigger || ('ody' + id.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const real = o.real === 'yes' || (c.sheet && /real person|likeness of|the maker (themself|themselves)|based on a real/i.test(fs.readFileSync(c.sheet, 'utf8')));
  if (real && !consented(project, c.name)) throw Error(`${c.name} is a real person: a LoRA of a face needs their yes. Add a row for ${c.name} under People and voices in ${path.join(project, 'rights.md')} with the consent (yes, signed, written or email), then run this again`);
  const files = [c.pics, o.from].filter(Boolean).flatMap(d => fs.readdirSync(d).filter(f => PIC.test(f)).map(f => path.join(d, f)));
  const seen = new Set(), keep = [], dropped = [];
  for (const f of files) {
    const h = crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex');
    if (seen.has(h)) { dropped.push(`${path.basename(f)} (a repeat)`); continue } seen.add(h);
    const b = blur(f); if (b === null || b > BLUR) { dropped.push(`${path.basename(f)} (${b === null ? 'no detail' : 'blurred'})`); continue }
    keep.push(f);
  }
  if (keep.length < MIN) throw Error(`Only ${keep.length} usable pictures of ${c.name}${dropped.length ? ` (${dropped.length} dropped: ${dropped.slice(0, 5).join(', ')})` : ''}; a LoRA needs ${MIN} to ${MAX}. Make more approved stills of ${c.name} from varied angles, expressions and light`);
  const out = path.join(project, 'lora', id, 'dataset'); fs.mkdirSync(out, { recursive: true });
  const kept = keep.slice(0, MAX).map((f, i) => {
    const n = String(i + 1).padStart(2, '0'), ext = path.extname(f).toLowerCase(), view = (path.basename(f).match(/front|three-?quarter|profile|back|expression\w*|full|close|smil\w*|angry|sad/i) || ['picture'])[0].toLowerCase();
    fs.copyFileSync(f, path.join(out, n + ext)); fs.writeFileSync(path.join(out, n + '.txt'), `${trigger}, ${c.name}, ${view}`); return { file: n + ext, from: f, view };
  });
  fs.writeFileSync(path.join(project, 'lora', id, 'dataset.json'), JSON.stringify({ trigger, name: c.name, real: !!real, kept, dropped }, null, 2));
  console.log(`dataset for ${c.name}: ${kept.length} pictures kept, ${dropped.length} dropped, trigger word "${trigger}" (${out})${keep.length > MAX ? `\nOnly the first ${MAX} were used.` : ''}\nNEXT: node scripts/lora.mjs config ${project} ${id} --base flux-schnell --vram <GB>`);
}

// rank, steps and resolution by graphics memory: small cards train smaller and shorter, at a lower resolution
export function sizing(vram) { return vram >= 24 ? { rank: 32, steps: 2500, res: 1024, lowvram: false } : vram >= 16 ? { rank: 16, steps: 2000, res: 768, lowvram: false } : vram >= 12 ? { rank: 16, steps: 1800, res: 768, lowvram: true } : { rank: 8, steps: 1500, res: 512, lowvram: true } }
const BASES = {
  'flux-schnell': { model: 'black-forest-labs/FLUX.1-schnell', extra: '        is_flux: true\n        assistant_lora_path: "ostris/FLUX.1-schnell-training-adapter"\n', licence: 'Apache-2.0', tried: 'ai-toolkit example config' },
  wan22: { model: 'Wan-AI/Wan2.2-TI2V-5B-Diffusers', extra: '        arch: "wan22_5b"\n', licence: 'Apache-2.0', tried: 'untried: check against ai-toolkit\'s own Wan 2.2 example before training' },
  zimage: { model: 'Tongyi-MAI/Z-Image-Turbo', extra: '        arch: "zimage"\n', licence: 'Apache-2.0', tried: 'untried: check against ai-toolkit\'s own Z-Image example before training' },
};
function config(o) {
  const [, project, id] = o._, b = BASES[o.base]; if (!project || !id || !b) throw Error(`node scripts/lora.mjs config <project> <cast id> --base ${Object.keys(BASES).join('|')} [--vram 16]`);
  const ds = path.join(project, 'lora', id, 'dataset.json'); if (!fs.existsSync(ds)) throw Error(`No dataset for ${id} yet: node scripts/lora.mjs dataset ${project} ${id}`);
  const d = JSON.parse(fs.readFileSync(ds, 'utf8')), z = sizing(Number(o.vram || 8)), name = `${id}-${o.base}`.toLowerCase();
  const y = `# ai-toolkit config for ${d.name} on ${o.base} (${b.licence}); ${b.tried}. Rank ${z.rank}, ${z.steps} steps, ${z.res} px for a ${o.vram || 8} GB card.
job: extension
config:
  name: "${name}"
  process:
    - type: "sd_trainer"
      training_folder: "${path.resolve(project, 'lora', id, 'output').replace(/\\/g, '/')}"
      device: "cuda:0"
      trigger_word: "${d.trigger}"
      network:
        type: "lora"
        linear: ${z.rank}
        linear_alpha: ${z.rank}
      save:
        dtype: "float16"
        save_every: 500
        max_step_saves_to_keep: 4
      datasets:
        - folder_path: "${path.resolve(project, 'lora', id, 'dataset').replace(/\\/g, '/')}"
          caption_ext: "txt"
          resolution: [${z.res}]
      train:
        batch_size: 1
        steps: ${z.steps}
        gradient_checkpointing: true
        lr: 0.0001
        optimizer: "adamw8bit"
      model:
        name_or_path: "${b.model}"
${b.extra}        quantize: true
        low_vram: ${z.lowvram}
      sample:
        sample_every: 500
        prompts: ["${d.trigger}, ${d.name}, front, plain light", "${d.trigger}, ${d.name}, profile, outdoors"]
`;
  const f = path.join(project, 'lora', id, 'config.yaml'); fs.writeFileSync(f, y);
  console.log(`config written: ${f} (rank ${z.rank}, ${z.steps} steps, ${z.res} px)\nNEXT: node scripts/lora.mjs train ${project} ${id} --toolkit <ai-toolkit folder>  (prints the command; --go yes runs it after the maker's yes)`);
}
function train(o) {
  const [, project, id] = o._, cfg = path.resolve(project || '', 'lora', id || '', 'config.yaml'); if (!project || !id || !fs.existsSync(cfg)) throw Error(`No config yet: node scripts/lora.mjs config ${project || '<project>'} ${id || '<id>'} --base flux-schnell`);
  const run = o.toolkit && path.join(o.toolkit, 'run.py');
  const py = o.py || process.env.ODYSSEUS_PY || 'python', cmd = `${py} "${run || '<ai-toolkit>/run.py'}" "${cfg}"`;
  if (!run || !fs.existsSync(run)) return console.log(`ai-toolkit is not installed${o.toolkit ? ' at ' + o.toolkit : ''}. Its official page is github.com/ostris/ai-toolkit (MIT); install it only after the maker's yes, in its own folder.\nThen: ${cmd}`);
  if (o.go !== 'yes') return console.log(`Ready to train (about an hour on 16 GB, longer on smaller cards). Ask the maker, then run with --go yes:\n${cmd}`);
  const r = spawnSync(py, [run, cfg], { stdio: 'inherit' }); if (r.status) throw Error(`training stopped (code ${r.status}); lower --vram in config, or free graphics memory, then run it again`);
  console.log(`trained: the LoRA is in ${path.join(project, 'lora', id, 'output')}. Copy it to ComfyUI's models/loras, then: node scripts/lora.mjs check ${project} ${id} --ref <face> --stills <test stills>`);
}
function check(o) {
  const [, project, id] = o._; if (!project || !id || !o.ref || !o.stills) throw Error('node scripts/lora.mjs check <project> <cast id> --ref <reference face> --stills <folder of test stills>');
  const face = process.env.ODYSSEUS_FACE_SCRIPT || fileURLToPath(new URL('./face.mjs', import.meta.url));
  const r = spawnSync(process.execPath, [face, o.ref, o.stills, ...(o.min ? ['--min', o.min] : [])], { stdio: 'inherit' });
  if (r.status === 1) throw Error('The face check could not run (its model is not installed; face.mjs printed how)');
  if (r.status) throw Error(`The LoRA does not hold ${id}'s face: train longer, add pictures where the face drifted, or lower the LoRA strength`);
  console.log(`LoRA holds ${id}'s face in every test still. Use it in every local shot of ${id}.`);
}

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  try {
    const o = opts(process.argv.slice(2)), c = o._[0];
    if (c === 'dataset') dataset(o); else if (c === 'config') config(o); else if (c === 'train') train(o); else if (c === 'check') check(o);
    else throw Error('Use dataset, config, train or check (node scripts/lora.mjs dataset <project> <cast id>)');
  } catch (e) { if (e?.code) throw e; throw Error(String(e?.message || e).trim().replace(/\.$/, '')) }
}
