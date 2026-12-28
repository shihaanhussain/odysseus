// Cloud sculpture (still, ethereal, surreal): a golden-hour sky in which one cumulus holds the shape of an armchair,
// above a deck of distant cloud. The chair is a signed distance field made cloud: billowing noise on its surface, the
// sun low behind it to the right giving silver edges and lilac shade. The camera drifts in; then wind frays the chair
// back into weather. Volumetric raymarch at half resolution (soft subjects do not need more).
// Slots: claim, line, palette (zenith, horizon, sun, cloud, shade, ink). Light: 2d-in-3d: low sun behind right, sky fill.
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { lerp, tween, useFonts } from './kit';
import { GLSL, Shader, hex } from './shader';

export const defaults = { claim: 'Made of afternoon.', line: 'The cumulus chair', zenith: '#3a64a8', horizon: '#f2b38a', sun: '#ffd9a0', cloud: '#f3e6d8', shade: '#8d84a8', ink: '#22315a' };
export type Slots = typeof defaults;

const FRAG = GLSL + /* glsl */ `
const vec3 L = normalize(vec3(0.62, 0.1, -1.0));
float sdRB(vec3 p, vec3 b, float r){ vec3 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
float chair(vec3 p){
  float seat = sdRB(p - vec3(0.0, 0.0, 0.06), vec3(0.62, 0.17, 0.5), 0.16);
  float back = sdRB(p - vec3(0.0, 0.52, -0.4), vec3(0.62, 0.56, 0.16), 0.16);
  float arms = sdRB(vec3(abs(p.x), p.y, p.z) - vec3(0.67, 0.24, 0.04), vec3(0.16, 0.36, 0.52), 0.15);
  return min(min(seat, back), arms);
}
float density(vec3 p){
  vec3 w = p; w.x -= uWind * 1.4 * (p.y + 0.7); w.y += uWind * 0.18; w.z += uWind * 0.3 * sin(p.y * 3.0);
  float d = chair(w);
  if (d > 0.45) return 0.0;
  float n = fbm3(w * 2.3 + vec3(0.0, uFrame * 0.002, uFrame * 0.001));
  float m = noise3(w * 7.0 + 3.1);
  float bil = abs(noise3(w * 4.4 + 7.0) * 2.0 - 1.0);
  d += 0.2 * (n - 0.5) + 0.09 * (m - 0.5) - 0.06 * bil + 0.045 * (noise3(w * 15.0) - 0.5) + uWind * (0.28 * fbm3(w * 1.6 + vec3(uFrame * 0.004, 0.0, 0.0)) + 0.03);
  return clamp(-d * 16.0, 0.0, 1.0);
}
vec3 sky(vec3 rd){
  vec3 c = mix(toLinear(uHorizon) * 1.1, toLinear(uZenith) * 0.75, smoothstep(0.0, 0.3, rd.y));
  float sd = max(dot(rd, L), 0.0);
  c += toLinear(uSun) * (pow(sd, 5.0) * 0.6 + pow(sd, 60.0) * 1.1 + pow(sd, 900.0) * 10.0);
  if (rd.y < 0.05) {
    vec2 q = rd.xz / (0.05 - rd.y + 0.02) * 1.6;
    float deck = fbm(q + vec2(uFrame * 0.004, 0.0));
    float top = smoothstep(0.38, 0.78, deck);
    vec3 dc = mix(mix(toLinear(uShade), toLinear(uCloud), 0.45) * 0.62, toLinear(uCloud) * (0.6 + 0.8 * top) * (0.75 + 0.9 * pow(sd, 3.0)), top);
    c = mix(c, dc, smoothstep(0.05, 0.0, rd.y));
  }
  return c;
}
vec2 boxRange(vec3 ro, vec3 rd, vec3 lo, vec3 hi){ vec3 i0 = (lo - ro) / rd, i1 = (hi - ro) / rd; vec3 a = min(i0, i1), b = max(i0, i1); return vec2(max(max(a.x, a.y), a.z), min(min(b.x, b.y), b.z)); }
float hg(float c, float g){ return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5) / 12.566; }
void main(){
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec3 ta = vec3(0.05, 0.28, 0.0);
  vec3 ro = ta + uDist * normalize(vec3(-0.42, -0.16, 1.0));
  vec3 ww = normalize(ta - ro), uu = normalize(cross(ww, vec3(0.0, 1.0, 0.0))), vv = cross(uu, ww);
  vec3 rd = normalize(uv.x * uu + uv.y * vv + 1.9 * ww);
  vec3 col = sky(rd);
  vec2 tb = boxRange(ro, rd, vec3(-1.6, -0.7, -1.2), vec3(1.7, 1.6, 1.2));
  if (tb.y > max(tb.x, 0.0)) {
    float ds = 0.035; float t = max(tb.x, 0.0) + hash12(gl_FragCoord.xy + fract(uFrame * 0.37) * 50.0) * ds;
    float T = 1.0; vec3 acc = vec3(0.0);
    float ph = mix(hg(dot(rd, L), 0.55), hg(dot(rd, L), -0.25), 0.35) * 12.566;
    for (int i = 0; i < 110; i++) {
      if (t > tb.y || T < 0.02) break;
      vec3 p = ro + rd * t; float den = density(p);
      if (den > 0.002) {
        float od = 0.0; float tl = 0.0;
        for (int j = 0; j < 5; j++) { tl += 0.11 + float(j) * 0.04; od += density(p + L * tl) * (0.11 + float(j) * 0.04); }
        float lt = exp(-od * 9.0) * (1.0 - exp(-den * 12.0));
        vec3 amb = mix(toLinear(uShade) * 0.32, toLinear(uZenith) * 0.3 + toLinear(uCloud) * 0.16, clamp(p.y * 0.5 + 0.45, 0.0, 1.0));
        vec3 S = toLinear(uSun) * lt * ph * 5.0 + amb + toLinear(uCloud) * 0.5 * clamp(0.35 - p.y, 0.0, 1.0);
        float sig = den * 26.0;
        acc += T * S * toLinear(uCloud) * (1.0 - exp(-sig * ds));
        T *= exp(-sig * ds);
      }
      t += ds;
    }
    col = col * T + acc;
  }
  col = toSRGB(aces(col * 1.1));
  col *= vignette(gl_FragCoord.xy / uRes, 0.2);
  outColor = vec4(col + grain(gl_FragCoord.xy, uFrame) * 0.02, 1.0);
}`;

export const CloudSculpture = (props: Partial<Slots>) => {
  const s = { ...defaults, ...props };
  useFonts(['300 112px Fraunces', '500 16px Fraunces']);
  const f = useCurrentFrame();
  const soft = { fontFamily: 'Fraunces', fontVariationSettings: "'SOFT' 100, 'WONK' 0, 'opsz' 144", color: s.ink };
  return (
    <AbsoluteFill style={{ background: s.horizon }}>
      <Shader frag={FRAG} scale={0.7} uniforms={{ uZenith: hex(s.zenith), uHorizon: hex(s.horizon), uSun: hex(s.sun), uCloud: hex(s.cloud), uShade: hex(s.shade), uDist: lerp(4.9, 3.9, tween(f, 0, 150, 'drive')), uWind: tween(f, 92, 176, 'inout') }} />
      <div style={{ position: 'absolute', left: 140, bottom: 118, opacity: tween(f, 140, 166) }}>
        <div style={{ ...soft, fontWeight: 500, fontSize: 16, letterSpacing: '0.4em', textTransform: 'uppercase', marginBottom: 22, opacity: 0.75 }}>{s.line}</div>
        <div style={{ ...soft, fontWeight: 300, fontSize: 112, lineHeight: 1, letterSpacing: '-0.02em' }}>{s.claim}</div>
      </div>
    </AbsoluteFill>
  );
};
