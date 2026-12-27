// Camera into card: the camera flies into a card until its picture is the world.
// `reverse` does the opposite: a full-frame scene turns out to be a card in a larger one.
import type { ReactNode } from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { Layer, tween, zoom } from './kit';

export const CameraIntoCard = ({ card, world, picture, at, frames = 26, reverse = false }: {
  /** where the card sits in `world`, left and top */ card: { x: number; y: number; w: number; h: number; radius: number };
  /** the scene around the card; leave the card's place empty */ world: ReactNode; /** full-frame scene shown in the card */ picture: ReactNode;
  at: number; frames?: number; reverse?: boolean;
}) => {
  const f = useCurrentFrame();
  const { width: W, height: H } = useVideoConfig();
  const t = tween(f, at, at + frames, 'drive');
  const p = reverse ? 1 - t : t;
  if (p === 1) return <Layer>{picture}</Layer>;
  const end = Math.max(W / card.w, H / card.h);
  const s = zoom(1, end, p);
  const cx = card.x + card.w / 2;
  const cy = card.y + card.h / 2;
  // the one point that does not move while the card grows to the full frame
  const fx = (W / 2 - end * cx) / (1 - end);
  const fy = (H / 2 - end * cy) / (1 - end);
  const w = card.w * s;
  const h = card.h * s;
  const left = fx + s * (card.x - fx);
  const top = fy + s * (card.y - fy);
  return (
    <Layer>
      <Layer style={{ overflow: 'visible', transform: `scale(${s})`, transformOrigin: `${fx}px ${fy}px` }}>{world}</Layer>
      <div style={{ position: 'absolute', left, top, width: w, height: h, borderRadius: card.radius * s * (1 - p), overflow: 'hidden' }}>
        <div style={{ position: 'absolute', left: (w - W) / 2, top: (h - H) / 2, width: W, height: H, transform: `scale(${s / end})` }}>{picture}</div>
      </div>
    </Layer>
  );
};
