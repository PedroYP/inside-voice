/**
 * Did the person say the word on the screen? The same network also names the sound of each 20 ms frame (one linear layer, taught
 * with synthetic voices only). The expected word is compared with the best that other sounds could do: goodness of pronunciation,
 * Witt and Young, 2000. T, D, K and G count as the same here, because telling them apart is the tongue's job.
 * Mirrors engine/phones.py.
 */
const P = "sil IY IH EY EH AE AH AA AO OW UH UW ER AY AW OY P B T D K G CH JH F V TH DH S Z SH ZH HH M N NG L R W Y".split(" ");
const N = P.length, at = (names: string) => names.split(" ").map((n) => P.indexOf(n));
const NEAR: Record<string, string> = {
  IY: "IY IH", IH: "IH IY", EY: "EY EH IH", AE: "AE EH AH AA", AH: "AH AA AE UH", AA: "AA AO AH AE", AO: "AO AA OW AH", OW: "OW AO UH AH", UW: "UW UH", AW: "AW AA AE AH", AY: "AY", AHL: "AH AA AO OW UH",
  "AH*": "AH UH OW IH", R: "R ER AH", L: "L OW W UH", N: "N M NG", P: "P B T K", B: "B P V D", T: "T D K P sil", D: "D T B sil", S: "S Z SH TH",
};
/** What comes after the first sound of each word. */
const SAY: Record<string, string> = {
  key: "IY", gate: "EY T", car: "AA R", coast: "OW S T", cap: "AE P", cable: "EY B AH* L", gown: "AW N", go: "OW",
  tea: "IY", date: "EY T", tar: "AA R", toast: "OW S T", call: "AO L", cart: "AA R T", kale: "EY L", code: "OW D", toad: "OW D",
  coat: "OW T", tote: "OW T", can: "AE N", tan: "AE N", cone: "OW N", tone: "OW N", kite: "AY T", tight: "AY T", core: "AO R", tore: "AO R", cot: "AA T", tot: "AA T", goo: "UW", dew: "UW", gull: "AHL L", dull: "AHL L",
  tape: "EY P", cape: "EY P", tub: "AH B", cub: "AH B", corn: "AO R N", tool: "UW L", gear: "IH R", deer: "IH R",
};
const TONGUE = at("T D K G"), FRONT = at("T D"), BACK = at("K G"), CONSONANTS = at("P B CH JH F V TH DH S Z SH ZH HH M N L R W Y");
const VOWELS = at("IY IH EY EH AE AH AA AO OW UH UW ER AY AW OY");
const SWITCH = 2.5, FIRST = 8;

/** Best path through the parts of a word, one column of scores per part. Silence may come first and last, and the end may be missing. */
function path(cols: Float32Array[]): number {
  const K = cols.length, T = cols[0].length, no = -1e9;
  let a = new Float64Array(K).fill(no), b = new Float64Array(K).fill(no); // a: first frame of a part, b: second frame or later
  a[0] = b[0] = cols[0][0]; a[1] = cols[1][0];
  for (let t = 1; t < T; t++) {
    const na = new Float64Array(K).fill(no), nb = new Float64Array(K).fill(no);
    na[0] = nb[0] = b[0] + cols[0][t];
    for (let k = 1; k < K - 1; k++) { na[k] = b[k - 1] + cols[k][t]; nb[k] = Math.max(a[k], b[k]) + cols[k][t]; }
    let come = no;
    for (let k = 2; k < K - 1; k++) come = Math.max(come, b[k]);
    na[K - 1] = nb[K - 1] = Math.max(b[K - 1], come) + cols[K - 1][t];
    a = na; b = nb;
  }
  let best = no;
  for (let k = 2; k < K; k++) best = Math.max(best, b[k]);
  return best;
}
/** The best any run of sounds can do. Changing sound has a price. */
function loop(rows: Float32Array[]): number {
  let d = Float64Array.from(rows[0]);
  for (let t = 1; t < rows.length; t++) { const m = Math.max(...d) - SWITCH; d = d.map((v, i) => Math.max(v, m) + rows[t][i]); }
  return Math.max(...d);
}

export interface Heard { /** First sound: how much better T, D, K or G fit than any other. */ first: number; /** The vowel: how much better the expected one fits than any other. */ vowel: number; /** Whole word against anything, per frame. */ fit: number; /** K or G against T or D. */ back: number; /** Frames with any speech sound in them. */ speech: number }

/** phones: 50 x 40 scores. end: last frame with voice. */
export function hear(phones: Float32Array, word: string, end: number): Heard | null {
  const rest = SAY[word];
  if (!rest) return null;
  const rows: Float32Array[] = [];
  for (let t = FIRST; t < Math.max(end, 26); t++) rows.push(phones.subarray(t * N, (t + 1) * N));
  const col = (ids: number[]) => Float32Array.from(rows, (r) => Math.max(...ids.map((i) => r[i])));
  const sil = col([0]), tail = rest.split(" ").map((p) => col(at(NEAR[p])));
  const say = (first: number[], after = tail) => path([sil, col(first), ...after, sil]), near = at(NEAR[rest.split(" ")[0]]);
  const best = say(TONGUE), other = Math.max(...CONSONANTS.map((c) => say([c])));
  const vowel = best - Math.max(...VOWELS.filter((v) => !near.includes(v)).map((v) => say(TONGUE, [col([v]), ...tail.slice(1)])));
  const speech = rows.filter((r) => Math.max(...r.subarray(1)) > r[0]).length;
  return { speech, first: best - other, vowel, fit: (best - loop(rows)) / rows.length, back: say(BACK) - say(FRONT) };
}
