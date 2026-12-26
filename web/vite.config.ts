import { defineConfig } from "vite";
// Cross-origin isolation unlocks WebAssembly threads. adb reverse reaches the PC over IPv4, hence the explicit host.
const headers = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" };
const host = "127.0.0.1";
export default defineConfig({
  base: "./",
  server: { headers, host }, preview: { headers, host, port: 4173 },
  worker: { format: "es" },
  // The runtime's own files are served from public/ort, so its threads start from a known address.
  resolve: { conditions: ["onnxruntime-web-use-extern-wasm", "module", "browser", "development|production"] },
  optimizeDeps: { exclude: ["onnxruntime-web"] },
  build: { target: "es2022", chunkSizeWarningLimit: 1200 },
});
