// Rules: a lesson the maker approved WITH a check. A lesson stays "proposed" until it has a check that passes on good work and
// fails on the bad example it came from (so it would have caught it), and the maker says yes. Each project run records whether
// a rule fired (its check caught something); a rule that never fires after FLAG_AFTER projects is flagged for review.
//   brain.mjs approve lesson <id> --check "<command>" --bad "<command>"   {project} in a command is replaced by the project folder
//   brain.mjs rules [--run <project folder>]                               every rule, its fires, the flagged ones; --run records a run
import { spawnSync } from 'child_process';
import path from 'path';

export const FLAG_AFTER = 5;
export function ensure(d) {
  for (const c of ['check_cmd TEXT', 'bad_cmd TEXT']) try { d.exec('ALTER TABLE lessons ADD COLUMN ' + c) } catch { } // already there
  d.exec('CREATE TABLE IF NOT EXISTS rule_runs(lesson INTEGER NOT NULL, project TEXT NOT NULL, fired INTEGER NOT NULL, at INTEGER NOT NULL)');
}
const sh = (cmd, project) => spawnSync(String(cmd).replace(/(["'])\{project\}\1/g, '{project}').replaceAll('{project}', project ? `"${path.resolve(project)}"` : '.'), { shell: true, encoding: 'utf8', timeout: 300000 }); // portable-ok: a lesson's whole check command line, the project path quoted above
// the proof a check is a real check: it passes now (on good work) and fails on the bad example
export function verify(check, bad) {
  if (!check || check === true) return { ok: false, why: 'A lesson becomes a rule only with a check. Add --check "<command that passes on good work>" and --bad "<the same check on the bad example it came from>".' };
  if (!bad || bad === true) return { ok: false, why: 'Add --bad "<command>": the check run on the bad example. It must fail there, or the rule would not have caught anything.' };
  const g = sh(check), b = sh(bad);
  if (g.status !== 0) return { ok: false, why: `The check fails on good work (exit ${g.status}), so it would stop every job. Fix the check first.` };
  if (b.status === 0) return { ok: false, why: 'The check passes on the bad example too, so it would not have caught the failure. Make it stricter, then approve again.' };
  return { ok: true };
}
export function approve(d, id, check, bad) {
  ensure(d); const l = d.prepare('SELECT * FROM lessons WHERE id = ?').get(+id); if (!l) return { ok: false, why: 'No lesson ' + id };
  const v = verify(check, bad); if (!v.ok) return v;
  d.prepare("UPDATE lessons SET status = 'approved', check_cmd = ?, bad_cmd = ? WHERE id = ?").run(String(check), String(bad), +id);
  return { ok: true, lesson: l };
}
// run every rule with a check on one project and record whether it fired
export function run(d, project) {
  ensure(d); const out = [];
  for (const l of d.prepare("SELECT * FROM lessons WHERE status = 'approved' AND check_cmd IS NOT NULL").all()) {
    const r = sh(l.check_cmd, project), fired = r.status !== 0 ? 1 : 0;
    d.prepare('INSERT INTO rule_runs(lesson, project, fired, at) VALUES (?,?,?,?)').run(l.id, path.basename(path.resolve(project)), fired, Date.now());
    out.push({ id: l.id, text: l.text, fired, said: (r.stdout + r.stderr).trim().split('\n').slice(-1)[0] || '' });
  }
  return out;
}
// every approved lesson: its check, how many projects it ran on, how often it fired, and whether it is flagged
export function list(d) {
  ensure(d);
  return d.prepare("SELECT * FROM lessons WHERE status = 'approved' ORDER BY id").all().map(l => {
    const s = d.prepare('SELECT COUNT(DISTINCT project) p, COALESCE(SUM(fired), 0) f FROM rule_runs WHERE lesson = ?').get(l.id);
    return { id: l.id, text: l.text, check: l.check_cmd || null, projects: s.p, fires: s.f, flag: !l.check_cmd ? 'no check yet: approved before checks were needed' : s.p >= FLAG_AFTER && !s.f ? `never fired in ${s.p} projects: review it` : '' };
  });
}
