// node tools/harness-test.mjs [--offline yes] : copies the skill alone to a folder with a space in its name and makes one of everything, as any assistant would
import { spawnSync } from 'child_process'; import { createRequire } from 'module'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url';
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'any harness ')), skill = path.join(root, 'odysseus'), S = f => path.join(skill, 'scripts', f);
fs.cpSync(new URL('../plugin/skills/odysseus', import.meta.url), skill, { recursive: true });
process.env.ODYSSEUS_BRAIN = path.join(root, 'brain'); // a throwaway brain: the harness never writes to the maker's own
let bad = 0;
const run = (name, want, ...a) => { const q = spawnSync(process.execPath, a, { cwd: root, encoding: 'utf8', timeout: 240000 }), t = q.stdout + q.stderr, ok = q.status === 0 && want.test(t); if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : '\n' + t.slice(-800)) };
const refuse = (name, want, ...a) => { const q = spawnSync(process.execPath, a, { cwd: root, encoding: 'utf8', timeout: 240000 }), t = q.stdout + q.stderr, ok = q.status !== 0 && want.test(t) && !/\n\s+at /.test(t); if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : '\n' + t.slice(-800)) };
{ // free real footage: search open archives for a script line, keep the source, author and licence, write the rights row
  const K = path.join(root, 'stock'), fx = path.join(K, 'fx'), pj = path.join(K, 'film'); fs.mkdirSync(fx, { recursive: true }); fs.mkdirSync(pj, { recursive: true });
  fs.writeFileSync(path.join(pj, 'project.json'), JSON.stringify({ title: 'Harbour', stage: 'make' }));
  const thumb = path.join(fx, 'thumb.jpg'); fs.writeFileSync(thumb, Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
  const u = 'file:///' + thumb.replace(/\\/g, '/');
  fs.writeFileSync(path.join(fx, 'commons.json'), JSON.stringify({ query: { pages: {
    1: { title: 'File:Harbour at dawn.webm', imageinfo: [{ url: u, thumburl: u, descriptionurl: 'https://commons.wikimedia.org/wiki/File:Harbour_at_dawn.webm', mime: 'video/webm', extmetadata: { LicenseShortName: { value: 'CC BY-SA 4.0' }, Artist: { value: '<a href="x">Jan Visser</a>' } } }] },
    2: { title: 'File:Harbour cranes.jpg', imageinfo: [{ url: u, thumburl: u, descriptionurl: 'https://commons.wikimedia.org/wiki/File:Harbour_cranes.jpg', mime: 'image/jpeg', extmetadata: { LicenseShortName: { value: 'CC BY-NC 2.0' }, Artist: { value: 'K. Lee' } } }] } } } }));
  fs.writeFileSync(path.join(fx, 'archive.json'), JSON.stringify({ response: { docs: [{ identifier: 'harbour1950', title: 'Harbour Life 1950', creator: 'City Film Unit', licenseurl: 'http://creativecommons.org/publicdomain/mark/1.0/' }, { identifier: 'nolicence', title: 'Old reel', creator: 'unknown' }] } }));
  fs.writeFileSync(path.join(fx, 'nasa.json'), JSON.stringify({ collection: { items: [{ data: [{ title: 'Port from orbit', nasa_id: 'iss001', center: 'JSC' }], links: [{ href: u }] }] } }));
  const env = { ...process.env, ODYSSEUS_STOCK_FIXTURES: fx, PEXELS_API_KEY: '', PIXABAY_API_KEY: '' };
  const st = (...a) => { const q = spawnSync(process.execPath, [S('stock.mjs'), ...a], { encoding: 'utf8', env, cwd: root }); return { code: q.status, out: q.stdout + q.stderr } };
  const T = (t, f) => { let ok = false; try { ok = !!f() } catch {} if (!ok) bad++; console.log((ok ? 'ok  ' : 'FAIL') + ' ' + t) };
  const s1 = st('search', 'harbour at dawn', '--project', pj, '--money', 'yes');
  T('stock: search lists the open archives with licence and author', () => s1.code === 0 && /Harbour at dawn/.test(s1.out) && /CC BY-SA 4\.0/.test(s1.out) && /Jan Visser/.test(s1.out) && /Harbour Life 1950/.test(s1.out) && /Port from orbit/.test(s1.out));
  T('stock: a non-commercial licence is marked when the film makes money, and an archive item with no licence is left out', () => /NC[^\n]*(not for a film that makes money|money)/i.test(s1.out) && !/Old reel/.test(s1.out));
  T('stock: sources needing a free key say how to add it', () => /PEXELS_API_KEY/.test(s1.out) && /PIXABAY_API_KEY/.test(s1.out));
  const t1 = st('take', pj, '1', '--line', 'The harbour wakes before the town does.');
  const rights = (() => { try { return fs.readFileSync(path.join(pj, 'rights.md'), 'utf8') } catch { return '' } })();
  T('stock: take saves the preview and writes the rights row with source, licence and credit', () => t1.code === 0 && fs.readdirSync(path.join(pj, 'assets', 'stock')).length === 1 && /\| [^|]*harbour[^|]* \| footage \| https:\/\/commons\.wikimedia\.org[^|]* \| CC BY-SA 4\.0 \|/i.test(rights) && /Jan Visser/.test(rights));
  T('stock: the pick is logged beside its script line', () => /The harbour wakes before the town does\./.test(fs.readFileSync(path.join(pj, 'stock', 'picks.md'), 'utf8')));
  const t2 = st('take', pj, '2');
  T('stock: taking a non-commercial pick for a money-making film is refused', () => t2.code === 2 && /NC|non-commercial/i.test(t2.out));
  run('stock: the rights sheet with the pick still passes its check', /./, S('rights.mjs'), '--check', path.join(pj, 'rights.md'));
}
fs.rmSync(root,{recursive:true,force:true,maxRetries:5,retryDelay:300});console.log(bad?bad+" failed":"all passed");process.exit(bad?1:0)