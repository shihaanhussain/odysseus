window.PLAN=(()=>{// Writes the detailed image prompt and the full video plan for one style.
// o = a style from styles.json, P = plans.json { recipes, structures, images, finishes, styles }
const dot = s => s.replace(/[.\s]+$/, '') + '.';
const up = s => s[0].toUpperCase() + s.slice(1);

function parts(o, P) {
  const [recipe, story, move, hand] = P.styles[o.slug];
  return { recipe, r: P.recipes[recipe], story, beats: P.structures[story].beats, move, hand: !!hand, img: P.images[recipe] };
}

// Everything a picture needs: subject, look, medium, colour, light, frame, surface, and what to keep out.
function detail(o, P, subject, shape = '16:9') {
  const { img } = parts(o, P), look = o.look.replace(/\.$/, '');
  const own = look.toLowerCase().startsWith(o.name.toLowerCase()) ? look : o.name + ': ' + look;
  const prompt = [
    'SUBJECT: ' + dot(up(subject)) + ' Show one clear moment of it, with the main subject recognisable at thumbnail size.',
    'STYLE: ' + dot(own) + ' This is the rule every other line serves.',
    o.scene ? 'LAYOUT IDEA, adapted to the subject: ' + dot(o.scene) : '',
    'MEDIUM AND MARKS: ' + dot(up(img.medium)),
    'COLOUR AND LIGHT: ' + (o.palette ? dot(up(o.palette)) + ' ' : '') + dot(up(img.light)),
    'COMPOSITION: ' + dot(up(img.frame)) + ' ' + shape + ', artwork edge to edge, nothing important touching the border.',
    'SURFACE AND DETAIL: ' + dot(up(img.surface)),
    'BACKGROUND: only what explains the subject or the style, quieter than the subject, made in the same medium.',
    'PEOPLE: invented people and characters only.' + (/^(History|Traditional|Arch|Fashion|Film)/.test(o.section) ? ' Dress, objects and ornament belong to ' + o.group + '.' : ''),
    'TEXT IN THE PICTURE: ' + (o.meme ? 'only the few caption words the format needs, spelled correctly.' : 'none, unless the subject asks for an exact word. Do not write the style name.'),
  ].filter(Boolean).join('\n');
  const negative = [...new Set((img.negative + (o.avoid ? ', ' + o.avoid.replace(/\.$/, '') : '') + ', watermark, signature, frame border, style name as text, real person, trademarked character, duplicate subject, cropped subject, low resolution, compression artefacts').split(/,\s*/).map(x => x.trim()).filter(Boolean))].join(', ');
  return { prompt, negative };
}

const SHARE = [0.12, 0.18, 0.25, 0.28, 0.17];
function shots(o, P, seconds = 30) {
  const p = parts(o, P), out = []; let t = 0;
  p.beats.forEach((b, i) => {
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
function video(o, P, subject, { seconds = 30, shape = '16:9' } = {}) {
  const { r, recipe, move, hand, img } = parts(o, P), d = detail(o, P, subject, shape), S = shots(o, P, seconds);
  const way = { code: 'Drawn in code. No video model and no credits.', model: 'A video model animates one approved still per shot. This may cost credits: quote the price and wait for a yes. Free way: cut the still into layers and move them in code, see step 3.', edit: 'Cut together from stills, documents or footage the user may use. Animated in code where needed. No video model is required.' }[r.way];
  return [
    '# ' + o.name + ': ' + subject,
    'Recipe: ' + recipe + ' | ' + seconds + ' s, ' + shape + ', ' + r.fps + ' fps' + (r.hold > 1 ? ', drawings held ' + r.hold + ' frames' : '') + ' | finish: ' + r.finish,
    '', '## How it is made', way, dot(r.make), '',
    '## What makes it this style', dot(move) + (hand ? '' : ' Read the look again before drawing and add anything the style is known for that this line misses.'), 'Look: ' + dot(o.look),
    '', '## Story', ...S.map(s => s.n + '. ' + mmss(s.from) + ' to ' + mmss(s.to) + '  ' + s.what),
    'Write one spoken line per shot (about ' + Math.round(seconds * 2.4) + ' words in total if there is a voice). Replace each beat with something true about the subject. Check facts, names, dates and shapes before drawing.',
    '', '## Rules of motion', 'Moves: ' + dot(r.moves), 'Camera: ' + dot(r.camera), 'Cuts: ' + dot(r.cuts), 'Words on screen: ' + dot(r.type), 'Sound: ' + dot(r.sound), 'Keep out: ' + dot(r.avoid),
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
  ].join('\n');
}
return{detail,video,clip,shots,parts}})();
