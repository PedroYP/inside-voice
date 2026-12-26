"""The same 21 synthetic voices through a poor microphone: narrow band, echo, and noise 8 to 28 dB below the voice. Product rule, nothing fitted here.
usage: poor_microphone.py run <shard> <n>  |  score"""
import glob, os, sys
sys.path[:0] = [".", "eval", "tools"]
import numpy as np
from scipy.signal import butter, filtfilt
from single_words import onset, load, rms, FRONT, BACK, SR, HOP
from phone_features import net, norm, poor
B, A = butter(5, 10, fs=50)
if sys.argv[1] == "run":
    s = net(); i, n = int(sys.argv[2]), int(sys.argv[3]); g = np.random.default_rng(100 + i); out = {}
    def go(w): f, e = s.run(["add_29", "ema"], {"audio": norm(w)}); return f[0], filtfilt(B, A, e[0], axis=0)
    for d in sorted(glob.glob("datos/eleven/*/") + glob.glob("datos/final/*/"))[i::n]:
        v = os.path.basename(os.path.normpath(d)); C = []; seed = int(g.integers(1e9))
        for p in sorted(glob.glob(d + "p*.wav")):
            y = load(p); y = poor(np.r_[np.zeros(SR // 2), y], np.random.default_rng(seed)).astype(np.float32); r = rms(y); gate = max(np.percentile(r, 6) * 3, .0015)
            for a in range(0, len(y) - SR // 2, SR): e = go(y[a:a + SR])[1]; L = r[a // HOP:a // HOP + 100:2][:50]; C.append(e[:len(L)][L > gate])
        out[v + "/cal"] = np.concatenate(C)
        for w in FRONT + BACK:
            if not os.path.exists(d + w + ".wav"): continue
            y = poor(np.r_[np.zeros(SR // 2), load(d + w + ".wav"), np.zeros(SR)], np.random.default_rng(seed)).astype(np.float32); t = max(4800, onset(y[:SR * 2])); f, e = go(y[t - 4800:t + 11200]); r = np.sqrt((y[t - 4800:t + 11200].reshape(-1, 320) ** 2).mean(1)); out[f"{v}/{w}|h"], out[f"{v}/{w}|e"], out[f"{v}/{w}|r"] = f.astype(np.float16), e.astype(np.float32), r
    np.savez(f"datos/poor_{i}.npz", **out); print(len(out))
else:
    import engine.phones as e; from word_check import ok
    m = np.load("models/phones.npz"); D = {}; [D.update(np.load(p)) for p in glob.glob("datos/poor_[0-9].npz")]; R = []; EE = ("key", "tea", "gear", "deer")
    for v in sorted({k.split("/")[0] for k in D}):
        c = D[v + "/cal"][:, :6]; mu, sd = c.mean(0), c.std(0); L = {k.split("/")[1][:-2]: (((D[k][:, 1] - mu[1]) / sd[1]) - ((D[k][:, 5] - mu[5]) / sd[5]))[16:21].mean() for k in D if k.startswith(v + "/") and k.endswith("|e")}
        own = np.median([L[w] for w in "tape tub tool deer".split() if w in L])
        for w in L:
            r = D[f"{v}/{w}|r"]; h = e.hear(D[f"{v}/{w}|h"].astype(np.float32) @ m["W"] + m["b"], m["prior"], w, min(50, int(np.flatnonzero(r > r.max() * .08)[-1]) + 3)); cut, band = (.7, .2) if w in EE else (.9, .3); d = L[w] - own
            t = 0 if abs(d - cut) < band else np.sign(d - cut); s = 0 if abs(h[3]) < 4 else np.sign(h[3]); R.append((w, w in BACK, t, t if t == s or s == 0 else s if t == 0 else 0, s, ok((0, 0, 0, *h))))
    y = np.array([r[1] for r in R])
    for n, j in (("tongue alone", 2), ("sound alone", 4), ("two readings", 3)): x = np.array([r[j] for r in R]); a = x != 0; print(f"{n}: right {((x > 0) == y)[a].mean():.1%}, answering {a.mean():.0%} of {len(R)}; K/G {((x > 0) == y)[a & y].mean():.1%}")
    print(f"right word accepted {np.mean([r[5] for r in R]):.1%}")
