#!/usr/bin/env node
// Which engine and tool for this job on this machine. Reads the graphics card, video memory, CPU and RAM, times the same
// small scene in Blender Cycles, Blender Eevee and three.js, and routes each job to the open tool that does it best.
//   node scripts/engines.mjs pick [--seconds 60] [--fps 24] [--budget 8] [--look toon] [--machine weak|mid|strong]
//        the render route suggested for this machine, with the reason (a saved bench overrides the guess)
//   node scripts/engines.mjs route "<the job in words>" [--machine weak|mid|strong]
//        the tool Odysseus picks for that job, and the ones held back (machine too small, licence not verified)
//   node scripts/engines.mjs bench [--seconds 60] [--fps 24] [--frames 3] [--size 960x540] [--samples 64]
//        [--engines cycles,eevee,three,three-gpu] [--blender <path>] [--three <three.module.js>] [--save no]
//        renders the same scene a few frames in each engine installed, prints seconds a frame and the projected time;
//        an engine that is not here is skipped and named, never given a number. Saves to <brain>/bench.json for pick.
//   node scripts/engines.mjs stage <stage> [--machine weak|mid|strong]
//        the free tool a stage's brief names by itself for each of its everyday jobs (rig a figure, clean a cutout, steady a clip)
//   node scripts/engines.mjs tools        every tool with its licence, the date it was checked, needs and install line
//   node scripts/engines.mjs --test       self-test (no Blender, no browser, no network)
// Never installs anything: it prints the install line and waits for the maker's yes.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { gpu } from './local.mjs';
import { blender as findBlender } from './ways.mjs';

const win = process.platform === 'win32', mac = process.platform === 'darwin';
const BRAIN = process.env.ODYSSEUS_BRAIN || path.join(os.homedir(), '.odysseus');
export const BENCH_FILE = path.join(BRAIN, 'bench.json');
const sh = (c, a, t = 15000) => spawnSync(c, a, { encoding: 'utf8', timeout: t });

// ---------- the machine ----------
export function machine() {
  const g = gpu(); let card = g ? { name: g.name, vramGB: +(g.vram / 1024 ** 3).toFixed(1), nvidia: true } : null;
  if (!card && win) { const r = sh('powershell', ['-NoProfile', '-Command', '(Get-CimInstance Win32_VideoController).Name']); const n = (r.stdout || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean).find(s => !/basic display|remote/i.test(s)); if (n) card = { name: n, vramGB: null, nvidia: false } }
  const apple = mac && os.arch() === 'arm64';
  if (!card && apple) card = { name: 'Apple silicon (shared memory)', vramGB: null, nvidia: false, apple: true };
  return { gpu: card, cpu: (os.cpus()[0]?.model || 'unknown').trim(), cores: os.cpus().length, ramGB: Math.round(os.totalmem() / 1024 ** 3) };
}
// test profiles, so routing can be checked on any computer
export const PROFILES = {
  weak: { gpu: null, cpu: 'test laptop', cores: 4, ramGB: 8 },
  mid: { gpu: { name: 'test card 8 GB', vramGB: 8, nvidia: true }, cpu: 'test', cores: 8, ramGB: 32 },
  strong: { gpu: { name: 'test card 24 GB', vramGB: 24, nvidia: true }, cpu: 'test', cores: 16, ramGB: 64 },
};
const DISCRETE = /radeon\s*(rx|pro)|arc\s*[ab]\d|geforce|quadro|rtx|tesla/i;
// strong: an NVIDIA card with 12 GB or more; mid: 6 GB or more, any other discrete card, or Apple silicon; weak: the rest
export function classOf(m) {
  const g = m.gpu;
  if (g?.nvidia && g.vramGB >= 11.5) return 'strong';
  if ((g?.nvidia && g.vramGB >= 5.5) || g?.apple || (g && !g.nvidia && DISCRETE.test(g.name))) return 'mid';
  return 'weak';
}
// what a tool needs from the machine
const NEEDS = {
  any: { ok: () => true, says: 'runs on any computer' },
  gpu8: { ok: m => (m.gpu?.vramGB || 0) >= 7.5 || (m.gpu?.apple && m.ramGB >= 16), says: 'a graphics card with 8 GB or more' },
  nvidia8: { ok: m => !!m.gpu?.nvidia && m.gpu.vramGB >= 7.5, says: 'an NVIDIA card with 8 GB or more (CUDA); 12 GB or more for big scenes' },
};
// Python 3 on this machine: asked once, and only when a job's tool needs it (a test passes python: true or false)
let PY_HERE;
export const hasPython = () => PY_HERE ??= [['python', ['--version']], ['python3', ['--version']], ['py', ['-3', '--version']]].some(([c, a]) => { const r = sh(c, a, 8000); return !r.error && r.status === 0 && /Python 3/.test((r.stdout || '') + (r.stderr || '')) });
// GPL and AGPL tools are used as separate programs only: run, never copied from (the LGPL allows linking, so it is not caught here)
const SEP = t => /(^|[^L])A?GPL/.test(t.licence || '') ? ' Run it as its own program: none of its code is copied into Odysseus or the film\'s code.' : '';
const describe = m => `${m.gpu ? m.gpu.name + (m.gpu.vramGB ? `, ${m.gpu.vramGB} GB` : '') : 'no graphics card found'}; ${m.cpu} (${m.cores} threads); ${m.ramGB} GB RAM`;

// ---------- the tools: licence checked on the official repository or site, the date it was checked ----------
// verified: false (or no licence) means the tool is never routed to on its own: it is listed as "ask first".
const C = '2026-12-10', T = '2026-12-21';
export const TOOLS = [
  // routes that were already in Odysseus (licences in guides/engines.md, dates in scripts/fresh.json)
  { id: 'remotion', name: 'Remotion', licence: 'Remotion licence (free for people and companies up to 3 people)', checked: 'fresh.json', verified: true, needs: 'any', install: 'npm i remotion @remotion/cli (in the project)', into: 'renders the MP4 itself', guide: 'guides/remotion.md' },
  { id: 'hyperframes', name: 'HyperFrames', licence: 'free', checked: 'fresh.json', verified: true, needs: 'any', install: 'the hyperframes skill and CLI', into: 'renders the MP4 itself', guide: 'guides/tools/hyperframes.md' },
  { id: 'hybrid', name: 'Hybrid: Blender models, three.js animation and render', licence: 'GPL-3.0 (Blender) + MIT (three.js)', checked: 'fresh.json', verified: true, needs: 'any', install: 'Blender from blender.org; three.js loads in the page', into: 'GLB from Blender into film.html, recorded by render.mjs', guide: 'guides/engines.md#The hybrid route' },
  { id: 'unreal', name: 'Unreal Engine 5', licence: 'source available, free under $1M a year, linear video pays no royalty', checked: 'fresh.json', verified: true, needs: 'gpu8', install: 'Epic Games Launcher (50 to 100 GB)', into: 'Movie Render Queue frames, cut with ffmpeg', guide: 'guides/tools/unreal.md' },
  // code animation
  { id: 'motion-canvas', name: 'Motion Canvas', licence: 'MIT', checked: C, verified: true, url: 'https://github.com/motion-canvas/motion-canvas', needs: 'any', install: 'npm init @motion-canvas@latest', into: 'its own render to an image sequence or MP4, cut with ffmpeg', guide: 'guides/tools/motion-canvas.md' },
  { id: 'revideo', name: 'Revideo', licence: 'MIT', checked: C, verified: true, url: 'https://github.com/redotvideo/revideo', needs: 'any', install: 'npm init @revideo@latest', into: 'renders MP4 from code (a Motion Canvas fork built for rendering from scripts and templates)', guide: 'guides/tools/motion-canvas.md' },
  { id: 'manim', name: 'Manim (Community)', licence: 'MIT', checked: C, verified: true, url: 'https://github.com/ManimCommunity/manim', needs: 'any', install: 'pip install manim (the manim-composer and manimce-best-practices skills drive it)', into: 'MP4 per scene, cut with ffmpeg', guide: 'guides/tools/manim.md' },
  { id: 'lottie', name: 'Lottie (lottie-web)', licence: 'MIT (each animation has its own licence)', checked: C, verified: true, url: 'https://github.com/airbnb/lottie-web', needs: 'any', install: 'npm i lottie-web, or one script tag in film.html', into: 'played frame-exact in film.html (goToAndStop), recorded by render.mjs', guide: 'guides/tools/lottie.md' },
  { id: 'dotlottie', name: 'dotLottie (dotlottie-web)', licence: 'MIT', checked: C, verified: true, url: 'https://github.com/LottieFiles/dotlottie-web', needs: 'any', install: 'npm i @lottiefiles/dotlottie-web', into: 'the same as Lottie, for the smaller .lottie files', guide: 'guides/tools/lottie.md' },
  { id: 'rive', name: 'Rive', licence: 'runtimes MIT; the editor is closed and paid (free tier exports show a Rive splash)', checked: C, verified: true, url: 'https://github.com/rive-app/rive-wasm', needs: 'any', install: 'npm i @rive-app/canvas (runtime); the editor at rive.app (free tier, paid plans remove the splash)', into: 'a .riv played in film.html, its state machine driven by the film clock, recorded by render.mjs', guide: 'guides/engines.md#New open tools and when Odysseus picks them' },
  // 3D and real time
  { id: 'babylon', name: 'Babylon.js', licence: 'Apache-2.0', checked: C, verified: true, url: 'https://github.com/BabylonJS/Babylon.js', needs: 'any', install: 'npm i @babylonjs/core', into: 'a film.html page like three.js, recorded by render.mjs', guide: 'guides/engines.md#New open tools and when Odysseus picks them' },
  { id: 'playcanvas', name: 'PlayCanvas engine', licence: 'MIT (the hosted editor is a separate service)', checked: C, verified: true, url: 'https://github.com/playcanvas/engine', needs: 'any', install: 'npm i playcanvas', into: 'a film.html page, recorded by render.mjs; draws Gaussian splats natively', guide: 'guides/engines.md#New open tools and when Odysseus picks them' },
  { id: 'o3de', name: 'O3DE', licence: 'Apache-2.0 OR MIT', checked: C, verified: true, url: 'https://github.com/o3de/o3de', needs: 'gpu8', install: 'the installer from o3de.org (several GB)', into: 'frames from its render to file, cut with ffmpeg', guide: 'guides/engines.md#New open tools and when Odysseus picks them' },
  { id: 'filament', name: 'Filament', licence: 'Apache-2.0', checked: C, verified: true, url: 'https://github.com/google/filament', needs: 'any', install: 'the release builds on GitHub, or npm i filament for the web build', into: 'a real-time PBR viewer for a product in an app or page; frames recorded by render.mjs', guide: 'guides/engines.md#New open tools and when Odysseus picks them' },
  // real places and motion
  { id: 'nerfstudio', name: 'nerfstudio (splatfacto on gsplat) to train a splat', licence: 'Apache-2.0 (gsplat Apache-2.0; never the Inria code, which is non-commercial)', checked: C, verified: true, url: 'https://github.com/nerfstudio-project/nerfstudio', needs: 'nvidia8', install: 'pip install nerfstudio (with CUDA PyTorch first)', into: 'a .ply splat from a phone video, cleaned in SuperSplat, rendered in three.js', guide: 'guides/tools/gaussian-splat.md' },
  { id: 'supersplat', name: 'SuperSplat', licence: 'MIT', checked: C, verified: true, url: 'https://github.com/playcanvas/supersplat', needs: 'any', install: 'nothing: it runs in the browser at superspl.at/editor', into: 'a trimmed, cleaned .ply or compressed splat for the film page', guide: 'guides/tools/gaussian-splat.md' },
  { id: 'spark', name: 'Spark (three.js splat renderer)', licence: 'MIT', checked: C, verified: true, url: 'https://github.com/sparkjsdev/spark', needs: 'any', install: 'npm i @sparkjsdev/spark, or its module build beside three.js', into: 'the splat inside film.html, mixed with meshes and moved by the film camera, recorded by render.mjs (GaussianSplats3D is the fallback)', guide: 'guides/tools/gaussian-splat.md' },
  { id: 'gaussiansplats3d', name: 'GaussianSplats3D (three.js splat viewer)', licence: 'MIT', checked: C, verified: true, url: 'https://github.com/mkkellogg/GaussianSplats3D', needs: 'any', install: 'npm i @mkkellogg/gaussian-splats-3d', into: 'the same as Spark; the fallback when Spark will not load', guide: 'guides/tools/gaussian-splat.md' },
  { id: 'mediapipe', name: 'MediaPipe Pose', licence: 'Apache-2.0 (each model has its own model card)', checked: C, verified: true, url: 'https://github.com/google-ai-edge/mediapipe', needs: 'any', install: 'pip install mediapipe', into: '33 body points a frame from one webcam or phone video, put onto a Blender or three.js rig', guide: 'guides/tools/mocap.md' },
  { id: 'freemocap', name: 'FreeMoCap', licence: 'AGPL-3.0 (the motion it makes is yours)', checked: C, verified: true, url: 'https://github.com/freemocap/freemocap', needs: 'any', install: 'pip install freemocap, then run freemocap', into: '3D body points and a Blender file with the skeleton moving; two or more webcams for real depth', guide: 'guides/tools/mocap.md' },
  { id: 'cascadeur', name: 'Cascadeur', licence: 'proprietary; free tier non-commercial, no FBX or glTF export (Indie under $100k a year, or Pro)', checked: C, verified: true, url: 'https://cascadeur.com/plans', needs: 'any', install: 'the installer from cascadeur.com', into: 'FBX or glTF keyframes (paid tiers) onto the Blender or three.js character', guide: 'guides/tools/mocap.md' },
  // 2D frame by frame and rigs
  { id: 'opentoonz', name: 'OpenToonz', licence: 'BSD-3-Clause', checked: C, verified: true, url: 'https://github.com/opentoonz/opentoonz', needs: 'any', install: 'the installer from opentoonz.github.io', into: 'a PNG sequence, cut with ffmpeg', guide: 'guides/tools/opentoonz.md' },
  { id: 'krita', name: 'Krita', licence: 'GPL-3.0 (what you draw is yours)', checked: C, verified: true, url: 'https://github.com/KDE/krita', needs: 'any', install: 'the installer from krita.org (winget install KDE.Krita)', into: 'a PNG sequence, cut with ffmpeg', guide: 'guides/tools/krita.md' },
  { id: 'pencil2d', name: 'Pencil2D', licence: 'GPL-2.0 (what you draw is yours)', checked: C, verified: true, url: 'https://github.com/pencil2d/pencil', needs: 'any', install: 'the installer from pencil2d.org', into: 'a PNG sequence or MP4, cut with ffmpeg', guide: 'guides/tools/pencil2d.md' },
  { id: 'synfig', name: 'Synfig', licence: 'GPL-3.0 (what you make is yours)', checked: C, verified: true, url: 'https://github.com/synfig/synfig', needs: 'any', install: 'the installer from synfig.org', into: 'a PNG sequence from synfig on the command line, cut with ffmpeg', guide: 'guides/tools/synfig.md' },
  // rendering, compositing and textures
  { id: 'luxcore', name: 'LuxCoreRender', licence: 'Apache-2.0', checked: C, verified: true, url: 'https://github.com/LuxCoreRender/LuxCore', needs: 'any', install: 'the BlendLuxCore add-on from luxcorerender.org, inside Blender', into: 'frames from the Blender scene with exact glass and caustics; slow, so only the shots that need it', guide: 'guides/engines.md#New open tools and when Odysseus picks them' },
  { id: 'mitsuba', name: 'Mitsuba 3', licence: 'BSD-3-Clause (with a contribution clause)', checked: C, verified: true, url: 'https://github.com/mitsuba-renderer/mitsuba3', needs: 'any', install: 'pip install mitsuba', into: 'a still or frames from a scene file (spectral light, exact optics); a research renderer, driven in Python', guide: 'guides/engines.md#New open tools and when Odysseus picks them' },
  { id: 'natron', name: 'Natron', licence: 'GPL-2.0; last stable release 2.5.0 (2022-11-26), weekly test builds only since', checked: C, verified: true, url: 'https://github.com/NatronGitHub/Natron', needs: 'any', install: 'the installer from natrongithub.github.io', into: 'composited frames, cut with ffmpeg; for new work prefer the Blender compositor or Resolve Fusion', guide: 'guides/tools/natron.md' },
  // sound, music, props and stills by hand
  { id: 'ardour', name: 'Ardour', licence: 'GPL-2.0 (ready-made builds pay-what-you-want; source free)', checked: C, verified: true, url: 'https://github.com/Ardour/ardour', needs: 'any', install: 'ardour.org (or the Linux package)', into: 'a 48 kHz mix WAV and stems, laid under the film by mix.mjs', guide: 'guides/tools/ardour.md' },
  { id: 'lmms', name: 'LMMS', licence: 'GPL-2.0 (the music you make is yours)', checked: C, verified: true, url: 'https://github.com/LMMS/lmms', needs: 'any', install: 'winget install LMMS.LMMS (or lmms.io)', into: 'score.wav and stems from lmms --render, set under the voice by mix.mjs', guide: 'guides/tools/lmms.md' },
  { id: 'audacity', name: 'Audacity', licence: 'GPL-3.0', checked: C, verified: true, url: 'https://github.com/audacity/audacity', needs: 'any', install: 'winget install Audacity.Audacity (or audacityteam.org)', into: 'a cleaned 48 kHz WAV of one recording', guide: 'guides/tools/audacity.md' },
  { id: 'blockbench', name: 'Blockbench', licence: 'GPL-3.0', checked: C, verified: true, url: 'https://github.com/JannisX11/blockbench', needs: 'any', install: 'winget install JannisX11.Blockbench, or nothing at web.blockbench.net', into: 'a glTF prop loaded into Blender or film.html', guide: 'guides/tools/blockbench.md' },
  { id: 'storyboarder', name: 'Storyboarder', licence: 'MIT (no new releases for years)', checked: C, verified: true, url: 'https://github.com/wonderunit/storyboarder', needs: 'any', install: 'the installer from wonderunit.com/storyboarder', into: 'shot01.png... boards for board.mjs', guide: 'guides/tools/storyboarder.md' },
  { id: 'gimp', name: 'GIMP', licence: 'GPL-3.0', checked: C, verified: true, url: 'https://gitlab.gnome.org/GNOME/gimp', needs: 'any', install: 'the installer from gimp.org', into: 'edited stills and thumbnails (gimp-console for batches)', guide: 'guides/tools/gimp-darktable.md' },
  { id: 'darktable', name: 'darktable', licence: 'GPL-3.0', checked: C, verified: true, url: 'https://github.com/darktable-org/darktable', needs: 'any', install: 'the installer from darktable.org', into: 'developed photos, one look on a batch (darktable-cli)', guide: 'guides/tools/gimp-darktable.md' },
  // a 3D model built from concept art by agents, steered by the maker (guides/asset-loop.md)
  { id: 'assetloop', name: 'The steered asset loop (assetloop.mjs)', licence: 'part of Odysseus (method after Kenneth Loebenberg\'s hero-skills, MIT)', checked: C, verified: true, url: 'https://github.com/kenneth705/hero-skills', needs: 'any', install: 'nothing: scripts/assetloop.mjs and Blender', into: 'a model built part by part in Blender by script, scored each round by a fresh reviewer, rendered into the film like any Blender asset', guide: 'guides/asset-loop.md' },
  { id: 'anymachine', name: 'AnyMachine', licence: 'MIT', checked: C, verified: true, url: 'https://github.com/apekshik/anymachine', needs: 'any', install: 'git clone the repository (plain Blender Python, no add-on); optional', into: 'its part-by-part hard-surface method and helpers in the builder\'s Blender scripts', guide: 'guides/tools/anymachine.md' },
  { id: 'anypainter', name: 'AnyPainter', licence: 'MIT', checked: C, verified: true, url: 'https://github.com/kenneth705/anypainter', needs: 'any', install: 'git clone, then ./run.sh (macOS or Linux; on Windows through WSL); a fal key only to generate new materials; optional', into: 'baked PBR texture sets from a JSON layer stack (edge wear, dirt, dust, decals) on the finished model', guide: 'guides/tools/anymachine.md' },
  { id: 'materialmaker', name: 'Material Maker', licence: 'MIT', checked: C, verified: true, url: 'https://github.com/RodZill4/material-maker', needs: 'any', install: 'the release from GitHub or rodzilla.itch.io/material-maker', into: 'PBR texture maps (colour, normal, roughness) for Blender or three.js materials', guide: 'guides/engines.md#New open tools and when Odysseus picks them' },
  // the open-source survey (the owner's list of 17 and 18 Dec 2026): each licence read on its own repository, model card or site on the
  // date in T. py: needs Python 3. nc: the weights are non-commercial, so it is never picked, only named with the reason.
  { id: 'ffmpeg', name: 'ffmpeg (deshake, or vid.stab when the build has it)', licence: 'LGPL-2.1-or-later; GPL-2.0-or-later when built with --enable-gpl, as most ready-made builds are (vid.stab itself: LGPL-2.1-or-later)', checked: T, verified: true, url: 'https://github.com/FFmpeg/FFmpeg/blob/master/LICENSE.md', needs: 'any', install: 'winget install Gyan.FFmpeg (Windows), brew install ffmpeg (Mac) or the package manager (Linux)', into: 'ffmpeg -i clip.mp4 -vf deshake steady.mp4; steadier in two passes with vidstabdetect then vidstabtransform when "ffmpeg -filters" lists them. Check the edges: a steadied clip is cropped a little', guide: 'guides/engines.md#The open-source survey' },
  { id: 'rigify', name: 'Rigify (ships inside Blender)', licence: 'GPL, as part of Blender (the rig and what you render are yours)', checked: T, verified: true, url: 'https://github.com/blender/blender/blob/main/COPYING', needs: 'any', install: 'nothing beyond Blender: Edit > Preferences > Add-ons > Rigify', into: 'a meta-rig fitted to the figure, Generate Rig, then weights; out as glTF or FBX to the film', guide: 'guides/characters.md' },
  { id: 'rembg', name: 'rembg with BiRefNet', licence: 'MIT (rembg and BiRefNet)', checked: T, verified: true, url: 'https://github.com/danielgatis/rembg', needs: 'any', py: true, install: 'pip install "rembg[cpu,cli]" (rembg[gpu,cli] on an NVIDIA card); the model, about 170 MB, comes on first use', into: 'node scripts/cutout.mjs <picture> --kind person|drawn|thing: the cut-out, with its edge measured for the old background', guide: 'guides/clean.md' },
  { id: 'whisperx', name: 'WhisperX', licence: 'BSD-2-Clause', checked: T, verified: true, url: 'https://github.com/m-bain/whisperX', needs: 'any', py: true, install: 'pip install whisperx', into: 'word times as JSON, read by captions.mjs, tighten.mjs and mouth.mjs --words', guide: 'guides/captions.md' },
  { id: 'fasterwhisper', name: 'faster-whisper', licence: 'MIT', checked: T, verified: true, url: 'https://github.com/SYSTRAN/faster-whisper', needs: 'any', py: true, install: 'pip install faster-whisper', into: 'a fast transcript with word times; WhisperX aligns the words more tightly', guide: 'guides/captions.md' },
  { id: 'whispercpp', name: 'whisper.cpp (one program, no Python; not in the survey, added for machines without Python)', licence: 'MIT', checked: T, verified: true, url: 'https://github.com/ggml-org/whisper.cpp', needs: 'any', install: 'the release from github.com/ggml-org/whisper.cpp and one ggml model file', into: 'word times for captions.mjs and tighten.mjs (--whisper <exe> --model <ggml.bin>)', guide: 'guides/captions.md' },
  { id: 'realesrgan', name: 'Real-ESRGAN (realesrgan-ncnn-vulkan)', licence: 'BSD-3-Clause (Real-ESRGAN); the ncnn-vulkan program MIT', checked: T, verified: true, url: 'https://github.com/xinntao/Real-ESRGAN', needs: 'any', install: 'the release zip from github.com/xinntao/Real-ESRGAN-ncnn-vulkan (one program, no Python)', into: 'realesrgan-ncnn-vulkan -i small.png -o big.png -s 4, for drafts, textures and stills; faces are checked by eye, and a finished film is upscaled once, last', guide: 'guides/local-ai.md#Upscale last' },
  { id: 'rife', name: 'RIFE (rife-ncnn-vulkan)', licence: 'MIT (RIFE and the ncnn-vulkan program)', checked: T, verified: true, url: 'https://github.com/hzwer/ECCV2022-RIFE', needs: 'any', install: 'the release zip from github.com/nihui/rife-ncnn-vulkan (one program, no Python)', into: 'frames out with ffmpeg, rife-ncnn-vulkan -i frames -o more, joined again with ffmpeg; fast action can smear, so audit the result', guide: 'guides/engines.md#The open-source survey' },
  { id: 'autoeditor', name: 'auto-editor', licence: 'Unlicense (public domain)', checked: T, verified: true, url: 'https://github.com/WyattBlue/auto-editor', needs: 'any', install: 'the official binary from its GitHub releases, put on the PATH (auto-editor.com/installing; brew on a Mac)', into: 'auto-editor talk.mp4 cuts the silences; node scripts/tighten.mjs --check then measures what is left', guide: 'guides/editing.md' },
  { id: 'scenedetect', name: 'PySceneDetect', licence: 'BSD-3-Clause', checked: T, verified: true, url: 'https://github.com/Breakthrough/PySceneDetect', needs: 'any', py: true, install: 'pip install scenedetect --upgrade', into: 'scenedetect -i reference.mp4 detect-adaptive list-scenes: every cut time of a reference, for study', guide: 'guides/frame-study.md' },
  { id: 'demucs', name: 'Demucs', licence: 'MIT (the maintained fork adefossez/demucs; facebookresearch/demucs is archived)', checked: T, verified: true, url: 'https://github.com/adefossez/demucs', needs: 'any', install: 'uv tool install demucs (uv brings its own Python)', into: 'demucs --two-stems vocals track.wav: voice and the rest as two WAVs. Only on sound you have the right to use', guide: 'guides/sound.md' },
  { id: 'kokoro', name: 'Kokoro-82M', licence: 'Apache-2.0 (code and weights)', checked: T, verified: true, url: 'https://github.com/hexgrad/kokoro', needs: 'any', py: true, install: 'pip install "kokoro>=0.9.4" soundfile', into: 'a WAV per script on the CPU, fast; one whole take, never line by line', guide: 'guides/sound.md' },
  { id: 'qwen3tts', name: 'Qwen3-TTS', licence: 'Apache-2.0 (code and weights)', checked: T, verified: true, url: 'https://github.com/QwenLM/Qwen3-TTS', needs: 'gpu8', py: true, install: 'pip install -U qwen-tts', into: 'a WAV with a designed or cloned voice (a clone only of a voice whose owner said yes: rights.mjs)', guide: 'guides/sound.md' },
  { id: 'chatterbox', name: 'Chatterbox', licence: 'MIT (every file it makes carries an inaudible watermark; retired by its makers in August 2026: no fixes)', checked: T, verified: true, url: 'https://github.com/resemble-ai/chatterbox', needs: 'any', py: true, install: 'pip install chatterbox-tts', into: 'a WAV with a cloned voice (only with that person\'s yes: rights.mjs); slow without a graphics card', guide: 'guides/sound.md' },
  { id: 'latentsync', name: 'LatentSync', licence: 'code Apache-2.0, weights OpenRAIL++ (within its use rules)', checked: T, verified: true, url: 'https://github.com/bytedance/LatentSync', needs: 'nvidia8', py: true, install: 'its repository and weights inside ComfyUI or on their own (guides/local-ai.md, "Relip a clip")', into: 'node scripts/local.mjs relip: only the mouth box comes from the model, measured after; the person\'s yes to new words first', guide: 'guides/local-ai.md#Relip a clip' },
  { id: 'ytdlp', name: 'yt-dlp', licence: 'Unlicense (public domain)', checked: T, verified: true, url: 'https://github.com/yt-dlp/yt-dlp', needs: 'any', install: 'winget install yt-dlp.yt-dlp, brew install yt-dlp, or the binary from its GitHub releases', into: 'a reference video on disk for study only (node scripts/brain.mjs study); never cut into a film or uploaded again', guide: 'guides/frame-study.md' },
  { id: 'polyhaven', name: 'Poly Haven', licence: 'CC0 (every HDRI, texture and model)', checked: T, verified: true, url: 'https://polyhaven.com/license', needs: 'any', install: 'nothing: polyhaven.com, or its API', into: 'an HDRI for the sky and light, PBR textures and models, in Blender or three.js; each one listed in rights.md', guide: 'guides/engines.md#The open-source survey' },
  { id: 'ambientcg', name: 'ambientCG', licence: 'CC0 1.0', checked: T, verified: true, url: 'https://docs.ambientcg.com/license/', needs: 'any', install: 'nothing: ambientcg.com', into: 'PBR material maps for Blender or three.js; each one listed in rights.md', guide: 'guides/engines.md#The open-source survey' },
  { id: 'quaternius', name: 'Quaternius', licence: 'CC0', checked: T, verified: true, url: 'https://quaternius.com/faq.html', needs: 'any', install: 'nothing: quaternius.com', into: 'low-poly models and animated characters as glTF or FBX; each pack listed in rights.md', guide: 'guides/engines.md#The open-source survey' },
  { id: 'wav2lip', name: 'Wav2Lip', licence: 'no licence file; its README allows research, academic and personal use only', nc: 'its open model is for research and personal use only', checked: T, verified: true, url: 'https://github.com/Rudrabha/Wav2Lip', needs: 'any', install: 'not offered', into: 'nothing: never in a film that earns', guide: 'guides/local-ai.md#Licences' },
  { id: 'mmaudio', name: 'MMAudio', licence: 'code MIT, weights CC-BY-NC 4.0', nc: 'its weights are CC-BY-NC 4.0', checked: T, verified: true, url: 'https://github.com/hkchengrex/MMAudio', needs: 'any', install: 'not offered', into: 'nothing: never in a film that earns', guide: 'guides/local-ai.md#Licences' },
  { id: 'f5tts', name: 'F5-TTS', licence: 'code MIT, weights CC-BY-NC', nc: 'its trained voices are CC-BY-NC', checked: T, verified: true, url: 'https://github.com/SWivid/F5-TTS', needs: 'any', install: 'not offered', into: 'nothing: never in a film that earns', guide: 'guides/local-ai.md#Licences' },
  { id: 'xtts', name: 'XTTS-v2', licence: 'Coqui Public Model License (non-commercial; Coqui has closed, so no commercial licence can be bought)', nc: 'its model licence is non-commercial and cannot be bought out', checked: T, verified: true, url: 'https://huggingface.co/coqui/XTTS-v2', needs: 'any', install: 'not offered', into: 'nothing: never in a film that earns', guide: 'guides/local-ai.md#Licences' },
  { id: 'musicgen', name: 'MusicGen (AudioCraft)', licence: 'code MIT, weights CC-BY-NC 4.0', nc: 'its weights are CC-BY-NC 4.0', checked: T, verified: true, url: 'https://github.com/facebookresearch/audiocraft', needs: 'any', install: 'not offered', into: 'nothing: never in a film that earns', guide: 'guides/local-ai.md#Licences' },
  // exact parts from measurements, and sound written as code (gmidave/ai-motion-studio named the group; each licence read at its own page)
  { id: 'cadquery', name: 'CadQuery', licence: 'Apache-2.0', checked: '2026-12-26', verified: true, url: 'https://github.com/CadQuery/cadquery', needs: 'any', install: 'uv run --with cadquery part.py (about 1.2 GB on disk the first time; uv brings its own Python)', into: 'an exact part as glTF for Blender or film.html, and STEP for a workshop', guide: 'guides/tools/exact-parts.md' },
  { id: 'openscad', name: 'OpenSCAD', licence: 'GPL-2.0 or later', checked: '2026-12-26', verified: true, url: 'https://github.com/openscad/openscad', needs: 'any', install: 'openscad.org', into: 'an exact part as STL from one text file, no Python', guide: 'guides/tools/exact-parts.md' },
  { id: 'freecad', name: 'FreeCAD', licence: 'LGPL-2.1', checked: '2026-12-26', verified: true, url: 'https://github.com/FreeCAD/FreeCAD', needs: 'any', install: 'freecad.org', into: 'a part opened and changed by hand; reads and writes STEP', guide: 'guides/tools/exact-parts.md' },
  { id: 'modelviewer', name: 'model-viewer', licence: 'Apache-2.0', checked: '2026-12-26', verified: true, url: 'https://github.com/google/model-viewer', needs: 'any', install: 'npm i @google/model-viewer, or one script tag', into: 'a product a visitor turns by hand on a web page, and sees in their room on a phone; not a film', guide: 'guides/engines.md#New open tools and when Odysseus picks them' },
  { id: 'tonejs', name: 'Tone.js', licence: 'MIT', checked: '2026-12-26', verified: true, url: 'https://github.com/Tonejs/Tone.js', needs: 'any', install: 'npm i tone', into: 'music and hits written as code on the beat, rendered offline to a WAV; a real sound effect still beats a synth one', guide: 'guides/sound.md' },
];
const byId = Object.fromEntries(TOOLS.map(t => [t.id, t]));

// ---------- routing: the job in words to the tool, in order of preference ----------
// the job is cleaning a picture's edge or taking its background away. "cut" counts as the verb only with an object after it ("cut out the figure", "cut the background"),
// never as the "cut" of "cut-out"; a background that is sound (music, noise) is not a picture's; a cut-out film that names its background is still animation.
const CLEAN = /\b(?:clean\w*|remov\w+|key|strip|cut(?:ting)?(?:[\s-]out)?(?=\s+(?:the|a|an|my|this|that|it|him|her|them|out)\b))\b[^.\n]{0,30}\b(?:cut.?outs?(?!\s+(?:animation|film|short|video|style|look|rig))|backgrounds?(?!\s+(?:music|sound|audio|noise|track|score|song|voices?|hum))|fringe|halo)\b|\bbackground removal\b|\b(?:white|green|dark) (?:rim|fringe|halo)\b|\b(?:rembg|birefnet)\b/i;
export const RULES = [
  { id: 'asset-from-concept', test: /\b(3d|blender)\b[^.\n]{0,40}\b(models?|characters?|props?|robots?|machines?|vehicles?|creatures?|assets?|mechs?)\b[^.\n]{0,60}\b(concept( art| sheet)?|turnaround|model sheet|character sheet|reference sheet|paint.?over)\b|\b(concept art|concept sheet|turnaround|model sheet)\b[^.\n]{0,40}\b(into|to|as) (an? )?(3d|blender)\b/i, tools: ['assetloop', 'anymachine', 'anypainter'], chain: true, why: 'a 3D model built from concept art: a builder agent, a fresh reviewer each round, the maker steering' },
  { id: 'math', test: /\b(math\w*|equation|proof|theorem|geometry|calculus|algebra|formula|graph of)\b/i, tools: ['manim', 'motion-canvas'], why: 'maths that draws and transforms' },
  { id: 'explainer', test: /\b(explain\w*|diagram|chart|infographic|data|stats|timeline|map)\b/i, tools: ['remotion', 'hyperframes', 'motion-canvas', 'revideo'], why: 'an explainer or diagram timed to the voice' },
  { id: 'icons', test: /\b(icons?|ui|interface|logo|buttons?|app screens?|lottie)\b/i, tools: ['lottie', 'dotlottie'], why: 'icons and UI motion' },
  { id: 'rive', test: /\b(interactive|state.?machine|rive|rigged vector|vector (character|puppet|mascot))\b/i, tools: ['rive'], why: 'an interactive or rigged vector character' },
  { id: 'real-place', test: /\b(real (place|location|room|building|house|street|site|shop|venue)|scan(ned)?|photogrammetry|splats?|gaussian|digital twin)\b|(\b(fpv|fly.?through|drone|360|orbit)\b.*\breal\b)|(\breal\b.*\b(fpv|fly.?through|drone|360|orbit)\b)/i, tools: ['nerfstudio', 'supersplat', 'spark'], chain: true, why: 'a real place as a set the camera can fly through: train, clean, render' },
  { id: 'mocap', test: /\b(act (it )?(myself|yourself|out)|mo.?cap|motion capture|human motion|webcam|pose|my own (moves|movement|body|acting)|dance)\b/i, tools: ['mediapipe', 'freemocap'], why: 'human motion acted by the maker' },
  { id: 'physics-keys', test: /\b(physics.?(weighted|based)|weight(y|ed)? (motion|keyframes)|believable (jump|fall|motion)|stunt keyframes|cascadeur)\b/i, tools: ['cascadeur'], why: 'keyframes with real weight and balance' },
  { id: 'hand-drawn', test: /\b(hand.?drawn|frame.?by.?frame|drawn by hand|traditional (2d|animation)|flipbook|cel animation|paint(ed)? frames)\b/i, tools: ['opentoonz', 'krita', 'pencil2d', 'synfig'], why: 'hand-drawn frame animation' },
  { id: 'cutout', test: new RegExp('^(?![\\s\\S]*(?:' + CLEAN.source + '))[\\s\\S]*\\b(cut.?out|tween(ed)?|vector rig|2d rig)\\b', 'i'), tools: ['synfig', 'opentoonz'], why: 'cut-out and tweened 2D rigs' },
  { id: 'exact-light', test: /\b(glass|caustics?|exact light|spectral|prism|gem|diamond|crystal|refraction|optics)\b/i, tools: ['luxcore', 'mitsuba'], why: 'glass, caustics and exact light' },
  { id: 'textures', test: /\b(procedural (texture|material)s?|pbr (maps|textures)|texture maps|tileable)\b/i, tools: ['materialmaker'], why: 'procedural textures' },
  { id: 'big-world', test: /\b(big|huge|open|large) (real.?time )?(world|environment|landscape|city)|near.?real (world|place|people)|photo.?real world|real.?time world\b/i, tools: ['unreal', 'o3de'], why: 'a big real-time world, near-real' },
  { id: 'hybrid', test: /\b(toon|stylis\w+|styliz\w+|low.?poly|cartoon 3d|3d (cartoon|explainer)|many frames|long 3d|fast (3d )?revisions)\b/i, tools: ['hybrid'], why: 'stylised 3D with many frames: Blender models, three.js renders' },
  { id: 'browser-physics', test: /\b(babylon|physics in the browser|browser 3d with physics)\b/i, tools: ['babylon'], why: 'browser 3D with built-in physics and GUI' },
  { id: 'playcanvas', test: /\bplaycanvas\b/i, tools: ['playcanvas'], why: 'the maker builds in PlayCanvas' },
  { id: 'exact-part', test: /\b(cad|cadquery|openscad|freecad|step file|parametric|(built|made|modelled|modeled|drawn) to scale|exact (parts?|dimensions|measurements)|real (measurements|dimensions)|engineering (drawing|part)|3d.?print(ed|able|ing)?(?! (look|style|effect|texture))|millimet(re|er)s?|gearbox|gear train|machined (part|piece|component)s?)\b|\b\d+(\.\d+)? ?mm (wide|thick|long|tall|high|deep|across|hole|bore|shaft|bolt|plate|diameter)\b/i, tools: ['cadquery', 'openscad', 'freecad'], why: 'a part built from its measurements, not modelled by eye' },
  { id: 'web-product', test: /\bproduct\b[^.\n]{0,40}\b(turn|spin|rotate|look around|3d)\b[^.\n]{0,40}\b(web ?(page|site)|shop page|online shop|store page)\b|\b3d product\b[^.\n]{0,30}\b(web ?(page|site)|shop|store)\b|\bmodel.?viewer\b/i, tools: ['modelviewer'], why: 'a product a visitor can turn on a web page' },
  { id: 'code-music', test: /\btone\.?js\b|\b(music|score|synth|beat)\b[^.\n]{0,20}\b(in|as|with|from) code\b/i, tools: ['tonejs'], why: 'music written as code, on the beat' },
  { id: 'product-viewer', test: /\b(product (turntable|viewer)|android|native app|pbr product)\b/i, tools: ['filament'], why: 'a real-time PBR product in an app' },
  { id: 'mix-by-hand', test: /\b(mix(ed|ing)? (it |the sound |the audio )?by hand|(sound|audio) (mix(ed|ing)?|design(ed)?) by hand|sound design|foley|daw|ardour|mixing studio|(sound|audio) layers?|layer(ed|ing)? (the )?(sound|audio)|(every|each) (footstep|step|hit|sound effect))\b/i, tools: ['ardour'], why: 'the film\'s sound built and mixed by hand in layers' },
  { id: 'own-music', test: /\b(my own (music|score|beat)|write (the |my own )?(music|score)|compose (the |my own )?(music|score)|lmms|piano roll)\b/i, tools: ['lmms'], why: 'a score written by hand, rights yours' },
  { id: 'edit-recording', test: /\b(audacity|record (my|a) voice|clean (up )?(a|my|the) recording)\b/i, tools: ['audacity'], why: 'one recording edited by hand' },
  { id: 'props', test: /\b(blockbench|voxel|blocky|quick (low.?poly )?props?|low.?poly props?)\b/i, tools: ['blockbench'], why: 'quick low-poly props' },
  { id: 'boards-by-hand', test: /\b(storyboarder|no (ai )?image (tool|maker)|draw (the )?boards?|boards? by hand)\b/i, tools: ['storyboarder', 'krita'], why: 'boards with no AI image tool' },
  { id: 'photos', test: /\b(raw photos?|camera photos?|my (own )?photos?|retouch\w*|gimp|darktable)\b/i, tools: ['darktable', 'gimp'], why: 'real photos edited by hand' },
  { id: 'composite', test: /\b(composit\w*|keying|green ?screen|roto\w*)\b/i, tools: ['natron'], why: 'node compositing' },
  // the open-source survey: one free tool per everyday job. Non-commercial ones are listed so the answer can say why not.
  { id: 'rig', test: /\brig(s|ged|ging)?\b(?![^.\n]{0,12}\b(vector|2d)\b)[^.\n]{0,30}\b(figure|character|model|body|biped|humanoid|creature|mesh)\b|\b(figure|character|model|mesh)\b[^.\n]{0,30}\brig(ged|ging)\b|\brigify\b|\barmature\b/i, tools: ['rigify'], why: 'a skeleton and controls for a 3D figure' },
  { id: 'cutout-clean', test: CLEAN, tools: ['rembg'], why: 'a subject cut cleanly from its background, hair and edges kept' },
  { id: 'steady', test: /\b(stead(y|ied|ier)|stabili[sz]\w*|shaky|deshake|wobbl(y|ing))\b/i, tools: ['ffmpeg'], why: 'a shaky clip made steady' },
  { id: 'word-times', test: /\b(word.?tim(ed|ings?|es)|word.?level|transcri(be|bed|bing|pt|ption)|subtitles? from|captions? from|timed captions?|speech.?to.?text)\b/i, tools: ['whisperx', 'fasterwhisper', 'whispercpp'], why: 'the time of every spoken word, for captions and cuts' },
  { id: 'upscale', test: /\b(upscal\w+|enlarge|low.?res(olution)?)\b/i, tools: ['realesrgan'], why: 'a small picture enlarged' },
  { id: 'smooth', test: /\b(interpolat\w+|slow.?mo(tion)?|choppy|60 ?fps|in.?between frames)\b/i, tools: ['rife'], why: 'frames added in between, for smooth slow motion or a higher frame rate' },
  { id: 'silences', test: /\b(cut|remove|trim|strip)\b[^.\n]{0,25}\b(silences?|dead air|pauses)\b|\bauto.?editor\b/i, tools: ['autoeditor'], why: 'the silences cut from a recording' },
  { id: 'find-cuts', test: /\b(find|detect|list|count)\b[^.\n]{0,30}\b(cuts|shots|scene changes|scenes)\b|\bscene.?detect\w*\b/i, tools: ['scenedetect'], why: 'every cut in a reference video, timed' },
  { id: 'stems', test: /\b(split|separate|isolate|pull)\b[^.\n]{0,30}\b(vocals?|music|voice|drums|bass|stems?)\b|\bdemucs\b|\bstem (split|separation)\b/i, tools: ['demucs'], why: 'a track split into voice and music' },
  { id: 'free-voice', test: /\b(free|local|offline|open.?source)\b[^.\n]{0,30}\b(voice|narrat\w+|tts|text.?to.?speech|voiceover)\b|\b(kokoro|chatterbox|qwen.?3?.?tts|f5.?tts|xtts)\b/i, tools: ['kokoro', 'qwen3tts', 'chatterbox', 'f5tts', 'xtts'], why: 'a free voice that runs on this machine: offered with a sample, never chosen, because the maker picks the voice tool' },
  { id: 'lip-sync', test: /\b(lip.?sync\w*|re.?lip|wav2lip|latentsync)\b/i, tools: ['latentsync', 'wav2lip'], why: 'new words on the mouth of a clip that exists' },
  { id: 'sound-from-picture', test: /\b(sound|audio) (for|from) (the |a )?(video|clip|picture)\b|\bvideo.?to.?(audio|sound)\b|\bmmaudio\b/i, tools: ['mmaudio'], why: 'sound made from the picture by a model' },
  { id: 'model-music', test: /\b(musicgen|audiocraft)\b/i, tools: ['musicgen'], why: 'music from a model' },
  { id: 'reference-video', test: /\b(download|pull|grab|save)\b[^.\n]{0,30}\b(reference|youtube|tiktok|video|reel)\b|\byt.?dlp\b/i, tools: ['ytdlp'], why: 'a reference video on disk, for study only' },
  { id: 'free-assets', test: /\b(hdris?|free (textures?|materials?|(3d )?models?|assets?)|cc0)\b/i, tools: ['polyhaven', 'ambientcg', 'quaternius'], why: 'free skies, materials and models, CC0' },
];
// the everyday jobs of each stage that a free tool does: every brief names the first pick for this machine by itself (agents.mjs brief)
export const STAGE_JOBS = {
  research: [['A reference video to study', 'download a reference video to study']],
  board: [['Boards with no image tool', 'draw the boards by hand']],
  look: [['Free skies, materials and models', 'free textures and an HDRI for the set']],
  make: [['Rig a figure', 'rig a figure'], ['Clean a cutout', 'clean a cutout'], ['Free skies, materials and models', 'free textures and an HDRI for the set']],
  edit: [['Steady a shaky clip', 'steady a shaky clip'], ['Cut the silences from a recording', 'cut the silences out of a recording'], ['Find the cuts in a reference', 'find the cuts in a reference video']],
  sound: [['Split a voice from its music', 'split the voice from the music'], ['A free voice (offer it with a sample; the maker picks the voice tool)', 'a free voice on this machine'], ['The mix by hand', 'mix the sound by hand in layers']],
  finish: [['Word-timed captions', 'word-timed captions'], ['Enlarge a small picture', 'upscale a low-res picture'], ['Smooth a choppy clip', 'smooth a choppy clip']],
  package: [['Clean a cutout for the thumbnail', 'clean a cutout'], ['Your own photos', 'edit my own photos']],
};

// the tools for a job on this machine: picks (in order), and held ones with the reason
export function routeJob(job, m = machine(), tools = TOOLS, rules = RULES) {
  const T = Object.fromEntries(tools.map(t => [t.id, t])), picks = [], held = [], seen = new Set();
  let py; const pyHere = () => py ??= (m.python ?? hasPython());
  for (const r of rules) {
    if (!r.test.test(String(job))) continue;
    // a tool that needs Python goes after the ones that do not when Python is not on this machine (a chain keeps its order: it is the order of the work)
    let list = r.tools.map(id => T[id]).filter(Boolean);
    if (!r.chain && list.some(t => t.py && !t.nc) && !pyHere()) list = [...list.filter(t => !t.py), ...list.filter(t => t.py)];
    for (const t of list) {
      const id = t.id;
      if (seen.has(id)) continue; seen.add(id);
      if (t.nc) { held.push({ tool: t, rule: r.id, reason: `NOT for a monetised channel: ${t.nc} (${t.licence}, checked ${t.checked}). Never picked; a private test only, and only on the maker's yes.` }); continue }
      if (!t.verified || !t.licence) { held.push({ tool: t, rule: r.id, reason: 'licence not verified: ask the maker before using it, never picked on its own' }); continue }
      const n = NEEDS[t.needs] || NEEDS.any;
      if (!n.ok(m)) { held.push({ tool: t, rule: r.id, reason: `needs ${n.says}; this machine has ${m.gpu ? m.gpu.name + (m.gpu.vramGB ? ' ' + m.gpu.vramGB + ' GB' : '') : 'no graphics card'}. ${id === 'nerfstudio' ? 'Train on a rented GPU, or bring a .ply made elsewhere; SuperSplat and the three.js viewer still work here.' : 'A rented machine, or the next tool in the list.'}` }); continue }
      picks.push({ tool: t, rule: r.id, why: r.why, chain: !!r.chain, noPy: !!t.py && !pyHere() });
    }
  }
  return { picks, held };
}

const NO_PY = ' Python 3 is not on this machine: that comes first (python.org), also on the maker\'s yes.';
// the answer as the maker reads it: each pick with its licence, the date it was read, the way into the film and the install line
export function routeText(job, m = machine()) {
  const { picks, held } = routeJob(job, m), L = [`ROUTE for "${job}" on this machine (${describe(m)})`];
  if (!picks.length && !held.length) L.push('- No special tool: the usual routes (node scripts/ways.mjs) cover it.');
  picks.forEach((p, i) => L.push(`${i ? (p.chain ? '  then' : '  or') : '- Picked'}: ${p.tool.name} (${p.why}). Licence: ${p.tool.licence}, checked ${p.tool.checked}.${SEP(p.tool)} Into the film: ${p.tool.into}. Install (after the maker's yes): ${p.tool.install}.${p.noPy ? NO_PY : ''} Guide: ${p.tool.guide}`));
  held.forEach(h => L.push(`- Held back: ${h.tool.name}: ${h.reason}`));
  return L.join('\n');
}
// the lines a stage's brief shows by itself: the first free tool for each of the stage's everyday jobs on this machine
export function stageLines(stage, m = machine()) {
  const L = [];
  for (const [label, job] of STAGE_JOBS[stage] || []) { const p = routeJob(job, m).picks[0]; if (p) L.push(`${label}: ${p.tool.name}. Licence: ${p.tool.licence}, checked ${p.tool.checked}.${SEP(p.tool)} Install: ${p.tool.install}.${p.noPy ? NO_PY : ''}`) }
  return L.length ? ['Free tool first: paid only after the free one failed on a real shot, then the price, then the maker\'s yes. Nothing here is installed without that yes.', ...L] : [];
}

// ---------- the render route for this machine ----------
const ORDER = ['cycles', 'eevee', 'three-gpu', 'three'];
const LABEL = { cycles: 'Blender Cycles', eevee: 'Blender Eevee', 'three-gpu': 'three.js on the graphics card (FILM_GPU=1)', three: 'three.js in software (no graphics card)' };
export function readBench(file = BENCH_FILE) { try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return null } }
// seconds a frame at full HD, from a bench at a smaller size: assumes time grows with pixel count (close for Cycles and
// software three.js; Eevee and three.js on the card grow less, so this is an upper bound for them)
const fullHD = (spf, size) => { const [w, h] = String(size || '960x540').split('x').map(Number); return spf * (1920 * 1080) / (w * h) };
export function pickRender(m, bench, o = {}) {
  const seconds = +(o.seconds || 60), fps = +(o.fps || 24), budget = +(o.budget || 8), frames = Math.round(seconds * fps), cls = classOf(m);
  const guess = { strong: 'cycles', mid: 'eevee', weak: 'three' }[cls];
  const why = { strong: `a strong card (${m.gpu?.name}, ${m.gpu?.vramGB} GB): Cycles for the finals, Eevee for drafts`, mid: `a mid card (${m.gpu?.name}${m.gpu?.vramGB ? ', ' + m.gpu.vramGB + ' GB' : ''}): Eevee renders in seconds a frame; Cycles only for a few hero shots`, weak: 'no usable graphics card: three.js in the browser (the hybrid route: model in Blender, render in three.js) is the only route that finishes in hours' }[cls];
  let engine = guess, reason = 'Guess from the machine: ' + why + '. Run engines.mjs bench to measure it.', measured = null;
  const sameMachine = bench && (!bench.machine?.gpu || !m.gpu || bench.machine.gpu === m.gpu.name);
  if (bench && sameMachine) {
    const est = ORDER.filter(e => bench.results?.[e]?.spf).map(e => ({ e, hours: fullHD(bench.results[e].spf, bench.size) * frames / 3600 }));
    const fit = est.find(x => x.hours <= budget);
    if (est.length) {
      measured = est;
      if (fit) { engine = fit.e; reason = `Measured on this machine (${bench.date}): ${LABEL[fit.e]} renders a ${seconds} s film at ${fps} fps in about ${fit.hours.toFixed(1)} h at 1920x1080, within the ${budget} h budget${est[0].e !== fit.e ? `; ${LABEL[est[0].e]} would take about ${est[0].hours.toFixed(1)} h` : ''}.` }
      else { const f = est[est.length - 1]; engine = f.e; reason = `Measured on this machine (${bench.date}): even ${LABEL[f.e]} needs about ${f.hours.toFixed(1)} h for this film, over the ${budget} h budget: render overnight, on another computer or on a rented card, or ask the maker what they would give up (guides/picture-first.md).` }
    }
  } else if (bench) reason += ` (The saved bench was made on ${bench.machine?.gpu || 'another machine'}, not this one: ignored.)`;
  const stylised = /toon|stylis|styliz|explainer|2d|low.?poly|cartoon|inked/i.test(o.look || '');
  const extra = stylised && engine !== 'three' && engine !== 'three-gpu' ? `For a ${o.look} look the hybrid route (models from Blender, animated and rendered in three.js) is enough and much faster; keep ${LABEL[engine]} for shots that need bounced light, soft shadows or glass.` : null;
  return { cls, engine, label: LABEL[engine], reason, extra, measured };
}
// the make brief: which program draws it, without the card's name (guides/picture-first.md)
export function routeLines(o = {}, m = machine(), bench = readBench()) {
  const p = pickRender(m, bench, o);
  return [`Draw it with: ${p.label.replace(/ \((no|on the) graphics card\)/i, '')}. This says which program draws the film, never how much detail it may have.`, ...(p.extra ? [p.extra] : []), 'Nothing is installed without the maker\'s yes: print the install line, wait.'];
}
// the lines engines.mjs pick and ways.mjs show
export function suggestLines(o = {}, m = machine(), bench = readBench()) {
  const p = pickRender(m, bench, o), heavy = TOOLS.filter(t => t.needs !== 'any' && !(NEEDS[t.needs].ok(m)));
  return [`Suggested for this machine (${describe(m)}): ${p.label}. ${p.reason}`, ...(p.extra ? [p.extra] : []),
    heavy.length ? `Held back on this machine: ${heavy.map(t => `${t.name} (needs ${NEEDS[t.needs].says})`).join('; ')}.` : 'Every tool in the list fits this machine.',
    'This picks the program that draws the film, not how good it may look: plan the full picture first (guides/picture-first.md).',
    'Tool per job: node scripts/engines.mjs route "<the job>". Nothing is installed without the maker\'s yes: print the install line, wait.'];
}

// ---------- the timing test ----------
const PY = `import bpy, sys, time, json, math
a = sys.argv[sys.argv.index('--') + 1:]
eng, w, h, frames, samples, out = a[0], int(a[1]), int(a[2]), int(a[3]), int(a[4]), a[5]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
def principled(col):
    m = bpy.data.materials.new('m')
    try: m.use_nodes = True
    except Exception: pass
    p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    next(s for s in p.inputs if s.identifier == 'Base Color').default_value = col
    next(s for s in p.inputs if s.identifier == 'Roughness').default_value = 0.4
    return m
bpy.ops.mesh.primitive_plane_add(size=20); bpy.context.object.data.materials.append(principled((0.6, 0.6, 0.55, 1)))
for i in range(12):
    t = i / 12 * 2 * math.pi
    if i % 2: bpy.ops.mesh.primitive_uv_sphere_add(radius=0.5, location=(3 * math.cos(t), 3 * math.sin(t), 0.5))
    else: bpy.ops.mesh.primitive_cube_add(size=0.8, location=(3 * math.cos(t), 3 * math.sin(t), 0.4))
    bpy.context.object.data.materials.append(principled((0.2 + 0.06 * i, 0.4, 0.8 - 0.05 * i, 1)))
bpy.ops.object.light_add(type='SUN'); s = bpy.context.object; s.data.energy = 3; s.rotation_euler = (0.6, 0.2, 0.8)
wo = bpy.data.worlds.new('w'); sc.world = wo
try:
    wo.use_nodes = True
    bg = next(n for n in wo.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (0.5, 0.6, 0.8, 1)
except Exception: wo.color = (0.5, 0.6, 0.8)
bpy.ops.object.empty_add(location=(0, 0, 0.5)); target = bpy.context.object
bpy.ops.object.camera_add(); cam = bpy.context.object; sc.camera = cam
c = cam.constraints.new('TRACK_TO'); c.target = target; c.track_axis = 'TRACK_NEGATIVE_Z'; c.up_axis = 'UP_Y'
device = 'CPU'
if eng == 'cycles':
    sc.render.engine = 'CYCLES'
    try:
        pr = bpy.context.preferences.addons['cycles'].preferences
        for kind in ('OPTIX', 'CUDA', 'HIP', 'METAL', 'ONEAPI'):
            try:
                pr.compute_device_type = kind; pr.get_devices()
                ds = [d for d in pr.devices if d.type == kind]
                if ds:
                    for d in pr.devices: d.use = d.type == kind
                    sc.cycles.device = 'GPU'; device = 'GPU ' + kind; break
            except Exception: pass
    except Exception: pass
    sc.cycles.samples = samples; sc.cycles.use_denoising = False
else:
    for e in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE'):
        try: sc.render.engine = e; break
        except TypeError: pass
    device = 'GPU'; samples = getattr(sc.eevee, 'taa_render_samples', 0)
sc.render.resolution_x = w; sc.render.resolution_y = h; sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = 'PNG'
times = []
for f in range(frames):
    t = f / 24 * 0.6
    cam.location = (8 * math.cos(t), 8 * math.sin(t), 3.5)
    sc.render.filepath = out + '/f%03d.png' % f
    t0 = time.perf_counter(); bpy.ops.render.render(write_still=True); times.append(time.perf_counter() - t0)
print('BENCH_JSON ' + json.dumps({'times': times, 'device': device, 'samples': samples, 'engine': sc.render.engine}))
`;
const PAGE = (three, w, h) => `<!doctype html><html><body style="margin:0;background:#000">
<script type="importmap">{"imports":{"three":${JSON.stringify(three)}}}</script>
<script type="module">
import * as THREE from 'three';
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(${w}, ${h}); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; document.body.appendChild(r.domElement);
const s = new THREE.Scene(); s.background = new THREE.Color(0x8099cc);
const cam = new THREE.PerspectiveCamera(39.6, ${w / h}, 0.1, 100);
const g = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshStandardMaterial({ color: 0x9a9a8c, roughness: 0.4 })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; s.add(g);
for (let i = 0; i < 12; i++) { const t = i / 12 * Math.PI * 2, m = new THREE.Mesh(i % 2 ? new THREE.SphereGeometry(0.5, 32, 16) : new THREE.BoxGeometry(0.8, 0.8, 0.8), new THREE.MeshStandardMaterial({ color: new THREE.Color(0.2 + 0.06 * i, 0.4, 0.8 - 0.05 * i), roughness: 0.4 })); m.position.set(3 * Math.cos(t), i % 2 ? 0.5 : 0.4, 3 * Math.sin(t)); m.castShadow = true; s.add(m) }
s.add(new THREE.HemisphereLight(0x8099cc, 0x444433, 0.8));
const sun = new THREE.DirectionalLight(0xffffff, 3); sun.position.set(5, 10, 4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 }); s.add(sun);
window.film = { seconds: 1, draw(t) { const a = t * 0.6; cam.position.set(8 * Math.cos(a), 3.5, 8 * Math.sin(a)); cam.lookAt(0, 0.5, 0); r.render(s, cam) } };
</script></body></html>`;

function benchBlender(exe, eng, o, dir) {
  const py = path.join(dir, 'bench.py'), out = path.join(dir, eng); fs.writeFileSync(py, PY); fs.mkdirSync(out, { recursive: true });
  const q = spawnSync(exe, ['-b', '--factory-startup', '--python', py, '--', eng, String(o.w), String(o.h), String(o.frames), String(o.samples), out.replace(/\\/g, '/')], { encoding: 'utf8', timeout: 30 * 60000, maxBuffer: 64 << 20 });
  const line = (q.stdout || '').split(/\r?\n/).find(l => l.startsWith('BENCH_JSON '));
  if (!line) return { skipped: 'Blender ran but gave no timing: ' + ((q.stderr || q.stdout || q.error?.message || '').trim().split(/\r?\n/).slice(-2).join(' ') || 'no output') };
  const j = JSON.parse(line.slice(11)), rest = j.times.length > 1 ? j.times.slice(1) : j.times, sorted = [...rest].sort((a, b) => a - b);
  return { spf: +sorted[Math.floor(sorted.length / 2)].toFixed(3), first: +j.times[0].toFixed(3), device: j.device, samples: j.samples, frames: j.times.length };
}
async function benchThree(o, dir, gpuMode) {
  const { open, fileUrl, findBrowser } = await import('./browser.mjs');
  if (!findBrowser()) return { skipped: 'no Chrome, Edge or Chromium found' };
  const src = o.three ? fileUrl(o.three) : 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
  const page = path.join(dir, 'bench.html'); fs.writeFileSync(page, PAGE(src, o.w, o.h));
  const was = process.env.FILM_GPU; if (gpuMode) process.env.FILM_GPU = '1'; else delete process.env.FILM_GPU;
  let b; try { b = await open(fileUrl(page), o.w, o.h, { allow: o.three ? [path.dirname(path.resolve(o.three))] : [] }) } catch (e) { return { skipped: `three.js did not load (${e.message.slice(0, 120)}). Offline? Pass --three <three.module.js>.` } }
  finally { if (was === undefined) delete process.env.FILM_GPU; else process.env.FILM_GPU = was }
  try {
    const times = [];
    for (let f = 0; f < o.frames; f++) { const t0 = performance.now(); await b.run(`Promise.resolve(film.draw(${f / 24})).then(paint)`); await b.shot(); times.push((performance.now() - t0) / 1000) }
    const rest = times.length > 1 ? times.slice(1) : times, sorted = [...rest].sort((a, b) => a - b);
    return { spf: +sorted[Math.floor(sorted.length / 2)].toFixed(3), first: +times[0].toFixed(3), device: gpuMode ? 'GPU (FILM_GPU=1)' : 'software (SwiftShader)', frames: times.length };
  } finally { await b.close() }
}
export async function bench(o = {}) {
  const [w, h] = String(o.size || '960x540').split('x').map(Number), frames = Math.max(1, Math.min(10, +(o.frames || 3))), samples = +(o.samples || 64);
  const want = String(o.engines || 'cycles,eevee,three,three-gpu').split(',').map(s => s.trim()).filter(Boolean);
  const exe = o.blender ? (fs.existsSync(o.blender) ? o.blender : null) : (process.env.BLENDER && fs.existsSync(process.env.BLENDER) ? process.env.BLENDER : findBlender());
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ody-bench-')), m = machine(), results = {};
  try {
    for (const e of want) {
      if (e === 'cycles' || e === 'eevee') results[e] = exe ? benchBlender(exe, e, { w, h, frames, samples }, dir) : { skipped: `Blender is not installed${o.blender ? ' at ' + o.blender : ''}. Install: blender.org (about 400 MB), after the maker's yes` };
      else if (e === 'three' || e === 'three-gpu') results[e] = await benchThree({ w, h, frames, three: o.three }, dir, e === 'three-gpu');
      else results[e] = { skipped: 'unknown engine (cycles, eevee, three, three-gpu)' };
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }) } // the frames are thrown away: only the timings count
  return { date: new Date().toISOString().slice(0, 10), size: `${w}x${h}`, frames, machine: { gpu: m.gpu?.name || null, vramGB: m.gpu?.vramGB || null, cpu: m.cpu, ramGB: m.ramGB }, results };
}
export function benchReport(B, o = {}) {
  const seconds = +(o.seconds || 60), fps = +(o.fps || 24), n = Math.round(seconds * fps), hm = s => s >= 3600 ? (s / 3600).toFixed(1) + ' h' : s >= 60 ? Math.round(s / 60) + ' min' : Math.round(s) + ' s';
  const L = [`BENCH: the same scene (ground, 12 objects, sun with shadows, a moving camera), ${B.frames} frames at ${B.size}, ${B.date}`, `Machine: ${B.machine.gpu || 'no graphics card found'}${B.machine.vramGB ? ', ' + B.machine.vramGB + ' GB' : ''}; ${B.machine.cpu}; ${B.machine.ramGB} GB RAM`, ''];
  for (const e of Object.keys(B.results)) { const r = B.results[e]; L.push(r.spf ? `- ${LABEL[e] || e}: ${r.spf} s a frame (${r.device}${r.samples ? ', ' + r.samples + ' samples' : ''}; first frame ${r.first} s with start-up, not counted)` : `- ${LABEL[e] || e}: skipped: ${r.skipped}`) }
  if (!Object.values(B.results).some(r => r.spf)) return [...L, '', 'Nothing measured: no projection.'].join('\n');
  L.push('', `PROJECTED FOR A ${seconds} s FILM AT ${fps} fps (${n} frames)`);
  for (const e of Object.keys(B.results)) { const r = B.results[e]; if (r.spf) L.push(`- ${LABEL[e] || e}: ${hm(r.spf * n)} at ${B.size}; about ${hm(fullHD(r.spf, B.size) * n)} at 1920x1080 (rough: assumes time grows with pixels; an upper bound for Eevee and three.js on the card)`) }
  L.push('', 'The gap is a constant factor per frame, not exponential: it stays the same ratio for any length.');
  return L.join('\n');
}

// ---------- self-test ----------
function selfTest() {
  const fail = []; const t = (ok, what) => { if (!ok) fail.push(what) };
  const P = PROFILES, ids = (job, m) => routeJob(job, m).picks.map(p => p.tool.id);
  for (const r of RULES) for (const id of r.tools) t(byId[id], `rule ${r.id} names unknown tool ${id}`);
  for (const x of TOOLS) t(x.licence && x.checked && x.install && x.into && x.guide, `tool ${x.id} lacks a licence, date, install line, way in or guide`);
  t(ids('an explainer about taxes', P.mid).includes('remotion') && ids('an explainer about taxes', P.mid).includes('motion-canvas'), 'explainer -> Remotion and Motion Canvas');
  t(ids('a maths proof animation', P.mid)[0] === 'manim', 'maths -> Manim first');
  t(ids('I want to mix the sound by hand in layers', P.weak)[0] === 'ardour', 'mix by hand -> Ardour');
  t(ids('I want the sound mixed by hand, every footstep and hit layered', P.weak)[0] === 'ardour', 'sound mixed by hand -> Ardour');
  t(ids('write my own music for the film', P.weak)[0] === 'lmms', 'own music -> LMMS');
  t(ids('quick low-poly props for the set', P.weak).includes('blockbench'), 'props -> Blockbench');
  t(ids('I have no image tool, draw the boards', P.weak)[0] === 'storyboarder', 'no image tool -> Storyboarder');
  t(ids('edit my own photos for the thumbnail', P.weak)[0] === 'darktable', 'photos -> darktable');
  t(ids('animated icons for the app UI', P.weak)[0] === 'lottie', 'icons -> Lottie');
  t(ids('an interactive vector character', P.weak)[0] === 'rive', 'interactive vector character -> Rive');
  t(ids('fpv fly-through of a real place', P.strong).join() === 'nerfstudio,supersplat,spark', 'real place fly-through -> splat route on a strong card');
  const weak = routeJob('360 orbit of a real location', P.weak);
  t(!weak.picks.some(p => p.tool.id === 'nerfstudio') && weak.held.some(h => h.tool.id === 'nerfstudio') && weak.picks.some(p => p.tool.id === 'spark'), 'weak machine: no splat training offered, the viewer still is');
  t(ids('act it yourself with a webcam', P.weak)[0] === 'mediapipe', 'act it yourself -> MediaPipe');
  t(ids('hand-drawn frame by frame animation', P.weak)[0] === 'opentoonz', 'hand-drawn -> OpenToonz');
  t(ids('a glass of water with caustics', P.weak)[0] === 'luxcore', 'glass -> LuxCore');
  t(ids('a gearbox built to scale from its drawing', P.weak)[0] === 'cadquery' && ids('a bracket 80 mm wide with four holes', P.weak)[0] === 'cadquery', 'exact part -> CadQuery');
  t(!ids('a portrait on a 35mm lens', P.weak).includes('cadquery') && !ids('shot with a 50 mm lens', P.weak).includes('cadquery'), 'a lens in mm is not a part');
  t(!ids('a 3d printed look for a title', P.weak).includes('cadquery'), 'a printed look is a style, not a part');
  for (const q of ['a short film shot on 35mm', '35mm grain for the intro', 'two actors standing to scale in the doorway', 'export the thumbnail at the exact size', 'a machined metal look for the title']) t(!ids(q, P.weak).includes('cadquery'), 'not a part to build: ' + q);
  t(!ids('a product video for our website', P.weak).includes('modelviewer'), 'a product film is a film, not a viewer');
  t(ids('a product visitors can turn on my web page', P.weak)[0] === 'modelviewer', 'product on a web page -> model-viewer');
  t(ids('a synth score in code', P.weak).includes('tonejs'), 'music as code -> Tone.js');
  t(ids('procedural textures for the walls', P.weak)[0] === 'materialmaker', 'textures -> Material Maker');
  t(ids('a big real-time world', P.strong)[0] === 'unreal' && !ids('a big real-time world', P.weak).includes('unreal'), 'big world -> Unreal, not on a weak machine');
  t(ids('physics-weighted keyframes for a jump', P.weak)[0] === 'cascadeur', 'weighted keyframes -> Cascadeur');
  t(ids('a toon 3d explainer with many frames', P.weak).includes('hybrid'), 'toon 3D -> hybrid route');
  t(ids('build a 3D robot from one piece of concept art', P.weak)[0] === 'assetloop' && ids('turn this concept sheet into a 3D model', P.mid)[0] === 'assetloop' && ids('a low-poly 3D prop from the turnaround', P.weak)[0] === 'assetloop', 'a 3D model from concept art -> the steered asset loop first');
  const fake = [...TOOLS, { id: 'mystery', name: 'Mystery', licence: null, verified: false, needs: 'any' }], rr = [{ id: 'x', test: /mystery/, tools: ['mystery'], why: 'x' }];
  const u = routeJob('mystery job', P.strong, fake, rr); t(!u.picks.length && /licence not verified/.test(u.held[0]?.reason), 'an unverified licence is never auto-routed');
  t(pickRender(P.strong, null).engine === 'cycles' && pickRender(P.mid, null).engine === 'eevee' && pickRender(P.weak, null).engine === 'three', 'machine guess: strong Cycles, mid Eevee, weak three.js');
  const B = { date: 'test', size: '480x270', machine: { gpu: 'test card 8 GB' }, results: { cycles: { spf: 0.5 }, eevee: { spf: 0.1 }, three: { spf: 0.05 } } };
  t(pickRender(P.mid, B, { seconds: 60, fps: 24, budget: 8 }).engine === 'cycles', 'a bench showing Cycles fits overrides the mid guess'); // 0.5*16*1440/3600 = 3.2 h
  t(pickRender(P.mid, { ...B, results: { cycles: { spf: 5 }, eevee: { spf: 0.1 } } }, { seconds: 60, fps: 24, budget: 8 }).engine === 'eevee', 'a bench showing Cycles too slow falls back to Eevee');
  t(/ignored/.test(pickRender(P.strong, B).reason), 'a bench from another machine is ignored');
  t(/hybrid/.test(pickRender(P.strong, null, { look: 'toon' }).extra || ''), 'a toon look on a strong card points to the hybrid route');
  t(classOf({ gpu: { name: 'AMD Radeon RX 7800 XT', vramGB: null, nvidia: false } }) === 'mid' && classOf({ gpu: { name: 'Intel(R) UHD Graphics', vramGB: null, nvidia: false } }) === 'weak', 'non-NVIDIA cards classed by name');
  // the open-source survey (21 Dec): real questions give the right tool, its licence, the date it was read and the install line
  const py = { ...P.weak, python: true }, noPy = { ...P.weak, python: false };
  for (const [job, id] of [['rig a figure', 'rigify'], ['clean a cutout', 'rembg'], ['steady a clip', 'ffmpeg'], ['word-timed captions from the voice', 'whisperx'],
    ['upscale a low-res picture', 'realesrgan'], ['smooth a choppy clip to 60 fps', 'rife'], ['cut the silences out of my recording', 'autoeditor'],
    ['find the cuts in a reference video', 'scenedetect'], ['split the voice from the music', 'demucs'], ['a free voice on this machine for the narration', 'kokoro'],
    ['free textures and an HDRI for the set', 'polyhaven'], ['download a reference video to study', 'ytdlp'], ['lip sync a clip to a new voice', 'latentsync']]) {
    const m = id === 'latentsync' ? { ...P.mid, python: true } : py, got = ids(job, m)[0], x = byId[id], text = routeText(job, m);
    t(got === id, `"${job}" -> ${id} first (got ${got || 'nothing'})`);
    t(x && text.includes(x.licence) && text.includes('checked ' + x.checked) && text.includes(x.install), `"${job}": the answer prints the tool's licence, the date it was read and its install line`);
  }
  for (const x of TOOLS.filter(x => x.checked === T)) t(/^https:\/\//.test(x.url || ''), `survey tool ${x.id} names the page its licence was read on`);
  t(ids('an interactive or rigged vector character', py).join() === 'rive', 'a rigged vector character is still Rive alone, not Rigify');
  t(ids('a cut-out animation with tweened limbs', py)[0] === 'synfig' && !ids('a cut-out animation with tweened limbs', py).includes('rembg'), 'cut-out animation is still Synfig, not background removal');
  t(!ids('clean a cutout', py).includes('synfig'), 'cleaning a cutout does not offer an animation program');
  // review round 2: a cut-out film that names its background is still animation; "cut" of "cut-out" is not the verb; background music is not a picture background
  t(ids('a cut-out animation on a paper background', py).join() === 'synfig,opentoonz', 'a cut-out animation on a paper background is Synfig then OpenToonz, not background removal (got ' + (ids('a cut-out animation on a paper background', py).join() || 'nothing') + ')');
  t(ids('cut-out characters over a painted background', py).join() === 'synfig,opentoonz', 'cut-out characters over a painted background are Synfig then OpenToonz (got ' + (ids('cut-out characters over a painted background', py).join() || 'nothing') + ')');
  t(!ids('cut the background music', py).includes('rembg'), 'cutting the background music is not background removal');
  t(ids('clean a cutout', py).join() === 'rembg' && ids('remove the background from a picture', py)[0] === 'rembg' && ids('cut out the character from its background', py)[0] === 'rembg', 'cleaning a cutout, removing a background and cutting a subject out are still rembg');
  // this machine: a tool that needs Python goes after one that does not when Python is missing, and says so; with Python the survey's order holds
  t(ids('word-timed captions from the voice', noPy)[0] === 'whispercpp' && ids('word-timed captions from the voice', noPy).includes('whisperx'), 'no Python here: whisper.cpp (one program) first, WhisperX still offered');
  t(/Python 3 is not on this machine/.test(routeText('clean a cutout', noPy)) && !/Python 3 is not on this machine/.test(routeText('clean a cutout', py)), 'a Python tool on a machine without Python says Python comes first');
  // non-commercial weights: never picked, held with the reason, on any machine
  for (const [job, id] of [['lip sync a clip to a new voice', 'wav2lip'], ['sound for the video from the picture', 'mmaudio'], ['a free voice on this machine for the narration', 'f5tts'], ['a free voice on this machine for the narration', 'xtts'], ['a score from musicgen', 'musicgen']]) {
    const r = routeJob(job, { ...P.strong, python: true });
    t(!r.picks.some(p => p.tool.id === id) && /NOT for a monetised channel/.test(r.held.find(h => h.tool.id === id)?.reason || ''), `${id}: non-commercial weights are never picked, and the answer says NOT for a monetised channel`);
  }
  // GPL and AGPL: a separate program only
  t(/own program/.test(routeText('rig a figure', py)) && /own program/.test(routeText('act it yourself with two webcams', py)) && !/own program/.test(routeText('clean a cutout', py)), 'a GPL or AGPL tool is offered as its own program; an MIT one carries no such line');
  t(/maker picks the voice tool/.test(routeText('a free voice on this machine for the narration', py)), 'a voice is offered, never chosen: the maker picks the voice tool');
  // every stage brief names its best free tool by itself
  for (const [stage, id] of [['research', 'ytdlp'], ['board', 'storyboarder'], ['look', 'polyhaven'], ['make', 'rigify'], ['make', 'rembg'], ['edit', 'ffmpeg'], ['edit', 'autoeditor'], ['sound', 'demucs'], ['sound', 'kokoro'], ['finish', 'whisperx'], ['finish', 'realesrgan'], ['package', 'rembg']]) {
    const L = stageLines(stage, py).join('\n'), x = byId[id];
    t(x && L.includes(x.name) && L.includes(x.licence) && L.includes(x.install), `the ${stage} brief names ${id} with its licence and install line`);
  }
  t(/paid only after the free one failed on a real shot/.test(stageLines('make', py)[0] || ''), 'the brief leads with the producer\'s rule: free first, paid only after it failed on a real shot');
  t(/maker picks the voice tool/.test(stageLines('sound', py).join('\n')), 'the sound brief offers a free voice and leaves the pick to the maker');
  t(!stageLines('sound', { ...P.strong, python: true }).join('\n').match(/F5-TTS|XTTS/), 'a brief never names non-commercial weights');
  t(stageLines('money', py).length === 0 && stageLines('purpose', py).length === 0, 'a stage with no craft tool gets no toolbox lines');
  for (const [s, jobs] of Object.entries(STAGE_JOBS)) for (const [, job] of jobs) t(routeJob(job, { ...P.strong, python: true }).picks.length, `stage ${s}: "${job}" routes to a tool`);
  if (fail.length) { console.error('engines self-test FAILED:\n- ' + fail.join('\n- ')); process.exit(1) }
  console.log(`engines self-test: ok (${TOOLS.length} tools, ${RULES.length} routing rules)`);
}

// ---------- command line ----------
if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  const argv = process.argv.slice(2), o = { _: [] };
  for (let i = 0; i < argv.length; i++) argv[i].startsWith('--') ? (o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? 'yes' : argv[++i]) : o._.push(argv[i]);
  const cmd = o.test ? 'test' : o._[0] || 'pick', m = o.machine ? PROFILES[o.machine] : machine();
  if (o.machine && !m) { console.error('--machine is weak, mid or strong'); process.exit(2) }
  if (cmd === 'test') selfTest();
  else if (cmd === 'pick') console.log(suggestLines(o, m, o.machine ? null : readBench()).join('\n'));
  else if (cmd === 'route') {
    const job = o._.slice(1).join(' '); if (!job) { console.error('node scripts/engines.mjs route "<the job in words>"'); process.exit(2) }
    console.log(routeText(job, m));
  }
  else if (cmd === 'tools') console.log(TOOLS.map(t => `- ${t.name} | ${t.licence} | checked ${t.checked} | needs ${NEEDS[t.needs].says}${t.py ? ' and Python 3' : ''} | ${t.nc ? 'NOT for a monetised channel: ' + t.nc : t.install}`).join('\n'));
  else if (cmd === 'stage') { const L = stageLines(o._[1], m); console.log(L.length ? L.join('\n') : `No free craft tool is listed for the ${o._[1] || '?'} stage.`) }
  else if (cmd === 'bench') {
    const B = await bench(o); console.log(benchReport(B, o));
    if (o.save !== 'no' && Object.values(B.results).some(r => r.spf)) { fs.mkdirSync(path.dirname(BENCH_FILE), { recursive: true }); fs.writeFileSync(BENCH_FILE, JSON.stringify(B, null, 1)); console.log(`\nSaved to ${BENCH_FILE}: engines.mjs pick reads it.`) }
    console.log('\n' + suggestLines(o, m, readBench()).slice(0, 2).join('\n'));
  }
  else { console.error('engines.mjs pick | route "<job>" | stage <stage> | bench | tools | --test'); process.exit(2) }
}
