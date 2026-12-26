// The two WebAssembly runtimes are served from this site, never from a CDN.
import { cpSync, mkdirSync } from "node:fs";
const from = "node_modules/", to = "public/";
for (const d of ["ort", "mediapipe"]) mkdirSync(to + d, { recursive: true });
for (const e of ["mjs", "wasm"]) cpSync(`${from}onnxruntime-web/dist/ort-wasm-simd-threaded.${e}`, `${to}ort/ort-wasm-simd-threaded.${e}`);
for (const n of ["vision_wasm_internal", "vision_wasm_module_internal"]) for (const e of ["js", "wasm"]) cpSync(`${from}@mediapipe/tasks-vision/wasm/${n}.${e}`, `${to}mediapipe/${n}.${e}`);
