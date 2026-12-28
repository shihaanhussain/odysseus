// Surface becomes the ground: the camera rolls and falls into a flat face (a field, a button, a lid) until it fills the frame.
// `face` is the largest empty circle on that face. `to` must sit on the face's exact colour, or the last frame will jump.
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { Layer, lerp, tween, zoom, type JoinProps } from './kit';

export const SurfaceBecomesGround = ({ face, roll = 28, from, to, at, frames = 28 }: JoinProps & {
  face: { x: number; y: number; r: number }; /** degrees the camera rolls on the way in */ roll?: number;
}) => {
  const f = useCurrentFrame();
  const { width: W, height: H } = useVideoConfig();
  if (f < at) return <Layer>{from}</Layer>;
  if (f >= at + frames) return <Layer>{to}</Layer>;
  const end = (Math.hypot(W, H) / 2 / face.r) * 1.04;
  const s = zoom(1, end, tween(f, at, at + frames, 'fall'));
  const k = (s - 1) / (end - 1);
  const turn = roll * tween(f, at, at + frames * 0.9, 'inout');
  return (
    <Layer>
      <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: H, transformOrigin: `${face.x}px ${face.y}px`, transform: `translate(${lerp(0, W / 2 - face.x, k)}px, ${lerp(0, H / 2 - face.y, k)}px) rotate(${turn}deg) scale(${s})` }}>{from}</div>
    </Layer>
  );
};
