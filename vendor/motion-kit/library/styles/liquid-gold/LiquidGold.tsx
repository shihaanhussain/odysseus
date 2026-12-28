// Liquid gold (kinetic, boutique to energetic): molten gold as one raymarched surface that keeps changing shape. A drop
// falls and lands, the pool lifts itself into a ring trailing drips, the ring drops back and throws a crown, and the
// crown settles into a still pool. Gold is a mirror of a studio (an overhead softbox, a strip on the left, a warm card
// on the right), so it reads as metal; the limestone floor is polished enough to hold a faint reflection.
// Slots: house, claim, palette (gold, stone, ink). Light: 2d-in-3d: top softbox key, left strip rim, warm right card.
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { lerp, tween, useFonts } from './kit';
import { GLSL, Shader, hex } from './shader';

export const defaults = { house: 'Halden', trade: 'Goldsmiths', claim: 'Poured, never cast.', gold: '#f2c374', stone: '#e8e1d3', ink: '#3d2f22' };
export type Slots = typeof defaults;

const FRAG = GLSL + /* glsl */ `
float smin(float a, float b, float k){ float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
float sdEll(vec3 p, vec3 r){ float k0 = length(p / r); float k1 = length(p / (r * r)); return k0 * (k0 - 1.0) / k1; }
float sdTorus(vec3 p, vec2 t){ vec2 q = vec2(length(p.xz) - t.x, p.y); return length(q) - t.y; }
float sdCap(vec3 p, vec3 a, vec3 b, float r){ vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - r; }
float crown(vec3 p, float R, float H, float th){
  float r = length(p.xz); float an = atan(p.z, p.x);
  float rim = H * (0.82 + 0.18 * cos(an * 12.0));
  float wall = max(abs(r - R) - th, max(-p.y, p.y - rim));
  float sec = 6.2831853 / 12.0; float a = mod(an + sec * 0.5, sec) - sec * 0.5;
  vec3 q = vec3(r * cos(a) - R, p.y, r * sin(a));
  float spike = sdCap(q, vec3(0.0, rim * 0.8, 0.0), vec3(0.035, H + 0.09, 0.0), th * 0.85);
  float bead = length(q - vec3(0.05, H + 0.15 + uBeadUp, 0.0)) - th * 1.7;
  return smin(smin(wall, spike, 0.035), bead, 0.05 * (1.0 - uBeadUp * 4.0));
}
float gold(vec3 p){
  float d = sdEll(p - vec3(0.0, uDrop.x, 0.0), vec3(uDrop.y, uDrop.z, uDrop.y));
  float pool = sdEll(p, vec3(uPool.x, uPool.y, uPool.x)) - 0.004 * sin(length(p.xz) * 38.0 - uFrame * 0.5) * uPool.z;
  d = smin(d, pool, 0.12);
  if (uRing.w > 0.0) {
    vec3 q = p - vec3(0.0, uRing.x, 0.0);
    q.yz = rot(uTilt) * q.yz;
    float ring = sdTorus(q, uRing.yz);
    d = smin(d, ring, 0.09);
    for (int i = 0; i < 4; i++) {
      float a = float(i) * 1.5708 + 0.4;
      vec3 top = vec3(cos(a) * uRing.y, uRing.x - uRing.y * sin(uTilt) * sin(a), sin(a) * uRing.y * cos(uTilt));
      d = smin(d, sdCap(p, top, vec3(top.x * 0.8, 0.0, top.z * 0.8), uDrip * (0.7 + 0.3 * sin(a * 3.0))), 0.06);
    }
  }
  if (uCrown.w > 0.0) d = smin(d, crown(p, uCrown.x, uCrown.y, uCrown.z), 0.05);
  return d;
}
float map(vec3 p, out float m){ float g = gold(p); float fl = p.y; m = g < fl ? 1.0 : 0.0; return min(g, fl); }
float mapOnly(vec3 p){ float m; return map(p, m); }
vec3 normalAt(vec3 p){ vec2 e = vec2(0.0012, -0.0012);
  return normalize(e.xyy * gold(p + e.xyy) + e.yyx * gold(p + e.yyx) + e.yxy * gold(p + e.yxy) + e.xxx * gold(p + e.xxx)); }
vec3 env(vec3 d){
  vec3 c = mix(vec3(0.07, 0.055, 0.04), vec3(0.42, 0.37, 0.31), smoothstep(-0.05, 0.6, d.y));
  c = mix(c, toLinear(uStone) * 0.85, smoothstep(0.02, -0.3, d.y));
  c += vec3(3.6, 3.4, 3.1) * smoothstep(0.66, 0.92, d.y) * smoothstep(0.66, 0.3, abs(d.x));
  c += vec3(3.2) * smoothstep(0.09, 0.0, abs(d.x + 0.82)) * smoothstep(-0.05, 0.2, d.y) * smoothstep(0.8, 0.5, d.y);
  c += vec3(1.4, 0.9, 0.5) * smoothstep(0.45, 0.8, d.x) * smoothstep(-0.15, 0.25, d.y) * smoothstep(0.7, 0.35, d.y);
  return c;
}
float shadow(vec3 ro, vec3 rd){ float res = 1.0, t = 0.02;
  for (int i = 0; i < 40; i++) { float h = gold(ro + rd * t); res = min(res, 10.0 * h / t); t += clamp(h, 0.01, 0.2); if (res < 0.002 || t > 3.0) break; }
  return clamp(res, 0.0, 1.0); }
float march(vec3 ro, vec3 rd, out float m){ float t = 0.0; m = -1.0;
  for (int i = 0; i < 140; i++) { float mm; float h = map(ro + rd * t, mm); if (h < 0.0006 * t) { m = mm; return t; } t += h * 0.85; if (t > 12.0) break; }
  return -1.0; }
vec3 goldShade(vec3 p, vec3 rd){
  vec3 n = normalAt(p); vec3 r = reflect(rd, n);
  vec3 F0 = toLinear(uGold);
  vec3 F = F0 + (1.0 - F0) * pow(1.0 - max(dot(n, -rd), 0.0), 5.0);
  vec3 e = env(r);
  if (r.y < 0.0) { float tf = -p.y / r.y; vec3 fp = p + r * tf; e = mix(e, toLinear(uStone) * 0.75 * (0.6 + 0.4 * shadow(fp + vec3(0.0, 0.002, 0.0), normalize(vec3(-0.2, 1.0, 0.25)))), exp(-tf * 0.6)); }
  return e * F;
}
vec3 floorShade(vec3 p, vec3 rd, float t){
  vec3 alb = toLinear(uStone) * (0.93 + 0.07 * fbm(p.xz * 3.0)) * (1.0 - 0.06 * smoothstep(0.82, 0.95, noise(p.xz * 60.0)));
  vec3 L = normalize(vec3(-0.2, 1.0, 0.25));
  float sh = shadow(p + vec3(0.0, 0.002, 0.0), L);
  float ao = clamp(0.35 + 0.65 * smoothstep(0.0, 0.35, gold(p + vec3(0.0, 0.05, 0.0))), 0.0, 1.0);
  vec3 c = alb * (0.5 + 0.75 * sh) * ao;
  vec3 rr = reflect(rd, vec3(0.0, 1.0, 0.0)); float mm; float tr = 0.0; float hit = 0.0;
  for (int i = 0; i < 48; i++) { float h = gold(p + rr * tr); if (h < 0.002) { hit = 1.0; break; } tr += h; if (tr > 2.5) break; }
  if (hit > 0.0) c = mix(c, goldShade(p + rr * tr, rr), 0.22 * exp(-tr * 1.2));
  vec3 bg = toLinear(uStone) * mix(0.62, 0.9, smoothstep(0.0, 0.6, rd.y + 0.25));
  return mix(c, bg, 1.0 - exp(-max(t - 3.0, 0.0) * 0.22));
}
void main(){
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  float a = uOrbit;
  vec3 ro = vec3(sin(a) * 2.7, 0.86, cos(a) * 2.7); vec3 ta = vec3(0.0, 0.33, 0.0);
  vec3 ww = normalize(ta - ro), uu = normalize(cross(ww, vec3(0.0, 1.0, 0.0))), vv = cross(uu, ww);
  vec3 rd = normalize(uv.x * uu + uv.y * vv + 1.75 * ww);
  float m; float t = march(ro, rd, m);
  vec3 col;
  if (t < 0.0) col = toLinear(uStone) * mix(0.62, 0.92, smoothstep(-0.1, 0.5, rd.y + 0.2));
  else if (m > 0.5) col = goldShade(ro + rd * t, rd);
  else col = floorShade(ro + rd * t, rd, t);
  col = toSRGB(aces(col * 1.05));
  col *= vignette(gl_FragCoord.xy / uRes, 0.22);
  outColor = vec4(col + grain(gl_FragCoord.xy, uFrame) * 0.025, 1.0);
}`;

export const LiquidGold = (props: Partial<Slots>) => {
  const s = { ...defaults, ...props };
  useFonts(['400 92px Italiana', '500 13px Inter']);
  const f = useCurrentFrame();
  // drop: falls 0-38 (accelerating), stretched while it falls; the pool spreads from the impact
  const fall = Math.min(1, f / 38) ** 2;
  const gone = tween(f, 38, 46, 'out');
  const drop = [lerp(1.9, 0.12, fall), lerp(0.16, 0.001, gone), lerp(0.2, 0.001, gone) * lerp(1, 1.25, fall)];
  const rise = tween(f, 52, 108, 'inout');
  const back = tween(f, 110, 122, 'fall');
  const splash = tween(f, 120, 168, 'out');
  const poolR = f < 52 ? lerp(0.05, 0.62, tween(f, 37, 58, 'out')) : lerp(0.62, 0.46, rise) + 0.26 * splash;
  const poolH = lerp(0.07, 0.035, tween(f, 40, 60, 'out')) - 0.01 * rise + 0.008 * back;
  const ringOn = f >= 50 && f < 124 ? 1 : 0;
  const ringY = lerp(lerp(0.0, 0.64, rise), 0.0, back);
  const crownH = Math.sin(Math.PI * Math.min(1, tween(f, 118, 162, 'out') * 1.0)) * 0.42;
  const uniforms = {
    uGold: hex(s.gold), uStone: hex(s.stone),
    uDrop: drop, uPool: [poolR, poolH, tween(f, 150, 180)],
    uRing: [ringY, lerp(0.28, 0.45, rise), lerp(0.13, 0.082, rise), ringOn], uTilt: lerp(0, 0.55, rise) * (1 - back),
    uDrip: lerp(0.07, 0.004, tween(f, 58, 112, 'out')),
    uCrown: [lerp(0.42, 0.72, splash), crownH, 0.022, f >= 118 && f < 172 ? 1 : 0], uBeadUp: 0.12 * tween(f, 138, 160, 'out'),
    uOrbit: lerp(-0.2, 0.22, f / 180),
  };
  return (
    <AbsoluteFill style={{ background: s.stone }}>
      <Shader frag={FRAG} uniforms={uniforms} />
      <div style={{ position: 'absolute', left: 120, top: 104, color: s.ink }}>
        <div style={{ fontFamily: 'Italiana', fontSize: 40, letterSpacing: '0.42em', textTransform: 'uppercase' }}>{s.house}</div>
        <div style={{ fontFamily: 'Inter', fontWeight: 500, fontSize: 13, letterSpacing: '0.46em', textTransform: 'uppercase', marginTop: 12, opacity: 0.7 }}>{s.trade}</div>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 112, textAlign: 'center', fontFamily: 'Italiana', fontSize: 92, letterSpacing: '0.04em', color: s.ink, opacity: tween(f, 148, 172) }}>{s.claim}</div>
    </AbsoluteFill>
  );
};
