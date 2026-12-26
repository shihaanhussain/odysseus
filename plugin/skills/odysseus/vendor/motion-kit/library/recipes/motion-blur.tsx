// Camera blur: averages several moments inside one frame, the way an open shutter does. It is not a blur filter.
// Wrap only the fast part and set `during`: every sample draws the children again. Children must be opaque.
// Steps in the smear mean too few samples: 16 suits most moves, 32 an object crossing the frame.
// Do not wrap 3D canvases in many samples; blur those in the 3D scene or render them apart.
import type { ReactNode } from 'react';
import { AbsoluteFill, Freeze, useCurrentFrame } from 'remotion';

export const MotionBlur = ({ children, during, samples = 16, shutter = 180 }: {
  children: ReactNode; /** first and last frame that need it */ during: [number, number]; samples?: 4 | 8 | 16 | 32; /** degrees; 180 is the film norm */ shutter?: number;
}) => {
  const f = useCurrentFrame();
  if (f < during[0] || f > during[1]) return <AbsoluteFill>{children}</AbsoluteFill>;
  const moment = (i: number) => Math.max(0, f - ((shutter / 360) * (samples - 1 - i)) / samples);
  // Averaged in pairs, then pairs of pairs. Stacking many faint layers instead would round off and tint flat colours.
  const average = (a: number, n: number): ReactNode => n === 1 ? <Freeze frame={moment(a)}>{children}</Freeze> : (
    <>
      <AbsoluteFill style={{ isolation: 'isolate' }}>{average(a, n / 2)}</AbsoluteFill>
      <AbsoluteFill style={{ isolation: 'isolate', opacity: 0.5 }}>{average(a + n / 2, n / 2)}</AbsoluteFill>
    </>
  );
  return <AbsoluteFill data-umd-blur style={{ isolation: 'isolate' }}>{average(0, samples)}</AbsoluteFill>;
};
