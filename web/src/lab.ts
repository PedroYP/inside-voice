// Development page: every part by hand from the console.
import { FaceStage } from "./stage";
import { VoiceEngine } from "./engine";
import type { Attempt, Contact, TongueFrame } from "./contracts";
const w = window as unknown as Record<string, unknown>;
const stage = new FaceStage(), engine = new VoiceEngine();
/** A made-up attempt, only to look at the drawing. */
const fake = (kind: Contact): Attempt => {
  const t0 = performance.now(), g = (t: number, c: number, s: number) => Math.exp(-(((t - c) / s) ** 2));
  const frames: TongueFrame[] = Array.from({ length: 50 }, (_, t) => ({ t: t0 + t * 20, loudness: t > 15 && t < 34 ? 0.8 : 0.03,
    tip: { x: 0, y: kind === "front" ? 1 * g(t, 15, 3.5) - 0.4 : -0.6 }, blade: { x: 0, y: 0.3 * g(t, 24, 7) }, dorsum: { x: 0.2, y: (kind === "back" ? 2 * g(t, 15, 3.5) : 0) + 1.1 * g(t, 25, 6) - 0.3 } }));
  return { word: "key", frames, contactAt: 15, lift: 0, heard: "word", sound: 0, verdict: { kind, margin: 1 }, audio: new Float32Array(16000), startedAt: t0 };
};
Object.assign(w, { stage, engine, fake });
const q = new URLSearchParams(location.search);
if (q.has("s")) await stage.mount(document.getElementById("s")!, q.get("s") as "head" | "camera");
w.ready = true;
