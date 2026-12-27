// What the maker settled for themselves, kept in one file only they may change: tools they pay for, an answer typed in their own terminal,
// the off switch of a gate, a rights choice whose words were checked in the chat (makersaid.mjs). Verdicts and times only, never a message.
// The file is in the account's own folder whatever ODYSSEUS_BRAIN says, and the guard hook stops an assistant from writing it.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { PINNED, atKeys } from './makersaid.mjs';

export const SAID = 'maker-said.json';
const file = path.join(PINNED, SAID);
export const readSaid = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch { return {}; } };
export const writeSaid = s => { fs.mkdirSync(PINNED, { recursive: true }); fs.writeFileSync(file, JSON.stringify(s, null, 2) + '\n'); };
// a person at the keys, and no assistant's session around it
export const terminal = () => atKeys() && !!process.stdout.isTTY;
// what the Greenlight has to remember outside the project, whose files anybody can edit: what each pilot has spent, and an off switch that was turned back
const GREEN = path.join(PINNED, 'greenlight-notes.json'), greenNotes = () => { try { return JSON.parse(fs.readFileSync(GREEN, 'utf8')) || {}; } catch { return {}; } };
const spot = (name, d) => { let r = path.resolve(d); try { r = fs.realpathSync.native(r); } catch {} return crypto.createHash('sha256').update(name + '|' + (process.platform === 'win32' ? r.toLowerCase() : r)).digest('hex').slice(0, 20); };
export const noted = (name, d) => greenNotes()[spot(name, d)];
export const note = (name, d, v) => { try { fs.mkdirSync(PINNED, { recursive: true }); fs.writeFileSync(GREEN, JSON.stringify({ ...greenNotes(), [spot(name, d)]: v }) + '\n'); return true; } catch { return false; } };
