// Golden angle (still, nature): a macro bloom that opens in the order nature uses. 140 petals sit at the golden angle
// (137.5 degrees) around the heart; the outer ones open first, the inner ones last. Low morning sun rims the petals from
// behind, dew holds the light, and the garden behind falls into soft bokeh. The camera starts at petal height and rises
// over the flower until the spiral itself is the picture. 3D studio: soft shadows and lens blur come from the samples.
// Slots: claim, line, palette (petal, tip, heart, ground, rim, ink). Light: top-light-tabletop with a warm rim (sun).
import { useCallback } from 'react';
import { AbsoluteFill, random, useCurrentFrame } from 'remotion';
import { BufferAttribute, CanvasTexture, CatmullRomCurve3, Color, DoubleSide, Group, Mesh, MeshPhysicalMaterial, PlaneGeometry, RepeatWrapping, Scene, SphereGeometry, TubeGeometry, Vector3 } from 'three';
import { lerp, tween, useFonts } from './kit';
import { Studio, type Kit, type Sample, type Setup } from './studio';

export const defaults = { claim: 'Grown in the right order.', line: 'Botanical serum · Nº 137', petal: '#f3e7dc', tip: '#e2937d', heart: '#c2ae4c', ground: '#5d7050', rim: '#ffcf86', ink: '#efe6d4' };
export type Slots = typeof defaults;

const GA = Math.PI * (3 - Math.sqrt(5)); const N = 140;
const SETUP = (rim: string, ground: string): Setup => ({ id: 'golden-angle', ground: 'mid', lights: [
  { role: 'top', az: 10, el: 70, size: 2.4, dist: 3, power: 1.1 },
  { role: 'rim', az: 155, el: 18, size: 0.7, dist: 3, power: 2.4, tint: rim },
  { role: 'fill', az: -35, el: 12, size: 1.6, dist: 2.5, power: 0.3 },
  { role: 'background', az: 180, el: 0, size: 4, dist: 3, power: 0.5, tint: ground },
] });

const petalGeo = (a: Color, b: Color) => {
  const g = new PlaneGeometry(1, 1, 10, 18); const p = g.attributes.position; const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i); const v = p.getY(i) + 0.5;
    const w = Math.sin(Math.PI * Math.min(1, v * 0.985)) ** 0.7 * 0.44 * (1 - 0.2 * v);
    const x = u * 2 * w; p.setXYZ(i, x, v, x * x * 1.7 + 0.14 * v * v);
    const c = a.clone().lerp(b, v ** 1.6); col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
};
const groundTexture = (base: string) => {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d')!;
  x.fillStyle = base; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 140; i++) { const r = (k: string) => random(`ga-g${i}-${k}`); x.fillStyle = r('c') > 0.7 ? 'rgba(255,240,200,0.55)' : r('c') > 0.35 ? 'rgba(20,34,18,0.45)' : 'rgba(110,130,80,0.5)'; x.beginPath(); x.arc(r('x') * 512, r('y') * 512, 6 + r('s') * 40, 0, 7); x.fill(); }
  const t = new CanvasTexture(c); t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(3, 3); return t;
};

export const GoldenAngle = (props: Partial<Slots>) => {
  const s = { ...defaults, ...props };
  useFonts(['400 104px "Instrument Serif"', 'italic 400 104px "Instrument Serif"']);
  const f = useCurrentFrame();
  const make = useCallback((kit: Kit) => {
    const scene = new Scene();
    const ground = new Mesh(new PlaneGeometry(12, 12), new MeshPhysicalMaterial({ map: groundTexture(s.ground), roughness: 0.95, color: '#c8d0b8' }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -1.5; ground.receiveShadow = true; scene.add(ground);
    const stem = new Mesh(new TubeGeometry(new CatmullRomCurve3([new Vector3(0.04, -0.32, -0.02), new Vector3(0.02, -0.15, 0), new Vector3(0, -0.02, 0)]), 24, 0.012, 10), kit.surface('gloss', '#6f8a4a'));
    stem.castShadow = true; scene.add(stem);
    const mat = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, sheen: 1, sheenColor: new Color('#fff3ea'), sheenRoughness: 0.35, side: DoubleSide, clearcoat: 0.15 });
    const geo = petalGeo(new Color(s.petal), new Color(s.tip));
    const glass = kit.surface('glass', '#eef8ff', { tint: 0.05 });
    const petals: { tilt: Group; i: number }[] = [];
    for (let i = 0; i < N; i++) {
      const az = new Group(); az.rotation.y = i * GA; const tilt = new Group(); tilt.position.x = 0.0055 * Math.sqrt(i);
      const m = new Mesh(geo, mat); m.rotation.y = -Math.PI / 2; m.scale.setScalar(0.07 + 0.19 * (i / N) ** 0.6); m.castShadow = true; m.receiveShadow = true;
      if (i > 60 && i % 9 === 0) { const d = new Mesh(new SphereGeometry(1, 32, 20), glass); d.scale.setScalar(0.045 + random(`ga-d${i}`) * 0.03); d.position.set((random(`ga-u${i}`) - 0.5) * 0.2, 0.45 + random(`ga-v${i}`) * 0.3, 0.07); m.add(d); }
      tilt.add(m); az.add(tilt); scene.add(az); petals.push({ tilt, i });
    }
    const heart = kit.surface('clay', s.heart, { scale: 30, relief: 1 });
    for (let j = 0; j < 150; j++) { const r = 0.0042 * Math.sqrt(j); const b = new Mesh(new SphereGeometry(0.0062, 12, 8), heart); b.position.set(Math.cos(j * GA) * r, 0.03 - r * 0.35, Math.sin(j * GA) * r); b.castShadow = true; scene.add(b); }
    const rig = kit.rig(SETUP(s.rim, s.ground), { height: 0.35, view: { from: [0, 0.3, 0.6], at: [0, 0.02, 0] } });
    scene.add(...rig.objects);
    return {
      scene,
      update: (t: number, sm: Sample) => {
        for (const { tilt, i } of petals) {
          const k = i / N; const start = 70 * (1 - k); const o = tween(t, start, start + 80, 'out');
          const closed = lerp(86, 72, k); const open = lerp(74, 6, k ** 0.8);
          tilt.rotation.z = -(Math.PI / 2 - (lerp(closed, open, o) * Math.PI) / 180);
        }
        rig.update(0, sm, scene);
      },
    };
  }, [s.petal, s.tip, s.heart, s.ground, s.rim]);
  const view = useCallback((t: number) => {
    const rise = tween(t, 64, 152, 'inout');
    const el = lerp(10, 82, rise) * (Math.PI / 180); const az = lerp(-0.25, 0.6, rise); const d = lerp(1.3, 1.12, rise);
    const from: [number, number, number] = [Math.sin(az) * Math.cos(el) * d, 0.03 + Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d];
    return { from, at: [0, 0.03, 0] as [number, number, number], fov: 26, aperture: 0.012, focus: d * lerp(0.96, 1, rise) };
  }, []);
  return (
    <AbsoluteFill style={{ background: s.ground }}>
      <Studio make={make} view={view} samples={32} shutter={70} exposure={1.15} glow={0.14} vignette={0.55} grain={0.022} />
      <div style={{ position: 'absolute', left: 110, top: 92, fontFamily: 'Instrument Serif', fontSize: 30, letterSpacing: '0.02em', color: s.ink, opacity: 0.85 }}>{s.line}</div>
      <div style={{ position: 'absolute', left: 110, bottom: 96, fontFamily: 'Instrument Serif', fontStyle: 'italic', fontSize: 104, lineHeight: 1, color: s.ink, opacity: tween(f, 146, 170) }}>{s.claim}</div>
    </AbsoluteFill>
  );
};
