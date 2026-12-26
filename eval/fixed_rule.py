"""Can a fixed, untrained rule name the sound from the drawn tongue? Nothing here is fitted: thresholds are 0 in the
speaker's own calibrated units. Needed because TIMIT may be used to evaluate but never to train what we publish.
usage: fixed_rule.py   (after live_pairs.py run)"""
import glob
import numpy as np
D = [np.load(p) for p in glob.glob("datos/live_[0-9].npz")]; s, f, e = (np.concatenate([d[k] for d in D]) for k in "sfe")
X = np.zeros((len(s), 6))
for u in set(s): c = e[(s == u) & (f == "cal")].reshape(-1, 12)[:, :6]; m = s == u; X[m] = (e[m][:, 0, :6] - c.mean(0)) / c.std(0)
TDX, TDY, TBX, TBY, TTX, TTY = X.T
def show(name, a, b, score):  # score > 0 means b; abstaining drops |score| < band
    m = np.isin(f, [a, b]); y, z, u = f[m] == b, score[m], s[m]
    for band in (0, .25, .5):
        k = np.abs(z) >= band; ok = (z > 0) == y
        per = [ok[k & (u == q)].mean() for q in sorted(set(u)) if (k & (u == q)).any()]
        bal = (ok[k & y].mean() + ok[k & ~y].mean()) / 2
        print(f"{name:26s} band {band:.2f}: balanced {bal:.3f}  {a} {ok[k & ~y].mean():.2f}  {b} {ok[k & y].mean():.2f}  answers {k.mean():.0%} of {m.sum()}  worst speaker {min(per):.2f}")
show("T/K  back - tip height", "T", "K", TDY - TTY)
show("S/SH body - tip height", "S", "SH", TBY - TTY)
show("S/SH back - tip height", "S", "SH", TDY - TTY)
show("S/SH tip height only", "S", "SH", -TTY)
for g in ("T", "K", "S", "SH"): print(g, np.round(X[f == g].mean(0), 2), "TDX TDY TBX TBY TTX TTY")
