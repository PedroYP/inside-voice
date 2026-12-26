# What we measured

## In short, for the rule we ship

| Who | Words | Right when it answers | Answers | Kind of test |
|---|---|---|---|---|
| **30 children, 6 to 11 years**, saying *tap, cap, gap* | 174 | **89.3 %** | 91 % | real recordings, analysis added after the first look |
| **25 children, 5 to 12 years**, eight T/D words and *kitchen* | 220 | **86.3 %** | 83 % | real recordings, everything fixed before the run |
| 9 synthetic adult voices, whole path on single words | 108 | 100 % | 94 % | voices first heard after the last change |
| 16 adults, sounds inside sentences | 219 | 98.6 % | 92 % | real recordings, cut chosen on the same speakers |

Worst known case: children saying T before "ee" (*tea, teeth*). Details in section 9.
Nobody here had a speech disorder, and labels tell us what was said, not where the tongue really was.

Sections 1 to 7 use the TIMIT sample shipped with NLTK: 16 adult English speakers, 160 sentences, 490 s.

## 1. Decision gate, fixed before running the real weights (`gate.py`): 3 of 5

| Check | Channel | AUC | Threshold 0.85 |
|---|---|---|---|
| Tongue back higher in K/G than T/D | TDY | 0.972 | pass |
| Tongue tip higher in T/D/N than K/G | TTY | 0.764 | **fail** |
| Tongue back higher in IY than AA | TDY | 0.996 | pass |
| IY and AA apart front/back | TDX | 0.945 | pass |
| S and SH apart front/back at the tip | TTX | 0.781 | **fail** |

## 2. Why two checks failed (`diagnose.py`, post hoc)

S and SH differ in tip *height* (TTY, AUC 0.95), not in the front/back axis we had picked.
Using the three tongue points together, on speakers the classifier never saw: T vs K 96.1 %, S vs SH 92.8 % balanced accuracy.

## 3. Product conditions (`live_pairs.py`, post hoc)

4-bit model, sliding 1 s window read 160 ms behind real time, about 9 s of calibration per person, unseen speakers.

| Pair | Balanced accuracy | n | Worst speaker |
|---|---|---|---|
| T/D vs K/G | 98.6 % | 219 | 92 % |
| S vs SH | 94.4 % | 151 | 80 % |

## 4. Making it fit in a browser

| Build | Size | Agreement with original | 1 s window, native CPU |
|---|---|---|---|
| WavLM-large as published | 1262 MB | | |
| 9 layers, float32 | 507 MB | max difference 1e-5 | 142 ms |
| 9 layers, 8 bit | 155 MB | r = 0.9999 | 221 ms |
| **9 layers, 4 bit** | **98 MB** | **r = 0.995** | **167 ms** |

In a browser tab with WebAssembly, 4 threads, Ryzen 3 5300U laptop: 480 ms per window. WebGPU: not available on that machine, not tested.
Live window against whole-sentence analysis: r = 0.95 at 80 ms lag, 0.97 at 160 ms.

## 5. Naming the sound without training anything (`fixed_rule.py`)

TIMIT may be used to evaluate but not to train what we publish, so the product uses a fixed rule: tongue back height minus tongue tip height, in the speaker's own calibrated units.
Same clips as section 3. The moment of contact comes from hand labels, not from our own detector.

| Pair | Rule | Balanced accuracy | Answers | Worst speaker |
|---|---|---|---|---|
| T/D vs K/G | always answers | 96.8 % | 100 % of 219 | 85 % |
| T/D vs K/G | says "not sure" within 0.5 of zero | 99.0 % | 89 % of 219 | 91 % |
| S vs SH | three fixed rules tried | 34 to 56 % | 100 % of 151 | **does not work** |

The 0.5 band was chosen looking at these same clips and still needs fresh voices.

## 6. On a phone

Redmi Note 11 Pro+ 5G (Dimensity 920, Android 12, Chrome 158), 4-bit model, one 1 s window, median of 10 runs.

| Backend | Time | Agreement with float32 |
|---|---|---|
| WebAssembly, 2 threads | **1.08 s** | r = 0.9955 |
| WebAssembly, 4 threads (20 runs) | 1.99 s | r = 0.9955 |
| WebAssembly, 3 threads | 4.92 s | r = 0.9955 |
| WebGPU | opened, but the first run had not finished after more than 48 s | |

Opening the model takes 8 to 9 s. One pass per setting on a warm phone, so treat the ranking of thread counts as provisional.

## 7. Someone who never makes a K (`calibration_without_k.py`)

A child who says T for K cannot calibrate with K. Whole-sentence analysis, 16 adults, 332 sounds, hand-labelled moments.

| Calibration | Fixed rule, "not sure" within 0.5 |
|---|---|
| Normal sentences | 98.0 % answering 87 % |
| Same sentences with K, G and NG removed | 95.0 % answering 83 % |

So the product compares each person's K with **their own T** instead (cut 1.5 units). Calibration without velars:

| Check | Typical K wrongly flagged | K replaced by T not noticed | Single word, "not sure" within 0.5 of the cut |
|---|---|---|---|
| 3 + 3 words | 1.2 % | 1.3 % | 98.1 % answering 91 % |
| **4 + 4 words** | **0.3 %** | **0.2 %** | **98.6 % answering 92 %** |
| 6 + 6 words | 0.0 % | 0.0 % | 98.0 % answering 95 % |

"K replaced by T" is **simulated** with the same adults' own T and D sounds. No real misarticulated speech was used, and the cut was chosen on these same speakers.

## 8. The whole path on single words (`single_words.py`)

Same steps as the app: find the word by loudness, take the tongue 20 to 100 ms after it starts, compare with this person's own T from *tape, tub, tool, deer*. Synthetic adult voices.

| Set | Used for | Always answers | With "not sure" | Answers |
|---|---|---|---|---|
| 10 Kokoro voices, 120 words | choosing the rule | 98.3 % | 98.3 % | 98 % |
| 12 ElevenLabs voices, 144 words | first test, rule untouched | 97.9 % | 100 % | 92 % |
| the same 12, after lowering the cut before "ee" (*key, tea, gear, deer*) | not independent for those four words | 97.9 % | 100 % | 95 % |
| **9 more ElevenLabs voices, 108 words, British and Australian accents included** | **final test, scored once** | **98.1 %** | **100 %** | **94 %** |

Final rule: `lift` = back height minus tip height, in the speaker's own units, minus the median of the same number in their own T/D. Back above 0.9, "not sure" within 0.3. Before "ee": 0.7 and 0.2.

## 9. Children (`children.py`)

[UltraSuite UXTD](https://ultrasuite.github.io/): typically developing children recorded in Scotland. Evaluation only.
Fixed before the first run: the network, the word start, the frames, the cuts, and what we would say (85 % or more: we report it as working with its number; less: we say adults only).

**Planned test.** Children with at least three other T/D words to compare with: 25 children, 220 words.

| | Always answers | With "not sure" | Answers |
|---|---|---|---|
| All | 84.1 % | **86.3 %** | 83 % |
| 8 to 12 years, 21 children | 84.8 % | 86.8 % | 82 % |
| Under 8, 4 children | 80.6 % | 83.9 % | 86 % |
| *kitchen*, the only K word here | 84.0 % | 90.9 % | 88 % |
| *tap, duck, tiger, tomato, toothbrush* | 92 to 96 % | 94 to 96 % | 72 to 100 % |
| *toe* | 79.2 % | 76.5 % | 71 % |
| ***tea*** | 70.8 % | **66.7 %** | 62 % |
| ***teeth*** | 56.0 % | **50.0 %** | 72 % |

Area under the curve 0.94. Before "ee" the whole tongue is already high, so some children's T looks like a K. That means the app can sometimes say "you got it" to a child who said *tea*.
We looked for a better time window on the synthetic voices and found none, and we did not tune anything on the children, so the rule stays as it was.

**Added afterwards.** The other children said only *tap, cap* and *gap*, the same kind of pair as in the app, with one or two other *tap*s to compare with: 30 children, 174 words.

| | Always answers | With "not sure" | Answers |
|---|---|---|---|
| All | 85.1 % | **89.3 %** | 91 % |
| 8 years and older, 19 children | 89.5 % | 93.4 % | 93 % |
| Under 8, 11 children | 76.7 % | 81.1 % | 88 % |
| K and G | | 88.6 % | |
| T | | 90.7 % | |

Not the same as the app: calibration used word lists, there were fewer own T words, and these children do not swap K and T.

## 10. The app itself

| Check | Result |
|---|---|
| Browser network and filter against the Python reference | r = 0.995, worst channel 0.98 |
| A robot visitor with a synthetic voice plays everything, camera on (`tools/robot.mjs`) | 14 of 14 words caught without a tap, from the first sentence to the sea |
| The robot goes on to a block of six words and the re-check, voice only | finished |
| Final build with its server switched off after the first visit | opens again, loads the network, plays both replays |
| Redmi Note 11 Pro+ 5G, demo mode | 50 frames per second, 1.5 to 1.7 s from word to replay |
| Not measured yet | live use by a real person on camera, noisy rooms, other phones |

