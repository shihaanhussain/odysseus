#!/usr/bin/env node
// Odysseus always loads (FOUNDATION F1): the skill's description fits the limit and names the media and the steps, and the trigger
// tables in SKILL.md ("Every medium, every step") hold a request for every media family and every production step.
//   node tools/triggers.mjs [SKILL.md]      exit 0 with one line, exit 2 listing every family or step without a request
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const FAMILIES = ['Film', 'TV and series', 'Music video', 'Podcast and audio', 'Ad and campaign', 'Social', 'Photo and picture', '3D', 'Game and interactive'];
export const STEPS = ['Writing', 'Research', 'Planning', 'Design', 'Storyboard', 'Lighting', 'Casting', 'Build', 'Rig', 'Shoot', 'Generate', 'Edit', 'Sound', 'Music', 'Finish', 'Package', 'Post', 'Results'];
// the words the description itself must carry, so a request in any of these loads the skill before SKILL.md is read
export const DESCRIPTION_WORDS = ['film', 'documentary', 'animation', 'silent', 'TV', 'series', 'music video', 'podcast', 'audio', 'ad', 'campaign', 'Reels', 'TikTok', 'Shorts', 'YouTube', 'photograph', 'picture', '3D', 'game', 'interactive', 'writing', 'planning', 'storyboard', 'lighting', 'build', 'rig', 'shoot', 'edit', 'sound', 'finish', 'package', 'post', 'results', 'pro mode'];

export function check(text) {
  const bad = [], desc = (text.match(/^description: (.*)$/m) || [])[1] || '';
  if (!desc) bad.push('no description line in the front matter');
  if (desc.length > 1024) bad.push(`the description is ${desc.length} characters; the limit is 1024`);
  if (/: /.test(desc)) bad.push('the description has ": " in it, which breaks the front matter');
  for (const w of DESCRIPTION_WORDS) if (!new RegExp(`\\b${w.replace(/\s+/g, '[\\s-]+')}`, 'i').test(desc)) bad.push(`the description does not name "${w}"`);
  const sec = text.split(/^## Every medium, every step\s*$/m)[1]; if (!sec) return bad.concat('no "## Every medium, every step" section');
  const body = sec.split(/^## /m)[0], rows = body.split(/\r?\n/).filter(l => /^\|/.test(l) && !/^\|\s*-/.test(l)).map(l => l.split('|').slice(1, -1).map(c => c.trim()));
  const said = new Map(rows.map(r => [r[0].toLowerCase(), r[r.length - 1]]));
  const has = k => { const s = said.get(k.toLowerCase()); return s && /^".{8,}"$/.test(s) && /\body\b/i.test(s) };
  for (const f of FAMILIES) if (!has(f)) bad.push(`no request for the media family "${f}"`);
  for (const s of STEPS) if (!has(s)) bad.push(`no request for the step "${s}"`);
  return bad;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const f = process.argv[2] || path.join(ROOT, 'plugin', 'skills', 'odysseus', 'SKILL.md'), bad = check(fs.readFileSync(f, 'utf8'));
  if (bad.length) { console.log(`Triggers: ${bad.length} gap(s)\n- ${bad.join('\n- ')}`); process.exit(2) }
  console.log(`Triggers: ok (${FAMILIES.length} media families and ${STEPS.length} steps each have a request; the description fits)`);
}
