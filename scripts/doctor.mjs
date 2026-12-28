// node doctor.mjs : what works on this machine, with how to get the rest
import './oops.js'; // plain-English errors
import { SCRIPTS, olderBeside } from './skillpin.mjs';
import { spawnSync } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { findBrowser, open, fileUrl, temp, leftovers } from './browser.mjs';
const say = (ok, what, fix) => { console.log((ok ? 'ok   ' : 'MISSING ') + what + (ok ? '' : ': ' + fix)); return ok };
const has = c => !spawnSync(c, ['-version'], { stdio: 'ignore' }).error;
say(+process.versions.node.split('.')[0] >= 18, 'Node ' + process.versions.node, 'needs 18 or newer');
const ff = say(has('ffmpeg') && has('ffprobe'), 'ffmpeg and ffprobe', 'install ffmpeg (winget install ffmpeg, brew install ffmpeg, apt-get install ffmpeg)');
let br = false, cv = false; const { canvasLib, INSTALL } = await import('./canvas.mjs');
// a browser's very first start on a cold machine can take longer than its answer limit: one more try before calling it missing
const probe = async () => { const dir = temp(), f = path.join(dir, 'a.html'); process.once('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }) } catch { } }); fs.writeFileSync(f, '<canvas></canvas><script>window.film={seconds:1,draw(){}}</script>'); try { const b = await open(fileUrl(f), 320, 180); const ok = (await b.shot()).length > 100; await b.close(); return [b, ok] } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } };
// and never longer than this in all: a browser that starts and then waits for something would hold the whole first look-around (wake.mjs)
const most = +process.env.FILM_CDP_TIMEOUT || 90; let clock; const soon = p => Promise.race([p, new Promise((_, no) => { clock = setTimeout(() => no(Error(`it opened no page in ${most} s. Look for a window that asks something, close heavy programs, and run this again. FILM_CDP_TIMEOUT=${most * 2} waits longer`)), 1000 * most) })]).finally(() => clearTimeout(clock));
const tries = async () => { let r; try { r = await probe() } catch (e) { if (!/did not (answer|start)/.test(e.message)) throw e; console.log('...the browser was slow to start, trying once more'); r = await probe() } return r };
try { const [b, ok] = await soon(tries()); if (b.engine === 'canvas') cv = ok; else br = say(ok, 'browser ' + findBrowser(), '') } catch (e) { say(false, 'browser', e.message) }
// no browser: 2D films drawn with kit.js still render, on a canvas from npm, when the maker sets FILM_ENGINE=canvas
if (!br) cv = say(cv || !!canvasLib(), 'no-browser renderer (@napi-rs/canvas): films drawn with kit.js', 'run ' + INSTALL);
const mp4 = ff && (br || cv);
console.log(`Search, prompts and plans: yes. film.html pages: yes. MP4 films: ${!mp4 ? 'no, not yet' : br ? 'yes' : 'yes for films drawn with kit.js (2D), with FILM_ENGINE=canvas set, and only a film you made or trust: without a browser its code can do anything you can on this computer. Not for film.mjs pages, which need WebGL'}.`);
if (!mp4) console.log('Until that is fixed, give the user film.html and say it is not an MP4. Do not draw the film again in other code (Python, Pillow, a new canvas): that loses the style.');
{ const l = leftovers(); if (l.bytes > 5e9) console.log(`\nEarlier browser runs left ${l.n.toLocaleString('en')} folders, about ${Math.round(l.bytes / 1e9)} GB, in ${os.tmpdir()} (names starting scoped_dir). Nothing uses them once the browser is closed. Ask the maker before deleting any; nothing was deleted.`) }
{ const n = olderBeside(); if (n) console.log(`\n${n} older cop${n > 1 ? 'ies' : 'y'} of Odysseus sit${n > 1 ? '' : 's'} beside the current one; none is deleted. To list what still points at one (settings, hooks, a project): node "${path.join(SCRIPTS, 'skillpin.mjs').replace(/\\/g, '/')}" old <folder>`); }
// facts that go out of date: say which ones are due for a check (scripts/fresh.json)
try { const F = JSON.parse(fs.readFileSync(new URL('./fresh.json', import.meta.url), 'utf8')), now = Date.now(), due = F.items.filter(i => (now - Date.parse(i.checked)) / 864e5 > i.days);
  console.log(due.length ? `\nOut of date (${due.length} of ${F.items.length}): check these before trusting them, then update the date in scripts/fresh.json:\n` + due.map(i => `  ${i.what}: last checked ${i.checked}, in ${i.where}. Re-check: ${i.recheck}`).join('\n') : `\nAll ${F.items.length} fast-changing facts were checked within their time (scripts/fresh.json).`) } catch (e) { console.log('fresh.json unreadable: ' + e.message) }
if (!br) process.stdout.write('', () => process.exit()); // a browser that hangs is still running: it is closed here, or this would never end
