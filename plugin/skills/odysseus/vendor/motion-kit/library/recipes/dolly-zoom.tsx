// Dolly zoom, built from flat layers: the camera moves while the lens zooms the other way, so the subject keeps its size and
// the world behind it stretches or flattens. Each layer is a plane at a distance (`depth`) from the camera's start; its scale
// is the lens over the distance, and the lens changes with the camera so the subject's plane stays at scale 1. No three.js:
// it works on flat styles and cut-out photos. In three.js, keep distance x tan(fov / 2) constant instead.
// 'out' (camera back, lens longer) makes the background loom and needs nothing extra. 'in' shrinks the background, so its
// layers must be larger than the frame. Use it once, on the turn of the story.
import type { ReactNode } from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { Layer, tween } from './kit';

export const DollyZoom = ({ layers, subjectDepth, at, frames = 45, strength = 0.5, direction = 'out', origin = '50% 50%' }: {
  /** flat planes as they look on the first frame; depth is the distance from the camera */ layers: { node: ReactNode; depth: number }[];
  /** the depth of the plane that must keep its size */ subjectDepth: number;
  at: number; frames?: number;
  /** how far the camera travels, as a share of its distance to the subject: 0.2 to 0.8 */ strength?: number;
  direction?: 'in' | 'out'; /** the point the planes scale about: the subject's centre */ origin?: string;
}) => {
  const f = useCurrentFrame();
  const z = (direction === 'in' ? 1 : -1) * strength * subjectDepth * tween(f, at, at + frames, 'inout');
  const lens = (subjectDepth - z) / subjectDepth; // relative to the first frame
  return (
    <Layer>
      {[...layers].sort((a, b) => b.depth - a.depth).map(({ node, depth }, i) => (
        <AbsoluteFill key={i} style={{ transformOrigin: origin, transform: `scale(${(lens * depth) / Math.max(0.05 * depth, depth - z)})` }}>{node}</AbsoluteFill>
      ))}
    </Layer>
  );
};
