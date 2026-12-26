"""Size, speed and agreement of each ONNX build with the PyTorch reference, on real speech windows."""
import glob, os, sys, time
import numpy as np, soundfile as sf, onnxruntime as ort
def win(y): y = (y - y.mean()) / (y.std() + 1e-7); return np.pad(y, 160).astype(np.float32)[None]
W = [win(y[8000:24000]) for y in (sf.read(w)[0] for w in sorted(glob.glob("datos/timit/dr*/*.wav"))[::6]) if len(y) >= 24000]
r = np.load("datos/export_ref.npz"); out = {}
for n in ("fp32", "q8", "q4"):
    p = f"models/onnx/{n}.onnx"; o = ort.SessionOptions(); o.intra_op_num_threads = 4; s = ort.InferenceSession(p, o); s.run(None, {"audio": W[0]}); t = []; E = []
    for x in W: a = time.perf_counter(); E.append(s.run(None, {"audio": x})[0][0]); t.append(time.perf_counter() - a)
    out[n] = np.concatenate(E); mb = os.path.getsize(p) / 1e6 + (os.path.getsize(p + ".data") / 1e6 if os.path.exists(p + ".data") else 0)
    c = [np.corrcoef(out[n][:, j], out["fp32"][:, j])[0, 1] for j in range(12)]
    extra = f"max diff vs torch {np.abs(s.run(None, {'audio': r['x']})[0] - r['ref']).max():.1e}" if n == "fp32" else f"corr with fp32: mean {np.mean(c):.4f} worst {min(c):.4f}"
    print(f"{n:5s} {mb:6.1f} MB  {1000*np.median(t):4.0f} ms per 1 s window  {extra}", flush=True)
