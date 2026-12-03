// A tiny driver for an installed Chrome or Edge. No packages to install.
import { spawn } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path';
const spots = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'];
export async function open(url, w, h) {
  const exe = spots.find(p => p && fs.existsSync(p));
  if (!exe) throw Error('Chrome or Edge not found. Set CHROME to its path.');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'film-'));
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--hide-scrollbars', '--mute-audio', '--disable-accelerated-2d-canvas', ...(process.env.FILM_GPU === '1' ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']), '--no-first-run', '--allow-file-access-from-files', '--force-device-scale-factor=1', `--window-size=${w},${h}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const close = () => new Promise(r => { proc.once('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch { } r() }); proc.kill() });
  const ws = await new Promise((ok, no) => { let s = ''; proc.stderr.on('data', d => { s += d; const m = s.match(/ws:\/\/[^\s]+/); if (m) ok(m[0]) }); proc.once('exit', () => no(Error('browser closed'))); setTimeout(() => no(Error('browser did not start')), 20000) });
  const port = new URL(ws).port, tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
  const sock = new WebSocket(tab.webSocketDebuggerUrl); await new Promise(r => sock.onopen = r);
  let id = 0; const wait = new Map(), errors = [];
  sock.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const p = wait.get(m.id); wait.delete(m.id); m.error ? p[1](Error(m.error.message)) : p[0](m.result) } else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text) };
  const send = (method, params = {}) => new Promise((a, b) => { wait.set(++id, [a, b]); sock.send(JSON.stringify({ id, method, params })) });
  const run = async expression => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  for (let i = 0; ; i++) { if (errors.length) { await close(); throw Error(errors[0]) } if (await run('!!(window.film&&document.readyState==="complete")').catch(() => false)) break; if (i > 150) { await close(); throw Error('the page never set window.film') } await new Promise(r => setTimeout(r, 100)) }
  await run('Promise.all([document.fonts.ready, window.film.ready]).then(()=>1)');
  // wait until the drawing has reached the screen, otherwise the shot can be the frame before
  await run('window.paint=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1)))),1');
  return { run, errors, close, shot: async () => Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 95 })).data, 'base64') };
}
export const sizes = { '16:9': [1920, 1080], '9:16': [1080, 1920], '1:1': [1080, 1080], '4:5': [1080, 1350], '4:3': [1440, 1080] };
export function args(list) { const a = { _: [] }; for (let i = 0; i < list.length; i++) list[i].startsWith('--') ? a[list[i].slice(2)] = list[++i] : a._.push(list[i]); return a }
export const fileUrl = f => new URL('file:///' + path.resolve(f).replace(/\\/g, '/')).href;
