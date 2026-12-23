// What one change touches: a line of the script, a shot or a file. Everything that re-opens work asks this one function,
// and the Studio page can run the same one: no imports, no file reads, the project is handed in as plain data.
//   touches(project, 'line:12' | 'shot:3' | 'file:sound/voice.wav') -> { lines, shots, sounds, captions, stages, unknown }
//   project: { road: [stage], lines: [{ line, shot }], shots: [n], sounds: [{ file, shots? }], captions: [file], crafts: { craft: its stage } }
// Whatever nobody has a rule for lands in `unknown`, and then everything is touched: it is checked again in full, never guessed.
// reviews.mjs reads a real folder into that shape.
// The stages of this project. The film-set stages are on the road only when project.mjs road adds them; the camera always runs, whatever an
// older project skipped. project.mjs and reviews.mjs both ask here, so what runs and what is remembered are one list.
export const EXTRA = ['finance', 'crew', 'locations', 'schedule', 'deliver'], ALWAYS = ['camera'];
export const roadOf = p => ROAD.filter(k => (!EXTRA.includes(k) || (p?.extras || []).includes(k)) && (!(p?.skip || {})[k] || ALWAYS.includes(k)));
export const ROAD = ['purpose', 'idea', 'research', 'plan', 'finance', 'rights', 'crew', 'script', 'board', 'look', 'locations', 'camera', 'schedule', 'light', 'make', 'edit', 'sound', 'finish', 'screen', 'package', 'deliver', 'publish', 'promote', 'measure', 'money', 'archive'];
const VIDEO = '(?:mp4|mov|mkv|webm)', PICTURE = '(?:png|jpe?g|webp|gif|svg)', SOUND = '(?:wav|mp3|m4a|aac|flac|ogg)', TEXT = '(?:md|txt|json|csv|html?)';
const re = s => new RegExp('^(?:' + s + ')$', 'i');

// What the tools write for themselves: a card, a log, a check's own result beside its file (film.mp4.audit.json). It is made again
// from the files it was made from, so nothing rests on it and a change in it re-opens nothing.
const RECORDS = [re('(?:.*/)?\\.[^/]*(?:/.*)?'), re('(?:watchdog|ghost|dailies|node_modules|tokens|loops)/.*'), re('project\\.json(?:\\.lock|\\..*\\.tmp)?|card\\.md|progress\\.html|README\\.md|loops\\.json|brain\\.json|greenlight\\.json|budget-log\\.csv|animatic\\.html'),
  re('.*\\.(?:mp4|mov|mkv|webm|wav|mp3|m4a|aac|flac|ogg|png|jpe?g|webp|md|txt|ass|srt|vtt)\\.(?:json|txt|jpg|png|srt|csv|(?:[\\w-]+\\.)+(?:json|txt|jpg|png|srt|csv))'), re('make/(?:hands|physics|real|face|ocr|colourmatch)\\.json'), re('(?:out|edit)/(?:qc\\.txt|qc[\\w-]*\\.(?:jpe?g|png)|.*-sheet\\.jpg)'),
  re('departments/(?:watchdog|critic|ghost)\\.md'), re('evidence/(?:runs\\.jsonl|replay\\.html)'), re('studio/.*'), re('(?:.*/)?(?:Thumbs\\.db|desktop\\.ini)')];

// [the file or part of a file, the stages that rest on it]: who made it, and who read it. First match wins.
// brief.md, script.txt and project.json hold many stages' work, so reviews.mjs hands them in by part (brief.md#look, script.txt#line:4).
// Every video in out/ is the film: its name says nothing (the maker's own are called short_FINAL.mp4). A cut-down has its own folder, out/cut-downs/.
const RULES = [
  ['brief\\.md#for', 'purpose idea script light'], ['brief\\.md#idea', 'idea script light'], ['brief\\.md#titles', 'idea package'], ['brief\\.md#plan', 'plan light'], ['brief\\.md#post', 'plan'],
  ['brief\\.md#look', 'look light make'], ['brief\\.md#direction', 'board'], ['brief\\.md#method', 'script'], ['brief\\.md#text', 'purpose'], ['brief\\.md', 'purpose idea plan script board look light make package'],
  ['project\\.json#look', 'look light make'], ['project\\.json#voice', 'sound'], ['project\\.json#method', 'script'], ['project\\.json#director', 'board'], ['project\\.json#package', 'package'], ['project\\.json#film', 'edit finish package'], ['project\\.json#pipeline', 'look make edit finish package'], ['project\\.json#paid', 'board'], ['project\\.json#rights', 'rights package publish'], ['project\\.json#results', 'measure'],
  ['notes?\\.(?:md|txt)|rebuild\\.json', ''], // the maker's notes on a cut, and the recipe that builds it: not the work itself
  ['ideas\\.txt', ''], // the list the idea was picked from, and where the next one is written down: the picked idea is in brief.md
  ['(?:claims|scroll|niche|teardown)\\.md|teardown/.*', 'idea'], ['(?:facts|sources)\\.md', 'research script'], ['budget\\.txt', 'plan light'], ['finance\\.md', 'finance'], ['rights\\.md', 'rights package publish'], ['crew\\.md', 'crew'],
  ['script\\.(?:approved|removed)\\.txt|changes\\.md', 'script'], ['(?:raw|voice|script-notes)\\.md|(?:coldread|taste)/.*|study\\.md|series\\.json', 'script'], ['say\\.md|lyrics\\.txt', 'script sound'], ['spec\\.md', 'look camera make edit'],
  ['script\\.txt#shots', 'camera light make'], ['script\\.txt(?:#.*)?', 'script board camera light make edit sound finish'], ['screenplay\\.(?:json|md)', 'script board camera light make edit sound finish'],
  ['(?:board/)?(?:shots|pins)\\.md|cast/.*', 'board light make edit'], ['(?:board/)?order\\.json', 'board edit sound finish package'], ['board/.*|continuity\\.md', 'board'], ['design\\.md|design/.*', 'look make finish package'], ['look\\.md|look/.*', 'make'], ['refs/.*', 'look make'],
  ['locations\\.md', 'locations'], ['schedule\\.md|callsheets/.*', 'schedule'], ['lights\\.md', 'light make'], ['deliver\\.md', 'deliver'],
  ['(?:shoot|prompts|reshoots|pictures)\\.md|(?:make|assets|stills|live|blender)/.*|film\\.html|[^/]*\\.blend', 'make edit'],
  ['shots\\.json|film-shots\\.json', 'edit sound finish'], ['words\\.(?:json|srt)|(?:[^/]*\\.)?planned\\.(?:json|why\\.txt)', 'edit finish'], ['beats\\.json', 'edit sound'], ['captions/.*|captions\\.mp4|[^/]*\\.(?:ass|srt|vtt)', 'finish'], ['sound/voice-stem\\.wav', 'sound finish'], ['sound/(?:.*/)?[^/]*(?:voice|narrat|\\bvo\\b|vo[_.-])[^/]*\\.' + SOUND + '|voice[^/]*\\.' + SOUND, 'edit sound finish'],
  ['sound/.*|voice-(?:script|direction)\\.(?:txt|md)|mix\\.json', 'sound finish'], ['edit/.*|picture\\.mp4', 'edit sound finish'], ['notes\\.md', 'edit'],
  ['package/.*|(?:titles?|description|package|post)\\.txt', 'package publish'], ['out/[^/]*(?:thumb|cover)[^/]*\\.(?:' + PICTURE + '|' + TEXT + ')', 'package publish'], ['out/cut-?downs?/.*', 'promote'], ['out/.*\\.(?:ass|srt|vtt)', 'finish package publish'], ['out/.*\\.' + VIDEO, 'finish screen package deliver publish'], ['out/.*\\.(?:md|txt|html?)', 'publish'], ['out/.*', 'finish package publish'],
  ['finish\\.md', 'finish'], ['screening\\.md', 'screen'], ['(?:promote|comments)[\\w-]*\\.(?:md|txt|csv)', 'promote'], ['money\\.md|sell/.*', 'money'], ['archive\\.json', 'archive'],
].map(([s, st]) => [re(s), st ? st.split(' ') : []]);

// what a stage makes itself: a version that was sent back is judged again when this changed, not when something round it did
const OWN = { purpose: 'brief\\.md#(?:for|text)', idea: 'brief\\.md#(?:idea|titles)|claims\\.md', research: '(?:facts|sources)\\.md', plan: 'brief\\.md#(?:plan|post)|budget\\.txt', finance: 'finance\\.md', rights: 'rights\\.md|project\\.json#rights', crew: 'crew\\.md', script: 'script\\.txt#line:\\d+|screenplay\\.(?:json|md)',
  board: 'brief\\.md#direction|project\\.json#director|board/.*|(?:shots|pins|continuity)\\.md|order\\.json|cast/.*', look: 'brief\\.md#look|project\\.json#look|look\\.md|look/.*|design\\.md|prompts\\.md', locations: 'locations\\.md', camera: 'script\\.txt#shots', schedule: 'schedule\\.md|callsheets/.*', light: 'lights\\.md', make: '(?:make|assets|stills|live|blender)/(?!.*\\.(?:md|txt)$).*|film\\.html|[^/]*\\.blend',
  edit: 'edit/(?!.*\\.(?:md|txt)$).*|picture\\.mp4', sound: 'sound/(?!.*\\.(?:md|txt)$).*', finish: 'out/[^/]*\\.(?:mp4|mov|mkv|webm|ass|srt|vtt)', screen: 'screening\\.md', package: 'package/.*|out/[^/]*\\.(?:png|jpe?g|webp|gif|svg|md|txt|html?)|brief\\.md#titles|project\\.json#package|(?:titles?|description|package|post)\\.txt', deliver: 'deliver\\.md', promote: '(?:promote|comments)[\\w-]*\\.(?:md|txt|csv)|out/cut-?downs?/.*', money: 'money\\.md|sell/.*' };
export const isOwn = (k, f) => !!OWN[k] && re(OWN[k]).test(f);

export const clean = f => String(f).replace(/\\/g, '/').replace(/^(?:\.\/)+/, '');
export const isRecord = f => { const x = clean(f); return RECORDS.some(r => r.test(x)); };

export function touches(project, on) {
  const { road = ROAD, lines = [], shots = [], sounds = [], captions = [], crafts = {} } = project || {}, s = String(on), i = s.indexOf(':'), kind = s.slice(0, i), value = clean(s.slice(i + 1));
  const L = new Set(), S = new Set(), A = new Set(), C = new Set(), G = new Set(), unknown = new Set();
  const addStages = a => { for (const k of a) if (road.includes(k)) G.add(k); }, rule = f => (RULES.find(([r]) => r.test(f)) || [])[1];
  const everything = why => { unknown.add(why); addStages(road); lines.forEach(x => L.add(x.line)); shots.forEach(n => S.add(n)); sounds.forEach(x => A.add(x.file)); captions.forEach(f => C.add(f)); };
  const voice = f => rule(clean(f))?.includes('edit'), withShot = n => { for (const x of sounds) if (x.shots?.includes(n)) A.add(x.file); };
  const line = n => { const w = lines.find(x => x.line === n); if (!w) return everything('line:' + n);
    L.add(n); if (shots.includes(w.shot)) { S.add(w.shot); withShot(w.shot); } sounds.filter(x => voice(x.file)).forEach(x => A.add(x.file)); captions.forEach(f => C.add(f)); addStages(rule('script.txt')); }; // the voice is one whole take: one new line is a new take, with its captions
  const shot = n => { if (!shots.includes(n)) return everything('shot:' + n); S.add(n); lines.filter(x => x.shot === n).forEach(x => L.add(x.line)); withShot(n); addStages(['board', 'light', 'make', 'edit', 'finish']); };
  if (kind === 'line') line(+value);
  else if (kind === 'shot') shot(+value);
  else if (kind !== 'file' || !value) everything(s);
  else if (/^script\.txt#line:\d+$/.test(value)) line(+value.split(':')[1]);
  else if (/^departments\/[\w-]+\.md$/i.test(value) && !isRecord(value)) { const k = value.slice(12, -3), host = crafts[k] || k; if (ROAD.includes(host)) addStages([host]); else everything(value); }
  else if (value !== 'project.json' && !isRecord(value)) {
    const st = rule(value); if (!st) everything(value); else {
      addStages(st);
      if (/^script\.txt/.test(value)) { shots.forEach(n => S.add(n)); if (!value.endsWith('#shots')) { lines.forEach(x => L.add(x.line)); captions.forEach(f => C.add(f)); sounds.filter(x => voice(x.file)).forEach(x => A.add(x.file)); } }
      else if (/^(?:make|stills|assets|board)\/./.test(value)) { const m = /(?:shot|scene|clip|sh)[-_ ]?0*(\d+)(?!\d)/i.exec(value.split(/[\\/]/).pop()) || /^0*(\d{1,3})[-_ .]/.exec(value.split(/[\\/]/).pop()), n = m && +m[1];
        if (n && shots.includes(n)) S.add(n); else if (!value.startsWith('board/') && st.includes('make')) shots.forEach(x => S.add(x)); } // no number in its name: any shot may use it
      if (new RegExp('\\.' + SOUND + '$', 'i').test(value) || /^sound\//.test(value)) { if (sounds.some(x => x.file === value)) A.add(value); if (voice(value)) captions.forEach(f => C.add(f)); }
      if (/\.(?:ass|srt|vtt)$/i.test(value) || /^words\.json$/.test(value)) { if (captions.includes(value)) C.add(value); else captions.forEach(f => C.add(f)); }
    }
  }
  const num = (a, b) => a - b;
  return { lines: [...L].sort(num), shots: [...S].sort(num), sounds: [...A], captions: [...C], stages: road.filter(k => G.has(k)), unknown: [...unknown] };
}
