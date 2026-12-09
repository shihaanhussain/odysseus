// Sound design, planned and measured. The mix (mix.mjs, soundcheck.mjs) makes the sound loud and clean; this makes it TELL the story:
// every action heard, every place heard, big moves layered across the spectrum, one sound palette, music that enters and leaves
// like a trailer, and the voice in its own pocket. See guides/sound.md, "Sound design".
//   node scripts/sounddesign.mjs spot order.json [--palette "gritty bass hits, glitch whooshes"] [--realism emotional:"nature sounds"]
//        [--music-in 0.0] [--music-out 41.5] [--out spots.md]
//       the spotting sheet, from the pins (pins.mjs order): each pin's Sound line, plus a sound for every action in Body and Objects
//       that has none, footsteps at the walk's rhythm, a whoosh that starts before every fast camera move, an ambience change at every
//       new place, a riser into every reveal and the silence after it. Impacts and big moves get three layers (low, mid, high).
//       Writes spots.md (to read) and spots.json (for check).
//   node scripts/sounddesign.mjs check spots.json film.mp4 [--voice voice.wav --music music.wav] [--tol 2]
//       measured against the film:
//         coverage   every planned hit, foley and whoosh is heard within --tol frames (a whoosh may swell 0.2-0.6 s early)   >= 90 %
//         layering   at each impact the low (<150 Hz), mid (150 Hz-2 kHz) and high (>4 kHz) bands rise together, 2 of 3     >= 60 %
//         sameness   one sample repeated unchanged (pitch, length, layers): no group of more than 3                          <= 3
//         silence    each planned silence drops at least 10 dB under what came before
//         pocket     with --voice and --music (the music AS IT SITS IN THE MIX, after its EQ and ducking, not the raw song): the music dips at least 3 dB in 1-4 kHz while the voice speaks (the voice's pocket)
//         ending     the music ends on a tail (reverb or a ring of 0.4 s or more), never a slammed brake
// Exit 2 on any FAIL. Needs ffmpeg.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const argv = process.argv.slice(2), cmd = argv[0];
const opt = k => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : undefined; };
const usage = 'node scripts/sounddesign.mjs spot order.json [--palette "..."] [--realism emotional:"..."] [--music-in s] [--music-out s] | check spots.json film.mp4 [--voice v.wav --music m.wav] [--tol 2]';

// what a word in a pin sounds like
const KIND = [
  [/\b(silence|silent|quiet|nothing|cuts? out|drops? out)\b/i, 'silence'],
  [/\b(riser|swell|rise|build|suck ?back|reverse)\b/i, 'riser'],
  [/\b(whoosh|swish|swoosh|whip|zip)\b/i, 'whoosh'],
  [/\b(footsteps?|steps?|walks?|walking|runs?|running|stomps?)\b/i, 'steps'],
  [/\b(ambien\w*|room tone|hum|wind|rain|traffic|birds|crowd|sea|waves)\b/i, 'ambience'],
  [/\b(hit|hits|thud|impact|slam|slams|crash|bang|punch|falls?|fell|drops?|smash|lands?|boom|explod\w*|kick|knock)\b/i, 'impact'],
  [/\b(cloth|rustle|creak|pour|clink|scrape|click|tap|sets? down|picks? up|opens?|closes?|grab\w*|rip|tear|snap|glass|cup)\b/i, 'foley'],
];
const kindOf = s => (KIND.find(([re]) => re.test(s)) || [null, 'hard'])[1];
const ACTION = /\b(falls?|fell|hits?|drops?|slams?|lands?|crash\w*|punch\w*|kicks?|throws?|breaks?|smash\w*|sets? down|picks? up|opens?|closes?|grabs?|pours?|walks?|runs?|steps?|jumps?|knocks?|explod\w*|tears?|rips?|snaps?)\b/i;
const FAST = /\b(whip|snap|crash zoom|quick zoom|fast (push|zoom|pan|move)|rush|swish)\b/i;
const LAYERS = { impact: 'low thump under 150 Hz + mid body + high crack or click (three quiet layers, never one loud one)', whoosh: 'low air + mid swish + high hiss, swelling into the move', riser: 'a swell or the reversed first beat of the music, cut dead on the reveal' };
const blank = v => !v || /^(filled|none|-|n\/a|\[.*\])$/i.test(String(v).trim());

if (cmd === 'spot') {
  const f = argv[1]; if (!f || !fs.existsSync(f)) { console.log(usage); process.exit(1); }
  const O = JSON.parse(fs.readFileSync(f, 'utf8')), fps = O.fps || 30, spots = [];
  let pan = 0; const add = (t, kind, what, why) => spots.push({ t: +Math.max(0, t).toFixed(3), frame: Math.round(Math.max(0, t) * fps), kind, what, why, layers: LAYERS[kind] || '', pan: ['impact', 'foley', 'whoosh', 'hard'].includes(kind) ? pan : 0, shot: curShot });
  const panOf = p => { const w = ((p.Cast || '').split(';')[0].split('@')[1] || '').toLowerCase(); return /left/.test(w) ? -0.6 : /right/.test(w) ? 0.6 : 0; }; let curShot = null;
  const realism = opt('realism'); let lastPlace = null;
  for (const s of O.shots) {
    curShot = s.id || s.n; pan = 0;
    const place = s.place || s.Place || (s.pins[0] || {}).Background;
    if (!blank(place) && place !== lastPlace) add(lastPlace ? s.a - 0.5 : s.a, 'ambience', `the sound of ${place}, quiet, under the whole shot${lastPlace ? ' (starts 0.5 s before the cut)' : ''}`, lastPlace ? 'a pre-lap: the new place is heard before it is seen' : 'every place has a sound');
    lastPlace = place;
    if (FAST.test(s.move || '')) add(s.a - 0.35, 'whoosh', `into "${s.move}"`, 'a fast camera move: the whoosh starts 0.2-0.6 s before it');
    s.pins.forEach((p, i) => {
      pan = panOf(p);
      const next = s.pins[i + 1], sound = p.Sound;
      if (!blank(sound)) for (const part of String(sound).split(/[;,+]| and /).map(x => x.trim()).filter(Boolean)) {
        const k = kindOf(part);
        if (k === 'steps') { const gap = /run/i.test(part + (p.Body || '')) ? 0.33 : 0.5, end = next ? next.t : s.b; for (let t = p.t; t < end - 0.05; t += gap) add(t, 'foley', 'footstep: ' + part, `on the walk's rhythm, every ${gap} s`); }
        else add(k === 'riser' ? p.t - 0.8 : p.t, k, part, 'the pin says so');
      }
      const act = [p.Body, p.Objects].filter(x => !blank(x)).join('; '), m = act.match(ACTION);
      if (m && (blank(sound) || !ACTION.test(sound) && kindOf(sound) === 'ambience')) add(p.t, /walk|run|step/i.test(m[0]) ? 'foley' : /fall|fell|hit|slam|land|crash|punch|kick|smash|explod|knock|drop/i.test(m[0]) ? 'impact' : 'foley', `${m[0]} (${act.slice(0, 60)})`, 'an action with no sound: every action is heard');
      if (FAST.test(p.Camera || '') && !FAST.test((s.pins[i - 1] || {}).Camera || '')) add(p.t - 0.35, 'whoosh', 'camera: ' + p.Camera, 'a fast camera move');
      if (/\breveal/i.test(act + ' ' + (sound || ''))) { add(p.t - 0.8, 'riser', 'into the reveal', 'a rise, then nothing'); add(p.t + 0.05, 'silence', 'on the reveal', 'the cut to silence makes the reveal land'); }
    });
  }
  if (opt('music-in')) add(+opt('music-in') - 1, 'riser', 'the reversed first beat of the song (or its reversed tail), easing into the music', 'music never starts cold');
  if (opt('music-out')) { add(+opt('music-out'), 'impact', 'the last beat: cut before the next one, a reverb tail (a large hall) of 1.5 s or more', 'music never slams to a stop'); }
  spots.sort((x, y) => x.t - y.t);
  const thinShots = O.shots.filter(s => s.kind !== 'talk' && spots.filter(x => x.shot === (s.id || s.n) || (x.t >= s.a && x.t < s.b)).length < 3).map(s => s.id || s.n);
  // a near-duplicate at the same moment is one sound
  const out = spots.filter((x, i) => !spots.slice(0, i).some(y => y.kind === x.kind && Math.abs(y.t - x.t) < 0.08));
  const json = (opt('out') || path.join(path.dirname(f), 'spots.md')).replace(/\.md$/, '.json');
  fs.writeFileSync(json, JSON.stringify({ fps, palette: opt('palette') || null, realism: realism || 'literal', spots: out }, null, 1));
  const md = [`# Spotting sheet (${out.length} sounds, ${O.seconds} s)`, '',
    `**Palette:** ${opt('palette') || 'NOT SET: choose one family for the whole video (gritty bass hits for sport, clean bells for corporate, glitch for tech) and take every sound from it. Mixed random packs sound like nobody chose.'}`,
    `**Realism:** ${realism ? realism.replace(/^emotional:?/, 'emotional: every sound from ') : 'literal (each thing sounds like itself). Emotional realism swaps them for one family that says how it feels: coffee grounds as cracking ice, a pour as a wave.'}`, '',
    '| Time | Frame | Kind | Sound | Pan | Layers | Why |', '|---|---|---|---|---|---|---|',
    ...out.map(x => `| ${x.t.toFixed(2)} | ${x.frame} | ${x.kind} | ${x.what.replace(/\|/g, '/')} | ${x.pan < 0 ? 'left' : x.pan > 0 ? 'right' : 'centre'} | ${x.layers} | ${x.why} |`), '',
    thinShots.length ? `**Thin shots** (fewer than 3 sounds; a good shot carries 3 to 5 layers: the place, the action, an accent, a sound for what is NOT seen such as a siren or radio off screen, and the body close up such as breathing): ${thinShots.join(', ')}` : 'Every shot carries at least 3 sounds.', '',
    'Things that make no real sound (a strawberry exploding, a spell) get an invented one: two real sounds layered and shaped (chewing + breaking bones, low-passed = wet and mushy). Low-pass for underwater or far away, high-pass for small and thin. No riser? Reverse an impact. Pan each sound to where its thing is, and move the pan with it.', '',
    'Land every hit on its frame or one frame early, never late. Under the voice keep the effects blended; with no voice they lead.',
    `Then: node scripts/sounddesign.mjs check ${path.basename(json)} film.mp4 --voice voice.wav --music music.wav`].join('\n');
  fs.writeFileSync(json.replace(/\.json$/, '.md'), md);
  const by = k => out.filter(x => x.kind === k).length;
  console.log(`Wrote ${json.replace(/\.json$/, '.md')} and spots.json: ${out.length} sounds (${by('impact')} impacts, ${by('foley')} foley, ${by('whoosh')} whooshes, ${by('ambience')} ambiences, ${by('riser')} risers, ${by('silence')} silences, ${by('hard')} other).`);
  const silentActions = out.filter(x => /no sound/.test(x.why)).length;
  if (silentActions) console.log(`${silentActions} action(s) had no Sound line in their pin: added here. Put them in the pins too.`);
  if (thinShots.length) console.log(`Thin shots (under 3 sounds): ${thinShots.join(', ')}.`);
  if (!opt('palette')) console.log('No --palette: say the one family of sounds this video uses.');
  process.exit(0);
}

if (cmd === 'check') {
  const [sj, film] = [argv[1], argv[2]]; if (!sj || !film || !fs.existsSync(sj) || !fs.existsSync(film)) { console.log(usage); process.exit(1); }
  const P = JSON.parse(fs.readFileSync(sj, 'utf8')), fps = P.fps || 30, tol = +(opt('tol') || 2) / fps, SR = 22050, HOP = 0.01;
  const pcm = (f, af) => { const b = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-vn', '-af', 'aresample=async=1:first_pts=0' + (af ? ',' + af : ''), '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 }).stdout; return new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4)); };
  const env = S => { const h = Math.round(SR * HOP), e = []; for (let i = 0; i + h <= S.length; i += h) { let s = 0; for (let k = 0; k < h; k++) s += S[i + k] * S[i + k]; e.push(10 * Math.log10(s / h + 1e-12)); } return e; };
  const A = pcm(film), E = env(A); if (!E.length) { console.log('No sound in ' + film); process.exit(2); }
  const bands = [env(pcm(film, 'lowpass=f=150')), env(pcm(film, 'highpass=f=150,lowpass=f=2000')), env(pcm(film, 'highpass=f=4000'))];
  const at = t => Math.max(0, Math.min(E.length - 1, Math.round(t / HOP)));
  const rise = (e, i) => e[i] - (i < 5 ? -120 : Math.min(...e.slice(i - 5, i).concat(e[i])));
  const onsets = []; for (let i = 0; i < E.length; i++) if (E[i] > -50 && rise(E, i) >= 6 && !(onsets.length && i - onsets.at(-1) < 6)) onsets.push(i);
  const res = []; const add = (name, ok, val, want) => res.push({ name, ok, val, want });
  // coverage
  const need = P.spots.filter(s => ['impact', 'foley', 'whoosh', 'hard'].includes(s.kind)), miss = [];
  for (const s of need) { const lo = s.t - tol - (s.kind === 'whoosh' ? 0.6 : 0), hi = s.t + tol + (s.kind === 'whoosh' ? 0.35 : 0); if (!onsets.some(i => i * HOP >= lo && i * HOP <= hi)) miss.push(s); }
  const cov = need.length ? 1 - miss.length / need.length : 1;
  add('planned sounds heard', cov >= 0.9, `${Math.round(cov * 100)} % (${need.length - miss.length}/${need.length})`, `>= 90 %${miss.length ? '; missing: ' + miss.slice(0, 5).map(s => `${s.t.toFixed(2)} s ${s.kind} "${s.what.slice(0, 30)}"`).join(', ') : ''}`);
  // layering at impacts
  const imp = P.spots.filter(s => s.kind === 'impact'); let lay = 0; const flat = [];
  const med = e => { const x = [...e].sort((a, b) => a - b); return x[Math.floor(x.length / 2)]; }, bm = bands.map(med);
  for (const s of imp) { const i0 = at(s.t - tol), i1 = at(s.t + 0.08 + tol); const n = bands.filter((b, k) => Math.max(...b.slice(i0, i1 + 1)) - Math.max(bm[k], Math.min(...b.slice(Math.max(0, i0 - 10), i0 + 1))) >= 6).length; if (n >= 2) lay++; else flat.push(s.t.toFixed(2)); }
  if (imp.length) add('impacts layered (2 of 3 bands)', lay / imp.length >= 0.6, `${lay}/${imp.length}`, `>= 60 %${flat.length ? '; thin at ' + flat.slice(0, 5).join(', ') + ' s: add a low thump or a high crack' : ''}`);
  // sameness: the same sample unchanged
  const W = Math.round(0.1 * SR), snip = onsets.map(i => A.subarray(i * Math.round(SR * HOP), i * Math.round(SR * HOP) + W)).filter(x => x.length === W);
  const corr = (x, y) => { let s = 0, a = 0, b = 0; for (let k = 0; k < W; k++) { s += x[k] * y[k]; a += x[k] * x[k]; b += y[k] * y[k]; } return s / Math.sqrt(a * b + 1e-12); };
  const grp = new Array(snip.length).fill(-1); let ng = 0, biggest = 1, bigAt = null;
  for (let i = 0; i < snip.length; i++) { if (grp[i] >= 0) continue; grp[i] = ng; let c = 1; for (let j = i + 1; j < snip.length; j++) if (grp[j] < 0 && corr(snip[i], snip[j]) > 0.97) { grp[j] = ng; c++; } if (c > biggest) { biggest = c; bigAt = (onsets[i] * HOP).toFixed(2); } ng++; }
  add('one sample repeated unchanged', biggest <= 3, biggest, `<= 3${biggest > 3 ? ` (first at ${bigAt} s): pitch it, trim it, or layer another under it each time` : ''}`);
  // panning: a sound for something on one side is heard on that side
  const st = (() => { const b = spawnSync('ffmpeg', ['-v', 'error', '-i', film, '-vn', '-af', 'aresample=async=1:first_pts=0', '-ac', '2', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 }).stdout; return new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4)); })();
  const sided = P.spots.filter(x => x.pan && x.kind !== 'ambience'); let panOk = 0; const panBad = [];
  for (const x of sided) { const i0 = Math.round((x.t - tol) * SR) * 2, i1 = Math.round((x.t + 0.15) * SR) * 2; let l = 0, r = 0; for (let k = Math.max(0, i0); k < Math.min(st.length - 1, i1); k += 2) { l += st[k] ** 2; r += st[k + 1] ** 2; } const db = 10 * Math.log10((r + 1e-12) / (l + 1e-12)); if (x.pan > 0 ? db >= 2 : db <= -2) panOk++; else panBad.push(`${x.t.toFixed(2)} s wants ${x.pan > 0 ? 'right' : 'left'} (${db.toFixed(1)} dB)`); }
  if (sided.length) add('sounds panned to their side', panOk / sided.length >= 0.7, `${panOk}/${sided.length}`, `>= 70 %${panBad.length ? '; ' + panBad.slice(0, 3).join(', ') : ''}: pan each sound to where its thing is on screen`);
  // silences
  const sil = P.spots.filter(s => s.kind === 'silence'), loud = s => { const b = E.slice(at(s.t - 0.5), at(s.t)), a = E.slice(at(s.t + 0.1), at(s.t + 0.4)); return Math.max(...b) - Math.max(...a); };
  if (sil.length) { const bad = sil.filter(s => loud(s) < 10); add('planned silences', !bad.length, `${sil.length - bad.length}/${sil.length}`, `each drops >= 10 dB${bad.length ? '; not at ' + bad.map(s => s.t.toFixed(2)).join(', ') + ' s' : ''}`); }
  // the voice's pocket in the music
  if (opt('voice') && opt('music')) {
    const V = env(pcm(opt('voice'))), M = env(pcm(opt('music'), 'highpass=f=1000,lowpass=f=4000')), Mall = env(pcm(opt('music')));
    const on = [], off = [], onAll = [], offAll = []; for (let i = 0; i < Math.min(V.length, M.length); i++) { if (M[i] < -70) continue; if (V[i] > -35) { on.push(M[i]); onAll.push(Mall[i]); } else if (V[i] < -55) { off.push(M[i]); offAll.push(Mall[i]); } }
    if (on.length > 50 && off.length > 50) { const dip = med(off) - med(on), duck = med(offAll) - med(onAll); add('the voice\'s pocket in the music (1-4 kHz)', dip >= 3, `${dip.toFixed(1)} dB (the whole music ducks ${duck.toFixed(1)} dB)`, '>= 3 dB: carve the mids where the voice lives, do not only turn the music down'); }
    else add('the voice\'s pocket in the music (1-4 kHz)', true, 'not enough voice or music to measure', '-');
  }
  // the music's ending: a tail, not a brake
  { const src = opt('music') ? env(pcm(opt('music'))) : E; let last = src.length - 1; while (last > 0 && src[last] < -60) last--; const pk = Math.max(...src.slice(Math.max(0, last - 300), last + 1)); let j = last; while (j > 0 && src[j] < pk - 6) j--; const tail = (last - j) * HOP;
    add('the music ends on a tail', tail >= 0.4, `${tail.toFixed(2)} s`, '>= 0.4 s of ring or reverb after the last beat (cut before the next beat, add a hall reverb); a hard stop feels like slammed brakes'); }
  console.log(`${film}: ${onsets.length} sound hits heard, ${P.spots.length} planned (${P.palette ? 'palette: ' + P.palette : 'no palette set'}).`);
  for (const r of res) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name.padEnd(38)} ${String(r.val).padStart(10)}   (${r.want})`);
  process.exit(res.every(r => r.ok) ? 0 : 2);
}
console.log(usage); process.exit(1);
