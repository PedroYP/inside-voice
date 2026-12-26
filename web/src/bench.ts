// Dev-only: does the real model run in a browser, how fast, and does it give the same numbers?
import * as ort from "onnxruntime-web/webgpu";
const o = document.getElementById("o")!, q = new URLSearchParams(location.search), ep = q.get("ep") ?? "webgpu";
const log = (s: string) => { o.textContent += "\n" + s; if (q.has("report")) navigator.sendBeacon("http://localhost:5199", s); };
try {
  const ad = await (navigator as any).gpu?.requestAdapter();
  log(`ep=${ep} isolated=${crossOriginIsolated} cores=${navigator.hardwareConcurrency} gpu=${ad ? `${ad.info?.vendor} ${ad.info?.architecture} f16=${ad.features.has("shader-f16")}` : "none"}`);
  ort.env.wasm.numThreads = Number(q.get("threads") ?? 4);
  const ref = await (await fetch("/model/ref.json")).json();
  let t = performance.now();
  const s = await ort.InferenceSession.create("/model/q4.onnx", { executionProviders: [ep], graphOptimizationLevel: "all" });
  log(`session ${Math.round(performance.now() - t)} ms`);
  const x = Float32Array.from(ref.x as number[]), T: number[] = []; let y!: Float32Array;
  for (let i = 0; i < 13; i++) { t = performance.now(); const r = await s.run({ audio: new ort.Tensor("float32", x, [1, 16320]) }); y = (await r.ema.getData()) as Float32Array; T.push(performance.now() - t); }
  const m = T.slice(3).sort((a, b) => a - b), a = Array.from(y), b = ref.y as number[], M = (v: number[]) => v.reduce((p, c) => p + c, 0) / v.length;
  const c: number[] = []; for (let j = 0; j < 12; j++) { const u = a.filter((_, i) => i % 12 === j), v = b.filter((_, i) => i % 12 === j), mu = M(u), mv = M(v); let n = 0, d = 0, e = 0; u.forEach((p, i) => { n += (p - mu) * (v[i] - mv); d += (p - mu) ** 2; e += (v[i] - mv) ** 2; }); c.push(n / Math.sqrt(d * e)); }
  log(`first ${Math.round(T[0])} ms, median ${Math.round(m[5])} ms, 2nd worst ${Math.round(m[8])} ms, corr with fp32 mean ${M(c).toFixed(4)} worst ${Math.min(...c).toFixed(4)}`); log("DONE");
} catch (e) { log("ERROR " + e); log("DONE"); }
