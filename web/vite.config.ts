import { defineConfig } from "vite";
// Cross-origin isolation unlocks WebAssembly threads, the fallback when there is no WebGPU.
const headers = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" };
export default defineConfig({ server: { headers }, preview: { headers }, worker: { format: "es" }, optimizeDeps: { exclude: ["onnxruntime-web"] } });
