"""Decision gate: does SPARC put the tongue in the right place on 16 real adult speakers?
Same five checks and same 0.85 AUC threshold that were fixed before the real weights were ever run."""
import glob, os, sys, time
import numpy as np, soundfile as sf
from sklearn.metrics import roc_auc_score
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from engine.sparc import Sparc, CHANNELS

net = Sparc()
rows, sec, t0, cache = [], 0.0, time.time(), {}
for w in sorted(glob.glob("datos/timit/dr*/*.wav")):
    y, sr = sf.read(w); assert sr == 16000
    spk = os.path.basename(os.path.dirname(w)); sec += len(y) / sr
    h = net.states(y); cache[os.path.relpath(w, "datos/timit").replace("\\", "/")] = h.astype(np.float16)
    ema = net.lowpass(net.project(h)); z = (ema - ema.mean(0)) / (ema.std(0) + 1e-6)
    for l in open(w[:-4] + ".phn"):
        i, f, ph = l.split(); k = int((int(i) + int(f)) / 2 / sr * 50)
        if k < len(z): rows.append((spk, ph, z[k]))
dt = time.time() - t0
np.savez("datos/states.npz", **cache)
X, P, S = np.stack([r[2] for r in rows]), np.array([r[1] for r in rows]), np.array([r[0] for r in rows])
print(f"{len(cache)} sentences, {len(set(S))} speakers, {sec:.0f} s of audio in {dt:.0f} s ({dt/sec:.2f}x real time)")
y1 = np.random.default_rng(0).normal(size=16000); net(y1); t = []
for _ in range(10):
    a = time.perf_counter(); net(y1); t.append(time.perf_counter() - a)
print(f"1 s window: {1000*np.median(t):.0f} ms")
KG, TD = ["k", "g", "kcl", "gcl"], ["t", "d", "tcl", "dcl"]
checks = [("tongue back up: K/G vs T/D", "TDY", KG, TD), ("tongue tip up: T/D/N vs K/G", "TTY", TD + ["n"], KG),
          ("tongue back up: IY vs AA", "TDY", ["iy"], ["aa"]), ("IY and AA apart front/back", "TDX", ["iy"], ["aa"]),
          ("S and SH apart at the tip", "TTX", ["s"], ["sh"])]
ok = 0
for n, c, up, lo in checks:
    m = np.isin(P, up + lo); auc = roc_auc_score(np.isin(P[m], up), X[m, CHANNELS.index(c)])
    if c.endswith("X"): auc = max(auc, 1 - auc)
    ok += auc >= .85; print("PASS" if auc >= .85 else "FAIL", f"{n:32s} {c} AUC={auc:.3f} n={m.sum()}")
print("passed", ok, "of 5")
