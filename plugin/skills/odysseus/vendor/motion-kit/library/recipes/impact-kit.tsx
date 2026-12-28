// Impact kit: how a hard cut on an accent lands. Cut on the music's accents, off-beats included, not on a flat grid.
// Before the cut the outgoing shot speeds up; on the cut the incoming shot punches in 4 to 7 percent and settles, with a
// 3-frame colour split and a short exposure kick. The micro-shake is off unless asked for: big hits only, never continuous.
// The exposure kick is a flash: keep impact cuts to two a second at most, and run tools/flash-check.mjs on the render.
import { useId } from 'react';
import { AbsoluteFill, Freeze, useCurrentFrame } from 'remotion';
import { Layer, tween, type JoinProps } from './kit';

const SHAKE: [number, number][] = [[7, -5], [-4, 4], [2, -1]];

export const ImpactKit = ({ from, to, at, frames = 12, punch = 0.05, split = 6, kick = 0.2, ramp = 6, shake = false }: JoinProps & {
  /** extra scale on the cut, 0.04 to 0.07 */ punch?: number;
  /** px between the colour channels on the cut frame */ split?: number;
  /** brightness added on the cut frame, gone after 3 frames */ kick?: number;
  /** frames before the cut in which the outgoing shot speeds up */ ramp?: number;
  /** a 3-frame micro-shake, for the biggest hits only */ shake?: boolean;
}) => {
  const f = useCurrentFrame();
  const id = `umd-split-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  if (f < at - ramp) return <Layer>{from}</Layer>;
  if (f < at) {
    // speed grows from 1 to 2.5 times: the shot is still accelerating when it is cut
    const u = (f - (at - ramp)) / ramp;
    return <Layer><Freeze frame={f + 0.75 * ramp * u * u}>{from}</Freeze></Layer>;
  }
  if (f >= at + frames) return <Layer>{to}</Layer>;
  const k = f - at;
  const p = Math.min(0.07, Math.max(0.04, punch));
  const scale = 1 + p * (1 - tween(f, at, at + Math.min(frames, 10), 'out'));
  const s = k < 3 ? split * (1 - k / 3) : 0;
  const bright = k < 3 ? 1 + kick * (1 - k / 3) : 1;
  const [jx, jy] = shake && k < 3 ? SHAKE[k] : [0, 0];
  const filter = [s > 0 ? `url(#${id})` : '', bright !== 1 ? `brightness(${bright})` : ''].filter(Boolean).join(' ');
  return (
    <Layer>
      {s > 0 && (
        <svg width={0} height={0} style={{ position: 'absolute' }}>
          <filter id={id} x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
            <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
            <feOffset in="r" dx={-s} dy={0} result="r2" />
            <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g" />
            <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b" />
            <feOffset in="b" dx={s} dy={0} result="b2" />
            <feBlend in="r2" in2="g" mode="screen" result="rg" />
            <feBlend in="rg" in2="b2" mode="screen" />
          </filter>
        </svg>
      )}
      <AbsoluteFill style={{ transform: `translate(${jx}px, ${jy}px) scale(${scale})`, filter: filter || undefined }}>{to}</AbsoluteFill>
    </Layer>
  );
};
