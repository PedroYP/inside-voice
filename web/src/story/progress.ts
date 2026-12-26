/**
 * Which words need more work. Only counts are kept, on this device: no sound, no picture, no name.
 * Words that went to the front come first, then the ones never tried, then the ones that are getting easy.
 */
import type { Contact, Word } from "../contracts";
import { adventure, checkWords, morePractice } from "../words";

const KEY = "inside-voice-words";
/** The last eight tries of each word, oldest first. b: back, f: front. */
type Tries = Record<string, string>;
let tries: Tries = {};
try { tries = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Tries; } catch { /* private window: keep it in memory */ }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(tries)); } catch { /* the same */ } };

/** Every word that can be practised. The check words stay apart: they would stop being a fair test. */
export const practiceWords: Word[] = [...adventure, ...morePractice];
export const keptApart = checkWords;

export function record(word: string, kind: Contact): void { tries[word] = ((tries[word] ?? "") + kind[0]).slice(-8); keep(); }
export function forget(): void { tries = {}; try { localStorage.removeItem(KEY); } catch { /* nothing was kept */ } }
export const lastTries = (word: string) => tries[word] ?? "";
export const anyTries = () => Object.keys(tries).length > 0;

/** Share of tries that went to the front. Recent tries weigh more, and one try alone never says 0 or 1. */
export function need(word: string): number {
  const t = lastTries(word);
  let front = 0.5, all = 1;
  [...t].forEach((k, i) => { const w = 0.6 + (0.4 * (i + 1)) / t.length; all += w; if (k === "f") front += w; });
  return front / all;
}
export type Group = "first" | "new" | "easy";
export const groupOf = (word: string): Group => (!lastTries(word) ? "new" : need(word) >= 0.34 ? "first" : "easy");
/** Hardest first. Sounds missed in the tongue check break ties between words not tried yet. */
export function byNeed(missed: string[] = []): Word[] {
  const rank = { first: 0, new: 1, easy: 2 }, hard = new Set(missed.map((w) => w[0].replace("c", "k")));
  const tie = (w: Word) => (hard.has(w.id[0].replace("c", "k")) ? 0.1 : 0);
  return practiceWords.map((w, i) => ({ w, i })).sort((a, b) => rank[groupOf(a.w.id)] - rank[groupOf(b.w.id)] || need(b.w.id) + tie(b.w) - need(a.w.id) - tie(a.w) || a.i - b.i).map((x) => x.w);
}
