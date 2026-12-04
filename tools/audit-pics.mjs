// Pictures for the styles added in 2.32.0, all made in code from the library's own pictures:
// type, transition, logo and hook styles are drawn in tools/audit-pics.html; colour grades and the luma fade are made with ffmpeg.
// Run: node tools/audit-pics.mjs [slug ...]
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawnSync } from 'child_process'; import { fileURLToPath } from 'url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), img = f => path.join(root, 'docs/img', f + '.jpg');
import { open, fileUrl } from '../plugin/skills/style-prompts/scripts/browser.mjs';
const only = process.argv.slice(2), want = s => !only.length || only.includes(s);
const ff = (args) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { encoding: 'utf8' }); if (r.status) throw Error(r.stderr) };
const out = s => ['-vf', 'scale=960:540', '-q:v', '3', img(s)];

// colour grades: a filter on a picture that shows skin, sky or shadow
const grades = {
  'two-strip-technicolor': ['food-documentary', "colorchannelmixer=rr=1:rg=0:rb=0:gr=0.1:gg=0.55:gb=0.35:br=0.05:bg=0.55:bb=0.4,eq=saturation=1.25:contrast=1.05,colorbalance=rm=0.05:bh=-0.03"],
  'sepia-toned-print': ['italian-neorealism', "colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131,curves=all='0/0.08 0.5/0.48 1/0.94',vignette=PI/5"],
  'green-tint-grade': ['nordic-noir', "eq=saturation=0.55:contrast=1.12,colorbalance=rs=-0.08:gs=0.1:bs=-0.04:rm=-0.08:gm=0.14:bm=-0.06:rh=-0.06:gh=0.1:bh=-0.08"],
  'desaturated-war-grade': ['terrence-malick-magic-light', "eq=saturation=0.22:contrast=1.35:brightness=-0.04,colorbalance=bs=0.08:bm=0.05:rh=-0.02,noise=alls=10:allf=t"],
  'split-tone-grade': ['perfume-commercial', "eq=saturation=0.75,curves=all=0/0.02 0.25/0.18 1/1,colorbalance=rs=-0.25:gs=0:bs=0.4:rm=-0.03:bm=0.05:rh=0.15:gh=0.05:bh=-0.2"],
  'faded-matte-grade': ['new-hollywood', "curves=all='0/0.16 0.5/0.5 1/0.88',eq=saturation=0.68,colorbalance=rh=0.03:bs=0.04,noise=alls=6:allf=t"],
  'seventies-warm-grade': ['terrence-malick-magic-light', "colorbalance=rs=0.06:gs=0.02:bs=-0.1:rm=0.08:gm=0.04:bm=-0.14:rh=0.06:gh=0.03:bh=-0.12,hue=h=-8:s=0.85,curves=all='0/0.06 1/0.93',gblur=sigma=0.6,noise=alls=9:allf=t"],
  'cold-clinical-grade': ['korean-thriller', "eq=saturation=0.35:contrast=1.15:brightness=0.06,colorbalance=rs=-0.06:bs=0.12:rm=-0.08:bm=0.1:rh=-0.06:bh=0.08"],
};
for (const [s, [base, vf]] of Object.entries(grades)) if (want(s)) { ff(['-i', img(base), '-vf', vf + ',scale=960:540', '-q:v', '3', img(s)]); console.log('docs/img/' + s + '.jpg') }
// luma fade: the macro leaf shows first where the perfume picture is brightest
if (want('luma-fade')) {
  ff(['-i', img('perfume-commercial'), '-i', img('macro'), '-filter_complex', "[0]scale=1920:1080,setsar=1,format=yuv444p,split[a][m];[1]scale=1920:1080,setsar=1,format=yuv444p[b];[m]format=gray,curves=all='0/0 0.55/0 0.75/1 1/1',gblur=sigma=6,format=yuv444p[k];[a][b][k]maskedmerge,format=yuv420p,scale=960:540", "-q:v", "3", img("luma-fade")]);
  console.log('docs/img/luma-fade.jpg');
}

// the rest are drawn in the page
const b = await open(fileUrl(path.join(root, 'tools/audit-pics.html')), 1920, 1080);
try {
  const slugs = (await b.run('film.slugs')).filter(want);
  for (const s of slugs) {
    await b.run(`Promise.resolve(film.draw(${JSON.stringify(s)})).then(paint)`);
    const tmp = path.join(os.tmpdir(), 'audit-' + s + '.jpg'); fs.writeFileSync(tmp, await b.shot());
    ff(['-i', tmp, ...out(s)]); fs.rmSync(tmp); console.log('docs/img/' + s + '.jpg');
  }
  if (b.errors.length) console.error(b.errors.join('\n'));
} finally { await b.close() }
