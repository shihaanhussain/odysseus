// Titles, descriptions, structured data and the plain link pages search engines can read.
export const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const kind = { Animation: 'animation style', Explainer: 'explainer video style', 'Video editing': 'video editing style', 'Camera and shots': 'camera technique', Lighting: 'lighting style', 'Light, motion and effects': 'motion style', Games: 'game art style', Storytelling: 'storytelling style', Photography: 'photography style', 'Film and documentary': 'film style', '3D and miniature': '3D style', Memes: 'meme style', Horror: 'horror style' };
export const kindOf = o => kind[o.section] || 'image style';
export const styleTitle = o => { const k = kindOf(o), n = o.name; return n + (n.toLowerCase().endsWith(k.split(' ')[0]) || /style$/i.test(n) ? '' : ' ' + k) + ': AI prompt and video plan' };
export const cut = (s, n = 155) => s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n - 1)).replace(/[,;:]$/, '') + '…';
export const styleDesc = o => cut(`${o.name}, ${/^[aeiou]/i.test(kindOf(o)) ? 'an' : 'a'} ${kindOf(o)}: image prompt, negative prompt and video plan. ${o.look}`);
export const ld = x => '<script type="application/ld+json">' + JSON.stringify(x).replace(/</g, '\\u003c') + '</script>';
// page slug, title, intro, which styles
const sec = (...s) => o => s.includes(o.section);
export const pages = [
  ['animation-styles', 'Animation styles', 'Animation styles with an AI image prompt, a negative prompt and a motion plan for each: anime, cartoon, 3D, stop motion, claymation, comics, pencil and more.', sec('Animation')],
  ['motion-styles', 'Motion styles and motion graphics', 'Motion styles for video: motion graphics, kinetic type, light effects, transitions and animation techniques, each with camera, timing, sound and a prompt.', o => o.section === 'Light, motion and effects' || o.group === 'Animation techniques' || o.group === 'Experimental and abstract'],
  ['image-styles', 'Image styles for AI prompts', 'Image styles for AI image generators: painting, illustration, print, photography and 3D, each with a full prompt and a negative prompt.', sec('Painting and illustration', 'Print and graphic design', 'Photography', '3D and miniature', 'Traditional crafts')],
  ['explainer-video-styles', 'Explainer video styles', 'Explainer video styles from stick figure and whiteboard to documentary collage, with a story shape, motion rules and an image prompt for each.', sec('Explainer')],
  ['editing-styles', 'Video editing styles', 'Video editing styles in 11 groups: talking head, retention, fan edits, motion graphics, documentary, film cuts, handmade, film looks, commercial, comedy and AI, each with an edit plan.', o => o.section === 'Video editing' || !!o.editing],
  ['camera-shots', 'Camera shots, angles and moves', 'Camera shots, angles, moves, rigs, lenses, focus and composition for film and AI video, each with a picture, a prompt and a shot plan.', o => o.section === 'Camera and shots' || !!o.camera],
  ['lighting-styles', 'Lighting styles and setups', 'Lighting for film, photo and AI video: face patterns, setups, ratios, daylight, lamps, colour, shadows, stage, product, moving and story light, each with a picture and a prompt.', o => o.section === 'Lighting' || !!o.light],
  ['game-art-styles', 'Game art styles', 'Video game art styles, from pixel art and PS1 to Roblox, Minecraft, GTA and Cyberpunk looks, each with an AI prompt and a video plan.', sec('Games')],
  ['storytelling-styles', 'Storytelling styles', "Storytelling styles and story structures: hero's journey, kishotenketsu, three acts, Rashomon, fables and master storytellers, as pictures and film plans.", sec('Storytelling')],
  ['art-styles', 'Art styles and movements', 'Art styles and movements from prehistory to today, with a detailed AI prompt, negative prompt and video plan for each.', sec('History and world art')],
  ['film-styles', 'Film styles', 'Film and documentary styles, directors and camera looks, with an AI prompt and a shot plan for each.', sec('Film and documentary')],
  ['aesthetics', 'Internet aesthetics and meme styles', 'Internet aesthetics, meme formats and short-video styles with a prompt and a video plan for each.', sec('Internet and culture', 'Memes')],
  ['architecture-styles', 'Architecture and interior styles', 'Architecture and interior design styles with an AI image prompt and a video plan for each.', sec('Architecture and interiors')],
  ['fashion-styles', 'Fashion and subculture styles', 'Fashion and subculture styles with an AI image prompt and a video plan for each.', sec('Fashion and subcultures')],
  ['data-map-styles', 'Chart, map and diagram styles', 'Data visualisation, map and diagram styles with a prompt and an animation plan for each.', sec('Data, maps and diagrams')],
  ['horror-styles', 'Horror styles', 'Horror art and horror video styles with an AI prompt and a video plan for each.', sec('Horror')],
];
// page, its own section, the field that tags styles of other sections for it. A tagged style keeps the page of its own section
const TAGGED = { 'editing-styles': ['Video editing', 'editing'], 'camera-shots': ['Camera and shots', 'camera'], 'lighting-styles': ['Lighting', 'light'] };
export const pageOf = o => { const L = pages.filter(p => p[3](o) && (!TAGGED[p[0]] || o.section === TAGGED[p[0]][0])); return L.find(p => p[0] !== 'motion-styles') || L[0] || pages.find(p => p[3](o)); };
export const guides = [['lifecycle', 'The whole road of making a video, from the first idea to publishing, promoting and reading the numbers: 17 stages, each with a first-video, getting-good and pro level and a rule against slop.'], ['storyboard', 'How to storyboard a video: shot lists, boards, beat boards and animatics, shot sizes, angles and moves, joining shots, boards made with an image model, and a check before shooting.'], ['script', 'How to write a video script: the triple hook, 19 story methods with timings, lines, dialogue and narration, endings, and a check against chatbot writing.'], ['lighting', 'A complete lighting guide: eight decisions, direction, ratios, colour temperature, tools, moods, consistency between shots, AI prompts and fixes.'], ['no-slop', 'How to keep AI-made films from looking like every other AI video: the default look to leave out, your own brand and music, real texture, and a check for every frame.']];
const head = (t, d, url, base, extra = '') => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(t)}</title><meta name="description" content="${esc(d)}"><link rel="canonical" href="${url}">
<meta property="og:title" content="${esc(t)}"><meta property="og:description" content="${esc(d)}"><meta property="og:url" content="${url}"><meta property="og:type" content="website"><meta property="og:image" content="${base}/cover.jpg"><meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Familjen+Grotesk:wght@400;500;700&display=swap"><meta name="author" content="Shihaan Hussain Irshad"><link rel="stylesheet" href="../site.css">${extra}</head><body class="one">`;
const nav = `<nav class="views" aria-label="Style lists">${pages.map(([s, t]) => `<a class="btn" href="../${s}/">${t}</a>`).join('')}<a class="btn" href="../claude-skills/">Claude skill</a></nav>`;
export function listPage([slug, title, intro, pick], S, base, gh, site) {
  const L = S.filter(pick), g = new Map(), f = TAGGED[slug]?.[1], key = o => f && o[f] || o.group;
  if (f) L.filter(o => !o[f]).forEach(o => g.set(o.group, []));
  L.forEach(o => g.set(key(o), [...(g.get(key(o)) || []), o]));
  const url = `${base}/${slug}/`, t = `${L.length.toLocaleString('en')} ${title[0].toLowerCase() + title.slice(1)} with AI prompts | ${site}`;
  const hero = L.filter(o => !o.noPicture), show = [...Array(6)].map((_, i) => hero[Math.floor(i * hero.length / 6)]).filter((o, i, a) => o && a.indexOf(o) === i);
  return head(t, cut(intro), url, base, ld({ '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, description: intro, url, isPartOf: { '@type': 'WebSite', name: site, url: base + '/' } })) +
    `<header class="wrap top"><a href="../">${site}</a><a href="${gh}">GitHub</a></header><main class="wrap"><h1>${title}</h1><p class="lead">${esc(intro)} ${L.length.toLocaleString('en')} styles, free to copy.</p>` +
    (show.length ? `<div class="rel">${show.map(o => `<a href="../styles/${o.slug}/"><img src="../img/${o.slug}.jpg" width="960" height="540" alt="${esc(o.name)} ${kindOf(o)} example"><span>${esc(o.name)}</span></a>`).join('')}</div>` : '') +
    [...g].map(([n, a]) => `<h2>${esc(n)}</h2><ul class="list">${a.map(o => `<li><a href="../styles/${o.slug}/">${esc(o.name)}</a>${o.look.toLowerCase() === o.name.toLowerCase() ? '' : ' <span class="meta">' + esc(cut(o.look, 110)) + '</span>'}</li>`).join('')}</ul>`).join('') +
    (slug === 'lighting-styles' ? '<p><a class="btn go" href="../lighting-guide/">Read the lighting guide</a></p>' : '') + (slug === 'storytelling-styles' ? '<p><a class="btn go" href="../script-guide/">Read the script guide</a></p>' : '') + (slug === 'camera-shots' ? '<p><a class="btn go" href="../storyboard-guide/">Read the storyboard guide</a></p>' : '') + `<h2>More style lists</h2>${nav}</main><footer class="wrap meta">Made by <a rel="author" href="https://github.com/shihaanhussain">Shihaan Hussain Irshad</a>. Pictures are AI-generated.</footer></body></html>`;
}
export function skillPage(n, base, gh, site, owner, repo) {
  const url = `${base}/claude-skills/`, d = `A free Claude skill with ${n} animation, motion and image styles. Ask Claude Code for a picture or a video in any style by name.`;
  const qa = [['What is the Style Bible Claude skill?', `A free, open-source skill for Claude Code. It finds any of ${n} styles and writes the image prompt, the negative prompt and a full video plan, and it can draw films in code.`], ['Does it cost credits?', 'Prompts and films drawn in code cost nothing beyond your Claude use. A paid image or video model is only used if you choose one.'], ['Which image generators do the prompts work with?', 'They are plain text, so you can paste them into any image model. Put the negative prompt in its own box where the tool has one.'], ['Can I use the styles without Claude?', 'Yes. Search the gallery, type your subject and copy the prompt.']];
  return head(`Claude skill for animation, motion and image styles | ${site}`, d, url, base, ld({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: qa.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) })) +
    `<header class="wrap top"><a href="../">${site}</a><a href="${gh}">GitHub</a></header><main class="wrap"><h1>Claude skill for animation, motion and image styles</h1><p class="lead">${d}</p><h2>Install it in Claude Code</h2><pre>claude plugin marketplace add https://github.com/${owner}/${repo}.git#skill</pre><pre>claude plugin install style-prompts@${repo}</pre><h2>Then ask</h2><pre>Make a 30 second video about volcanoes in the paper-cut style</pre><pre>Show me five anime styles for a story about a lighthouse</pre>${qa.map(([q, a]) => `<h2>${q}</h2><p>${a}</p>`).join('')}<p><a class="btn go" href="${gh}">Get it on GitHub</a></p><h2>Browse the styles</h2>${nav}</main><footer class="wrap meta">Made by <a rel="author" href="https://github.com/shihaanhussain">Shihaan Hussain Irshad</a>. Pictures are AI-generated.</footer></body></html>`;
}
// a guide of the skill as a page. `slug` in code becomes a link to that style
export function guidePage(slug, md, S, base, gh, site, desc) {
  const by = new Map(S.map(o => [o.slug, o])), i = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, (m, c) => by.has(c) ? `<a href="../styles/${c}/">${esc(by.get(c).name)}</a>` : `<code>${c}</code>`), out = [];
  let title = '';
  for (const b of md.replace(/\r/g, '').trim().split(/\n\n+/)) {
    const L = b.split('\n');
    if (b.startsWith('# ')) title = b.slice(2); else if (b.startsWith('## ')) out.push(`<h2>${i(b.slice(3))}</h2>`);
    else if (b.startsWith('### ')) out.push(`<h3>${i(b.slice(4))}</h3>`);
    else if (b.startsWith('```')) out.push(`<pre>${esc(L.slice(1, -1).join('\n'))}</pre>`);
    else if (b[0] === '|') { const r = L.filter((x, k) => k !== 1).map(x => x.slice(1, -1).split('|').map(c => i(c.trim()))); out.push('<div style="overflow-x:auto"><table><tr>' + r[0].map(c => `<th align="left">${c}</th>`).join('') + '</tr>' + r.slice(1).map(x => '<tr>' + x.map(c => `<td>${c}</td>`).join('') + '</tr>').join('') + '</table></div>') }
    else if (/^(- |\d+\. )/.test(b)) { const t = b[0] === '-' ? 'ul' : 'ol'; out.push(`<${t}>` + L.map(x => `<li>${i(x.replace(/^(- |\d+\. )/, ''))}</li>`).join('') + `</${t}>`) }
    else out.push(`<p>${i(L.join(' '))}</p>`);
  }
  return head(`${title}${slug === 'lighting-guide' ? ' for film, photo and AI video' : ' for video makers'} | ${site}`, desc, `${base}/${slug}/`, base, ld({ '@context': 'https://schema.org', '@type': 'Article', headline: title, description: desc, author: { '@type': 'Person', name: 'Shihaan Hussain' } })) + `<header class="wrap top"><a href="../">${site}</a><a href="${gh}">GitHub</a></header><main class="wrap"><h1>${title}</h1>${out.join('')}<h2>Browse the styles</h2>${nav}</main><footer class="wrap meta">Made by <a rel="author" href="https://github.com/shihaanhussain">Shihaan Hussain</a>. Pictures are AI-generated.</footer></body></html>`;
}
export const homeLinks = `<nav class="wrap views" aria-label="Style lists">${pages.map(([s, t]) => `<a class="btn" href="${s}/">${t}</a>`).join('')}<a class="btn" href="claude-skills/">Claude skill</a></nav><nav class="wrap views" aria-label="Guides">${guides.map(([k]) => `<a class="btn" href="${k}-guide/">${{ lifecycle: 'The whole road', script: 'Script guide', storyboard: 'Storyboard guide', lighting: 'Lighting guide', 'no-slop': 'No-slop guide' }[k] || k}</a>`).join('')}</nav>`;
