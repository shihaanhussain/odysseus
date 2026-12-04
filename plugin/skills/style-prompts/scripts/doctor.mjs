// node doctor.mjs : what works on this machine, with how to get the rest
import { spawnSync } from 'child_process'; import fs from 'fs'; import path from 'path'; import { findBrowser, open, fileUrl, temp } from './browser.mjs';
const say = (ok, what, fix) => { console.log((ok ? 'ok   ' : 'MISSING ') + what + (ok ? '' : ': ' + fix)); return ok };
const has = c => !spawnSync(c, ['-version'], { stdio: 'ignore' }).error;
say(+process.versions.node.split('.')[0] >= 18, 'Node ' + process.versions.node, 'needs 18 or newer');
const ff = say(has('ffmpeg') && has('ffprobe'), 'ffmpeg and ffprobe', 'install ffmpeg (winget install ffmpeg, brew install ffmpeg, apt-get install ffmpeg)');
let br = false;
try { const dir = temp(), f = path.join(dir, 'a.html'); fs.writeFileSync(f, '<canvas></canvas><script>window.film={seconds:1,draw(){}}</script>'); const b = await open(fileUrl(f), 320, 180); br = (await b.shot()).length > 100; await b.close(); fs.rmSync(dir, { recursive: true, force: true }); say(br, 'browser ' + findBrowser(), '') } catch (e) { say(false, 'browser', e.message) }
console.log(`Search, prompts and plans: yes. film.html pages: yes. MP4 films: ${ff && br ? 'yes' : 'no, not yet'}.`); if (!(ff && br)) console.log('Until that is fixed, give the user film.html and say it is not an MP4. Do not draw the film again in other code (Python, Pillow, a new canvas): that loses the style.');
