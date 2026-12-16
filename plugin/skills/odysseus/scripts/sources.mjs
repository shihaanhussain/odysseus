#!/usr/bin/env node
// The source says it, checked: facts.mjs makes sure every claim has a source; this opens each web source and looks for the claim's
// own numbers, years and names in the page's text. A source that does not contain them is a citation that does not back the claim.
//   node scripts/sources.mjs facts.md [--timeout 15] [--out facts.md.sources.json]
//       exit 2 when a claim's numbers or names are missing from every source given for it; exit 1 when offline or the page cannot be fetched
//       (it says so, and the research agent checks that source by hand). Sources that are books or records with no link are listed as "by hand".
//       An arXiv link (arxiv.org/abs/<id> or /pdf/<id>) is read from the paper's LaTeX source, so its numbers come through exactly.
import './oops.js';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const argv = process.argv.slice(2), o = {}, pos = [];
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i]; else pos.push(argv[i]);
const [file] = pos; if (!file || !fs.existsSync(file)) { console.log('node scripts/sources.mjs facts.md [--timeout 15]'); process.exit(1); }
const rows = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(l => /^\|/.test(l) && !/^\|\s*-/.test(l) && !/^\|\s*claim\s*\|/i.test(l)).map(l => l.split('|').slice(1, -1).map(c => c.trim())).filter(c => c.length >= 2 && c[0] && !/^e\.g\./i.test(c[0]));
if (!rows.length) { console.error('No claim rows in ' + file + ' (a table: | claim | source | ...)'); process.exit(1); }
// what the page must contain: numbers (digits), years, and capitalised names from the claim
const keys = claim => { const nums = (claim.match(/\d[\d,.]*/g) || []).map(n => n.replace(/[,.]$/, '')); const names = (claim.match(/\b[A-Z][a-z]{2,}(?:\s[A-Z][a-z]{2,})*/g) || []).filter(n => !/^(The|This|That|When|After|Before|During|Then|They|There|Most|Some|Many|About)$/.test(n)); return [...new Set([...nums, ...names])]; };
const norm = s => s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').toLowerCase();
const timeout = +(o.timeout || 15) * 1000;
// an arXiv paper is read from its own LaTeX source (free, no key), so its numbers and equations come through exactly.
// Idea from estevesjh/mcp-ads-arxiv and arxiv-to-prompt (MIT), in our own words: the e-print is a tar.gz (or one gzipped .tex).
let arxivAt = 0;
// a plain tar reader: ustar prefix and GNU long names (type L) kept, so a .tex deep in folders is not missed
const untar = b => { const out = [], s = (a, z) => b.subarray(a, z).toString('latin1').replace(/\0.*$/s, ''); let long = ''; for (let i = 0; i + 512 <= b.length;) { let name = s(i, i + 100); if (!name) break; const size = parseInt(s(i + 124, i + 136).trim() || '0', 8), type = b[i + 156], body = b.subarray(i + 512, i + 512 + size), pre = s(i + 257, i + 262) === 'ustar' ? s(i + 345, i + 500) : '';
  if (type === 76) long = body.toString('latin1').replace(/\0.*$/s, ''); else { name = long || (pre ? pre + '/' + name : name); long = ''; if (type === 48 || type === 0) out.push([name, body]); } i += 512 + Math.ceil(size / 512) * 512; } return out; };
export const texText = gz => { const zlib = createRequire(import.meta.url)('node:zlib'); let raw = gz; try { raw = zlib.gunzipSync(gz) } catch {} if (raw.subarray(0, 5).toString('latin1') === '%PDF-') throw new Error('this paper has no LaTeX source on arXiv (PDF only): check its numbers by hand'); const files = raw.length > 262 && raw.subarray(257, 262).toString('latin1') === 'ustar' ? untar(raw).filter(([n]) => /\.(tex|bbl)$/i.test(n)).map(([, d]) => d.toString('utf8')) : [raw.toString('utf8')];
  return files.join('\n').split('\n').map(l => l.replace(/(^|[^\\])%.*$/, '$1')).join(' ').replace(/\{,\}/g, ',').replace(/\\[,;!]/g, '').replace(/\\(num|SI|si)\{([^}]*)\}/g, ' $2 '); };
// the version stays when the link names one: numbers often change between versions
const arxivId = u => (/arxiv\.org\/(?:abs|pdf|e-print|src)\/([\w.\/-]+?(?:v\d+)?)(?:\.pdf)?\/?(?:[?#].*)?$/i.exec(u) || [])[1];
const fetchArxiv = async id => {
  const fx = process.env.ODYSSEUS_ARXIV_FIXTURE; if (fx) return norm(texText(fs.readFileSync(`${fx}/${id.replace(/v\d+$/, '').replace(/\//g, '_')}.tar.gz`)));
  const wait = arxivAt + 3000 - Date.now(); if (wait > 0) await new Promise(r => setTimeout(r, wait)); arxivAt = Date.now(); // arXiv asks for one request every 3 s
  const r = await fetch(`https://export.arxiv.org/e-print/${id}`, { signal: AbortSignal.timeout(timeout * 2), headers: { 'user-agent': 'odysseus-sources/1.0 (open-source film tool)' }, redirect: 'follow' }); if (!r.ok) throw new Error('arXiv source HTTP ' + r.status);
  return norm(texText(Buffer.from(await r.arrayBuffer())));
};
const fetchText = async u => { if (arxivId(u)) return fetchArxiv(arxivId(u)); const r = await fetch(u, { signal: AbortSignal.timeout(timeout), headers: { 'user-agent': 'Mozilla/5.0 (odysseus sources check)' }, redirect: 'follow' }); if (!r.ok) throw new Error('HTTP ' + r.status); return norm(await r.text()); };
const results = []; let bad = 0, offline = 0;
for (const row of rows) {
  const claim = row[0], urls = row.slice(1).join(' ').match(/https?:\/\/[^\s)|]+/g) || [], ks = keys(claim);
  const res = { claim, urls, keys: ks, found: [], missing: [], note: '' };
  if (!urls.length) res.note = 'by hand: no link (a book, a record, a person)';
  else if (!ks.length) res.note = 'nothing to look for: the claim has no number, year or name';
  else {
    const pages = [];
    for (const u of urls) { try { pages.push(await fetchText(u)); } catch (e) { res.note += `${u}: ${String(e.message || e).slice(0, 60)}; `; } }
    if (!pages.length) { offline++; res.note = 'could not open any source (offline, blocked or gone): check it by hand. ' + res.note; }
    else { for (const k of ks) (pages.some(p => p.includes(k.toLowerCase().replace(/,/g, '')) || p.includes(k.toLowerCase())) ? res.found : res.missing).push(k); if (res.missing.length && !res.found.length) { bad++; console.log(`REFUSED "${claim.slice(0, 60)}": none of ${ks.join(', ')} appears in ${urls.map(u => u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40)).join(', ')}`); } else if (res.missing.length) console.log(`check "${claim.slice(0, 60)}": ${res.missing.join(', ')} not found in the source (${res.found.join(', ')} found)`); }
  }
  results.push(res);
}
const out = o.out && o.out !== true ? String(o.out) : file + '.sources.json';
fs.writeFileSync(out, JSON.stringify({ file, results, ran: new Date().toISOString() }, null, 1));
const byHand = results.filter(r => /by hand/.test(r.note)).length;
console.log(`Sources: ${rows.length} claims, ${results.filter(r => r.found.length && !r.missing.length).length} fully found in their source, ${bad} with nothing found, ${byHand} to check by hand${offline ? ', ' + offline + ' could not be opened' : ''}. Written: ${out}`);
process.exit(bad ? 2 : offline ? 1 : 0);
