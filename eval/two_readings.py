"""The verdict of the product: height of the tongue (against the person's own T) and the sound layer, together.
Both say the same: answer. One is undecided: the other answers. They disagree: not sure. Limits come from synthetic voices.
The children's recordings had been scored before with the tongue alone, so this is a second look at the same recordings, with nothing fitted to them."""
import glob, os, sys
sys.path[:0] = [".", "eval", "tools"]
import numpy as np
import engine.phones as e
from engine.phones import hear
e.SAY.update(teeth="IY S", duck="AH T", tiger="AY D ER", kitchen="IH S AH* N", tap="AE P", gap="AE P", tea="IY", toe="OW", date="EY T", tar="AA R", toast="OW S T", tomato="AH M", toothbrush="UW S B"); e.NEAR["M"] = "M N"; e.NEAR["ER"] = "ER R AH"
SURE = 4.0
def both(d, cut, band, g):
    t = 0 if abs(d - cut) < band else np.sign(d - cut); s = 0 if abs(g) < SURE else np.sign(g)
    return t if t == s or s == 0 else s if t == 0 else 0
m = np.load("models/phones.npz"); EE = ("key", "tea", "gear", "deer", "teeth")
def load(p): D = {}; [D.update(np.load(f)) for f in glob.glob(p)]; return D
def sound(W, k, w): r = W[k + "|r"]; return hear(W[k + "|h"].astype(np.float32) @ m["W"] + m["b"], m["prior"], w, min(50, int(np.flatnonzero(r > r.max() * .08)[-1]) + 3))[3]
def lift(z, c): mu, sd = c.mean(0), c.std(0); return (((z[:, 1] - mu[1]) / sd[1]) - ((z[:, 5] - mu[5]) / sd[5]))[16:21].mean()
def report(n, R):
    y = np.array([r[2] for r in R]); 
    for name, v in (("tongue alone", np.array([0 if abs(r[3] - r[4]) < r[5] else np.sign(r[3] - r[4]) for r in R])), ("two readings", np.array([both(*r[3:7]) for r in R]))):
        a = v != 0; hit = (v > 0) == y; print(f"{n} | {name}: right {hit[a].mean():.1%}, answering {a.mean():.0%} of {len(R)}. K/G {hit[a & y].mean():.1%}, T/D {hit[a & ~y].mean():.1%}")
        if name[0] == "t" and name[1] == "w":
            w = np.array([r[1] for r in R]); print("   ", *[f"{x} {hit[a & (w == x)].mean():.0%}/{(w == x).sum()}" for x in sorted(set(w))])
            old = np.array([r[7] for r in R]); print(f"    under 8: {hit[a & (old < 8)].mean():.1%} of {(a & (old < 8)).sum()}, 8 and over: {hit[a & (old >= 8)].mean():.1%} of {(a & (old >= 8)).sum()}") if old.any() else None
for SET in ("eleven", "final"):
    W, X = load(f"datos/wc_{SET}_[0-9].npz"), load(f"datos/words_{SET}_[0-9].npz"); R = []; F = "tape tub tool deer".split()
    for v in sorted({k.split("/")[0] for k in X}):
        c = X[v + "/cal"][:, :6]; L = {k.split("/")[1]: lift(X[k], c) for k in X if k.startswith(v + "/") and not k.endswith("/cal")}; own = np.median([L[w] for w in F if w in L])
        for w in L:
            if w not in F: R.append((v, w, w in "cape cub corn gear key gate car coast".split(), L[w] - own, .7 if w in EE else .9, .2 if w in EE else .3, sound(W, f"{v}/{w}", w), 0))
    report(SET, R)
W, X = load("datos/wc_kids_[0-9].npz"), load("datos/children_[0-9].npz"); ages = {l.split()[1]: float(l.split()[5]) for l in open("datos/ultrasuite/doc/speakers") if l.startswith("UXTD")}
FRONT = "TAP TEA TOE DUCK TEETH TIGER TOMATO TOOTHBRUSH".split(); A, B = [], []
for s in sorted({k[:3] for k in X}):
    if s + "/cal" not in X: continue
    c = X[s + "/cal"][:, :6]; L = {k: lift(X[k], c) for k in X if k[:3] == s and "/cal" not in k}; fr = [k for k in L if k.split("/")[1] in FRONT]; long = len({k.split("/")[1] for k in L}) > 4
    for k in L:
        w = k.split("/")[1]; own = [L[j] for j in fr if j != k]
        if k + "|h" not in W or len(own) < (3 if long else 1): continue
        (A if long else B).append((s, w.lower(), w in ("CAP", "GAP", "KITCHEN"), L[k] - np.median(own), .7 if w.lower() in EE else .9, .2 if w.lower() in EE else .3, sound(W, k, w.lower()), ages[s]))
report(f"{len({r[0] for r in A})} children, longer lists", A); report(f"{len({r[0] for r in B})} children, tap cap gap", B)
