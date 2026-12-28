// Torn paper: shot A, printed on paper, tears along a jagged edge; the two pieces pull apart with a pale fibre rim and a
// cast shadow, and shot B is underneath. The edge is seeded noise, so it never repeats and every render is the same.
import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from 'remotion';
import { Layer, tween, type JoinProps } from './kit';

type Pt = [number, number];

export const TornPaper = ({ from, to, at, frames = 22, edge = 'diagonal', seed = 'tear', shadow = 0.35, fibre = '#f7f3ea', spread = 0.75 }: JoinProps & {
  edge?: 'vertical' | 'horizontal' | 'diagonal'; seed?: string;
  /** 0 to 1: darkness of the shadow under the lifted pieces */ shadow?: number; fibre?: string;
  /** how far the pieces travel, as a share of the frame */ spread?: number;
}) => {
  const f = useCurrentFrame();
  const { width: W, height: H } = useVideoConfig();
  if (f < at) return <Layer>{from}</Layer>;
  if (f >= at + frames) return <Layer>{to}</Layer>;
  const t = tween(f, at, at + frames, 'inout');
  // the tear line, from one side of the frame to the other, with small teeth and a few larger bites
  const flip = edge === 'horizontal';
  const [a, b]: [Pt, Pt] = edge === 'vertical' ? [[W * 0.5, -40], [W * 0.5, H + 40]] : edge === 'horizontal' ? [[-40, H * 0.5], [W + 40, H * 0.5]] : [[W * 0.62, -40], [W * 0.38, H + 40]];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const steps = Math.ceil(len / 22);
  const nx = -(b[1] - a[1]) / len; const ny = (b[0] - a[0]) / len; // normal to the tear
  const line: Pt[] = Array.from({ length: steps + 1 }, (_, i) => {
    const u = i / steps;
    const tooth = (random(`${seed}-t-${i}`) - 0.5) * 18 + (random(`${seed}-b-${i}`) > 0.86 ? (random(`${seed}-s-${i}`) - 0.5) * 60 : 0);
    return [a[0] + (b[0] - a[0]) * u + nx * tooth, a[1] + (b[1] - a[1]) * u + ny * tooth];
  });
  const shift = (pts: Pt[], d: number): Pt[] => pts.map(([x, y]) => [x + nx * d, y + ny * d]);
  const far = 3 * Math.max(W, H);
  const poly = (pts: Pt[], side: 1 | -1) => {
    const out: Pt[] = [...pts, [pts[pts.length - 1][0] + nx * far * side, pts[pts.length - 1][1] + ny * far * side], [pts[0][0] + nx * far * side, pts[0][1] + ny * far * side]];
    return `polygon(${out.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(', ')})`;
  };
  const piece = (side: 1 | -1, turn: number) => {
    const away = side * t * spread * (flip ? H : W);
    const move = `translate(${nx * away}px, ${ny * away}px) rotate(${side * turn * t}deg) scale(${1 + 0.03 * t})`;
    return (
      <AbsoluteFill style={{ transform: move, filter: `drop-shadow(0 ${14 * t}px ${26 * t}px rgba(0,0,0,${shadow}))` }}>
        <AbsoluteFill style={{ clipPath: poly(shift(line, -6 * side), side), background: fibre }} />
        <AbsoluteFill style={{ clipPath: poly(line, side) }}>{from}</AbsoluteFill>
      </AbsoluteFill>
    );
  };
  return (
    <Layer>
      {to}
      {piece(-1, 5)}
      {piece(1, 3)}
    </Layer>
  );
};
