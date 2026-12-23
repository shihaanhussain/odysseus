#!/usr/bin/env node
// Frame rates, in one place: what a delivered file may run at, how a style drawn at fewer pictures a second is shown in it, and the
// one way a picture is encoded. A style on 12 is drawn 12 times a second inside a 24 file, each drawing on screen for exactly two
// frames; before, it was sent out as a 12 file, which the master check refuses and players show unevenly.
//   node scripts/rates.mjs                 the rates and how each drawing rate is shown
//   node scripts/rates.mjs <folder>        what this project's film says it is drawn at
//   node scripts/rates.mjs test
import './oops.js';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

export const RATES = [24, 25, 30, 60];
// drawings a second -> { fps, hold }: the file's rate, and the whole number of frames each drawing stays. 18 has no even place in a file
// up to 30, so it takes the nearest that has (15 in 30): uneven frames are the jitter, a slightly different step is not.
export function show(drawn) {
  if (!(drawn > 0)) throw Error('A drawing rate is a number of pictures a second, for example 12');
  if (RATES.includes(drawn)) return { fps: drawn, hold: 1 };
  let best = null; for (const fps of [24, 30]) for (let hold = 1; hold <= fps; hold++) { const off = Math.abs(Math.log(fps / hold / drawn)); if (!best || off < best.off - 1e-9) best = { fps, hold, off } }
  return { fps: best.fps, hold: best.hold };
}
// the one encode of a picture: every piece of a film is made with exactly these settings, so pieces join as one file
export const TIME = 90000;
export const encode = (fps, crf = 16) => ['-an', '-r', String(fps), '-c:v', 'libx264', '-crf', String(crf), '-preset', 'medium', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-video_track_timescale', String(TIME)];
export const COLOUR = 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setsar=1';

// the style's own step, written beside the film by film.mjs as the style's name and read back from the style list: a number typed into
// the file by hand changes nothing, so a stuttering film cannot excuse itself. smooth: the camera moves on every frame while the drawings
// step, so every frame is judged; it can only make the check stricter
export async function stepOf(dir) {
  const f = path.join(dir || '.', 'rate.json'); if (!fs.existsSync(f)) return null; let j; try { j = JSON.parse(fs.readFileSync(f, 'utf8')) } catch { throw Error(f + ' cannot be read: run film.mjs again to write it') }
  const { look } = await import('./looks.mjs'), l = j.style && look(j.style); return l ? { style: l.slug, fps: l.fps, hold: l.hold, drawn: l.fps / l.hold, smooth: j.smooth === true } : null;
}
const main = (() => { try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)) } catch { return false } })();
async function run() { // not awaited at the top: looks.mjs reads this file too
if (process.argv[2] === 'test') {
  const bad = [], ok = (c, m) => { if (!c) bad.push(m) };
  for (const d of [6, 8, 10, 12, 15, 18, 24, 25, 30, 60]) { const s = show(d); ok(RATES.includes(s.fps) && Number.isInteger(s.hold), d + ' a second is shown evenly'); if (d !== 18) ok(s.fps / s.hold === d, d + ' keeps its own step') }
  ok(JSON.stringify(show(12)) === '{"fps":24,"hold":2}' && JSON.stringify(show(24)) === '{"fps":24,"hold":1}', '12 is held two frames in a 24 file, 24 is left alone');
  const { look } = await import('./looks.mjs'), all = JSON.parse(fs.readFileSync(new URL('../styles.json', import.meta.url), 'utf8')).map(s => look(s.slug)).filter(Boolean);
  const off = all.filter(l => !RATES.includes(l.fps) || !Number.isInteger(l.hold)); ok(all.length > 1000 && !off.length, `every style is delivered at a rate the master check takes: ${off.length} of ${all.length} are not, first ${off[0]?.slug} at ${off[0]?.fps}`);
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rates test ')), slow = all.find(l => l.hold === 2 && l.fps === 24), quick = all.find(l => l.hold === 1);
  try { fs.writeFileSync(path.join(d, 'rate.json'), JSON.stringify({ style: quick.slug, hold: 6 })); ok((await stepOf(d)).hold === 1, 'a hold typed in by hand is not believed'); fs.writeFileSync(path.join(d, 'rate.json'), JSON.stringify({ style: slow.slug })); ok((await stepOf(d)).hold === 2, 'the style\'s own step is read') } finally { fs.rmSync(d, { recursive: true, force: true }) }
  if (bad.length) { console.log('rates self-test: FAILED\n' + bad.join('\n')); process.exit(2) } console.log(`rates self-test: ok (${all.length} styles, each delivered at ${RATES.join(', ')} with every drawing held a whole number of frames)`);
} else if (process.argv[2]) { const s = await stepOf(process.argv[2]); console.log(s ? `${s.style}: ${s.drawn} drawings a second, each held ${s.hold} frame${s.hold > 1 ? 's' : ''} in a ${s.fps} file` : 'No style is written beside this film: it is judged as moving on every frame') }
else console.log(`A delivered file runs at ${RATES.join(', ')} frames a second.\n` + [8, 12, 15, 18].map(d => { const s = show(d); return `${d} drawings a second: a ${s.fps} file, each held ${s.hold} frames` }).join('\n'));
}
if (main) run().catch(e => { console.error(e.message); process.exit(1) });
