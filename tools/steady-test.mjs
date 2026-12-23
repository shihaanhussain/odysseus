// node tools/steady-test.mjs [long|shot|step|join|callers|broken] : jitter is not made, is seen when planted, to the last frame of a long film, and no
// road loses its check. Each part has a planted fault and a good film that must pass untouched.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const S = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'skills', 'odysseus', 'scripts'), only = process.argv[2], bad = [], ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad.push(m) };
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'steady test ')), at = (...p) => path.join(d, ...p), ff = (...a) => { const r = spawnSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...a], { encoding: 'utf8' }); if (r.error || r.status) throw Error('ffmpeg: ' + (r.stderr || r.error?.message)) };
const node = (s, a, env = {}) => { const r = spawnSync(process.execPath, [path.join(S, s), ...a], { encoding: 'utf8', maxBuffer: 1 << 27, env: { ...process.env, ...env } }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') } };
const row = (r, re) => r.out.split('\n').find(l => re.test(l)) || r.out.slice(-300), on = k => !only || only === k;
const enc = ['-an', '-c:v', 'libx264', '-crf', '10', '-preset', 'ultrafast', '-g', '48', '-pix_fmt', 'yuv420p', '-video_track_timescale', '90000'];
try {
  ff('-f', 'lavfi', '-i', 'color=c=gray:s=1920x720,noise=alls=100:allf=t,gblur=sigma=4,eq=contrast=2.5', '-frames:v', '1', at('tex.png'));
  const pan = (name, x, secs, fps = 24, more = '') => { ff('-loop', '1', '-framerate', String(fps), '-i', at('tex.png'), '-vf', `crop=1280:720:x='${x}':y=0,scale=320:180:flags=area${more}`, '-t', String(secs), ...enc, at(name)); return at(name) };

  if (on('long')) { // fifteen minutes, the fault in the last two seconds
    // two shots of ten seconds on a steady pan, one dark and one light, so they follow each other as clean cuts; plain above and below, to be quick
    const plain = ',drawbox=y=0:h=ih*0.34:color=gray:t=fill,drawbox=y=ih*0.66:h=ih*0.34:color=gray:t=fill', dark = pan('dark.mp4', '2*n', 10, 24, plain), light = pan('light.mp4', '2*n', 10, 24, plain + ',eq=brightness=0.35'), last = pan('last.mp4', '2*n-2*gte(n,215)', 10, 24, plain + ',eq=brightness=0.35');
    const join = (name, n, end) => { fs.writeFileSync(at('l.txt'), [...Array(n - 1)].map((_, i) => i % 2 ? light : dark).concat(end).map(f => `file '${f.replace(/\\/g, '/')}'`).join('\n')); ff('-f', 'concat', '-safe', '0', '-i', at('l.txt'), '-c', 'copy', at(name)); return at(name) };
    const F = join('fault.mp4', 90, last), M = join('minute.mp4', 6, light), t0 = Date.now();
    // each check writes down the most memory it ever held, for one minute and for fifteen
    fs.writeFileSync(at('mem.cjs'), "process.on('exit',()=>{try{require('fs').writeFileSync(require('path').join(process.env.MEM,require('path').basename(process.argv[1]||'x')+'.txt'),String(process.resourceUsage().maxRSS))}catch{}})");
    const run = (f, m) => { fs.mkdirSync(at(m)); return node('steady.mjs', [f], { NODE_OPTIONS: `--require "${at('mem.cjs').replace(/\\/g, '/')}"`, MEM: at(m) }) }, a = run(M, 'm1'), b = run(F, 'm15'); console.log(`     a minute and fifteen minutes checked in ${Math.round((Date.now() - t0) / 1000)} s`);
    ok(a.code === 0 && /camera's path: steady, read to the last frame \(1440, 1:00/.test(a.out), 'a clean minute passes untouched: ' + row(a, /camera's path/));
    ok(b.code === 2 && /FAIL: The camera's path: 1 fault, first pathcheck STOP at 898\.\d+ s \(14:58\.\d+\)/.test(b.out), 'fifteen minutes with one held frame in the last two seconds: refused for that one place, with its time: ' + row(b, /camera's path/));
    ok(/The motion: .*read to the last frame \(21600, 15:00/.test(b.out) && /Each part.*read to the last frame \(21600/.test(b.out) && /pace: .*read to 900\.0 s/.test(b.out), 'the others read to frame 21600 too: ' + row(b, /Each part/));
    for (const s of ['pathcheck', 'motioncheck', 'wobblecheck', 'pace']) { const m = ['m1', 'm15'].map(x => Math.round(+fs.readFileSync(at(x, s + '.mjs.txt'), 'utf8') / 1024)); ok(m[0] > 0 && m[1] - m[0] < 90, `${s} held ${m[0]} MB for one minute and ${m[1]} MB for fifteen`) }
  }
  if (on('step')) { // drawn 12 times a second in a 24 file
    const styles = JSON.parse(fs.readFileSync(path.join(S, '..', 'styles.json'), 'utf8')), { look } = await import('../plugin/skills/odysseus/scripts/looks.mjs'), twelve = styles.map(s => look(s.slug)).find(l => l && l.drawn === 12);
    const put = (n, x) => { fs.mkdirSync(at(n)); fs.writeFileSync(at(n, 'rate.json'), JSON.stringify({ style: twelve.slug })); return pan(path.join(n, 'v.mp4'), x, 6) };
    const twos = put('twos', '6*floor(n/2)'), hung = put('hung', '6*floor(n/2)-if(gte(n,100),6,0)-if(gte(n,102),6,0)'), a = node('steady.mjs', [twos]), b = node('steady.mjs', [hung]); fs.mkdirSync(at('plain')); fs.copyFileSync(twos, at('plain', 'v.mp4')); const c = node('steady.mjs', [at('plain', 'v.mp4')]);
    ok(twelve.fps === 24 && twelve.hold === 2 && a.code === 0, `${twelve.slug}, drawn 12 times a second, passes: ` + row(a, /camera's path/)); ok(b.code === 2, 'the same style with one drawing stuck for six frames is refused: ' + row(b, /camera's path/)); ok(c.code === 2, 'steps like that in a film whose style does not say so are refused: ' + row(c, /camera's path/));
  }
  if (on('join')) { // pieces of one film: drawn frames and a camera clip join with no seam; a piece made another way is refused
    const { joinPieces, seams } = await import('../plugin/skills/odysseus/scripts/lossless.mjs'), { encode, COLOUR } = await import('../plugin/skills/odysseus/scripts/rates.mjs'), clip = pan('clip.mp4', '3*n', 3, 30), one = (name, input, vf, n, set = encode(24)) => { ff(...input, '-vf', vf + COLOUR, '-frames:v', String(n), ...set, at(name)); return at(name) };
    ff('-i', clip, '-frames:v', '48', '-r', '24', at('d%02d.png')); const drawn = one('p1.mp4', ['-framerate', '24', '-i', at('d%02d.png')], '', 37), cut = one('p2.mp4', ['-i', clip], 'fps=24,', 43), other = one('p3.mp4', ['-i', clip], 'fps=24,', 20, encode(24).map(x => x === 'medium' ? 'ultrafast' : x)), why = f => { try { f(); return '' } catch (e) { return e.message } };
    const s = joinPieces([drawn, cut, drawn], at('whole.mp4')); ok(s.frames === 117 && !s.gaps.length, `37, 43 and 37 frames join to ${s.frames}, every frame time even`); const w = why(() => joinPieces([drawn, other], at('no.mp4'))); ok(/leave a seam/.test(w), 'a piece made with other settings is refused: ' + w);
    ff('-i', at('whole.mp4'), '-vf', "setpts='PTS+if(gte(N,60),0.133/TB,0)'", '-fps_mode', 'passthrough', '-c:v', 'libx264', at('hole.mp4')); ok(seams(at('hole.mp4')).gaps.length === 1, 'the 0.133 s hole of the Dune film is found: ' + seams(at('hole.mp4')).gaps[0]);
  }
  if (on('broken')) { // a film that breaks off, a missing tool: never a pass
    const f = pan('whole.mp4', '2*n', 10); ff('-i', f, '-c', 'copy', '-movflags', '+faststart', at('cut.mp4')); fs.truncateSync(at('cut.mp4'), Math.round(fs.statSync(at('cut.mp4')).size * .6));
    const a = node('steady.mjs', [at('cut.mp4')]), b = node('steady.mjs', [f], { PATH: d, Path: d }); ok(a.code === 1 && /NOT RUN/.test(a.out) && !/^ok: The camera/m.test(a.out), 'a film that breaks off is not a pass: ' + row(a, /NOT RUN/)); ok(b.code === 1 && /NOT RUN: .*not installed.*doctor\.mjs/.test(b.out), 'with no ffmpeg it says so and what to do: ' + row(b, /NOT RUN/));
  }
  if (on('callers')) { // every check keeps its caller: the line is looked for, then taken away in a copy to see this test fail
    const CALLS = [['steady.mjs', 'pathcheck.mjs'], ['steady.mjs', 'motioncheck.mjs'], ['steady.mjs', 'wobblecheck.mjs'], ['steady.mjs', 'pace.mjs'], ['steady.mjs', 'voicestuck.mjs'], ['steady.mjs', 'soundcheck.mjs'], ['assemble.mjs', 'steady.mjs'], ['assemble.mjs', 'soundcheck.mjs'], ['assemble.mjs', 'captime.mjs'], ['light.mjs', 'judge(out, dir)'], ['light.mjs', 'steadyLines(out, dir)'], ['longform.mjs', 'light.mjs'], ['watchdog.mjs', 'steady.mjs'], ['watchdog.mjs', 'captime.mjs'], ['film.mjs', 'rate.json'], ['longform.mjs', 'stepOf(dir)']];
    const code = f => fs.readFileSync(path.join(S, f), 'utf8').split('\n').filter(l => !/^\s*(\/\/|\*)/.test(l) && !/^import /.test(l)).join('\n').replace(/\/\*.*?\*\//g, '').replace(/ \/\/ .*$/gm, ''), calls = (text, what) => what.endsWith('.mjs') ? new RegExp(`(node|sh|run|measured|spawnSync|join|here)\\([^\\n]*'${what.replace('.', '\\.')}'`).test(text) : text.includes(what);
    const lost = read => CALLS.filter(([by, what]) => !calls(read(by), what)).map(x => x.join(' no longer calls ')), now = lost(code); ok(!now.length, `each of the ${CALLS.length} calls is there${now.length ? ': ' + now.join('; ') : ''}`);
    for (const [by, what] of CALLS) { const gone = lost(f => f === by ? code(f).split(what).join('') : code(f)); if (!gone.some(x => x === `${by} no longer calls ${what}`)) ok(false, `taking ${what} out of ${by} must be noticed`) } ok(true, 'taking any one of them away is noticed by name');
  }
  if (on('shot')) { // a ten-minute single shot, drawn by the real renderer: its start, middle and end, small
    const { findBrowser } = await import('../plugin/skills/odysseus/scripts/browser.mjs'); if (!findBrowser()) ok(false, 'NOT RUN: no Chrome, Edge or Chromium here, so the ten-minute shot was not drawn');
    else { const page = (name, js) => { fs.mkdirSync(at(name)); fs.copyFileSync(at('tex.png'), at(name, 'tex.png')); fs.writeFileSync(at(name, 'picture.js'), js(fs.readFileSync(path.join(S, 'picture.js'), 'utf8')));
        fs.writeFileSync(at(name, 'film.html'), `<!doctype html><body style="margin:0;background:#000;overflow:hidden"><canvas id="c"></canvas><script src="picture.js"></script><script>const F=picture(document.getElementById('c'),{seconds:600,boil:12,step:12,depth:.7,shots:[{src:'tex.png',build:'line',from:0,to:600,camera:'push'}]});window.film={...F,seconds:6,draw:t=>F.draw(t<2?8+t:t<4?298+t:593+t)};</script>`);
        fs.writeFileSync(at(name, 'planned.json'), JSON.stringify([2, 4].map(t => ({ t, why: 'this test jumps to another minute of the shot here' }))));
        const r = node('render.mjs', [at(name, 'film.html'), at(name, 'v.mp4'), '--shape', '320x180', '--fps', '24', '--parts', at(name, 'parts'), '--chunk', '1']); if (r.code || !/6 pieces joined: 144 frames, every frame time even/.test(r.out)) throw Error(r.out); console.log('     ' + row(r, /graphics card|processor/)); return node('steady.mjs', [at(name, 'v.mp4')]) };
      const a = page('new', s => s), old = page('old', s => s.replace('*.0022*(1.-E(U))', '*.0022')); // the boil that never stopped, put back
      ok(a.code === 0 && /camera's path: steady/.test(a.out) && !/LOOK: wobblecheck/.test(a.out), 'a ten-minute single shot at 0:08, 5:00 and 9:57: no path, motion or wobble flag: ' + row(a, /Each part/)); ok(/LOOK: wobblecheck|FAIL: The camera/.test(old.out), 'the old boil put back is seen: ' + row(old, /Each part|FAIL/)) }
  }
} catch (e) { bad.push(e.message); console.log('FAIL ' + e.message) } finally { fs.rmSync(d, { recursive: true, force: true }) }
if (bad.length) { console.log(`steady-test: FAILED, ${bad.length}`); process.exit(2) } console.log('steady-test: ok' + (only ? ' (' + only + ')' : ''));
