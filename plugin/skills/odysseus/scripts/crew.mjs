// node crew.mjs --dp list | --dp <id>            cinematographers: lens, light, colour and how the camera moves
// node crew.mjs --composer list | --composer <id>  composers: what the film sounds like under the words
// Methods only. Never copy their shots, melodies or titles, and never say a film was made by them.
import fs from 'node:fs';
const C = JSON.parse(fs.readFileSync(new URL('./crew.json', import.meta.url), 'utf8'));
const a = process.argv.slice(2), opt = k => { const i = a.indexOf(k); return i < 0 ? null : (a[i + 1] || 'list') };
const dp = opt('--dp'), co = opt('--composer');
const find = (L, q) => L.find(x => x.id === q.toLowerCase()) || L.find(x => x.name.toLowerCase().includes(q.toLowerCase()));
if (dp) {
  if (dp === 'list') { for (const x of C.cinematographers) console.log(x.id.padEnd(12) + x.name.padEnd(22) + x.look); console.log('\nUse: node scripts/crew.mjs --dp <id>    picture: node scripts/find.mjs <slug>'); process.exit(0) }
  const x = find(C.cinematographers, dp); if (!x) { console.error('No cinematographer "' + dp + '". See: node scripts/crew.mjs --dp list'); process.exit(1) }
  console.log(x.name + '\n' + x.look + '\n\nCamera: ' + x.camera + '\nLight: ' + x.light + '\nColour: ' + x.colour + '\nPalette: ' + x.palette + '\nMoves:\n' + x.moves.map(m => '  - ' + m).join('\n') + '\nAvoid: ' + x.avoid + '\nStyle card: ' + x.slug + ' (node scripts/find.mjs ' + x.slug + ')');
} else if (co) {
  if (co === 'list') { for (const x of C.composers) console.log(x.id.padEnd(12) + x.name.padEnd(30) + x.suits); console.log('\nUse: node scripts/crew.mjs --composer <id>'); process.exit(0) }
  const x = find(C.composers, co); if (!x) { console.error('No composer "' + co + '". See: node scripts/crew.mjs --composer list'); process.exit(1) }
  console.log(x.name + '\nSound: ' + x.sound + '\n\nMethods: ' + x.methods + '\nMoves:\n' + x.moves.map(m => '  - ' + m).join('\n') + '\nSuits: ' + x.suits + '\nAvoid: ' + x.avoid + '\n\nBrief a music tool or composer with the sound and moves, never the name: "in the style of <composer>" copies a person.');
} else { console.log(C.note); console.log('\n' + C.cinematographers.length + ' cinematographers, ' + C.composers.length + ' composers.') }
