/** Voice in, tongue out. Everything happens in this tab. */
import type { Attempt, CheckResult, Contact, Engine, Point, TongueFrame, Verdict, Word } from "../contracts";
import { Mic } from "./mic";
import { type Heard, hear } from "./words";
import { findOnset, HOP, loudness, median, percentile, prepare, RATE, smooth } from "./signal";

/** The word starts this many samples into the analysed second. */
const LEAD = 4800;
/** 20 to 100 ms after the word starts, the burst of T or K is where the tongue has just left the roof of the mouth. */
const [FROM, TO] = [16, 20];
/** Chosen on synthetic voices (eval/single_words.py). Halfway is the cut, and close to it we do not answer. */
const CUT = 0.9;
const BAND = 0.3;
/** Before the vowel "ee" the whole tongue is already high, so T and K sit closer together. */
const NEAR_EE = new Set(["key", "tea", "gear", "deer"]);
const cutFor = (word: string) => (NEAR_EE.has(word) ? { cut: 0.7, band: 0.2 } : { cut: CUT, band: BAND });
/** Seconds of voice that make a sentence, and the silence that ends it. Slow readers can pause: only the silence after enough voice counts. */
const SENTENCE = 1.15;
const REST = 1.5;

/** The word check (eval/word_check.py). Chosen on synthetic voices. */
/** Fewer frames of speech than this is a chair or a door. */
const NOISE = 5;
const FIRST_SOUND = -7;
const VOWEL = -6;
const WHOLE_WORD = -0.4;
/** Second reading of front or back, from the sound of the word. Below this it stays out. */
const SURE = 4;

interface Sound { ema: Float32Array; phones: Float32Array }
interface Range { mean: number[]; sd: number[]; front: number | null }

const stopped = () => new DOMException("Stopped", "AbortError");

export class VoiceEngine implements Engine {
  private worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  private jobs = new Map<number, { ok: (e: Sound) => void; no: (e: Error) => void }>();
  private next = 0;
  private loading?: Promise<void>;
  private onProgress = (_: number) => {};
  private mic = new Mic();
  private range: Range | null = null;
  private sampleRange: Promise<Range> | null = null;

  constructor() {
    this.worker.onmessage = ({ data }) => {
      if (data.type === "progress") this.onProgress(data.done);
      else if (data.type === "result") { this.jobs.get(data.id)?.ok(data); this.jobs.delete(data.id); }
      else if (data.type === "error" && data.id >= 0) { this.jobs.get(data.id)?.no(new Error(data.message)); this.jobs.delete(data.id); }
    };
  }

  load(progress: (done: number) => void): Promise<void> {
    this.onProgress = progress;
    return (this.loading ??= new Promise<void>((ok, no) => {
      this.worker.addEventListener("message", ({ data }) => {
        if (data.type === "ready") ok();
        if (data.type === "error" && data.id < 0) no(new Error(data.message));
      });
      this.worker.onerror = (e) => no(new Error(e.message || "The voice model could not start"));
      // Phones mix fast and slow cores: two threads beat four on the one we measured.
      const phone = matchMedia("(pointer: coarse)").matches;
      const threads = Math.max(1, Math.min(phone ? 2 : 4, navigator.hardwareConcurrency || 2));
      this.worker.postMessage({ type: "load", base: new URL(import.meta.env.BASE_URL, location.href).href, threads });
    }));
  }

  /** One second of sound to 50 smoothed frames of the three tongue points, still in raw units, and the sound of each frame. */
  private async tongue(second: Float32Array): Promise<{ track: Float64Array[]; phones: Float32Array }> {
    await this.loading;
    const audio = prepare(second), id = this.next++;
    const { ema, phones } = await new Promise<Sound>((ok, no) => {
      this.jobs.set(id, { ok, no });
      this.worker.postMessage({ type: "run", id, audio }, [audio.buffer]);
    });
    const track = (c: number) => smooth(Float32Array.from({ length: 50 }, (_, t) => ema[t * 12 + c]));
    return { track: [0, 1, 2, 3, 4, 5].map(track), phones };
  }

  async open(): Promise<void> { await this.mic.open(); }
  get calibrated(): boolean { return this.range !== null; }

  get loudness(): number {
    const r = loudness(this.mic.read(this.mic.total - 800, 800));
    return Math.min(1, Math.sqrt(Math.max(0, percentile(r, 0.8) - 0.002) * 6));
  }

  private chunk(signal?: AbortSignal): Promise<void> {
    return new Promise((ok, no) => {
      if (signal?.aborted) return no(stopped());
      const end = () => { off(); signal?.removeEventListener("abort", quit); };
      const quit = () => { end(); no(stopped()); };
      const off = this.mic.onChunk(() => { end(); ok(); });
      signal?.addEventListener("abort", quit);
    });
  }

  /** What the sentences have taught so far, and the last second with a voice in it. */
  private rows: number[][] = [];
  private learning: Promise<void>[] = [];
  private lastVoice = -1;

  private learn(at: number, gate: number): void {
    const second = this.mic.read(at, RATE), r = loudness(second), live = Array.from({ length: 50 }, (_, t) => r[t * 2] > gate), n = live.filter(Boolean).length;
    if (n > 20 || this.lastVoice < 0) this.lastVoice = at;
    // A slow or hot phone falls behind: a few seconds of voice are enough, so nobody waits for the rest.
    if (n >= 8 && this.jobs.size < 4) this.learning.push(this.tongue(second).then(({ track }) => live.forEach((on, t) => on && this.rows.push(track.map((v) => v[t])))));
  }

  startLearning(): void { this.rows = []; this.learning = []; this.lastVoice = -1; }

  async phrase(progress: (done: number) => void, next: AbortSignal, signal?: AbortSignal): Promise<boolean> {
    await this.mic.open();
    let at = this.mic.total, voiced = 0, quiet = 0, gate = 0.0015;
    while (!next.aborted && !(voiced >= SENTENCE && quiet > REST)) {
      await this.chunk(signal);
      const l = this.mic.level();
      gate = l.gate;
      if (l.now > gate) { voiced += 0.03; quiet = 0; } else quiet += 0.03;
      progress(Math.min(1, voiced / SENTENCE));
      if (this.mic.total >= at + RATE) { this.learn(at, gate); at += RATE; }
    }
    if (this.mic.total > at + RATE / 2) this.learn(this.mic.total - RATE, gate);
    return voiced >= SENTENCE * 0.6;
  }

  async learned(signal?: AbortSignal): Promise<Attempt> {
    await Promise.all(this.learning);
    if (signal?.aborted) throw stopped();
    const { rows } = this, mean = [0, 1, 2, 3, 4, 5].map((c) => rows.reduce((s, r) => s + r[c], 0) / rows.length);
    const sd = mean.map((m, c) => Math.sqrt(rows.reduce((s, r) => s + (r[c] - m) ** 2, 0) / rows.length) || 1);
    this.range = { mean, sd, front: null };
    return this.analyse(this.mic.read(this.lastVoice, RATE), this.range, this.mic.timeOf(this.lastVoice), "");
  }

  /** Thirteen numbers, so going back to the first page does not mean reading the sentences again. */
  get voice(): string | null { return this.range && this.range.front !== null ? JSON.stringify(this.range) : null; }
  set voice(saved: string | null) { this.range = saved ? (JSON.parse(saved) as Range) : null; }

  /**
   * Front or back, read twice: the height of the tongue against this person's own T, and the sound of the word (eval/two_readings.py).
   * When one is undecided the other answers. When they disagree, nobody is told anything: "say it again".
   */
  private judge(lift: number, range: Range, word: string, sound = 0): Verdict | null {
    if (range.front === null) return null;
    if (Number.isNaN(lift)) return { kind: "unsure", reason: "too-quiet" };
    const { cut, band } = cutFor(word), d = lift - range.front - cut;
    const tongue = Math.abs(d) < band ? 0 : Math.sign(d), ear = Math.abs(sound) < SURE ? 0 : Math.sign(sound);
    const both = tongue === ear || !ear ? tongue : !tongue ? ear : 0;
    if (!both) return { kind: "unsure", reason: "too-close" };
    return { kind: both > 0 ? "back" : "front", margin: Math.min(1, Math.max(0.1, (Math.abs(d) - band) / 1.5)) };
  }

  private async analyse(second: Float32Array, range: Range, startedAt: number, word: string): Promise<Attempt> {
    const { track: raw, phones } = await this.tongue(second), r = loudness(second);
    const peak = Math.max(...r, 1e-6);
    const z = raw.map((c, i) => c.map((v) => (v - range.mean[i]) / range.sd[i]));
    const p = (i: number, t: number): Point => ({ x: -z[i][t], y: z[i + 1][t] });
    const frames: TongueFrame[] = Array.from({ length: 50 }, (_, t) => ({
      t: startedAt + (t * HOP * 2 * 1000) / RATE + 10, dorsum: p(0, t), blade: p(2, t), tip: p(4, t), loudness: Math.min(1, (r[t * 2] ?? 0) / peak),
    }));
    const lift = (t: number) => z[1][t] - z[5][t];
    let sum = 0;
    for (let t = FROM; t <= TO; t++) sum += lift(t) / (TO - FROM + 1);
    let end = 49;
    while (end > 0 && frames[end].loudness < 0.08) end--;
    const sounds = word ? hear(phones, word, Math.min(50, end + 3)) : null;
    const verdict = this.judge(sum, range, word, sounds?.back);
    // Hold the replay where the tongue that touched is highest.
    const height = (t: number) => (verdict?.kind === "back" ? z[1][t] : verdict?.kind === "front" ? z[5][t] : Math.max(z[1][t], z[5][t]));
    let contactAt = 14;
    for (let t = 14; t <= 19; t++) if (height(t) > height(contactAt)) contactAt = t;
    if (new URLSearchParams(location.search).has("debug")) console.log("heard", word, JSON.stringify(sounds), "lift", (sum - (range.front ?? 0)).toFixed(2), verdict?.kind);
    return { word, frames, contactAt, lift: sum, sound: sounds?.back ?? 0, verdict, heard: sounds && sounds.speech < NOISE ? "noise" : !sounds || (sounds.first > FIRST_SOUND && sounds.vowel > VOWEL && sounds.fit > WHOLE_WORD) ? "word" : "other", audio: second, startedAt };
  }

  async listen(word: Word, onVoice: (speaking: boolean) => void, signal?: AbortSignal): Promise<Attempt> {
    if (!this.range) throw new Error("Calibrate first");
    await this.mic.open();
    const armed = this.mic.total;
    for (;;) {
      let start = -1, quiet = 0, loud = 0;
      while (start < 0) {
        await this.chunk(signal);
        const now = this.mic.total, l = this.mic.level();
        loud = l.now > l.gate * 1.1 ? loud + 1 : 0;
        if (loud >= 2 && now > armed + 1600) start = now - 480 * loud;
      }
      onVoice(true);
      let end = this.mic.total;
      while (quiet < 9 && end - start < RATE * 2.5) {
        await this.chunk(signal);
        end = this.mic.total;
        const l = this.mic.level();
        quiet = l.now < l.gate ? quiet + 1 : 0;
      }
      onVoice(false);
      if (end - quiet * 480 - start < RATE * 0.12) continue; // a click or a tap, not a word
      const from = start - RATE * 0.45;
      const word0 = from + findOnset(this.mic.read(from, Math.max(RATE, end - from)));
      while (this.mic.total < word0 - LEAD + RATE) await this.chunk(signal);
      const a = await this.analyse(this.mic.read(word0 - LEAD, RATE), this.range, this.mic.timeOf(word0 - LEAD), word.id);
      if (a.heard !== "noise") return a;
    }
  }

  check(attempts: Attempt[], words: Word[]): CheckResult {
    if (!this.range) throw new Error("Calibrate first");
    const target = new Map(words.map((w) => [w.id, w.target]));
    const good = attempts.filter((a) => !Number.isNaN(a.lift));
    const front = good.filter((a) => target.get(a.word) === "front"), back = good.filter((a) => target.get(a.word) === "back");
    if (front.length) this.range.front = median(front.map((a) => a.lift));
    if (front.length < 3 || back.length < 3) return { pattern: "unclear", gap: NaN, practise: [] };
    this.range.front = median(front.map((a) => a.lift));
    for (const a of attempts) a.verdict = this.judge(a.lift, this.range, a.word, a.sound);
    const reached = back.filter((a) => a.verdict?.kind === "back"), missed = back.filter((a) => a.verdict?.kind === "front");
    const gap = median(back.map((a) => a.lift)) - this.range.front;
    const pattern = reached.length === back.length || (gap > CUT + BAND && missed.length === 0) ? "apart" : gap < CUT - BAND && reached.length <= 1 ? "together" : "mixed";
    return { pattern, gap, practise: back.filter((a) => a.verdict?.kind !== "back").map((a) => a.word) };
  }

  async sample(word: Word, said: Contact): Promise<Attempt> {
    const base = import.meta.env.BASE_URL + "samples/";
    const range = await (this.sampleRange ??= fetch(base + "range.json").then((r) => r.json() as Promise<Range>));
    const text = said === word.target ? word.id : (word.other ?? word.id);
    const file = await (await fetch(`${base}${text}.wav`)).arrayBuffer();
    const pcm = new Int16Array(file, 44), y = new Float32Array(RATE * 2.5);
    for (let i = 0; i < Math.min(pcm.length, y.length - 8000); i++) y[8000 + i] = pcm[i] / 32768;
    const at = Math.max(0, findOnset(y) - LEAD);
    return this.analyse(y.slice(at, at + RATE), range, performance.now(), word.id);
  }

  dispose(): void {
    this.mic.close();
    this.worker.terminate();
  }
}
