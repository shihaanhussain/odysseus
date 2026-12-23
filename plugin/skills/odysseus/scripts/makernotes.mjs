// What the maker settled for themselves, kept in one file only they may change: tools they pay for, an answer typed in their own terminal,
// the off switch of a gate, a rights choice whose words were checked in the chat (makersaid.mjs). Verdicts and times only, never a message.
// The file is in the account's own folder whatever ODYSSEUS_BRAIN says, and the guard hook stops an assistant from writing it.
import fs from 'node:fs';
import path from 'node:path';
import { PINNED } from './makersaid.mjs';

export const SAID = 'maker-said.json';
const file = path.join(PINNED, SAID);
export const readSaid = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch { return {}; } };
export const writeSaid = s => { fs.mkdirSync(PINNED, { recursive: true }); fs.writeFileSync(file, JSON.stringify(s, null, 2) + '\n'); };
// a person at the keys, and no assistant's session around it
export const terminal = () => !!process.stdin.isTTY && !!process.stdout.isTTY && !process.env.CLAUDECODE && !process.env.CLAUDE_CODE_SESSION_ID;
