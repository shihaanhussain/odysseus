// Wunderkammer (kinetic, maximal): a gilded cabinet of curiosities. Lacquered doors swing open; inside, on emerald
// damask, the collection bursts toward the lens in four depth layers (gilt frames, sectioned nautilus, coral, peonies,
// peacock eyes, butterflies, pearl ropes, keys). The camera pushes through the layers; near ones grow fast and soften,
// far ones barely move. The title lands in a gilt cartouche. Every object is drawn from code and placed by seed.
// Slots: claim, house, palette (emerald, oxblood, gilt, pearl, coral, lapis). Light: 2d: warm top light, gilt glints.
import type { ReactNode } from 'react';
import { AbsoluteFill, random, useCurrentFrame } from 'remotion';
import { lerp, tween, useFonts } from './kit';
import { Finish } from './shader';

export const defaults = { claim: 'More is the point.', house: 'Gilt Hall', emerald: '#0f4a3a', oxblood: '#6b1626', gilt: '#c99a3d', pearl: '#f3ece0', coral: '#e0735a', lapis: '#2a3f8f' };
export type Slots = typeof defaults;
type S = typeof defaults;

const Pearl = ({ x, y, r }: { x: number; y: number; r: number }) => <g><circle cx={x + r * 0.15} cy={y + r * 0.25} r={r} fill="#000" opacity={0.25} /><circle cx={x} cy={y} r={r} fill="url(#pearl)" /></g>;
const Strand = ({ x, y, w, sag, r }: { x: number; y: number; w: number; sag: number; r: number }) => {
  const n = Math.floor(w / (r * 2.05));
  return <g>{Array.from({ length: n + 1 }, (_, i) => { const u = i / n; return <Pearl key={i} x={x + u * w} y={y + sag * 4 * u * (1 - u)} r={r} />; })}</g>;
};
const Nautilus = ({ x, y, k, s }: { x: number; y: number; k: number; s: S }) => {
  const r = (t: number) => 6 * Math.exp(0.18 * t) * k; const pts: string[] = [];
  for (let i = 0; i <= 140; i++) { const t = (i / 140) * 14; pts.push(`${(x + Math.cos(t) * r(t)).toFixed(1)},${(y + Math.sin(t) * r(t)).toFixed(1)}`); }
  const septa = Array.from({ length: 22 }, (_, i) => { const t = 7 + i * 0.32; return `M${x + Math.cos(t) * r(t)} ${y + Math.sin(t) * r(t)} Q${x + Math.cos(t - 0.6) * r(t) * 0.7} ${y + Math.sin(t - 0.6) * r(t) * 0.7} ${x + Math.cos(t - 6.283) * r(t - 6.283)} ${y + Math.sin(t - 6.283) * r(t - 6.283)}`; });
  return <g><polygon points={pts.join(' ')} fill="url(#nacre)" stroke={s.gilt} strokeWidth={2.5} />{septa.map((d, i) => <path key={i} d={d} fill="none" stroke="#b9a184" strokeWidth={1.4} />)}</g>;
};
const Peony = ({ x, y, k, s, seed }: { x: number; y: number; k: number; s: S; seed: string }) => (
  <g transform={`translate(${x} ${y}) scale(${k}) rotate(${random(seed) * 90})`}>
    {[4, 3, 2, 1, 0].map((ring) => Array.from({ length: 6 + ring * 3 }, (_, i) => (
      <ellipse key={`${ring}-${i}`} cx={0} cy={-(ring * 11 + 8)} rx={16 + ring * 7} ry={11 + ring * 6} transform={`rotate(${(i * 360) / (6 + ring * 3) + ring * 17})`} fill={[[s.coral, '#f0a08a', '#f6c9b4'], [s.oxblood, '#a0384a', '#d98a96'], ['#e9dccb', s.pearl, '#fffaf2']][Math.floor(random(seed + 'c') * 3)][ring > 2 ? 0 : ring > 0 ? 1 : 2]} stroke={s.oxblood} strokeOpacity={0.35} strokeWidth={1.2} />
    )))}
  </g>
);
const Butterfly = ({ x, y, k, s, a }: { x: number; y: number; k: number; s: S; a: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${a}) scale(${k})`}>
    {[1, -1].map((m) => <g key={m} transform={`scale(${m} 1)`}><path d="M2 0 C30 -60 90 -70 96 -30 C100 0 60 10 2 4 Z" fill={s.lapis} stroke={s.gilt} strokeWidth={2} /><path d="M2 6 C40 14 74 34 60 66 C44 90 16 50 2 10 Z" fill="#1f2f6e" stroke={s.gilt} strokeWidth={2} /><circle cx={62} cy={-30} r={10} fill={s.coral} /><circle cx={36} cy={44} r={7} fill={s.gilt} /></g>)}
    <ellipse cx={0} cy={6} rx={4} ry={30} fill="#1a1410" />
  </g>
);
const Coral = ({ x, y, k, s }: { x: number; y: number; k: number; s: S }) => {
  const out: ReactNode[] = []; let n = 0;
  const br = (px: number, py: number, a: number, len: number, d: number) => { const qx = px + Math.cos(a) * len; const qy = py + Math.sin(a) * len; out.push(<line key={n++} x1={px} y1={py} x2={qx} y2={qy} stroke={s.coral} strokeWidth={d * 3 + 2} strokeLinecap="round" />); if (d > 0) { br(qx, qy, a - 0.45, len * 0.72, d - 1); br(qx, qy, a + 0.4, len * 0.7, d - 1); } };
  br(x, y, -Math.PI / 2, 70 * k, 5);
  return <g>{out}</g>;
};
const Peacock = ({ x, y, k, a }: { x: number; y: number; k: number; a: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${a}) scale(${k})`}>
    {Array.from({ length: 40 }, (_, i) => <line key={i} x1={0} y1={0} x2={Math.cos((i / 40) * 6.283) * 120} y2={Math.sin((i / 40) * 6.283) * 160} stroke="#6f8a3a" strokeWidth={1.2} opacity={0.7} />)}
    <line x1={0} y1={0} x2={0} y2={320} stroke="#b9a77a" strokeWidth={3} />
    <ellipse rx={70} ry={92} fill="#b7a23e" /><ellipse rx={54} ry={72} fill="#1f7a5c" /><ellipse rx={38} ry={50} fill="#1e3f9a" /><ellipse cy={6} rx={22} ry={28} fill="#0d1a3a" />
  </g>
);
const Frame = ({ x, y, w, h, oval, fill }: { x: number; y: number; w: number; h: number; oval?: boolean; fill: string }) => oval
  ? <g><ellipse cx={x} cy={y} rx={w / 2 + 22} ry={h / 2 + 22} fill="url(#gilt)" /><ellipse cx={x} cy={y} rx={w / 2 + 8} ry={h / 2 + 8} fill="none" stroke="#f6e3a6" strokeWidth={3} /><ellipse cx={x} cy={y} rx={w / 2} ry={h / 2} fill={fill} /></g>
  : <g><rect x={x - w / 2 - 22} y={y - h / 2 - 22} width={w + 44} height={h + 44} fill="url(#gilt)" /><rect x={x - w / 2 - 8} y={y - h / 2 - 8} width={w + 16} height={h + 16} fill="none" stroke="#f6e3a6" strokeWidth={3} /><rect x={x - w / 2} y={y - h / 2} width={w} height={h} fill={fill} /></g>;
const Key = ({ x, y, k, a, s }: { x: number; y: number; k: number; a: number; s: S }) => (
  <g transform={`translate(${x} ${y}) rotate(${a}) scale(${k})`} fill="url(#gilt)" stroke="#6e521d" strokeWidth={1.5}>
    <circle r={26} /><circle r={12} fill={s.emerald} /><rect x={24} y={-5} width={130} height={10} /><rect x={130} y={5} width={10} height={22} /><rect x={112} y={5} width={8} height={16} />
  </g>
);

type Item = { d: number; x: number; y: number; el: (x: number, y: number) => ReactNode };

export const Wunderkammer = (props: Partial<Slots>) => {
  const s = { ...defaults, ...props };
  useFonts(['italic 900 120px Fraunces', '700 18px Syne']);
  const f = useCurrentFrame();
  const open = tween(f, 4, 58, 'drive');
  const burst = tween(f, 40, 150, 'out');
  const push = tween(f, 56, 180, 'inout');
  const rnd = (k: string) => random(`wk-${k}`);
  const items: Item[] = [];
  const fills = ['url(#lapisg)', 'url(#damaskr)', '#0b3a2d', 'url(#nacre)', s.oxblood];
  let yy = -50;
  [230, 270, 210, 250, 230].forEach((h, r) => {
    let xx = -90 + rnd(`row${r}`) * 70; let i = 0;
    while (xx < 2010) {
      const w = 150 + rnd(`w${r}-${i}`) * 210; const fill = fills[Math.floor(rnd(`f${r}-${i}`) * 5)]; const oval = rnd(`o${r}-${i}`) > 0.72;
      items.push({ d: 0.1, x: xx + w / 2, y: yy + h / 2, el: (x, y) => <Frame x={x} y={y} w={w - 44} h={h - 54} oval={oval} fill={fill} /> });
      xx += w + 16; i++;
    }
    yy += h + 14;
  });
  const kinds: [number, number, number, (x: number, y: number, k: number, i: number) => ReactNode][] = [
    [7, 0.3, 0.45, (x, y, k) => <Nautilus x={x} y={y} k={1.7 + k} s={s} />],
    [6, 0.3, 0.5, (x, y, k) => <Coral x={x} y={y} k={1.2 + k} s={s} />],
    [11, 0.5, 0.72, (x, y, k, i) => <Peony x={x} y={y} k={1.7 + k} s={s} seed={`p${i}`} />],
    [5, 0.5, 0.6, (x, y, k, i) => <Peacock x={x} y={y} k={1 + k * 0.5} a={i * 47 - 60} />],
    [9, 0.6, 0.85, (x, y, k, i) => <Butterfly x={x} y={y} k={1 + k} s={s} a={i * 31 - 40} />],
    [5, 0.82, 0.95, (x, y, k, i) => <Strand x={x - 400} y={y} w={800 + k * 300} sag={(i % 2 ? 1 : -1) * (120 + k * 120)} r={16 + k * 6} />],
    [26, 0.76, 1.0, (x, y, k) => <Pearl x={x} y={y} r={12 + k * 20} />],
    [4, 0.76, 0.9, (x, y, k, i) => <Key x={x} y={y} k={1.3 + k * 0.5} a={i * 70 - 30} s={s} />],
  ];
  kinds.forEach(([n, d0, d1, el], kind) => { for (let i = 0; i < n; i++) { const k = rnd(`k${kind}-${i}`); items.push({ d: lerp(d0, d1, rnd(`d${kind}-${i}`)), x: -40 + rnd(`x${kind}-${i}`) * 2000, y: -40 + rnd(`y${kind}-${i}`) * 1160, el: (x, y) => el(x, y, k, i) }); } });
  const layers = [0.25, 0.5, 0.75, 1].map((top, li) => items.filter((it) => it.d <= top && it.d > top - 0.25));
  const C = [960, 540];
  return (
    <AbsoluteFill style={{ background: s.emerald, overflow: 'hidden' }}>
      <svg width="0" height="0" style={{ position: 'absolute' }}>
        <defs>
          <radialGradient id="pearl" cx="35%" cy="30%" r="70%"><stop offset="0%" stopColor="#ffffff" /><stop offset="30%" stopColor={s.pearl} /><stop offset="75%" stopColor="#d6c6b0" /><stop offset="100%" stopColor="#9c8c78" /></radialGradient>
          <linearGradient id="gilt" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#6e521d" /><stop offset="35%" stopColor={s.gilt} /><stop offset="52%" stopColor="#f2d48c" /><stop offset="70%" stopColor={s.gilt} /><stop offset="100%" stopColor="#7a5c22" /></linearGradient>
          <radialGradient id="nacre" cx="40%" cy="40%" r="70%"><stop offset="0%" stopColor="#fdf6ec" /><stop offset="55%" stopColor="#e9d6c6" /><stop offset="100%" stopColor="#c9a98e" /></radialGradient>
          <linearGradient id="lapisg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={s.lapis} /><stop offset="100%" stopColor="#141f4a" /></linearGradient>
          <pattern id="damaskr" width="36" height="48" patternUnits="userSpaceOnUse"><rect width="36" height="48" fill={s.oxblood} /><path d="M18 4 C26 14 28 20 18 24 C8 20 10 14 18 4 Z M18 24 C26 34 28 40 18 44 C8 40 10 34 18 24 Z" fill="#8a2a38" /></pattern>
          <pattern id="damaskg" width="60" height="84" patternUnits="userSpaceOnUse"><path d="M30 6 C44 24 48 34 30 42 C12 34 16 24 30 6 Z M30 42 C44 60 48 70 30 78 C12 70 16 60 30 42 Z" fill="#165c48" /><circle cx="0" cy="42" r="5" fill="#165c48" /><circle cx="60" cy="42" r="5" fill="#165c48" /></pattern>
        </defs>
      </svg>
      <svg width="1920" height="1080" style={{ position: 'absolute', inset: 0, transform: `scale(${1 + push * 0.12})` }}>
        <rect width="1920" height="1080" fill="url(#damaskg)" />
        <rect width="1920" height="1080" fill="url(#vig)" />
        <defs><radialGradient id="vig" cx="50%" cy="45%" r="70%"><stop offset="40%" stopColor="#02140f" stopOpacity="0" /><stop offset="100%" stopColor="#02140f" stopOpacity="0.75" /></radialGradient></defs>
      </svg>
      {layers.map((layer, li) => {
        const d = (li + 1) / 4; const sc = 1 + push * d * d * 1.5; const spread = lerp(0.82, 1, burst);
        return (
          <svg key={li} width="1920" height="1080" style={{ position: 'absolute', inset: 0, transform: `scale(${sc})`, filter: `blur(${(push * d * d * 7).toFixed(2)}px) drop-shadow(0 18px 24px rgba(0,0,0,0.35))` }}>
            {layer.map((it, i) => <g key={i}>{it.el(C[0] + (it.x - C[0]) * spread, C[1] + (it.y - C[1]) * spread)}</g>)}
          </svg>
        );
      })}
      <div style={{ position: 'absolute', left: '50%', top: '50%', transform: `translate(-50%, -50%) scale(${lerp(0.6, 1, tween(f, 146, 166, 'out'))})`, opacity: tween(f, 146, 160), padding: '42px 86px', textAlign: 'center', background: s.emerald, border: `10px solid ${s.gilt}`, borderRadius: 80, boxShadow: `0 0 0 4px #f2d48c inset, 0 30px 80px rgba(0,0,0,0.5)` }}>
        <div style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: 18, letterSpacing: '0.5em', textTransform: 'uppercase', color: '#f2d48c', marginBottom: 14 }}>{s.house}</div>
        <div style={{ fontFamily: 'Fraunces', fontStyle: 'italic', fontWeight: 900, fontVariationSettings: "'WONK' 1, 'SOFT' 0, 'opsz' 144", fontSize: 120, lineHeight: 1, color: s.pearl, whiteSpace: 'nowrap' }}>{s.claim}</div>
      </div>
      {[-1, 1].map((m) => (
        <div key={m} style={{ position: 'absolute', top: 0, bottom: 0, width: 960, left: m < 0 ? 0 : 960, transformOrigin: m < 0 ? '0% 50%' : '100% 50%', transform: `perspective(2400px) rotateY(${m * -104 * open}deg)`, background: `linear-gradient(${m < 0 ? 90 : 270}deg, #0b3a2d, ${s.emerald})`, boxShadow: `inset 0 0 0 26px #0b3a2d, inset 0 0 0 32px ${s.gilt}, inset 0 0 0 110px #0d4334, inset 0 0 0 116px ${s.gilt}, inset 0 0 0 150px #0b3a2d, inset 0 0 0 154px #f2d48c`, opacity: open > 0.97 ? 0 : 1 }}>
          <div style={{ position: 'absolute', top: 500, [m < 0 ? 'right' : 'left']: 60, width: 44, height: 80, borderRadius: 22, background: 'linear-gradient(135deg, #f2d48c, #7a5c22)' }} />
        </div>
      ))}
      <Finish grain={0.05} vignette={0.3} tint="#06120d" />
    </AbsoluteFill>
  );
};
