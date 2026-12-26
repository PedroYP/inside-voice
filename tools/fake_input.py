"""Builds a fake microphone (synthetic voice saying the whole session) and a fake camera (picture of the 3D head) for browser tests."""
import subprocess, sys
import numpy as np, soundfile as sf
from PIL import Image
voice, order = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else "p0 p1 p2 tape cape tub cub corn tool gear deer tea key gate car coast").split()
gap = float(sys.argv[3]) if len(sys.argv) > 3 else 1.7
out, marks = [np.zeros(16000 * 1)], []
for n in order:
    y, sr = sf.read(f"datos/eleven/{voice}/{n}.wav"); k = np.flatnonzero(abs(y) > .01); y = y[max(0, k[0] - 800):k[-1] + 1600]
    marks.append((n, round(sum(map(len, out)) / 16000, 2))); out += [y, np.zeros(int(16000 * (.35 if n[0] == "p" and n != "p2" else gap)))]
y = np.concatenate(out); y = y + np.random.default_rng(1).normal(0, 1e-3, len(y)); sf.write("datos/fake_mic.wav", np.clip(y, -1, 1), 16000, subtype="PCM_16"); print(len(y) / 16000, "s", marks)
