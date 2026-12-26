import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";

/** Lists what the page needs without a connection. The network's parts are kept by the engine; the face finder is kept the first time it is used. */
const offline = (): Plugin => ({
  name: "offline", apply: "build",
  closeBundle() {
    const files = (readdirSync("dist", { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`.replaceAll("\\", "/").replace(/^dist\//, ""));
    const keep = files.filter((f) => !/\.bin$|^mediapipe\/|^_headers$|^sw\.js$|^files\.json$/.test(f)), hash = createHash("sha256");
    for (const f of keep) hash.update(f).update(readFileSync(`dist/${f}`));
    writeFileSync("dist/files.json", JSON.stringify(["./", ...keep]));
    writeFileSync("dist/sw.js", readFileSync("src/sw.js", "utf8").replace("__VERSION__", hash.digest("hex").slice(0, 10)));
  },
});
// Cross-origin isolation unlocks WebAssembly threads. adb reverse reaches the PC over IPv4, hence the explicit host.
const headers = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" };
const host = "127.0.0.1";
export default defineConfig({
  base: "./", plugins: [offline()],
  define: { __MODEL__: readFileSync("public/model/manifest.json", "utf8") },
  server: { headers, host }, preview: { headers, host, port: 4173 },
  worker: { format: "es" },
  // The runtime's own files are served from public/ort, so its threads start from a known address.
  resolve: { conditions: ["onnxruntime-web-use-extern-wasm", "module", "browser", "development|production"] },
  optimizeDeps: { exclude: ["onnxruntime-web"] },
  build: { target: "es2022", chunkSizeWarningLimit: 1200 },
});
