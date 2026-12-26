"""The whole product path on single words: find the word by loudness, find the contact by itself, compare K with own T.
Same steps as web/src/engine. Voices are synthetic (tools/synth_voices.py), so this tests the plumbing, not children.
usage: single_words.py run <shard> <n>   then   single_words.py score"""
import glob, os, sys
import numpy as np, soundfile as sf
from scipy.signal import butter, filtfilt, resample_poly
SET = os.environ.get("SET", "synth")  # synth: ten Kokoro voices, used to choose the rule. eleven: twelve other voices. final: nine more, first heard after the last change
B, A = butter(5, 10, fs=50); SR = 16000; HOP = 160
FRONT = "tape tub tool deer tea date tar toast".split(); BACK = "cape cub corn gear key gate car coast".split()
def load(p):
    y, sr = sf.read(p); y = y if y.ndim == 1 else y.mean(1); return resample_poly(y, SR // 100, sr // 100).astype(np.float32)
def rms(y): n = len(y) // HOP; return np.sqrt((y[:n * HOP].reshape(n, HOP) ** 2).mean(1) + 1e-12)
def onset(y):
    """First 10 ms frame that rises out of the background and stays connected to the loud part of the word."""
    r = rms(y); floor = np.percentile(r, 10); peak = r.max(); on = max(floor * 3, peak * .1); i = int(np.argmax(r > on)); low = max(floor * 1.8, peak * .02)
    j = i
    while j > 0 and (r[j - 1] > low or (j > 1 and r[j - 2] > low)) and i - j < 15: j -= 1
    return j * HOP
if __name__ == "__main__" and sys.argv[1] == "run":
    import onnxruntime as ort
    o = ort.SessionOptions(); o.intra_op_num_threads = 2; net = ort.InferenceSession("models/onnx/q4.onnx", o)
    def ema(w):
        w = np.pad(w, (0, max(0, SR - len(w))))[:SR]; w = (w - w.mean()) / (w.std() + 1e-7)
        return filtfilt(B, A, net.run(None, {"audio": np.pad(w, 160).astype(np.float32)[None]})[0][0], axis=0)
    out = {}
    for d in sorted(glob.glob(f"datos/{SET}/*/"))[int(sys.argv[2])::int(sys.argv[3])]:
        v = os.path.basename(os.path.normpath(d)); C = []
        for p in sorted(glob.glob(d + "p*.wav")):
            y = load(p); r = rms(y); gate = max(np.percentile(r, 10) * 3, r.max() * .08)
            for s in range(0, len(y) - SR // 2, SR): e = ema(y[s:s + SR]); L = r[s // HOP:s // HOP + 100:2][:50]; C.append(e[:len(L)][L > gate])
        out[v + "/cal"] = np.concatenate(C)
        for w in FRONT + BACK:
            if not os.path.exists(d + w + ".wav"): continue
            y = np.r_[np.zeros(SR // 2, np.float32), load(d + w + ".wav"), np.zeros(SR, np.float32)] + np.random.default_rng(0).normal(0, 3e-4, 0 or len(load(d + w + ".wav")) + SR // 2 + SR).astype(np.float32)
            t = onset(y); out[f"{v}/{w}"] = ema(y[t - 4800:t + 11200])     # word starts at frame 15 of 50
    np.savez(f"datos/words_{SET}_{sys.argv[2]}.npz", **out)
elif __name__ == "__main__":
    D = {}; [D.update(np.load(p)) for p in glob.glob(f"datos/words_{SET}_[0-9].npz")]; V = sorted({k.split("/")[0] for k in D})
    Z = {}
    for v in V:
        c = D[v + "/cal"][:, :6]; mu, sd = c.mean(0), c.std(0)
        for w in FRONT + BACK:
            if f"{v}/{w}" in D: q = (D[f"{v}/{w}"][:, :6] - mu) / sd; Z[v, w] = q[:, 1] - q[:, 5]
    print("mean lift by 20 ms frame (word starts at 15)")
    for g, W in (("T/D", FRONT), ("K/G", BACK)): print(g, np.round(np.mean([Z[v, w] for v in V for w in W if (v, w) in Z], 0)[8:26], 1))
    # The rule of web/src/engine/index.ts: frames 16-20, own T from the check words tape, tub, tool, deer.
    # The cut before "ee" was lowered after seeing both sets, so for those four words neither set is an independent test.
    S = {k: z[16:21].mean() for k, z in Z.items()}; R = {v: np.median([S[v, w] for w in FRONT[:4]]) for v in V}
    d = np.array([S[v, w] - R[v] for v, w in S if w not in FRONT[:4]]); y = np.array([w in BACK for v, w in S if w not in FRONT[:4]])
    EE = ("key", "tea", "gear", "deer"); W = [w for v, w in S if w not in FRONT[:4]]; CUT = np.array([.7 if w in EE else .9 for w in W]); BAND = np.array([.2 if w in EE else .3 for w in W])
    k = abs(d - CUT) >= BAND; ok = (d > CUT) == y
    print(f"{SET}: {len(V)} voices, {len(d)} words. Always answering {ok.mean():.1%}. With 'not sure' {ok[k].mean():.1%}, answering {k.mean():.0%}. Wrong: K heard as front {(~ok & k & y).sum()} of {y.sum()}, T heard as back {(~ok & k & ~y).sum()} of {(~y).sum()}")
    for w in FRONT + BACK: print(f"{w:6s}", *(f"{S[v, w] - R[v]:5.1f}" for v in V if (v, w) in S))
