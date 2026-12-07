#!/usr/bin/env node
// What your video does now, and what would work better for your niche and platform. See guides/script.md.
//   node scripts/advise.mjs script.txt --niche "history explainers" --platform shorts [--seconds 60]
//   node scripts/advise.mjs video.mp4  --niche "true crime" --platform tiktok      (words read with whisper.cpp)
//   node scripts/advise.mjs --test
// Three parts: the story style it uses now and the one that fits better, how many words a second (overload
// or dead air), and the thumbnail or cover that works best on that platform. Ends with the few questions
// still open, all in one go.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { args } from './browser.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const M = JSON.parse(fs.readFileSync(path.join(here, 'methods.json'), 'utf8'));
const VERTICAL = /short|reel|tiktok|vertical|facebook/i;
const PLATFORM = { shorts: 'YouTube Shorts', youtube: 'YouTube long', long: 'YouTube long', reels: 'Instagram Reels', instagram: 'Instagram Reels', tiktok: 'TikTok', facebook: 'Facebook Reels' };
const platformName = p => PLATFORM[String(p || '').toLowerCase().replace(/s$/, '') + 's'] || PLATFORM[String(p || '').toLowerCase()] || null;
const STOP = new Set('the a an and or of to in on is it that this for with as at by be are was were you your i he she they we his her their its from but not so if then than just all can what how why when who which do does did have has had there here about into out up over more most very'.split(' '));
const content = s => s.toLowerCase().match(/[a-z0-9']+/g)?.filter(w => !STOP.has(w) && w.length > 2).map(w => w.replace(/(ing|ed|es|s)$/, '')) || [];
const sentencesOf = text => text.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]*/g)?.map(s => s.trim()).filter(Boolean) || [];

// ---------- 1. the story style it uses now ----------
const SNAP = /\b(but|except|actually|turns out|the (strange|weird|crazy) part|here'?s the (thing|catch)|wrong|not what|instead)\b/i;
const TURN = /\b(but|however|until|so|meaning|because|which means|that'?s why|now|then|except|instead)\b/i;
export function readStory(lines, seconds) {
  const S = lines.map(l => l.text), first = S[0] || '', last = S.at(-1) || '';
  const hook = {};
  const lean = S.slice(1, 3).some(s => /\d|you|never|every|most|only|biggest|worst/i.test(s));
  hook.triple = SNAP.test(S.slice(1, 4).join(' ')) && lean;
  hook.question = /\?\s*$/.test(first);
  hook.premise = !hook.question && !/^(today|in this video|hey|hi|welcome)/i.test(first);
  hook.slow = /^(today|in this video|hey|hi|welcome|so,)/i.test(first);
  hook.long = first.split(/\s+/).length > 14;
  const turns = lines.filter(l => TURN.test(l.text) || /\?/.test(l.text)).map(l => l.t);
  const gaps = turns.slice(1).map((t, i) => t - turns[i]).sort((a, b) => a - b);
  const gap = gaps.length ? gaps[gaps.length >> 1] : seconds;
  const a = new Set(content(first)), b = content(last);
  const loopBack = b.length > 0 && b.filter(w => a.has(w)).length / Math.min(a.size || 1, b.length) >= 0.3;
  const all = S.join(' ');
  const shape = /\b(number (one|two|\d)|first,|second,|third,|finally)\b/i.test(all) ? 'countdown'
    : /\b(you might think|people think|most people (think|believe)|myth)\b/i.test(all) ? 'myth-fact'
    : (all.match(/\b(but|therefore|so)\b/gi) || []).length >= Math.max(3, S.length / 3) ? 'but-therefore'
    : gap <= 15 ? 'modern-arc' : 'simple';
  const hookName = hook.triple ? 'triple hook' : hook.question ? 'question hook' : hook.slow ? 'slow opener (a greeting before the idea)' : 'premise hook (the idea shown at once)';
  return { hook: hookName, triple: hook.triple, slowHook: hook.slow, longHook: hook.long, shape, turnGap: +gap.toFixed(1), loopBack };
}

// ---------- what fits the niche and platform ----------
export function bestFor(niche, platform, seconds) {
  const want = new Set(content(niche)); // niche only: platform words match every short-form method
  const scored = Object.entries(M.methods).map(([id, m]) => [id, content(m.for + ' ' + m.name).filter(w => want.has(w)).length]).sort((x, y) => y[1] - x[1]);
  const vertical = VERTICAL.test(platform || '') || (seconds && seconds <= 90);
  const top = scored[0][1] ? scored[0][0] : null, strong = scored[0][1] >= 2;
  // short vertical video needs loops unless the niche has its own clear shape
  const pick = strong || !vertical ? top || 'explainer-curve' : 'modern-arc';
  const also = pick === 'modern-arc' ? (top !== 'modern-arc' ? top : null) : vertical && seconds >= 20 ? 'modern-arc' : null;
  return { pick, also, hook: seconds >= 20 || !seconds, loopBack: vertical };
}

// ---------- 2. words a second ----------
export function density(words, seconds, platform, method) {
  const vertical = VERTICAL.test(platform || '') || seconds <= 90;
  const calm = /kishotenketsu|essay|story-circle|sparkline/.test(method || '');
  let [lo, hi] = vertical ? [2.2, 2.8] : [2.0, 2.6];
  if (calm) hi -= 0.3, lo -= 0.2;
  const wps = words / Math.max(1, seconds);
  const verdict = wps > hi ? 'too many' : wps < lo ? 'too few' : 'right';
  const fix = verdict === 'too many' ? Math.round(words - hi * seconds) : verdict === 'too few' ? Math.round(lo * seconds - words) : 0;
  return { wps: +wps.toFixed(2), lo, hi, verdict, fix, longer: verdict === 'too many' ? Math.round(words / hi - seconds) : 0 };
}
const factsPer10 = (text, seconds) => (text.match(/\b(\d[\d,.]*|one|two|three|four|five|six|seven|eight|nine|ten|twelve|twenty|fifty|hundred|thousand|million|billion)\b|(?<![.!?]\s)\b[A-Z][a-z]{2,}/g) || []).length / Math.max(1, seconds) * 10;

// ---------- 3. thumbnail per platform (from guides/publishing.md) ----------
function platformRows() {
  const g = fs.readFileSync(path.join(here, '..', 'guides', 'publishing.md'), 'utf8');
  const rows = {}; for (const m of g.matchAll(/^\| (YouTube long|YouTube Shorts|Instagram Reels|TikTok|Facebook Reels) \| ([^|]+) \| ([^|]+) \|$/gm)) rows[m[1]] = { frame: m[2].trim(), words: m[3].trim() };
  return rows;
}
const THUMB = {
  'YouTube long': 'A custom 1280x720 thumbnail does the selling: one subject, one feeling on a big face, 3 or 4 words that add to the title, big contrast, readable at stamp size. `thumb.mjs --for youtube`.',
  'YouTube Shorts': 'The feed plays the video, so the first frame is the thumbnail: open on the clearest picture of the topic, no title card. The title does the selling. Pick a cover frame in the app for the channel grid.',
  'Instagram Reels': 'Make a real cover: face and words inside the middle 3:4, because the profile grid crops the 9:16 cover. Same look across a series. `thumb.mjs --for vertical --look top-hook`.',
  TikTok: 'A cover with text clear of the right-hand buttons and the bottom caption; the first frame must stop the thumb on its own.',
  'Facebook Reels': 'Like Reels, a little slower; a face on the cover helps, and say who it is for.',
};

function report({ lines, words, seconds, niche, platform, locked }) {
  const out = [], ask = [];
  const P = platformName(platform);
  const now = readStory(lines, seconds), best = bestFor(niche || '', platform || '', seconds);
  out.push('STORY', `- Now: ${now.hook}, then ${M.methods[now.shape]?.name || now.shape} (a turn about every ${now.turnGap} s)${now.loopBack ? ', and the ending loops back to the start' : ''}.`);
  const tips = [];
  if (best.hook && !now.triple) tips.push(`open with the triple hook (Context, Lean, Snapback)${now.slowHook ? ': the first line is slow, so the swipe comes before the idea' : ''}`);
  if (best.pick !== now.shape && !(best.pick === 'simple' && now.shape !== 'simple')) tips.push(`for ${niche || 'this niche'}${P ? ' on ' + P : ''} use ${M.methods[best.pick].name} (${M.methods[best.pick].for})`);
  if (best.also && best.also !== now.shape) tips.push(`or ${M.methods[best.also].name}${best.also === 'modern-arc' ? ', which holds every second on vertical video' : ' (' + M.methods[best.also].for + ')'}`);
  if (now.longHook) tips.push('keep the first sentence under 14 words');
  if (now.turnGap > 15) tips.push(`turns come every ${now.turnGap} s; add a rehook every 10 to 15 s`);
  if (best.loopBack && !now.loopBack) tips.push('end with a loop back: the last line echoes the first, so the video replays');
  out.push(tips.length ? `- Better: ${tips.join('; ')}.` : '- It already fits. Keep it.');
  if (locked) out.push(`- Locked to reference study #${locked}: this is advice only. Change the story style only if you unlock the reference.`);
  if (!niche) ask.push('What is the niche (for example "history explainers", "true crime", "DIY")?');

  const d = density(words, seconds, platform, best.pick), f = factsPer10(lines.map(l => l.text).join(' '), seconds);
  out.push('', 'WORDS', `- ${words} words in ${Math.round(seconds)} s = ${d.wps} a second (target ${d.lo} to ${d.hi}${P ? ' for ' + P : ''}). ${f.toFixed(1)} facts or names every 10 s.`);
  if (d.verdict === 'too many' || f > 3) out.push(`- Information overload: slow down. Cut about ${Math.max(d.fix, 0)} words${d.longer > 0 ? ' or make it ' + d.longer + ' s longer' : ''}, one idea per sentence, and let the picture carry the facts you cut.`);
  else if (d.verdict === 'too few') out.push(`- Too few words: about ${d.fix} more, or cut the dead stretches, so nothing sits still.`);
  else out.push('- The pace is right.');

  out.push('', 'THUMBNAIL OR COVER');
  const rows = platformRows();
  for (const name of P ? [P] : Object.keys(THUMB)) out.push(`- ${name}: ${THUMB[name]}${rows[name] ? ' First frame: ' + rows[name].frame + '. First words: ' + rows[name].words + '.' : ''}`);
  if (!P) ask.push('Where will it go first: YouTube long, Shorts, Reels, TikTok or Facebook?');
  ask.push('What is the one thing a viewer must see on the thumbnail or first frame (a face, an object, a place)?', 'Which 3 or 4 words add to the title without repeating it?');
  out.push('', 'STILL OPEN (ask these together, once; skip any the user already answered):', ...ask.map((q, i) => `${i + 1}. ${q}`));
  return out.join('\n');
}

function lockedStudy() { try { return JSON.parse(fs.readFileSync('channel.json', 'utf8')).reference?.study || null } catch { return null } }

function selfTest() {
  const L = t => t.map((text, i) => ({ t: i * 3, text }));
  const s = readStory(L(['Today we look at Troy.', 'It was a city.', 'It had walls.', 'The end.']), 12);
  console.assert(s.slowHook && !s.triple, 'slow hook');
  const t = readStory(L(['This horse ended a ten year war.', 'Every soldier inside risked his life.', 'But the horse was not the trick.', 'So the horse ended the war.']), 12);
  console.assert(t.triple && t.loopBack, 'triple hook and loop back', t);
  console.assert(density(200, 60, 'shorts').verdict === 'too many' && density(100, 60, 'shorts').verdict === 'too few' && density(150, 60, 'shorts').verdict === 'right', 'density');
  console.assert(bestFor('true crime mystery', 'tiktok', 60).pick === 'mystery', 'niche pick');
  console.assert(Object.keys(platformRows()).length === 5, 'publishing table');
  console.log('advise.mjs self-test passed');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const a = args(process.argv.slice(2));
  if ('test' in a) { selfTest(); process.exit(0) }
  const f = a._[0];
  if (!f) { console.error('node scripts/advise.mjs script.txt|video.mp4 --niche "..." --platform shorts [--seconds 60]'); process.exit(1) }
  let lines, words, seconds;
  if (/\.(mp4|mov|webm|mkv|m4v)$/i.test(f)) {
    const { measure } = await import('./study.js');
    const r = measure(f, fs.mkdtempSync(path.join(fs.realpathSync(process.env.TEMP || '/tmp'), 'advise-')), { frames: false });
    if (!r.spec.transcribed) { console.error('No words heard: whisper.cpp is needed for a video (see doctor.mjs), or give the script as text.'); process.exit(1) }
    lines = r.lines; words = r.spec.words; seconds = r.spec.seconds;
  } else {
    const text = fs.readFileSync(f, 'utf8').replace(/^\s*\[[^\]]*\]\s*/gm, '').replace(/^SEE:.*$/gim, '').replace(/^HEAR:\s*/gim, '');
    const S = sentencesOf(text); words = text.split(/\s+/).filter(w => /[a-z0-9]/i.test(w)).length;
    seconds = +(a.seconds || words / 2.5);
    let t = 0; lines = S.map(s => { const l = { t, text: s }; t += s.split(/\s+/).length / (words / seconds); return l });
  }
  console.log(report({ lines, words, seconds, niche: a.niche, platform: a.platform, locked: lockedStudy() }));
}
