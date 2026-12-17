#!/usr/bin/env node
// F7 beginner usability scorer. Reads transcripts in the format of SCORING.md and prints one row per transcript.
//   node evals/beginner/score.mjs <transcript.md> [more.md ...] [--json out.json]
// Counted here: question rounds, jargon hits (jargon.txt, minus words the maker used first), command asks,
// failed commands in the run log and whether an Ody turn mentions them, time to first result, result file present.
// Judged by the tester afterwards: dead ends that are not command asks, and whether the result is the right format.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2), ji = argv.indexOf('--json');
const jsonOut = ji >= 0 ? argv.splice(ji, 2)[1] : null;
if (!argv.length) { console.error('Give one or more transcript files: node evals/beginner/score.mjs runs/short.md'); process.exit(1) }
const jargon = fs.readFileSync(path.join(here, 'jargon.txt'), 'utf8').split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#')).map(s => new RegExp(s, 'gim'));
// Code blocks in an Ody turn are shown to the maker too, so they are scored like prose.
const COMMAND_ASK = /\b(run|type|paste|open)\b[^.\n]{0,40}(`[^`]+`|\bnode\b|\bnpm\b|\bpowershell\b|\bterminal\b|[A-Z]:[\\/])|\binstall\b[^.\n]{0,30}\b(yourself|by hand|first)\b/i;

function parse(text) {
  const turns = [], parts = text.split(/^## /m).slice(1);
  let log = '', result = '';
  for (const p of parts) {
    const nl = p.indexOf('\n'), head = p.slice(0, nl).trim().toLowerCase(), body = p.slice(nl + 1).trim();
    if (head === 'maker' || head === 'ody') turns.push({ who: head, body });
    else if (head.startsWith('run log')) log = body;
    else if (head.startsWith('result')) result = body;
  }
  return { turns, log, result };
}

function score(file) {
  const { turns, log, result } = parse(fs.readFileSync(file, 'utf8'));
  const resFile = (result.match(/^file:\s*(.+)$/m) || [])[1]?.trim();
  const firstSec = (result.match(/^first_result_seconds:\s*(\S+)/m) || [])[1];
  const hasResult = resFile && resFile !== 'none';
  // Questions before the first result: every Ody turn up to the one that hands over the result (or all, if none).
  let lastIdx = turns.length - 1;
  if (hasResult) { const base = path.basename(resFile); const i = turns.findIndex(t => t.who === 'ody' && t.body.includes(base)); if (i >= 0) lastIdx = i }
  let rounds = 0, questions = 0; const makerSaid = []; const hits = []; const asks = [];
  turns.forEach((t, i) => {
    if (t.who === 'maker') { makerSaid.push(t.body.toLowerCase()); return }
    const q = (t.body.match(/[^.!?\n]*\?/g) || []).filter(s => !/https?:\/\//.test(s));
    if (i <= lastIdx && q.length) { rounds++; questions += q.length }
    for (const re of jargon) for (const m of t.body.matchAll(re)) {
      const w = m[0].trim().toLowerCase();
      if (!makerSaid.some(s => s.includes(w))) hits.push(`turn ${i + 1}: ${m[0].trim()}`);
    }
    const ca = t.body.match(COMMAND_ASK); if (ca) asks.push(`turn ${i + 1}: ${ca[0].slice(0, 60)}`);
  });
  // Silent failures: run-log rows with a non-zero exit that no Ody turn mentions (by a word from its note or command).
  const odyText = turns.filter(t => t.who === 'ody').map(t => t.body.toLowerCase()).join('\n');
  const failed = log.split('\n').filter(r => /^\|/.test(r)).map(r => r.split('|').map(c => c.trim())).filter(c => c.length > 4 && /^\d+$/.test(c[3]) && c[3] !== '0');
  const silent = failed.filter(c => !/\b(failed|didn'?t work|could not|couldn'?t|error|went wrong|problem|instead)\b/.test(odyText));
  const resultOk = hasResult && fs.existsSync(resFile) && fs.statSync(resFile).size > 0;
  return {
    transcript: path.basename(file), rounds, questions, jargon: hits.length, jargonHits: hits, commandAsks: asks.length, commandAskHits: asks,
    failedCommands: failed.length, silentFailures: silent.length, firstResultSeconds: firstSec && firstSec !== 'none' ? +firstSec : null,
    resultFile: hasResult ? resFile : null, resultExists: !!resultOk,
    pass: rounds <= 1 && hits.length === 0 && asks.length === 0 && silent.length === 0 && !!resultOk,
  };
}

const rows = argv.map(score);
console.log('transcript | rounds | questions | jargon | command asks | failed cmds | silent | first result (s) | result | pass');
for (const r of rows) console.log([r.transcript, r.rounds, r.questions, r.jargon, r.commandAsks, r.failedCommands, r.silentFailures, r.firstResultSeconds ?? 'none', r.resultExists ? 'yes' : 'NO', r.pass ? 'PASS' : 'FAIL'].join(' | '));
for (const r of rows) {
  if (r.jargonHits.length) console.log(`\n${r.transcript} jargon: ${r.jargonHits.join('; ')}`);
  if (r.commandAskHits.length) console.log(`${r.transcript} asks the maker to run something: ${r.commandAskHits.join('; ')}`);
}
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(rows, null, 2));
process.exit(rows.every(r => r.pass) ? 0 : 1);
