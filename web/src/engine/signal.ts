/** Small signal helpers. They mirror eval/single_words.py step by step. */
export const RATE = 16000;
export const HOP = 160;

/** Butterworth, order 5, 10 Hz at 50 frames per second: the smoothing the articulatory model was published with. */
const B = [0.02193962, 0.1096981, 0.21939621, 0.21939621, 0.1096981, 0.02193962];
const A = [1, -0.98532524, 0.97384933, -0.38635656, 0.11116384, -0.01126351];
const ZI = [0.97806038, -0.11696296, 0.63749016, 0.0317374, 0.03320313];

function lfilter(x: Float64Array): Float64Array {
  const z = ZI.map((v) => v * x[0]);
  const y = new Float64Array(x.length);
  for (let n = 0; n < x.length; n++) {
    const out = B[0] * x[n] + z[0];
    for (let i = 0; i < 4; i++) z[i] = B[i + 1] * x[n] + z[i + 1] - A[i + 1] * out;
    z[4] = B[5] * x[n] - A[5] * out;
    y[n] = out;
  }
  return y;
}

/** Forward and backward filtering with odd padding, like scipy.signal.filtfilt. */
export function smooth(x: ArrayLike<number>): Float64Array {
  const pad = 18;
  const n = x.length;
  const e = new Float64Array(n + 2 * pad);
  for (let i = 0; i < pad; i++) {
    e[i] = 2 * x[0] - x[pad - i];
    e[n + pad + i] = 2 * x[n - 1] - x[n - 2 - i];
  }
  for (let i = 0; i < n; i++) e[pad + i] = x[i];
  return lfilter(lfilter(e).reverse()).reverse().slice(pad, pad + n);
}

export function loudness(y: Float32Array): Float32Array {
  const out = new Float32Array(Math.floor(y.length / HOP));
  for (let i = 0; i < out.length; i++) {
    let s = 0;
    for (let j = i * HOP; j < (i + 1) * HOP; j++) s += y[j] * y[j];
    out[i] = Math.sqrt(s / HOP + 1e-12);
  }
  return out;
}

export function percentile(v: ArrayLike<number>, p: number): number {
  const s = Array.from(v).sort((a, b) => a - b);
  const k = (s.length - 1) * p;
  const i = Math.floor(k);
  return s[i] + (s[Math.min(i + 1, s.length - 1)] - s[i]) * (k - i);
}

export const median = (v: number[]) => percentile(v, 0.5);

/** Sample where the word begins: the first rise out of the background that stays connected to the loud part. */
export function findOnset(y: Float32Array): number {
  const r = loudness(y);
  const floor = percentile(r, 0.1);
  let peak = 0;
  for (const v of r) peak = Math.max(peak, v);
  const on = Math.max(floor * 3, peak * 0.1);
  const low = Math.max(floor * 1.8, peak * 0.02);
  const i = Math.max(0, r.findIndex((v) => v > on));
  let j = i;
  while (j > 0 && (r[j - 1] > low || (j > 1 && r[j - 2] > low)) && i - j < 15) j--;
  return j * HOP;
}

/** The network was trained on normalised audio with 10 ms of silence at each end. */
export function prepare(second: Float32Array): Float32Array {
  let mean = 0;
  for (const v of second) mean += v;
  mean /= second.length;
  let sq = 0;
  for (const v of second) sq += (v - mean) ** 2;
  const sd = Math.sqrt(sq / second.length) + 1e-7;
  const out = new Float32Array(RATE + 320);
  for (let i = 0; i < Math.min(second.length, RATE); i++) out[160 + i] = (second[i] - mean) / sd;
  return out;
}
