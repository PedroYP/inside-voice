"""Does the shipped rule hold for children? UltraSuite UXTD: 58 typically developing children, 5 to 12 years old, real recordings, CC BY-NC 4.0.
Evaluation only: the audio is never redistributed and nothing we ship is trained or tuned on it.
Fixed before the first run: same network, same loudness-based word start, same frames 16-20, same cuts as web/src/engine/index.ts.
Differences from the product: fewer own-T words per child (all but the one under test, at least 3), calibration on word lists without K, G or NG instead of our three sentences.
usage: children.py list   |   children.py run <shard> <n>   |   children.py score"""
import collections, glob, os, re, sys
sys.path.insert(0, "eval")
import numpy as np, soundfile as sf
D = "datos/ultrasuite/"; SR = 16000
FRONT = "TAP TEA TOE DUCK TEETH TIGER TOMATO TOOTHBRUSH".split(); BACK = "CAP GAP KITCHEN".split(); EE = ("TEA", "TEETH")
VELAR = re.compile(r"K|G|C(?!H|E|I)|Q|X")
def labels():
    U = collections.defaultdict(list)
    for p in sorted(glob.glob(D + "l/word/lab/*.lab")):
        for l in open(p):
            a = l.split()
            if len(a) > 2: U[os.path.basename(p)[:-4]].append((int(a[0]) / 1e7, int(a[1]) / 1e7, a[2].upper()))
    return U
def pick():
    """Utterances with a word under test, and for each child about 9 s of words without K, G or NG to calibrate."""
    U = labels(); T = {u: w for u, w in U.items() if any(x[2] in FRONT + BACK for x in w)}; C = collections.defaultdict(list)
    for u, w in U.items():
        s = u[:3]
        if any(VELAR.search(x[2]) for x in w) or sum(b - a for a, b, _ in C[s] and [y for v in C[s] for y in U[v]] or []) > 9: continue
        C[s].append(u)
    return U, T, C
if __name__ == "__main__" and sys.argv[1] == "list":
    U, T, C = pick(); need = sorted(set(T) | {u for c in C.values() for u in c}); print(len(T), "utterances under test,", len(need), "in all")
    open(D + "need.txt", "w", newline="\n").write("\n".join(f"{u[:3]}/{u[4:]}.wav" for u in need) + "\n")
elif __name__ == "__main__" and sys.argv[1] == "run":
    from single_words import onset, rms, HOP
    from scipy.signal import butter, filtfilt, resample_poly
    import onnxruntime as ort
    B, A = butter(5, 10, fs=50); o = ort.SessionOptions(); o.intra_op_num_threads = 2; net = ort.InferenceSession("models/onnx/q4.onnx", o); U, T, C = pick(); out = {}
    def ema(w):
        w = np.pad(w, (0, max(0, SR - len(w))))[:SR]; w = (w - w.mean()) / (w.std() + 1e-7)
        return filtfilt(B, A, net.run(None, {"audio": np.pad(w, 160).astype(np.float32)[None]})[0][0], axis=0)
    def wav(u):
        y, sr = sf.read(f"{D}uxtd/core/{u[:3]}/{u[4:]}.wav"); y = y if y.ndim == 1 else y[:, 0]; return resample_poly(y, 320, 441) if sr == 22050 else resample_poly(y, SR // 50, sr // 50)
    for s in sorted({u[:3] for u in T})[int(sys.argv[2])::int(sys.argv[3])]:
        cal = []
        for u in C[s]:
            y = wav(u)
            for a, b, _ in U[u]:
                w = y[int(max(0, (a + b) / 2 - .5) * SR):][:SR]
                if len(w) < SR // 2: continue
                e = ema(w); r = rms(np.pad(w, (0, SR - len(w)))); L = r[::2][:50]; cal.append(e[:len(L)][L > max(np.percentile(r, 10) * 3, r.max() * .08)])
        if not cal: print("no calibration", s); continue
        out[s + "/cal"] = np.concatenate(cal)
        for u in [u for u in T if u[:3] == s]:
            y = wav(u); W = U[u]
            for i, (a, b, w) in enumerate(W):
                if w not in FRONT + BACK: continue
                lo = max(a - .25, W[i - 1][1] if i else 0); cut = y[int(lo * SR):int((b + .1) * SR)]
                p = np.r_[np.zeros(SR // 2), cut, np.zeros(SR)].astype(np.float32); p[:SR // 2] = np.random.default_rng(0).normal(0, 3e-4, SR // 2)
                t = SR // 2 + onset(cut.astype(np.float32)); out[f"{s}/{w}/{u[4:]}-{i}"] = ema(p[t - 4800:t + 11200])
    np.savez(f"datos/children_{sys.argv[2]}.npz", **out); print(len(out))
elif __name__ == "__main__":
    X = {}; [X.update(np.load(p)) for p in glob.glob("datos/children_[0-9].npz")]; S = sorted({k[:3] for k in X}); R = []
    ages = {l.split()[1]: float(l.split()[5]) for l in open(D + "doc/speakers") if l.startswith("UXTD")}
    for s in S:
        c = X[s + "/cal"][:, :6]; mu, sd = c.mean(0), c.std(0); L = {k: (((X[k][:, 1] - mu[1]) / sd[1]) - ((X[k][:, 5] - mu[5]) / sd[5]))[16:21].mean() for k in X if k[:3] == s and "/cal" not in k}
        f = [k for k in L if k.split("/")[1] in FRONT]
        for k in L:
            own = [L[j] for j in f if j != k]; w = k.split("/")[1]
            if len(own) >= 3: R.append((s, w, L[k] - np.median(own), w in BACK, .7 if w in EE else .9, .2 if w in EE else .3))
    d = np.array([r[2] for r in R]); y = np.array([r[3] for r in R]); cut = np.array([r[4] for r in R]); band = np.array([r[5] for r in R]); ok = (d > cut) == y; k = abs(d - cut) >= band; who = np.array([r[0] for r in R]); old = np.array([ages[r[0]] for r in R]); w = np.array([r[1] for r in R])
    def line(n, m): print(f"{n:22s} {len(set(who[m])):3d} children {m.sum():4d} words | always {ok[m].mean():.1%} | with 'not sure' {ok[m & k].mean():.1%} answering {k[m].mean():.0%} | K/G {ok[m & k & y].mean() if (m & k & y).any() else 0:.1%}  T/D {ok[m & k & ~y].mean() if (m & k & ~y).any() else 0:.1%}") if m.any() else None
    A = np.ones(len(R), bool); line("all", A); line("5 to 7 years", old < 8); line("8 to 12 years", old >= 8)
    for x in FRONT + BACK: line(x, w == x)
    from sklearn.metrics import roc_auc_score; print("AUC", round(roc_auc_score(y, d), 3), "| mean d: K/G", d[y].mean().round(2), "T/D", d[~y].mean().round(2)); np.savez("datos/children_scores.npz", d=d, y=y, who=who, w=w, old=old)
    # Post hoc: the other children said only tap, cap and gap. Compared with their own other "tap"s, one to three of them.
    P = []
    for s in S:
        if s in who: continue
        c = X[s + "/cal"][:, :6]; mu, sd = c.mean(0), c.std(0); L = {k: (((X[k][:, 1] - mu[1]) / sd[1]) - ((X[k][:, 5] - mu[5]) / sd[5]))[16:21].mean() for k in X if k[:3] == s and "/cal" not in k}
        for k in L:
            own = [L[j] for j in L if j != k and j.split("/")[1] in FRONT]
            if own: P.append((s, k.split("/")[1], L[k] - np.median(own), ages[s]))
    d = np.array([r[2] for r in P]); y = np.array([r[1] in BACK for r in P]); cut, band = .9, .3; ok = (d > cut) == y; k = abs(d - cut) >= band; who = np.array([r[0] for r in P]); old = np.array([r[3] for r in P]); w = np.array([r[1] for r in P])
    print("\nminimal pairs, post hoc"); line("tap / cap / gap", y | ~y); [line(x, w == x) for x in sorted(set(w))]; line("5 to 7 years", old < 8); line("8 to 12 years", old >= 8); print("ages", old.min(), old.max(), "AUC", round(roc_auc_score(y, d), 3))
