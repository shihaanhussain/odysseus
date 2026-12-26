// Object wipe: something from the product crosses close to the lens, and the next scene is behind it.
// The object must be at least as tall as the frame; the swap hides along its centre line.
import type { ReactNode } from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { Layer, lerp, tween, type JoinProps } from './kit';

export const ObjectWipe = ({ object, size, from, to, at, frames = 20, direction = 'right', tilt = 0 }: JoinProps & {
  object: ReactNode; /** width of the object in px */ size: number; direction?: 'left' | 'right'; /** degrees it leans while moving */ tilt?: number;
}) => {
  const f = useCurrentFrame();
  const { width: W, height: H } = useVideoConfig();
  if (f < at) return <Layer>{from}</Layer>;
  if (f >= at + frames) return <Layer>{to}</Layer>;
  const lean = Math.abs(Math.tan((tilt * Math.PI) / 180)) * H; // a leaning object needs a longer run
  const run = (size + lean) / 2 + 20;
  const t = tween(f, at, at + frames, 'inout');
  const x = direction === 'right' ? lerp(-run, W + run, t) : lerp(W + run, -run, t);
  const k = Math.tan((tilt * Math.PI) / 180) * (H / 2);
  const side = direction === 'right' ? -W : W * 2;
  return (
    <Layer>
      {from}
      <Layer style={{ clipPath: `polygon(${side}px 0, ${x + k}px 0, ${x - k}px ${H}px, ${side}px ${H}px)` }}>{to}</Layer>
      <div style={{ position: 'absolute', left: x - size / 2, top: 0, width: size, height: H, transform: `rotate(${tilt}deg)` }}>{object}</div>
    </Layer>
  );
};
