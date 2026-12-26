import { defineConfig } from "vite";
// Cross-origin isolation unlocks WebAssembly threads, the fallback when there is no WebGPU.
const headers = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" };
// adb reverse reaches the PC over IPv4, so listen there: the phone then opens http://localhost:5173.
const host = "127.0.0.1";
export default defineConfig({ server: { headers, host }, preview: { headers, host }, worker: { format: "es" }, optimizeDeps: { exclude: ["onnxruntime-web"] } });
