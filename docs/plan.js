window.PLAN=(()=>{// Writes the detailed image prompt and the full video plan for one style.
// o = a style from styles.json, P = plans.json { recipes, structures, images, finishes, styles }
const dot = s => s.replace(/[.\s]+$/, '') + '.';
const up = s => s[0].toUpperCase() + s.slice(1);

function parts(o, P) {
  const [recipe, story, move, hand, own, not] = P.styles[o.slug];
  return { recipe, r: P.recipes[recipe], story, beats: P.structures[story].beats, move, hand: !!hand, own, not, grp: P.groups[o.section + '/' + o.group] || P.groups[o.group], img: P.images[recipe] };
}

// A still has no sound or time: those words are left out of picture prompts.
const TIMED = /\b(songs?|music|musical|sound|sounds|audio|timeline|easing|transitions?|loop|loops|looping|loud|beats?|fps|frame rate|seconds?|voice ?over|narration|hiss|soundtrack|tempo|rhythm|muted|frames? of|playback|subtitles?)\b/i;
const still = s => (s || '').split(/,\s*/).filter(x => !TIMED.test(x)).join(', ');
// Near-duplicate negatives ("jump face", "jump face cliche", "cheap red eyes", "red eyes by default") count once.
const MOD = /\b(fake|random|made-up|made up|cheap|generic|many|real|known|obvious|cliche|cliché|default|by default|unless the style asks|unless asked|all|too many|excessive|invented|stock)\b/g;
const keyOf = x => x.replace(/-/g, ' ').replace(MOD, ' ').replace(/\billegible\b/g, 'unreadable').replace(/\b(\w{3,}?)(es|s)\b/g, '$1').replace(/\s+/g, ' ').trim();
function cleanNeg(list) { const seen = new Map(); for (let x of list) { if (TIMED.test(x)) continue; x = x.replace(/^invented (logos?|brands?)$/, 'brand logos'); const k = keyOf(x) || x; if (!seen.has(k)) seen.set(k, x) } return [...seen.values()] }
// A sentence said once is enough.
function once(lines) { const seen = new Set(); return lines.map(l => { const i = l.indexOf(': '); if (i < 0) return l; const parts = l.slice(i + 2).split(/(?<=\.)\s+/).filter(p => { const k = p.toLowerCase().replace(/[^a-z ]/g, '').trim(); if (k.length < 18) return true; if (seen.has(k)) return false; seen.add(k); return true }); return parts.length ? l.slice(0, i + 2) + parts.join(' ') : '' }) }

// Everything a picture needs: subject, look, medium, colour, light, frame, surface, and what to keep out.
function detail(o, P, subject, shape = '16:9') {
  const { img, grp, own, not, r, move, hand } = parts(o, P), sec = P.sections[o.section], look = o.look.replace(/[.]$/, '');
  const name = look.toLowerCase().startsWith(o.name.toLowerCase()) ? look : o.name + ': ' + look;
  const view = { '16:9': 'wide frame, read left to right', '9:16': 'tall frame, subject in the middle third, top and bottom kept calm', '1:1': 'square frame, subject centred or on one diagonal' }[shape] || shape;
  const era = /^(History|Arch|Fashion|Film)/.test(o.section), place = era && /^(Ancient Near East|Egypt|Mediterranean|Medieval Europe|Islamic|South|China|Japan|Himalaya|Americas|Pacific|East Asia|Indian)/.test(o.group);
  const prompt = [
    'SUBJECT: ' + dot(up(subject)) + ' Show one clear moment of it: who or what, doing what, where, and at what time of day. The main subject is recognisable at thumbnail size.',
    'STYLE: ' + dot(name) + ' Filed under ' + o.section + ', ' + o.group + '. This is the rule every other line serves.',
    still(own) ? 'WHAT MAKES IT THIS STYLE: ' + dot(up(still(own))) : '',
    o.scene ? 'LAYOUT IDEA, adapted to the subject: ' + dot(o.scene) : '',
    'KEY MOMENT: choose the single instant that suggests this, frozen: ' + dot(still(move) || move) + ' Show what just happened and what is about to happen.',
    'MEDIUM AND MARKS: ' + dot(up(img.medium)) + ' Every mark looks made by this medium, including in the background.',
    'SHAPES, FIGURES AND STAGING (where the style line says nothing else): ' + dot(up(grp.staging)),
    'SHAPE LANGUAGE: ' + dot(up(sec.shape)),
    'LINE AND EDGES (as far as this style has them): ' + dot(up(sec.line)),
    'PALETTE: ' + (o.palette ? dot(up(o.palette)) + ' ' : '') + dot(up(grp.palette)) + ' ' + dot(up(sec.colour)),
    'LIGHT AND TONE: ' + dot(up(img.light)) + ' One light logic for the whole picture, and a clear light, middle and dark.',
    'VIEWPOINT: ' + dot(up(sec.camera)),
    'COMPOSITION: ' + dot(up(img.frame)) + ' ' + up(view) + ', ' + shape + ', artwork edge to edge, nothing important touching the border, one focal point with the strongest contrast.',
    'DEPTH: foreground, subject and background are separated by scale, overlap and value, only as far as this style allows depth.',
    'SURFACE: ' + dot(up(img.surface)) + ' ' + dot(up(sec.material)),
    'LEVEL OF DETAIL: most at the focal point, half as much on the rest of the subject, least in the background. Small things are drawn by the same rules as large ones.',
    'DETAILS THAT PROVE IT: ' + dot(up(grp.proof)),
    'BACKGROUND: only what explains the subject or the style, quieter than the subject, made in the same medium.',
    'PEOPLE: invented people and characters only, with correct hands, joints and eyes as far as the style draws them.' + (place ? ' Dress, objects, buildings and ornament belong to ' + o.group + ' and nowhere else.' : era ? ' Dress, objects and buildings fit one time and place, the one this style comes from unless the subject names another.' : ''),
    'TEXT IN THE PICTURE: ' + (o.meme ? 'only the few caption words the format needs, spelled correctly.' : 'none, unless the subject asks for an exact word. Do not write the style name.'),
    'MOOD: carried by light, spacing and gesture rather than by decoration; one clear feeling, readable without words.',
    'KEEP TRUE: correct objects, tools, anatomy, physics and number of things for the subject; left and right, inside and outside, near and far all make sense.',
    'FINISH: one finished piece with a single consistent style. Where a detail is uncertain, simplify it in the style instead of adding more.',
    'CHECK BEFORE ACCEPTING: ' + (TIMED.test(r.check) || /\b(cuts?|clip|whole film|every shot|shots?)\b/i.test(r.check) ? '' : dot(up(r.check)) + ' ') + 'A stranger could name the style without being told.',
  ];
  const promptText = once(prompt.filter(Boolean)).filter(Boolean).join('\n');
  const negative = [...new Set([not, o.avoid && o.avoid.replace(/[.]$/, ''), grp.negative, img.negative, r.avoid, sec.negative, 'mixed styles, generic AI illustration look, style applied as a filter or texture overlay, plastic skin, extra or fused fingers, broken anatomy, warped perspective, floating objects, muddy colour, noisy clutter, empty filler background, garbled text, watermark, signature, frame border, style name as text, real person, trademarked character or logo, copy of an existing artwork, extra limbs, missing limbs, crossed eyes, asymmetrical pupils, broken hands, object passing through object, wrong scale, inconsistent light direction, double horizon, duplicate subject, cropped subject, low resolution, blur, compression artefacts'].filter(Boolean).join(', ').split(/,\s*/).map(x => x.trim().replace(/[.]$/, '').toLowerCase()).filter(Boolean))];
  return { prompt: promptText, negative: cleanNeg(negative).join(', ') };
}

const SHARE = [0.12, 0.18, 0.25, 0.28, 0.17];
function shots(o, P, seconds = 30, beats) {
  const p = parts(o, P), out = []; let t = 0;
  (beats || p.beats).forEach((b, i) => {
    const len = seconds * SHARE[i], n = Math.max(1, Math.round(len / 5));
    for (let k = 0; k < n; k++) { const d = len / n; out.push({ beat: i + 1, n: out.length + 1, from: t, to: t + d, what: b + (n > 1 ? ' (part ' + (k + 1) + ' of ' + n + ')' : '') }); t += d }
  });
  return out;
}

function clip(o, P) {
  const { r, move, img } = parts(o, P);
  return 'Animate this exact picture and keep its drawing, faces, objects and materials unchanged. Style in motion: ' + o.name + '. The move this style is known for: ' + dot(move) +
    ' Movement: ' + dot(r.moves) + ' Camera: ' + dot(r.camera) + ' Timing: ' + (r.hold > 1 ? 'each drawing or pose is held for ' + r.hold + ' frames at ' + r.fps + ' frames per second' : r.fps < 20 ? 'stepped at ' + r.fps + ' frames per second' : r.fps + ' frames per second, natural weight') +
    '. One action from start to finish, then hold. Do not show: ' + r.avoid + ', ' + img.negative.split(', ').slice(0, 5).join(', ') + ', new objects, changing faces, cuts inside the clip, text, watermark.';
}

const mmss = t => { const s = Math.round(t * 10) / 10; return s.toFixed(1) + 's' };
// A director (scripts/directors.json) changes what is shown, in what order, from where, for how long and how it sounds.
// The style still decides how every frame looks.
function direction(D, { seconds = 30, shape = '16:9' } = {}) {
  const vertical = shape === '9:16' || seconds <= 60;
  return [
    '## Directed like ' + D.name,
    'The style decides how each frame looks. The director decides what is shown, in what order, from where, for how long and how it sounds. Follow both.',
    'Vision: ' + dot(D.vision),
    'Story shape: ' + dot(D.story) + ' The story beats below are this director\'s, not the style\'s.',
    'Camera: ' + dot(D.camera), 'Light and colour: ' + dot(D.light), 'Editing: ' + dot(D.edit), 'Sound and music: ' + dot(D.sound), 'Words: ' + dot(D.words), 'People on screen: ' + dot(D.actors),
    'Signature moves (use at least two): ' + D.moves.map(m => m.replace(/[.]$/, '')).join('; ') + '.',
    (vertical ? 'For a Short: ' + dot(D.short) + ' For a longer version: ' + dot(D.explainer) : 'For an explainer: ' + dot(D.explainer) + ' For a Short: ' + dot(D.short)),
    D.needs === 'footage' ? 'Needs: real filmed people and places. With pictures only, keep the structure and the sound and say plainly that it is a reconstruction.' : D.needs === 'archive' ? 'Needs: archive you have the rights to. Never make fake archive look real; label anything reconstructed.' : '',
    'Avoid: ' + dot(D.avoid) + ' Direct in their spirit with your own subject, invented people and your own pictures and music.'
  ].filter(Boolean).join('\n');
}

function video(o, P, subject, { seconds = 30, shape = '16:9', director: D } = {}) {
  const { r, recipe, move, hand, img } = parts(o, P), d = detail(o, P, subject, shape), S = shots(o, P, seconds, D && D.beats);
  if (D) d.prompt = d.prompt.replace(/^(STYLE: .*)$/m, '$1\nDIRECTION (as far as the style allows): framed and lit as a ' + D.name + ' film would be: ' + dot(D.look) + ' ' + dot(D.light) + ' Invented people and an invented scene, never a frame from their films.');
  const way = { code: 'Drawn in code. No video model and no credits.', model: 'A video model animates one approved still per shot. This may cost credits: quote the price and wait for a yes. Free way: cut the still into layers and move them in code, see step 3.', edit: 'Cut together from stills, documents or footage the user may use. Animated in code where needed. No video model is required.' }[r.way];
  return [
    '# ' + o.name + ': ' + subject + (D && !o.name.startsWith('Directed like') ? ', directed like ' + D.name : ''),
    'Recipe: ' + recipe + ' | ' + seconds + ' s, ' + shape + ', ' + r.fps + ' fps' + (r.hold > 1 ? ', drawings held ' + r.hold + ' frames' : '') + ' | finish: ' + r.finish,
    '', '## How it is made', way, dot(r.make), '',
    '## What makes it this style', dot(move) + (hand ? '' : ' Read the look again before drawing and add anything the style is known for that this line misses.'), 'Look: ' + dot(o.look),
    ...(D ? ['', direction(D, { seconds, shape })] : []),
    '', '## Story', ...S.map(s => s.n + '. ' + mmss(s.from) + ' to ' + mmss(s.to) + '  ' + s.what),
    'Write one spoken line per shot (about ' + Math.round(seconds * 2.4) + ' words in total if there is a voice). Replace each beat with something true about the subject. Check facts, names, dates and shapes before drawing.',
    '', '## Rules of motion', 'Moves: ' + dot(r.moves), 'Camera: ' + dot(r.camera) + (D ? ' Directed: ' + dot(D.camera) : ''), 'Cuts: ' + dot(r.cuts) + (D ? ' Directed: ' + dot(D.edit) : ''), 'Words on screen: ' + dot(r.type), 'Sound: ' + dot(r.sound) + (D ? ' Directed: ' + dot(D.sound) : ''), 'Keep out: ' + dot(r.avoid),
    '', '## Key still prompt (make one, get it approved, then the rest)', d.prompt, 'NEGATIVE: ' + d.negative,
    '', '## Motion prompt for each clip (only when a video model is used)', clip(o, P), 'Use the approved still as the first frame. 4 to 6 seconds. One action per clip.',
    '', '## Steps',
    '1. Write the shot list above with real content. Show it to the user if they asked to approve it.',
    '2. Make the key still or draw one finished frame. Compare it with the style page picture.',
    '3. ' + (r.way === 'code' ? 'Build film.html with scripts/kit.js. Every frame is a pure function of time.' : 'Animate each approved still (model), or build film.html that moves its cut layers (free). Join the shots in story order.'),
    '4. node scripts/render.mjs film.html picture.mp4 --fps ' + r.fps + ' --hold ' + r.hold + ' --shape ' + shape,
    '5. node scripts/sound.mjs film.html sound.wav   (add the voice and music the user wants)',
    '6. node scripts/finish.mjs picture.mp4 film.mp4 --style ' + o.slug + ' --audio sound.wav',
    '7. node scripts/review.mjs film.mp4   then look at the contact sheet.',
    '', '## Accept it only if', '- ' + dot(r.check), '- ' + up(move.split(/[;,]/)[0].trim()) + ' is visible.', '- ' + dot(up(img.medium)), '- A stranger could name the style from three random frames.', '- It makes sense muted, and every word stays up long enough to read twice.',
    ...(D ? D.check.map(c => '- ' + dot(c) + ' (direction)') : []),
  ].join('\n');
}

// Two styles in one picture: a gives the drawing and the layout, b gives colour, light and surface.
function mix(a, b, P, subject, shape = '16:9') {
  const A = detail(a, P, subject, shape), B = detail(b, P, subject, shape), key = l => l.split(':')[0], from = new Set(['PALETTE', 'LIGHT AND TONE', 'SURFACE']);
  const lines = B.prompt.split('\n'), pick = k => lines.find(l => key(l) === k);
  const prompt = A.prompt.split('\n').map(l => key(l) === 'STYLE' ? l.replace(/ This is the rule.*/, '') + ' Combined with ' + b.name + ': ' + dot(b.look) + (parts(b, P).own ? ' ' + dot(up(parts(b, P).own)) : '') + ' The first style owns the drawing, figures and layout. The second owns the colour, light and surface. One picture, not two halves.' : from.has(key(l)) ? pick(key(l)) || l : l).join('\n');
  const gone = B.negative.split(', '), out = new Set(A.negative.split(', ').filter(x => !/(colou?r|shading|fill|palette|monochrome|texture|grain|mixed styles)/.test(x)));
  ['two separate pictures', 'split screen', 'style changing halfway across the frame', ...gone.filter(x => A.negative.includes(x))].forEach(x => { if (x !== 'mixed styles') out.add(x) });
  return { prompt, negative: [...out].join(', ') };
}
return{detail,video,clip,shots,parts,mix}})();
