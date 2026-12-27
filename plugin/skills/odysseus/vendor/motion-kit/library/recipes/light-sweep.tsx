// Light sweep: a soft bar of light crosses the frame, and the next scene (or the product's next state) is lit behind its
// bright core. Use it where light is the world: studio products, glass, metal. The bar adds light (screen blend), so the
// seam between the two scenes hides inside its brightest part. One pass per join.
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { Layer, lerp, tween, type JoinProps } from './kit';

export const LightSweep = ({ from, to, at, frames = 18, angle = 20, width = 0.18, color = '#fff6e8', strength = 0.85 }: JoinProps & {
  /** degrees the bar leans from vertical; 15 to 25 reads as studio light */ angle?: number;
  /** bar width as a share of the frame width */ width?: number;
  color?: string; /** 0 to 1 */ strength?: number;
}) => {
  const f = useCurrentFrame();
  const { width: W, height: H } = useVideoConfig();
  if (f < at) return <Layer>{from}</Layer>;
  if (f >= at + frames) return <Layer>{to}</Layer>;
  const bw = width * W;
  const lean = Math.tan((angle * Math.PI) / 180) * (H / 2); // the bar's centre line, top and bottom, either side of x
  const x = lerp(-bw - Math.abs(lean), W + bw + Math.abs(lean), tween(f, at, at + frames, 'inout'));
  const clip = `polygon(${-W}px 0, ${x + lean}px 0, ${x - lean}px ${H}px, ${-W}px ${H}px)`;
  return (
    <Layer>
      {from}
      <AbsoluteFill style={{ clipPath: clip }}>{to}</AbsoluteFill>
      <div style={{ position: 'absolute', left: x - bw, top: -H * 0.25, width: bw * 2, height: H * 1.5, transform: `rotate(${angle}deg)`, mixBlendMode: 'screen', opacity: strength,
        background: `linear-gradient(90deg, transparent 0%, ${color}22 25%, ${color} 50%, ${color}22 75%, transparent 100%)` }} />
    </Layer>
  );
};
