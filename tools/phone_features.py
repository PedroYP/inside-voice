"""Layer-9 states of the shipped 4-bit network for the synthetic voices, one second at a time as in the product. Half of the seconds go through a poor microphone first.
usage: phone_features.py <shard> <n>"""
import glob, os, sys
import numpy as np, onnx, onnxruntime as ort, soundfile as sf
from scipy.signal import butter, lfilter, resample_poly
SR = 16000; H = "datos/q4_states.onnx"
def net():
    if not os.path.exists(H):
        m = onnx.load("models/onnx/q4.onnx"); m.graph.output.append(onnx.helper.make_tensor_value_info("add_29", 1, [1, 50, 1024])); onnx.save(m, H + f".{os.getpid()}"); os.replace(H + f".{os.getpid()}", H)
    o = ort.SessionOptions(); o.intra_op_num_threads = 2; return ort.InferenceSession(H, o)
def load(p): y, sr = sf.read(p); y = y if y.ndim == 1 else y.mean(1); return resample_poly(y, SR // 100, sr // 100).astype(np.float32)
def norm(w): w = np.pad(w, (0, max(0, SR - len(w))))[:SR]; w = (w - w.mean()) / (w.std() + 1e-7); return np.pad(w, 160).astype(np.float32)[None]
def poor(w, g):
    """A phone across a room: narrower band, noise, a little echo."""
    b, a = butter(2, [g.uniform(80, 300), g.uniform(3200, 7500)], "band", fs=SR); w = lfilter(b, a, w)
    d = int(g.uniform(.005, .04) * SR); w[d:] += g.uniform(0, .35) * w[:-d]; n = np.cumsum(g.normal(size=len(w))) if g.random() < .3 else g.normal(size=len(w)); n = lfilter([1, -.97], [1], n) if g.random() < .5 else n - n.mean()
    return w + n / (n.std() + 1e-9) * w.std() * 10 ** (-g.uniform(8, 28) / 20)
if __name__ == "__main__":
    s = net(); g = np.random.default_rng(int(sys.argv[1])); out = {}
    for p in sorted(glob.glob("datos/phones/*.wav"))[int(sys.argv[1])::int(sys.argv[2])]:
        y = np.r_[np.zeros(SR // 5, np.float32), load(p)]; y = y + g.normal(0, 3e-4, len(y)); F = []
        for a in range(0, len(y), SR):
            w = y[a:a + SR].copy()
            if len(w) < SR: w = np.pad(w, (0, SR - len(w))) + g.normal(0, 3e-4, SR)
            F.append(s.run(["add_29"], {"audio": norm(poor(w, g) if g.random() < .5 else w)})[0][0])
        out[os.path.basename(p)[:-4]] = np.concatenate(F).astype(np.float16)
    np.savez(f"datos/phone_states_{sys.argv[1]}.npz", **out); print(len(out), sum(map(len, out.values())) / 50, "s")
