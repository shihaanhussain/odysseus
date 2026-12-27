// Process helpers. Always argument arrays, never shell strings (paths may contain spaces).
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, constants } from 'node:fs/promises';
import { delimiter, join } from 'node:path';

export function run(cmd, args = [], { timeoutMs = 120000, cwd, env } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, env: env ? { ...process.env, ...env } : process.env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.stdout.setEncoding('utf8'); // a character split across two chunks must survive
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(e.code === 'ENOENT' ? Object.assign(new Error(`required tool not found: ${cmd}`), { code: 'ENOENT' }) : e);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? -1, stdout, stderr });
    });
  });
}

// Looks the name up on PATH. Never executes it: GUI tools (Blender) would open a window.
export async function hasBinary(name) {
  const dirs = (process.env.PATH || '').split(delimiter).filter(Boolean);
  const exts = process.platform === 'win32' ? ['', '.exe', '.cmd', '.bat'] : [''];
  for (const dir of dirs) {
    for (const ext of exts) {
      try {
        await access(join(dir, name + ext), constants.X_OK);
        return true;
      } catch { /* keep looking */ }
    }
  }
  return false;
}

export async function ffprobeJson(file) {
  const r = await run('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', file]);
  if (r.code !== 0) throw new Error(`ffprobe could not read ${file}: ${r.stderr.trim()}`);
  return JSON.parse(r.stdout);
}

// First available H.264 encoder (system ffmpeg builds differ: libx264 is often absent).
export async function h264Encoder() {
  const r = await run('ffmpeg', ['-hide_banner', '-encoders']);
  for (const name of ['libx264', 'libopenh264', 'h264_nvenc', 'h264_vaapi']) {
    if (new RegExp(`\\s${name}\\s`).test(r.stdout)) return name;
  }
  throw new Error('no H.264 encoder available in this ffmpeg build');
}

// Content hash, streamed: ties a report to the exact file it was made on.
export async function hashFile(file) {
  const h = createHash('sha256');
  for await (const chunk of createReadStream(file)) h.update(chunk);
  return h.digest('hex');
}
