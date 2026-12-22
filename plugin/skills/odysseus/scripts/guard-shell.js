// What a shell command deletes or moves, for toolguard.mjs: loops, tests, brackets, pipes, xargs, find, $( ), bash -c and the PowerShell
// forms are read, variables set in the same command are followed. A place it cannot work out is given back as unknown, never left out.
// It reads the text only; nothing is run. What it cannot see is named in guides/permissions.md, "The guard".
import os from 'node:os';
import path from 'node:path';

const DELETES = /^(rm|del|erase|rd|rmdir|unlink|shred|remove-item|ri)$/i, MOVES = /^(mv|move|move-item|mi)$/i;
const NAMED = /^-(path|literalpath|destination)$/i, TAKES = /^-(filter|include|exclude|erroraction|ea|stream|credential)$/i;
const SHELL = /^(ba|z|da|k)?sh$/i, PWSH = /^(powershell|pwsh)$/i;
const FILTER = /^(grep|egrep|rg|head|tail|sort|uniq|tr|sed|awk|cut|tee|where-object|where|\?|select-object|select|sort-object|foreach-object|foreach|%)$/i;
const LISTS = /^(ls|dir|get-childitem|gci|get-item|gi|echo|printf|write-output|resolve-path|rvpa|realpath|readlink|dirname|cygpath)$/i;
// a delete that goes through folders: rm -r, -rf, --recursive; -Recurse or the start of it (not -Recurse:$false); rd /s, del /s
const DEEP = /^(-[dfiIPrRv]*[rR][dfiIPrRv]*|--r[a-z]*|\/{1,2}s)$/i, DEEP_PS = /^(-r(e(c(u(r(se?)?)?)?)?)?(:(?!\$?false$).*)?|-rf|-fr|\/s)$/i;
const LEAD = /^(if|then|else|elif|do|while|until|!|time|sudo|command|exec|env|nohup|builtin|nice|export|local|declare|readonly|\{|\})$/;
const HEAD = /^(if|elseif|while|until|switch|foreach|for|catch|function)$/i; // PowerShell words whose brackets are not a value

// the end of a bracket opened at i, quotes respected
function close(s, i) { let n = 0, q = ''; for (; i < s.length; i++) { const c = s[i]; if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '(') n++; else if (c === ')' && !--n) return i } return s.length }

// the text as [{ sep, words }]: sep is what stood before the words. A $( ), a `..` or a bracketed value becomes one marker inside its word
function read(s, ps, subs) {
  const out = [{ sep: ';', words: [] }]; let w = null, q = '';
  const end = () => { if (w !== null) out.at(-1).words.push(w); w = null }, cut = sep => { end(); out.push({ sep, words: [] }) }, sub = (text, list) => { subs.push({ text, list }); w = (w ?? '') + `\u0001${subs.length - 1}\u0001` };
  for (let i = 0; i < s.length; i++) {
    const c = s[i], n = s[i + 1];
    if (q === "'") { if (c === q) q = ''; else w += c; continue }
    if (c === '$' && n === '(') { const e = close(s, i + 1); sub(s.slice(i + 2, e)); i = e; continue }
    if (c === '$' && n === '{') { const e = s.indexOf('}', i); if (e > 0) { w = (w ?? '') + s.slice(i, e + 1); i = e; continue } }
    if (c === '`') { if (ps) { if (n === '\r') i++; if (s[i + 1] !== '\n') w = (w ?? '') + (s[i + 1] ?? ''); i++; continue } const e = s.indexOf('`', i + 1); if (e > 0) { sub(s.slice(i + 1, e)); i = e; continue } }
    if (c === '\\' && !ps) { if (n === '\n') { i++; continue } if (q ? /["\\$`]/.test(n) : /[\s();&|'"$\\]/.test(n || '')) { w = (w ?? '') + n; i++; continue } }
    if (q) { if (c === q) q = ''; else w += c; continue }
    if (c === '"' || c === "'") { q = c; w ??= ''; }
    else if (c === '#' && w === null) { while (i + 1 < s.length && s[i + 1] !== '\n') i++; }
    else if (c === '|') { if (n === '|') { i++; cut(';') } else { if (n === '&') i++; cut('|') } }
    else if (/[;&\n\r]/.test(c)) cut(';');
    else if (c === '(') { const cur = out.at(-1).words; if (!ps && w !== null && /=$/.test(w)) { const e = close(s, i); sub(s.slice(i + 1, e), true); i = e } else if (ps && (w === null ? cur.length : w === '@') && !HEAD.test(cur.length ? cur[0] : '')) { const e = close(s, i); if (w === '@') w = null; sub(s.slice(i + 1, e), /^\s*['"]/.test(s.slice(i + 1, e))); i = e } else cut('(') }
    else if (c === ')') cut(')');
    else if (c === '{' && n !== '}' && w === null && (ps || /\s/.test(n || ' '))) cut('{');
    else if (c === '{' && ps && w !== '@' && n !== '}') cut('{');
    else if (c === '}' && (ps ? true : w === null)) cut('}');
    else if (/\s/.test(c) || (ps && c === ',')) end(); else w = (w ?? '') + c;
  }
  end(); return out;
}

// [{ verb: 'delete' | 'move', from: [paths], to: path | null, unknown: [words whose place cannot be known], deep: goes through folders }], following any cd before it
export function touches(cmd, cwd, ps = false) {
  const out = []; run(String(cmd), { cwd, vars: new Map(), out, ps, deep: 0 }); return out;
}
const env = n => { const k = Object.keys(process.env).find(x => x.toLowerCase() === n.toLowerCase()); return k && process.env[k] };

// runs through one text and gives back what its last command would print, as places (null: cannot be known)
function run(text, S) {
  if (S.deep > 6) return [null];
  const { ps, out } = S, subs = [], fed = []; let { cwd } = S; const vars = S.vars, inner = (t, more = {}) => run(t, { ...S, cwd, deep: S.deep + 1, ...more });
  // a here-document is text, not a command, unless a shell reads it
  text = text.replace(/@(['"])\r?\n[\s\S]*?\n\1@/g, '""').replace(/<<-?\s*(['"]?)(\w+)\1([^\n]*)\n([\s\S]*?)\n\s*\2(?=\s|$)/g, (_, q, word, rest, body, at, all) => { if (/(^|[\s;|&/])(ba|z|da|k)?sh(\s+-[a-z]+)*\s*$/.test(all.slice(0, at))) fed.push(body); return rest });

  // the values a word can have: variables and $( ) filled in; one that starts with something unknown is null
  const seen = new Map(), subValue = i => { if (!seen.has(i)) seen.set(i, subs[i].list ? read(subs[i].text, ps, []).flatMap(x => x.words).flatMap(values) : inner(subs[i].text)); return seen.get(i) };
  const valueOf = m => {
    if (m[0] === '\u0001') return subValue(+m.slice(1, -1));
    const e = /^\$env:(\w+)$/i.exec(m) || /^\$\{env:(\w+)\}$/i.exec(m) || /^%(\w+)%$/.exec(m); if (e) return [env(e[1]) ?? null];
    const n = (/^\$\{?(\w+|[@*#?!-])/.exec(m) || [])[1]; if (n === undefined) return [null]; const key = ps ? n.toLowerCase() : n;
    if (vars.has(key)) return vars.get(key); if (key === 'PWD' || key === 'pwd') return [cwd]; if (key === 'HOME' || key === 'home') return [os.homedir()]; return [process.env[n] ?? null];
  };
  function values(word) {
    const re = /\u0001\d+\u0001|\$env:\w+|\$\{[^}]*\}|\$(?:\w+|[@*#?!-])(?:\.\w+)*|%\w+%/gi; let all = [''], at = 0, m;
    while ((m = re.exec(word))) { const lit = word.slice(at, m.index), tail = ps ? '' : (/^\$\w+((?:\.\w+)*)$/.exec(m[0]) || [])[1] || '', v = valueOf(tail ? m[0].slice(0, -tail.length) : m[0]); at = m.index + m[0].length;
      all = all.flatMap(a => a === null || a.endsWith('\u0002') ? [a] : (v.length ? v.slice(0, 40) : [null]).map(x => x !== null ? a + lit + x + tail : a + lit === '' ? null : a + lit + '\u0002')).slice(0, 200); }
    // a known start and an unknown end: somewhere in the folder the start names
    return all.map(a => a === null ? null : a.endsWith('\u0002') ? a.slice(0, -1).replace(/[^\\/]*$/, '') + '*' : a + word.slice(at));
  }
  const place = p => {
    if (p === null) return null;
    if (process.platform === 'win32') p = p.replace(/^\/tmp(?=\/|$)/, () => os.tmpdir()).replace(/^\/([a-z])(?=\/|$)/i, '$1:');
    p = p.replace(/^~(?=[\\/]|$)/, () => os.homedir()).replace(/[\\/]?\*+[^\\/]*$/, x => /^[\\/]/.test(x) ? '/' : '') || '.'; if (/^[a-z]:$/i.test(p)) p += '/';
    return path.isAbsolute(p) ? path.resolve(p) : cwd === null ? null : path.resolve(cwd, p);
  };
  // the words after a command that are not flags, and the target of a move
  const argsOf = (w, mv) => { const args = []; let to = null; for (let i = 1; i < w.length; i++) { const x = w[i]; if (TAKES.test(x)) i++; else if (NAMED.test(x)) { if (/dest/i.test(x)) to = w[++i]; else if (w[i + 1] !== undefined) args.push(w[++i]) } else if (mv && /^(-t|--target-directory)$/.test(x)) to = w[++i]; else if (/^[\d&]?>|^</.test(x)) { if (/[<>]$/.test(x)) i++ } else if (!/^-/.test(x) && !(process.platform === 'win32' && /^\/{1,2}[a-z]$/i.test(x))) args.push(x) } return { args, to } };
  // what is in a folder ends in /*, and in /** when its subfolders come too: that mark stays on through pipes, loops and variables
  const under = (list, all = false) => list.map(v => v === null ? v : /[*]/.test(v) ? all ? v.replace(/[\\/]?[^\\/]*$/, '') + '/**' : v : v.replace(/[\\/]$/, '') + (all ? '/**' : '/*'));
  const found = w => under(roots(w).flatMap(values), !w.some((x, i) => x === '-maxdepth' && /^[01]$/.test(w[i + 1]))), isDeep = w => { const e = w.indexOf('--'); return (e < 0 ? w : w.slice(0, e)).slice(1).flatMap(values).some(x => x !== null && (ps ? DEEP_PS : DEEP).test(x)) };
  const roots = w => { let i = 1; while (/^-[HLPO]/.test(w[i] || '')) i++; const r = []; while (i < w.length && !/^[-(!]/.test(w[i])) r.push(w[i++]); return r.length ? r : ['.'] };

  // one command; pipe: the places handed to it through a pipe, or null. Gives back what it would hand on
  function one(w, pipe) {
    for (;;) { // the words before the command itself
      if (!w.length) return pipe || []; const a = /^(\w+)=([\s\S]*)$/.exec(w[0]);
      if (a && !ps) { vars.set(a[1], values(a[2])); w = w.slice(1) }
      else if (LEAD.test(w[0])) { const s = /^(sudo|env|nice|command|exec|export|local|declare|readonly)$/.test(w[0]); w = w.slice(1); while (s && /^-/.test(w[0] || '')) w = w.slice(/^-[ugn]$/.test(w[0]) && w.length > 2 && !DELETES.test(w[1]) ? 2 : 1) }
      else if (w[0] === 'timeout') { w = w.slice(1); while (/^(-|\d)/.test(w[0] || '')) w = w.slice(1) }
      else break;
    }
    const set = ps && /^\$(\w+)(=?)([\s\S]*)$/.exec(w[0]); // $x = ..., $f in ...
    if (set && (set[2] || w[1] === '=' || /^in$/i.test(w[1] || ''))) { const rest = set[2] ? [set[3], ...w.slice(1)].filter(Boolean) : w.slice(2); vars.set(set[1].toLowerCase(), rest.length ? told(rest) : [null]); return [] }
    const v = w[0].replace(/^.*[\\/]/, '').replace(/\.(exe|cmd)$/i, '');
    if (v === 'for' && !ps) { const i = w.indexOf('in'); if (w[1]) vars.set(w[1], i > 0 ? w.slice(i + 1).flatMap(values) : [null]); return [] }
    if (v === 'read') { for (const n of w.slice(1).filter(x => /^\w+$/.test(x))) vars.set(n, pipe || [null]); return pipe || [] }
    if (/^(cd|pushd|push-location|set-location|sl|chdir)$/i.test(v)) { const t = w.slice(1).filter((x, i, l) => !(/^\/d$/i.test(x) && l.length > 1) && !/^-./.test(x))[0]; dirs.push(cwd); if (t === '-') cwd = dirs.at(-2) ?? null; else { const d = t === undefined ? [os.homedir()] : values(t); cwd = d.length === 1 ? place(d[0]) : null } return [] }
    if (/^(popd|pop-location)$/i.test(v)) { cwd = dirs.pop() ?? null; return [] }
    if (SHELL.test(v)) { const i = w.findIndex((x, k) => k && /^-[a-z]*c$/.test(x)); if (i > 0 && w[i + 1] !== undefined) inner(plain(w[i + 1]), { vars: new Map(vars), ps: false }); return [null] }
    if (PWSH.test(v)) { const i = w.findIndex((x, k) => k && /^-c(ommand)?$/i.test(x)); inner(plain((i > 0 ? w.slice(i + 1) : w.slice(1).filter(x => !/^-/.test(x))).join(' ')), { vars: new Map([...vars].map(([k, x]) => [k.toLowerCase(), x])), ps: true }); return [null] }
    if (/^cmd$/i.test(v)) { const i = w.findIndex((x, k) => k && /^\/{1,2}c$/i.test(x)); if (i > 0) inner(plain(w.slice(i + 1).join(' ')), { vars: new Map(vars) }); return [null] }
    if (/^(eval|iex|invoke-expression)$/i.test(v)) return inner(plain(w.slice(1).join(' ')));
    if (v === 'xargs') {
      let i = 1, mark = null; for (; i < w.length && /^-/.test(w[i]); i++) { const x = w[i]; if (/^-I./.test(x)) mark = x.slice(2); else if (x === '-I') mark = w[++i]; else if (x === '-i') mark = '{}'; else if (/^-[nPLsdEa]$/.test(x)) i++ }
      if (i < w.length) handed(w.slice(i), mark, pipe || [null]); return [null];
    }
    if (v === 'find') {
      const r = found(w); if (w.includes('-delete')) put('delete', r, null, ['find']);
      for (let i = 0; i < w.length; i++) if (/^-(exec|execdir|ok|okdir)$/.test(w[i])) { let e = i + 1; while (e < w.length && w[e] !== ';' && w[e] !== '+') e++; if (e > i + 1) handed(w.slice(i + 1, e), '{}', r); i = e }
      return r;
    }
    const del = DELETES.test(v), mv = MOVES.test(v);
    if (del || mv) {
      const { args, to: named } = argsOf(w, mv); let to = named; if (mv && to === null && args.length > (ps && pipe ? 0 : 1)) to = args.pop();
      const from = args.flatMap(values); if (!args.length && pipe) from.push(...pipe); put(del ? 'delete' : 'move', from, to === null ? null : values(to), args, del && isDeep(w)); return [];
    }
    if (pipe && /^(foreach-object|foreach|%|where-object|where|\?)$/i.test(v)) { vars.set('_', pipe); vars.set('psitem', pipe); return pipe }
    if (pipe && (FILTER.test(v) || /^\.\w+$/.test(w[0]))) return pipe;
    return told(w);
  }
  // what a command prints, as places
  function told(w) {
    const v = w[0].replace(/^.*[\\/]/, '').replace(/\.exe$/i, '');
    if (v === 'find') return found(w); if (v === 'git') return [cwd === null ? null : './*']; if (/^(pwd|get-location|gl)$/i.test(v)) return [cwd];
    if (v === 'mktemp') return [path.join(os.tmpdir(), '*')]; if (/^(seq|date|basename|wc)$/.test(v)) return ['0'];
    if (/^(grep|egrep|rg)$/.test(v)) { const a = argsOf(w).args.slice(1); return under(a.length ? a.flatMap(values) : ['.']) }
    if (/^join-path$/i.test(v)) { const [a, b] = argsOf(w).args; return a === undefined ? [null] : values(a).map(x => x === null ? null : path.join(x, b === undefined ? '*' : values(b)[0] ?? '*')) }
    if (LISTS.test(v)) { const a = argsOf(w).args.flatMap(values), l = /^(ls|dir|get-childitem|gci)$/i.test(v); const all = l && (ps ? isDeep(w) : w.some(x => /^(-\w*R\w*|--recursive|\/{1,2}s)$/.test(x))); // ls -r only turns the order round
      return a.length ? l ? under(a, all) : a : [all ? './**' : './*'] }
    if (ps && /^[$\u0001.~\\/]|[\\/.*]|^[a-z]:/i.test(w[0])) return w.flatMap(values); // a path or a variable standing by itself
    return [null];
  }
  // a command given places by find -exec or xargs: at its mark, or after its own words
  function handed(w, mark, list) {
    const name = '\u0003', put = mark && w.some(x => x.includes(mark)); vars.set(name, list); subs.push({ text: '', list: true }); const k = subs.length - 1; seen.set(k, list); const m = `\u0001${k}\u0001`;
    one(put ? w.map(x => x.split(mark).join(m)) : [...w, m], null);
  }
  // a text handed to another shell: what is known of its $( ) and variables was already written in it
  const plain = t => t.replace(/\u0001(\d+)\u0001/g, (_, i) => `$(${subs[i].text})`);
  function put(verb, from, to, words, deep = false) {
    const f = from.map(place), t = to === null ? [] : to.map(place), unknown = f.includes(null) || t.includes(null) ? [words.map(x => plain(x)).join(' ').replace(/\$\(\)/g, '').trim() || 'names handed to it by another command'] : [];
    if (f.length || unknown.length) out.push({ verb, from: [...new Set(f.filter(x => x !== null))], to: t.find(x => x !== null) ?? null, unknown, deep: verb === 'delete' && (deep || from.some(x => /\*\*$/.test(x || ''))) });
  }

  const dirs = [], held = [], blocks = []; let up = [], last = '';
  for (const { sep, words } of read(text, ps, subs)) {
    if (sep === '(') held.push(cwd); else if (sep === ')' && held.length) cwd = held.pop();
    // a Where-Object { } only picks from what it was handed
    if (sep === '{') blocks.push(/^(where-object|where|\?)$/i.test(last) ? up : null); else if (sep === '}' && blocks.length) up = blocks.pop() ?? up;
    if (!words.length) continue;
    if (sep === ')' && /^\.\w+$/.test(words[0])) continue; // (Get-ChildItem x).FullName
    for (const w of words) for (const m of w.matchAll(/\u0001(\d+)\u0001/g)) subValue(+m[1]); // a delete inside $( ) runs whatever the command around it is
    last = words[0]; up = one(words, sep === '|' ? up : null);
  }
  for (const b of fed) inner(b);
  return up;
}
