// The numbers in a sentence as numbers, however they are written: 21, 2,300,000, "2.3 million", "twenty-one", "nineteen nineteen" (a year).
// Used by facts.mjs (the script against its fact sheet) and sources.mjs (the claim against its source page).
const SMALL = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }, BIG = { hundred: 100, thousand: 1e3, million: 1e6, billion: 1e9 };
export const NUMWORD = new RegExp('^(' + [...SMALL, ...Object.keys(TENS), ...Object.keys(BIG)].join('|') + ')$');
// numbers written in words, as a spoken script has them: "twenty-one", "two hundred and fifty", "nineteen nineteen" (a year)
export function wordNumbers(line) {
  const T = [...line.matchAll(/[A-Za-z]+/g)].map(m => ({ w: m[0].toLowerCase(), at: m.index })), out = [], small = w => SMALL.indexOf(w), isN = w => NUMWORD.test(w);
  for (let i = 0; i < T.length;) {
    if (!isN(T[i].w) || BIG[T[i].w]) { i++; continue; }
    let k = i; while (k < T.length && (isN(T[k].w) || (T[k].w === 'and' && k > i && BIG[T[k - 1].w] && k + 1 < T.length && isN(T[k + 1].w) && !BIG[T[k + 1].w])) && !/[.,;:!?]/.test(k > i ? line.slice(T[k - 1].at + T[k - 1].w.length, T[k].at) : '')) k++;
    const W = T.slice(i, k).map(x => x.w).filter(w => w !== 'and'), two = w => w.reduce((a, x) => a + (TENS[x] || Math.max(0, small(x))), 0); let v = 0, cur = 0;
    // a year said as two pairs: nineteen nineteen, eighteen sixty-five, twenty twelve
    const h = small(W[0]) >= 10 ? 1 : TENS[W[0]] === 20 && (small(W[1]) >= 10 || TENS[W[1]]) ? 1 : 0;
    if (h && W.length > h && W.length <= 3 && !W.some(w => BIG[w]) && two(W.slice(1)) >= 10) v = two(W.slice(0, 1)) * 100 + two(W.slice(1));
    else { for (const w of W) { if (w === 'hundred') cur = (cur || 1) * 100; else if (BIG[w]) { v += (cur || 1) * BIG[w]; cur = 0; } else cur += TENS[w] || Math.max(0, small(w)); } v += cur; }
    const last = T[k - 1]; out.push({ v, text: line.slice(T[i].at, last.at + last.w.length), at: T[i].at }); i = k;
  }
  return out;
}
export const norm = s => s.toLowerCase().replace(/(\d),(?=\d{3})/g, '$1').replace(/(\d+(?:\.\d+)?)\s?(million|billion|thousand)\b/g, (m, n, u) => String(Math.round(+n * { thousand: 1e3, million: 1e6, billion: 1e9 }[u])));
export const valuesIn = s => [...(norm(s).match(/\d+(?:\.\d+)?/g) || []).map(Number), ...wordNumbers(s).map(w => w.v)];
// is this number in a page's words? as digits, with commas, in millions, or written out
export const hasNumber = (page, n) => { page = page.replace(/(\d)\s?(k|m|mn|bn|b)\b/gi, (_, d, u) => d + (/^k/i.test(u) ? ' thousand' : /^m/i.test(u) ? ' million' : ' billion')); const v = Number(norm(String(n)).replace(/,/g, '')); return valuesIn(page).includes(v) || valuesIn(page.replace(/(\d)[\s.](?=\d{3}\b)/g, '$1')).includes(v); };
