#!/usr/bin/env node
// The channel contract: a channel's standing rules in one file, read by every brief and copied into the Greenlight. Channel rules
// used to live in each chat's memory, so every chat remembered a slightly different rule (audit of 15 Dec, G13).
//   <channel folder>/contract.json    { "channel": "The Build Archives", "version": 2, "rules": ["Hook in the first 3 seconds", "..."] }
// A project finds its contract in the folders above it (up to four up: channels/<channel>/videos/<video>), or at the path in
// project.json "contract". version is a whole number the maker raises when a rule changes; rules are plain sentences, the maker's.
//   node scripts/contract.mjs show <project>     the contract this project is under, or that it has none
//   node scripts/contract.mjs check <project>    exit 2: the file is broken, or it changed since the Greenlight copied it
//   node scripts/contract.mjs test
// agents.mjs brief prints the rules in every brief and refuses a broken file (a gap is asked about, never guessed);
// greenlight.mjs sign copies the contract into greenlight.json, so the yes names the rules it was given under.
import './oops.js'; // plain-English errors
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const readJ = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
// null: no contract. Else { file, channel, version, rules, sha256, bad } where bad says what is wrong with the file ('' when sound)
export function contractOf(dir) {
  const d = path.resolve(dir), p = readJ(path.join(d, 'project.json')) || {};
  let file = p.contract ? path.resolve(d, String(p.contract)) : '';
  if (!file) for (let x = path.dirname(d), i = 0; i < 4; i++) { if (fs.existsSync(path.join(x, 'contract.json'))) { file = path.join(x, 'contract.json'); break; } const up = path.dirname(x); if (up === x) break; x = up; }
  if (!file) return null;
  if (!fs.existsSync(file)) return { file, bad: `project.json names a contract at ${file}, and no file is there` };
  const raw = fs.readFileSync(file, 'utf8'), c = readJ(file), sha256 = crypto.createHash('sha256').update(raw.replace(/\r/g, '').trim()).digest('hex');
  const rules = c && Array.isArray(c.rules) ? c.rules.map(r => String(r ?? '').trim()) : [];
  const bad = !c || typeof c !== 'object' ? 'it is not readable JSON' : !Number.isInteger(c.version) || c.version < 1 ? '"version" must be a whole number from 1 (raise it when a rule changes)' : !rules.length ? '"rules" must be a list with at least one rule' : rules.some(r => !r) ? 'a rule is blank' : '';
  return { file, channel: String((c && c.channel) || path.basename(path.dirname(file))), version: c && c.version, rules, sha256, bad };
}
// what the Greenlight copied, against the file now: '' when the same or nothing was copied
export function changedSince(dir, c = contractOf(dir)) {
  const g = (readJ(path.join(dir, 'greenlight.json')) || {}).contract;
  if (!g) return '';
  if (!c) return `The Greenlight was given under the channel contract version ${g.version}, and that file is gone now.`;
  return c.sha256 === g.sha256 ? '' : `The channel contract CHANGED since the Greenlight (version ${g.version} then, ${c.version} now${c.version === g.version ? ': the words changed and the version was not raised' : ''}). The maker's yes was to the old rules: tell them what changed before going on.`;
}
// the lines a brief carries; throws on a broken file so no brief goes out on guessed rules
export function briefLines(dir) {
  const c = contractOf(dir); if (!c) return [];
  if (c.bad) throw Error(`REFUSED: the channel contract at ${c.file} cannot be used: ${c.bad}. Ask the maker; never work from remembered rules. Shape: { "channel": "...", "version": 1, "rules": ["..."] }`);
  const ch = changedSince(dir, c);
  return [`## The channel's contract (${c.channel}, version ${c.version}): these hold for every video on this channel`, ...c.rules.map(r => '- ' + r), ...(ch ? ['', ch] : []), ''];
}
// the copy the Greenlight keeps
export const forGreenlight = dir => { const c = contractOf(dir); if (!c) return null; if (c.bad) throw Error(`the channel contract at ${c.file} cannot be used: ${c.bad}`); return { file: c.file, channel: c.channel, version: c.version, sha256: c.sha256, rules: c.rules }; };

// run as a command, not imported (an import under node -e has a non-path in argv[1])
const MAIN = (() => { try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } })();
if (MAIN) {
  const [cmd, dir] = process.argv.slice(2);
  if ((cmd === 'show' || cmd === 'check') && dir) {
    const c = contractOf(dir);
    if (!c) { console.log('No channel contract above this project (a contract.json in the channel folder).'); process.exit(0); }
    if (c.bad) { console.log(`REFUSED: the channel contract at ${c.file} cannot be used: ${c.bad}.`); process.exit(2); }
    const ch = changedSince(dir, c);
    console.log(`Channel contract: ${c.channel}, version ${c.version}, ${c.rules.length} rule${c.rules.length > 1 ? 's' : ''} (${c.file})\n${c.rules.map(r => '- ' + r).join('\n')}${ch ? '\n' + ch : ''}`);
    process.exit(cmd === 'check' && ch ? 2 : 0);
  }
  if (cmd === 'test') {
    const fail = [], ok = (c, m) => { if (!c) fail.push(m) }, t = fs.mkdtempSync(path.join(os.tmpdir(), 'contract test '));
    const env = { ...process.env, ODYSSEUS_BRAIN: path.join(t, 'brain') }; // a throwaway brain: a self-test never writes to the maker's own
    const sh = (f, ...a) => { const r = spawnSync(process.execPath, [path.join(here, f), ...a], { encoding: 'utf8', cwd: t, env }); return { s: r.status, o: (r.stdout || '') + (r.stderr || '') }; };
    try {
      const ch = path.join(t, 'channels', 'build archives'), vids = path.join(ch, 'videos'); fs.mkdirSync(vids, { recursive: true });
      const d = (sh('project.mjs', 'new', 'Nose film', '--in', vids).o.match(/^Made (.+)$/m) || [])[1], cf = path.join(ch, 'contract.json');
      // the good piece: a project with no contract gets a brief with no contract in it
      ok(contractOf(d) === null, 'no contract.json above the project: none found');
      let b = sh('agents.mjs', 'brief', 'purpose', d); ok(b.s === 0 && !/channel's contract/.test(b.o), 'a brief on a channel with no contract is as before: exit ' + b.s);
      fs.writeFileSync(cf, JSON.stringify({ channel: 'The Build Archives', version: 2, rules: ['Hook in the first 3 seconds.', 'One whole voice take, never spliced.'] }));
      b = sh('agents.mjs', 'brief', 'purpose', d);
      ok(b.s === 0 && /## The channel's contract \(The Build Archives, version 2\)/.test(b.o) && /- Hook in the first 3 seconds\./.test(b.o) && /- One whole voice take, never spliced\./.test(b.o), 'every brief carries the contract, rule by rule: ' + (b.o.match(/## The channel's contract.*/) || ['missing'])[0]);
      // the planted fault: a contract nobody can read. The brief is refused, not written from memory
      fs.writeFileSync(cf, '{ "channel": "The Build Archives", "version": 2, "rules": [] }');
      b = sh('agents.mjs', 'brief', 'purpose', d); ok(b.s === 2 && /REFUSED: the channel contract .* cannot be used: "rules" must be a list/.test(b.o) && !/# Agent/.test(b.o), 'a contract with no rules refuses the brief: ' + b.o.trim().slice(0, 120));
      fs.writeFileSync(cf, '{ not json'); ok(sh('contract.mjs', 'check', d).s === 2 && sh('agents.mjs', 'brief', 'purpose', d).s === 2, 'a contract that is not JSON refuses too');
      // the Greenlight copies it; a change after the yes is said in the next brief and fails the check
      fs.writeFileSync(cf, JSON.stringify({ channel: 'The Build Archives', version: 2, rules: ['Hook in the first 3 seconds.'] }));
      const pf = path.join(d, 'project.json'), p = readJ(pf); p.approved = { script: '2026-12-21' }; fs.writeFileSync(pf, JSON.stringify(p)); fs.writeFileSync(path.join(d, 'script.txt'), 'The nose drops.\nThe runway shows.\nThat is why.\n');
      // what the Greenlight keeps (forGreenlight); signing itself needs the maker's typed yes, so the whole step is tested in tools/greenlight-test.mjs
      const g = { contract: forGreenlight(d) }; fs.writeFileSync(path.join(d, 'greenlight.json'), JSON.stringify(g));
      ok(g.contract && g.contract.version === 2 && g.contract.rules[0] === 'Hook in the first 3 seconds.', 'the Greenlight copies the contract: ' + JSON.stringify(g.contract));
      ok(sh('contract.mjs', 'check', d).s === 0, 'unchanged since the Greenlight: the check passes');
      fs.writeFileSync(cf, JSON.stringify({ channel: 'The Build Archives', version: 3, rules: ['Hook in the first 2 seconds.'] }));
      const c2 = sh('contract.mjs', 'check', d); ok(c2.s === 2 && /CHANGED since the Greenlight \(version 2 then, 3 now\)/.test(c2.o), 'a rule changed after the yes fails the check: ' + c2.o.trim().split('\n').pop());
      b = sh('agents.mjs', 'brief', 'purpose', d); ok(/CHANGED since the Greenlight/.test(b.o) && /- Hook in the first 2 seconds\./.test(b.o), 'and the next brief says so, with the new rule');
      // a contract named in project.json wins over the folders above
      const other = path.join(t, 'other.json'); fs.writeFileSync(other, JSON.stringify({ channel: 'Other', version: 1, rules: ['Only this.'] })); p.contract = other; fs.writeFileSync(pf, JSON.stringify(p));
      ok(contractOf(d).channel === 'Other', 'project.json "contract" names the file to use');
    } finally { fs.rmSync(t, { recursive: true, force: true }); }
    if (fail.length) { console.log('contract self-test: FAILED\n' + fail.join('\n')); process.exit(2); }
    console.log('contract self-test: ok (every brief carries the channel rules, a broken contract refuses the brief, the Greenlight copies it, a change after the yes is said)'); process.exit(0);
  }
  console.error('node scripts/contract.mjs show <project> | check <project> | test'); process.exit(1);
}
