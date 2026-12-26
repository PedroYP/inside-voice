"""The words added with the library of stories, said by 21 synthetic voices nobody trained on: is the right word accepted, is it read
as front or back, and is another word noticed? Sound reading only. usage: new_words.py run <shard> <n> | score"""
import glob, os, sys
sys.path[:0] = ["eval", "tools", "."]
import numpy as np
from single_words import onset, load, SR
from phone_features import net, norm
BACK, FRONT = "coat can cone kite core cot goo gull code".split(), "tote tan tone tight tore tot dew dull toad".split()
if sys.argv[1] == "run":
    s = net(); i, n = int(sys.argv[2]), int(sys.argv[3]); out = {}
    for f in [f for d in ("eleven", "final") for w in BACK + FRONT for f in sorted(glob.glob(f"datos/{d}/*/{w}.wav"))][i::n]:
        y = np.r_[np.zeros(SR // 2, np.float32), load(f), np.zeros(SR, np.float32)]; y = y + np.random.default_rng(0).normal(0, 3e-4, len(y)).astype(np.float32); t = onset(y); z = y[t - 4800:t + 11200]
        k = f"{f.replace(os.sep, '/').split('/')[-2]}/{os.path.basename(f)[:-4]}"; out[k] = s.run(["add_29"], {"audio": norm(z)})[0][0].astype(np.float16); out[k + "|r"] = np.sqrt((z.reshape(-1, 320) ** 2).mean(1))
    np.savez(f"datos/nw_{i}.npz", **out); print(i, len(out) // 2)
else:
    from engine.phones import hear
    from word_check import FIRST, VOWEL, FIT
    m = np.load("models/phones.npz"); D = {}; [D.update(np.load(p)) for p in glob.glob("datos/nw_[0-9].npz")]
    pair = {**dict(zip(FRONT, BACK)), **{w: w for w in BACK}}; R = []
    for k in D:
        if k.endswith("|r"): continue
        w = k.split("/")[1]; r = D[k + "|r"]; end = min(50, int(np.flatnonzero(r > r.max() * .08)[-1]) + 3); z = D[k].astype(np.float32) @ m["W"] + m["b"]
        for p in BACK: a, v, f, g = hear(z, m["prior"], p, end); R.append((w, p, a > FIRST and v > VOWEL and f > FIT, g))
    own = [r for r in R if pair[r[0]] == r[1]]; hit = [(r[3] > 0) == (r[0] in BACK) for r in own if abs(r[3]) >= 4]
    print(f"{len(own)} words: accepted {np.mean([r[2] for r in own]):.1%}; front or back right {np.mean(hit):.1%}, answering {len(hit) / len(own):.0%}")
    for w in BACK + FRONT: q = [r for r in own if r[0] == w]; print(f"  {w:6s} accepted {np.mean([r[2] for r in q]):.0%}  right {np.mean([(r[3] > 0) == (w in BACK) for r in q]):.0%}  margin {np.median([r[3] for r in q]):.0f}")
    print(f"another word accepted: {np.mean([r[2] for r in R if pair[r[0]] != r[1]]):.1%}"); W = {}
    [W.setdefault((pair[r[0]], r[1]), []).append(r[2]) for r in R if pair[r[0]] != r[1]]; print("  most confused:", sorted(((round(float(np.mean(x)), 2), a) for a, x in W.items()), reverse=True)[:8])
