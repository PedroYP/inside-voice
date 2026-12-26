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
