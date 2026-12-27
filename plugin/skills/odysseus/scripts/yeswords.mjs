// How the maker's words are read: a plain yes, a plain no, a yes with a condition, a word that takes a yes back, a knowing choice of
// copyrighted material, "this tool is unlimited for me". Rules about words only: nothing here opens a file or a chat. The one reader of
// the maker's chat is makersaid.mjs, which judges with these and gives back yes or no, never the words.
// the maker's free text, read one way by every gate that waits for their words (spend.mjs, rights.mjs): straight quotes, one space
export const flat = t => String(t ?? '').replace(/[\u2018\u2019\u02BC\u0060\u00B4]/g, "'").replace(/\s+/g, ' ').trim();
// a word that turns a sentence round, every "n't" too
export const NEG = /(?<!\p{L})(?:no|nor|not|none|never|nobody|nothing|neither|cannot|cant|without|\p{L}+n't|dont|isnt|wont|nope|nah|nein|nicht|kein\p{L}*|non|pas|nada|нет|не|nahi|नहीं)(?!\p{L})/iu;
export const wordsOf = t => String(t || '').toLowerCase().replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?|[\p{L}\p{M}]+/gu)?.map(x => /^\d/.test(x) ? String(+x) : x) || [];
export const holds = (text, name) => { const w = new Set(wordsOf(text)), n = wordsOf(name); return n.length > 0 && n.every(x => w.has(x)); };
export const shotKey = t => wordsOf(t).join(' '), most = q => +(q.price * q.tries).toFixed(4); // "Shot 03" is "shot 3"; the most one yes can cost
// a tool is the same tool whatever its version, size or mode: "Kling 3.0 Pro 1080p", "kling-2.5" and "Magnific Kling" are all Kling
const MODES = new Set('pro std standard fast turbo flash hd uhd max lite mini plus image text to video ai the via through with in by api model quality credits sec second seconds'.split(' '));
export const bare = t => { const w = wordsOf(t).filter(x => /\p{L}/u.test(x) && x.length > 1), m = w.filter(x => !MODES.has(x)); return m.length ? m : w; };
export const like = (x, y) => x === y || (Math.min(x.length, y.length) > 3 && (x.startsWith(y) || y.startsWith(x)));
export const sameTool = (a, b) => { const x = bare(a), y = bare(b), sub = (p, q) => p.length > 0 && p.every(i => q.some(j => like(i, j))); return sub(x, y) || sub(y, x); };

// does this message say the tool is unlimited? true, false (it says it is not), or null: nothing about it, or not clear enough to act on
export const UN = /unlimited|no limits?|free for me|free (?:tier|plan)|costs? (?:me )?nothing|(?:no|zero) costs?|as (?:much|many) as i (?:want|like)|unbegrenzt|ilimitad\p{L}*|illimit\p{L}*|безлимит\p{L}*|असीमित/iu;
const VERB = /\b(?:is|are|am|was|were|has|have|had|got|costs?|pay\w*|gives?)\b|n't\b|'(?:s|re|ve|m)\b/i, HEDGE = /\b(?:if|unless|until|till|except|unlike|only|think|thought|maybe|probably|perhaps|guess|wish|hope|would|could|should|was|were|used to|trial|almost|nearly|mostly|soon|will|when)\b/i, METERED = /\b(?:credits?|limited|per (?:use|clip|image|video|second)|each (?:use|time|one))\b/i;
const PARTS = /\b(?:images?|pictures?|stills?|photos?|videos?|clips?|music|songs?|voices?|sounds?|upscal\w*|relax\w*)\b/i;
export function saysUnlimited(text, name) {
  const cut = flat(text).replace(/^(?:no|nope|yes|yep)\s*,\s*/i, '').split(/([.;!?]+(?=\s|$)|[,:]|\b(?:but|while|whereas|though|although|and)\b)/i), C = [cut[0]]; let v = null, had = false;
  for (let i = 1; i < cut.length; i += 2) if (/^[.;!?]/.test(cut[i]) || (VERB.test(C.at(-1)) && VERB.test(cut[i + 1]))) C.push(cut[i + 1]); else C[C.length - 1] += cut[i] + cut[i + 1];
  for (const c of C) { const named = brandsIn(c).filter(b => !sameTool(b, name)), mine = holds(c, name) || (had && !named.length && /\b(?:it|that|they)\b/i.test(c)), rest = c.replace(new RegExp(UN.source, 'giu'), ' ');
    if (!mine) { if (v && !named.length && METERED.test(c)) v = null; if (named.length) had = false; continue; } had = true;
    if (UN.test(c)) v = NEG.test(rest) ? false : HEDGE.test(rest) || PARTS.test(rest) || (named.length && !/\band\b|\bboth\b|&/i.test(c)) ? null : true; else if (METERED.test(c) && !NEG.test(c)) v = false; }
  return v;
}
// a plain yes, a plain no, or neither (a question, a yes with a condition): only a plain yes opens a paid call
const YES = /^[\s"'*]*(?:please\s+)?(?:👍|(?:yes|yep|yeah|yup|y|ok|okay|sure|approved?|agreed|fine|do it|make it|absolutely|definitely|of course|go\s+(?:ahead|on|for it)|go(?=\s*(?:$|[,.!]))|sí|si|oui|ja|sim|да|haan|हाँ|हां|はい|好)(?![\p{L}\p{M}]))/iu;
const NOT = /(?<![\p{L}])(?:no|not|don['’]?t|never|stop|wait|nope|cancel|instead|cheaper|unless|until|nein|nicht|non|nada|нет|nahi|नहीं)(?![\p{L}])/iu;
// The whole message has to be a yes. Any condition, another price, another plan or words this list does not know is no yes: they are asked again.
const EASY = /\b(?:no (?:problem|worries|rush|hurry)|not a problem|don't worry|why not|nothing else|when(?:ever)? (?:you're |you are |you )?(?:ready|can|like)|(?:no need to|don't|never|not) (?:stop|wait|cancel|pause|hold (?:off|on|back)))\b/gi;
const IFS = /\b(?:if|but|only|just one|after|once|until|till|unless|provid(?:ed|ing)|assuming|except|as long as|as soon as|depend\w*|first|before|later|tomorrow|tonight|maybe|perhaps|might|think\w*|let me|i'll|i will|myself|though|although|however|when|whenever|rather|hold|free|smaller|shorter|different\w*|another|other|less|(?:one|a single|1) (?:try|time|go))\b/i;
const GO = /\b(?:go ahead|go for it|go on|do it|do that|make it|pay for it|buy it|run it|proceed|approved?)\b/i;
const PLAIN = new Set(`yes yep yeah yup y ok okay sure thing fine good great perfect nice cool lovely awesome excellent super thanks thank you please pls so very much that this the it is its s it's that's are works for me with by to all both of course absolutely definitely certainly and a an i am m we us our my do go ahead on make pay spend use buy start run now right away approve approved agree agreed accept happy sounds looks love try tries credits credit dollars price cost paid tool shot shots scene clip question answer at two
  si sí claro dale vale adelante por favor gracias oui allez vas y merci d accord ja bitte danke gerne mach das machen es sim pode obrigado да давай пожалуйста спасибо haan ji theek hai karo kar do है हाँ`.split(/\s+/));
export const isYes = (t, total = 0, price = 0, about = '') => {
  const s = flat(t).replace(/(\d),(?=\d{3})/g, '$1'), m = YES.exec(s); if (!m || NOT.test(s.replace(EASY, ' ')) || /\?/.test(s)) return false;
  const lim = s.match(/\b(?:max(?:imum)?|up to|at most|under|limit|below)\D{0,14}(\d+(?:\.\d+)?)/i), said = [...s.matchAll(/(?:[$€£]\s?(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(?:[$€£]|credits?\b|dollars?\b|usd\b|euros?\b))/gi)].map(x => +(x[1] || x[2]));
  if ((lim && +lim[1] < total) || said.some(x => x < price)) return false;
  const rest = s.slice(m[0].length).replace(EASY, ' '), ours = new Set(wordsOf(about));
  return !NEG.test(rest) && !IFS.test(rest) && (GO.test(rest) || wordsOf(rest).every(w => /^\d/.test(w) || PLAIN.has(w) || ours.has(w)));
};
// the paid tools a sentence names, so a word about one is never taken for another
const BRANDS = 'kling seedance seedream hailuo minimax runway luma veo sora pika magnific freepik elevenlabs heygen higgsfield krea leonardo midjourney ideogram recraft imagen gemini hunyuan suno udio replicate openai dalle vidu pixverse topaz synthesia hedra tripo meshy cartesia openart dreamina grok'.split(' ');
export const brandsIn = t => [...new Set(wordsOf(t).filter(w => BRANDS.some(b => w === b || (b.length > 3 && w.startsWith(b)))))];
export const shotNums = t => [...flat(t).matchAll(/\bshots?[\s_-]*((?:\d+(?![\d]*mm)(?:\s*(?:,|and|&|or|to)\s*)?)+)/gi)].flatMap(m => m[1].match(/\d+/g).map(Number));
// is a message about this question's shot or tool, or about another one?
export function about(t, q, asks) {
  const s = ' ' + shotKey(t) + ' ', has = x => s.includes(' ' + shotKey(x) + ' '), nums = shotNums(t), n = shotNums(q.shot)[0], tools = brandsIn(t);
  return { mine: has(q.shot) || (n !== undefined && nums.includes(n)) || tools.some(b => sameTool(b, q.tool)) || holds(t, q.tool), other: nums.some(x => x !== n) || tools.some(b => !sameTool(b, q.tool) && !sameTool(b, q.free.tool || '')) || asks.some(x => shotKey(x.shot) !== shotKey(q.shot) && has(x.shot)) };
}
// a word after the yes that takes it back: 'no', 'unclear' (it may: they are asked again), or '' when it is about something else
const PAYS = /(?<!\p{L})(?:pay|paying|spen[dt]|spending|buy|buying|money|budget|credits?|charged?)(?!\p{L})/iu;
const HARD = /(?<!\p{L})(?:stopp?|cancel\p{L}*|abort|halt|scrap|undo|revoke|withdraw|hold off|take (?:it |that |my yes )?back|call (?:it|that) off|chang(?:e|ed|ing) my mind|forget (?:it|that|about)|skip (?:it|that|this)|leave it|basta|стоп)(?!\p{L})/iu, SOFT = /\b(?:wait|pause|hold on|hold it)\b/i;
const NOPAY = /(?<!\p{L})(?:\p{L}+n't|dont|do not|not|never|no longer|no more|stop|cancel|halt|without|rather not|no)\W+(?:\p{L}+\W+){0,3}?(?:pay\p{L}*|paid|spen[dt]\p{L}*|buy\p{L}*|purchas\p{L}*|money|credits?|charg\p{L}*)(?!\p{L})/iu;
const DOING = /^\W*(?:\p{L}+\W+){0,3}?(?:generat\p{L}*|render\p{L}*|proceed|go ahead|go on|start\p{L}*|run\p{L}*|continue|do|make|use|want|send)(?:\W+(?:it|that|this|yet|any|more|anymore|now|please|with|for|on|to|the|today))*\W*$/iu;
const FILL = new Set('it that this please now for everything all right there just ok okay the a moment minute second with of about yes my go one paid call job clip shot generation render payment actually i ve have so oh sorry well hey do on to and no nope nah not yet any more anymore never mind working work at thought thoughts hmm hm um uh d rather leave way chance thanks thank you we us let s lets'.split(' '));
export function takesBack(text, shownThen, q, asks, next) {
  const s = flat(text).replace(EASY, ' ').replace(/\b(?:end|closing|opening|photo|film|rolling) credits\b|\bcredits (?:at|roll|page|list|line)\b/gi, ' titles '), A = about(s, q, asks); if (A.other && !A.mine) return '';
  const own = new Set([...wordsOf(q.shot), ...wordsOf(q.tool)]), left = c => wordsOf(c).filter(w => !own.has(w) && !FILL.has(w)), C = s.split(/[.;,!?\n]+|\s(?:but|and|so|because|then)\s/i).filter(c => /\p{L}/u.test(c)); let soft = '';
  if (NOPAY.test(s)) return 'no';
  for (const c of C) { const B = about(c, q, asks); if (B.other && !B.mine) continue;
    if (HARD.test(c)) { const l = left(c.replace(HARD, ' ')); if (!l.length) return 'no'; if (B.mine) soft = 'unclear'; }
    else if (NEG.test(c)) { const bare = wordsOf(c).filter(w => !own.has(w)).join(' '), m = NEG.exec(c); if (m[0].length > 2 && !/^(?:nope|nah)$/i.test(m[0]) && DOING.test(c.slice(m.index + m[0].length).replace(new RegExp([...own].map(w => '\\b' + w + '\\b').join('|'), 'gi'), ' '))) return 'no'; if (B.mine && /^(?:no|nope|nah)\b/.test(bare)) soft = 'unclear'; }
    else if (SOFT.test(c) && !left(c.replace(SOFT, ' ')).length && (next || C.length === 1)) soft = 'unclear'; }
  // talk of the money, of the free one instead, or second thoughts: nobody can tell from here, so they are asked again
  if (!/\?/.test(s) && !isYes(text, 0, 0, q.shot + ' ' + q.tool) && ((PAYS.test(s) && !/\b(?:fine|ok|okay|good)\b/i.test(s)) || /\b(?:use|keep|take|go with|stick with|happy with|prefer|enough)\b.*\bfree (?:one|version|result|clip|try)\b/i.test(s) || ((next || A.mine) && /\b(?:second thoughts?|not (?:so )?sure|rethink|think about (?:it|this)|expensive|leave (?:it|this)(?! as)|myself|ourselves|by hand)\b/i.test(s)))) soft = 'unclear';
  if (soft) return soft;
  // a bare no: an answer to another question when one was just put, else to this
  const other = /\?/.test(shownThen) && !about(shownThen, q, asks).mine && !/\bpa(?:y|id)\b/i.test(shownThen), no = NEG.test(s) && !left(s.replace(new RegExp(NEG.source, 'giu'), ' ')).length;
  return other ? '' : no ? 'no' : next && !/\?/.test(shownThen) && isNo(s) && NEG.test(C[0] || '') && !left(C[0].replace(NEG, ' ')).length ? 'unclear' : '';
}
export const isNo = t => /^[\s"'*]*(?:no|nope|nah|don['’]?t|stop|never|nein|non|nahi|नहीं|нет|いいえ|不)(?![\p{L}])/iu.test(t);
// does a message the maker typed for something shown to them agree to it? Looser than isYes (they may say it in their own way), but a no, a
// question, a wait and talk about something else are no yes
const AGREES = /(?<!\p{L})(?:approv\p{L}*|accept\p{L}*|agree\p{L}*|right|correct|good|great|perfect|love|happy|pass|proceed|go|trust|pin)(?!\p{L})/iu;
const UNRUN = /\b(?:that|which)\s+(?:did|could|was|were|has|have)(?:\s+not|n['’]?t)\s+(?:be\s+|been\s+)?(?:run|ran|checked|read|measured)\b/giu; // "the check that did not run may pass": the not is about the check
export const agrees = t => { const s = flat(t).replace(EASY, ' ').replace(UNRUN, ' '); return !/\?/.test(s) && !NOT.test(s) && !HARD.test(s) && (YES.test(s) || AGREES.test(s)); };
// a later word of theirs that ends a yes: a no, a stop, a wait
export const ends = t => isNo(flat(t).replace(EASY, ' ')) || HARD.test(t) || /^\W*(?:wait|hold on|pause)\b/i.test(t);
// what the question left out, of everything the maker has to know before a yes counts
export function leftOut(q, shown) {
  const w = q.free.wrong ? wordsOf(q.free.wrong).filter(x => x.length > 3) : [], seen = new Set(wordsOf(shown)), out = [];
  if (!holds(shown, q.shot)) out.push('the shot'); if (!holds(shown, q.tool)) out.push('the paid tool');
  if (!holds(shown, String(q.price)) || !holds(shown, String(most(q)))) out.push('the price');
  if (q.free.tool ? !holds(shown, q.free.tool) : !/\bfree\b/i.test(shown)) out.push('the free try');
  if (w.length && w.filter(x => seen.has(x)).length * 2 < w.length) out.push('what was wrong with the free try');
  if (q.goOn && !/thrown away|threw|rejected/i.test(shown)) out.push(`the ${q.goOn} results already thrown away`);
  return out;
}
// ---- the rights choice
export const plain = s => String(s).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// The maker's words are free text, read sentence by sentence. Only a plain, knowing yes counts; anything else is asked again.
const CEASY = /\b(?:i )?(?:don't|do not|doesn't|never) (?:mind|care|worry)\b[^.;!?,]*|\bno problem\b|\bnot (?:a problem|worried|bothered)\b|\b(?:even )?if [^,.;]{0,30}?\b(?:claim\w*|block\w*|mut\w*|strikes?|struck|down|remov\w*|complain\w*|sue\w*|flag\w*)\b|\bnot (?:copyright|royalty)[ -]?free\b|\bno licen[cs]e\b|\bnot licen[cs]ed\b|\bwithout (?:a |any )?(?:licen[cs]e|permission)\b/gi;
const FREE = /(?:copyright|royalty)[ -]?free|free of copyright/i, TURN = /\b(?:avoid|instead|something else|another (?:song|track|one)|replace|remove|swap|skip|drop|refuse|hate|(?:keep|stay|steer|well) (?:away|clear|off|out)|leave (?:it |them )?out|too (?:high|big|risky|much)|scared|afraid|unless|until|only if|as long as|provided|if)\b/i;
const TAKES = /\b(?:(?:use|using|choose|chose|take|taking|keep|go with|want|include|put)(?:\W+[\w']+){0,4}?\W+(?:copyright\w*|songs?|tracks?|music|it|that|this|them|risks?|material|footage|clips?|pictures?|photos?|images?|scenes?|one)|accept|allow|approve|go ahead|go for it|fine with|ok(?:ay)? with|happy (?:with|to)|anyway|my (?:own )?(?:choice|risk|responsibility|call))\b/i;
// is this a knowing choice of copyrighted material? '' when it is, else what to ask
export function unclear(words) {
  const w = flat(words), s = w.replace(CEASY, ' ');
  if (/\?/.test(w)) return `"${w}" is a question, not a choice`;
  if (FREE.test(s)) return `"${w}" asks for copyright free, which is what the project has`;
  if (NEG.test(s) || TURN.test(s)) return `"${w}" says no to it, or yes only on a condition`;
  if (w.split(/\s+/).length < 3 || !/copyright|licen[cs]|rights|permission|\brisk|\bclaim|strike|fair use/i.test(w)) return w ? `"${w}" does not say that the maker knows it is copyrighted` : 'the maker\'s own words are missing';
  return TAKES.test(s) ? '' : `"${w}" does not say that the maker chooses to use it`;
}
export const sentences = t => flat(t).split(/(?<=[.!?;])\s+/).filter(x => plain(x));
// does a message take the choice back (or never make it)? Talk about one picture, a question or "I don't know" does not
export const refuses = t => sentences(t).some(x => { const s = x.replace(CEASY, ' '); if (/\?/.test(s) || /\b(?:know|sure|think)\b/i.test(s) && !TAKES.test(s)) return false;
  if (FREE.test(s)) return !/\b(?:is|are|was|were)\b(?: \w+)?(?: all)? (?:copyright|royalty|free)/i.test(s) && /\b(?:keep|make|go|switch|change|want|only|use|everything|all|back|must|should|stay|please|let's|prefer|need)\b/i.test(s);
  if (/\bchang(?:e|ed|ing) my mind\b/i.test(s)) return /copyright|\brisk|\brights|\bsong/i.test(s) ? !TAKES.test(s.replace(/chang\w+ my mind/i, '')) : plain(s).split(' ').length <= 6;
  return /copyright|\bthat risk|\bthe risk/i.test(s) && (NEG.test(s) || /\b(?:avoid|remove|replace|swap|stop|cancel|take (?:it |that )?back)\b/i.test(s)); });
