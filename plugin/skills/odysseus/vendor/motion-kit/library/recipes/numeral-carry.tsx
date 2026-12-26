// Numeral carry: a number that filled the frame travels and becomes the working number of the next scene.
// It is one element for the whole film, so never draw it again in `from` or `to`: leave its place empty there.
// Words beside its end place should arrive after `at + frames`, or the number lands on top of them.
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { interpolateColors } from 'remotion';
import { Layer, lerp, measure, tween, zoom, type JoinProps, type TypeStyle } from './kit';

type Place = { /** centre */ x: number; /** baseline */ y: number; size: number; color: string };
export const NumeralCarry = ({ text, style, start, end, from, to, at, frames = 26 }: JoinProps & {
  text: string; style: Omit<TypeStyle, 'size'>; start: Place; end: Place;
}) => {
  const f = useCurrentFrame();
  const { height: H } = useVideoConfig();
  const p = tween(f, at, at + frames, 'inout');
  const big = Math.max(start.size, end.size); // drawn once at the larger size and scaled, so edges do not shimmer
  const m = measure(text, { ...style, size: big });
  const s = zoom(start.size, end.size, p) / big;
  const x = lerp(start.x, end.x, p);
  const y = lerp(start.y, end.y, p);
  // the new ground rises with the number instead of fading in
  const edge = H * (1 - tween(f, at + frames * 0.15, at + frames * 0.85, 'inout'));
  return (
    <Layer>
      {edge > 0 && <Layer>{from}</Layer>}
      {edge < H && <Layer style={{ clipPath: `inset(${edge}px 0 0 0)` }}>{to}</Layer>}
      <div style={{ position: 'absolute', left: x - m.width / 2, top: y - m.baseline, lineHeight: 1.25, whiteSpace: 'pre', transformOrigin: `50% ${m.baseline}px`, transform: `scale(${s})`, fontFamily: style.font, fontSize: big, fontWeight: style.weight ?? 600, letterSpacing: `${style.track ?? 0}em`, color: interpolateColors(p, [0.3, 0.7], [start.color, end.color]) }}>{text}</div>
    </Layer>
  );
};
