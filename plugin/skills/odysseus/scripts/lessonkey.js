// What counts as a lesson, and when two lessons are the same one. Shared by harvest.mjs (the maker's words) and
// brain-store.js (every proposal), so a correction said twice in different words is proposed once, and chat noise never.
// Pure functions: no brain, no files.

const STOP = new Set(('a an the and or but so to of in on at for with from by is are was were be been it its this that these those ' +
  'i me my u you your we our us they them he she his her do does did yes ok okay please just really very ' +
  'too also can could would should will make made get got there here than then more less every all some any one like').split(' '));
// the words of a lesson that carry its meaning, lightly stemmed ("characters" and "character" meet)
export const words = t => new Set(String(t).toLowerCase().replace(/^the maker said:\s*/, '').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/)
  .filter(w => w.length > 1 && !STOP.has(w)).map(w => w.replace(/(ies)$/, 'y').replace(/(?<=[a-z]{3})(es|s)$/, '')));
const NEG = new Set(['dont', 'not', 'no', 'never', 'avoid', 'stop', 'without', 'instead']);
// what a lesson says, without its template: a send-back is its stage and its complaint; a results lesson is never fuzzy-matched
export function core(t) {
  const s = String(t), m = s.match(/^(\w+) was sent back(?: by the \w+)?: (.*?)\. Cause:/);
  if (m) return { kind: 'sendback', text: m[1] + ' ' + m[2] };
  if (/^(Keep|Avoid) the \w+ "/.test(s)) return { kind: 'exact', text: s };
  return { kind: 'free', text: s };
}
// the same lesson: same kind, same stance (a "don't" never matches a "do"), and most meaning words shared on both sides
export function same(a, b, at = 0.6) {
  const ca = core(a), cb = core(b); if (ca.kind !== cb.kind) return false; if (ca.kind === 'exact') return ca.text === cb.text;
  const A = words(ca.text), B = words(cb.text); if (!A.size || !B.size) return false;
  if ([...A].some(w => NEG.has(w)) !== [...B].some(w => NEG.has(w))) return false;
  let n = 0; for (const w of A) if (B.has(w)) n++;
  return n >= 2 && n / Math.min(A.size, B.size) >= at && n / Math.max(A.size, B.size) >= 0.4;
}
// keep the first of each group of same lessons
export const dedupe = list => list.reduce((out, t) => (out.some(x => same(x, t)) ? out : [...out, t]), []);

// noise: never a lesson, whatever else it says
const TAG = /<\/?[a-z][\w-]*>/i;                                                     // <task-notification>, <tool-use-id> ...
const YES = /^(approve[ds]?|approved|yes|yep|yeah|ok|okay|sure|go( ahead)?|thanks|thank you|lgtm|do it|send it|ship it|looks good|perfect)\b/i;
const META = /\b(usage|chats?|sessions?|signed in|sign in|log ?in|claude|chrome|browser|tabs?|windows?|outside|rename[d]?|temp files?|folders?|permissions?|tokens?|credits? left|error:)/i;
const TABLE = /\|.*\|/;
// a craft subject: what a video, picture or sound lesson is about
const CRAFT = /\b(video|reel|short|clip|shot|scene|cuts?|hook|intro|ending|voice|vo|narrat\w*|music|song|sound|sfx|whoosh|captions?|subtitles?|thumbnail|title|characters?|face|hair|eyes|body|outfit|(?<!(a|have|take) )looks?|style|colou?rs?|light\w*|camera|angle|frames?|render|pace|pacing|edit|script|lines?|font|text|background|props?|animation|motion|still|picture|image|seedance|kling|wan|fish|kokoro|blender|three\.?js|model|glass|story|beat|slop|ai look|zoom|transition|logo|map)\b/i;
const TOO = /\btoo (fast|slow|loud|quiet|long|short|dark|bright|big|small|busy|much|many|chubby|skinny|thin|generic|plain|flat|glossy|stiff)\b/i;
export function noise(t) {
  const s = String(t).trim(), n = s.split(/\s+/).filter(Boolean).length;
  if (TAG.test(s) || YES.test(s) || TABLE.test(s) || /^error\b/i.test(s) || /^status\b/i.test(s)) return 'chat noise';
  if (/\?\s*$/.test(s)) return 'a question';
  if (n < 3) return 'too short to be a rule';
  if (META.test(s)) return 'about the chat or the computer, not the work';
  if (!CRAFT.test(s) && !TOO.test(s)) return 'no craft subject';
  return '';
}
