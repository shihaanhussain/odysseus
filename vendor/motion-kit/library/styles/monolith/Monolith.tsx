// Monolith (measured, unfathomable): a colossal mirror slab stands on an endless salt flat under a white overcast sky;
// one figure at its foot gives the scale. The mirror does not show the day: it holds a starry night that is not there,
// and the wet crust doubles the slab. Analytic ray tracing (plane, box, capsules), so edges stay exact and it is fast.
// 2.39:1 letterbox. The camera pushes in, then arcs a little; the claim is set small and wide.
// Slots: claim, name, palette (salt, sky, slate, night, figure). Light: 2d-in-3d: overcast dome, a hidden low sun.
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { lerp, tween, useFonts } from './kit';
import { GLSL, Shader, hex } from './shader';

export const defaults = { claim: 'Night, at any hour.', name: 'Saline · a residence', salt: '#ecebe6', sky: '#cfd4d8', slate: '#5d636b', night: '#0e1630', figure: '#2a2a2e' };
export type Slots = typeof defaults;

const FRAG = GLSL + /* glsl */ `
const vec3 SC = vec3(0.0, 1.1, -2.0); const vec3 SH = vec3(0.44, 1.1, 0.035); const float YAW = -0.32;
const vec3 FIG = vec3(0.78, 0.0, -1.55);
vec2 boxHit(vec3 ro, vec3 rd, out vec3 n, out vec3 lp){
  vec3 o = ro - SC; o.xz = rot(YAW) * o.xz; vec3 d = rd; d.xz = rot(YAW) * d.xz;
  vec3 m = 1.0 / d; vec3 k = abs(m) * SH; vec3 nn = -m * o; vec3 t1 = nn - k, t2 = nn + k;
  float tN = max(max(t1.x, t1.y), t1.z), tF = min(min(t2.x, t2.y), t2.z);
  if (tN > tF || tF < 0.0) return vec2(-1.0);
  vec3 nl = -sign(d) * step(t1.yzx, t1.xyz) * step(t1.zxy, t1.xyz);
  lp = o + d * tN; n = nl; n.xz = rot(-YAW) * n.xz;
  return vec2(tN, tF);
}
float capHit(vec3 ro, vec3 rd, vec3 pa, vec3 pb, float ra){
  vec3 ba = pb - pa, oa = ro - pa;
  float baba = dot(ba, ba), bard = dot(ba, rd), baoa = dot(ba, oa), rdoa = dot(rd, oa), oaoa = dot(oa, oa);
  float a = baba - bard * bard, b = baba * rdoa - baoa * bard, c = baba * oaoa - baoa * baoa - ra * ra * baba, h = b * b - a * c;
  if (h >= 0.0) { float t = (-b - sqrt(h)) / a; float y = baoa + t * bard; if (y > 0.0 && y < baba) return t;
    vec3 oc = y <= 0.0 ? oa : ro - pb; b = dot(rd, oc); c = dot(oc, oc) - ra * ra; h = b * b - c; if (h > 0.0) return -b - sqrt(h); }
  return -1.0;
}
float figHit(vec3 ro, vec3 rd){
  float t1 = capHit(ro, rd, FIG + vec3(0.0, 0.014, 0.0), FIG + vec3(0.0, 0.074, 0.0), 0.0115);
  float t2 = capHit(ro, rd, FIG + vec3(0.0, 0.088, 0.0), FIG + vec3(0.0, 0.092, 0.0), 0.0085);
  if (t1 < 0.0) return t2; if (t2 < 0.0) return t1; return min(t1, t2);
}
vec3 night(vec3 r){
  if (r.y < 0.0) return toLinear(uNight) * mix(0.3, 0.8, exp(r.y * 9.0));
  vec3 c = toLinear(uNight) * mix(1.5, 0.35, smoothstep(0.0, 0.6, r.y)) + vec3(0.05, 0.08, 0.1) * exp(-r.y * 30.0);
  vec3 q = r * 420.0; vec3 id = floor(q); float h = hash13(id);
  float star = step(0.972, h) * smoothstep(0.22, 0.0, length(fract(q) - 0.5)) * (0.4 + 0.6 * hash13(id + 7.0));
  float band = exp(-pow(dot(r, normalize(vec3(0.6, 0.25, -0.75))) * 3.2, 2.0)) * fbm(r.xy * 7.0 + r.z * 4.0);
  return c + vec3(0.85, 0.9, 1.0) * star * 2.2 + vec3(0.2, 0.22, 0.34) * band * 0.5;
}
vec3 sky(vec3 rd){
  float y = max(rd.y, 0.0);
  vec3 c = mix(toLinear(uSalt) * 1.04, toLinear(uSky) * 0.86, smoothstep(0.0, 0.5, y));
  return c * (0.97 + 0.05 * fbm(rd.xz / (rd.y + 0.12) * 1.3));
}
float vEdge(vec2 x){
  vec2 n = floor(x), f = fract(x), mg, mr; float md = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); vec2 r = g + hash22(n + g) - f; float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } }
  md = 8.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { vec2 g = mg + vec2(float(i), float(j)); vec2 r = g + hash22(n + g) - f; if (dot(mr - r, mr - r) > 1e-5) md = min(md, dot(0.5 * (mr + r), normalize(r - mr))); }
  return md;
}
vec3 slabShade(vec3 p, vec3 n, vec3 lp, vec3 rd){
  vec3 r = reflect(rd, n);
  float face = step(0.9, abs(dot(n, vec3(sin(-YAW), 0.0, cos(-YAW)))));
  vec3 c = face > 0.5 ? night(r) : toLinear(uSlate) * (0.5 + 0.3 * n.y);
  float e = min(SH.x - abs(lp.x), SH.y - abs(lp.y));
  return c + sky(vec3(0.0, 0.3, 1.0)) * smoothstep(0.012, 0.0, e) * 0.55 * face;
}
vec3 shade(vec3 ro, vec3 rd){
  vec3 n, lp; vec2 hb = boxHit(ro, rd, n, lp);
  float tf = figHit(ro, rd);
  float tg = rd.y < 0.0 ? -ro.y / rd.y : 1e9;
  if (tf > 0.0 && (hb.x < 0.0 || tf < hb.x) && tf < tg) return toLinear(uFigure) * 1.2;
  if (hb.x > 0.0 && hb.x < tg) return slabShade(ro + rd * hb.x, n, lp, rd);
  if (tg > 1e8) return sky(rd);
  vec3 p = ro + rd * tg;
  float fade = exp(-tg * 0.09);
  float ridge = (1.0 - smoothstep(0.0, 0.05, vEdge(p.xz * 2.4))) * exp(-tg * 0.07);
  vec3 alb = toLinear(uSalt) * 0.9 * (0.93 + 0.07 * fbm(p.xz * 3.0)) * (1.0 - 0.22 * ridge);
  float sh = 0.0; vec3 L = normalize(vec3(-0.45, 0.6, -0.55));
  for (int i = 0; i < 4; i++) { vec3 jl = normalize(L + 0.08 * vec3(hash22(vec2(float(i), 1.0)) - 0.5, 0.0).xzy); vec3 nn, ll; sh += boxHit(p + vec3(0.0, 0.001, 0.0), jl, nn, ll).x > 0.0 ? 0.25 : 0.0; }
  sh += figHit(p + vec3(0.0, 0.001, 0.0), L) > 0.0 ? 0.6 : 0.0;
  vec2 lo = p.xz - SC.xz; lo = rot(YAW) * lo;
  float ao = 1.0 - 0.3 * exp(-max(length(max(abs(lo) - SH.xz, 0.0)), 0.0) * 6.0);
  vec3 c = alb * (0.82 + 0.22 * (1.0 - clamp(sh, 0.0, 1.0))) * ao;
  vec3 r = reflect(rd, vec3(0.0, 1.0, 0.0));
  float fres = 0.03 + 0.6 * pow(1.0 - max(-rd.y, 0.0), 5.0);
  vec3 rn, rl; vec2 rb = boxHit(p + vec3(0.0, 0.001, 0.0), r, rn, rl);
  vec3 refl = rb.x > 0.0 ? slabShade(p + r * rb.x, rn, rl, r) : sky(r);
  c = mix(c, refl, clamp(fres * 0.7 + 0.12 * fade, 0.0, 1.0));
  return mix(c, sky(vec3(rd.x, 0.02, rd.z)), 1.0 - exp(-tg * 0.035));
}
void main(){
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec3 ta = vec3(0.0, 1.12, -2.0);
  vec3 ro = vec3(sin(uOrbit) * uDist, 0.34, -2.0 + cos(uOrbit) * uDist);
  vec3 ww = normalize(ta - ro), uu = normalize(cross(ww, vec3(0.0, 1.0, 0.0))), vv = cross(uu, ww);
  vec3 col = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 o = (vec2(float(i % 2), float(i / 2)) - 0.5) * 0.5 / uRes.y;
    col += shade(ro, normalize((uv.x + o.x) * uu + (uv.y + o.y) * vv + 2.5 * ww));
  }
  col = toSRGB(aces(col / 4.0 * 0.92));
  col *= vignette(gl_FragCoord.xy / uRes, 0.18);
  outColor = vec4(col + grain(gl_FragCoord.xy, uFrame) * 0.028, 1.0);
}`;

export const Monolith = (props: Partial<Slots>) => {
  const s = { ...defaults, ...props };
  useFonts(['300 26px Archivo']);
  const f = useCurrentFrame();
  const bar = (1080 - 1920 / 2.39) / 2;
  const wide = { fontFamily: 'Archivo', fontWeight: 300, fontVariationSettings: "'wdth' 125", textTransform: 'uppercase' as const, color: s.slate };
  return (
    <AbsoluteFill style={{ background: s.salt }}>
      <Shader frag={FRAG} uniforms={{ uSalt: hex(s.salt), uSky: hex(s.sky), uSlate: hex(s.slate), uNight: hex(s.night), uFigure: hex(s.figure), uDist: lerp(11.5, 9.2, tween(f, 0, 150, 'drive')), uOrbit: lerp(0.06, -0.3, tween(f, 70, 180, 'inout')) }} />
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: bar + 70, textAlign: 'center', ...wide, fontSize: 26, letterSpacing: '0.62em', opacity: tween(f, 146, 170) }}>{s.claim}</div>
      <div style={{ position: 'absolute', left: 96, top: bar + 52, ...wide, fontSize: 14, letterSpacing: '0.5em', opacity: 0.8 }}>{s.name}</div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: bar, background: '#121214' }} />
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: bar, background: '#121214' }} />
    </AbsoluteFill>
  );
};
