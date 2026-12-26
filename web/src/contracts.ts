/**
 * The only thing the engine, the stage and the story know about each other.
 * Change it only when both owners agree. Spec: docs/SPEC.md
 *
 * Every time value is in milliseconds on the performance.now() clock, so sound, face and tongue line up.
 */

/** Where the tongue meets the roof of the mouth. T and D are front, K and G are back. */
export type Contact = "front" | "back";

/** Calibrated units: 0 is this speaker's average, 1 is one standard deviation. +x points to the lips, +y to the palate. */
export interface Point { x: number; y: number }

/** The three points the model really estimates. Any outline between them is drawn, not measured. */
export interface TongueFrame { t: number; tip: Point; blade: Point; dorsum: Point; /** 0 to 1 */ loudness: number }

export type Verdict =
  | { kind: Contact; /** Distance from the undecided zone, 0 to 1. Not a probability. */ margin: number }
  | { kind: "unsure"; reason: "too-quiet" | "too-short" | "too-close" };

export interface Mission {
  id: "key" | "gate" | "car";
  /** What we ask for, made at the back, and what comes out when the tongue stays at the front. */
  word: { back: string; front: string };
  target: Contact;
}

export interface Attempt {
  mission: Mission["id"];
  /** 50 frames per second. */
  frames: TongueFrame[];
  /** Index in frames of the moment of contact. */
  contactAt: number;
  verdict: Verdict;
  /** 16 kHz mono. Lives in memory only and is never stored or sent. */
  audio: Float32Array;
  startedAt: number;
}

/** Voice in, tongue out. Owner: lot A. */
export interface Engine {
  /** Downloads and opens the model. progress goes from 0 to 1. */
  load(progress: (done: number) => void): Promise<void>;
  /** Listens until it has enough speech to learn this speaker's range (about 9 s of voice). */
  calibrate(progress: (done: number) => void, signal?: AbortSignal): Promise<void>;
  readonly calibrated: boolean;
  /** Waits for one word and returns it analysed. onVoice fires when speech starts and when it ends. */
  listen(mission: Mission, onVoice: (speaking: boolean) => void, signal?: AbortSignal): Promise<Attempt>;
  /** Same analysis on a bundled voice sample, for people who will not turn on a microphone. */
  sample(mission: Mission, said: Contact): Promise<Attempt>;
  /** Current loudness, 0 to 1, for a live meter. */
  readonly loudness: number;
  dispose(): void;
}

export type FaceState = "searching" | "turn-a-little" | "ready" | "lost";

/** The face, the see-through cheek and the tongue inside it. Owner: lot A. */
export interface Stage {
  /** Fills host. source "head" shows a generic 3D head and needs no camera. */
  mount(host: HTMLElement, source: "camera" | "head"): Promise<void>;
  onFace(listener: (state: FaceState) => void): () => void;
  /** 0 closed skin, 1 see-through cheek. */
  openCheek(amount: number, ms?: number): Promise<void>;
  /** Lights the place the tongue should reach. null turns it off. */
  showTarget(target: Contact | null): void;
  /** Keeps the face in memory while the person speaks. */
  startTake(): void;
  stopTake(): void;
  /** Replays the last take with its tongue, slowed down, and holds at the contact. Resolves when it ends. */
  replay(attempt: Attempt, options?: { speed?: number; holdMs?: number }): Promise<void>;
  /** First and last attempt drawn together. */
  compare(first: Attempt, last: Attempt): Promise<void>;
  /** Recording mode: only the area from the nose to the chin is ever drawn. */
  setPrivateCrop(on: boolean): void;
  dispose(): void;
}
