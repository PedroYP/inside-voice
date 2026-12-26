/** The guide's voice, with captions always on screen, and a few made-in-code sound effects. */
import lines from "./lines.json";

export type Line = keyof typeof lines;
export const text = (id: Line) => lines[id];
let muted = false;
let playing: HTMLAudioElement | null = null;
let ctx: AudioContext | null = null;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export const isMuted = () => muted;
export function setMuted(on: boolean): void { muted = on; if (on) hush(); }
export function hush(): void { playing?.pause(); playing?.dispatchEvent(new Event("ended")); playing = null; }

/** Speaks one line. With sound off it still waits long enough to read it. */
export async function speak(id: Line): Promise<void> {
  hush();
  const reading = 500 + lines[id].length * 48;
  if (muted) return wait(reading);
  const a = (playing = new Audio(`${import.meta.env.BASE_URL}voice/${id}.mp3`));
  const ended = new Promise<void>((r) => { a.addEventListener("ended", () => r(), { once: true }); a.addEventListener("error", () => void wait(reading).then(r), { once: true }); });
  try { await a.play(); } catch { return wait(reading); }
  await Promise.race([ended, wait(12000)]);
  if (playing === a) playing = null;
}

function tone(f: number, at: number, long: number, gain: number, type: OscillatorType = "triangle", to = f): void {
  const c = (ctx ??= new AudioContext()), t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + long);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + long + 0.05);
}
export const effects = {
  slow: () => tone(320, 0, 0.8, 0.09, "sine", 110),
  front: () => { tone(1250, 0, 0.12, 0.22, "sine", 900); tone(620, 0.02, 0.3, 0.1); },
  back: () => { tone(230, 0, 0.18, 0.4, "sine", 150); tone(460, 0.03, 0.4, 0.12); },
  plop: () => tone(520, 0, 0.18, 0.25, "sine", 180),
  got: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.085, 0.5, 0.15)),
  open: () => { tone(120, 0, 0.9, 0.16, "sawtooth", 210); [392, 494, 587, 784].forEach((f, i) => tone(f, 0.35 + i * 0.1, 0.9, 0.11)); },
  tick: () => tone(880, 0, 0.09, 0.12, "sine"),
  sea: () => [262, 330, 392, 523, 659, 784].forEach((f, i) => tone(f, i * 0.13, 1.8, 0.1)),
};
export function effect(name: keyof typeof effects): void { if (!muted) { void ctx?.resume(); effects[name](); } }
