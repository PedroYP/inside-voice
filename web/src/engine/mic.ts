/** Keeps the last seconds of microphone sound in memory. Nothing is written or sent. */
import { RATE } from "./signal";

const TAP = `registerProcessor("tap", class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(480); this.n = 0; }
  process([input]) {
    const c = input[0];
    if (c) for (const v of c) { this.b[this.n++] = v; if (this.n === 480) { this.port.postMessage(this.b.slice()); this.n = 0; } }
    return true;
  }
});`;

export class Mic {
  private ctx?: AudioContext;
  private stream?: MediaStream;
  private readonly ring = new Float32Array(RATE * 30);
  /** Samples received since the start. */
  total = 0;
  /** performance.now() of sample 0. The smallest estimate wins, because messages can only arrive late. */
  private origin = Infinity;
  private listeners = new Set<() => void>();
  /** Loudness of the last ten seconds, one value every 30 ms. */
  private readonly levels = new Float32Array(333);
  private heard = 0;

  async open(): Promise<void> {
    if (this.ctx) return void (await this.ctx.resume());
    // The browser's voice clean-up blurs short sounds such as T and K, so it stays off.
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
    this.ctx = new AudioContext({ sampleRate: RATE });
    const url = URL.createObjectURL(new Blob([TAP], { type: "text/javascript" }));
    await this.ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const node = new AudioWorkletNode(this.ctx, "tap", { numberOfOutputs: 0 });
    node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => this.push(data);
    this.ctx.createMediaStreamSource(this.stream).connect(node);
    await this.ctx.resume();
  }

  /** Also used to feed a bundled voice through the very same path. */
  push(chunk: Float32Array): void {
    let s = 0;
    for (const v of chunk) { this.ring[this.total++ % this.ring.length] = v; s += v * v; }
    this.levels[this.heard++ % this.levels.length] = Math.sqrt(s / chunk.length);
    this.origin = Math.min(this.origin, performance.now() - (this.total / RATE) * 1000);
    for (const f of this.listeners) f();
  }

  /** How loud it is now (60 ms), and how loud speech has to be here. The room is the quietest part of the last ten seconds, so long talking is never taken for noise. */
  level(): { now: number; gate: number } {
    const known = Array.from(this.levels.subarray(0, Math.min(this.heard, this.levels.length))).filter((v) => v > 2e-6).sort((a, b) => a - b);
    const at = (p: number) => known[Math.floor((known.length - 1) * p)] ?? 0;
    const room = at(0.06), loud = at(0.97);
    const gate = Math.max(room * 2.1, 0.0015), last = (k: number) => this.levels[(this.heard - k + this.levels.length) % this.levels.length];
    return { now: (last(1) + last(2)) / 2, gate: loud > room * 6 ? Math.min(gate, Math.max(loud * 0.22, 0.0015)) : gate };
  }

  onChunk(f: () => void): () => void {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  }

  read(from: number, length: number): Float32Array {
    const out = new Float32Array(length);
    for (let i = 0; i < length; i++) {
      const k = from + i;
      if (k >= 0 && k < this.total && k >= this.total - this.ring.length) out[i] = this.ring[k % this.ring.length];
    }
    return out;
  }

  /** The clock time of a sample. */
  timeOf(sample: number): number {
    return this.origin + (sample / RATE) * 1000;
  }

  close(): void {
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close();
    this.ctx = undefined;
    this.ring.fill(0);
  }
}
