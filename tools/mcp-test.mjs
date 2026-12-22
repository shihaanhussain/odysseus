// node tools/mcp-test.mjs : starts plugin/mcp/server.mjs, speaks MCP to it over stdio and checks the tools it lists and one call
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), server = path.join(root, 'plugin/mcp/server.mjs');
if (!fs.existsSync(path.join(root, 'plugin/mcp/node_modules/@modelcontextprotocol/sdk'))) {
  console.log('skipped: the MCP server is optional and its SDK is not installed (npm install in plugin/mcp to test it)');
  process.exit(0);
}
const WANT = ['find_style', 'wake', 'project_status', 'agents_go', 'brain_recall', 'brain_note', 'check_film'];
const p = spawn(process.execPath, [server], { cwd: root, stdio: ['pipe', 'pipe', 'pipe'] });
let buf = '', err = '', bad = 0;
const replies = new Map(), waiting = new Map();
p.stderr.on('data', d => err += d);
p.stdout.on('data', d => {
  buf += d;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
    if (!line) continue;
    const m = JSON.parse(line);
    if (m.id !== undefined) { replies.set(m.id, m); waiting.get(m.id)?.(m); }
  }
});
const send = (msg) => p.stdin.write(JSON.stringify(msg) + '\n');
const ask = (id, method, params) => new Promise((ok, no) => {
  const t = setTimeout(() => no(new Error(`no answer to ${method} in time${err ? '\n' + err : ''}`)), 60000);
  waiting.set(id, m => { clearTimeout(t); ok(m) }); send({ jsonrpc: '2.0', id, method, params });
});
const check = (name, ok, more = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : more) };
try {
  const init = await ask(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'mcp-test', version: '0' } });
  check('initialize answers with the server name', init.result?.serverInfo?.name === 'odysseus', JSON.stringify(init).slice(0, 300));
  send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  const list = await ask(2, 'tools/list', {});
  const names = (list.result?.tools || []).map(t => t.name);
  check('tools/list names the six tools', WANT.every(w => names.includes(w)) && names.length === WANT.length, names.join(', '));
  check('every description says reads only or changes files', (list.result?.tools || []).every(t => /reads only|changes/.test(t.description)));
  const call = await ask(3, 'tools/call', { name: 'find_style', arguments: { words: 'warli' } });
  const text = call.result?.content?.[0]?.text || '';
  check('find_style warli finds the style', !call.result?.isError && /warli/i.test(text), text.slice(0, 300));
} catch (e) { bad++; console.log('FAIL', e.message) }
p.kill();
console.log(bad ? `${bad} problem(s)` : 'MCP server: all good');
process.exit(bad ? 1 : 0);
