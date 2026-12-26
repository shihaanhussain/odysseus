// Masked lines: each line rises from an edge you cannot see. One line per thought, whole lines only, never per letter.
import { useCurrentFrame } from 'remotion';
import { tween, type TypeStyle } from './kit';

export const MaskedLines = ({ lines, style, color, x, y, at, stagger = 5, frames = 24, leading = 1.08, outAt, align = 'left' }: {
  lines: string[]; style: TypeStyle; color: string; x: number; /** top of the block */ y: number; at: number;
  stagger?: number; frames?: number; leading?: number; /** optional: the lines leave upward from this frame */ outAt?: number; align?: 'left' | 'center' | 'right';
}) => {
  const f = useCurrentFrame();
  const room = 0.22; // extra mask height so descenders are never cut
  return (
    <div style={{ position: 'absolute', left: x, top: y, textAlign: align, transform: align === 'left' ? undefined : `translateX(${align === 'center' ? -50 : -100}%)` }}>
      {lines.map((l, i) => {
        const up = tween(f, at + i * stagger, at + i * stagger + frames);
        const out = outAt === undefined ? 0 : tween(f, outAt + i * 3, outAt + i * 3 + frames * 0.7, 'inout');
        return (
          <div key={i} data-umd-mask style={{ overflow: 'hidden', height: `${leading + room}em`, marginBottom: `-${room}em`, fontFamily: style.font, fontSize: style.size, fontWeight: style.weight ?? 600, letterSpacing: `${style.track ?? 0}em`, lineHeight: leading, whiteSpace: 'pre', color }}>
            <div data-umd-text={l} style={{ transform: `translateY(${(1 - up) * 125 - out * 125}%)` }}>{l}</div>
          </div>
        );
      })}
    </div>
  );
};
