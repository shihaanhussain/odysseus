// Whip-pan pair: shot A ends on a fast pan and shot B starts on the same pan, the same way at the same speed. The cut sits
// on the fastest, most blurred frame, so the eye rides one move. The blur is a real shutter: several moments of the pan are
// averaged inside each frame of the join, and only those frames. The edges are mirrored, so a moving shot never shows
// the empty space beside it.
import type { ReactNode } from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { Layer, type JoinProps } from './kit';

type Direction = 'left' | 'right' | 'up' | 'down';
const AXIS: Record<Direction, [number, number]> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

export const WhipPanPair = ({ from, to, at, frames = 8, direction = 'left', travel = 1600, samples = 16, shutter = 180 }: JoinProps & {
  /** the way the picture moves */ direction?: Direction;
  /** px the picture travels over the whole join; 1,000 to 2,000 at 1080p */ travel?: number;
  samples?: 4 | 8 | 16 | 32; /** degrees; 180 is the film norm */ shutter?: number;
}) => {
  const f = useCurrentFrame();
  if (f < at) return <Layer>{from}</Layer>;
  if (f >= at + frames) return <Layer>{to}</Layer>;
  const [dx, dy] = AXIS[direction];
  const mirror = `scale(${dx ? -1 : 1}, ${dy ? -1 : 1})`;
  // one symmetric ease over the whole join (a half cosine): A builds speed from its first frame, B slows to rest, and the
  // cut sits at peak speed. A steeper curve would leave A almost still and read as a blurred cut, not a whip.
  const shot = (time: number) => {
    const t = Math.min(1, Math.max(0, (time - at) / frames));
    const travelled = ((1 - Math.cos(Math.PI * t)) / 2) * travel;
    const first = t < 0.5;
    const off = first ? travelled : travelled - travel;
    const node = first ? from : to;
    return (
      <AbsoluteFill style={{ transform: `translate(${dx * off}px, ${dy * off}px)` }}>
        <AbsoluteFill>{node}</AbsoluteFill>
        <AbsoluteFill style={{ transform: `translate(${-dx * 100}%, ${-dy * 100}%) ${mirror}` }}>{node}</AbsoluteFill>
        <AbsoluteFill style={{ transform: `translate(${dx * 100}%, ${dy * 100}%) ${mirror}` }}>{node}</AbsoluteFill>
      </AbsoluteFill>
    );
  };
  const moment = (i: number) => f - ((shutter / 360) * (samples - 1 - i)) / samples;
  // averaged in pairs, then pairs of pairs, so flat colours stay exact
  const average = (a: number, n: number): ReactNode => n === 1 ? shot(moment(a)) : (
    <>
      <AbsoluteFill style={{ isolation: 'isolate' }}>{average(a, n / 2)}</AbsoluteFill>
      <AbsoluteFill style={{ isolation: 'isolate', opacity: 0.5 }}>{average(a + n / 2, n / 2)}</AbsoluteFill>
    </>
  );
  return <AbsoluteFill data-umd-blur style={{ overflow: 'hidden', isolation: 'isolate' }}>{average(0, samples)}</AbsoluteFill>;
};
