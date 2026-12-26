// Cut-up couture (kinetic, fast): a fashion-week teaser cut on a 120 BPM grid (a beat is 15 frames). Macro fabrics
// (silk, leather, sequins, pearls, pleats) are drawn by one shader; cuts land on eighths, then split panels re-cut on
// every beat, then four-frame cuts, then a hard stop on the house name. Words slam in on beats in a Didone italic.
// Flash-safe by design: every fabric sits in the same mid-dark brightness band, the bright acid pleat only ever fills
// a panel, and words change at most twice a second. Slots: house, season, claim, words, palette. Light: 2d: one hard
// key from high left on every fabric, so cuts match.
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { tween, useFonts } from './kit';
import { GLSL, Shader, hex } from './shader';

export const defaults = { house: 'Orsen', season: 'SS27', claim: 'Ten minutes. One season.', words: ['Silk', 'Leather', 'Sequin', 'Pearl'], plum: '#151017', chalk: '#efe9e1', acid: '#d7f24a', oxblood: '#4a1420', champagne: '#c9b48a' };
export type Slots = typeof defaults;

// fabrics: 0 silk, 1 leather, 2 sequins, 3 pearls, 4 pleats. Layouts: 0 full, 1 two columns, 2 three columns, 3 two rows, 4 grid of four, 5 ground
type Shot = [at: number, layout: number, ids: number[], zoom: number[]];
const FAST = Array.from({ length: 8 }, (_, i): Shot => [120 + i * 4, 0, [[1, 0, 2, 3][i % 4]], [i % 2 ? 2.1 : 1.2]]);
const SHOTS: Shot[] = [
  [0, 0, [0], [1]], [8, 0, [0], [2.4]], [15, 0, [1], [1]], [22, 0, [1], [2.6]], [30, 0, [2], [1]], [37, 0, [2], [2.2]], [45, 0, [3], [1]], [52, 0, [3], [2]],
  [60, 1, [0, 1], [1, 1.5]], [75, 2, [2, 4, 0], [1.2, 1, 1.7]], [90, 3, [3, 1], [1, 1.8]], [105, 4, [0, 2, 1, 4], [1.4, 1, 1.2, 1]],
  ...FAST, [152, 5, [], []],
];

const FRAG = GLSL + /* glsl */ `
vec3 lit(vec3 base, vec3 n, float k, float spec){
  vec3 L = normalize(vec3(-0.55, 0.5, 0.67));
  float s = pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), k);
  return base * (0.16 + 1.0 * max(dot(n, L), 0.0)) + vec3(1.0, 0.95, 0.88) * s * spec;
}
float silkH(vec2 p, float t){ float c = p.x * 3.0 + 1.7 * sin(p.y * 1.2 + t * 0.03) + 0.9 * fbm(p * 0.8); return sin(c * 2.0) * 0.6 + sin(c * 3.7 + 1.0) * 0.3; }
vec3 silk(vec2 p, float t){
  float e = 0.004; float h = silkH(p, t);
  vec3 n = normalize(vec3(-(silkH(p + vec2(e, 0.0), t) - h) / e * 0.09, -(silkH(p + vec2(0.0, e), t) - h) / e * 0.09, 1.0));
  return lit(toLinear(uOxblood) * 1.3, n, 16.0, 0.4);
}
float leatherH(vec2 p){
  vec2 q = p * 21.0, n = floor(q), f = fract(q); float a = 8.0, b = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); vec2 r = g + hash22(n + g) - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  return smoothstep(0.0, 0.35, sqrt(b) - sqrt(a)) + 0.08 * noise(p * 200.0);
}
vec3 leather(vec2 p){
  float e = 0.0012; float h = leatherH(p);
  vec3 n = normalize(vec3(-(leatherH(p + vec2(e, 0.0)) - h) / e * 0.006, -(leatherH(p + vec2(0.0, e)) - h) / e * 0.006, 1.0));
  return lit(vec3(0.03, 0.022, 0.026), n, 24.0, 0.28);
}
vec3 sequins(vec2 p, float t){
  vec2 q = p * 27.0, r = vec2(1.0, 1.732), h = r * 0.5;
  vec2 a = mod(q, r) - h, b = mod(q - h, r) - h; vec2 gv = dot(a, a) < dot(b, b) ? a : b; vec2 id = q - gv;
  float d = length(gv);
  vec2 tilt = (hash22(id) - 0.5) * 0.9 + 0.12 * vec2(sin(t * 0.09 + id.x), cos(t * 0.07 + id.y));
  vec3 n = normalize(vec3(tilt + gv * 0.3, 1.0));
  vec3 c = lit(toLinear(uChamp) * 0.55, n, 50.0, 1.3) * smoothstep(0.06, 0.09, d);
  return mix(toLinear(uPlum) * 0.5, c, smoothstep(0.48, 0.45, d));
}
vec3 pearls(vec2 p){
  vec2 q = p * 12.0; q.x += floor(q.y) * 0.5; vec2 gv = fract(q) - 0.5, id = floor(q);
  float rr = 0.43 + 0.04 * hash12(id); float d = length(gv);
  if (d > rr) return toLinear(uPlum) * 0.4 * smoothstep(rr + 0.1, rr, d) + toLinear(uPlum) * 0.2;
  vec3 n = vec3(gv / rr, sqrt(max(0.0, 1.0 - d * d / (rr * rr))));
  float rim = pow(1.0 - n.z, 2.0);
  return lit(toLinear(uChalk) * 0.42, n, 60.0, 1.1) + (0.5 + 0.5 * cos(6.2831 * (rim * 1.3 + vec3(0.0, 0.33, 0.67)))) * rim * 0.08;
}
vec3 pleats(vec2 p, float t){
  float u = p.x * 11.0 + 0.5 * sin(p.y * 2.0 + t * 0.02); float f = fract(u);
  float slope = f < 0.56 ? 1.0 : -1.3;
  vec3 n = normalize(vec3(slope * 0.9, 0.0, 1.0));
  return lit(toLinear(uAcid) * 0.26, n, 20.0, 0.25) * (0.8 + 0.2 * smoothstep(0.0, 0.08, abs(f - 0.56)));
}
vec3 fabric(float id, vec2 p, float t){
  if (id < 0.5) return silk(p, t); if (id < 1.5) return leather(p); if (id < 2.5) return sequins(p, t); if (id < 3.5) return pearls(p); return pleats(p, t);
}
void main(){
  vec2 uv = gl_FragCoord.xy / uRes; uv.y = 1.0 - uv.y;
  int lay = int(uLayout + 0.5); int k = 0; float gut = 0.0;
  if (lay == 1) { k = uv.x < 0.5 ? 0 : 1; gut = abs(uv.x - 0.5); }
  else if (lay == 2) { k = int(min(uv.x * 3.0, 2.0)); gut = min(abs(uv.x - 0.3333), abs(uv.x - 0.6667)); }
  else if (lay == 3) { k = uv.y < 0.5 ? 0 : 1; gut = abs(uv.y - 0.5) * uRes.y / uRes.x; }
  else if (lay == 4) { k = (uv.x < 0.5 ? 0 : 1) + (uv.y < 0.5 ? 0 : 2); gut = min(abs(uv.x - 0.5), abs(uv.y - 0.5) * uRes.y / uRes.x); }
  else gut = 1.0;
  float id = k == 0 ? uIds.x : k == 1 ? uIds.y : k == 2 ? uIds.z : uIds.w;
  float zm = k == 0 ? uZoom.x : k == 1 ? uZoom.y : k == 2 ? uZoom.z : uZoom.w;
  vec3 col = toLinear(uPlum) * 1.1;
  if (lay != 5) {
    col = vec3(0.0);
    for (int i = 0; i < 4; i++) {
      vec2 o = rot(0.4636) * (vec2(float(i % 2), float(i / 2)) - 0.5) * 0.5;
      vec2 p = (gl_FragCoord.xy + o - 0.5 * uRes) / uRes.y / (zm * uPush) + vec2(float(k) * 7.3 + uFrame * 0.006, float(k) * 3.1);
      col += fabric(id, p, uFrame) * 0.25;
    }
  }
  if (lay != 0 && lay != 5 && gut < 0.0025) col = toLinear(uPlum);
  col = toSRGB(aces(col * 1.5));
  col *= vignette(gl_FragCoord.xy / uRes, 0.3);
  outColor = vec4(col + grain(gl_FragCoord.xy, uFrame) * 0.035, 1.0);
}`;

export const CutUpCouture = (props: Partial<Slots>) => {
  const s = { ...defaults, ...props };
  useFonts(['italic 400 340px "Bodoni Moda"', '400 300px "Bodoni Moda"', '500 16px Inter']);
  const f = useCurrentFrame();
  const shot = [...SHOTS].reverse().find(([at]) => f >= at) ?? SHOTS[0];
  const [at, layout, ids, zoom] = shot;
  const pad = (a: number[]) => [0, 1, 2, 3].map((i) => a[i] ?? 0);
  const beat = Math.floor(f / 15);
  const word = beat < 4 ? s.words[beat] : null;
  const slam = 1 + 0.1 * (1 - tween(f - beat * 15, 0, 4, 'out'));
  const label = { fontFamily: 'Inter', fontWeight: 500, fontSize: 16, letterSpacing: '0.3em', textTransform: 'uppercase' as const, color: s.chalk, opacity: 0.85 };
  return (
    <AbsoluteFill style={{ background: s.plum }}>
      <Shader frag={FRAG} uniforms={{ uPlum: hex(s.plum), uChalk: hex(s.chalk), uAcid: hex(s.acid), uOxblood: hex(s.oxblood), uChamp: hex(s.champagne), uLayout: layout, uIds: pad(ids), uZoom: pad(zoom.length ? zoom : [1]), uPush: 1 + 0.04 * ((f - at) / 15) }} />
      {word && <div style={{ position: 'absolute', left: 110, bottom: 40, fontFamily: 'Bodoni Moda', fontStyle: 'italic', fontWeight: 400, fontSize: 340, lineHeight: 1, letterSpacing: '-0.03em', color: s.chalk, transform: `scale(${slam})`, transformOrigin: '0% 100%' }}>{word}</div>}
      {f >= 60 && f < 152 && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontFamily: 'Bodoni Moda', fontWeight: 400, fontSize: 300, letterSpacing: '0.02em', textTransform: 'uppercase', color: s.chalk, textShadow: '0 0 60px rgba(10,6,12,0.55)' }}>{s.house}</div>}
      {f >= 152 && (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeContent: 'center', textAlign: 'center', transform: `scale(${1 + 0.02 * tween(f, 152, 180)})` }}>
          <div style={{ fontFamily: 'Bodoni Moda', fontWeight: 400, fontSize: 250, textTransform: 'uppercase', letterSpacing: '0.02em', color: s.chalk, lineHeight: 1 }}>{s.house}</div>
          <div style={{ ...label, fontSize: 22, marginTop: 34 }}>{s.claim}</div>
          <div style={{ ...label, fontSize: 22, color: s.acid, marginTop: 18, opacity: 1 }}>{s.season}</div>
        </div>
      )}
      {f < 152 && <div style={{ position: 'absolute', left: 64, top: 52, ...label }}>{s.season} · Look {String(Math.min(beat + 1, 12)).padStart(2, '0')}</div>}
      {f < 152 && <div style={{ position: 'absolute', right: 64, top: 52, ...label, fontVariantNumeric: 'tabular-nums' }}>00:{String(Math.floor(f / 30)).padStart(2, '0')}:{String(f % 30).padStart(2, '0')}</div>}
    </AbsoluteFill>
  );
};
