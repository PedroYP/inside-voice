"""Product conditions: 4-bit model, sliding 1 s window read 160 ms behind real time, ~9 s of calibration speech.
Can the drawn tongue (3 points, 6 numbers) tell the practice pairs apart on people it never saw?
usage: live_pairs.py run <shard> <n_shards>   then   live_pairs.py score"""
import glob, os, sys
import numpy as np, soundfile as sf
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from scipy.signal import butter, filtfilt
B, A = butter(5, 10, fs=50); LAG = 8; HERE = "datos/live_%s.npz"
FAM = {**{p: "K" for p in ["k", "g"]}, **{p: "T" for p in ["t", "d"]}, "s": "S", "sh": "SH"}
if sys.argv[1] == "run":
    import onnxruntime as ort
    o = ort.SessionOptions(); o.intra_op_num_threads = 2; net = ort.InferenceSession("models/onnx/q4.onnx", o)
    def live(y, t):
        e = int(t) + LAG * 320; w = np.concatenate([np.zeros(16000), y, np.zeros(16000)])[e:e + 16000]
        w = (w - w.mean()) / (w.std() + 1e-7); return filtfilt(B, A, net.run(None, {"audio": np.pad(w, 160).astype(np.float32)[None]})[0][0], axis=0)
    shard, n = int(sys.argv[2]), int(sys.argv[3]); rng = np.random.default_rng(0); ev = []
    for d in sorted(glob.glob("datos/timit/dr*/*/") or glob.glob("datos/timit/dr*/")):
        ws = sorted(glob.glob(d + "*.wav")); cal, test, spk = ws[:3], ws[3:], os.path.basename(os.path.normpath(d)); L = {}
        for w in test:
            for l in open(w[:-4] + ".phn"):
                a, b, p = l.split()
                if p in FAM: L.setdefault(FAM[p], []).append((w, (int(a) + int(b)) / 2))
        ev += [(spk, None, w, t) for w in cal for t in range(12000, len(sf.read(w)[0]), 14000)]
        ev += [(spk, f, *L[f][i]) for f in L for i in rng.permutation(len(L[f]))[:7]]
    out = []
    for s, f, w, t in ev[shard::n]:
        q = live(sf.read(w)[0], t); out.append((s, f or "cal", q[8:42] if f is None else np.repeat(q[-LAG][None], 34, 0)))
    np.savez(HERE % shard, s=[r[0] for r in out], f=[r[1] for r in out], e=np.stack([r[2] for r in out]))
else:
    from sklearn.discriminant_analysis import LinearDiscriminantAnalysis as LDA
    from sklearn.model_selection import GroupKFold, cross_val_predict
    from sklearn.metrics import confusion_matrix, balanced_accuracy_score
    D = [np.load(p) for p in glob.glob(HERE % "[0-9]")]; s, f, e = (np.concatenate([d[k] for d in D]) for k in "sfe"); X = np.zeros((len(s), 6))
    for u in set(s): c = e[(s == u) & (f == "cal")].reshape(-1, 12)[:, :6]; m = s == u; X[m] = (e[m][:, 0, :6] - c.mean(0)) / c.std(0)
    for cl in (["T", "K"], ["S", "SH"]):
        m = np.isin(f, cl); p = cross_val_predict(LDA(priors=[.5, .5]), X[m], f[m], groups=s[m], cv=GroupKFold(len(set(s[m])))); cm = confusion_matrix(f[m], p, labels=cl)
        per = [np.mean(p[s[m] == u] == f[m][s[m] == u]) for u in sorted(set(s[m]))]
        print(f"{cl[0]} vs {cl[1]}: balanced accuracy {balanced_accuracy_score(f[m], p):.3f}  n={m.sum()}  speakers={len(per)} (worst {min(per):.2f})  {cm.tolist()}")
