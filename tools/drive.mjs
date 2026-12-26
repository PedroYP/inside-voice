// Drives a private headless Chrome over its debugging port. usage: node tools/drive.mjs start [wav] | stop | run <script.mjs>
import { resolve } from "node:path";
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
const PORT = +(process.env.CDP ?? 9333), CACHE = "D:/Workspace/Hackathons/.cache-iv/";
export async function connect(match = "") {
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
  const page = list.find((p) => p.type === "page" && p.url.includes(match));
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const wait = new Map(), log = [];
  ws.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id) { wait.get(m.id)?.(m); wait.delete(m.id); } else if (m.method === "Runtime.consoleAPICalled") log.push(m.params.type + ": " + m.params.args.map((a) => a.value ?? a.description).join(" ")); else if (m.method === "Runtime.exceptionThrown") log.push("EXCEPTION " + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)); };
  const send = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await send("Runtime.enable"); await send("Page.enable");
  const api = { send, log, close: () => ws.close(),
    size: (w, h, s = 2, mobile = true) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: s, mobile }),
    go: async (url, ms = 2500) => { await send("Page.navigate", { url }); await new Promise((r) => setTimeout(r, ms)); },
    ev: async (expression) => { const m = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true, replMode: true }); return m.result?.exceptionDetails ? "ERR " + (m.result.exceptionDetails.exception?.description ?? "") : m.result?.result?.value; },
    shot: async (name) => { const m = await send("Page.captureScreenshot", { format: "jpeg", quality: 80 }); writeFileSync(`datos/shots/${name}.jpg`, Buffer.from(m.result.data, "base64")); },
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)) };
  return api;
}
const [cmd, arg, arg2] = process.argv.slice(2);
if (cmd === "start") {
  const a = ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${CACHE}chrome-${PORT}`, "--no-first-run", "--use-angle=d3d11", "--ignore-gpu-blocklist", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"];
  if (arg && arg !== "-") a.push(`--use-file-for-fake-audio-capture=${resolve(arg)}`);
  if (arg2) a.push(`--use-file-for-fake-video-capture=${resolve(arg2)}`);
  const p = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", [...a, "about:blank"], { detached: true, stdio: "ignore" }); p.unref();
  writeFileSync(CACHE + `chrome-${PORT}.pid`, String(p.pid)); console.log("pid", p.pid);
} else if (cmd === "stop") { const f = CACHE + `chrome-${PORT}.pid`; if (existsSync(f)) spawn("taskkill", ["/PID", readFileSync(f, "utf8"), "/T", "/F"], { stdio: "inherit" }); }
else if (cmd === "run") { const c = await connect(); try { await (await import(pathToFileURL(arg))).default(c); } finally { if (c.log.length) console.log(c.log.slice(-25).join("\n")); c.close(); } }
