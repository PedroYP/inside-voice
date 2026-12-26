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
    for (const v of chunk) this.ring[this.total++ % this.ring.length] = v;
    this.origin = Math.min(this.origin, performance.now() - (this.total / RATE) * 1000);
    for (const f of this.listeners) f();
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
