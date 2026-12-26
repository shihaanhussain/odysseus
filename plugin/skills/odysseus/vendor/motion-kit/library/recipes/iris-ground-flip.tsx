// Iris ground flip: a dot the viewer is already looking at (a full stop, the motif) grows into the next ground.
// The dot belongs to this recipe: do not draw it again in `from`. `to` must sit on the same colour. Use at a turn in the story.
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { Layer, coverRadius, tween, zoom, type JoinProps } from './kit';

export const IrisGroundFlip = ({ x, y, r, color, from, to, at, frames = 14, showFrom = 0 }: JoinProps & {
  x: number; y: number; /** radius at rest */ r: number; color: string; /** frame the dot lands */ showFrom?: number;
}) => {
  const f = useCurrentFrame();
  const { width: W, height: H } = useVideoConfig();
  if (f >= at + frames) return <Layer>{to}</Layer>;
  const size = zoom(r, coverRadius(x, y, W, H) + 2, tween(f, at, at + frames, 'inout')) * tween(f, showFrom, showFrom + 10);
  return (
    <Layer>
      {from}
      <div style={{ position: 'absolute', left: x - size, top: y - size, width: size * 2, height: size * 2, borderRadius: '50%', background: color }} />
    </Layer>
  );
};
