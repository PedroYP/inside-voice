import type { Word } from "./contracts";

/** Hand-written on purpose: every word needs a partner that can be drawn, tested with the model and reviewed by a therapist. */

/** No K, G or NG: someone who never makes those sounds must still be able to calibrate. */
export const calibrationPhrases = ["We see a red moon above the sea.", "My father has a blue boat.", "Five happy elephants run to the tree."];

/** Named in the check and again at the end. Never practised, so any change is not just memory of the word. */
export const checkWords: Word[] = [
  { id: "tape", target: "front" }, { id: "cape", target: "back" }, { id: "tub", target: "front" }, { id: "cub", target: "back" },
  { id: "corn", target: "back" }, { id: "tool", target: "front" }, { id: "gear", target: "back" }, { id: "deer", target: "front" },
];

/** The road to the sea, in order. */
export const adventure: Word[] = [
  { id: "key", target: "back", other: "tea" }, { id: "gate", target: "back", other: "date" },
  { id: "car", target: "back", other: "tar" }, { id: "coast", target: "back", other: "toast" },
];

/** Used by the other stories, in blocks of six and in My words. */
export const morePractice: Word[] = [
  { id: "cap", target: "back", other: "tap" }, { id: "cable", target: "back", other: "table" },
  { id: "gown", target: "back", other: "down" }, { id: "go", target: "back", other: "dough" },
  { id: "call", target: "back", other: "tall" }, { id: "cart", target: "back", other: "tart" },
  { id: "kale", target: "back", other: "tail" }, { id: "code", target: "back", other: "toad" },
  { id: "coat", target: "back", other: "tote" }, { id: "can", target: "back", other: "tan" },
  { id: "cone", target: "back", other: "tone" }, { id: "kite", target: "back", other: "tight" },
  { id: "core", target: "back", other: "tore" }, { id: "cot", target: "back", other: "tot" },
  { id: "goo", target: "back", other: "dew" }, { id: "gull", target: "back", other: "dull" },
];
/** Every word that can be practised. The check words stay apart: they would stop being a fair test. */
export const practiceWords: Word[] = [...adventure, ...morePractice];
