// Herbarium (measured, nature, boutique): a copperplate botanical plate that engraves itself. A fern frond rises in
// iron-gall line, its pinnae drawn and hatched as the stem passes them, while the fiddlehead at its tip slowly uncurls;
// the crozier is laid in gold leaf and a travelling light crosses the gold; the specimen labels set last. Every line is
// computed from the frond's curvature, so the plant really unrolls rather than being wiped on.
// Slots: latin, claim, house, plate, number, palette (cotton, sepia, gold, red). Light: 2d: a soft lamp crossing the gold.
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { lerp, tween, useFonts } from './kit';
import { Finish } from './shader';

export const defaults = { latin: 'Polypodium aureum', claim: 'Drawn from the living plant.', house: 'Hollis Apothecary', plate: 'Plate XII', number: 'Nº 137', cotton: '#f1ead9', sepia: '#3b2f25', gold: '#c9a44c', red: '#a0463a' };
export type Slots = typeof defaults;

const L = 900; const N = 300;
type P = [number, number, number];
const frond = (curl: number): P[] => {
  const pts: P[] = []; let x = 860; let y = 900; let th = -Math.PI / 2 - 0.2; const ds = L / N;
  for (let i = 0; i <= N; i++) {
    pts.push([x, y, th]);
    th += (0.0012 + curl * 0.15 * Math.exp((i * ds - L) / 95)) * ds;
    x += Math.cos(th) * ds; y += Math.sin(th) * ds;
  }
  return pts;
};
const path = (pts: number[][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

const pinna = (base: P, side: number, len: number) => {
  const [bx, by, th] = base; const a = th + side * 1.0; const ca = Math.cos(a); const sa = Math.sin(a);
  const at = (u: number, v: number) => { const lx = u * len; const ly = v + side * 0.12 * u * u * len; return [bx + ca * lx - sa * ly, by + sa * lx + ca * ly]; };
  const w = (u: number) => len * 0.105 * Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 0.75;
  const K = 18; const top: number[][] = []; const bot: number[][] = [];
  for (let i = 0; i <= K; i++) { const u = i / K; top.push(at(u, -w(u))); bot.push(at(u, w(u))); }
  const outline = path([...top, ...bot.reverse()]) + 'Z';
  const rib = path([at(0, 0), at(0.5, 0), at(0.97, 0)]);
  const hatch: string[] = [];
  for (let i = 1; i < 28; i++) { const u = i / 28; const v = w(u) * 0.94; hatch.push(path([at(u - 0.01, 0.8), at(u + 0.045, v)])); if (i % 2 === 0) hatch.push(path([at(u, -0.8), at(u + 0.03, -v * 0.55)])); }
  return { outline, rib, hatch };
};

export const Herbarium = (props: Partial<Slots>) => {
  const s = { ...defaults, ...props };
  useFonts(['italic 400 56px "EB Garamond"', '500 20px "EB Garamond"']);
  const f = useCurrentFrame();
  const curl = lerp(1, 0.34, tween(f, 20, 160, 'inout'));
  const pts = frond(curl);
  const grow = tween(f, 0, 96, 'inout');
  const reach = Math.max(2, Math.round(grow * N));
  const stem = path(pts.slice(0, reach + 1));
  const crozierFrom = Math.round(N * 0.76);
  const crozier = reach > crozierFrom ? path(pts.slice(crozierFrom, reach + 1)) : '';
  const leaves = [] as { d: ReturnType<typeof pinna>; p: number; key: number }[];
  for (let i = Math.round(N * 0.08), k = 0; i < crozierFrom - 3; i += 7, k++) {
    const u = i / N; const len = 270 * Math.sin(Math.PI * Math.min(1, u / 0.8)) ** 0.8 + 24;
    leaves.push({ d: pinna(pts[i], k % 2 ? 1 : -1, len), p: Math.max(0, Math.min(1, (reach - i) / 30)), key: i });
  }
  const sweep = lerp(-30, 130, tween(f, 96, 150, 'inout'));
  const ink = s.sepia;
  return (
    <AbsoluteFill style={{ background: s.cotton }}>
      <svg width="1920" height="1080" style={{ position: 'absolute', inset: 0 }}>
        <defs>
          <filter id="cotton" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves={3} seed={5} /><feColorMatrix values="0 0 0 0 0.42  0 0 0 0 0.34  0 0 0 0 0.24  0 0 0 0.5 -0.12" /></filter>
          <radialGradient id="fox" cx="50%" cy="50%" r="50%"><stop offset="0%" stopColor="#9a7448" stopOpacity="0.16" /><stop offset="100%" stopColor="#9a7448" stopOpacity="0" /></radialGradient>
          <linearGradient id="leaf" gradientUnits="userSpaceOnUse" x1="980" y1="160" x2="1200" y2="380">
            <stop offset="0%" stopColor="#7a5c22" /><stop offset={`${Math.max(0, sweep - 18)}%`} stopColor={s.gold} /><stop offset={`${Math.min(100, Math.max(0, sweep))}%`} stopColor="#fff0c0" /><stop offset={`${Math.min(100, sweep + 18)}%`} stopColor={s.gold} /><stop offset="100%" stopColor="#6e521d" />
          </linearGradient>
        </defs>
        <rect width="1920" height="1080" filter="url(#cotton)" opacity={0.5} />
        {[[310, 820, 70], [1650, 260, 90], [1500, 900, 50], [420, 200, 60]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill="url(#fox)" />)}
        <rect x="70" y="60" width="1780" height="960" fill="none" stroke={ink} strokeWidth={1.2} opacity={0.75} />
        <rect x="82" y="72" width="1756" height="936" fill="none" stroke={ink} strokeWidth={0.6} opacity={0.6} />
        <g fill="none" stroke={ink} strokeLinecap="round" opacity={tween(f, 0, 30)}>
          {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M860 902 q ${-60 + i * 15} ${30 + (i % 3) * 14} ${-90 + i * 22} ${54 + (i % 4) * 12}`} strokeWidth={1.1} />)}
          <path d="M800 905 Q860 892 930 906" strokeWidth={6} />
        </g>
        <g opacity={tween(f, 110, 140)} fill="none" stroke={ink}>
          <circle cx="330" cy="790" r="118" strokeWidth={1.2} /><circle cx="330" cy="790" r="110" strokeWidth={0.5} />
          <path d="M240 830 Q330 760 430 740" strokeWidth={2.2} />
          {Array.from({ length: 7 }, (_, i) => <g key={i}><circle cx={262 + i * 24} cy={812 - i * 11} r={8} strokeWidth={0.9} fill={s.cotton} />{Array.from({ length: 5 }, (_, j) => <circle key={j} cx={262 + i * 24 + Math.cos(j * 1.26) * 4} cy={812 - i * 11 + Math.sin(j * 1.26) * 4} r={1.1} fill={ink} stroke="none" />)}</g>)}
          <text x="330" y="944" textAnchor="middle" fontFamily="EB Garamond" fontStyle="italic" fontSize={22} fill={ink} stroke="none">Fig. 2</text>
        </g>
        <g transform={`translate(960 540) scale(${lerp(1, 1.035, tween(f, 120, 180, 'inout'))}) translate(-960 -540)`} fill="none" stroke={ink} strokeLinecap="round">
          {leaves.map(({ d, p, key }) => (
            <g key={key} opacity={p > 0 ? 1 : 0}>
              <path d={d.outline} strokeWidth={1.8} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - p} fill={s.cotton} fillOpacity={0.6} />
              <path d={d.rib} strokeWidth={0.9} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - p} />
              <g strokeWidth={0.7} opacity={Math.max(0, p * 2 - 1)}>{d.hatch.map((h, j) => <path key={j} d={h} />)}</g>
            </g>
          ))}
          <path d={stem} strokeWidth={4.4} />
          <path d={stem} strokeWidth={1} transform="translate(3 1)" opacity={0.6} />
          {crozier && <path d={crozier} stroke="url(#leaf)" strokeWidth={15} opacity={tween(f, 70, 100)} />}
          {crozier && <path d={crozier} stroke={ink} strokeWidth={1} opacity={0.5} transform="translate(0 7)" />}
        </g>
      </svg>
      <div style={{ position: 'absolute', left: 120, top: 100, fontFamily: 'EB Garamond', fontWeight: 500, fontSize: 20, letterSpacing: '0.32em', textTransform: 'uppercase', color: ink }}>{s.plate}</div>
      <div style={{ position: 'absolute', right: 120, top: 96, fontFamily: 'EB Garamond', fontStyle: 'italic', fontSize: 30, color: s.red }}>{s.number}</div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 150, textAlign: 'center', paddingLeft: 720, fontFamily: 'EB Garamond', fontStyle: 'italic', fontSize: 56, color: ink, opacity: tween(f, 130, 150) }}>{s.latin}</div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 112, textAlign: 'center', paddingLeft: 720, fontFamily: 'EB Garamond', fontWeight: 500, fontSize: 19, letterSpacing: '0.3em', textTransform: 'uppercase', color: ink, opacity: 0.8 * tween(f, 140, 160) }}>{s.claim}</div>
      <div style={{ position: 'absolute', right: 150, top: 150, padding: '16px 24px', border: `1px solid ${ink}`, fontFamily: 'EB Garamond', fontWeight: 500, fontSize: 16, letterSpacing: '0.24em', textTransform: 'uppercase', color: ink, opacity: tween(f, 150, 170), lineHeight: 1.9 }}>{s.house}<br /><span style={{ fontStyle: 'italic', textTransform: 'none', letterSpacing: '0.02em', fontSize: 20 }}>Fam. Polypodiaceae</span></div>
      <Finish grain={0.04} vignette={0.28} tint="#4a3a24" />
    </AbsoluteFill>
  );
};
