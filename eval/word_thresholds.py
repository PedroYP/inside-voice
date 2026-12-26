"""Where to put the two limits of the word check. Seven synthetic voices that the sound layer did not learn from, saying 60 other words each."""
import sys; sys.path[:0] = [".", "eval", "tools"]
import numpy as np, glob
from engine.phones import P, I, phones, hear, SAY
from phone_voices import LISTS
m = np.load("models/phones.npz"); X = {}; Y = np.load("datos/phone_labels.npz")
for p in glob.glob("datos/phone_states_[0-9].npz"): z = np.load(p); X.update({k: z[k] for k in z.files})
K = sorted(X); val = set(sorted({x[:-2] for x in K})[::6]); R = []
PAIR = dict(key="tea", gate="date", car="tar", coast="toast", cap="tap", cable="table", gown="down", go="dough", cub="tub", gear="deer", cape="tape", corn="torn", tool="cool")
import random; ORDER = sorted({x[:-2] for x in K}); random.Random(1).shuffle(ORDER)
for k in K:
    if k[:-2] not in val: continue
    v, j = k[:-2], int(k[-1])
    if j > 1: continue
    ipa = open(f"datos/phones/{k}.txt", encoding="utf-8").read().split(); y = Y[k]; words = LISTS[(ORDER.index(v) * 2 + j) % len(LISTS)].split()
    if len(words) != len(ipa): continue
    seg = [0] + [t for t in range(1, len(y)) if y[t] != y[t - 1]] + [len(y)]; seg = [(a, b) for a, b in zip(seg, seg[1:]) if y[a]]; i = 0
    for w, q in zip(words, ipa):
        n = len(phones(q)) - 2; part = seg[i:i + n]; i += n
        if len(part) < n: break
        a, b = part[0][0], part[-1][1]; H = X[k][max(0, a - 7):b + 4].astype(np.float32)
        if len(H) < 12: continue
        z = np.r_[np.zeros((8, 1024), np.float32), H] @ m["W"] + m["b"]
        for p in SAY:
            if PAIR.get(p) == w or p == w or PAIR.get(w) == p: lab = 1
            else: lab = 0
            R.append((k, w, p, lab, *hear(z, m["prior"], p, len(z))))
lab = np.array([r[3] for r in R]); f = np.array([r[4] for r in R]); g = np.array([r[5] for r in R]); print(len(R), "tests,", lab.sum(), "right words")
print("right word: first", np.percentile(f[lab == 1], [2, 5, 10, 25, 50]).round(1), "fit", np.percentile(g[lab == 1], [2, 5, 10, 25, 50]).round(2)); print("other word: first", np.percentile(f[lab == 0], [50, 75, 90, 95]).round(1), "fit", np.percentile(g[lab == 0], [50, 75, 90, 95]).round(2))
for a in (-6, -4, -2, 0, 2):
    print(a, *[f"{b}: {((f > a) & (g > b))[lab == 1].mean():.0%}/{((f > a) & (g > b))[lab == 0].mean():.0%}" for b in (-2, -1.6, -1.3, -1, -.8, -.6)])
for w, p in (("sea", "key"), ("bee", "key"), ("me", "key"), ("pea", "key"), ("he", "key"), ("coco", "car"), ("coco", "coast"), ("late", "gate"), ("star", "car"), ("jar", "car"), ("boat", "coast"), ("ghost", "coast"), ("post", "coast"), ("coat", "coast"), ("three", "key")): x = [(round(r[4], 1), round(r[5], 2)) for r in R if r[1] == w and r[2] == p]; x and print(w, "for", p, x[:5])
