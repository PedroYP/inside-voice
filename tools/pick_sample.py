"""Chooses the bundled sample voice, writes its words and its range. Shown in the product as a synthetic voice."""
import glob, json, os, sys
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
FRONT = "tape tub tool deer".split(); PAIRS = [("tea", "key"), ("date", "gate"), ("tar", "car"), ("toast", "coast")]
rows = []
for S in ("eleven", "synth"):
    D = {}; [D.update(np.load(p)) for p in glob.glob(f"datos/words_{S}_[0-9].npz")]
    for v in sorted({k.split("/")[0] for k in D}):
        c = D[v + "/cal"][:, :6]; mu, sd = c.mean(0), c.std(0); L = lambda w: ((D[f"{v}/{w}"][16:21, :6] - mu) / sd) @ np.array([0, 1, 0, 0, 0, -1])
        f = float(np.median([L(w).mean() for w in FRONT])); m = [(L(a).mean() - f, L(b).mean() - f) for a, b in PAIRS]
        rows.append((min(min(.9 - a, b - .9) for a, b in m), S, v, np.round(m, 1).tolist(), mu, sd, f))
rows.sort(key=lambda r: -r[0])
for r in rows[:6]: print(round(r[0], 2), r[1], r[2], r[3])
want = sys.argv[1] if len(sys.argv) > 1 else rows[0][2]; _, S, v, _, mu, sd, f = next(r for r in rows if r[2] == want)
os.makedirs("web/public/samples", exist_ok=True)
for w in [x for p in PAIRS for x in p]:
    y, sr = sf.read(f"datos/{S}/{v}/{w}.wav"); y = resample_poly(y, 160, sr // 100); k = np.flatnonzero(abs(y) > .01); y = y[max(0, k[0] - 1600):k[-1] + 2400]
    sf.write(f"web/public/samples/{w}.wav", np.clip(y / abs(y).max() * .7, -1, 1), 16000, subtype="PCM_16")
json.dump({"mean": mu.tolist(), "sd": sd.tolist(), "front": f, "voice": v}, open("web/public/samples/range.json", "w")); print("sample voice:", v)
