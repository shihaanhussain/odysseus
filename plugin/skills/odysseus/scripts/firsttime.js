// --first-time: act as a brand-new maker with a throwaway brain, so the real one is never read by accident (tests, demos, the beginner kit).
// Import it straight after oops.js, before anything that opens the brain.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const i = process.argv.indexOf('--first-time');
if (i > 1) { process.argv.splice(i, 1); process.env.ODYSSEUS_BRAIN = fs.mkdtempSync(path.join(os.tmpdir(), 'ody-first-')); }
