// Measures a video the same way every time, so a reference and the maker's own version can be compared number by number.
// Needs ffmpeg; yt-dlp for links; whisper.cpp for the words (WHISPER_CLI and WHISPER_MODEL, or the usual install places).
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';

const run = (cmd, args, encoding = 'utf8') => spawnSync(cmd, args, { encoding, maxBuffer: 1 << 28, windowsHide: true });
const ff = args => run('ffmpeg', ['-hide_banner', ...args], 'buffer');

// a link: the video, its thumbnail and what the platform says about it (views, likes, title, description)
export function fetchLink(url, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const r = run('yt-dlp', ['--js-runtimes', 'node', '-f', 'bv*[height<=1080]+ba/b', '--merge-output-format', 'mp4', '--write-thumbnail', '--convert-thumbnails', 'jpg', '--write-info-json', '--no-playlist', '-o', path.join(dir, 'source.%(ext)s'), url]);
  if (r.error) throw new Error('yt-dlp is not installed. Install it (pip install yt-dlp, or winget install yt-dlp) or download the video and study the file.');
  const files = fs.readdirSync(dir), v = files.find(f => /^source\.(mp4|mkv|webm|mov)$/.test(f));
  if (!v) throw new Error('yt-dlp could not download it (private, removed or needs a login?): ' + String(r.stderr).slice(-300));
  const j = files.includes('source.info.json') ? JSON.parse(fs.readFileSync(path.join(dir, 'source.info.json'), 'utf8')) : {};
  const t = files.find(f => /^source\.(jpg|png|webp)$/.test(f));
  return { video: path.join(dir, v), thumb: t ? path.join(dir, t) : null,
    info: { title: j.title, by: j.channel || j.uploader, views: j.view_count, likes: j.like_count, comments: j.comment_count, followers: j.channel_follower_count, date: j.upload_date, description: (j.description || '').slice(0, 600), tags: (j.tags || []).slice(0, 15) } };
}

function whisper() {
  const h = os.homedir(), cli = [process.env.WHISPER_CLI, process.env.HYPERFRAMES_WHISPER_PATH, path.join(h, 'tools/whisper-cpp/Release/whisper-cli.exe'), path.join(h, 'AppData/Local/whisper-cpp/Release/whisper-cli.exe'), '/usr/local/bin/whisper-cli', '/opt/homebrew/bin/whisper-cli'].find(p => p && fs.existsSync(p));
  const model = [process.env.WHISPER_MODEL, path.join(h, '.cache/hyperframes/whisper/models/ggml-small.en.bin'), path.join(h, '.cache/hyperframes/whisper/models/ggml-base.en.bin')].find(p => p && fs.existsSync(p));
  return cli && model ? { cli, model } : null;
}

// every number a copy has to hit, plus the shots, the words and where everything was saved
export function measure(video, out, { threshold = 0.3, frames = true } = {}) {
  fs.mkdirSync(out, { recursive: true });
  const pj = JSON.parse(run('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height,r_frame_rate:format=duration', '-of', 'json', video]).stdout || '{}');
  const seconds = +(pj.format || {}).duration; if (!seconds) throw new Error('ffprobe could not read ' + video);
  const vs = (pj.streams || []).find(s => s.codec_type === 'video') || {}, hasAudio = (pj.streams || []).some(s => s.codec_type === 'audio');
  const [fn, fd] = String(vs.r_frame_rate || '0/1').split('/').map(Number), fps = fd ? +(fn / fd).toFixed(2) : 0;

  // shots
  const cuts = findCuts(video, seconds, threshold), moves = findMoves(video, cuts);
  const edges = [0, ...cuts, seconds], shots = edges.slice(0, -1).map((s, i) => ({ n: i + 1, start: +s.toFixed(2), end: +edges[i + 1].toFixed(2) })).slice(0, 300);
  for (const s of shots) {
    const mid = String((s.start + s.end) / 2);
    if (frames) { s.frame = path.join(out, `shot-${String(s.n).padStart(3, '0')}.jpg`); ff(['-y', '-loglevel', 'error', '-ss', mid, '-i', video, '-frames:v', '1', '-vf', 'scale=480:-2', '-q:v', '4', s.frame]) }
    const px = ff(['-loglevel', 'error', '-ss', mid, '-i', video, '-frames:v', '1', '-vf', 'scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']).stdout;
    s.colour = px.length >= 3 ? '#' + [...px.subarray(0, 3)].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase() : null;
  }
  const cols = shots.map(s => s.colour).filter(Boolean).sort((x, y) => lum(x) - lum(y));
  const palette = [...new Set([0, 1, 2, 3, 4, 5].map(i => cols[Math.round(i * (cols.length - 1) / 5)]).filter(Boolean))];
  if (frames && shots.length) ff(['-y', '-loglevel', 'error', '-framerate', '1', '-i', path.join(out, 'shot-%03d.jpg'), '-vf', `scale=320:-2,pad=iw+6:ih+6:3:3:white,tile=6x${Math.ceil(shots.length / 6)}`, '-frames:v', '1', '-q:v', '4', path.join(out, 'sheet.jpg')]);
  // the strip: a frame every half second (every second past 90 s) with its time, so moves and captions show, not only cuts
  if (frames) { const step = seconds > 90 ? 1 : 0.5, n = Math.min(200, Math.ceil(seconds / step)), cols = 10; ff(['-y', '-loglevel', 'error', '-i', video, '-vf', `fps=${1 / step},scale=150:-2,drawtext=text='%{pts\\:hms}':x=2:y=2:fontsize=13:fontcolor=yellow:box=1:boxcolor=black,tile=${cols}x${Math.ceil(n / cols)}`, '-frames:v', '1', '-q:v', '4', path.join(out, 'strip.jpg')]) }
  const lens = shots.map(s => s.end - s.start);

  // sound: loudness, pauses, every word with its time
  let lufs = null, silences = 0, words = [], music = false, transcribed = false;
  if (hasAudio) {
    const e = ff(['-i', video, '-vn', '-af', 'ebur128=framelog=quiet', '-f', 'null', '-']).stderr.toString(), m = [...e.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop();
    lufs = m ? +m[1] : null;
    silences = [...ff(['-i', video, '-vn', '-af', 'silencedetect=n=-35dB:d=0.35', '-f', 'null', '-']).stderr.toString().matchAll(/silence_end/g)].length;
    const w = whisper();
    if (w) {
      const base = path.join(out, 'words'), wav = base + '.wav';
      ff(['-y', '-loglevel', 'error', '-i', video, '-vn', '-ar', '16000', '-ac', '1', wav]);
      run(w.cli, ['-m', w.model, '-f', wav, '-ml', '1', '-sow', '-oj', '-of', base]);
      fs.rmSync(wav, { force: true });
      if (fs.existsSync(base + '.json')) {
        transcribed = true;
        const raw = JSON.parse(fs.readFileSync(base + '.json', 'utf8')).transcription || [];
        music = raw.some(t => /\[(music|♪)|♪/i.test(t.text));
        words = raw.map(t => ({ w: t.text.trim(), a: t.offsets.from / 1000, b: t.offsets.to / 1000 })).filter(t => t.w && !/^[\[(].*[\])]$|^♪/.test(t.w));
      }
    }
  }
  for (const s of shots) s.said = words.filter(w => w.a >= s.start && w.a < s.end).map(w => w.w).join(' ');
  const lines = [];   // the script back, one line per sentence or pause
  for (const w of words) { const L = lines.at(-1); if (!L || /[.?!]$/.test(L.text) || w.a - L.end > 0.6) lines.push({ t: w.a, text: w.w, end: w.b }); else { L.text += ' ' + w.w; L.end = w.b } }
  const spec = {
    seconds: +seconds.toFixed(2), width: vs.width, height: vs.height, aspect: vs.height ? +(vs.width / vs.height).toFixed(3) : null, fps,
    shots: shots.length, cuts_per_min: +(cuts.length / seconds * 60).toFixed(1), avg_shot: +(seconds / Math.max(1, shots.length)).toFixed(2),
    shortest: +Math.min(...lens).toFixed(2), longest: +Math.max(...lens).toFixed(2), flash_cuts: lens.filter(x => x < 0.3).length, moves: moves.length, moves_per_min: +(moves.length / seconds * 60).toFixed(1), framing_per_min: +((cuts.length + moves.length) / seconds * 60).toFixed(1), move_times: moves, cut_times: cuts.map(t => +t.toFixed(2)), palette,
    audio: hasAudio, lufs, pauses: silences, music_heard: music, transcribed,
    words: transcribed ? words.length : null, wpm: transcribed ? Math.round(words.length / seconds * 60) : null,
    hook_words_3s: transcribed ? words.filter(w => w.a < 3).length : null, hook: transcribed ? words.filter(w => w.a < 3).map(w => w.w).join(' ') : null,
    first_cut: shots[1] ? shots[1].start : null,
  };
  return { spec, shots, lines };
}
// A cut is a frame whose change score spikes above its neighbours. A fixed threshold misses cuts between shots that share
// a look (3D cartoons, one palette): there a cut scores 0.1 while a hard cut between different looks scores 0.4 or more.
export function findCuts(video, seconds, threshold = 0.3) {
  const txt = ff(['-i', video, '-vf', "scale=320:-2,select='gte(scene,0)',metadata=print:key=lavfi.scene_score", '-an', '-f', 'null', '-']).stderr.toString();
  const F = [...txt.matchAll(/pts_time:([\d.]+)[\s\S]*?scene_score=([\d.]+)/g)].map(m => ({ t: +m[1], s: +m[2] }));
  return spikes(F, threshold).filter(t => t > 0.2 && t < seconds - 0.2);
}
// Framing that changes without a cut: the camera moves (zoom, dolly, whip). Frames half a second apart compared; a big change
// away from any cut is a move. Some formats change framing almost only this way.
export function findMoves(video, cuts) {
  const txt = ff(['-i', video, '-vf', "fps=2,scale=160:-2,select='gte(scene,0)',metadata=print:key=lavfi.scene_score", '-an', '-f', 'null', '-']).stderr.toString();
  const F = [...txt.matchAll(/pts_time:([\d.]+)[\s\S]*?scene_score=([\d.]+)/g)].map(m => ({ t: +m[1], s: +m[2] }));
  return F.filter(f => f.s >= 0.08 && !cuts.some(c => Math.abs(c - f.t) < 0.6)).map(f => f.t).filter((t, i, A) => !i || t - A[i - 1] > 0.6);
}
export function spikes(F, threshold = 0.3) {
  const out = [];
  F.forEach((f, i) => {
    const near = F.slice(Math.max(0, i - 6), i + 7).filter((_, j) => j !== Math.min(i, 6)).map(x => x.s).sort((a, b) => a - b), med = near[near.length >> 1] || 0;
    const peak = f.s >= (F[i - 1] || f).s && f.s >= (F[i + 1] || f).s;
    if (f.s >= threshold || (peak && f.s >= 0.07 && f.s >= med * 4 + 0.03)) if (!out.length || f.t - out.at(-1) >= 0.4) out.push(f.t);
  });
  return out;
}
const lum = h => { const n = parseInt(h.slice(1), 16); return 0.3 * (n >> 16) + 0.59 * (n >> 8 & 255) + 0.11 * (n & 255) };

// how close the maker's video is to the reference, number by number. Tolerances: what a viewer notices.
export function compare(ref, mine) {
  const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255] }, dist = (p, q) => Math.hypot(...rgb(p).map((v, i) => v - rgb(q)[i]));
  const near = (r, m, tol) => r == null || m == null ? null : Math.abs(m - r) <= Math.abs(r) * tol;
  const pal = ref.palette.length && mine.palette.length ? Math.round(ref.palette.reduce((s, c) => s + Math.min(...mine.palette.map(m => dist(c, m))), 0) / ref.palette.length) : null;
  const rows = [
    ['length (s)', ref.seconds, mine.seconds, near(ref.seconds, mine.seconds, 0.15)],
    ['shape (width / height)', ref.aspect, mine.aspect, ref.aspect && mine.aspect ? Math.abs(ref.aspect - mine.aspect) < 0.03 : null],
    ['average shot (s)', ref.avg_shot, mine.avg_shot, near(ref.avg_shot, mine.avg_shot, 0.25)],
    ['cuts a minute', ref.cuts_per_min, mine.cuts_per_min, near(ref.cuts_per_min, mine.cuts_per_min, 0.25)],
    ['camera moves a minute', ref.moves_per_min, mine.moves_per_min, near(ref.moves_per_min, mine.moves_per_min, 0.35)],
    ['framing changes a minute (cuts + moves)', ref.framing_per_min, mine.framing_per_min, near(ref.framing_per_min, mine.framing_per_min, 0.25)],
    ['first cut at (s)', ref.first_cut, mine.first_cut, ref.first_cut == null || mine.first_cut == null ? null : Math.abs(ref.first_cut - mine.first_cut) <= Math.max(0.5, ref.first_cut * 0.3)],
    ['words a minute', ref.wpm, mine.wpm, near(ref.wpm, mine.wpm, 0.12)],
    ['words in the first 3 s', ref.hook_words_3s, mine.hook_words_3s, ref.hook_words_3s == null || mine.hook_words_3s == null ? null : mine.hook_words_3s >= ref.hook_words_3s * 0.7],
    ['loudness (LUFS)', ref.lufs, mine.lufs, ref.lufs == null || mine.lufs == null ? null : Math.abs(ref.lufs - mine.lufs) <= 2],
    ['music under the voice', ref.music_heard, mine.music_heard, ref.transcribed && mine.transcribed ? ref.music_heard === mine.music_heard : null],
    ['palette distance (0 = same)', 0, pal, pal == null ? null : pal <= 60],
  ];
  return { rows, pass: rows.every(r => r[3] !== false) };
}
