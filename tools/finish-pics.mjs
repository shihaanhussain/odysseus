// Makes the pictures in the colour and captions guides, all in code: a grading plate drawn with kit.js (finish-plate.html),
// graded with every look of grade.mjs, its scopes, and every caption style of captions.mjs. Run: node tools/finish-pics.mjs
import fs from 'fs'; import os from 'os'; import path from 'path'; import { spawnSync } from 'child_process'; import { fileURLToPath } from 'url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), S = path.join(root, 'plugin/skills/style-prompts/scripts'), out = path.join(root, 'docs/img/finish');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'finpics-')), T = f => path.join(tmp, f);
const run = (cmd, args) => { const r = spawnSync(cmd, args, { encoding: 'utf8', cwd: root }); if (r.status) { console.error(cmd, args.join(' '), '\n', r.stderr || r.stdout); process.exit(1) } return r.stdout };
const font = fs.existsSync('C:/Windows/Fonts/arialbd.ttf') ? "fontfile='C\\:/Windows/Fonts/arialbd.ttf':" : '';
const label = (inp, txt, o, w = 480, h = 270) => run('ffmpeg', ['-v', 'error', '-y', '-i', inp, '-frames:v', '1', '-vf', `scale=${w}:${h},drawtext=${font}text='${txt}':x=12:y=h-th-12:fontsize=24:fontcolor=white:box=1:boxcolor=black@0.72:boxborderw=8`, o]);
fs.mkdirSync(out, { recursive: true });

// 1. the plate, as a picture and a one-second clip for grade.mjs
run('node', [path.join(S, 'render.mjs'), path.join(root, 'tools/finish-plate.html'), T('plate.png'), '--still', '0.5']);
run('ffmpeg', ['-v', 'error', '-y', '-loop', '1', '-t', '1', '-i', T('plate.png'), '-r', '24', '-pix_fmt', 'yuv420p', T('plate.mp4')]);

// 2. every look, plus a washed-out shot before and after --balance
const looks = run('node', [path.join(S, 'grade.mjs'), '--looks']).split('\n').map(l => l.split(' ')[0]).filter(k => /^[a-z-]+$/.test(k) && k !== 'Use');
const tiles = [];
label(T('plate.png'), 'ungraded', T('t00.png')); tiles.push('t00.png');
looks.forEach((k, i) => { run('node', [path.join(S, 'grade.mjs'), T('plate.mp4'), T(k + '.mp4'), '--look', k, '--strength', '0.85']); label(T(k + '.mp4'), k, T(`t${String(i + 1).padStart(2, '0')}.png`)); tiles.push(k) });
run('ffmpeg', ['-v', 'error', '-y', '-i', T('plate.mp4'), '-vf', "curves=all='0/0.28 1/0.72',colorbalance=rm=0.08:gm=0.04:bm=-0.06,format=yuv420p", T('washed.mp4')]);
run('node', [path.join(S, 'grade.mjs'), T('washed.mp4'), T('balanced.mp4'), '--balance']);
label(T('washed.mp4'), 'washed out, warm cast', T('t14.png')); label(T('balanced.mp4'), 'after --balance', T('t15.png'));
run('ffmpeg', ['-v', 'error', '-y', '-framerate', '1', '-start_number', '0', '-i', T('t%02d.png'), '-vf', 'tile=4x4:padding=4:color=0x111111,scale=1920:-2', '-frames:v', '1', '-q:v', '3', path.join(out, 'looks.jpg')]);

// 3. scopes of the plate
run('node', [path.join(S, 'grade.mjs'), '--scopes', T('plate.mp4'), path.join(out, 'scopes.jpg'), '--at', '0.5']);

// 4. caption styles on the plate, vertical and wide
run('node', [path.join(S, 'captions.mjs'), '--demo', T('cv.jpg'), '--pic', T('plate.png'), '--shape', '9:16']);
run('ffmpeg', ['-v', 'error', '-y', '-i', T('cv.jpg'), '-vf', 'scale=1920:-2', '-q:v', '3', path.join(out, 'captions-vertical.jpg')]);
run('node', [path.join(S, 'captions.mjs'), '--demo', T('cw.jpg'), '--pic', T('plate.png'), '--shape', '16:9']);
run('ffmpeg', ['-v', 'error', '-y', '-i', T('cw.jpg'), '-vf', 'scale=1920:-2', '-q:v', '3', path.join(out, 'captions-wide.jpg')]);

fs.rmSync(tmp, { recursive: true, force: true });
for (const f of fs.readdirSync(out)) console.log('docs/img/finish/' + f, Math.round(fs.statSync(path.join(out, f)).size / 1024) + ' KB');
