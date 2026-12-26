// Rack focus: in one frame, focus moves from a near plane (`from`, drawn in front, with a transparent ground) to a far plane
// (`to`, the scene behind). The near plane goes soft as the far one sharpens, and the picture grows a little, as a real lens
// breathes when it refocuses. Both planes stay in the picture; only what is sharp changes, and never both at once.
// The far plane is padded with mirrored copies while it is soft, so its edges blur into its own colours, not into black.
import type { ReactNode } from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { Layer, tween, type JoinProps } from './kit';

export const RackFocus = ({ from, to, at, frames = 20, maxBlur = 24, breathe = 0.03 }: JoinProps & {
  /** px of blur on the plane that is out of focus */ maxBlur?: number;
  /** how much the picture grows as focus moves far: 0.02 to 0.04 */ breathe?: number;
}) => {
  const f = useCurrentFrame();
  const t = tween(f, at, at + frames, 'inout');
  const blur = (px: number) => (px > 0.3 ? `blur(${px}px)` : undefined);
  const far = maxBlur * (1 - t);
  // eight mirrored neighbours around the far plane: blur reaches into matching colour at every edge
  const padded = (node: ReactNode) => far <= 0.3 ? node : (
    <>
      {[-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => (
        <AbsoluteFill key={`${i}${j}`} style={{ transform: `translate(${i * 100}%, ${j * 100}%) scale(${i ? -1 : 1}, ${j ? -1 : 1})` }}>{node}</AbsoluteFill>
      )))}
    </>
  );
  return (
    <Layer>
      <AbsoluteFill style={{ transform: `scale(${1 + breathe * t})` }}>
        <AbsoluteFill style={{ filter: blur(far) }}>{padded(to)}</AbsoluteFill>
        <AbsoluteFill style={{ filter: blur(maxBlur * t) }}>{from}</AbsoluteFill>
      </AbsoluteFill>
    </Layer>
  );
};
