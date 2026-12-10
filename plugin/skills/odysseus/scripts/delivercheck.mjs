// node scripts/delivercheck.mjs film.mp4 [--seconds 34.3] [--peak -1] : the delivered file, measured (reads only).
// A render can look right in every sheet and still be broken as a file. On the file itself, not its sources:
//   DECODE   the whole file decodes with no error (ffmpeg -xerror over every video and audio packet)
//   LENGTH   the picture is the length planned, within one frame (--seconds)
//   SYNC     picture and sound start together and end within one frame of each other (a short or late track drifts
//            every cue after it; a track longer than the picture leaves dead sound after the last frame)
//   PEAK     true peak of the delivered sound, measured after encoding: AAC peaks higher than the WAV it came from
//   SOUND    always printed: numbers show levels and timing, never whether an impact feels right or one sound masks another.
//            Say so to the maker unless someone listened.
// From make-the-film (JamesDimachkie, 2026), step 5 "Deliver what you saw". Exit 2 on any fault.
import { spawnSync } from 'node:child_process'; import fs from 'node:fs';
const argv = process.argv.slice(2), opt = k => { const i = argv.indexOf('--' + k); return i >= 0 ? +argv[i + 1] : null; };
const f = argv[0]; if (!f || !fs.existsSync(f)) { console.error('usage: node scripts/delivercheck.mjs film.mp4 [--seconds s] [--peak -1]'); process.exit(1); }
const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,start_time,duration,r_frame_rate,nb_frames:format=duration', '-of', 'json', f], { encoding: 'utf8' });
if (probe.status) { console.error('ffprobe could not read', f, probe.stderr); process.exit(1); }
const J = JSON.parse(probe.stdout), v = J.streams.find(s => s.codec_type === 'video'), a = J.streams.find(s => s.codec_type === 'audio');
const bad = [], ok = [], [fa, fb] = (v?.r_frame_rate || '30/1').split('/'), fps = +fa / (+fb || 1), frame = 1 / fps;
if (!v) bad.push('DECODE  no picture stream');
const dec = spawnSync('ffmpeg', ['-v', 'error', '-xerror', '-i', f, '-map', '0', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 26 });
if (dec.status || (dec.stderr || '').trim()) bad.push('DECODE  ' + ((dec.stderr || '').trim().split('\n')[0] || 'ffmpeg stopped with ' + dec.status)); else ok.push('decodes clean to the last frame');
const vd = +(v?.duration || J.format.duration), want = opt('seconds');
if (want != null) (Math.abs(vd - want) <= frame + 1e-3 ? ok : bad).push(`${Math.abs(vd - want) <= frame + 1e-3 ? '' : 'LENGTH  '}picture ${vd.toFixed(3)} s, planned ${want} s`);
else ok.push(`picture ${vd.toFixed(3)} s (no --seconds given, length not compared)`);
if (!a) bad.push('SYNC    no sound stream');
else {
  const as = +(a.start_time || 0), vs = +(v?.start_time || 0), ad = +a.duration, end = Math.abs(as + ad - (vs + vd));
  if (Math.abs(as - vs) > frame) bad.push(`SYNC    sound starts ${((as - vs) * 1000).toFixed(0)} ms after the picture`);
  if (end > frame) bad.push(`SYNC    sound ends ${end.toFixed(3)} s ${as + ad > vs + vd ? 'after' : 'before'} the picture`);
  if (Math.abs(as - vs) <= frame && end <= frame) ok.push(`picture and sound start together and end within a frame (${(end * 1000).toFixed(0)} ms)`);
  const eb = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-map', '0:a:0', '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  const pk = (eb.stderr.match(/True peak:\s*Peak:\s*(-?[\d.]+|-inf)/) || [])[1], I = (eb.stderr.match(/I:\s*(-?[\d.]+) LUFS/g) || []).pop();
  const lim = opt('peak') ?? -1;
  if (pk == null) bad.push('PEAK    could not measure the delivered sound');
  else (+pk <= lim ? ok : bad).push(`${+pk <= lim ? '' : 'PEAK    '}true peak ${pk} dBTP on the delivered file (limit ${lim})${I ? ', ' + I.replace(/\s+/g, ' ') + ' integrated' : ''}`);
}
for (const l of ok) console.log('ok      ' + l);
for (const l of bad) console.log(l);
console.log('SOUND   numbers checked levels and timing only. If nobody listened, tell the maker the balance and feel are unheard.');
console.log(bad.length ? `DELIVERY FAIL: ${bad.length} fault(s) in ${f}` : `DELIVERY PASS: ${f}`);
process.exit(bad.length ? 2 : 0);
