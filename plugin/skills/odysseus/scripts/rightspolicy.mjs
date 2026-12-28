#!/usr/bin/env node
// The one rights choice of a project, and the one place it is kept: project.json "rights" (and "creditOk"). Music, sound, pictures, fonts,
// footage, AI models, every check and the release read it here. guides/rights.md, "The policy". Three values:
//   copyright-free  the maker's own work, CC0, public domain, and any other licence that lets this film use it. CC BY (credit required)
//                   only when the maker also said yes to credit lines.
//   licensed        copyrighted material too, each item with a licence and proof (the licence ladder).
//   copyrighted     the maker's own knowing choice, in their words (rightsSaid): what is not cleared is listed, and release goes on.
// It is asked once, at the start (project.mjs new --rights). Nothing chosen means copyright-free, and work goes on.
// Set with project.mjs policy or rights.mjs --choose: both write here. A project saved by an older version is read as it was meant.
//   node scripts/rightspolicy.mjs test
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const POLICIES = ['copyright-free', 'licensed', 'copyrighted'];
// said once, where the project starts; it never stops the work
export const ASK = 'Nobody has chosen the rights for this project yet, so it is copyright-free. Ask the maker once: copyright-free (their own work, CC0, public domain and free licences), licensed (each item with a licence and proof), or copyrighted (their own choice and risk)? Record it: node scripts/project.mjs policy <folder> --rights copyright-free|licensed [--credit-ok yes], or for copyrighted: node scripts/rights.mjs --choose copyrighted --project <folder> --words "<their own words>"';

const readP = d => { try { const p = JSON.parse(fs.readFileSync(path.join(d, 'project.json'), 'utf8').replace(/^\uFEFF/, '')); return p && typeof p === 'object' && !Array.isArray(p) ? p : null; } catch { return null; } };
// a choice as any version saved it: "licensed", or { choice: 'copyright free' | 'copyrighted', words, date, at, how, chat }
export function savedRights(p) {
  const r = p?.rights, old = r && typeof r === 'object', name = String((old ? r.choice : r) || '').trim().toLowerCase().replace(/^copyright free$|^free$/, 'copyright-free');
  return { rights: POLICIES.includes(name) ? name : '', creditOk: p?.creditOk === true, said: name === 'copyrighted' ? (old ? r : p.rightsSaid) || {} : null };
}
// writes the choice into a project's data (the caller saves it): the one way it is ever set
export function setRights(p, rights, said = null) { p.rights = rights; delete p.rightsSaid; if (said) p.rightsSaid = said; return p; }
// the policy of the project a folder or file is in: { rights, creditOk, chosen }, copyright-free when nobody chose; null outside a project.
// "copyrighted" counts here only as copyright-free until rights.mjs has seen the maker's own words behind it (choiceOf)
export function policyOf(dir) {
  if (!dir) return null;
  let d = path.resolve(dir); try { if (fs.statSync(d).isFile()) d = path.dirname(d); } catch { return null; }
  const p = readP(d); if (!p) return null; const s = savedRights(p);
  return { rights: s.rights || 'copyright-free', creditOk: s.creditOk, chosen: !!s.rights };
}
// the policy a check uses: the project's own (the maker's) always wins; a flag only stands in where no project says one,
// and a flag that disagrees with the project is refused, never quietly obeyed
export function pickPolicy(flag, creditOk, project) {
  const f = policyFrom(flag, creditOk);
  if (project && f && (f.rights !== project.rights || (creditOk !== undefined && f.creditOk !== project.creditOk))) throw Error(`this project's rights policy is ${describe(project)}, the maker's choice (project.mjs policy). --policy cannot change it: ask the maker`);
  return project || f;
}
// a policy given on the command line (--policy copyright-free --credit-ok yes); throws on anything else
export function policyFrom(name, creditOk) {
  if (name == null || name === true) return null;
  const r = String(name).trim().toLowerCase();
  if (r === 'copyrighted' || !POLICIES.includes(r)) throw Error(`the rights policy is copyright-free or licensed (copyrighted is the maker\'s own to choose: rights.mjs --choose), not "${name}"`);
  return { rights: r, creditOk: /^(y|yes|true)$/i.test(String(creditOk || '')) };
}

// is it a licence that asks for a credit line?
export const needsCredit = lic => /\bcc[- ]?by\b|creative commons attribution\b|\bcredit(?: is)? (?:required|needed)|must credit|with credit\b/i.test(String(lic || '')) && !/\bcc ?0\b|no credit/i.test(String(lic || ''));

// ---- the one judgement of a licence, for every script that meets one (stock.mjs, music.mjs, local.mjs, sounddesign.mjs, light.mjs, this file)
export const OPEN_LICENCE = /^(cc0|cc[ -]by(-sa)?(?![-\w])|public domain|pd\b|no restrictions)/i; // the open ones a card reel's photos are held to
const OWN = /^((the )?maker'?s own|my own|own|mine|made (it )?(myself|by me|in blender|in three\.?js))\b/;
// "Own work" next to a licence (as on Wikimedia Commons) is the uploader's work under that licence, not the maker's
export const isOwn = lic => { const L = String(lic || '').trim().toLowerCase(); return OWN.test(L) && !/\bcc\b|\bby (?!me\b)|licen[cs]e|subscription/.test(L); };
// what copyright-free never takes: a stock site's or shop's own licence, a paid plan, and words that hedge
const SHOP = /subscription|royalty[- ]free|\b(?:getty|shutterstock|adobe stock|artlist|epidemic|envato|pond5|storyblocks|istock|pexels|pixabay|unsplash|motion ?array|audiojungle|alamy|depositphotos|youtube audio library|paid|purchas\w*|bought|licen[cs]ed (?:from|via|through|by))\b/;
const HEDGE = /\b(?:not|non|no|maybe|unknown|unclear|unsure|probably|possibly|perhaps|pending|tbd)\b|\?|©|\(c\)|\bcopyright\s+(?:©\s*)?\d{4}|all rights reserved/;
const FINE = /not copyrighted|no known copyright(?: restrictions)?|no restrictions|no [a-z ]*logos?\b|no endorsement(?: implied)?|no (?:credit|attribution)(?: is)?(?: needed| required)?|commercial and non-?commercial(?: use)?/g;
// words that say who holds it, not that it may be used; and words a licence that allows use is named with
const RESERVED = /all rights reserved|standard youtube|(?<!\b(?:not|no|no known|crown|free of) )\bcopyright(ed)?\b(?![ -]free)|©|\bspotify\b|\bapple music\b|personal (use|licen[cs]e)|private use|editorial|research (use )?only|not licen[cs]ed|unlicen[cs]ed\b|no licen[cs]e\b|ripped|bootleg/;
const NAMED = /\bcc|creative commons|public domain|free|licen[cs]e|\bmit\b|apache|\bbsd|\bofl\b|gpl|gfdl|\bogl\b|odbl|open (font|government|data)|attribution|permission|release|consent|paid|\bplan\b|commercial|terms|subscription|purchase|bought|unlicense|nasa|government|no restrictions|no known copyright|invented|library|creator'?s own/;
// what is wrong with a licence, in plain words: [] when it may be used as this project uses it
// rights and creditOk: the project's choice. With neither, only the licence itself is judged
export function licenceFaults(lic, { money = false, why = '', kind = '', rights = '', creditOk = false } = {}) {
  const raw = String(lic || '').trim(), L = raw.toLowerCase().replace(/\b(?:non-?commercial (?:and|or|&) commercial|commercial (?:and|or|&) non-?commercial)\b/, 'commercial'), out = [];
  if (!L || L === '-' || /^licence not written down/.test(L)) return ['no licence'];
  if (isOwn(L)) return [];
  const nc = /\bnc\b|\bnon[\s\u2010-\u2015-]*commercial|\b(?:no|not|never|without)\s+(?:(?:for|any|a|allow\w*|ok|okay|licen[cs]ed|cleared|valid|to be used)\s+){0,4}commercial|\bcommercial(?: (?:use|projects?|work))?(?: is| are|:)*\s*(?:not\b|forbidden|prohibited|excluded|no(?=\s*(?:$|[).,;])))/.test(L), fair = /fair use|fair dealing/.test(L);
  if (/google|no copyright intended|credit to|found (it )?online|unknown|not sure|\?/.test(L)) out.push(`"${raw}" is not a permission. Replace it with something you can prove (guides/rights.md, the licence ladder)`);
  else if (fair && !/comment|critic|teach|review|parod|news/.test((L + ' ' + why).toLowerCase())) out.push('fair use is a defence, not a licence. Write the reason (commentary, criticism, teaching) and keep the clip short and transformed');
  else if (fair && rights !== 'licensed') out.push('fair use is a defence for using copyrighted material, so it is not copyright free');
  if (nc && (money || rights !== 'licensed')) out.push(money ? `${raw} forbids commercial use, and this video earns money` : `${raw} is for non-commercial use only, so it is not copyright free`);
  if (money && /sampling\+/.test(L)) out.push(`${raw} forbids advertising use, and this video earns money`);
  if (/\bnd\b|no-?deriv/.test(L)) out.push(`${raw} forbids changes: no cutting, cropping, grading or remixing`);
  if (!out.length && RESERVED.test(L)) out.push(`"${raw}" means someone else holds the rights, so it is not copyright free`);
  if (!out.length && !NAMED.test(L) && !/^(data|brand|code|person|voice)$/.test(kind)) out.push(`"${raw}" is not the name of a licence. Write its exact name (CC0, CC BY 4.0, SIL Open Font License, written permission from ...)`);
  if (rights === 'copyright-free' && !out.length) {
    const only = `this project takes only the maker's own work, CC0, public domain and licences that are free for any use${creditOk ? ', and CC BY with its credit' : ''} (project.mjs policy)`;
    if (/\bsa\b|share-?alike|sampling/.test(L) || SHOP.test(L) || HEDGE.test(L.replace(FINE, ' '))) out.push(`${raw} is not copyright-free: ${only}`);
    else if (!creditOk && needsCredit(L)) out.push(`${raw} needs a credit line, and the maker has not said yes to credit lines (project.mjs policy <folder> --credit-ok yes)`);
  }
  return out;
}

export const describe = p => !p ? 'no policy yet' : p.rights === 'licensed' ? 'licensed (copyrighted material with a licence and proof)' : p.rights === 'copyrighted' ? 'copyrighted (the maker\'s own choice and risk)' : `copyright-free (own work, CC0, public domain${p.creditOk ? ', CC BY with credit' : ''})`;

function selfTest() {
  const T = (c, m) => { if (!c) { console.error('FAIL rightspolicy: ' + m); process.exit(1); } };
  const cf = { rights: 'copyright-free', creditOk: false }, cfc = { rights: 'copyright-free', creditOk: true }, li = { rights: 'licensed', creditOk: false };
  const allowedBy = (p, l) => licenceFaults(l, p).join('; ');
  for (const ok of ['my own', 'My own (made in Blender)', 'CC0', 'CC0 1.0', 'Public domain (1898)', 'NASA media (not copyrighted; no NASA logo, no endorsement implied)', 'made in three.js']) T(allowedBy(cf, ok) === '', `copyright-free allows ${ok}`);
  for (const no of ['CC BY-SA 4.0', 'CC BY-NC 3.0', 'Pexels License', 'Pixabay Content License', 'YouTube Audio Library', 'licensed from Artlist', 'CC Sampling+ 1.0', 'CC BY-ND 4.0', '']) T(allowedBy(cf, no) !== '', `copyright-free refuses "${no}"`);
  T(/credit/.test(allowedBy(cf, 'CC BY 4.0')) && allowedBy(cfc, 'CC BY 4.0') === '' && allowedBy(cfc, 'CC BY-SA 4.0') !== '', 'CC BY only with the credit yes; never BY-SA');
  T(allowedBy(li, 'licensed from Artlist') === '' && allowedBy(li, 'Pexels License') === '' && allowedBy(li, 'All rights reserved') !== '', 'licensed takes a named licence, never a bare "all rights reserved"');
  T(['SIL Open Font License 1.1', 'free, no credit needed', 'Apache 2.0', 'MIT'].every(l => allowedBy(cf, l) === ''), 'copyright-free takes licences that are free for any use');
  T(savedRights({ rights: { choice: 'copyrighted', words: 'x' } }).said.words === 'x' && savedRights({ rights: { choice: 'copyright free' } }).rights === 'copyright-free' && savedRights({ rights: 'licensed', creditOk: true }).creditOk && savedRights({}).rights === '', 'both older ways of saving the choice are read, and none is none');
  T(policyFrom('Copyright-Free', 'yes').creditOk === true && policyFrom(undefined) === null, 'a policy from the command line');
  let bad = ''; try { policyFrom('free') } catch (e) { bad = e.message } T(/copyright-free or licensed/.test(bad), 'an unknown policy is refused');
  for (const l of ['Not public domain (Getty licence)', 'not CC0, Getty', 'Copyright 2024 Getty, licensed, see public domain notice', 'Unknown, maybe public domain', 'Own licence via Artlist subscription', 'Own work, CC BY-SA 4.0', 'public domain?']) T(allowedBy(cf, l) !== '', 'a negated, hedged or paid licence is never copyright-free: ' + l);
  T(allowedBy(cf, 'No known copyright restrictions') === '' && allowedBy(cf, 'NASA media (not copyrighted; no NASA logo, no endorsement implied)') === '', 'public-domain wording with "no" or "not" in it still counts');
  { const pr = { rights: 'copyright-free', creditOk: false }; let e = ''; try { pickPolicy('licensed', undefined, pr) } catch (x) { e = x.message } T(/cannot change it/.test(e) && pickPolicy(undefined, undefined, pr) === pr && pickPolicy('licensed', undefined, null).rights === 'licensed', "the project's policy wins; a flag only stands in where there is none"); }
  console.log('rightspolicy self-test: ok');
}

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  if (process.argv[2] === 'test') selfTest(); else console.log('node scripts/rightspolicy.mjs test   (the policy is set with project.mjs policy and enforced by rights.mjs --check)');
}
