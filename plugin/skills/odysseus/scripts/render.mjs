// node render.mjs film.html picture.mp4 [--fps 24] [--hold 2] [--shape 16:9] [--still 3.5,8] [--parts <folder> [--chunk 5]]
// --blur 8 [--shutter 180]: real motion blur. Each frame is drawn 8 times across the time the shutter is open (180 = half a frame, as a film camera)
//   and the drawings are averaged, so fast moves smear the way a camera sees them. It costs 8 drawings a frame (estimate.mjs --blur 8 says how long).
//   A page that sets window.film.sample = s => {...} is told before each of the drawings which one it is: s.k of s.n, s.px and s.py (part of a pixel,
//   -0.5 to 0.5), s.lx and s.ly (a point on the lens, inside a circle of 1). Move the camera and the light by those and the average is true depth of
//   field, soft shadows and smooth edges (guides/three-quality.md). --shutter 0 keeps time still, for the lens and light alone.
// --crf 0: a picture that loses nothing (a big file), for finish.mjs to encode: the film is then encoded once, not twice
// --subs captions.ass: the captions burned in as the frames are encoded, so the picture is encoded once, not once more for the captions
// --parts renders in pieces of --chunk seconds and skips pieces already made: a restart (watch.mjs) carries on where it stopped. A film of
//   a minute or more does this by itself (in picture.mp4.parts, gone when the film is whole; --parts no turns it off);
//   the pieces are joined and the join is measured: every frame there, every frame time even.
//   --ranges 0-48,96-120: only these frames (from, up to), as pieces in --parts, not joined (assemble.mjs, around clips)
//   pieces made before the page or the settings changed are moved to old-<stamp>/ and made again
// Before a film is drawn, textfit.mjs reads its words at this shape, once a second: words under 3 to 1 against the flat colour behind them (4.5 to 1 for small words) stop the
//   render before it costs anything. --contrast off renders anyway (a watermark meant to be faint). Stills are not checked.
import './oops.js'; // plain-English errors
import { ffmpegHas } from './drawtext.mjs';
import { freshen, SCRIPTS } from './skillpin.mjs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { spawn, spawnSync } from 'child_process'; import fs from 'fs'; import { open, sizes, args, fileUrl } from './browser.mjs'; import { encode as settings, COLOUR } from './rates.mjs'; import { joinPieces } from './lossless.mjs';
const a = args(process.argv.slice(2)), [page, out] = a._;
// a saved film page can load three.js and models straight from the copy that made it: say so before that folder is gone
if (page && fs.existsSync(page) && fs.statSync(page).isFile()) { const t = fs.readFileSync(page, 'utf8'); if (freshen(t, path.dirname(path.resolve(page))) !== t) console.error(`${path.basename(page)} loads parts from an older copy of Odysseus. The exact replacements: node "${path.join(SCRIPTS, 'skillpin.mjs').replace(/\\/g, '/')}" old "${path.dirname(path.resolve(page)).replace(/\\/g, '/')}"`); }
if (!page || !out) { console.error('node render.mjs film.html picture.mp4 [--fps 24] [--hold 2] [--shape 16:9] [--still seconds,seconds]'); process.exit(1) }
const fps = +(a.fps || 24), hold = +(a.hold || 1), blur = Math.round(+(a.blur || 1)), shutter = +(a.shutter ?? 180), crf = +(a.crf ?? 16), [w, h] = sizes[a.shape || '16:9'] || a.shape.split('x').map(Number);
// drawing k of n: a spot in the pixel and a spot on the lens, spread evenly and the same in every frame, so nothing shimmers
const lens = (k, n) => { const part = v => v - Math.floor(v), a = k * 2.399963, r = Math.sqrt((k + .5) / n); return { k, n, px: +(part(.5 + k * .754878) - .5).toFixed(4), py: +(part(.5 + k * .56984) - .5).toFixed(4), lx: +(r * Math.cos(a)).toFixed(4), ly: +(r * Math.sin(a)).toFixed(4) } };
if (!(blur >= 1 && blur <= 64)) { console.error('--blur is how many drawings make one frame: a whole number from 2 to 64 (8 is usual).'); process.exit(1) }
if (!(crf >= 0 && crf <= 51)) { console.error('--crf is how hard the picture is squeezed: 16 (the usual) for a film to send, 0 for one that loses nothing and goes to finish.mjs next.'); process.exit(1) }
if (!(shutter >= 0 && shutter <= 360)) { console.error('--shutter is how long the shutter is open, in degrees of one frame: 0 to 360 (180 is usual; 0 keeps time still, for a page with film.sample).'); process.exit(1) }
if (blur > 1 && hold > 1) { console.error('--blur with --hold: a drawing held for several frames has no motion to blur. Use one or the other.'); process.exit(1) }
if ('contrast' in a && a.contrast !== 'off') { console.error('--contrast takes only "off": the check of pale words runs by itself before a film renders.'); process.exit(1) }
// Keep approval separate from capture. Compare decoded pixels, including the dimensions in the PAM header.
const sibling = out.replace(/\.png$/i, '.approved.png');
const golden = 'golden' in a ? a.golden : a.still && sibling !== out && fs.existsSync(sibling) && sibling;
if ('golden' in a && !golden) throw Error('Give --golden an approved PNG');
const times = typeof a.still === 'string' ? a.still.split(',') : [];
if ('still' in a && (!times.length || times.some(t => !/^(?:\d+\.?\d*|\.\d+)$/.test(t) || !Number.isFinite(Number(t))))) throw Error('Give a finite, non-negative --still time in seconds');
if (golden) {
  if (!/\.png$/i.test(out) || !/\.png$/i.test(golden) || times.length !== 1) throw Error('Use one --still time and PNG files for a golden frame');
  if (!fs.existsSync(golden)) throw Error('Missing approved frame: ' + golden);
  if (fs.existsSync(out)) {
    const ref = fs.statSync(golden, { bigint: true }), dest = fs.statSync(out, { bigint: true });
    if (ref.dev === dest.dev && ref.ino === dest.ino) throw Error('Choose a different output to protect the approved frame');
  }
}
function pixels(input, file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-f', 'image2pipe', '-c:v', 'png', '-i', '-', '-frames:v', '1', '-pix_fmt', 'rgba', '-c:v', 'pam', '-f', 'image2pipe', '-'], { input, maxBuffer: 128 << 20 });
  const end = r.stdout?.indexOf('ENDHDR\n');
  if (r.status !== 0 || !(end > 0)) throw Error('Could not read PNG pixels from ' + file);
  return { header: r.stdout.subarray(0, end), data: r.stdout.subarray(end + 7) };
}
const approval = golden && fs.readFileSync(golden);
if (a.subs && !fs.existsSync(a.subs)) { console.error('No captions file at ' + a.subs); process.exit(1) }
if (a.subs && !ffmpegHas('subtitles')) { console.error('The captions cannot be burned in: this ffmpeg has no subtitles filter (libass). Leave out --subs and upload the captions file beside the video, or install an ffmpeg built with libass (on a Mac: brew install ffmpeg-full)'); process.exit(1) }
if (a.ranges && !a.parts) { console.error('--ranges needs --parts <folder> to put the pieces in'); process.exit(1) }
const b = await open(fileUrl(page), w, h, { card: 'auto' }); console.log(b.drawn + '.');
try {
  if (a.still) { // one or many: --still 1,4.5,9 joins them in one sheet
    const ts = times, cols = Math.min(3, ts.length);
    let captured;
    if (ts.length === 1 && /\.png$/i.test(out)) {
      // Keep the original pixels and treat %d in the filename literally.
      await b.run(`Promise.resolve(film.draw(${+ts[0]})).then(paint)`);
      captured = await b.shot('png');
      // Replace the directory entry without following a link planted during capture.
      const temp = path.join(path.dirname(out), '.' + randomUUID() + '.tmp');
      fs.writeFileSync(temp, captured, { flag: 'wx' });
      try { fs.renameSync(temp, out) }
      catch (err) { fs.rmSync(temp, { force: true }); throw err }
    } else {
      const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-i', '-', '-vf', ts.length > 1 ? `scale=640:-2,tile=${cols}x${Math.ceil(ts.length / cols)}` : 'null', '-frames:v', '1', '-q:v', '3', out], { stdio: ['pipe', 'inherit', 'inherit'] });
      for (const s of ts) { await b.run(`Promise.resolve(film.draw(${+s})).then(paint)`); ff.stdin.write(await b.shot()) }
      ff.stdin.end(); const code = await new Promise(r => ff.once('exit', r));
      if (code !== 0) throw Error('Could not write the still frame');
    }
    console.log('wrote', out);
    if (golden) {
      const ref = pixels(approval, golden), current = pixels(captured, out);
      if (!ref.header.equals(current.header)) throw Error('Golden frame dimensions changed: ' + out);
      let changed = 0;
      for (let i = 0; i < ref.data.length; i += 4) if (ref.data.readUInt32LE(i) !== current.data.readUInt32LE(i)) changed++;
      if (changed) throw Error(`Golden frame at ${a.still}s: ${changed} pixels changed against ${golden}`);
      console.log(`Golden frame matches ${golden} at ${a.still}s`);
    }
  }
  else {
    if (a.contrast === 'off') console.log('Text contrast (textfit.mjs): off, as asked');
    else {
      const { read, judge } = await import('./textfit.mjs'), r = judge(await read(b, { step: 1 }), 1), low = r.bad.filter(x => x.kind === 'low contrast');
      console.log(r.texts ? `Text contrast (textfit.mjs): ${r.texts} text${r.texts === 1 ? '' : 's'} read, ${low.length} low, ${r.unmeasured} not measured${r.unmeasured ? ' (a picture, drawing or gradient behind them, or an outline or shadow on them: look at those yourself)' : ''}` : 'Text contrast (textfit.mjs): no words on the page to read. Words painted into a canvas are not seen here: ocr.mjs reads them in the finished film');
      for (const x of low.slice(0, 10)) console.log(`REFUSED ${x.at.toFixed(1)} s, low contrast: "${x.text.slice(0, 60)}" (${x.why})`);
      if (low.length) throw Error(`${low.length} piece${low.length === 1 ? '' : 's'} of text too pale to read (textfit.mjs read the page before any frame was drawn). Change the colour of the words or of what is behind them, or render as it is with --contrast off`);
    }
    const secs = await b.run('film.seconds'), n = Math.round(secs * fps), smooth = await b.run('!!film.smooth');
    const subs = a.subs ? path.resolve(a.subs) : null, auto = !a.parts && !a.still && secs >= 60; if (auto) a.parts = out + '.parts'; if (a.parts === 'no') a.parts = null;
    const encode = async (from, to, file) => { // frames [from, to) into one mp4, straight from the drawn pixels: the only lossy encode the picture gets
      // with --blur N the pipe carries N drawings a frame; tmix averages each run of N and select keeps the one that closes it
      const vf = [...(blur > 1 ? [`tmix=frames=${blur},select='eq(mod(n\,${blur})\,${blur - 1})',setpts=N/${fps}/TB`] : []), COLOUR, ...(subs ? [`setpts=PTS+${from}/${fps}/TB`, 'subtitles=' + path.basename(subs), `setpts=PTS-${from}/${fps}/TB`] : [])].join(',');
      // run in the captions' own folder, so no folder name has to be spelled inside the filter
      const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'png', '-framerate', String(fps * blur), '-i', '-', '-vf', vf, ...settings(fps, crf), '-f', 'mp4', path.resolve(file)], { stdio: ['pipe', 'inherit', 'inherit'], cwd: subs ? path.dirname(subs) : undefined });
      let last = -1, buf;
      for (let f = from; f < to; f++) {
        // film.smooth: the camera may move every frame while drawings are held (the page handles it)
        const g = hold > 1 && !smooth ? Math.floor(f / hold) * hold : f;
        if (blur > 1) for (let k = 0; k < blur; k++) { // the shutter opens at the frame's time and stays open shutter/360 of a frame
          await b.run(`window.film.sample&&film.sample(${JSON.stringify(lens(k, blur))}),Promise.resolve(film.draw(${(f + k / blur * shutter / 360) / fps})).then(paint)`); buf = await b.frame();
          if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r)); }
        else { if (g !== last) { await b.run(`Promise.resolve(film.draw(${g / fps})).then(paint)`); buf = await b.frame(); last = g }
        if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r)); }
        if (f % (fps * 5) === 0) console.log(`${(f / fps).toFixed(0)} of ${secs} s`);
      }
      ff.stdin.end(); const code = await new Promise(r => ff.once('exit', r)); if (code) throw Error('ffmpeg failed');
    };
    if (a.parts) { // --parts <folder>: render in pieces and skip the ones already made, so a restart carries on where it stopped
      fs.mkdirSync(a.parts, { recursive: true }); const per = Math.max(1, Math.round(+(a.chunk || (auto ? 10 : 5)) * fps)), list = [];
      // pieces made from an older page or other settings are moved aside, never stitched into the new film (idea from cinecode's capture.mjs)
      // the page, the code beside it, the pictures and fonts it names, the captions and the settings; not this project's own logs, which change every run
      const { createHash } = await import('crypto'), dir = path.dirname(page), hash = createHash('sha1'), text = fs.readFileSync(page, 'utf8'), OURS = /\.(build|estimate|captime|planned|heard|transcript)\.json$|^(project|times|mix|master|rate|words|shots|film-shots|rights)\.json$/i;
      let files = fs.readdirSync(dir).filter(f => (/\.(js|css|json)$/i.test(f) && !OURS.test(f) || /\.(png|jpe?g|webp|gif|svg|avif|woff2?|ttf|otf|glb|hdr)$/i.test(f) && text.includes(f)) && fs.statSync(path.join(dir, f)).isFile()).map(f => path.join(dir, f));
      // and what the page and its code name anywhere else: in a folder, above the page, or by a number put into the name (img/${i}.png)
      const MEDIA = /\.(png|jpe?g|webp|gif|svg|avif|woff2?|ttf|otf|glb|gltf|bin|hdr|csv|txt)$/i, NAME = /["'`(]\s*([^"'`()<>\n]{1,240}?\.(?:m?js|css|json|png|jpe?g|webp|gif|svg|avif|woff2?|ttf|otf|glb|gltf|bin|hdr|csv|txt|mp4|webm|mov))(?=[?#"'`)\s])/gi, PART = /["'`(]([\w@.+~/-]{3,})(?:\$\{|["'`]\s*\+)/g;
      const skip = new Set([page, out].map(f => path.resolve(f))), have = new Set([...files.map(f => path.resolve(f)), ...skip]), add = f => { f = path.resolve(f); if (have.has(f) || OURS.test(path.basename(f)) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return; have.add(f); files.push(f) };
      files.unshift(page);
      for (let i = 0; i < files.length; i++) { if (!/\.(html?|m?js|css|json)$/i.test(files[i])) continue; const t = fs.readFileSync(files[i], 'utf8'), at = [...new Set([path.dirname(files[i]), dir])];
        for (const [, n] of t.matchAll(NAME)) { let u = n; try { u = decodeURI(n) } catch { } for (const d of at) add(path.join(d, u)) }
        for (const [, n] of t.matchAll(PART)) for (const d of at) { const k = path.join(d, n + 'x').slice(0, -1), g = path.dirname(k + 'x'), stem = path.basename(k + 'x').slice(0, -1); if (fs.existsSync(g) && fs.statSync(g).isDirectory()) for (const f of fs.readdirSync(g)) if (f.startsWith(stem) && MEDIA.test(f)) add(path.join(g, f)) } }
      files = [...files.slice(0, 1), ...files.slice(1).sort()];
      for (const f of [...files, ...(subs ? [subs] : [])]) { const s = fs.statSync(f); hash.update(s.size > 1 << 26 ? `${f} ${s.size} ${s.mtimeMs}` : fs.readFileSync(f)) }
      hash.update(JSON.stringify([fps, hold, blur, shutter, w, h, b.drawn, 2, ...(crf === 16 ? [] : [crf])])); const stamp = hash.digest('hex').slice(0, 12), sf = `${a.parts}/stamp.txt`;
      const old = fs.existsSync(sf) ? fs.readFileSync(sf, 'utf8').trim() : null, made = fs.readdirSync(a.parts).filter(f => /^part_[\d_]+\.mp4$/.test(f));
      if (made.length && old !== stamp) { const aside = `${a.parts}/old-${old || 'unknown'}-${Date.now()}`; fs.mkdirSync(aside); for (const f of made) fs.renameSync(`${a.parts}/${f}`, `${aside}/${f}`); console.log(`the page or the settings changed since ${made.length} pieces were made: moved them to ${aside}, rendering again`) }
      fs.writeFileSync(sf, stamp);
      const spans = a.ranges ? String(a.ranges).split(',').map(r => r.split('-').map(Number)) : Array.from({ length: Math.ceil(n / per) }, (_, i) => [i * per, Math.min(n, (i + 1) * per)]);
      for (const [f, to] of spans) if (!(Number.isInteger(f) && to > f && to <= n)) throw Error(`--ranges ${f}-${to} is not inside the film's ${n} frames`);
      let kept = 0; for (const [f, to] of spans) {
        const p = `${a.parts}/part_${String(f).padStart(7, '0')}_${String(to).padStart(7, '0')}.mp4`; list.push(p);
        if (fs.existsSync(p) && fs.statSync(p).size > 0) { kept++; continue }
        await encode(f, to, p + '.tmp'); fs.renameSync(p + '.tmp', p); // a half-written piece never counts as done
      }
      if (kept) console.log(`${kept} of ${list.length} pieces were already made and were kept`);
      if (a.ranges) { console.log(`${list.length} pieces in ${a.parts}`); if (b.errors.length) throw Error('page errors: ' + b.errors.slice(0, 3).join(' | ')); await b.close(); process.exit(0) }
      const s = joinPieces(list, out); console.log(`${list.length} pieces joined: ${s.frames} frames, every frame time even, no seam`);
      if (auto) fs.rmSync(a.parts, { recursive: true, force: true });
    } else await encode(0, n, out);
    console.log('wrote', out, secs + ' s');
    // the build record: what this file was rendered from, so provenance.mjs check can refuse a hand-patched or stale export
    const kit = fs.existsSync(page.replace(/[^\\/]+$/, 'kit.js')) ? [page.replace(/[^\\/]+$/, 'kit.js')] : [];
    spawnSync(process.execPath, [new URL('./provenance.mjs', import.meta.url).pathname.replace(/^\/(\w:)/, '$1').replace(/%20/g, ' '), 'record', out, '--from', [page, ...kit].join(','), '--by', 'render.mjs'], { stdio: 'inherit' });
  }
  { const note = await b.run('window.film.note||""'); if (note) console.log(note) } // one line a page leaves for the log, such as the fonts it used
  if (b.errors.length) throw Error('page errors: ' + b.errors.slice(0, 3).join(' | '));
} finally { await b.close() }
