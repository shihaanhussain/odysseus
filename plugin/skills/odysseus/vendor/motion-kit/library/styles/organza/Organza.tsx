// Organza (still, ethereal): sheer veils drift in slow motion in a pearl void, lit from behind. A sheer cloth is clear
// where it faces the lens and turns opaque and bright where it folds away, so every fold draws itself in light. A front
// veil sweeps across and uncovers the word, left to right: the veil is the wipe. Dust turns in the back light.
// Slots: title, line, palette (pearl, blush, champagne, lilac, ink). Light: 2d: a warm back light, high right, soft.
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { tween, useFonts } from './kit';
import { GLSL, Shader, hex } from './shader';

export const defaults = { title: 'Worn like air.', line: 'Eau de parfum · Nº 3', pearl: '#f4efe9', blush: '#ecd3cf', champagne: '#e7d6b8', lilac: '#a39bab', ink: '#5e4f53' };
export type Slots = typeof defaults;

const ANG = 0.34; // fold direction of the front veil, radians from vertical
const SEED = 4.1;

const FRAG = GLSL + /* glsl */ `
float drape(vec2 q, float t, float seed, float freq){
  float a = q.x, c = q.y * freq;
  c += 4.2 * sin(a * 1.1 + t * 0.012 + seed) + 3.0 * fbm(vec2(a * 0.7 + seed, t * 0.004 + seed));
  return 0.62 * sin(c + 0.9 * sin(a * 0.9 + seed) + t * 0.02)
       + 0.28 * sin(c * 1.9 + 1.4 * sin(a * 1.6 + seed * 2.0) - t * 0.026)
       + 0.12 * sin(c * 3.3 + 2.4 * noise(vec2(a * 2.2, seed)) + t * 0.031);
}
vec4 veil(vec2 p, float t, float ang, float freq, float amp, float off, float seed, float soft, float a0, float drift){
  vec2 dir = vec2(sin(ang), cos(ang)); vec2 perp = vec2(dir.y, -dir.x);
  float tt = t * drift; float ep = 0.0016;
  float h = drape(vec2(dot(p, dir), dot(p, perp)), tt, seed, freq);
  vec2 px = p + vec2(ep, 0.0), py = p + vec2(0.0, ep);
  float hx = drape(vec2(dot(px, dir), dot(px, perp)), tt, seed, freq);
  float hy = drape(vec2(dot(py, dir), dot(py, perp)), tt, seed, freq);
  vec3 n = normalize(vec3(-(hx - h) / ep * amp, -(hy - h) / ep * amp, 1.0));
  float alpha = 1.0 - pow(1.0 - a0, 1.0 / max(n.z, 0.07));
  float along = dot(p, dir), across = dot(p, perp);
  float e = across - off - 0.04 * sin(along * 2.6 + t * 0.02 + seed);
  float inside = smoothstep(-soft, soft, e);
  float hem = exp(-abs(e) / (0.0035 + soft)) * 0.45;
  vec3 L = normalize(vec3(0.5, 0.6, 0.62));
  float lit = clamp(0.42 + 0.7 * dot(n, L), 0.0, 1.25);
  float sheen = pow(1.0 - n.z, 1.3);
  float glint = pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), 30.0);
  vec3 base = mix(toLinear(uBlush) * 0.34, toLinear(uPearl) * 0.8, smoothstep(-0.9, 0.9, h));
  vec3 col = base * lit + toLinear(uChamp) * sheen * 3.2 + vec3(1.0, 0.94, 0.86) * glint * 2.4;
  float a = clamp((alpha + hem) * inside, 0.0, 0.95);
  return vec4(col * a, a);
}
vec3 motes(vec2 p, float t){
  vec3 c = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    float sc = k == 0 ? 11.0 : 19.0;
    vec2 q = p * sc + vec2(0.0, -t * (k == 0 ? 0.012 : 0.02));
    vec2 id = floor(q); vec2 o = hash22(id + float(k) * 17.0);
    vec2 c0 = id + 0.2 + 0.6 * o + 0.15 * vec2(sin(t * 0.03 + o.x * 6.0), cos(t * 0.025 + o.y * 6.0));
    float d = length(q - c0);
    float on = step(0.72, hash12(id + 3.3 + float(k)));
    c += vec3(1.0, 0.95, 0.86) * on * smoothstep(k == 0 ? 0.09 : 0.05, 0.0, d) * (k == 0 ? 0.18 : 0.32);
  }
  return c;
}
vec3 frame(vec2 p){
  float t = uFrame;
  vec2 src = vec2(1.5, 0.86);
  float glow = exp(-length(p - src) * 1.5);
  vec3 c = mix(toLinear(uLilac) * 0.26, toLinear(uBlush) * 0.6, smoothstep(-0.2, 1.4, p.y + p.x * 0.32)) + vec3(1.0, 0.9, 0.78) * glow * 0.55;
  vec4 back = veil(p, t, -0.95, 8.0, 0.1, -9.0, 1.7, 0.02, 0.16, 0.7);
  back.rgb = mix(back.rgb, c * back.a, 0.35);
  c = c * (1.0 - back.a) + back.rgb;
  c += toLinear(motes(p, t)) * glow * 3.0;
  vec4 mid = veil(p, t, 1.15, 11.0, 0.09, uMid, 6.3, 0.006, 0.22, 1.0);
  c = c * (1.0 - mid.a) + mid.rgb;
  vec4 front = veil(p, t, ${ANG.toFixed(3)}, 13.0, 0.08, uFront, ${SEED.toFixed(2)}, 0.0025, 0.24, 1.2);
  c = c * (1.0 - front.a) + front.rgb;
  return c;
}
void main(){
  vec2 px = gl_FragCoord.xy; vec3 c = vec3(0.0);
  for (int i = 0; i < 4; i++) { vec2 o = rot(0.4636) * (vec2(float(i % 2), float(i / 2)) - 0.5) * 0.5; c += frame((px + o) / uRes.y); }
  c = toSRGB(aces(c / 4.0 * 1.15));
  c *= vignette(px / uRes, 0.14);
  outColor = vec4(c + grain(px, uFrame) * 0.022, 1.0);
}`;

// where the front veil's hem crosses each height of the frame (same maths as the shader), as CSS pixels
const hemX = (off: number, t: number, yCss: number) => {
  const dir = [Math.sin(ANG), Math.cos(ANG)]; const perp = [dir[1], -dir[0]];
  const y = (1080 - yCss) / 1080; let x = (off - perp[1] * y) / perp[0];
  for (let i = 0; i < 4; i++) { const along = x * dir[0] + y * dir[1]; x = (off + 0.04 * Math.sin(along * 2.6 + t * 0.02 + SEED) - perp[1] * y) / perp[0]; }
  return x * 1080;
};

export const Organza = (props: Partial<Slots>) => {
  const s = { ...defaults, ...props };
  useFonts(['italic 300 168px Cormorant', '500 20px Cormorant']);
  const f = useCurrentFrame();
  const front = -0.6 + 2.6 * tween(f, 58, 128, 'drive');
  const mid = 0.9 - 0.25 * tween(f, 0, 180, 'inout');
  const ys = Array.from({ length: 25 }, (_, i) => (i / 24) * 1080);
  const edge = ys.map((y) => `${hemX(front, f, y).toFixed(1)}px ${y.toFixed(1)}px`);
  const clear = `polygon(0px 0px, ${edge.join(', ')}, 0px 1080px)`;
  const under = `polygon(${edge.join(', ')}, 1920px 1080px, 1920px 0px)`;
  const word = (extra: React.CSSProperties) => (
    <div style={{ position: 'absolute', left: 300, top: 390, ...extra }}>
      <div style={{ fontFamily: 'Cormorant', fontWeight: 500, fontSize: 20, letterSpacing: '0.42em', textTransform: 'uppercase', color: s.ink, opacity: 0.7, marginBottom: 28, marginLeft: 8 }}>{s.line}</div>
      <div style={{ fontFamily: 'Cormorant', fontStyle: 'italic', fontWeight: 300, fontSize: 168, lineHeight: 1, letterSpacing: '-0.02em', color: s.ink }}>{s.title}</div>
    </div>
  );
  return (
    <AbsoluteFill style={{ background: s.pearl }}>
      <Shader frag={FRAG} uniforms={{ uPearl: hex(s.pearl), uBlush: hex(s.blush), uChamp: hex(s.champagne), uLilac: hex(s.lilac), uFront: front, uMid: mid }} />
      <div style={{ position: 'absolute', inset: 0, clipPath: clear, opacity: tween(f, 40, 70) }}>{word({})}</div>
      <div style={{ position: 'absolute', inset: 0, clipPath: under, opacity: 0.3 * tween(f, 40, 70), filter: 'blur(3px)' }}>{word({})}</div>
    </AbsoluteFill>
  );
};
