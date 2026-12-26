// Caret grows into the ground: a typing caret stops blinking, stretches to full height, then widens into the next ground.
// Put the caret where the eye already is: after the last typed character. `to` must sit on the same colour.
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { Layer, lerp, tween, type JoinProps } from './kit';

export const CaretGrowsGround = ({ x, y, w, h, color, from, to, at, frames = 24, blink = 16, idleFrom = 0 }: JoinProps & {
  /** left */ x: number; /** top */ y: number; w: number; h: number; color: string; /** frames per half blink */ blink?: number;
  /** last typed frame: a caret is solid while typing and blinks only after it */ idleFrom?: number;
}) => {
  const f = useCurrentFrame();
  const { width: W, height: H } = useVideoConfig();
  if (f >= at + frames) return <Layer>{to}</Layer>;
  const tall = tween(f, at, at + frames * 0.55, 'inout');
  const wide = tween(f, at + frames * 0.3, at + frames, 'inout'); // starts before the height has finished
  const on = f < idleFrom || f >= at - blink || Math.floor((at - f) / blink) % 2 === 0; // solid just before it moves
  const top = lerp(y, 0, tall);
  const left = lerp(x, 0, wide);
  return (
    <Layer>
      {from}
      {on && <div style={{ position: 'absolute', left, top, width: lerp(x + w, W, wide) - left, height: lerp(y + h, H, tall) - top, background: color }} />}
    </Layer>
  );
};
