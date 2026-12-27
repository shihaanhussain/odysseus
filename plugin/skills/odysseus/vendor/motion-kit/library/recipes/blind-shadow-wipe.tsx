// Blind shadow wipe: the shadow of blinds (or a grille, or leaves) falls across shot A, and shot B appears in the light
// between the slats until it fills the frame. The light of one world is carried into the next. Slats are a moving stripe
// pattern: keep the shadow moderate and the sweep slow, and run tools/flash-check.mjs on the render.
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { Layer, tween, type JoinProps } from './kit';

export const BlindShadowWipe = ({ from, to, at, frames = 24, slats = 9, angle = -12, softness = 14, shade = 0.5 }: JoinProps & {
  /** slats across the frame's height */ slats?: number; /** degrees the slats lean from horizontal */ angle?: number;
  /** px of soft edge on each slat */ softness?: number; /** 0 to 1: how dark the slats' shadow falls on A */ shade?: number;
}) => {
  const f = useCurrentFrame();
  const { height: H } = useVideoConfig();
  const period = H / slats;
  const open = tween(f, at + frames * 0.2, at + frames, 'inout') * period; // the light between the slats widens
  if (f < at) return <Layer>{from}</Layer>;
  if (f >= at + frames || open >= period - softness) return <Layer>{to}</Layer>;
  const fall = tween(f, at, at + frames * 0.35, 'out');
  const drift = `0px ${tween(f, at, at + frames, 'inout') * period * 1.5}px`; // the slats travel as they open
  const dir = 180 + angle;
  const lit = period * 0.55;
  const shadow = `repeating-linear-gradient(${dir}deg, transparent 0px, transparent ${lit}px, rgba(0,0,0,${shade * fall}) ${lit + softness}px, rgba(0,0,0,${shade * fall}) ${period}px)`;
  const mask = `repeating-linear-gradient(${dir}deg, #000 0px, #000 ${open}px, transparent ${open + softness}px, transparent ${period}px)`;
  return (
    <Layer>
      {from}
      <AbsoluteFill style={{ backgroundImage: shadow, backgroundPosition: drift }} />
      <AbsoluteFill style={{ WebkitMaskImage: mask, maskImage: mask, WebkitMaskPosition: drift, maskPosition: drift }}>{to}</AbsoluteFill>
    </Layer>
  );
};
