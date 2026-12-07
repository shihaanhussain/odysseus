#!/usr/bin/env node
// The tool advisor: which tools this kind of film needs, which are already here, and which missing one would help most,
// matched to how the maker wants to work (paid AI, online tools, open source on their machine, or a mix).
//   node scripts/advise.mjs [project] [--pipeline blender|code|ai|talk] [--make open|online|paid|mix] [--connected "fish audio, higgsfield"]
//   node scripts/advise.mjs --problem "fringes keep showing in the audit"     the tool that fixes a problem that keeps coming back
//   node scripts/advise.mjs test
// It only suggests. Nothing is installed without the maker's yes, and only from the official link it gives.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

// [id, name, kind, pipelines, commands that prove it is installed, what it fixes, what it gains, official link, problems it answers, test on one shot first]
// kind: open = free, runs on the machine (open source unless its name says otherwise); online = a website or connector, free tier; paid = credits or a subscription
export const TOOLS = [
  ['git', 'Git', 'open', 'all', ['git'], 'versions of scripts, scenes and looks kept as _bak copies, so nobody knows which made which film', 'every change saved and undoable; an approved look comes back exactly', 'https://git-scm.com/downloads', /bak|version|lost|which (file|script)|undo|restore/i, 0],
  ['ffmpeg', 'ffmpeg', 'open', 'all', ['ffmpeg'], 'no way to join, encode, level sound or check a film', 'every render, mix and check in this skill', 'https://ffmpeg.org/download.html', /encode|join|loud|mp4/i, 0],
  ['blender', 'Blender', 'open', 'blender', ['blender'], 'no 3D world, props or cast', '3D sets and characters rendered in any look', 'https://www.blender.org/download/', /3d|scene|set/i, 0],
  ['unreal', 'Unreal Engine 5 (free under $1M a year; source available)', 'open', 'blender,ai', [], 'near-real worlds and people only through paid AI video, with faces drifting between clips', 'real-time worlds with film light, MetaHuman people and the same set for every shot; seconds a frame. Needs 50 to 100 GB and a strong graphics card (guides/engines.md)', 'https://www.unrealengine.com/download', /real(istic)?|near-real|metahuman|unreal|open world|environment|real-time/i, 1],
  ['godot', 'Godot (open source, MIT)', 'open', 'code,blender', ['godot'], 'no light engine for simple real-time or game-like scenes', 'small, fast real-time 3D and 2D for stylised or game-like shots (guides/engines.md)', 'https://godotengine.org/download', /godot|game-?like|low-?poly|interactive/i, 1],
  ['bevy', 'Bevy (Rust engine, open source)', 'open', 'code', ['cargo'], 'procedural 3D that has to be drawn by hand', 'generative, data-driven 3D written entirely in Rust code, the same every run; young and changing (guides/engines.md)', 'https://bevy.org/learn/quick-start/getting-started/setup/', /rust|bevy|procedural|generative 3d/i, 1],
  ['motioncanvas', 'Motion Canvas (open source, MIT)', 'open', 'code', [], 'explainer animation timed to a voice by hand', 'code-made explainer animation in TypeScript, exact timing to the voice (guides/engines.md)', 'https://motioncanvas.io/docs/quickstart', /explainer|diagram|animate (a |the )?(chart|diagram)|timing to (the )?voice/i, 1],
  ['manim', 'Manim (open source, MIT)', 'open', 'code', ['manim'], 'maths and science diagrams drawn as stills', 'equations, graphs and shapes that draw and transform (guides/engines.md)', 'https://docs.manim.community/en/stable/installation.html', /math|equation|graph|geometry|physics diagram/i, 0],
  ['opentoonz', 'OpenToonz (open source 2D animation)', 'open', 'code', [], 'frame-by-frame 2D animation with no animation program', 'traditional and cut-out 2D animation as studios make it, free (guides/engines.md)', 'https://opentoonz.github.io/e/', /frame.by.frame|hand.drawn animation|traditional animation|2d character animation/i, 1],
  ['krita', 'Krita (open source painting and animation)', 'open', 'all', ['krita'], 'painted frames and backgrounds with no paint program', 'painted backgrounds, frames and simple hand-drawn animation, free', 'https://krita.org/en/download/', /paint(ed|ing)|background plate|brush/i, 0],
  ['natron', 'Natron (open source compositor)', 'open', 'all', [], 'keying, tracking and layering done without a compositor', 'node compositing: keys, tracks and layered effects, free', 'https://natrongithub.github.io/', /composit|key(ing)?|track(ing)?|node/i, 1],
  ['resolve', 'DaVinci Resolve (free version)', 'open', 'all', [], 'no professional editor, grade or mix for the hand pass', 'a studio-level edit, colour grade and sound mix, free (not open source)', 'https://www.blackmagicdesign.com/products/davinciresolve', /grade|colou?r|resolve|edit(or|ing) by hand|mix/i, 0],
  ['kdenlive', 'Kdenlive (open source editor)', 'open', 'all', ['kdenlive'], 'no simple free editor for a hand pass', 'a lighter open-source editor for trims and a quick hand cut', 'https://kdenlive.org/en/download/', /edit(or|ing) by hand|timeline|simple editor/i, 0],
  ['remotion', 'Remotion (React to video; free for people and small companies)', 'open', 'code', [], '2D motion, captions, charts and maps animated by hand or not at all', '2D motion graphics, captions, maps and charts written as React and rendered exactly (guides/remotion.md)', 'https://www.remotion.dev/docs/', /motion graphic|caption|chart|kinetic|lower third|react/i, 0],
  ['hyperframes', 'HyperFrames (HTML to video)', 'open', 'code', ['hyperframes'], 'quick motion graphics built by hand', 'HTML pages turned into motion graphics fast', 'https://www.npmjs.com/package/hyperframes', /html|motion graphic|title card|quick graphic/i, 0],
  ['synfig', 'Synfig (open source 2D vector animation)', 'open', 'code', ['synfig', 'synfigstudio'], 'vector cut-out characters moved by hand frame by frame', 'tweened vector cut-out 2D characters with bones, free', 'https://www.synfig.org/download-stable/', /cut-?out|vector (character|animation)|tween|puppet rig/i, 1],
  ['pencil2d', 'Pencil2D (open source, simple hand-drawn animation)', 'open', 'code', ['pencil2d'], 'a beginner with no simple program to draw animation in', 'simple frame-by-frame drawn animation, easy to learn', 'https://www.pencil2d.org/download/', /beginner|simple (drawn|hand-?drawn)|flipbook/i, 1],
  ['greasepencil', 'Blender Grease Pencil (2D drawing inside Blender)', 'open', 'blender,code', ['blender'], 'a drawn 2D look stuck with flat 2D camera moves', 'drawn 2D lines and fills in 3D space, so a real camera can move through a hand-drawn world', 'https://www.blender.org/download/', /grease pencil|drawn in 3d|2d (look|lines) in 3d|hand-?drawn.*camera/i, 1],
  ['shotcut', 'Shotcut (open source editor)', 'open', 'all', ['shotcut'], 'no simple free editor for a hand pass', 'a light open-source editor for trims and a quick hand cut', 'https://shotcut.org/download/', /edit(or|ing) by hand|timeline|simple editor/i, 0],
  ['unity', 'Unity (free under $200,000 a year; not open source)', 'open', 'blender', [], 'a maker who already knows Unity forced onto a new tool', 'real-time stylised 3D with Timeline and Recorder for frames; only worth it if the maker knows it (guides/engines.md)', 'https://unity.com/download', /unity/i, 1],
  ['mpfb', 'MPFB (MakeHuman for Blender, open source)', 'open', 'blender', [], 'human bodies modelled by hand, which look wrong', 'base human bodies to dress and pose in Blender, free', 'https://static.makehumancommunity.org/mpfb.html', /human (body|model)|base mesh|character body|person model/i, 1],
  ['mixamo', 'Mixamo (free auto-rigging and motions; Adobe account)', 'online', 'blender', [], 'characters with no skeleton, or every motion keyed by hand', 'an auto-rig and stock body motions (walks, runs, dances) for a 3D character', 'https://www.mixamo.com', /rig|skeleton|walk cycle|mocap|motion capture|dance/i, 1],
  ['metahuman', 'MetaHuman (free with Unreal Engine)', 'open', 'blender,ai', [], 'near-real people only through paid AI video, with faces drifting', 'near-real faces and bodies that stay the same in every shot, inside Unreal', 'https://www.unrealengine.com/en-US/metahuman', /near-real (people|person|face)|realistic (person|people|face|human)|digital human/i, 1],
  ['flamenco', 'Flamenco (Blender\'s render manager)', 'open', 'blender', ['flamenco-manager', 'flamenco-worker'], 'home-made retry loops, programs left running after a stop, two renders fighting over one graphics card', 'a real render queue: one job after another, resumes after a crash, progress on a web page. Check that it supports the Blender version first', 'https://flamenco.blender.org/download/', /queue|gpu|graphics card|two renders|orphan|left running|retry|stall/i, 0],
  ['rembg', 'BiRefNet background removal (through rembg)', 'open', 'blender,ai,talk', ['rembg'], 'cutouts keyed out of a colour and patched by hand; fringes in audits', 'clean edges on hair, capes and cloth straight away, the same from film to film', 'https://github.com/danielgatis/rembg', /fringe|halo|magenta|green ?screen|key(ing)?|cutout|edge|background/i, 1],
  ['realesrgan', 'Real-ESRGAN (upscaler, anime model)', 'open', 'blender,code,ai', ['realesrgan-ncnn-vulkan'], 'renders that take hours', 'render smaller and upscale, often much faster; only if a test shows lines and texture look the same', 'https://github.com/xinntao/Real-ESRGAN/releases', /slow|hours|render time|upscal|resolution/i, 1],
  ['mfa', 'Montreal Forced Aligner', 'open', 'all', ['mfa'], 'speech-to-text mishears names; caption timings fixed by hand', 'the script\'s exact words lined up with the voice: names spelled right, strike words on time. A heavier install', 'https://montreal-forced-aligner.readthedocs.io/en/latest/installation.html', /mishear|misspel|names? wrong|caption|timing|whisper|subtitle/i, 1],
  ['whisper', 'Whisper (whisper.cpp or faster-whisper)', 'open', 'all', ['whisper-cli', 'whisper', 'whisperx'], 'captions typed by hand; no word timings', 'word timings for captions and cuts, free and offline', 'https://github.com/ggml-org/whisper.cpp', /transcri|caption|word tim/i, 0],
  ['scenedetect', 'PySceneDetect', 'open', 'all', ['scenedetect'], 'the shot audit is done by reading contact sheets', 'flags shots held too long, black or frozen frames and the cut count before anyone looks', 'https://www.scenedetect.com/download/', /audit|static|held|frozen|black frame|cut count|pace/i, 0],
  ['facecheck', 'A face match check (InsightFace or DeepFace)', 'open', 'ai,blender', [], 'a character\'s face drifts between shots and is caught only by eye', 'every frame scored against the reference face; drift flagged before the maker sees it', 'https://github.com/deepinsight/insightface', /face (drift|change)|wrong face|looks different|consisten/i, 0],
  ['rhubarb', 'Rhubarb Lip Sync', 'open', 'blender,code', ['rhubarb'], 'mouths that flap or stay still while a cartoon character talks', 'mouth shapes timed to the voice, for drawn or 3D characters', 'https://github.com/DanielSWolf/rhubarb-lip-sync/releases', /lip ?sync|mouth|talking character/i, 0],
  ['depth', 'Depth Anything (depth from a still)', 'open', 'code,ai', [], 'flat stills that only zoom', 'real parallax camera moves through a single picture, free', 'https://github.com/DepthAnything/Depth-Anything-V2', /flat|parallax|2\.5d|still (moves|zoom)/i, 1],
  ['deepfilter', 'DeepFilterNet (voice clean-up)', 'open', 'all', ['deepFilter', 'deep-filter'], 'room noise, hum or echo in a recorded voice', 'a clean voice from a phone or room recording', 'https://github.com/Rikorose/DeepFilterNet', /noise|hum|echo|hiss|room sound|bad mic/i, 1],
  ['demucs', 'Demucs (split music and voice)', 'open', 'all', ['demucs'], 'music and voice baked into one track, so the voice cannot be lifted or the music ducked', 'separate voice, music and effects stems from any mix', 'https://github.com/adefossez/demucs', /stem|separate|music under|duck|baked/i, 0],
  ['rclone', 'rclone (project backup to a second drive or cloud)', 'open', 'all', ['rclone'], 'every project lives on one drive: a dead disk loses every film and its sources', 'project folders copied to a second drive or cloud on a schedule', 'https://rclone.org/downloads/', /backup|lost (files|project)|disk (died|failed)|second drive/i, 0],
  // the Craft apps (ArtCraft): free open-source stand-ins for the Adobe apps, young, so tried on a copy of the work first
  ['filmcraft', 'FilmCraft (video editor, like Premiere Pro)', 'open', 'all', [], 'no editor of your own to cut, grade and mix by hand, or paying for Premiere', 'a free non-linear editor for the hand pass over a cut', 'https://github.com/storytold/filmcraft', /premiere|edit(or|ing) by hand|timeline|nle/i, 1],
  ['effectcraft', 'EffectCraft (compositor, like After Effects)', 'open', 'all', [], 'titles, compositing and effects done without a compositor, or paying for After Effects', 'layers, keyframes, effects, 3D cameras and a render queue, free', 'https://github.com/storytold/effectcraft', /after effects|composit|motion graphic|vfx|title card/i, 1],
  ['photocraft', 'PhotoCraft (image editor, like Photoshop)', 'open', 'all', [], 'thumbnails and stills touched up without an image editor, or paying for Photoshop', 'layers, masks, type and real PSD files, free and offline', 'https://github.com/storytold/photocraft', /photoshop|psd|thumbnail (fix|touch)|retouch|mask/i, 1],
  ['vectorcraft', 'VectorCraft (vector art, like Illustrator)', 'open', 'all', [], 'logos, icons and map art without a vector tool, or paying for Illustrator', 'clean vector shapes and type at any size, free', 'https://github.com/storytold/vectorcraft', /illustrator|vector|logo|icon|svg/i, 1],
  ['lightcraft', 'LightCraft (photo grading, like Lightroom)', 'open', 'talk,ai', [], 'photos and stills that need one grade across a set, or paying for Lightroom', 'a non-destructive photo library and raw developer an agent can drive', 'https://github.com/storytold/lightcraft', /lightroom|raw photo|photo grade|colour of (the )?photos/i, 1],
  ['designcraft', 'DesignCraft (page layout, like InDesign)', 'open', 'all', [], 'pitch decks, press kits and posters laid out by hand, or paying for InDesign', 'page layout for kits, one-sheets and posters, free', 'https://github.com/storytold/designcraft', /indesign|layout|poster|one-sheet|press kit|deck/i, 1],
  ['pdfcraft', 'PdfCraft (PDF editor, like Acrobat)', 'open', 'all', [], 'scripts, contracts and release forms that need signing, merging or splitting', 'read, combine, split and secure PDFs, free', 'https://github.com/storytold/pdfcraft', /acrobat|pdf|contract|release form|sign/i, 0],
  ['voice-online', 'An online voice (ElevenLabs or Fish Audio)', 'paid', 'all', [], 'a flat computer voice', 'a natural narrator or a cloned voice; quote the price first', 'https://elevenlabs.io or https://fish.audio', /voice|narrat|robotic/i, 0],
  ['video-ai', 'An AI video model (Kling, Seedance, Veo through a connector)', 'paid', 'ai', [], 'shots that code or Blender cannot make (real-looking people, liquids, crowds)', 'moving shots from a still; quote the price first and get one still approved before animating', 'the connector the maker already uses', /realistic|real-looking|crowd|liquid|ai video/i, 1],
  ['canva', 'Canva (thumbnails and covers)', 'online', 'all', [], 'thumbnails made from scratch every time', 'quick thumbnail and cover layouts on the free tier', 'https://www.canva.com', /thumbnail|cover/i, 0],
];
const WIN = process.platform === 'win32';
// programs often installed off the PATH, in their usual folders
const PLACES = { blender: ['C:/Program Files/Blender Foundation', '/Applications/Blender.app', '/snap/bin/blender'] };
const found = c => spawnSync(WIN ? 'where' : 'which', [c], { stdio: 'ignore' }).status === 0 || (PLACES[c] || []).some(p => fs.existsSync(p));
// shortcut: open tools with no command (Python libraries) cannot be detected; they are listed as "ask the maker", upgrade with a python import check
const allowed = { open: ['open'], online: ['open', 'online'], paid: ['open', 'paid'], mix: ['open', 'online', 'paid'] };

// [tools here, tools missing ranked], from what the maker wants, the pipeline and any problem that keeps coming back
export function advise({ pipeline = 'all', make = 'mix', problem = '', has = found, connected = '' } = {}) {
  const kinds = allowed[make] || allowed.mix, conn = connected.toLowerCase();
  const fits = TOOLS.filter(t => (t[3] === 'all' || pipeline === 'all' || t[3].split(',').includes(pipeline)) && (kinds.includes(t[2]) || (problem && t[8].test(problem) && t[2] === 'open')));
  const here = t => t[4].length ? t[4].some(has) : conn && t[1].toLowerCase().split(/[ ,()]+/).some(w => w.length > 3 && conn.includes(w));
  const score = t => (problem && t[8].test(problem) ? 100 : 0) + (t[3] === 'all' ? 0 : 5) + (t[2] === 'open' ? 2 : 0) - t[9];
  return [fits.filter(here), fits.filter(t => !here(t)).sort((a, b) => score(b) - score(a))];
}

const argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
const str = k => (o[k] && o[k] !== true ? String(o[k]) : '');

if (pos[0] === 'test') {
  const ok = (c, t) => { if (!c) { console.error('FAIL ' + t); process.exit(1); } }, none = () => false;
  const [, m1] = advise({ pipeline: 'blender', problem: 'fringes keep showing in the audit', has: none });
  ok(m1[0][0] === 'rembg', 'a fringe problem puts background removal first');
  const [, m2] = advise({ make: 'open', has: none }); ok(m2.every(t => t[2] === 'open'), 'open source only offers no paid tools');
  const [h3, m3] = advise({ has: c => c === 'git' }); ok(h3.some(t => t[0] === 'git') && !m3.some(t => t[0] === 'git'), 'an installed tool is not suggested');
  const [h4] = advise({ connected: 'Fish Audio', has: none }); ok(h4.some(t => t[0] === 'voice-online'), 'a connected tool counts as here');
  ok(!advise({ pipeline: 'code', has: none })[1].some(t => t[0] === 'flamenco'), 'a code film is not offered a Blender queue');
  console.log('advise self-test: ok'); process.exit(0);
}

let make = str('make'), pipeline = str('pipeline') || 'all';
if (pos[0] && fs.existsSync(path.join(pos[0], 'project.json'))) { const p = JSON.parse(fs.readFileSync(path.join(pos[0], 'project.json'), 'utf8')); make = make || p.make || ''; pipeline = str('pipeline') || p.pipeline || pipeline; }
const word = (make.toLowerCase().match(/open|online|paid|mix/) || [])[0] || (/ai/i.test(make) ? 'paid' : '');
if (!word) console.log('How the maker wants to work is not known yet. Ask in the intake (paid AI, online tools, open source on their machine, or a mix); showing everything for now.\n');
const [here, missing] = advise({ pipeline, make: word || 'mix', problem: str('problem'), connected: str('connected') });
const kindName = { open: 'free, runs on this computer', online: 'online, free tier', paid: 'paid' };
console.log(`Here already: ${here.map(t => t[1]).join(', ') || 'none of the listed tools'}.`);
if (!missing.length) { console.log('Nothing missing for this kind of film.'); process.exit(0); }
console.log(`\nMissing, most help first${str('problem') ? ` for "${str('problem')}"` : ''}:`);
missing.slice(0, 6).forEach((t, i) => console.log(`${i + 1}. ${t[1]} (${kindName[t[2]]})\n   fixes: ${t[5]}\n   gain: ${t[6]}\n   get it: ${t[7]}${!t[4].length && t[2] === 'open' ? '\n   (this check cannot see whether it is installed: ask the maker)' : ''}${t[9] ? '\n   test it on one shot before using it in a real video' : ''}`));
console.log('\nShow the maker this list in plain words, ranked, and ask once which to add. Install nothing without their yes, only from the link given; a paid tool gets its price quoted first.');
