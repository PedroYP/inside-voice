"""Does the word check notice another word? Windows are cut as in the product (word start by loudness, 0.3 s before it, 0.7 s after).
eleven, final: 21 synthetic voices saying our 16 words, each one tested against the other prompts.
kids: UltraSuite UXTD, real children saying tap, cap, gap, chap, bap, rap, Sam and sham. Evaluation only; no threshold was chosen on them.
usage: word_check.py run <set> <shard> <n>"""
import glob, os, sys
sys.path[:0] = ["eval", "tools", "."]
import numpy as np, soundfile as sf
from scipy.signal import butter, filtfilt
from single_words import onset, load, FRONT, BACK, SR
from phone_features import net, norm
B, A = butter(5, 10, fs=50); KIDS = "TAP CAP GAP CHAP BAP RAP SAM SHAM TEA TOE DUCK TEETH PEAK PACK OAK FIVE TIGER KITCHEN TOMATO TOOTHBRUSH".split()
if __name__ == "__main__" and sys.argv[1] == "run":
    s = net(); SET, i, n = sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); out = {}; head = np.load("models/sparc9/head.npz")
    def go(key, y, t): f, e = s.run(["add_29", "ema"], {"audio": norm(y[t - 4800:t + 11200])}); out[key + "|h"] = f[0].astype(np.float16); out[key + "|e"] = filtfilt(B, A, e[0], axis=0).astype(np.float32); r = np.sqrt((y[t - 4800:t + 11200].reshape(-1, 320) ** 2).mean(1)); out[key + "|r"] = r.astype(np.float32)
    if SET != "kids":
        for d in sorted(glob.glob(f"datos/{SET}/*/"))[i::n]:
            for w in FRONT + BACK:
                if not os.path.exists(d + w + ".wav"): continue
                x = load(d + w + ".wav"); y = np.r_[np.zeros(SR // 2, np.float32), x, np.zeros(SR, np.float32)]; y = y + np.random.default_rng(0).normal(0, 3e-4, len(y)).astype(np.float32); go(f"{os.path.basename(os.path.normpath(d))}/{w}", y, onset(y))
    else:
        import children as c
        from scipy.signal import resample_poly
        U = {u: w for u, w in c.labels().items() if any(x[2] in KIDS for x in w) and os.path.exists(f"{c.D}uxtd/core/{u[:3]}/{u[4:]}.wav")}
        for u in [u for u in sorted(U) if int(u[:2]) % n == i]:
            y, sr = sf.read(f"{c.D}uxtd/core/{u[:3]}/{u[4:]}.wav"); y = y if y.ndim == 1 else y[:, 0]; y = resample_poly(y, 320, 441) if sr == 22050 else resample_poly(y, SR // 50, sr // 50); W = U[u]
            for k, (a, b, w) in enumerate(W):
                if w not in KIDS: continue
                lo = max(a - .25, W[k - 1][1] if k else 0); cut = y[int(lo * SR):int((b + .1) * SR)].astype(np.float32); p = np.r_[np.random.default_rng(0).normal(0, 3e-4, SR // 2), cut, np.zeros(SR)].astype(np.float32); go(f"{u[:3]}/{w}/{u[4:]}-{k}", p, SR // 2 + onset(cut))
    np.savez(f"datos/wc_{SET}_{i}.npz", **out); print(SET, i, len(out) // 3)
def scores(SET, prompts, said=None):
    """Every window against every prompt: (who, said, prompt, onset margin, fit, back minus front)."""
    from engine.phones import hear
    m = np.load("models/phones.npz"); R = []; D = {}
    [D.update(np.load(p)) for p in glob.glob(f"datos/wc_{SET}_[0-9].npz")]
    for k in sorted({x.split("|")[0] for x in D}):
        who, w = k.split("/")[:2]
        if said and w not in said: continue
        z = D[k + "|h"].astype(np.float32) @ m["W"] + m["b"]; r = D[k + "|r"]; end = min(50, int(np.flatnonzero(r > r.max() * .08)[-1]) + 3)
        for p in prompts: R.append((who, w, p, *hear(z, m["prior"], p, end)))
    return R
FIRST, VOWEL, FIT = -7, -6, -.4  # chosen on synthetic voices. FIRST was 0 in the first run on the children; it went down after a synthetic "tea" was refused
def ok(r): return r[3] > FIRST and r[4] > VOWEL and r[5] > FIT
if __name__ == "__main__" and sys.argv[1] == "score":
    import engine.phones as e
    e.SAY.update(teeth="IY S", duck="AH T", tiger="AY D ER", kitchen="IH S AH* N", peak="IY P"); e.NEAR["ER"] = "ER R AH"
    ages = {l.split()[1]: float(l.split()[5]) for l in open("datos/ultrasuite/doc/speakers") if l.startswith("UXTD")}
    R = scores("kids", ["cap"], "TAP CAP GAP CHAP BAP RAP SAM SHAM".split()); print("Prompt: CAP. Children", len({r[0] for r in R}))
    for w in "TAP CAP GAP CHAP BAP RAP SAM SHAM".split(): q = [r for r in R if r[1] == w]; print(f"  said {w:5s} {len(q):3d}  accepted as cap or tap {np.mean([ok(r) for r in q]):.0%}   first {np.median([r[3] for r in q]):.0f}, vowel {np.median([r[4] for r in q]):.0f}, fit {np.median([r[5] for r in q]):.2f}")
    P = []
    for said, prompt in (("TAP", "cap"), ("CAP", "cap"), ("GAP", "cap"), ("TEA", "key"), ("TOE", "go"), ("DUCK", "duck"), ("TEETH", "teeth"), ("TIGER", "tiger"), ("KITCHEN", "kitchen")): P += scores("kids", [prompt], [said])
    y = np.array([r[1] in ("CAP", "GAP", "KITCHEN") for r in P]); g = np.array([r[6] for r in P]); w = np.array([r[1] for r in P]); old = np.array([ages[r[0]] for r in P]); hit = (g > 0) == y
    from sklearn.metrics import roc_auc_score
    print(f"Front or back from the sound layer: {len(P)} words, right {hit.mean():.1%}, AUC {roc_auc_score(y, g):.3f}; under 8: {hit[old < 8].mean():.1%}, 8 and over: {hit[old >= 8].mean():.1%}"); print("  ", *[f"{x} {hit[w == x].mean():.0%} ({(w == x).sum()})" for x in sorted(set(w))]); k = abs(g) > 4; print(f"   leaving out |g| < 4: {hit[k].mean():.1%} answering {k.mean():.0%}")
    np.savez("datos/kids_place.npz", g=g, y=y, w=w, who=[r[0] for r in P])
