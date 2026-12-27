// Push through type: the camera flies through the hole in a letter and the next scene is on the other side.
// Choose a word whose letter has a closed counter (o, e, a, d, 0). Let the word be read before `at`.
import { useCurrentFrame, useVideoConfig } from 'remotion';
import type { ReactNode } from 'react';
import { Layer, counterOf, measure, tween, zoom, type TypeStyle } from './kit';

export const PushThroughType = ({ text, letter, style, color, x, y, ground, around, to, at, frames = 30 }: {
  text: string; /** index of the letter to pass through */ letter: number; style: TypeStyle; color: string;
  /** centre of the line */ x: number; /** baseline */ y: number; ground: string; /** the rest of the outgoing scene; it moves with the camera */ around?: ReactNode; to: ReactNode; at: number; frames?: number;
}) => {
  const f = useCurrentFrame();
  const { width: W, height: H } = useVideoConfig();
  if (f >= at + frames) return <Layer>{to}</Layer>;
  const line = measure(text, style);
  const left = x - line.width / 2;
  const hole = counterOf(text[letter], style);
  const cx = left + measure(text.slice(0, letter), style).width + hole.x;
  const cy = y + hole.y;
  // large enough for the farthest corner to sit inside the ellipse
  const end = 1.1 * Math.max(...[[0, 0], [W, 0], [0, H], [W, H]].map(([a, b]) => Math.hypot((a - cx) / hole.rx, (b - cy) / hole.ry)));
  const p = tween(f, at, at + frames, 'drive');
  const s = zoom(1, end, p);
  const lit = tween(f, at - 8, at + 4, 'inout') * 1.08; // the next scene lights up inside the letter first
  return (
    <Layer style={{ background: ground }}>
      {lit > 0 && (
        <Layer style={{ clipPath: `ellipse(${hole.rx * s * lit}px ${hole.ry * s * lit}px at ${cx}px ${cy}px)` }}>
          <Layer style={{ transform: `scale(${zoom(1.25, 1, p)})`, transformOrigin: `${cx}px ${cy}px` }}>{to}</Layer>
        </Layer>
      )}
      <div style={{ position: 'absolute', left: 0, top: 0, width: W, height: H, transform: `scale(${s})`, transformOrigin: `${cx}px ${cy}px` }}>
        {around}
        <div data-umd-text={text} style={{ position: 'absolute', left, top: y - line.baseline, lineHeight: 1.25, whiteSpace: 'pre', fontFamily: style.font, fontSize: style.size, fontWeight: style.weight ?? 600, letterSpacing: `${style.track ?? 0}em`, color }}>{text}</div>
      </div>
    </Layer>
  );
};
