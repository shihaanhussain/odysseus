// node review.mjs film.mp4 : facts about the file and a contact sheet to look at
import './oops.js'; // plain-English errors
import { spawnSync } from 'child_process'; import { need } from './browser.mjs';
const f = process.argv[2]; if (!f) { console.error('node review.mjs film.mp4'); process.exit(1) } need(f);
const sh = (c, x) => { const q = spawnSync(c, x, { encoding: 'utf8' }); if (q.error) throw q.error; return q.stdout + q.stderr };
const info = JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height,r_frame_rate', '-of', 'json', f], { encoding: 'utf8' }).stdout || '{}');
if (!info.streams) throw Error('ffprobe could not read ' + f + '. Run doctor.mjs to check that ffmpeg is installed.');
const v = info.streams.find(s => s.codec_type === 'video'), au = info.streams.find(s => s.codec_type === 'audio'), d = +info.format.duration;
console.log(`${v.width}x${v.height}, ${v.r_frame_rate} fps, ${d.toFixed(1)} s, sound: ${au ? 'yes' : 'NO'}`);
const black = sh('ffmpeg', ['-i', f, '-vf', 'blackdetect=d=0.5', '-an', '-f', 'null', '-']).match(/black_start:[\d.]+ black_end:[\d.]+/g) || [];
const still = sh('ffmpeg', ['-i', f, '-vf', 'freezedetect=n=0.003:d=3', '-an', '-f', 'null', '-']).match(/freeze_start: [\d.]+/g) || [];
console.log('black parts:', black.join(', ') || 'none'); console.log('still for over 3 s:', still.join(', ') || 'none');
const out = f.replace(/\.\w+$/, '') + '-sheet.jpg';
sh('ffmpeg', ['-v', 'error', '-y', '-i', f, '-vf', `fps=${12 / d},scale=480:-2,tile=4x3`, '-frames:v', '1', out]); console.log('contact sheet:', out);
