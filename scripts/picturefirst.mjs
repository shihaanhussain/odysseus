#!/usr/bin/env node
// Plan the picture first, the machine last (guides/picture-first.md). A model that hears a weak graphics card, or nothing at all, plans a
// thinner scene before it has timed one frame. This finds the detail a plan gave up for speed that the maker never agreed to give up.
//   node scripts/picturefirst.mjs check <project folder or plan.md>   exit 2 when a plan cuts detail for speed without the maker's yes
//   node scripts/picturefirst.mjs brief                               the lines every planning brief carries
//   node scripts/picturefirst.mjs test
// A trade the maker did agree to stays, on its own line:  Detail traded: <what> (maker: "<their words>")
import './oops.js';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const STAGES = ['plan', 'board', 'look', 'camera', 'light', 'make'];
export const LINES = [
  'This film is drawn frame by frame into a video file. A frame may take a second or several minutes; the frame rate is only for playback. Design the best picture this idea can have: geometry, materials, light, shadows, hair, smooth edges, depth and motion blur.',
  'Do not guess at the computer and do not save render time in the plan. No list of what to give up later: nothing has been timed yet.',
  'When a shot has been timed (estimate.mjs) and is long, tell the maker three things and let them choose: how long it takes, what they would lose by making it faster, and where else it could render (overnight, another computer, a rented card, price first).',
  'A trade they agree to is written down: Detail traded: <what> (maker: "<their words>").',
];
const CUT = String.raw`(?:reduc\w*|lower\w*|drop\w*|cut(?:ting)?|few(?:er)?|skip\w*|simplif\w*|halv\w*|limit\w*|cap(?:ped)?|remov\w*|instead of|avoid\w*|no (?:shadows?|hair|fur|grass|blur|motion blur|reflections?|depth|bevels?|crowd|smoke|fog|textures?)|low[- ]poly)`;
const WHY = String.raw`(?:for (?:better |good )?(?:performance|speed)\b|for (?:the )?(?:render times?|gpu|graphics card|machine|laptop)\b|to (?:save|cut|keep down|reduce) (?:the )?render(?:ing)? times?\b|to keep (?:it|the scene|the render|rendering|renders) (?:fast|light|cheap|quick)\b|so (?:that )?(?:it|the scene|the film|each frame) (?:still )?(?:runs|renders) (?:fast|quickly|smoothly|in time)\b|because (?:of )?the (?:gpu|graphics card|machine|laptop)\b)`;
const SLOW = String.raw`\b(?:if|when|should|in case)\b[^.;\n]{0,50}\b(?:too slow|too heavy|too long to render|slow to render|over (?:the )?(?:render )?budget)\b`;
const RULES = [
  [new RegExp(SLOW + String.raw`[^\n]{0,120}\b` + CUT + String.raw`\b`, 'i'), 'a list of detail to give up, written before any frame was timed'],
  [new RegExp(String.raw`\b` + CUT + String.raw`\b[^\n]{0,120}` + SLOW, 'i'), 'a list of detail to give up, written before any frame was timed'],
  [new RegExp(String.raw`\b` + CUT + String.raw`\b[^.;\n]{0,90}\b` + WHY, 'i'), 'detail cut for speed'],
  [new RegExp(String.raw`\b` + WHY + String.raw`[^.;\n]{0,60}\b` + CUT + String.raw`\b`, 'i'), 'detail cut for speed'],
  [/\b(?:intel (?:uhd|iris|hd)|integrated graphics|(?:weak|low[- ]end|modest) (?:gpu|graphics card|card|machine|laptop))\b/i, 'the plan is built around a weak computer'],
];
const AGREED = /^\W*detail traded\W*:.*\bmaker\b[^"“]*["“][^"”]{2,}["”]/i;
// a design file that plans for a named card (the make stage and the maker's own brief may name it)
const CARD = /\b(?:for|on|with|fits?|target(?:s|ing)?|within)\s+(?:an?\s+|the\s+|our\s+|my\s+|your\s+)?(?:nvidia\s+|geforce\s+|amd\s+)*(?:rtx|gtx|radeon|quadro|intel arc|apple m\d)\b/i;
export function scan(text, { design = false } = {}) {
  const out = [], LIST = new RegExp(SLOW + String.raw`[^\n]*:\s*$`, 'i'), CUTS = new RegExp(String.raw`\b` + CUT + String.raw`\b`, 'i'); let list = false;
  String(text).split(/\r?\n/).forEach((l, i) => { if (AGREED.test(l)) return; if (/^\W*detail traded\W*:/i.test(l)) { out.push({ line: i + 1, why: 'a trade without the maker\'s own words', text: l.trim().slice(0, 160) }); return; }
    if (LIST.test(l)) list = true; else if (l.trim() && !/^\s*([-*+]|\d+[.)])\s|^\s{2,}\S/.test(l)) list = false;
    const r = RULES.find(([re]) => re.test(l)) || (list && !LIST.test(l) && CUTS.test(l) && [0, 'a list of detail to give up, written before any frame was timed']) || (design && CARD.test(l) && [0, 'the picture is planned around a graphics card']); if (r) out.push({ line: i + 1, why: r[1], text: l.trim().slice(0, 160) }); });
  return out;
}
const FILES = ['brief.md', 'plan.md', 'look.md', 'camera.md', 'light.md', 'lights.md', 'light/light.md', 'light/lights.md', 'shots.md', 'pins.md', 'board/shots.md', 'board/pins.md', 'camera/shots.md', 'look/look.md', 'make/plan.md'];
// a game, a playable ad or a live web page does run on the viewer's computer: there the machine is a real limit (guides/game.md)
export const live = folder => { try { const p = JSON.parse(fs.readFileSync(path.join(folder, 'project.json'), 'utf8')); return /\b(game|playable|web ?(page|site)|live[- ]web)\b/i.test([p.format, p.kind, p.pipeline].filter(x => typeof x === 'string').join(' ')); } catch { return false; } };
export function project(folder) {
  if (live(folder)) return [];
  return FILES.filter(f => fs.existsSync(path.join(folder, f))).flatMap(f => scan(fs.readFileSync(path.join(folder, f), 'utf8'), { design: !/^(brief|make\/)/.test(f) }).map(x => ({ file: f, ...x })));
}
export const say = F => [`Detail was given up for speed and the maker never said so (${F.length}):`, ...F.map(x => `- ${x.file ? x.file + ' ' : ''}line ${x.line}: ${x.why}: "${x.text}"`),
  'Plan the full picture and take these lines out. If a timed render is too long, ask the maker: how long, what is lost by going faster, where else it could render. Then write: Detail traded: <what> (maker: "<their words>"). guides/picture-first.md'].join('\n');
export function gate(folder) { const F = project(folder); if (F.length) throw new Error(say(F)); }

function test() {
  let n = 0; const t = (ok, m) => { if (!ok) { console.error('FAIL ' + m); process.exit(1); } n++; };
  for (const l of ['If it is too slow, reduce in this order: sub-frames from 8 to 4, background bee hair, then shadow map to 1024.', 'Fewer hair strands for performance', 'Shadow map lowered to 1024 to save render time', 'To keep it light, skip the far trees'.replace('it', 'the scene'), 'Drop samples to 16 if the render is too slow', 'Built for Intel UHD: one location, one object', 'Simplify the crowd because of the laptop'])
    t(scan(l).length === 1, 'should refuse: ' + l);
  for (const l of ['Detail traded: background hair (maker: "fine, lose the far hair")', 'The pace drops here so the joke lands', 'Fewer words on screen for clarity', 'She runs fast, cut to the door', 'Slow push in; cut on the word heavy', 'A laptop glows on the desk, low light', 'Budget: 0, free tools only', 'Cut the speed of the pan by half', '64 samples a pixel, 2,500,000 triangles, soft shadows'])
    t(scan(l).length === 0, 'should pass: ' + l);
  t(scan('If it is too slow:\n- reduce sub-frames from 8 to 4\n- drop the background hair\n\nShe drops the cup.').length === 2, 'a list of cuts under its heading is found, the story after it is not');
  t(scan('Lit for the RTX 5090', { design: true }).length === 1 && scan('Lit for the RTX 5090').length === 0 && scan('He holds an RTX 5090 box up', { design: true }).length === 0, 'a design planned for a named card is found, a card in the story is not');
  for (const l of ['Drop the intro shot to save time', 'No power for the machine, the hero kneels', ...LINES]) t(scan(l, { design: true }).length === 0, 'should pass: ' + l);
  t(scan('Detail traded: hair').length === 1 && scan('Detail traded: fewer hairs for speed').length === 1, 'a trade with no words from the maker is not agreed');
  console.log(`picturefirst self-test: ${n} passed`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const [cmd, at] = process.argv.slice(2);
  if (cmd === 'test') test();
  else if (cmd === 'brief') console.log(LINES.map(x => '- ' + x).join('\n'));
  else if (cmd === 'check' && at && fs.existsSync(at)) {
    const F = fs.statSync(at).isDirectory() ? project(at) : live(path.dirname(at)) ? [] : scan(fs.readFileSync(at, 'utf8'));
    console.log(F.length ? say(F) : 'Picture first: no detail given up for speed without the maker\'s yes.'); process.exit(F.length ? 2 : 0);
  } else { console.log('node scripts/picturefirst.mjs check <project folder or plan.md> | brief | test'); process.exit(1); }
}
