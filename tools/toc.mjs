#!/usr/bin/env node
// A contents list at the top of every guide and part longer than 100 lines, so an agent that reads only the top still sees what is inside.
// Built from the file's "## " headings (not the ones inside code blocks); run by tools/build.mjs. --check: exit 2 if any is missing or out of date.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const skill = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'skills', 'odysseus');
const files = ['guides', 'parts'].flatMap(d => fs.readdirSync(path.join(skill, d)).filter(f => f.endsWith('.md')).map(f => path.join(skill, d, f)));
const START = '<!-- contents -->', END = '<!-- /contents -->';
let stale = [];
for (const f of files) {
  const text = fs.readFileSync(f, 'utf8'), clean = text.replace(new RegExp(`${START}[\\s\\S]*?${END}\\n\\n`), '');
  if (clean.split('\n').length <= 100) { if (clean !== text) fs.writeFileSync(f, clean); continue; }
  const heads = [...clean.replace(/^```[\s\S]*?^```/gm, '').matchAll(/^## (.+)$/gm)].map(m => m[1].trim()).filter(h => h !== 'Contents');
  if (heads.length < 3) continue;
  const block = `${START}\n**Contents:** ${heads.join(' · ')}\n${END}\n\n`;
  const at = clean.search(/^## /m), next = at < 0 ? clean : clean.slice(0, at) + block + clean.slice(at);
  if (next !== text) { if (process.argv.includes('--check')) stale.push(path.relative(skill, f)); else fs.writeFileSync(f, next); }
}
if (stale.length) { console.log(`Contents out of date: ${stale.join(', ')}. Run node tools/toc.mjs`); process.exit(2); }
console.log('Contents lists up to date.');
