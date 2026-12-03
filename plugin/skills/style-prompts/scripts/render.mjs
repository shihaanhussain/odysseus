// node render.mjs film.html picture.mp4 [--fps 24] [--hold 2] [--shape 16:9] [--still 3.5,8]
import { spawn } from 'child_process'; import fs from 'fs'; import { open, sizes, args, fileUrl } from './browser.mjs';
const a = args(process.argv.slice(2)), [page, out] = a._;
if (!page || !out) { console.error('node render.mjs film.html picture.mp4 [--fps 24] [--hold 2] [--shape 16:9] [--still seconds,seconds]'); process.exit(1) }
const fps = +(a.fps || 24), hold = +(a.hold || 1), [w, h] = sizes[a.shape || '16:9'] || a.shape.split('x').map(Number);
const b = await open(fileUrl(page), w, h);
try {
  if (a.still) { // one or many: --still 1,4.5,9 joins them in one sheet
    const ts = a.still.split(','), cols = Math.min(3, ts.length), ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-i', '-', '-vf', ts.length > 1 ? `scale=640:-2,tile=${cols}x${Math.ceil(ts.length / cols)}` : 'null', '-frames:v', '1', '-q:v', '3', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (const s of ts) { await b.run(`Promise.resolve(film.draw(${+s})).then(paint)`); ff.stdin.write(await b.shot()) }
    ff.stdin.end(); await new Promise(r => ff.once('exit', r)); console.log('wrote', out);
  }
  else {
    const secs = await b.run('film.seconds'), n = Math.round(secs * fps);
    const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-', '-c:v', 'libx264', '-crf', '15', '-preset', 'medium', '-pix_fmt', 'yuv420p', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    let last = -1, buf;
    for (let f = 0; f < n; f++) {
      // film.smooth: the camera may move every frame while drawings are held (the page handles it)
      const g = hold > 1 && !(await b.run('!!film.smooth')) ? Math.floor(f / hold) * hold : f;
      if (g !== last) { await b.run(`Promise.resolve(film.draw(${g / fps})).then(paint)`); buf = await b.shot(); last = g }
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if (f % (fps * 5) === 0) console.log(`${(f / fps).toFixed(0)} of ${secs} s`);
    }
    ff.stdin.end(); const code = await new Promise(r => ff.once('exit', r)); if (code) throw Error('ffmpeg failed');
    console.log('wrote', out, secs + ' s');
  }
  if (b.errors.length) throw Error('page errors: ' + b.errors.slice(0, 3).join(' | '));
} finally { await b.close() }
