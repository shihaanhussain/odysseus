const fs = require('fs'), vm = require('vm'), file = process.argv[2];
const ctx = { window: {}, innerWidth: 320, innerHeight: 180, Math, Array, String, Number, Intl };
vm.runInNewContext(fs.readFileSync(file, 'utf8'), ctx);
// a fake canvas whose font has one kerning pair: A next to V sits 4 px closer; every letter is 10 px wide
const wide = s => { const g = Array.from(s); let w = 0; g.forEach((ch, i) => { w += /[\u0300-\u036f]/.test(ch) ? 0 : 10; if (i && /A/.test(g[i - 1]) && /V/.test(ch) || i && /V/.test(g[i - 1]) && /A/.test(ch)) w -= 4 }); return w };
const drawn = []; let tx = 0, ty = 0, stack = [];
const c = { setTransform() {}, fillRect() {}, save() { stack.push([tx, ty, c.globalAlpha]) }, restore() { [tx, ty, c.globalAlpha] = stack.pop() }, translate(x, y) { tx += x; ty += y }, rotate() {}, scale() {}, measureText: s => ({ width: wide(s) }), fillText(s, x, y) { drawn.push({ s, x: tx + x, y: ty + y, a: c.globalAlpha }) }, globalAlpha: 1 };
const K = ctx.window.kit({ getContext: () => c, width: 0, height: 0 }, { fps: 24 });
const bad = [];
if (typeof K.letters !== 'function') bad.push('no letters');
else {
  K.begin(0, '#fff'); drawn.length = 0; const L = K.letters('AVA', 100, 50, { align: 'left', size: 20 });
  if (drawn.map(d => d.x).join() !== '100,106,112') bad.push('letters do not sit where the whole word would put them (kerning lost): ' + drawn.map(d => d.x).join());
  if (L.length !== 3 || L[1].x !== 6 || L.width !== 22) bad.push('the places it returns are wrong: ' + JSON.stringify(L) + ' width ' + L.width);
  drawn.length = 0; K.letters('AVA', 100, 50, { size: 20 }); if (drawn[0].x !== 89) bad.push('centred text does not start half its real width to the left: ' + drawn[0].x);
  drawn.length = 0; K.letters('A B', 0, 0, { align: 'left' }); if (drawn.length !== 2 || drawn[1].x !== 20) bad.push('a space is not kept as a gap without being drawn: ' + JSON.stringify(drawn));
  drawn.length = 0; const seen = []; K.letters('AVA', 100, 50, { align: 'left' }, (i, n, ch) => { seen.push(i + '/' + n + ch); return { dy: -10 * i, alpha: i === 2 ? 0.5 : 1 } });
  if (seen.join() !== '0/3A,1/3V,2/3A' || drawn[2].y !== 30 || drawn[2].a !== 0.5 || drawn[0].a !== 1) bad.push('each letter does not get its own move: ' + seen.join() + ' ' + JSON.stringify(drawn));
  drawn.length = 0; K.letters('e\u0301A', 0, 0, { align: 'left' }); if (drawn.length !== 2 || drawn[0].s !== 'e\u0301') bad.push('an accent was split from its letter: ' + JSON.stringify(drawn.map(d => d.s)));
  drawn.length = 0; K.letters('AV', 0, 0, { align: 'left' }, () => ({ alpha: 0 })); if (drawn.length) bad.push('a letter at alpha 0 was still drawn');
}
console.log(bad.length ? 'FAIL ' + bad.join('; ') : 'kit letters ok: A, V, A at 100, 106, 112 (a kerned pair keeps its 4 px)'); process.exit(bad.length ? 1 : 0);
