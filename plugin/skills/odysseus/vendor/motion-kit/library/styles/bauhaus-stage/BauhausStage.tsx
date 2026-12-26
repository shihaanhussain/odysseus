// Bauhaus stage (kinetic, energetic): the 1920s stage as a 3D set. Three geometric dancers (a red lacquer disc skirt,
// a cobalt hourglass, a chrome-yellow felt spiral, all with brass joints) dance on a black lacquer stage under three
// spotlights, at 120 BPM (a beat is 15 frames). The spots open on the first beats (each over 8 frames, flash-safe);
// the dancers spin, pivot and bob on the beat while their triangle turns a third; letter boards roll in on eighths
// and spell the word; on the last beats the formation lands. Slots: word, claim, season, palette.
// Light: low key with three practical spots from above, a cool rim from behind, a dim backdrop.
import { useCallback } from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { AdditiveBlending, CatmullRomCurve3, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, PlaneGeometry, Scene, SphereGeometry, SpotLight, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import { lerp, tween, useFonts } from './kit';
import { Studio, type Kit, type Sample, type Setup } from './studio';

export const defaults = { word: 'GEOMETRY', claim: 'Geometry learns to dance.', season: 'The Form Season · 2027', stage: '#151418', red: '#c8322a', yellow: '#f2c21b', cobalt: '#2346a8', brass: '#b48a3c', felt: '#e8dcc4' };
export type Slots = typeof defaults;

const SETUP: Setup = { id: 'bauhaus', ground: 'dark', lights: [
  { role: 'rim', az: 165, el: 28, size: 1.2, dist: 4, power: 0.9, kelvin: 7000 },
  { role: 'top', az: 0, el: 75, size: 2, dist: 4, power: 0.1 },
  { role: 'background', az: 180, el: 0, size: 6, dist: 4, power: 0.045, tint: '#3a3430' },
] };
const SPOTS = [[-1.15, 0.0], [0, -0.45], [1.15, 0.0]];

export const BauhausStage = (props: Partial<Slots>) => {
  const s = { ...defaults, ...props };
  const ready = useFonts(['600 120px Jost', '300 30px Jost']);
  const f = useCurrentFrame();
  const make = useCallback((kit: Kit) => {
    const scene = new Scene();
    const floor = new Mesh(new PlaneGeometry(14, 14), new MeshPhysicalMaterial({ color: s.stage, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    const red = kit.surface('gloss', s.red); const cobalt = kit.surface('gloss', s.cobalt); const yellow = kit.surface('gloss', s.yellow);
    const brass = kit.surface('metal', s.brass); const felt = kit.surface('clay', s.felt, { scale: 40, relief: 0.6 });
    const part = (g: Group, m: Mesh) => { m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    // A: disc skirt
    const A = new Group();
    part(A, new Mesh(new CylinderGeometry(0.46, 0.46, 0.035, 64), red)).position.y = 0.5;
    part(A, new Mesh(new ConeGeometry(0.13, 0.5, 48), red)).position.y = 0.78;
    part(A, new Mesh(new SphereGeometry(0.11, 40, 24), felt)).position.y = 1.12;
    part(A, new Mesh(new TorusGeometry(0.16, 0.012, 12, 64), brass)).position.y = 1.12;
    for (const k of [-1, 1]) { const arm = part(A, new Mesh(new CylinderGeometry(0.012, 0.012, 0.55, 12), brass)); arm.position.set(k * 0.3, 0.86, 0); arm.rotation.z = k * 1.2; part(A, new Mesh(new SphereGeometry(0.05, 24, 16), brass)).position.set(k * 0.54, 0.98, 0); }
    part(A, new Mesh(new CylinderGeometry(0.015, 0.015, 0.5, 12), brass)).position.y = 0.25;
    // B: cobalt hourglass
    const B = new Group();
    part(B, new Mesh(new ConeGeometry(0.26, 0.5, 48), cobalt)).position.y = 0.25;
    const top = part(B, new Mesh(new ConeGeometry(0.3, 0.55, 48), cobalt)); top.position.y = 0.77; top.rotation.x = Math.PI;
    for (const k of [-1, 1]) part(B, new Mesh(new SphereGeometry(0.09, 32, 20), brass)).position.set(k * 0.36, 1.02, 0);
    const dome = part(B, new Mesh(new SphereGeometry(0.13, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), felt)); dome.position.y = 1.08;
    // C: yellow spiral
    const C = new Group();
    const helix = new CatmullRomCurve3(Array.from({ length: 60 }, (_, i) => { const u = i / 59; const r = lerp(0.34, 0.1, u); return new Vector3(Math.cos(u * 22) * r, 0.08 + u * 0.62, Math.sin(u * 22) * r); }));
    const spiral = part(C, new Mesh(new TubeGeometry(helix, 400, 0.028, 12), yellow));
    part(C, new Mesh(new CylinderGeometry(0.08, 0.1, 0.36, 40), yellow)).position.y = 0.86;
    const halo = part(C, new Mesh(new CylinderGeometry(0.2, 0.2, 0.025, 64), brass)); halo.position.y = 1.14; halo.rotation.x = 0.35;
    part(C, new Mesh(new SphereGeometry(0.085, 32, 20), felt)).position.y = 1.12;
    const dancers = [A, B, C]; dancers.forEach((d) => scene.add(d));
    // letter boards
    const letters = s.word.split('').map((ch, i) => { const m = kit.words(ch, { font: 'Jost', weight: 600, color: s.felt, height: 0.62, track: 0 }); (m.material as MeshPhysicalMaterial).emissive.set(s.felt); (m.material as MeshPhysicalMaterial).emissiveIntensity = 0.3; m.position.set((i - (s.word.length - 1) / 2) * 0.5, 0.42, -1.6); scene.add(m); return m; });
    // three spots with faint beams
    const spots = SPOTS.map(([x, z]) => {
      const l = new SpotLight('#fff1dc', 0, 0, 0.36, 0.45, 2); l.position.set(x, 3.4, z + 0.6); l.target.position.set(x, 0, z); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.0003;
      const beam = new Mesh(new ConeGeometry(0.95, 3.4, 48, 1, true), new MeshBasicMaterial({ color: '#fff1dc', transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
      beam.position.set(x, 1.7, z + 0.3); scene.add(l, l.target, beam); return { l, beam };
    });
    const rig = kit.rig(SETUP, { height: 1.2, view: { from: [0, 1.4, 5.2], at: [0, 0.6, 0] } });
    scene.add(...rig.objects);
    return {
      scene,
      update: (t: number, sm: Sample) => {
        spots.forEach(({ l, beam }, i) => { const on = tween(t, i * 10, i * 10 + 8, 'out'); l.intensity = 38 * on; (beam.material as MeshBasicMaterial).opacity = 0.011 * on; });
        const turn = tween(t, 30, 120, 'inout') * ((Math.PI * 2) / 3); const land = tween(t, 120, 150, 'out');
        dancers.forEach((d, k) => { const a = turn + (k * Math.PI * 2) / 3 + Math.PI / 2; d.position.set(Math.cos(a) * 1.05 * lerp(1, 1.1, land), 0, Math.sin(a) * 0.55 - 0.05); });
        const beat = (x: number) => Math.sin(Math.PI * ((x % 15) / 15)) ** 2;
        A.rotation.y = t < 130 ? Math.max(0, t - 30) * 0.32 : (100 * 0.32) + (1 - Math.exp(-(t - 130) / 6)) * 3;
        B.rotation.y = Math.sin(Math.floor(t / 15) * 1.7) * 0.8 * (1 - land) ;
        C.position.y = 0.06 * beat(t) * (1 - land); spiral.scale.y = 1 - 0.12 * beat(t) * (1 - land);
        letters.forEach((m, i) => { const at = 60 + i * 7.5; const k = tween(t, at, at + 7, 'out'); m.position.x = (i - (letters.length - 1) / 2) * 0.5 + (1 - k) * (i % 2 ? 4 : -4); m.visible = k > 0.001; });
        rig.update(0, sm, scene);
      },
    };
  }, [s.word, s.stage, s.red, s.yellow, s.cobalt, s.brass, s.felt]);
  const view = useCallback((t: number) => {
    const p = tween(t, 0, 180, 'inout');
    return { from: [lerp(-0.5, 0.4, p), lerp(1.5, 1.2, p), lerp(5.4, 4.7, p)] as [number, number, number], at: [0, 0.62, -0.2] as [number, number, number], fov: 32 };
  }, []);
  return (
    <AbsoluteFill style={{ background: s.stage }}>
      {ready && <Studio make={make} view={view} samples={24} shutter={140} exposure={1.1} glow={0.18} vignette={0.7} grain={0.03} />}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 84, textAlign: 'center', fontFamily: 'Jost', color: s.felt, opacity: tween(f, 150, 168) }}>
        <div style={{ fontWeight: 300, fontSize: 30, letterSpacing: '0.5em', textTransform: 'uppercase', paddingLeft: '0.5em' }}>{s.claim}</div>
        <div style={{ fontWeight: 600, fontSize: 14, letterSpacing: '0.5em', textTransform: 'uppercase', marginTop: 14, color: s.yellow }}>{s.season}</div>
      </div>
    </AbsoluteFill>
  );
};
