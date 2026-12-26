// Maison (measured, boutique): stationery as couture. A blind-embossed monogram, paper on paper, is found by a low
// raking light that travels across it (real SVG lighting on the letter's relief, so the shadows move with the lamp);
// the hot-foil name catches a sheen; a window blind's shadow crosses the card; the card turns to show its gilt edge on
// travertine. Restraint is the luxury: one monogram, one foil line, one italic claim.
// Slots: monogram, house, est, claim, palette (bone, oxblood, foil, travertine). Light: 2d: one low raking lamp
// that sweeps from the left, then a window through a blind.
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { lerp, tween, useFonts } from './kit';
import { Finish } from './shader';

export const defaults = { monogram: 'MV', house: 'Maison Vellum', est: 'Est. MCMXXVII', claim: 'Made to be kept.', bone: '#efe7da', oxblood: '#5a1a22', foil: '#c9a24e', travertine: '#d9ccb4' };
export type Slots = typeof defaults;

export const Maison = (props: Partial<Slots>) => {
  const s = { ...defaults, ...props };
  useFonts(['400 560px "Bodoni Moda"', '500 66px "Bodoni Moda"', 'italic 400 64px "Bodoni Moda"']);
  const f = useCurrentFrame();
  const az = lerp(196, 336, tween(f, 0, 78, 'inout'));
  const el = 16; const g = 1.7; const flat = Math.sin((el * Math.PI) / 180);
  const sheen = lerp(-30, 130, tween(f, 60, 112, 'inout'));
  const blind = tween(f, 100, 158, 'inout');
  const turn = tween(f, 146, 180, 'drive');
  const lamp = lerp(18, 72, tween(f, 0, 78, 'inout'));
  const foilGrad = `linear-gradient(100deg, #7a5c22 0%, ${s.foil} ${sheen - 14}%, #fff2c8 ${sheen}%, ${s.foil} ${sheen + 14}%, #6e521d 100%)`;
  return (
    <AbsoluteFill style={{ background: s.travertine, overflow: 'hidden' }}>
      <svg width="1920" height="1080" style={{ position: 'absolute', inset: 0 }}>
        <filter id="trav" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.0035 0.05" numOctaves={4} seed={11} />
          <feColorMatrix values="0 0 0 0 0.45  0 0 0 0 0.36  0 0 0 0 0.25  0 0 0 1.6 -0.75" />
        </filter>
        <filter id="pores" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={1} seed={3} />
          <feColorMatrix values="0 0 0 0 0.4  0 0 0 0 0.32  0 0 0 0 0.22  0 0 0 -9 6.2" />
        </filter>
        <rect width="1920" height="1080" filter="url(#trav)" opacity={0.55} />
        <rect width="1920" height="1080" filter="url(#pores)" opacity={0.35} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, transform: `perspective(2600px) translateY(${lerp(0, -30, turn)}px) scale(${lerp(1, 0.6, turn)}) rotateX(${7 * turn}deg) rotateY(${-13 * turn}deg) rotateZ(${-3 * turn}deg)` }}>
        <div style={{ position: 'absolute', inset: 0, transform: `translate(${11 * turn}px, ${13 * turn}px)`, background: `linear-gradient(120deg, #6e521d, ${s.foil} 40%, #f6e1a0 55%, #7a5c22)`, opacity: turn > 0.01 ? 1 : 0 }} />
        <div style={{ position: 'absolute', inset: 0, background: s.bone, overflow: 'hidden', boxShadow: `0 ${60 * turn}px ${120 * turn}px rgba(60,40,22,${0.35 * turn})` }}>
          <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse 70% 90% at ${lamp}% 40%, rgba(255,250,238,0.7), rgba(255,250,238,0) 60%), linear-gradient(90deg, rgba(80,60,40,0.05), rgba(80,60,40,0.12))` }} />
          <svg width="1920" height="1080" style={{ position: 'absolute', inset: 0, mixBlendMode: 'soft-light' }}>
            <filter id="emboss" filterUnits="userSpaceOnUse" x="0" y="0" width="1920" height="1080">
              <feGaussianBlur in="SourceAlpha" stdDeviation="4.5" result="b" />
              <feDiffuseLighting in="b" surfaceScale="10" diffuseConstant="1" lightingColor="#ffffff"><feDistantLight azimuth={az} elevation={el} /></feDiffuseLighting>
              <feComponentTransfer><feFuncR type="linear" slope={g} intercept={0.5 - g * flat} /><feFuncG type="linear" slope={g} intercept={0.5 - g * flat} /><feFuncB type="linear" slope={g} intercept={0.5 - g * flat} /></feComponentTransfer>
            </filter>
            <g filter="url(#emboss)">
              <rect width="1920" height="1080" fill="none" />
              <text x="960" y="640" textAnchor="middle" fontFamily="Bodoni Moda" fontWeight={400} fontSize={560} letterSpacing="-60" fill="#ffffff">{s.monogram}</text>
            </g>
          </svg>
          <div style={{ position: 'absolute', left: 0, right: 0, top: 770, textAlign: 'center', fontFamily: 'Bodoni Moda', fontWeight: 500, fontSize: 66, letterSpacing: '0.34em', textTransform: 'uppercase', paddingLeft: '0.34em', backgroundImage: foilGrad, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', filter: 'drop-shadow(0 1px 0 rgba(255,255,255,0.55)) drop-shadow(0 -1px 0 rgba(80,52,20,0.35))' }}>{s.house}</div>
          <div style={{ position: 'absolute', left: 0, right: 0, top: 878, textAlign: 'center', fontFamily: 'Bodoni Moda', fontStyle: 'italic', fontSize: 30, letterSpacing: '0.06em', color: s.oxblood, opacity: 0.85 }}>{s.est}</div>
          <div style={{ position: 'absolute', left: -600, top: -400, width: 3200, height: 1900, transform: `rotate(-24deg) translateX(${lerp(-1500, 1300, blind)}px)`, background: 'repeating-linear-gradient(90deg, rgba(70,45,30,0) 0px, rgba(70,45,30,0) 70px, rgba(70,45,30,0.3) 92px, rgba(70,45,30,0.3) 138px, rgba(70,45,30,0) 160px)', WebkitMaskImage: 'linear-gradient(90deg, transparent 0%, #000 30%, #000 62%, transparent 92%)', maskImage: 'linear-gradient(90deg, transparent 0%, #000 30%, #000 62%, transparent 92%)', mixBlendMode: 'multiply', filter: 'blur(7px)', opacity: blind > 0 && blind < 1 ? 1 : 0 }} />
        </div>
      </div>
      <div style={{ position: 'absolute', right: 150, bottom: 96, fontFamily: 'Bodoni Moda', fontStyle: 'italic', fontSize: 64, color: s.oxblood, opacity: tween(f, 160, 178) }}>{s.claim}</div>
      <Finish grain={0.045} vignette={0.3} tint="#3a2a1a" />
    </AbsoluteFill>
  );
};
