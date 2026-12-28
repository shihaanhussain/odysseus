// Ink bleed: ink spreads from a point with a turbulent, feathered edge until it covers the frame, and shot B begins on the
// ink's colour (so `to` must start on exactly `color`). The spread slows as it grows; the edge comes from a fixed-seed
// SVG turbulence, never a hard circle. A few satellite drops join the main blot, as ink does on paper.
import { useId } from 'react';
import { random, useCurrentFrame, useVideoConfig } from 'remotion';
import { coverRadius, Layer, type JoinProps } from './kit';

export const InkBleed = ({ from, to, at, frames = 36, origin = [0.5, 0.5], seed = 3, color = '#111111' }: JoinProps & {
  /** where the ink lands, as a share of width and height */ origin?: [number, number];
  /** turbulence seed: change it for a different edge */ seed?: number; color?: string;
}) => {
  const f = useCurrentFrame();
  const { width: W, height: H } = useVideoConfig();
  const id = `umd-ink-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  if (f < at) return <Layer>{from}</Layer>;
  if (f >= at + frames) return <Layer>{to}</Layer>;
  // fast at first and slowing as it spreads, but still visibly growing until the end: the frame is covered near the last frames
  const u = (f - at) / frames;
  const t = 1 - (1 - u) ** 1.6;
  const [x, y] = [origin[0] * W, origin[1] * H];
  const R = coverRadius(x, y, W, H) * 1.15;
  const r = R * t;
  const drops = Array.from({ length: 5 }, (_, i) => {
    const ang = random(`ink-a-${seed}-${i}`) * Math.PI * 2;
    const at2 = r * (0.85 + random(`ink-d-${seed}-${i}`) * 0.35);
    return { cx: x + Math.cos(ang) * at2, cy: y + Math.sin(ang) * at2, rr: r * (0.12 + random(`ink-r-${seed}-${i}`) * 0.18) };
  });
  return (
    <Layer>
      {from}
      <svg width={W} height={H} style={{ position: 'absolute', inset: 0 }}>
        <defs>
          <filter id={id} x="-20%" y="-20%" width="140%" height="140%">
            <feTurbulence type="fractalNoise" baseFrequency={0.009} numOctaves={4} seed={seed} result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale={40 + 90 * t} xChannelSelector="R" yChannelSelector="G" result="d" />
            <feGaussianBlur in="d" stdDeviation={2.5} />
          </filter>
        </defs>
        <g filter={`url(#${id})`} fill={color}>
          <circle cx={x} cy={y} r={r} />
          {drops.map((d, i) => <circle key={i} cx={d.cx} cy={d.cy} r={d.rr} />)}
        </g>
      </svg>
    </Layer>
  );
};
