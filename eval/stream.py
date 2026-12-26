"""How far does a live sliding window drift from the offline answer, and what does it cost?"""
import os, sys, time, glob, warnings; warnings.filterwarnings("ignore")
import numpy as np, soundfile as sf
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from engine.sparc import Sparc
net = Sparc(threads=2); ws = sorted(glob.glob("datos/timit/dr*/*.wav"))[::32]
for win in (0.6, 1.0):
    n = int(win * 16000); got = {4: [], 8: [], 12: []}; ref = {4: [], 8: [], 12: []}; t = []
    for w in ws:
        y, _ = sf.read(w); full = net(y); hop = 3200
        for e in range(n, len(y), hop):
            a = time.perf_counter(); q = net(y[e - n:e]); t.append(time.perf_counter() - a)
            for lag in got:
                k = e // 320 - lag
                if 0 <= k < len(full): got[lag].append(q[len(q) - lag]); ref[lag].append(full[k])
    print(f"window {win:.1f} s: {1000*np.median(t):.0f} ms on 2 threads;", "tongue correlation with offline at lag", {f"{l*20} ms": round(float(np.mean([np.corrcoef(np.array(got[l])[:, j], np.array(ref[l])[:, j])[0, 1] for j in range(6)])), 3) for l in got})
