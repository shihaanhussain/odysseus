// A tiny driver for an installed Chrome or Edge. No packages to install.
import './oops.js'; // plain-English errors
import { spawn, spawnSync } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const env = process.env, home = os.homedir(), win = process.platform === 'win32';
const ls = d => { try { return fs.readdirSync(d).sort().reverse().map(x => path.join(d, x)) } catch { return [] } };
// a launcher script can point at a browser that was never installed (as /usr/bin/chromium does in some containers): such a script must answer --version
const runs = p => { if (win) return true; try { const fd = fs.openSync(p, 'r'), h = Buffer.alloc(2); fs.readSync(fd, h, 0, 2, 0); fs.closeSync(fd); if (h.toString() !== '#!') return true } catch { return true } return spawnSync(p, ['--version'], { stdio: 'ignore', timeout: 15000 }).status === 0 };
// the first Chrome, Edge or Chromium found: CHROME, the usual places, PATH, then Playwright and Puppeteer downloads
export function findBrowser({ requireChrome = false } = {}) {
  if (requireChrome) {
    if (!env.CHROME || !fs.statSync(env.CHROME, { throwIfNoEntry: false })?.isFile())
      throw Error('Set CHROME to the headless browser executable before running Studio tests.');
    return env.CHROME;
  }
  const spots = [env.CHROME, ...[env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean).flatMap(p => [p + '/Google/Chrome/Application/chrome.exe', p + '/Microsoft/Edge/Application/msedge.exe', p + '/Chromium/Application/chrome.exe']),
    ...['/Applications', home + '/Applications'].flatMap(p => [p + '/Google Chrome.app/Contents/MacOS/Google Chrome', p + '/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', p + '/Chromium.app/Contents/MacOS/Chromium']),
    ...(env.PATH || env.Path || '').split(path.delimiter).filter(Boolean).flatMap(p => ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'chrome', 'msedge'].map(n => path.join(p, n + (win ? '.exe' : ''))))];
  const exe = spots.find(p => p && fs.existsSync(p) && runs(p)); if (exe) return exe;
  for (const d of [env.PLAYWRIGHT_BROWSERS_PATH, home + '/.cache/ms-playwright', home + '/Library/Caches/ms-playwright', env.LOCALAPPDATA && env.LOCALAPPDATA + '/ms-playwright', home + '/.cache/puppeteer/chrome', home + '/.cache/puppeteer/chrome-headless-shell'].filter(Boolean))
    for (const v of ls(d)) for (const k of ls(v)) for (const n of ['chrome', 'chrome.exe', 'headless_shell', 'chrome-headless-shell', 'chrome-headless-shell.exe', 'Chromium.app/Contents/MacOS/Chromium', 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing']) if (fs.existsSync(path.join(k, n))) return path.join(k, n);
}
const HELP = 'It needs Chrome, Edge or Chromium. Set CHROME to its path, or run: npx playwright install chromium';
const NONE = install => `No way to have one here (ChatGPT, a bare container)? A 2D film drawn with kit.js plays without: ${install ? 'run ' + install + ', then ' : ''}set FILM_ENGINE=canvas and run this again. Only for a film you made or trust: without a browser, the page's code can do anything you can on this computer`;
// Which files a page may read: the folder it is in, its project (the folder with project.json, up to five up), this skill, what the script that opened it
// names (allow) and what the maker names in ODYSSEUS_FILM_FOLDERS. Never a whole drive or the home folder. With no project, what the page itself names in the
// folder above (../assets/a.png) opens too, and is said aloud: nothing else there does, and nothing at all where all sorts of files lie (Downloads, Desktop,
// the temporary folder). A page somebody sent must not reach the rest of the computer through it.
const SKILL = fileURLToPath(new URL('..', import.meta.url));
// a name that cannot be found as it is written (an accent written the other way) still lies in a folder that can: so a short Windows name or a link on the way to it is followed
const real = p => { try { return fs.realpathSync.native(p) } catch { const f = path.resolve(p), up = path.dirname(f); return up === f ? f : path.join(real(up), path.basename(f)) } };
const within = (d, f) => { const r = path.relative(d.normalize('NFC'), f.normalize('NFC')); /* an accent may be written as one sign or two: the same name */ return !r || (r !== '..' && !r.startsWith('..' + path.sep) && !path.isAbsolute(r)) };
const whole = d => path.dirname(d) === d || within(real(d), real(home)); // a drive, the folder of all users, the home folder itself
const mixed = d => whole(d) || real(d) === real(os.tmpdir()) || /^(\..*|temp|tmp|desktop|documents|downloads|pictures|videos|movies|music|onedrive.*|dropbox|appdata|library|windows|etc|var|users|home|root|volumes|mnt|media)$/i.test(path.basename(d));
// what a page, or a script or style beside it, names in the folder above: only those files and folders
const told = new Set(), text = f => { try { return fs.statSync(f).size < 2e7 ? fs.readFileSync(f, 'utf8') : '' } catch { return '' } };
function above(url, d, up) {
  const page = text(fileURLToPath(url.replace(/[?#].*$/s, ''))), near = [...page.matchAll(/["']([^"'\n:]{1,200}\.(?:m?js|css|json))["']/g)].map(m => path.resolve(d, m[1])).filter(f => within(d, f)), names = new Set();
  // inside quotes a name runs to the closing quote (photo (1).png, Ana's.png); without quotes it ends at a bracket or a quote
  const upTo = (q, x) => new RegExp(`^[^${/["'`]/.test(q) ? q : '"\'`()'}\\\\/?#<>\\n]{0,200}`).exec(x)[0];
  const addr = (q, x) => new RegExp(`^[^${/["'`]/.test(q) ? q : '"\'`()'}?#<>\\n]*`).exec(x)[0];
  // a full file: address is held against the folder by the place it leads to, not by its spelling: ~ may be written %7E, and a Mac's /var is /private/var
  // When neither spelling fits (the page came by one name, the file by a second, the place has a third), the file's own true place is asked, on this drive only; the folder then opens under that spelling too (same)
  const same = new Set(), inUp = x => { try { const f = fileURLToPath('file:///' + x), top = real(up), drive = p => path.parse(p).root.toLowerCase(); for (const u of [up, top]) if (within(u, f)) return path.relative(u, f).split(path.sep)[0];
    const r = [drive(up), drive(top)].includes(drive(f)) && real(f); if (r && r !== top && within(top, r)) { const [n, ...rest] = path.relative(top, r).split(path.sep), as = path.join(f, ...rest.map(() => '..')); if (fs.existsSync(as) && real(as) === path.join(top, n)) same.add(as); return n } } catch { } return '' };
  for (const t of [page, ...[...new Set(near)].slice(0, 50).map(text)]) for (const m of [...[...t.matchAll(/(["'`(=\s])\.\.[\\/]+/g)].map(m => [0, upTo(m[1], t.slice(m.index + m[0].length, m.index + m[0].length + 201))]), ...[...t.matchAll(/(^|[^])file:\/\/\//gi)].map(m => [0, encodeURIComponent(inUp(addr(m[1], t.slice(m.index + m[0].length, m.index + m[0].length + 1200))))])]) { let n = m[1].trim(); try { n = decodeURIComponent(n) } catch { } if (!/^\.*$/.test(n) && !/[\\/:]/.test(n) && path.join(up, n) !== d && fs.existsSync(path.join(up, n))) names.add(path.join(up, n)) }
  const L = [...names], say = L.map(f => path.basename(f)).join(', '); if (L.length && !told.has(say + up)) { told.add(say + up); console.error(`This page uses files from the folder above it, and may read them: ${say} (in ${up}).`) } return [...L, ...same];
}
// send: for a page that is packed to be sent (kit.mjs --export). What it names in the folder above is then left out: shown here is not the same as sent along
export function folders(url, allow = [], send = false) {
  const l = [SKILL, ...allow, ...(env.ODYSSEUS_FILM_FOLDERS || '').split(path.delimiter).filter(Boolean)];
  if (/^[a-z]:[\\/]/i.test(url)) url = pathToFileURL(url).href; // a plain Windows path, which the browser opens too
  if (/^file:/i.test(url)) { const d = path.dirname(fileURLToPath(url)), up = path.dirname(d); l.push(d); let x = d, i = 0; while (i < 6 && !whole(x) && !fs.existsSync(path.join(x, 'project.json'))) { x = path.dirname(x); i++ } if (i < 6 && !whole(x)) l.push(x); else if (!send && !mixed(up)) l.push(...above(url, d, up)) }
  return [...new Set(l.flatMap(d => [path.resolve(d), real(d)]))];
}
// a file: address inside those folders, links followed. A network share outside them is never touched, not even to look
const sure = p => { try { return fs.realpathSync.native(p) } catch { return null } }, at = new Map(), landed = f => { const d = path.dirname(f); if (!at.get(d)) at.set(d, sure(d)); try { if (fs.lstatSync(f).isSymbolicLink()) return sure(f) } catch { } return at.get(d) && path.join(at.get(d), path.basename(f)) }; // following links is slow, so once per folder; null when it cannot be told where a file really lies
const odd = f => win && f.slice(2).split(/[\\/]/).some(x => /[. ]$|:/.test(x)); // Windows opens "door." and "door " as door, and "a.txt::$DATA" as a.txt: such a name is not what it says
export function readable(url, roots) { let f; try { f = path.resolve(fileURLToPath(url.replace(/[?#].*$/s, ''))) } catch { return false } if (odd(f) || !roots.some(d => within(d, f))) return false; const r = landed(f); return !!r && roots.some(d => within(d, r)) }
// a file that is simply not there, in a folder that is not there: no answer, and no warning either
const absent = (url, roots) => { try { const f = path.resolve(fileURLToPath(url.replace(/[?#].*$/s, ''))); return !odd(f) && roots.some(d => within(d, f)) && !fs.existsSync(path.dirname(f)) } catch { return false } };
// Which addresses on the internet a page from this disk may open: the libraries and fonts our own pages and guides load, and what the maker names in
// ODYSSEUS_FILM_HOSTS (host names, or * for all). Without this, a page somebody sent could post what it read. A web page opened by its address is not held to it.
const LIBRARIES = ['cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'api.fontshare.com'];
const sites = url => { if (/^https?:/i.test(url)) return null; const own = (env.ODYSSEUS_FILM_HOSTS || '').toLowerCase().split(/[\s,;]+/).filter(Boolean).map(h => h.replace(/^\w+:\/\//, '').replace(/[:/].*$/, '')); return own.includes('*') ? null : [...LIBRARIES, ...own.filter(h => /^[a-z0-9.-]+$/.test(h))] };
// talks to the browser over a pipe, so it also works where the network is blocked
// On a Mac the browser asks the keychain for a key to its cookies before the first page opens; with no keychain, or one that asks first, it waits for an answer
// nobody can give. This profile is empty and deleted at the end, so it gets a stand-in key and never touches the maker's keychain
async function start(exe, w, h, extra, listen, card = env.FILM_GPU === '1', roots = [], hosts = null) {
  const dir = temp();
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-pipe', '--user-data-dir=' + dir, '--hide-scrollbars', '--mute-audio', '--disable-dev-shm-usage', '--disable-accelerated-2d-canvas', ...(card ? ['--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']), '--disable-extensions', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', ...(process.platform === 'darwin' ? ['--use-mock-keychain'] : []), '--disable-component-update', '--disable-features=NetworkTimeServiceQuerying', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--allow-file-access-from-files', '--force-device-scale-factor=1', `--window-size=${Math.max(w, 640)},${Math.max(h, 360)}`,
    ...(hosts ? ['--host-resolver-rules=MAP * ~NOTFOUND' + hosts.map(h => ' , EXCLUDE ' + h).join(''), '--force-webrtc-ip-handling-policy=disable_non_proxied_udp', '--webrtc-ip-handling-policy=disable_non_proxied_udp', '--no-proxy-server'] : []), ...extra, // no other name or number is found, whoever asks: the page, a worker, a socket, a call (the small headless browser reads the first name of that rule, installed Chrome the second), or the browser itself looking for a proxy
    'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], ...(win ? { env: { ...env, TEMP: dir, TMP: dir } } : process.platform === 'linux' && dir.length < 60 ? { env: { ...env, TMPDIR: dir } } : {}) }); // what the browser unpacks, and on Linux its own com.google.Chrome folder, goes inside the folder deleted at the end; a socket path on Linux may be 107 characters, on a Mac 103 with a long temporary folder to begin with
  const drop = () => { proc.kill('SIGKILL'); for (let i = 0, clean = 0; i < 20 && clean < 2; i++) { try { clean = fs.existsSync(dir) ? 0 : clean + 1; fs.rmSync(dir, { recursive: true, force: true }) } catch { clean = 0 } Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100) } }; // the browser's helpers can write the folder back once: it is gone when it stays gone
  process.once('exit', drop); // stopped half way: the same folder still goes
  const [tx, rx] = [proc.stdio[3], proc.stdio[4]]; tx.on('error', () => { }); rx.on('error', () => { });
  const gone = new Promise(r => { proc.once('exit', r); proc.once('error', r) });
  const close = async () => { process.off('exit', drop); proc.kill(); await Promise.race([gone, new Promise(r => setTimeout(r, 5000))]); for (let i = 0, clean = 0; i < 20 && clean < 2; i++) { try { clean = fs.existsSync(dir) ? 0 : clean + 1; fs.rmSync(dir, { recursive: true, force: true }) } catch { clean = 0 } if (clean < 2) await new Promise(r => setTimeout(r, 100)) } };
  let id = 0, sid, mine, parts = []; const wait = new Map(), errors = [];
  // every file a page asks for stops here first: the page's own, its frames', its workers' and those of any window it opens
  const WATCHED = ['file:*', ...(hosts ? ['http:*', 'https:*'] : [])].map(urlPattern => ({ urlPattern })), web = url => { try { return !hosts || hosts.includes(new URL(url).hostname) } catch { return false } };
  const refused = new Set(), guard = s => Promise.all([send('Fetch.enable', { patterns: WATCHED }, LIMIT, s), send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, LIMIT, s)].map(p => p.catch(() => { })));
  const ask = m => { const { requestId, request: { url } } = m.params, net = /^https?:/i.test(url), ok = net ? web(url) : readable(url, roots); send(ok ? 'Fetch.continueRequest' : 'Fetch.failRequest', ok ? { requestId } : { requestId, errorReason: 'AccessDenied' }, LIMIT, m.sessionId).catch(() => { }); if (!ok) net ? away(url) : absent(url, roots) || refuse(url) };
  const kept = [], away = url => { let h = url; try { h = new URL(url).hostname } catch { } if (refused.has(h)) return; refused.add(h); kept.push(`The page asked for an address on the internet, and it was not opened: ${url.slice(0, 200)}. If the film needs it, save the file beside the page, or name the site (ODYSSEUS_FILM_HOSTS=${h}) and run this again`); console.error(kept.at(-1) + '.') };
  const refuse = url => { if (!refused.has(url)) { refused.add(url); let f = url; try { f = fileURLToPath(url) } catch { } errors.push(`The page asked for a file outside its project, and it was not opened: ${f}. If it belongs to the film, copy it beside the page, or name its folder in ODYSSEUS_FILM_FOLDERS and run this again`); console.error(errors.at(-1) + '.') } };
  // a worker cannot be asked file by file, so it gets the folders as a list before its first line runs; one whose list is not taken, or whose own script lies outside, never runs
  const lit = d => pathToFileURL(d).href.replace(/\/$/, '').replace(/[\\:*?+(){}\[\]]/g, '\\$&').replace(/^file\\:/, 'file:') + '/*';
  const fence = async (s, url) => { if (/^file:/i.test(url) && !readable(url, roots)) { refuse(url); return false }
    try { await send('Network.enable', {}, LIMIT, s); await send('Network.setBlockedURLs', { urlPatterns: [...roots.map(d => ({ urlPattern: lit(d), block: false })), { urlPattern: 'file:///*', block: true }, { urlPattern: 'file://*/*', block: true }, ...(hosts ? [...hosts.flatMap(h => ['http', 'https'].map(p => ({ urlPattern: `${p}://${h}:*/*`, block: false }))), { urlPattern: 'http://*:*/*', block: true }, { urlPattern: 'https://*:*/*', block: true }] : [])] }, LIMIT, s); return true } catch { return send('Network.setBlockedURLs', { urls: ['file:*', ...(hosts ? ['http*'] : [])] }, LIMIT, s).then(() => true, () => false) } };
  const joined = async m => { const { sessionId: s, targetInfo: { targetId, type, url } } = m.params; if (targetId === mine) return; const [ok] = await Promise.all([/worker/.test(type) ? fence(s, url) : true, guard(s)]); if (ok) await send('Runtime.runIfWaitingForDebugger', {}, LIMIT, s).catch(() => { }) };
  const got = m => { if (m.method === 'Fetch.requestPaused') return ask(m); if (m.method === 'Target.attachedToTarget') return joined(m); if (hosts && /^Network\.(requestWillBeSent|webSocketCreated)$/.test(m.method)) { const u = m.params.url || m.params.request?.url || ''; if (/^(https?|wss?):/i.test(u) && !web(u)) away(u) } if (m.sessionId && sid && m.sessionId !== sid && !m.id) return; if (m.id) { const p = wait.get(m.id); wait.delete(m.id); if (p) m.error ? p[1](Error(m.error.message)) : p[0](m.result) } else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); else if (m.method === 'Inspector.targetCrashed') fail('the page crashed'); if (!m.id && listen) listen(m) };
  rx.on('data', d => { for (let k; (k = d.indexOf(0)) >= 0; d = d.subarray(k + 1)) { parts.push(d.subarray(0, k)); const t = Buffer.concat(parts).toString(); parts = []; got(JSON.parse(t)) } if (d.length) parts.push(d) });
  const fail = t => { for (const p of wait.values()) p[1](Error(t)); wait.clear() };
  let dead = false; gone.then(() => { dead = true; fail('browser closed') });
  const LIMIT = 1000 * +(env.FILM_CDP_TIMEOUT || 180);
  const capture = async params => { for (let i = 0; ; i++) { try { return await send('Page.captureScreenshot', params, Math.min(LIMIT, 30000)) } catch (e) { if (i >= 2 || !/did not answer/.test(e.message)) throw e; await send('Runtime.evaluate', { expression: 'new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))', awaitPromise: true }).catch(() => { }); } } };
  const send = (method, params = {}, limit = LIMIT, to = sid) => new Promise((a, b) => { if (dead) return b(Error('browser closed')); const n = ++id, tm = setTimeout(() => { if (wait.delete(n)) b(Error(`the browser did not answer ${method} in ${limit / 1000} s (a busy machine, or a page that never finishes a frame). FILM_CDP_TIMEOUT raises the limit`)) }, limit); tm.unref?.(); wait.set(n, [v => { clearTimeout(tm); a(v) }, e => { clearTimeout(tm); b(e) }]); tx.write(JSON.stringify({ id: n, method, params, ...(to ? { sessionId: to } : {}) }) + '\0') });
  const limit = (p, t) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Error('browser did not answer')), t).unref())]);
  try {
    const { targetId } = await limit(send('Target.createTarget', { url: 'about:blank' }), 20000);
    mine = targetId; sid = (await limit(send('Target.attachToTarget', { targetId, flatten: true }), 10000)).sessionId;
    await limit(send('Fetch.enable', { patterns: WATCHED }), 10000); if (hosts) await limit(send('Network.enable'), 10000); await limit(send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }), 10000);
    await limit(send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true, filter: [{ type: 'browser', exclude: true }, { type: 'tab', exclude: true }, {}] }, LIMIT, ''), 10000);
    await limit(send('Runtime.evaluate', { expression: '1' }), 10000);
  } catch (e) { await close(); throw e }
  return { send, capture, errors, close, kept };
}
// is there a graphics card to try? Linux shows one as a device file; Windows and macOS are asked through the browser itself
const cardLikely = () => { if (process.platform !== 'linux') return true; try { return fs.readdirSync('/dev/dri').some(f => /^renderD/.test(f)) } catch { return fs.existsSync('/dev/nvidia0') } };
export const software = name => !name || /swiftshader|llvmpipe|softpipe|software|basic render|warp/i.test(name);
const NAME = "(()=>{try{const g=document.createElement('canvas').getContext('webgl2'),x=g&&g.getExtension('WEBGL_debug_renderer_info');return g?String(g.getParameter(x?x.UNMASKED_RENDERER_WEBGL:g.RENDERER)):''}catch(e){return ''}})()";
// card: 'auto' (render.mjs) uses the graphics card where there is one and the processor where there is none, and says which.
// FILM_GPU=1 asks for the card, FILM_GPU=0 for the processor (the same picture byte for byte on every computer).
export async function open(url, w, h, { card = null, allow = [] } = {}) {
  // FILM_ENGINE=canvas plays 2D pages without a browser. Never by itself: nothing then stands between the page's code and this computer (canvas.mjs)
  const roots = folders(url, allow), hosts = sites(url), canvas = env.FILM_ENGINE === 'canvas', exe = canvas ? null : findBrowser();
  if (!exe) { const { openCanvas, canvasLib, INSTALL } = await import('./canvas.mjs'); if (canvas) return openCanvas(url, w, h, f => readable(pathToFileURL(f).href, roots)); throw Error('No browser found. ' + HELP + '. ' + NONE(canvasLib() ? '' : INSTALL)) }
  // inside a container or another program's sandbox the browser cannot start its own; it only opens the local film page
  const asked = env.FILM_GPU === '1' ? true : env.FILM_GPU === '0' || card !== 'auto' ? false : null, up = on => start(exe, w, h, [], undefined, on, roots, hosts).catch(() => start(exe, w, h, ['--no-sandbox'], undefined, on, roots, hosts));
  let drawn = asked === false ? 'Drawn on the processor' + (env.FILM_GPU === '0' ? ', as FILM_GPU=0 asks' : '') : 'No graphics card was found on this computer: drawn on the processor, the same picture but slower';
  const first = async () => { if (asked === false || (asked === null && !cardLikely())) return up(false);
    const s = await up(true).catch(e => { if (asked) throw e; return null }), name = s && (await s.send('Runtime.evaluate', { expression: NAME, returnByValue: true }).catch(() => null))?.result?.value;
    if (s && !software(name)) { drawn = 'Drawn on the graphics card: ' + name; return s } if (asked && s) { drawn = `FILM_GPU=1 asks for the graphics card, but the browser draws with ${name || 'none'}: no card was used`; return s } if (s) await s.close(); return up(false) };
  const st = await first().catch(async e => { const { canvasLib, INSTALL } = await import('./canvas.mjs'); throw Error(`${exe} did not start (${e.message}). If this tool runs commands in a sandbox, allow this command to run outside it. ${HELP}. ${NONE(canvasLib() ? '' : INSTALL)}`) });
  const { send, capture, errors, close, kept } = st;
  const run = async expression => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value };
  // the film’s own size is set on the page; the window round it is never tiny: a tiny one paints slowly, and on some Macs not at all
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  for (let i = 0; ; i++) { if (errors.length) { await close(); throw Error(errors[0]) } if (await run('!!(window.film&&document.readyState==="complete")').catch(() => false)) break; if (i > 150) { await close(); throw Error('the page never set window.film' + (kept.length ? '. ' + kept[0] : '')) } await new Promise(r => setTimeout(r, 100)) }
  await run('Promise.all([document.fonts.ready, window.film.ready]).then(()=>1)');
  // wait until the drawing has reached the screen, otherwise the shot can be the frame before
  await run('window.paint=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1)))),1');
  // a card that says it is there and never paints (a virtual Mac's, a broken driver) would hang the whole film: the processor draws it instead
  if (asked === null && !/processor/i.test(drawn)) { const wait = +(env.FILM_PAINT_TIMEOUT || 15), ok = wait > 0 && await Promise.race([run('paint()').then(() => true, () => false), new Promise(r => setTimeout(() => r(false), 1000 * wait))]); // 0: as if the card were dead, for the tests
    if (!ok) { await close(); const again = await open(url, w, h, { card: null, allow }); again.drawn = 'The graphics card did not paint a frame: drawn on the processor, the same picture but slower'; return again } }
  // shot: a small JPEG for sheets and looks; frame: every pixel as drawn, for the film itself (a JPEG first was one encode too many)
  return { run, errors, close, drawn, shot: async format => Buffer.from((await capture(format === 'png' ? { format } : { format: 'jpeg', quality: 95 })).data, 'base64'), frame: async () => Buffer.from((await capture({ format: 'png', optimizeForSpeed: true })).data, 'base64') };
}
// any web page (not a film page): init scripts run before the page's own, busy() counts requests still loading,
// shot(clip) takes a PNG of part of the page. Used by framestudy.mjs capture.
export async function openPage(url, w, h, { init = [], args: extra = [], features = [], requireChrome = false, allow = [] } = {}) {
  const exe = findBrowser({ requireChrome }); if (!exe) throw Error('No browser found. ' + HELP);
  const loading = new Set(), listen = m => { const id = m.params?.requestId; if (m.method === 'Network.requestWillBeSent') loading.add(id); else if (m.method === 'Network.loadingFinished' || m.method === 'Network.loadingFailed') loading.delete(id) };
  const card = env.FILM_GPU === '1', roots = folders(url, allow), hosts = sites(url), st = await start(exe, w, h, extra, listen, card, roots, hosts).catch(() => start(exe, w, h, [...extra, '--no-sandbox'], listen, card, roots, hosts)).catch(e => { throw Error(`${exe} did not start (${e.message}). If this tool runs commands in a sandbox, allow this command to run outside it. ${HELP}`) });
  const { send, capture, errors, close } = st;
  const run = async expression => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value };
  try {
    await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    if (features.length) await send('Emulation.setEmulatedMedia', { features });
    for (const source of init) await send('Page.addScriptToEvaluateOnNewDocument', { source });
    await send('Page.navigate', { url });
    for (let i = 0; ; i++) { if (await run('document.readyState==="complete"').catch(() => false)) break; if (i > 300) throw Error('the page did not finish loading in 30 s: ' + url); await new Promise(r => setTimeout(r, 100)) }
    await run('document.fonts.ready.then(()=>1)');
  } catch (e) { await close(); throw e }
  return { run, send, errors, close, busy: () => loading.size, shot: async clip => Buffer.from((await capture({ format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}), captureBeyondViewport: false })).data, 'base64') };
}
export const sizes = { '16:9': [1920, 1080], '9:16': [1080, 1920], '1:1': [1080, 1080], '4:5': [1080, 1350], '4:3': [1440, 1080] };
export function args(list) { const a = { _: [] }; for (let i = 0; i < list.length; i++) list[i].startsWith('--') ? a[list[i].slice(2)] = list[++i] : a._.push(list[i]); return a }
// the system's temporary folder, or the current one where a sandbox blocks it
export function temp() { for (const d of [os.tmpdir(), '.']) try { return path.resolve(fs.mkdtempSync(path.join(d, 'film-'))) } catch { } throw Error('This command may not write files. If commands run in a sandbox, allow this one to run outside it.') }
// what earlier headless browsers left in the temporary folder: how many folders and about how big (a sample of 40, measured). Deletes nothing
export function leftovers(dir = os.tmpdir()) {
  let l = []; try { l = fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory() && /^(scoped_dir\d+_\d+|chrome_chrome_url_fetcher_\d+_\d+|chrome_url_fetcher_\d+_\d+)$/.test(e.name)).map(e => path.join(dir, e.name)) } catch { }
  const size = d => { let n = 0; try { for (const e of fs.readdirSync(d, { withFileTypes: true })) n += e.isDirectory() ? size(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size } catch { } return n };
  const step = Math.max(1, Math.floor(l.length / 40)), some = l.filter((_, i) => i % step === 0); return { n: l.length, bytes: some.length ? Math.round(some.reduce((a, d) => a + size(d), 0) / some.length * l.length) : 0 };
}
// stops in plain words when a file is missing, or a tool is
export function need(...files) { for (const f of files) if (f && !fs.existsSync(f)) throw Error('File not found: ' + path.resolve(f)) }
for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, x => { console.error(x?.code === 'ENOENT' && /^spawn/.test(x.syscall || '') ? x.path + ' is not installed. Run doctor.mjs to see how to get it.' : x?.message || String(x)); process.exit(1) });
export const fileUrl = f => { need(f); return pathToFileURL(path.resolve(f)).href };
