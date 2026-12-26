/** Runs the speech-to-tongue network away from the interface. One second of 16 kHz audio in, 50 x 12 positions out. */
import * as ort from "onnxruntime-web/wasm";

type In = { type: "load"; base: string; threads: number } | { type: "run"; id: number; audio: Float32Array };
const post = (m: unknown, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t);
let session: ort.InferenceSession;

/** The model is served in parts under 25 MB and kept in the browser cache, so only the first visit downloads it. */
async function fetchModel(base: string): Promise<Uint8Array> {
  const { version, bytes, parts } = (await (await fetch(base + "model/manifest.json")).json()) as { version: string; bytes: number; parts: string[] };
  const cache = await caches.open("inside-voice-" + version).catch(() => null);
  const out = new Uint8Array(bytes);
  let at = 0;
  for (const p of parts) {
    const url = base + "model/" + p;
    const hit = await cache?.match(url, { ignoreVary: true });
    const res = hit ?? (await fetch(url));
    if (!res.ok || !res.body) throw new Error(`Could not download the model (${res.status})`);
    const start = at;
    for (const reader = res.body.getReader(); ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      out.set(value, at);
      at += value.length;
      post({ type: "progress", done: (at / bytes) * 0.9 });
    }
    if (!hit) await cache?.put(url, new Response(out.slice(start, at))).catch(() => undefined);
  }
  return out;
}

self.onmessage = async ({ data }: MessageEvent<In>) => {
  try {
    if (data.type === "load") {
      ort.env.wasm.numThreads = crossOriginIsolated ? data.threads : 1;
      ort.env.wasm.wasmPaths = { mjs: data.base + "ort/ort-wasm-simd-threaded.mjs", wasm: data.base + "ort/ort-wasm-simd-threaded.wasm" };
      session = await ort.InferenceSession.create(await fetchModel(data.base), { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
      post({ type: "progress", done: 1 });
      post({ type: "ready" });
    } else {
      const r = await session.run({ audio: new ort.Tensor("float32", data.audio, [1, 16320]) });
      const ema = Float32Array.from(r.ema.data as Float32Array);
      const phones = Float32Array.from(r.phones.data as Float32Array);
      post({ type: "result", id: data.id, ema, phones }, [ema.buffer, phones.buffer]);
    }
  } catch (e) {
    post({ type: "error", id: data.type === "run" ? data.id : -1, message: String(e) });
  }
};
