#!/usr/bin/env node
// Hand the cut to an editor app with every shot in place, so a code or Blender film can be finished by hand without rendering
// it all again. Three formats:
//   edl     edit/cut.edl     CMX 3600: DaVinci Resolve, Premiere Pro and most editors (the default)
//   fcpxml  edit/cut.fcpxml  FCPXML 1.10: Final Cut Pro (File > Import > XML) and DaVinci Resolve (File > Import > Timeline)
//   otio    edit/cut.otio    OpenTimelineIO: Resolve, Kdenlive, Premiere (with the OTIO plugin) and anything otio converts to
//   mlt     edit/cut.mlt     MLT XML: opens in Shotcut as an editable timeline (shots on V1, the mix on A1); Kdenlive takes the otio
//   all     all three
//   opencut edit/opencut/    OpenCut (opencut.app, MIT), which opens no timeline file: the shots copied in as 01_shot01.mp4 and so on, the
//                            mix, and cut.txt with each start time, so the maker drops them on the timeline in name order
//   node scripts/handoff.mjs <project> [--format edl|fcpxml|otio|mlt|all|opencut] [--from make] [--fps 24] [--sound sound/mix.wav] [--secs 4]
//     with an edit list (edit/edit.json) it hands over the LOCKED CUT: every piece from its own in point to its out point, in order,
//     and the sound apart (sound/voice*, music*, sfx* each on a track; the mix is there too, switched off). project.mjs done edit
//     writes edit/cut.otio by itself. Without an edit list, or with --from, it
//     takes the shots in <project>/<from> in name order (shot01_v02.mp4: the newest version of each shot); --fps takes 23.976,
//     29.97 and 59.94 as the exact NTSC rates; a shot ffprobe cannot read counts as --secs long (4 s) and is named in the output
//     --from talk hands over the talking cut the maker approved in Studio (talkcut.mjs): each part of each take in place, at its own
//     start in the full take, so every edge can still be opened in the editor; the joined sound lies under them
//   node scripts/handoff.mjs <project> --back [file.otio] [--cut-only]
//     the cut as someone changed it in their editor, exported as OpenTimelineIO, read back into edit/edit.json (with no name: every new
//     file in edit/back/). Untouched pieces keep their exact times and shot numbers; every trim, move, new and missing shot is named, and the
//     old list is kept in edit/old/. Refused, with nothing changed: black gaps, changed speed, media that is not here. Dissolves and
//     titles are refused too unless --cut-only takes the cut and names what stays in the editor. Changed sound (another file, off, moved, trimmed, gone) is named, never taken over.
//     The edit stage waits (project.mjs) while a file in edit/back/ is unread; --ignore <file> --because "why" puts one aside.
//   node scripts/handoff.mjs test
// In the editor: import the shot files and the sound first, then the EDL (Resolve: File > Import > Timeline; Premiere: File > Import).
// FCPXML and OTIO point at the files themselves (file:// links), so the editor finds them without a relink while they stay put.
// shortcut: one picture track, cuts only
// Built from: denyakortunov/family-travel-editor (MIT, the FCPXML handoff to Final Cut), zenstory-ai/video-recap-skills (MIT,
// an editable draft for CapCut/JianYing; not built, because CapCut's draft format is private and changes with each release),
// Orkas-AI/Orkas-VideoStudio (MIT, a hand tweak after the agent's cut), OpenCut-app/OpenCut (MIT, the media-folder handoff).
// Ideas only, our own code.
import './oops.js'; // plain-English errors
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const tc = (f, fps) => [f / fps / 3600, f / fps / 60 % 60, f / fps % 60, f % fps].map(x => String(Math.floor(x)).padStart(2, '0')).join(':');
// the newest version of each shot, in order: shot03_v01 and shot03_v04 give shot03_v04
export const latest = files => { const by = {}; for (const f of files.sort()) { const k = f.replace(/_v\d+(?=\.\w+$)/i, ''); by[k] = f; } return Object.keys(by).sort().map(k => by[k]); };
export function edl(title, clips, fps, sound) {
  const L = [`TITLE: ${title}`, 'FCM: NON-DROP FRAME', ''];
  let rec = 0;
  clips.forEach(({ name, frames, start = 0 }, i) => {
    L.push(`${String(i + 1).padStart(3, '0')}  AX       V     C        ${tc(start, fps)} ${tc(start + frames, fps)} ${tc(rec, fps)} ${tc(rec + frames, fps)}`, `* FROM CLIP NAME: ${name}`, '');
    rec += frames;
  });
  if (sound) L.push(`${String(clips.length + 1).padStart(3, '0')}  AX       A     C        ${tc(0, fps)} ${tc(rec, fps)} ${tc(0, fps)} ${tc(rec, fps)}`, `* FROM CLIP NAME: ${sound}`, '');
  return L.join('\n');
}

// a frame rate as an exact fraction: 24 -> 24/1, 23.976 -> 24000/1001, "30000/1001" stays
export function rate(v) {
  const s = String(v).trim(), m = /^(\d+)\/(\d+)$/.exec(s);
  if (m) return { num: +m[1], den: +m[2] };
  const n = +s; if (!(n > 0)) return null;
  for (const b of [24, 30, 48, 60, 120]) if (Math.abs(n - b * 1000 / 1001) < 0.01) return { num: b * 1000, den: 1001 };
  if (Number.isInteger(n)) return { num: n, den: 1 };
  return { num: Math.round(n * 1000), den: 1000 };
}
const gcd = (a, b) => b ? gcd(b, a % b) : a;
// n frames as an FCPXML time: 48 frames at 24 -> "2s", 47 -> "47/24s", 48 at 23.976 -> "48048/24000s"
export const ftime = (n, r) => { if (!n) return '0s'; if (r.den === 1) { const g = gcd(n, r.num); return r.num / g === 1 ? `${n / g}s` : `${n / g}/${r.num / g}s`; } return `${n * r.den}/${r.num}s`; };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const url = f => pathToFileURL(path.resolve(f)).href;

// clips: [{ name, file, frames, width, height, start, media }]: start = the in point, media = the whole file, both in frames
// sound: { name, file, track, off, frames }, a list of them, or null
export function fcpxml(title, clips, r, sound) {
  const fmts = [], fmtId = c => { const k = `${c.width || 1920}x${c.height || 1080}`; let i = fmts.indexOf(k); if (i < 0) { fmts.push(k); i = fmts.length - 1; } return 'f' + (i + 1); };
  const ids = clips.map(fmtId), total = clips.reduce((a, c) => a + c.frames, 0), fd = ftime(1, r), sounds = [].concat(sound || []), uses = [...new Set(clips.map(c => c.file))], asset = c => uses.indexOf(c.file) + 1;
  const L = ['<?xml version="1.0" encoding="UTF-8"?>', '<!DOCTYPE fcpxml>', '<fcpxml version="1.10">', '  <resources>'];
  fmts.forEach((k, i) => { const [w, h] = k.split('x'); L.push(`    <format id="f${i + 1}" frameDuration="${fd}" width="${w}" height="${h}" colorSpace="1-1-1 (Rec. 709)"/>`); });
  uses.forEach((u, n) => { const i = clips.findIndex(c => c.file === u), c = clips[i], most = Math.max(...clips.filter(x => x.file === u).map(x => x.media || (x.start || 0) + x.frames)); L.push(`    <asset id="a${n + 1}" name="${esc(path.parse(c.name).name)}" start="0s" duration="${ftime(most, r)}" hasVideo="1" format="${ids[i]}" hasAudio="0">`, `      <media-rep kind="original-media" src="${esc(url(c.file))}"/>`, '    </asset>'); });
  sounds.forEach((q, n) => L.push(`    <asset id="s${n + 1}" name="${esc(path.parse(q.name).name)}" start="0s" duration="${ftime(q.frames || total, r)}" hasAudio="1" audioSources="1" audioChannels="2" audioRate="48000">`, `      <media-rep kind="original-media" src="${esc(url(q.file))}"/>`, '    </asset>'));
  L.push('  </resources>', '  <library>', `    <event name="${esc(title)}">`, `      <project name="${esc(title)}">`, `        <sequence format="${ids[0]}" duration="${ftime(total, r)}" tcStart="0s" tcFormat="NDF" audioLayout="stereo" audioRate="48k">`, '          <spine>');
  let off = 0;
  clips.forEach((c, i) => {
    const open = `            <asset-clip ref="a${asset(c)}" name="${esc(path.parse(c.name).name)}" offset="${ftime(off, r)}" start="${ftime(c.start || 0, r)}" duration="${ftime(c.frames, r)}" format="${ids[i]}" tcFormat="NDF"`;
    // a clip hung under another counts its offset in that clip's own time, so it starts at the first piece's in point
    if (i === 0 && sounds.length) L.push(open + '>', ...sounds.map((q, n) => `              <asset-clip ref="s${n + 1}" lane="-${n + 1}" name="${esc(path.parse(q.name).name)}" offset="${ftime(c.start || 0, r)}" start="0s" duration="${ftime(Math.min(q.frames || total, total), r)}"${q.off ? ' enabled="0"' : ''} audioRole="${q.track === 'music' ? 'music' : /^(sfx|effects|foley|ambience|room)/.test(q.track || '') ? 'effects' : 'dialogue'}"/>`), '            </asset-clip>');
    else L.push(open + '/>');
    off += c.frames;
  });
  L.push('          </spine>', '        </sequence>', '      </project>', '    </event>', '  </library>', '</fcpxml>', '');
  return L.join('\n');
}

// MLT XML for Shotcut: one producer per file, the shots end to end on a video playlist, the mix on a sound playlist under them
const xq = v => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function mlt(title, clips, r, sound) {
  const w = clips.find(c => c.width)?.width || 1920, h = clips.find(c => c.height)?.height || 1080, total = clips.reduce((a, c) => a + c.frames, 0);
  const prod = (id, file, frames) => `  <producer id="${id}" in="0" out="${Math.max(0, frames - 1)}">\n    <property name="resource">${xq(path.resolve(file))}</property>\n    <property name="length">${frames}</property>\n  </producer>`;
  const P = clips.map((c, i) => prod('shot' + i, c.file, c.media || (c.start || 0) + c.frames));
  if (sound) P.push(prod('mix', sound.file, total));
  return `<?xml version="1.0" encoding="utf-8"?>
<mlt LC_NUMERIC="C" version="7.0.0" title="${xq(title)}">
  <profile description="${w}x${h}" width="${w}" height="${h}" progressive="1" sample_aspect_num="1" sample_aspect_den="1" display_aspect_num="${w}" display_aspect_den="${h}" frame_rate_num="${r.num}" frame_rate_den="${r.den}" colorspace="709"/>
${P.join('\n')}
  <playlist id="playlist0">
    <property name="shotcut:name">V1</property>
${clips.map((c, i) => `    <entry producer="shot${i}" in="${c.start || 0}" out="${Math.max(0, (c.start || 0) + c.frames - 1)}"/>`).join('\n')}
  </playlist>
  <playlist id="playlist1">
    <property name="shotcut:name">A1</property>
    <property name="shotcut:audio">1</property>
${sound ? `    <entry producer="mix" in="0" out="${Math.max(0, total - 1)}"/>` : `    <blank length="${total}"/>`}
  </playlist>
  <tractor id="tractor0" title="${xq(title)}" in="0" out="${Math.max(0, total - 1)}">
    <property name="shotcut">1</property>
    <track producer="playlist0"/>
    <track producer="playlist1" hide="video"/>
  </tractor>
</mlt>
`;
}
// OpenCut: a numbered media folder and a cut sheet (start time, length, file) in timeline order
export function cutsheet(title, clips, fps, sound) {
  let at = 0; const pad = String(clips.length).length < 2 ? 2 : String(clips.length).length;
  const rows = clips.map((c, i) => { const n = String(i + 1).padStart(pad, '0') + '_' + c.name, line = `${tc(at, Math.round(fps))}  ${(c.frames / fps).toFixed(2).padStart(7)} s  ${n}${c.media ? `, from ${((c.start || 0) / fps).toFixed(2)} s in` : ''}`; at += c.frames; return { n, line }; });
  return { names: rows.map(r => r.n), text: `${title}: drop these on the OpenCut timeline in this order, end to end${sound ? ', and ' + sound.name + ' on a sound track at 00:00:00:00' : ''}\n` + rows.map(r => r.line).join('\n') + `\nTotal ${(at / fps).toFixed(2)} s at ${+fps.toFixed(3)} fps\n` };
}
export function otio(title, clips, r, sound) {
  const fps = r.num / r.den, RT = v => ({ OTIO_SCHEMA: 'RationalTime.1', rate: fps, value: v }), TR = (s, d) => ({ OTIO_SCHEMA: 'TimeRange.1', start_time: RT(s), duration: RT(d) });
  const clip = (name, file, frames, start = 0, media = frames, metadata = {}) => ({ OTIO_SCHEMA: 'Clip.2', name, source_range: TR(start, frames), effects: [], markers: [], enabled: true, metadata, media_references: { DEFAULT_MEDIA: { OTIO_SCHEMA: 'ExternalReference.1', name, target_url: url(file), available_range: TR(0, media), available_image_bounds: null, metadata: {} } }, active_media_reference_key: 'DEFAULT_MEDIA' });
  const track = (name, kind, children, enabled = true) => ({ OTIO_SCHEMA: 'Track.1', name, kind, children, source_range: null, effects: [], markers: [], enabled, metadata: {} });
  const total = clips.reduce((a, c) => a + c.frames, 0), tracks = [track('V1', 'Video', clips.map(c => clip(c.name, c.file, c.frames, c.start || 0, c.media || c.frames, c.piece === undefined ? {} : { odysseus: { piece: c.piece } })))];
  for (const q of [].concat(sound || [])) tracks.push(track(q.track || 'A1', 'Audio', [clip(q.name, q.file, Math.min(q.frames || total, total), 0, q.frames || total)], !q.off));
  return JSON.stringify({ OTIO_SCHEMA: 'Timeline.1', name: title, global_start_time: RT(0), metadata: {}, tracks: { OTIO_SCHEMA: 'Stack.1', name: 'tracks', children: tracks, source_range: null, effects: [], markers: [], enabled: true, metadata: {} } }, null, 2) + '\n';
}

// ---- an edited timeline read back
const secsOf = t => t && typeof t.value === 'number' && t.rate > 0 ? t.value / t.rate : null;
const baseOf = u => { let x = String(u || ''); try { x = decodeURIComponent(x); } catch { } return x.split(/[\\/]/).pop(); };
// the picture track as [{ name, url, a, b, piece }] in seconds of each file, what cannot be taken (stop), and what stays behind (left)
export function readOtio(t) {
  const stop = [], left = [], clips = [], sound = [], at = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;
  if (!t || !/^Timeline\./.test(t.OTIO_SCHEMA || '') || !t.tracks || !Array.isArray(t.tracks.children)) return { stop: ['this is not an OpenTimelineIO timeline'], left, clips, sound, rate: 0 };
  const on = x => x && x.enabled !== false, video = t.tracks.children.filter(k => /^Track\./.test(k.OTIO_SCHEMA || '') && k.kind === 'Video' && on(k)), used = video.filter(k => (k.children || []).some(c => on(c) && !/^(Gap|Transition)\./.test(c.OTIO_SCHEMA || '')));
  if (!used.length) stop.push('there is no picture on the timeline');
  for (const k of used.slice(1)) left.push(`a second picture track (${k.name || 'no name'}: ${k.children.filter(c => on(c) && !/^(Gap|Transition)\./.test(c.OTIO_SCHEMA || '')).map(c => c.name || 'no name').join(', ')})`);
  let rec = 0, rate = 0; const kids = used.length ? used[0].children : [], lastPicture = kids.reduce((a, c, i) => on(c) && !/^(Gap|Transition)\./.test(c.OTIO_SCHEMA || '') ? i : a, -1);
  kids.forEach((c, i) => {
    const kind = String(c.OTIO_SCHEMA || '').split('.')[0], ref = (c.media_references || {})[c.active_media_reference_key || 'DEFAULT_MEDIA'] || c.media_reference || {}, av = ref.available_range, sr = c.source_range || av || {}, start = secsOf(sr.start_time), dur = secsOf(sr.duration);
    if (kind === 'Transition') { left.push(`a transition at ${at(rec)} (${c.transition_type || c.name || 'dissolve'})`); return; }
    if (kind === 'Gap' || !on(c)) { if (i < lastPicture && dur > 0) stop.push(`${dur.toFixed(2)} s of black at ${at(rec)}${on(c) ? '' : ` ("${c.name}" is switched off)`}: close the gap in the editor`); rec += dur || 0; return; }
    if (kind !== 'Clip') { stop.push(`a ${kind.toLowerCase() || 'part without a kind'} at ${at(rec)} ("${c.name || 'no name'}"): flatten it into plain clips first`); return; }
    if (start === null || !(dur > 0)) { stop.push(`"${c.name || 'a clip'}" at ${at(rec)} has no in and out point`); return; }
    for (const e of c.effects || []) { const n = String(e.OTIO_SCHEMA || ''); if (/TimeWarp|FreezeFrame/.test(n) ? !(/^LinearTimeWarp/.test(n) && +e.time_scalar === 1) : false) stop.push(`"${c.name}" at ${at(rec)} has a changed speed: an edit list holds normal speed only, so render that shot at its new speed and use the file`); else if (!/TimeWarp/.test(n)) left.push(`the effect "${e.effect_name || e.name || n}" on "${c.name}"`); }
    const off = av ? secsOf(av.start_time) || 0 : 0, a = start - off, end = av ? secsOf(av.duration) : null, r = sr.start_time.rate; rate ||= r;
    if (a < -0.5 / r) stop.push(`"${c.name}" at ${at(rec)} starts before its file does`);
    else if (end !== null && a + dur > end + 1.01 / r) stop.push(`"${c.name}" at ${at(rec)} runs ${(a + dur - end).toFixed(2)} s past the end of its file`);
    else clips.push({ name: c.name || '', url: ref.target_url || '', a: Math.max(0, a), b: a + dur, rate: r, at: rec, piece: c.metadata && c.metadata.odysseus ? c.metadata.odysseus.piece : undefined });
    rec += dur;
  });
  // the sound, every clip apart: its file, on or off, where it starts, its in point and length
  for (const k of t.tracks.children) if (k.kind === 'Audio') { let s = 0; for (const c of k.children || []) {
    const kind = String(c.OTIO_SCHEMA || '').split('.')[0]; if (kind === 'Transition') { left.push(`the effect "${c.transition_type || c.name || 'fade'}" on the sound at ${at(s)}`); continue; }
    const ref = (c.media_references || {})[c.active_media_reference_key || 'DEFAULT_MEDIA'] || c.media_reference || {}, av = ref.available_range, sr = c.source_range || av || {}, d = secsOf(sr.duration) || 0;
    if (kind !== 'Gap') { const fx = [...(k.effects || []), ...(c.effects || [])], warp = e => /TimeWarp|FreezeFrame/.test(e.OTIO_SCHEMA || '');
      for (const e of fx) if (!warp(e)) left.push(`the effect "${e.effect_name || e.name || e.OTIO_SCHEMA}" on "${c.name}"`);
      sound.push({ on: on(k) && on(c), name: baseOf(ref.target_url) || c.name || 'a sound with no name', url: ref.target_url || '', at: s, a: (secsOf(sr.start_time) || 0) - (av ? secsOf(av.start_time) || 0 : 0), len: d, warp: fx.some(e => warp(e) && !(/^Linear/.test(e.OTIO_SCHEMA) && +e.time_scalar === 1)), rate: (sr.duration || {}).rate || 0 }); }
    s += d; } }
  return { stop, left, clips, sound, rate };
}
// the new pieces against the old ones: what stayed exactly, was trimmed, moved, added or taken out
export function merge(old, got, fps) {
  const half = 0.51 / fps, taken = new Set(), L = [], shot = (p, i) => p.shot !== undefined ? 'shot ' + p.shot : 'piece ' + (i + 1), n3 = x => +x.toFixed(3);
  const pieces = got.map(g => {
    let i = Number.isInteger(g.piece) && old[g.piece] && old[g.piece].src === g.src && !taken.has(g.piece) ? g.piece : -1;
    // an editor that dropped our note: the unused piece of the same file that shares the most time with it
    if (i < 0) { let best = 0; old.forEach((p, k) => { const o = Math.min(p.b, g.b) - Math.max(p.a, g.a); if (p.src === g.src && !taken.has(k) && o > best) { best = o; i = k; } }); }
    if (i < 0) return { p: { src: g.src, a: n3(g.a), b: n3(g.b) }, i };
    taken.add(i); const p = old[i], a = Math.abs(g.a - p.a) <= half ? p.a : n3(g.a), b = Math.abs(g.b - p.b) <= half ? p.b : n3(g.b), kept = a === p.a && b === p.b, { planned, ...rest } = p;
    if (!kept) L.push(`${shot(p, i)} (${p.src}): was ${p.a} to ${p.b} s, now ${a} to ${b} s`);
    return { p: { ...(kept ? p : rest), a, b }, i };
  });
  // moved: the pieces outside the longest run that kept its order, so one shot carried forward is one move, not three
  const idx = pieces.map((x, k) => [x.i, k]).filter(x => x[0] >= 0), best = idx.map(() => 1), prev = idx.map(() => -1); let end = -1;
  idx.forEach((x, k) => { for (let j = 0; j < k; j++) if (idx[j][0] < x[0] && best[j] + 1 > best[k]) { best[k] = best[j] + 1; prev[k] = j; } if (end < 0 || best[k] > best[end]) end = k; });
  const still = new Set(); for (let k = end; k >= 0; k = prev[k]) still.add(k);
  idx.forEach((x, k) => { if (!still.has(k)) L.push(`${shot(old[x[0]], x[0])} (${old[x[0]].src}): moved to place ${x[1] + 1}`); });
  pieces.forEach((x, k) => { if (x.i < 0) L.push(`new at place ${k + 1}: ${x.p.src}, ${x.p.a} to ${x.p.b} s`); });
  old.forEach((p, i) => { if (!taken.has(i)) L.push(`${shot(p, i)} (${p.src}): taken out`); });
  return { pieces: pieces.map(x => x.p), changes: L };
}
// the returned sound against the sound handed over: what differs, one line each. other(a, b): the same name, but another file
export function heard(was, now, other = () => false) {
  const L = [], pool = [...now], at = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`, near = (x, y, k) => Math.abs(x[k] - y[k]) <= 1.01 / (Math.min(x.rate || 24, y.rate || 24)); // a frame of rounding is no change
  const named = (x, y) => x.name.toLowerCase() === y.name.toLowerCase(), diff = (x, y) => [...(other(x, y) ? ['another file with the same name'] : []), ...(x.on !== y.on ? ['switched ' + (y.on ? 'on' : 'off')] : []), ...(near(x, y, 'at') ? [] : [`starts at ${at(y.at)}, was ${at(x.at)}`]), ...(near(x, y, 'a') ? [] : [`plays from ${y.a.toFixed(2)} s of the file, was ${x.a.toFixed(2)} s`]), ...(near(x, y, 'len') ? [] : [`${y.len.toFixed(2)} s long, was ${x.len.toFixed(2)} s`]), ...(y.warp && !x.warp ? ['its speed was changed'] : [])];
  const take = f => { const i = pool.findIndex(f); return i < 0 ? null : pool.splice(i, 1)[0]; }, rest = was.filter(x => !take(y => named(x, y) && !diff(x, y).length));
  for (const x of rest) { const y = take(y => named(x, y)); L.push(`${x.name}: ${y ? diff(x, y).join('; ') : `taken out${x.on ? '' : ' (it was switched off)'}`}`); }
  for (const y of pool) L.push(`${y.name}: new, at ${at(y.at)}, ${y.len.toFixed(2)} s long${y.on ? '' : ', switched off'}`);
  return L;
}
const hash = f => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0, 16);
// files in edit/back/ nobody has read or put aside
export function unread(d) {
  const dir = path.join(d, 'edit', 'back'); if (!fs.existsSync(dir)) return [];
  let seen = []; try { seen = JSON.parse(fs.readFileSync(path.join(d, 'project.json'), 'utf8')).handback || []; } catch { }
  return fs.readdirSync(dir).filter(f => !f.startsWith('.') && fs.statSync(path.join(dir, f)).isFile()).map(f => path.join(dir, f)).filter(f => !seen.some(x => x.hash === hash(f)));
}

if (process.argv[1] && ((a, b) => { try { return fs.realpathSync(path.resolve(a)) === fs.realpathSync(b) } catch { return path.resolve(a) === b } })(process.argv[1], fileURLToPath(import.meta.url))) {
  const argv = process.argv.slice(2), o = {}, pos = [];
  for (let i = 0; i < argv.length; i++) if (argv[i] === '--cut-only' || (argv[i] === '--back' && (argv[i + 1] === undefined || argv[i + 1].startsWith('--')))) o[argv[i].slice(2)] = true; else if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[++i]; else pos.push(argv[i]);
  const USE = 'node scripts/handoff.mjs <project folder> [--format edl|fcpxml|otio|all] [--from make] [--fps 24] [--sound sound/mix.wav] | <project folder> --back [file.otio] [--cut-only]';
  if (pos[0] === 'test') {
    const ok = (c, t) => { if (!c) { console.error('FAIL ' + t); process.exit(1); } };
    ok(tc(24 * 3661 + 5, 24) === '01:01:01:05', 'timecode');
    ok(latest(['shot02_v01.mp4', 'shot01_v02.mp4', 'shot01_v01.mp4']).join() === 'shot01_v02.mp4,shot02_v01.mp4', 'newest version of each shot');
    const e = edl('T', [{ name: 'a.mp4', frames: 48 }, { name: 'b.mp4', frames: 24 }], 24, 'mix.wav');
    ok(/002 {2}AX {7}V {5}C {8}00:00:00:00 00:00:01:00 00:00:02:00 00:00:03:00/.test(e) && /FROM CLIP NAME: mix\.wav/.test(e), 'events in order with the sound');
    ok(JSON.stringify(rate('23.976')) === '{"num":24000,"den":1001}' && rate(25).den === 1 && rate('x') === null, 'frame rates');
    ok(ftime(48, rate(24)) === '2s' && ftime(47, rate(24)) === '47/24s' && ftime(48, rate('23.976')) === '48048/24000s' && ftime(0, rate(24)) === '0s', 'FCPXML times');
    const cl = [{ name: 'a.mp4', file: 'a.mp4', frames: 48 }, { name: 'b.mp4', file: 'b.mp4', frames: 24 }];
    const x = fcpxml('T & U', cl, rate(24), { name: 'mix.wav', file: 'mix.wav' });
    ok(/offset="2s"/.test(x) && /<sequence [^>]*duration="3s"/.test(x) && /lane="-1"/.test(x) && /T &amp; U/.test(x), 'FCPXML spine');
    const t = JSON.parse(otio('T', cl, rate(24), null));
    ok(t.OTIO_SCHEMA === 'Timeline.1' && t.tracks.children[0].children[1].source_range.duration.value === 24, 'OTIO timeline');
    const m = mlt('A & B', cl, rate(24), { name: 'mix.wav', file: 'mix.wav' });
    ok(/frame_rate_num="24"/.test(m) && (m.match(/<entry producer="shot/g) || []).length === 2 && /<entry producer="mix" in="0" out="71"\/>/.test(m) && /A &amp; B/.test(m), 'MLT timeline');
    // a piece from inside a file, the media length kept, a stem beside the switched-off mix
    const cut = [{ name: 'a.mp4', file: 'a.mp4', frames: 48, start: 24, media: 240, piece: 0 }, { name: 'a.mp4', file: 'a.mp4', frames: 24, start: 100, media: 240, piece: 1 }], two = [{ name: 'voice.wav', file: 'voice.wav', track: 'voice' }, { name: 'mix.wav', file: 'mix.wav', track: 'mix', off: true }], oc = otio('T', cut, rate(24), two), fx = fcpxml('T', cut, rate(24), two);
    ok(/00:00:01:00 00:00:03:00 00:00:00:00/.test(edl('T', cut, 24)) && /in="24" out="71"/.test(mlt('T', cut, rate(24), null)) && (fx.match(/<asset id="a/g) || []).length === 1 && /lane="-2"[^>]*enabled="0"/.test(fx) && /lane="-1"[^>]*offset="1s"/.test(fx), 'in points and stems in every format');
    const old = [{ src: 'a', a: 1, b: 3, shot: 1, planned: true }, { src: 'a', a: 100 / 24, b: 124 / 24, shot: 2 }], R = readOtio(JSON.parse(oc)), same = merge(old, R.clips.map(c => ({ ...c, src: 'a' })), 24);
    ok(!R.stop.length && !R.left.length && !same.changes.length && JSON.stringify(same.pieces) === JSON.stringify(old), 'out and back: nothing changed');
    ok(R.sound.length === 2 && R.sound[1].on === false, 'the sound tracks are read');
    const three = ['x', 'y', 'z'].map((src, i) => ({ src, a: 0, b: 2, shot: i + 1 })), mv = merge(three, [three[2], three[0], three[1]].map(p => ({ src: p.src, a: p.a, b: p.b })), 24);
    ok(mv.changes.length === 1 && /shot 3 .*moved to place 1/.test(mv.changes[0]), 'one shot carried forward is one move');
    ok(merge([three[0]], [{ src: 'x', a: 0, b: 1 }, { src: 'x', a: 1, b: 2 }], 24).changes.join().match(/shot 1/g).length === 1, 'a split piece is one trim and one new piece');
    ok(/not an OpenTimelineIO/.test(readOtio({}).stop[0]) && /not an OpenTimelineIO/.test(readOtio(null).stop[0]), 'something else is refused');
    console.log('handoff self-test: ok'); process.exit(0);
  }
  const d = pos[0]; if (!d || !fs.existsSync(path.join(d, 'project.json')) && !(o.from === 'talk' && fs.existsSync(path.join(d, 'talk')))) { console.error(USE); process.exit(1); }
  const pf = path.join(d, 'project.json'), ej = path.join(d, 'edit', 'edit.json');
  const remember = (f, what) => { const q = JSON.parse(fs.readFileSync(pf, 'utf8')); q.handback = [...(q.handback || []), { file: path.basename(f), hash: hash(f), date: new Date().toISOString().slice(0, 10), what }]; fs.writeFileSync(pf, JSON.stringify(q, null, 2) + '\n'); };
  if (o.ignore) { if (!fs.existsSync(o.ignore)) { console.error('No file ' + o.ignore); process.exit(1); } if (!o.because) { console.error('Say why: --because "sent by mistake"'); process.exit(1); } remember(o.ignore, 'put aside: ' + o.because); console.log(`Put aside: ${path.basename(o.ignore)} (${o.because}).`); process.exit(0); }
  if (o.back) { process.exit(readBack(o.back === true ? unread(d) : [o.back])); }
  const format = (o.format || 'edl').toLowerCase(), want = format === 'all' ? ['edl', 'fcpxml', 'otio'] : [format];
  if (!want.every(f => ['edl', 'fcpxml', 'otio', 'mlt', 'opencut'].includes(f))) { console.error(`No format "${o.format}": use edl, fcpxml, otio, mlt, all or opencut (CapCut's draft format is private, so it is not offered)`); process.exit(1); }
  const talk = o.from === 'talk' ? await import('./talkcut-render.mjs').then(m => m.handover(d)).catch(e => { console.error(e.message); process.exit(1) }) : null; // refuses a cut the maker did not approve
  if (talk && want.includes('opencut')) { console.error('OpenCut takes whole files, and a talking cut is parts of long takes: make the film with talkcut.mjs render and drop that in'); process.exit(1); }
  if (talk && o.fps) { console.error('A talking cut keeps its own frame rate: leave --fps out'); process.exit(1); }
  const r = talk ? talk.rate : rate(o.fps || 24); if (!r) { console.error(`--fps ${o.fps} is not a frame rate: use 24, 25, 30, 23.976 or 30000/1001`); process.exit(1); }
  const fps = r.num / r.den, dflt = +(o.secs || 4);
  if (!(dflt > 0)) { console.error('--secs is the length in seconds of a shot ffprobe cannot read, so it must be above 0'); process.exit(1); }
  const p = fs.existsSync(path.join(d, 'project.json')) ? JSON.parse(fs.readFileSync(path.join(d, 'project.json'), 'utf8')) : {}, title = p.title || path.basename(path.resolve(d)), src = path.join(d, o.from || 'make');
  const probe = f => { const q = spawnSync(process.env.ODYSSEUS_FFPROBE || 'ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', f], { encoding: 'utf8' }); try { const j = JSON.parse(q.stdout); return { secs: +j.format.duration || 0, width: +(j.streams?.[0]?.width) || 0, height: +(j.streams?.[0]?.height) || 0 }; } catch { return { secs: 0 }; } };
  const list = !o.from && fs.existsSync(ej) ? JSON.parse(fs.readFileSync(ej, 'utf8')) : null; if (list && (list.pieces || []).length) process.exit(locked(list));
  const files = talk ? talk.clips : latest(fs.existsSync(src) ? fs.readdirSync(src).filter(f => /\.(mp4|mov|mkv|webm)$/i.test(f)) : []);
  if (!files.length) { console.error(`No shots in ${src}: name them shot01_v01.mp4 and so on, or point --from at the folder that has them`); process.exit(1); }
  const guessed = [];
  const clips = talk ? talk.clips : files.map(f => { const file = path.join(src, f), q = probe(file); if (!(q.secs > 0)) guessed.push(f); return { name: f, file, frames: Math.round((q.secs > 0 ? q.secs : dflt) * fps), width: q.width, height: q.height }; });
  const soundRel = o.sound || (talk ? talk.sound : '') || (fs.existsSync(path.join(d, 'sound/mix.wav')) ? 'sound/mix.wav' : '');
  const sound = soundRel ? { name: path.basename(soundRel), file: path.isAbsolute(soundRel) ? soundRel : path.join(d, soundRel) } : null;
  fs.mkdirSync(path.join(d, 'edit'), { recursive: true });
  const wrote = [];
  for (const f of want) {
    if (f === 'opencut') { const dir = path.join(d, 'edit', 'opencut'), sh = cutsheet(title, clips, fps, sound); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); // only what this run hands over
      clips.forEach((c, i) => fs.copyFileSync(c.file, path.join(dir, sh.names[i]))); if (sound && fs.existsSync(sound.file)) fs.copyFileSync(sound.file, path.join(dir, sound.name));
      fs.writeFileSync(path.join(dir, 'cut.txt'), sh.text); wrote.push(dir); continue; }
    const out = path.join(d, 'edit', 'cut.' + f);
    fs.writeFileSync(out, f === 'edl' ? edl(title, clips, Math.round(fps), sound && sound.name) : f === 'mlt' ? mlt(title, clips, r, sound) : f === 'fcpxml' ? fcpxml(title, clips, r, sound) : otio(title, clips, r, sound));
    wrote.push(out);
  }
  const total = clips.reduce((a, c) => a + c.frames, 0);
  console.log(`wrote ${wrote.join(', ')}: ${clips.length} shots, ${(total / fps).toFixed(1)} s at ${+fps.toFixed(3)} fps${sound ? ', with the mix' : ''}`);
  if (guessed.length) console.log(`ffprobe could not read ${guessed.join(', ')}: counted as ${dflt} s each (set --secs, or check the files)`);
  if (want.includes('opencut')) console.log('In OpenCut (opencut.app): new project, import everything in edit/opencut, drop the shots on the timeline in name order, the mix under them; cut.txt has each start time');
  else console.log(`In the editor, import ${talk ? 'the takes it uses from ' + path.join(d, 'takes') + ' and the sound ' + talk.sound : 'the shot files from ' + src + (sound ? ' and the mix' : '')} first, then the cut (Resolve: File > Import > Timeline; Premiere: File > Import; Final Cut: File > Import > XML; Shotcut: File > Open the cut.mlt)`);

  // the locked cut: each piece of edit/edit.json from its in point to its out point, with the sound apart
  function locked(e) {
    const r = rate(o.fps || e.fps || 30), fps = r.num / r.den, bad = [], seen = {}, stat = f => seen[f] ||= probe(f);
    const clips = e.pieces.map((p, i) => {
      const file = sourceFile(e, p.src), n = `piece ${i + 1}${p.shot !== undefined ? ' (shot ' + p.shot + ')' : ''}`;
      if (!file) { bad.push(`${n}: the file of "${p.src}" is not here (edit.json, sources, or make/${p.src}.mp4)`); return null; }
      const q = stat(file); if (!(q.secs > 0)) { bad.push(`${n}: ffprobe could not read ${file} (node scripts/doctor.mjs says if ffmpeg is installed)`); return null; }
      const start = Math.round(p.a * fps), frames = Math.max(1, Math.round(p.b * fps) - start), media = Math.max(1, Math.round(q.secs * fps));
      if (start + frames > media + 1) bad.push(`${n}: it ends at ${p.b} s, ${path.basename(file)} is ${q.secs.toFixed(2)} s long`);
      return { name: path.basename(file), file, frames: Math.min(frames, Math.max(1, media - start)), start, media, width: q.width, height: q.height, piece: i };
    });
    if (bad.length) { console.log('Not handed over, the editor would open it with holes:\n- ' + [...new Set(bad)].join('\n- ')); return 2; }
    const total = clips.reduce((a, c) => a + c.frames, 0), sd = path.join(d, 'sound'), all = fs.existsSync(sd) ? latest(fs.readdirSync(sd).filter(f => /\.(wav|mp3|m4a|aac|flac|ogg)$/i.test(f))) : [], len = f => { const n = Math.round(stat(f).secs * fps); return n > 0 ? n : undefined; };
    const stems = all.map(f => [f, (/^(voice|vo|narration|music|sfx|effects|foley|ambience|room)(?=[\W_\d]|$)/i.exec(f) || [])[1]]).filter(x => x[1]).map(([f, t]) => ({ name: f, file: path.join(sd, f), track: t.toLowerCase(), frames: len(path.join(sd, f)) })).sort((x, y) => (/^(voice|vo|narration)/.test(y.track) - /^(voice|vo|narration)/.test(x.track)) || ((y.track === 'music') - (x.track === 'music')));
    const mf = o.sound ? (path.isAbsolute(o.sound) ? o.sound : path.join(d, o.sound)) : path.join(sd, 'mix.wav'), mix = fs.existsSync(mf) ? { name: path.basename(mf), file: mf, track: 'mix', off: stems.length > 0, frames: len(mf) } : null, sounds = [...stems, ...(mix ? [mix] : [])], single = mix || stems[0] || null;
    fs.mkdirSync(path.join(d, 'edit'), { recursive: true }); const wrote = [];
    for (const f of want) {
      if (f === 'opencut') { console.log('OpenCut opens no timeline, so it cannot take the locked cut: use otio, fcpxml, mlt or edl, or --from make for the whole shots.'); return 2; }
      const out = path.join(d, 'edit', 'cut.' + f), text = f === 'edl' ? edl(title, clips, Math.round(fps), single && single.name) : f === 'mlt' ? mlt(title, clips, r, single) : f === 'fcpxml' ? fcpxml(title, clips, r, sounds) : otio(title, clips, r, sounds);
      if (!fs.existsSync(out) || fs.readFileSync(out, 'utf8') !== text) fs.writeFileSync(out, text); // the same cut leaves the file, and the watchdog's yes on it, alone
      wrote.push(out);
    }
    console.log(`wrote ${wrote.join(', ')}: the locked cut, ${clips.length} pieces, ${(total / fps).toFixed(1)} s at ${+fps.toFixed(3)} fps${sounds.length ? '; sound: ' + sounds.map(q => q.track + (q.off ? ' (off)' : '')).join(', ') : ''}\nChanged in an editor? Export it there as OpenTimelineIO into ${path.join(d, 'edit', 'back')}, then: node scripts/handoff.mjs ${d} --back`);
    return 0;
  }
  function sourceFile(e, k) { const s = ((e.sources || {})[k] || {}).file, near = ['.mp4', '.mov', '.mkv', '.webm'].map(x => path.join(d, 'make', k + x)); return [s, s && path.resolve(d, s), s && path.join(d, 'make', baseOf(s)), ...near].find(f => f && fs.existsSync(f)) || ''; }
  // an edited timeline into edit/edit.json: all or nothing
  function readBack(files) {
    if (!files.length) { console.log(`Nothing new in ${path.join(d, 'edit', 'back')}.`); return 0; }
    if (files.length > 1) { console.log('More than one timeline came back; say which one counts, and put the others aside (--ignore <file> --because "why"):\n' + files.map(f => '- ' + f).join('\n')); return 2; }
    const f = path.resolve(files[0]), no = x => { console.log(`Not taken over, nothing changed (${path.basename(f)}):\n- ` + x.join('\n- ')); return 2; };
    if (!fs.existsSync(f)) return no(['there is no such file']);
    if (!/\.otio$/i.test(f)) return no([`only OpenTimelineIO (.otio) is read back. In the editor: File > Export > Timeline (or OTIO), then --back that file`]);
    if (!fs.existsSync(ej)) return no(['this project has no edit/edit.json to change']);
    const e = JSON.parse(fs.readFileSync(ej, 'utf8')), fps = e.fps || 30; let t; try { t = JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')); } catch { return no(['the file is cut short or not a timeline']); }
    const R = readOtio(t), stop = [...R.stop], left = R.left.filter(x => !/^the effect/.test(x)), look = R.left.filter(x => /^the effect/.test(x));
    if (left.length && !o['cut-only']) stop.push(...left.map(x => x + ': the edit list holds plain cuts only. Take it out, or take the cut and leave it behind with --cut-only'));
    // each clip to a source of the edit list: the same file, else the same name (another computer has other folders), else a new file that is here
    const src = Object.keys(e.sources || {}), fresh = {}, home = k => sourceFile(e, k), local = u => { try { return /^file:/i.test(u) ? path.resolve(fileURLToPath(u.replace(/^file:\/\/localhost\//i, 'file:///'))) : path.resolve(path.dirname(f), u); } catch { return ''; } };
    for (const c of R.clips) {
      const file = c.url ? local(c.url) : '', b = baseOf(c.url) || c.name, same = file ? src.filter(k => home(k) && path.resolve(home(k)) === file) : [], named = src.filter(k => (home(k) ? path.basename(home(k)) : baseOf(((e.sources || {})[k] || {}).file)).toLowerCase() === b.toLowerCase());
      if (same.length || named.length === 1) { c.src = same[0] || named[0]; continue; }
      if (named.length > 1) { stop.push(`"${b}" could be ${named.join(' or ')}: two files in the edit list have that name`); continue; }
      const here = [file, ...['make', 'assets', 'edit/back', 'edit'].map(x => path.join(d, x, b))].find(x => x && fs.existsSync(x) && fs.statSync(x).isFile());
      if (!here) { stop.push(`"${b}" is not on this computer: put the file in ${path.join(d, 'make')} and read it back again`); continue; }
      let k = path.parse(b).name; while (src.includes(k) && !fresh[k]) k += '_new'; fresh[k] = here; c.src = k;
    }
    if (stop.length) return no([...new Set(stop)]);
    const M = merge(e.pieces || [], R.clips, fps), next = { ...e, sources: { ...(e.sources || {}) }, pieces: M.pieces };
    // a new file gets its own cut list first, as every source has, so the edit gate can refuse a piece that crosses one
    for (const [k, file] of Object.entries(fresh)) { const tmp = path.join(os.tmpdir(), `handback-${process.pid}.json`), q = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'framegate.mjs'), 'cuts', file, '--into', tmp, '--name', k], { encoding: 'utf8' }); if (q.status) return no([`${path.basename(file)} is new and could not be read for its cuts: ${(q.stderr || q.stdout).trim().split('\n')[0]}`]); next.sources[k] = JSON.parse(fs.readFileSync(tmp, 'utf8')).sources[k]; fs.rmSync(tmp, { force: true }); }
    const say = []; if (Object.keys(fresh).length) say.push(`New file${Object.keys(fresh).length > 1 ? 's' : ''}: ${Object.values(fresh).map(x => path.basename(x)).join(', ')}. Add the licence and proof to rights.md (rights.mjs --scan).`);
    if (R.rate && Math.abs(R.rate - fps) > 0.01) say.push(`The timeline came back at ${+R.rate.toFixed(3)} frames a second, the edit list is ${fps}: times are kept in seconds, so look at each changed cut.`);
    if (left.length) say.push('Left in the editor, not in the edit list: ' + left.join('; ') + '.');
    if (look.length) say.push(`Effects are not taken over (${look.length}): ${look.slice(0, 5).join('; ')}${look.length > 5 ? '; ...' : ''}.`);
    // the sound against the cut that was handed over; an editor that saved over that file leaves nothing to compare with
    const sent = path.join(d, 'edit', 'cut.otio'); let was = null; if (path.resolve(sent) !== f) try { const x = readOtio(JSON.parse(fs.readFileSync(sent, 'utf8'))); if (x.rate) was = x.sound; } catch { }
    const real = u => { const x = u && local(u); return x && fs.existsSync(x) && fs.statSync(x).isFile() ? x : ''; }, other = (x, y) => { const a = real(x.url), b = real(y.url); return !!a && !!b && a !== b && hash(a) !== hash(b); };
    const sound = was ? heard(was, R.sound, other) : [], unsure = was ? '' : 'The sound could not be compared: there is no other edit/cut.otio to set it beside. Ask what was changed in the sound.';
    if (sound.length) say.push('The sound was changed there too, and is not taken over:', ...sound.map(x => '- ' + x), 'Ask for the new sound as files, put them in sound/ (licence and proof in rights.md), and make the mix again.'); if (unsure) say.push(unsure);
    const kept = [...M.changes, ...sound.map(x => 'sound: ' + x), ...(unsure ? ['sound not compared'] : [])].join('; ');
    if (!M.changes.length) { remember(f, kept || 'nothing changed'); console.log([kept ? 'Read back: no shot was changed, every piece of the picture is where it was.' : 'Read back: nothing changed, every piece is where it was.', ...say].join('\n')); return 0; }
    const od = path.join(d, 'edit', 'old'); fs.mkdirSync(od, { recursive: true }); let n = 1; while (fs.existsSync(path.join(od, `edit-${n}.json`))) n++;
    fs.copyFileSync(ej, path.join(od, `edit-${n}.json`)); fs.writeFileSync(ej, JSON.stringify(next, null, 2) + '\n'); remember(f, kept);
    const g = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'framegate.mjs'), 'edl', ej], { encoding: 'utf8' });
    console.log([`Read back into edit/edit.json (the list before it: edit/old/edit-${n}.json):`, ...M.changes.map(x => '- ' + x), ...say, g.stdout.trim(), 'The cut changed, so the edit is open again: make the new cut, check it, then project.mjs done edit.'].join('\n'));
    return 0;
  }
}
