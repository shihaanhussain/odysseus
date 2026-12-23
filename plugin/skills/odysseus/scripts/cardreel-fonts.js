// The fonts of both card reel pages, plain and pro (cardreel.mjs copies this beside film.html; never edited per reel). guides/card-reel.md.
// It uses the page's own D (the reel), L (its look) and g (the drawing).
let HF = 'Georgia, serif', SF = 'Arial, sans-serif'; // the headline and the plain-letter font, settled once by settleFonts()
// The fonts come from the internet when it answers in time, else from this computer, else a named spare. They are settled once, before the
// first picture, and a font that arrives later is never used: that is what keeps draw(t) the same. film.note says what was used.
const WEB = { 'Cormorant Garamond': 'wght@600', Inter: 'wght@600;800', 'Playfair Display': 'ital,wght@0,700;0,900;1,600', Caveat: 'wght@700', Oswald: 'wght@600', 'EB Garamond': 'ital,wght@0,600;1,500', 'Bodoni Moda': 'wght@600' };
const within = (ms, p) => Promise.race([p.catch(() => null), new Promise(r => setTimeout(r, ms, null))]);
const wide = f => { g.font = `80px ${f}`; return g.measureText('mMwWliIO0&Qg17').width }, has = f => ['monospace', 'serif', 'sans-serif'].some(b => wide(`'${f}', ${b}`) !== wide(b));
async function font(want, weights, spares, last) {
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = `https://fonts.googleapis.com/css2?family=${want.replace(/ /g, '+')}:${WEB[want]}&display=block`;
  const sheet = await within(5000, new Promise((ok, no) => { css.onload = () => ok(true); css.onerror = no; document.head.appendChild(css) }));
  const got = sheet && await within(8000, Promise.all(weights.map(w => document.fonts.load(`${w} 40px '${want}'`, JSON.stringify(D)))));
  if (got && got.every(l => l.length)) return [`'${want}', ${last}`, `${want} (from the internet)`];
  css.remove(); if (has(want)) return [`'${want}', ${last}`, `${want} (installed on this computer)`];
  // some systems answer for Georgia or Arial with Liberation, the look-alike they ship: when the widths are the same, that is the name to say
  const near = spares.find(has), s = spares.find(x => /^Liberation/.test(x) && has(x) && wide(`'${x}'`) === wide(`'${near}'`)) || near; return [s ? `'${s}', ${last}` : last, `${s || `this computer's own ${last} font`} (in place of ${want}: it is not on this computer and could not be fetched)`];
}
async function settleFonts() {
  const [h, s] = await Promise.all([font(L.head, [L.w, 'italic 500'], ['Georgia', 'Liberation Serif', 'Times New Roman', 'DejaVu Serif', 'Noto Serif'], 'serif'), font('Inter', [600, 800], ['Helvetica Neue', 'Liberation Sans', 'Arial', 'DejaVu Sans', 'Noto Sans'], 'sans-serif')]);
  HF = h[0]; SF = s[0]; film.note = `Fonts: headlines in ${h[1]}, captions in ${s[1]}.`;
}
