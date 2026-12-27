// Suminagashi (still, slow): Japanese floating-ink marbling, done as exact maths. Drops of sumi and clear water land at
// three points and push every older ring outward; a breath shears the rings into bands and a slow swirl turns them; a
// sheet of washi settles, the pattern shows faintly through its fibres, then the paper drinks it; a vermilion seal
// stamps the name. Every ring is the inverse of the drop, shear and swirl maps, so edges stay crisp at any size.
// Slots: claim, name, seal, palette (water, washi, sumi, indigo, vermilion). Light: 2d: a soft north window, flat.
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { lerp, tween, useFonts } from './kit';
import { GLSL, Shader, hex } from './shader';

export const defaults = { claim: 'Every print happens once.', name: 'Still Water Press', seal: 'SW', water: '#dfe3e1', washi: '#efe9dd', sumi: '#1d1f24', indigo: '#2b3a5c', vermilion: '#c8412c' };
export type Slots = typeof defaults;

// three drop points (x in frame heights, 0 to 1.78; y up); 12 drops each, alternating ink and clear, interleaved in time
const CENTRES: [number, number][] = [[0.84, 0.6], [1.12, 0.54], [1.38, 0.66], [1.06, 0.34]];
const DROPS = Array.from({ length: 112 }, (_, j) => {
  const [x, y] = CENTRES[j % 4]; const k = Math.floor(j / 4);
  return [x, y, k % 2 ? 0.04 : 0.022 + 0.008 * ((k * 5) % 3), 2 + j * 0.45];
}).flat();

const FRAG = GLSL + /* glsl */ `
const int N = 112;
vec4 marble(vec2 p){
  vec2 sc = vec2(1.1, 0.52); vec2 d = p - sc; float r = length(d);
  p = sc + rot(uSwirl * 3.0 * exp(-r / 0.36)) * d;           // undo the swirl
  p.y -= uShear2 * 0.05 * sin(p.x * 5.0 + 1.3);               // undo the second breath
  p.x -= uShear1 * 0.1 * sin(p.y * 4.2 + 0.4);                // undo the first breath
  for (int j = N - 1; j >= 0; j--) {                           // undo the drops, newest first
    vec4 dr = uDrops[j];
    float age = uFrame - dr.w; if (age < 0.0) continue;
    float rr = dr.z * (1.0 - exp(-age / 5.0));
    vec2 q = p - dr.xy; float L2 = dot(q, q);
    if (L2 < rr * rr) {
      int k = j / 4;
      if (k % 2 == 1) return vec4(0.0);
      float dens = 0.3 + 0.7 * pow(hash12(vec2(float(j), 3.7)), 0.7);
      return vec4(k % 6 == 4 ? uIndigo : uSumi, dens);
    }
    p = dr.xy + q * sqrt(1.0 - rr * rr / L2);
  }
  return vec4(0.0);
}
vec3 scene(vec2 p){
  vec4 m = marble(p);
  vec3 water = uWater * (0.93 + 0.09 * smoothstep(-0.2, 1.7, p.x * 0.8 + p.y));
  vec3 onWater = mix(water, m.rgb, m.a * 0.93);
  float edge = mix(1.1, -0.1, uCover) + 0.012 * (noise(vec2(p.x * 16.0, 2.0)) - 0.5) + 0.004 * (noise(vec2(p.x * 90.0, 7.0)) - 0.5);
  float onPaper = smoothstep(edge - 0.0015, edge + 0.0015, p.y);
  float shade = 1.0 - 0.2 * exp(-max(edge - p.y, 0.0) * 26.0) * step(0.001, uCover);
  if (onPaper < 0.001) return onWater * shade;
  float fib = 0.0;
  for (int i = 0; i < 2; i++) { vec2 q = rot(float(i) * 1.9 + 0.4) * (p + 0.06 * vec2(noise(p * 9.0 + float(i)), noise(p * 9.0 + 5.0))); fib += smoothstep(0.74, 0.95, noise(vec2(q.x * 7.0, q.y * 110.0))); }
  vec3 paper = uWashi * (0.97 + 0.045 * fbm(p * 6.0)) + 0.012 * fib;
  vec4 mp = marble(p + 0.0008 * (vec2(noise(p * 380.0), noise(p * 380.0 + 9.1)) - 0.5));
  float take = mix(0.24, 0.9, uAbsorb) * mp.a * (0.86 + 0.14 * fbm(p * 34.0)) * (1.0 - 0.08 * fib);
  vec3 printed = mix(paper, mp.rgb * 0.95 + 0.035, take);
  return mix(onWater * shade, printed, onPaper);
}
void main(){
  vec2 px = gl_FragCoord.xy; vec3 c = vec3(0.0);
  vec2 mid = vec2(0.5 * uRes.x / uRes.y, 0.5);
  for (int i = 0; i < 4; i++) {
    vec2 o = rot(0.4636) * (vec2(float(i % 2), float(i / 2)) - 0.5) * 0.5;
    vec2 p = (px + o) / uRes.y;
    c += scene(mid + (p - mid) / uPush);
  }
  c /= 4.0;
  c *= vignette(px / uRes, 0.18);
  outColor = vec4(c + grain(px, uFrame) * 0.03, 1.0);
}`;

export const Suminagashi = (props: Partial<Slots>) => {
  const s = { ...defaults, ...props };
  useFonts(['300 56px Newsreader', 'italic 300 56px Newsreader', '600 64px Newsreader']);
  const f = useCurrentFrame();
  const uniforms = {
    uWater: hex(s.water), uWashi: hex(s.washi), uSumi: hex(s.sumi), uIndigo: hex(s.indigo), uDrops: DROPS,
    uShear1: tween(f, 50, 96, 'inout'), uShear2: tween(f, 70, 114, 'inout'), uSwirl: tween(f, 88, 130, 'inout'),
    uCover: tween(f, 118, 142, 'inout'), uAbsorb: tween(f, 138, 156, 'out'), uPush: lerp(1, 1.05, f / 180),
  };
  const stamp = tween(f, 150, 156, 'out');
  return (
    <AbsoluteFill style={{ background: s.washi }}>
      <Shader frag={FRAG} uniforms={uniforms} />
      <svg width="0" height="0" style={{ position: 'absolute' }}>
        <filter id="seal-rough"><feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves={3} seed={7} /><feDisplacementMap in="SourceGraphic" scale={5} /></filter>
      </svg>
      <div style={{ position: 'absolute', right: 168, bottom: 150, width: 128, height: 128, background: s.vermilion, opacity: f < 150 ? 0 : 0.92, transform: `scale(${lerp(1.16, 1, stamp)}) rotate(-2deg)`, filter: 'url(#seal-rough)', boxShadow: `inset 0 0 0 7px ${s.vermilion}, inset 0 0 0 10px ${s.washi}`, display: 'grid', placeItems: 'center' }}>
        <div style={{ fontFamily: 'Newsreader', fontWeight: 600, fontSize: 60, color: s.washi, letterSpacing: '-0.06em', lineHeight: 1 }}>{s.seal}</div>
      </div>
      <div style={{ position: 'absolute', left: 150, bottom: 140, opacity: tween(f, 150, 164) }}>
        <div style={{ fontFamily: 'Newsreader', fontWeight: 300, fontSize: 19, letterSpacing: '0.34em', textTransform: 'uppercase', color: s.indigo, marginBottom: 20 }}>{s.name}</div>
        <div style={{ fontFamily: 'Newsreader', fontStyle: 'italic', fontWeight: 300, fontSize: 58, color: s.sumi, letterSpacing: '-0.012em' }}>{s.claim}</div>
      </div>
    </AbsoluteFill>
  );
};
