"""A child who says T for K may never raise the back of the tongue. Does calibration still work without any K, G or NG in it?
Whole-sentence analysis, float32. Calibrate on three sentences with and without velar frames, test the fixed rule on the rest."""
import numpy as np
from scipy.signal import butter, filtfilt
h = np.load("models/sparc9/head.npz"); A, b = h["weight"], h["bias"]; Z = np.load("datos/states.npz"); B, C = butter(5, 10, fs=50)
VEL, TD, KG = {"k", "g", "ng", "kcl", "gcl"}, {"t", "d"}, {"k", "g"}
S = {}
for k in Z.files:
    e = filtfilt(B, C, Z[k].astype(np.float32) @ A.T + b, axis=0)[:, :6]; seg = []
    for l in open("datos/timit/" + k[:-4] + ".phn"):
        i, f, p = l.split(); seg.append((int(i) / 320, int(f) / 320, p))
    S.setdefault(k.split("/")[0], []).append((e, seg))
def run(drop):
    d, y, u = [], [], []
    for s, L in S.items():
        cal = []
        for e, seg in L[:3]:
            keep = np.zeros(len(e), bool)
            for a, z, p in seg:
                if p not in ("h#", "pau", "epi"): keep[int(a):int(z)] = True
            if drop:
                for a, z, p in seg:
                    if p in VEL: keep[max(0, int(a) - 3):int(z) + 4] = False
            cal.append(e[keep])
        c = np.concatenate(cal); mu, sd = c.mean(0), c.std(0)
        for e, seg in L[3:]:
            for a, z, p in seg:
                t = int((a + z) / 2)
                if p in TD | KG and t < len(e): q = (e[t] - mu) / sd; d.append(q[1] - q[5]); y.append(p in KG); u.append(s)
    return np.array(d), np.array(y), np.array(u), len(c) / 50
for drop in (False, True):
    d, y, u, sec = run(drop)
    print("without K/G/NG" if drop else "normal speech ", f"n={len(d)} T/D={np.sum(~y)} K/G={y.sum()}  mean T {d[~y].mean():+.2f}  mean K {d[y].mean():+.2f}")
    for band in (0, .5):
        k = abs(d) >= band; ok = (d > 0) == y
        print(f"   band {band}: balanced {(ok[k & y].mean() + ok[k & ~y].mean()) / 2:.3f}  T {ok[k & ~y].mean():.3f}  K {ok[k & y].mean():.3f}  answers {k.mean():.0%}")
    # Starting check: six words each, how many of six come out 'back'? Simulate a fronting speaker by feeding their own T/D.
    rng = np.random.default_rng(0); r = {"typical K": [], "K replaced by T": []}
    for s in set(u):
        for n, m in (("typical K", y), ("K replaced by T", ~y)):
            pool = d[(u == s) & m]
            for _ in range(200):
                q = rng.choice(pool, 6); a = q[abs(q) >= .5]; r[n].append(np.mean(a > 0) if len(a) >= 4 else np.nan)
    for n, v in r.items(): v = np.array(v); print(f"   six words, {n:16s}: flagged as front pattern {np.nanmean(v <= 1/3):.1%}, not enough clear answers {np.isnan(v).mean():.1%}")

print("\nOwn-T reference, calibration without K/G/NG: how far is this speaker's K from this speaker's T?")
d, y, u, _ = run(True); rng = np.random.default_rng(1); names = sorted(set(u))
gap = {s: np.median(d[(u == s) & y]) - np.median(d[(u == s) & ~y]) for s in names}
print("   gap per speaker: min %.2f  median %.2f  max %.2f" % (min(gap.values()), np.median(list(gap.values())), max(gap.values())))
miss, false, trial_t, trial_k, one = [], [], [], [], []
for s in names:
    half = np.median([gap[q] for q in names if q != s]) / 2          # the cut comes from the other 15 speakers only
    T, K = d[(u == s) & ~y], d[(u == s) & y]
    for _ in range(300):
        p = rng.permutation(len(T)); n = min(6, len(T) // 2); ref = np.median(T[p[:n]]); same = T[p[n:n + 6]]
        miss.append(np.median(same) - ref >= half); false.append(np.median(rng.choice(K, 6)) - ref < half)
        trial_t.append(np.mean(T[p[n:]] - ref < half)); trial_k.append(np.mean(K - ref >= half))
print(f"   check, six T words + six K words: typical K wrongly flagged {np.mean(false):.1%}, K replaced by T not noticed {np.mean(miss):.1%}")
print(f"   single word against own T:  T {np.mean(trial_t):.3f}  K {np.mean(trial_k):.3f}  balanced {(np.mean(trial_t) + np.mean(trial_k)) / 2:.3f}  (always answers)")

print("\nDoes the cut need tuning? Same check and single words, fixed cut")
for cut in (1.0, 1.5, 2.0):
    f, m, tt, kk = [], [], [], []
    for s in names:
        T, K = d[(u == s) & ~y], d[(u == s) & y]
        for _ in range(200):
            p = rng.permutation(len(T)); n = min(6, len(T) // 2); ref = np.median(T[p[:n]])
            f.append(np.median(rng.choice(K, 6)) - ref < cut); m.append(np.median(T[p[n:n + 6]]) - ref >= cut); tt.append(np.mean(T[p[n:]] - ref < cut)); kk.append(np.mean(K - ref >= cut))
    print(f"   cut {cut}: typical wrongly flagged {np.mean(f):.1%}, replacement missed {np.mean(m):.1%}; single word T {np.mean(tt):.3f} K {np.mean(kk):.3f}")
print("\nBy following vowel (own-speaker units, calibration without velars)")
FRONT, LOW = {"iy", "ih", "ey", "eh", "ix", "ae"}, {"aa", "ao", "ow", "ah", "aw", "ay", "oy", "uh", "uw", "ux"}; G = {}
for s, L in S.items():
    c = []
    for e, seg in L[:3]:
        k = np.zeros(len(e), bool)
        for a, z, p in seg:
            if p not in ("h#", "pau", "epi"): k[int(a):int(z)] = True
        for a, z, p in seg:
            if p in VEL: k[max(0, int(a) - 3):int(z) + 4] = False
        c.append(e[k])
    c = np.concatenate(c); mu, sd = c.mean(0), c.std(0)
    for e, seg in L[3:]:
        for (a, z, p), (_, _, nx) in zip(seg, seg[1:]):
            t = int((a + z) / 2)
            if p in TD | KG and t < len(e): q = (e[t] - mu) / sd; G.setdefault((p in KG, "front vowel" if nx in FRONT else "low/back vowel" if nx in LOW else "other"), []).append(q[1] - q[5])
for v in ("front vowel", "low/back vowel", "other"): print(f"   {v:15s} T {np.mean(G[False, v]):+.2f} (n={len(G[False, v])})   K {np.mean(G[True, v]):+.2f} (n={len(G[True, v])})   gap {np.mean(G[True, v]) - np.mean(G[False, v]):.2f}")

print("\nShorter check and a 'not sure' zone, fixed cut 1.5, calibration without velars")
for n in (3, 4, 6):
    f, m, ok, ans = [], [], [], []
    for s in names:
        T, K = d[(u == s) & ~y], d[(u == s) & y]
        for _ in range(400):
            p = rng.permutation(len(T))
            if len(T) < 2 * n: continue
            ref = np.median(T[p[:n]]); f.append(np.median(rng.choice(K, n)) - ref < 1.5); m.append(np.median(T[p[n:2 * n]]) - ref >= 1.5)
            q = np.r_[T[p[n:]], K] - ref; lab = np.r_[np.zeros(len(p) - n), np.ones(len(K))] > 0; k = abs(q - 1.5) >= .5
            ok.append(((q[k & lab] > 1.5).mean() + (q[k & ~lab] < 1.5).mean()) / 2 if (k & ~lab).any() else np.nan); ans.append(k.mean())
    print(f"   {n}+{n} words: typical wrongly flagged {np.mean(f):.1%}, replacement missed {np.mean(m):.1%}; single word {np.nanmean(ok):.3f} answering {np.mean(ans):.0%}")
