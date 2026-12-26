// Hinged panels: rigid panels that fold like the product (a screen, a map, a frame). Real 3D, real thickness.
// Drive `open` from your own tween: 1 is flat, 0 is a closed stack. Needs @remotion/three.
import { useThree } from '@react-three/fiber';
import { ThreeCanvas } from '@remotion/three';
import { useMemo, type ReactNode } from 'react';
import { useVideoConfig } from 'remotion';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

type View = { /** degrees around */ around: number; /** degrees up */ up: number; distance: number };
const Camera = ({ around, up, distance, lookY }: View & { lookY: number }) => {
  const { camera } = useThree();
  const a = (around * Math.PI) / 180;
  const e = (up * Math.PI) / 180;
  camera.position.set(Math.sin(a) * Math.cos(e) * distance, lookY + Math.sin(e) * distance, Math.cos(a) * Math.cos(e) * distance);
  camera.lookAt(0, lookY, 0);
  return null;
};

export const HingedPanels = ({ open, colors, view, length = 1.5, depth = 1.9, thickness = 0.12 }: {
  open: number; /** one colour per panel */ colors: string[]; view: View; length?: number; depth?: number; thickness?: number;
}) => {
  const { width, height } = useVideoConfig();
  const box = useMemo(() => new RoundedBoxGeometry(length, thickness, depth, 5, thickness * 0.3), [length, thickness, depth]);
  const angle = (1 - open) * Math.PI;
  // each hinge sits on the opposite face to the last one, so the panels stack instead of passing through each other
  const panel = (i: number): ReactNode => i >= colors.length ? null : (
    <>
      <mesh geometry={box} position={[length / 2, 0, 0]}><meshStandardMaterial color={colors[i]} roughness={0.55} metalness={0.05} /></mesh>
      {i + 1 < colors.length && (
        <group position={[length, (i % 2 ? -1 : 1) * (thickness / 2), 0]} rotation={[0, 0, (i % 2 ? -1 : 1) * angle]}>
          <group position={[0, (i % 2 ? 1 : -1) * (thickness / 2), 0]}>{panel(i + 1)}</group>
        </group>
      )}
    </>
  );
  // keep the object centred as it folds: odd panels swing, even ones stay level
  const swing = colors.filter((_, i) => i % 2).length;
  const span = (colors.length - swing) * length + swing * length * Math.cos(angle);
  return (
    <ThreeCanvas width={width} height={height} camera={{ fov: 30, near: 0.1, far: 100 }} gl={{ antialias: true }}>
      <Camera {...view} lookY={thickness * 0.5} />
      <ambientLight intensity={0.9} />
      <directionalLight position={[-3, 6, 4]} intensity={2.4} />
      <directionalLight position={[5, 1.5, -3]} intensity={0.7} />
      <group position={[-span / 2, 0, 0]}>{panel(0)}</group>
    </ThreeCanvas>
  );
};
