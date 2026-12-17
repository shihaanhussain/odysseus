import { spectrum, shift } from './phase.js';
// Light changes are not motion. Each pixel is measured against the mean and spread of the (2R+1) x (2R+1) px around it, so a
// light that pulses (a glow, a lamp, an emission plane) cancels out and an edge that moved or a new picture does not.
// Used by pathcheck.mjs (a flag gone here is LIGHT) and motioncheck.mjs (a "cut" with no change here is a light change).
// Learned on the What If YOU glass preview (2026-12-16): a 0.9 s heartbeat glow read as camera kicks and as cuts.
// spread = false: the local mean is taken away and nothing more (a smooth light goes, grain is not blown up): the cadence test
export function normalise(F, W, H, R = 5, spread = true) {
  const W1 = W + 1, I1 = new Float64Array(W1 * (H + 1)), I2 = new Float64Array(W1 * (H + 1)), out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = F[y * W + x], k = (y + 1) * W1 + x + 1; I1[k] = v + I1[k - 1] + I1[k - W1] - I1[k - W1 - 1]; I2[k] = v * v + I2[k - 1] + I2[k - W1] - I2[k - W1 - 1]; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const x0 = Math.max(0, x - R), x1 = Math.min(W, x + R + 1), y0 = Math.max(0, y - R), y1 = Math.min(H, y + R + 1), c = (x1 - x0) * (y1 - y0);
    const box = I => I[y1 * W1 + x1] - I[y0 * W1 + x1] - I[y1 * W1 + x0] + I[y0 * W1 + x0], m = box(I1) / c, sd = Math.sqrt(Math.max(0, box(I2) / c - m * m));
    out[y * W + x] = spread ? 128 + 40 * (F[y * W + x] - m) / (sd + 4) : 128 + F[y * W + x] - m;
  }
  return out;
}
// mean change between two normalised frames: a new picture is 30 and up, a light pulse over a still or slow shot stays low
export const normChange = (A, B) => { let s = 0; for (let k = 0; k < A.length; k += 2) s += Math.abs(A[k] - B[k]); return s / (A.length / 2); };
// the change between two normalised frames once they are lined up (phase correlation on the centre square, then the whole frame
// compared at that whole-pixel shift): a pan, a push or a one-frame kick lines up and stays low; a new picture does not
export function alignedChange(A, B, W, H) {
  let n = 128; while (n > Math.min(W, H)) n >>= 1;
  const x0 = (W - n) >> 1, y0 = (H - n) >> 1, crop = F => { const o = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) o[y * n + x] = F[(y0 + y) * W + x0 + x]; return o; };
  const s = shift(spectrum(crop(A), 0, n), spectrum(crop(B), 0, n)), dx = Math.round(s.x), dy = Math.round(s.y);
  let sum = 0, c = 0;
  for (let y = Math.max(0, -dy); y < Math.min(H, H - dy); y += 2) for (let x = Math.max(0, -dx); x < Math.min(W, W - dx); x += 2) { sum += Math.abs(A[y * W + x] - B[(y + dy) * W + x + dx]); c++; }
  return c ? sum / c : 999;
}
// a big change at frame i (frame(j) gives frame j) is a real cut only when the lined-up normalised frames change too: over 8 and
// over twice the change of the frame pairs beside it. A light that flares changes the brightness and nothing else; a kick on the
// same frame lines up again; neither is a cut.
export function realCut(frame, i, n, W, H) {
  const N = j => normalise(frame(j), W, H), c = j => j >= 1 && j < n ? alignedChange(N(j - 1), N(j), W, H) : null, here = c(i), side = [c(i - 1), c(i + 1)].filter(v => v !== null);
  return here > 8 && here > 2 * Math.max(3, Math.min(...(side.length ? side : [0])));
}