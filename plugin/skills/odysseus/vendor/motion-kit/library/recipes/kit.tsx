// Shared helpers for the UMD recipes. Copy this file next to any recipe you use.
// Every value is a function of the frame. Swap the curves for the tokens in your own style.json.
import { useEffect, useState, type ReactNode } from 'react';
import { AbsoluteFill, Easing, continueRender, delayRender, interpolate } from 'remotion';

export const ease = {
  out: Easing.bezier(0.23, 1, 0.32, 1),
  inout: Easing.bezier(0.77, 0, 0.175, 1),
  fall: Easing.bezier(0.5, 0, 0.85, 0.55), // into a flat colour: still moving when it covers the frame, so nothing waits
  drive: Easing.bezier(0.6, 0, 0.3, 1), // camera moves: a short wind-up, then a long settle
};
export type Curve = keyof typeof ease;

export const tween = (frame: number, from: number, to: number, curve: Curve = 'out') =>
  interpolate(frame, [from, to], [0, 1], { easing: ease[curve], extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Scale that looks steady to the eye: each frame multiplies instead of adding. Both ends must be above 0. */
export const zoom = (a: number, b: number, t: number) => a * (b / a) ** t;
/** Radius of a circle at x,y that covers the whole frame. */
export const coverRadius = (x: number, y: number, w: number, h: number) => Math.hypot(Math.max(x, w - x), Math.max(y, h - y));

/** What every join takes: the outgoing scene, the incoming scene, the first frame and the length. */
export type JoinProps = { from: ReactNode; to: ReactNode; at: number; frames?: number };

export type TypeStyle = { font: string; size: number; weight?: number; track?: number };
const context = ({ font, size, weight = 600 }: TypeStyle) => {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  c.font = `${weight} ${size}px ${font}`;
  return c;
};
/** Width of a line and the distance from the top of its 1.25 line box to the baseline. */
export const measure = (text: string, s: TypeStyle) => {
  const m = context(s).measureText(text);
  return {
    width: m.width + text.length * s.size * (s.track ?? 0),
    baseline: (s.size * 1.25 - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent,
  };
};
/** The hole inside a letter (o, e, a, D, 0), relative to the letter's left edge and baseline. */
export const counterOf = (letter: string, s: TypeStyle) => {
  const c = context(s);
  const m = c.measureText(letter);
  const pad = 8;
  const w = Math.ceil(m.width) + pad * 2;
  const up = Math.ceil(m.actualBoundingBoxAscent) + pad;
  const h = up + Math.ceil(m.actualBoundingBoxDescent) + pad;
  c.canvas.width = w;
  c.canvas.height = h;
  c.font = `${s.weight ?? 600} ${s.size}px ${s.font}`;
  c.fillText(letter, pad, up);
  const px = c.getImageData(0, 0, w, h).data;
  const ink = (x: number, y: number) => px[(y * w + x) * 4 + 3] > 100;
  const cx = Math.round(w / 2);
  // the tallest empty run enclosed by ink on the centre column
  let best = { a: 0, b: 0 };
  let run = -1;
  let seen = false;
  for (let y = 0; y < h; y++) {
    if (ink(cx, y)) { if (seen && run >= 0 && y - run > best.b - best.a) best = { a: run, b: y }; run = -1; seen = true; } else if (seen && run < 0) run = y;
  }
  if (best.b === 0) throw new Error(`"${letter}" has no closed counter to pass through`);
  const cy = Math.round((best.a + best.b) / 2);
  let l = cx; let r = cx;
  while (l > 0 && !ink(l, cy)) l--;
  while (r < w - 1 && !ink(r, cy)) r++;
  return { x: (l + r) / 2 - pad, y: cy - up, rx: (r - l) / 2, ry: (best.b - best.a) / 2 };
};

/** Holds the render until the faces are really loaded; measuring before that gives fallback widths. */
export const useFonts = (faces: string[]) => {
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender(`fonts: ${faces.join(', ')}`));
  useEffect(() => {
    Promise.all(faces.map((f) => document.fonts.load(f))).then(() => { setReady(true); continueRender(handle); });
  }, [handle]);
  return ready;
};

export const Layer = ({ children, style }: { children?: ReactNode; style?: React.CSSProperties }) => (
  <AbsoluteFill style={{ overflow: 'hidden', ...style }}>{children}</AbsoluteFill>
);
