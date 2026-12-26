// Droste salon (measured, unfathomable): an ultramarine salon in one-point perspective. On the far wall, under a
// brass picture light, hangs a painting of this very room, with the same viewer at the same bench, and in it the room
// again. The camera pushes into the painting without end: the push is exact, because the painting is the whole frame
// scaled by K, so after one level the picture is identical and the move loops seamlessly.
// Slots: claim, house, palette (ultramarine, gilt, parquet, velvet, cream). Light: 2d: one warm picture light, dim fill.
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { useFonts } from './kit';
import { Finish } from './shader';

export const defaults = { claim: 'There is always another room.', house: 'The Cadmus Collection', ultramarine: '#2a3888', gilt: '#c9a14a', parquet: '#a8743f', velvet: '#6e1f2a', cream: '#efe6d2' };
export type Slots = typeof defaults;

const K = 4; const CX = 720; const CY = 295; // the painting is the frame scaled by 1/K, its corner at CX, CY
const FX = CX / (1 - 1 / K); const FY = CY / (1 - 1 / K); // the point the push holds still
const VP = [960, 430];
const toVP = (x0: number, y0: number, x: number) => VP[1] + ((y0 - VP[1]) * (x - VP[0])) / (x0 - VP[0]);
const quad = (pts: number[][]) => pts.map((p) => p.join(',')).join(' ');

const Room = ({ s, depth, id }: { s: typeof defaults; depth: number; id: string }) => {
  const planks = Array.from({ length: 17 }, (_, i) => 520 + i * 55);
    const sideFrame = (x1: number, x2: number) => { const t1 = toVP(x1, 290, x2); const b1 = toVP(x1, 620, x2); return [[x1, 290], [x2, t1], [x2, b1], [x1, 620]]; };
  const L = sideFrame(150, 380); const R = L.map(([x, y]) => [1920 - x, y]);
  const inset = (q: number[][], k: number) => { const cx = q.reduce((a, p) => a + p[0], 0) / 4; const cy = q.reduce((a, p) => a + p[1], 0) / 4; return q.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]); };
  return (
    <g>
      <rect width="1920" height="1080" fill={`url(#${id}-wall)`} />
      <polygon points={quad([[284, 0], [1636, 0], [1400, 150], [520, 150]])} fill="#cdbfa2" />
      <polygon points={quad([[284, 0], [1636, 0], [1400, 150], [520, 150]])} fill="url(#ceilshade)" />
      <polygon points={quad([[0, 0], [284, 0], [520, 150], [520, 800], [187, 1080], [0, 1080]])} fill="#19225f" />
      <polygon points={quad([[1920, 0], [1636, 0], [1400, 150], [1400, 800], [1733, 1080], [1920, 1080]])} fill="#19225f" />
      <polygon points={quad([[0, toVP(520, 640, 0)], [520, 640], [520, 800], [187, 1080], [0, 1080]])} fill="#10174a" />
      <polygon points={quad([[1920, toVP(520, 640, 0)], [1400, 640], [1400, 800], [1733, 1080], [1920, 1080]])} fill="#10174a" />
      <rect x="520" y="150" width="880" height="490" fill="url(#damask)" opacity={0.5} />
      <rect x="520" y="640" width="880" height="160" fill="#141c55" />
      {[0, 1, 2, 3].map((i) => <rect key={i} x={548 + i * 212} y={662} width={188} height={116} fill="none" stroke="#2c3da3" strokeWidth={3} />)}
      <line x1="520" y1="640" x2="1400" y2="640" stroke={s.cream} strokeWidth={6} />
      <line x1="0" y1={toVP(520, 640, 0)} x2="520" y2="640" stroke={s.cream} strokeWidth={5} opacity={0.85} />
      <line x1="1920" y1={toVP(520, 640, 0)} x2="1400" y2="640" stroke={s.cream} strokeWidth={5} opacity={0.85} />
      <rect x="520" y="150" width="880" height="22" fill={s.cream} /><rect x="520" y="172" width="880" height="8" fill="#0f1650" opacity={0.35} />
      <polygon points={quad([[520, 800], [1400, 800], [1733, 1080], [187, 1080]])} fill={s.parquet} />
      {planks.slice(0, -1).map((x, i) => { const k = (1080 - VP[1]) / (800 - VP[1]); const x2 = planks[i + 1]; return <polygon key={x} points={quad([[x, 800], [x2, 800], [VP[0] + (x2 - VP[0]) * k, 1080], [VP[0] + (x - VP[0]) * k, 1080]])} fill={['#a8743f', '#986636', '#b37f48', '#a06d3a'][i % 4]} stroke="#6e4824" strokeWidth={1} />; })}
      <ellipse cx="960" cy="850" rx="330" ry="70" fill="#ffd9a0" opacity={0.12} />
      <polygon points={quad([[870, 800], [1050, 800], [1118, 1080], [802, 1080]])} fill={s.velvet} />
      <polygon points={quad([[880, 800], [1040, 800], [1100, 1080], [820, 1080]])} fill="none" stroke={s.gilt} strokeWidth={2} opacity={0.7} />
      <polygon points={quad([[0, 1080], [520, 800], [1400, 800], [1920, 1080]])} fill="url(#floorshade)" />
      {[L, R].map((q, i) => <g key={i}><polygon points={quad(q)} fill={`url(#${id}-gilt)`} /><polygon points={quad(inset(q, 0.84))} fill="#2a2416" /><polygon points={quad(inset(q, 0.8))} fill={i ? 'url(#scape2)' : 'url(#scape1)'} /></g>)}
      <ellipse cx="960" cy="420" rx="420" ry="300" fill="url(#lamp)" />
      <rect x={CX - 30} y={CY - 30} width={1920 / K + 60} height={1080 / K + 60} fill={`url(#${id}-gilt)`} />
      <rect x={CX - 14} y={CY - 14} width={1920 / K + 28} height={1080 / K + 28} fill="none" stroke="#f6e3a6" strokeWidth={3} opacity={0.7} />
      <rect x={CX - 6} y={CY - 6} width={1920 / K + 12} height={1080 / K + 12} fill="#3a2c12" />
      <clipPath id={`${id}-canvas`}><rect x={CX} y={CY} width={1920 / K} height={1080 / K} /></clipPath>
      <g clipPath={`url(#${id}-canvas)`}>
        {depth > 0 ? <g transform={`translate(${CX} ${CY}) scale(${1 / K})`}><Room s={s} depth={depth - 1} id={`${id}x`} /></g> : <rect x={CX} y={CY} width={1920 / K} height={1080 / K} fill="#1a2775" />}
      </g>
      <rect x={CX + 120} y={CY - 52} width={240} height={10} rx={4} fill="#b48a3c" />
      <rect x="1262" y="470" width="92" height="58" fill={s.cream} />
      {[0, 1, 2].map((i) => <rect key={i} x="1272" y={482 + i * 12} width={i === 2 ? 40 : 70} height="4" fill="#3a3a4a" opacity={0.7} />)}
      <g fill={s.velvet}><rect x="850" y="752" width="220" height="30" rx="12" /><rect x="862" y="780" width="8" height="34" fill="#2a1a10" /><rect x="1050" y="780" width="8" height="34" fill="#2a1a10" /></g>
      <path d="M792 838 L794 790 L788 788 C780 760 776 722 778 700 C780 688 790 682 798 680 L800 672 C794 668 792 660 794 652 C796 642 804 638 810 638 C818 638 825 644 826 652 C828 661 825 668 819 672 L821 680 C830 682 840 688 842 700 C845 724 841 760 833 788 L826 790 L828 838 L818 838 L812 796 L808 796 L802 838 Z" fill="#1b1920" />
      <path d="M821 682 C830 684 838 690 840 700" stroke="#ffd9a0" strokeWidth={2} fill="none" opacity={0.5} />
      <rect width="1920" height="1080" fill="url(#roomlight)" />
      <defs>
        <linearGradient id={`${id}-wall`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#1c2b86" /><stop offset="55%" stopColor={s.ultramarine} /><stop offset="100%" stopColor="#1a2775" /></linearGradient>
        <linearGradient id={`${id}-gilt`} x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#8a6a2a" /><stop offset="35%" stopColor={s.gilt} /><stop offset="50%" stopColor="#f1d58b" /><stop offset="70%" stopColor={s.gilt} /><stop offset="100%" stopColor="#6e521d" /></linearGradient>
      </defs>
    </g>
  );
};

export const DrosteSalon = (props: Partial<Slots>) => {
  const s = { ...defaults, ...props };
  useFonts(['500 30px Cormorant', 'italic 300 66px Cormorant', '500 14px Inter']);
  const f = useCurrentFrame();
  const phase = ((f / 180) * 1.5) % 1;
  const z = K ** phase;
  const title = Math.min(1, Math.max(0, (f - 138) / 22));
  return (
    <AbsoluteFill style={{ background: '#121b58' }}>
      <svg width="1920" height="1080" style={{ position: 'absolute', inset: 0 }}>
        <defs>
          <radialGradient id="lamp" cx="50%" cy="30%" r="60%"><stop offset="0%" stopColor="#ffd9a0" stopOpacity="0.32" /><stop offset="100%" stopColor="#ffd9a0" stopOpacity="0" /></radialGradient>
          <linearGradient id="ceilshade" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#000" stopOpacity="0.18" /><stop offset="100%" stopColor="#000" stopOpacity="0" /></linearGradient>
          <linearGradient id="floorshade" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#1a0e05" stopOpacity="0.35" /><stop offset="100%" stopColor="#1a0e05" stopOpacity="0" /></linearGradient>
          <radialGradient id="roomlight" cx="50%" cy="42%" r="70%"><stop offset="35%" stopColor="#05081e" stopOpacity="0" /><stop offset="100%" stopColor="#05081e" stopOpacity="0.62" /></radialGradient>
          <pattern id="damask" width="44" height="60" patternUnits="userSpaceOnUse"><path d="M22 6 C30 18 34 24 22 30 C10 24 14 18 22 6 Z M22 30 C30 42 34 48 22 54 C10 48 14 42 22 30 Z" fill="#3a4aa0" /><circle cx="0" cy="30" r="3" fill="#3a4aa0" /><circle cx="44" cy="30" r="3" fill="#3a4aa0" /></pattern>
          <linearGradient id="scape1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#c9b27e" /><stop offset="55%" stopColor="#8f7b52" /><stop offset="56%" stopColor="#4c5a3a" /><stop offset="100%" stopColor="#2c3424" /></linearGradient>
          <linearGradient id="scape2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7d8fa0" /><stop offset="60%" stopColor="#b9a98a" /><stop offset="61%" stopColor="#3d4a52" /><stop offset="100%" stopColor="#1f262c" /></linearGradient>
        </defs>
        <g transform={`translate(${FX} ${FY}) scale(${z}) translate(${-FX} ${-FY})`}><Room s={s} depth={4} id="r" /></g>
      </svg>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 300, background: 'linear-gradient(rgba(12,16,52,0), rgba(12,16,52,0.8))', opacity: title }} />
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 96, textAlign: 'center', color: s.cream, opacity: title }}>
        <div style={{ fontFamily: 'Cormorant', fontStyle: 'italic', fontWeight: 300, fontSize: 66 }}>{s.claim}</div>
        <div style={{ fontFamily: 'Inter', fontWeight: 500, fontSize: 14, letterSpacing: '0.42em', textTransform: 'uppercase', marginTop: 18, opacity: 0.75 }}>{s.house}</div>
      </div>
      <Finish grain={0.05} vignette={0.42} tint="#0a0d2a" />
    </AbsoluteFill>
  );
};
