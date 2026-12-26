/**
 * The only thing the engine, the stage and the story know about each other.
 * The engine, the stage and the story only talk to each other through this file.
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
  | { kind: "unsure"; reason: "too-quiet" | "too-short" | "too-close" | "other-word" };

export interface Word {
  /** Also the text shown on screen. */
  id: string;
  /** Where the tongue should touch at the start of the word. */
  target: Contact;
  /** The word that comes out when the tongue touches the other place. */
  other?: string;
}

/** Result of the tongue check. It compares this person's K with this person's own T, nothing else. */
export interface CheckResult {
  /** together: K is made where T is. apart: K already reaches the back. */
  pattern: "together" | "apart" | "mixed" | "unclear";
  /** Distance between K and T in calibrated units. Never shown as a score. */
  gap: number;
  /** K and G words that did not reach the back: practise these first. */
  practise: string[];
}

export interface Attempt {
  word: Word["id"];
  /** 50 frames per second. */
  frames: TongueFrame[];
  /** Index in frames of the moment of contact. */
  contactAt: number;
  /** Height of the back of the tongue minus height of the tip at the contact, in calibrated units. NaN when there was no clear word. */
  lift: number;
  /** The second reading, from the sound of the word: above 0 K or G, below 0 T or D. 0 when there is none. */
  sound: number;
  /** null until the tongue check is done: without this person's own T there is nothing to compare with. */
  verdict: Verdict | null;
  /** other: the sounds do not fit the word on the screen. T, D, K and G count as the same, because telling them apart is the tongue's job. noise: not speech; listen never returns it. */
  heard: "word" | "other" | "noise";
  /** 16 kHz mono. Lives in memory only and is never stored or sent. */
  audio: Float32Array;
  startedAt: number;
}

/** Voice in, tongue out. Owner: lot A. */
export interface Engine {
  /** Downloads and opens the model. progress goes from 0 to 1. */
  load(progress: (done: number) => void): Promise<void>;
  /** Asks for the microphone. */
  open(): Promise<void>;
  /** Learning this speaker's range: startLearning, one phrase per sentence, then learned. Use calibrationPhrases: they contain no K, G or NG. */
  startLearning(): void;
  /** One sentence at the reader's own pace. Ends after enough voice and a long silence, or when next aborts. False when there was too little voice. */
  phrase(progress: (done: number) => void, next: AbortSignal, signal?: AbortSignal): Promise<boolean>;
  /** The last second of speech, so the tongue can be shown right away. Its verdict is always null. */
  learned(signal?: AbortSignal): Promise<Attempt>;
  /** What was learned, as a short text to keep in the tab. null before the tongue check. */
  voice: string | null;
  readonly calibrated: boolean;
  /** Compares the check words with each other and keeps this person's own T as the reference for every later verdict. */
  check(attempts: Attempt[], words: Word[]): CheckResult;
  /** Waits for one word and returns it analysed. onVoice fires when speech starts and when it ends. */
  listen(word: Word, onVoice: (speaking: boolean) => void, signal?: AbortSignal): Promise<Attempt>;
  /** Same network and same rule on a bundled synthetic voice, for people who will not turn on a microphone. */
  sample(word: Word, said: Contact): Promise<Attempt>;
  /** Current loudness, 0 to 1, for a live meter. */
  readonly loudness: number;
  dispose(): void;
}

/** Moments of a replay: at normal speed, slowed down, held at the contact, finished. */
export type Beat = "start" | "slow" | "contact" | "end";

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
  replay(attempt: Attempt, options?: { speed?: number; holdMs?: number; onBeat?: (beat: Beat) => void; /** Do not move closer. */ stay?: boolean; /** Without its sound. */ quiet?: boolean }): Promise<void>;
  /** First and last attempt drawn together. */
  compare(first: Attempt, last: Attempt, /** Share of the height that is not covered by the page. */ visible?: number): Promise<void>;
  /** Back to the live picture after a comparison. */
  resume(): void;
  /** Where the mouth should sit on screen, 0 to 1 from the left and from the top. */
  place(x: number, y: number): void;
  /** While the network works, draw less and leave the processor to it. */
  rest(on: boolean): void;
  /** Recording mode: only the area from the nose to the chin is ever drawn. */
  setPrivateCrop(on: boolean): void;
  dispose(): void;
}
