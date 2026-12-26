# What we measured

Speech: the TIMIT sample shipped with NLTK, 16 adult English speakers, 160 sentences, 490 s.
No children, no disordered speech. Phone labels tell us what was said, not where the tongue really was.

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
