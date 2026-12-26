"""Synthetic English voices saying our own words: a way to test single words without recording anybody.
Kokoro-82M (Apache-2.0). usage: synth_voices.py <shard> <n_shards>"""
import os, sys
import soundfile as sf
from kokoro_onnx import Kokoro
C = "D:/Workspace/Hackathons/.cache-iv/kokoro/"
VOICES = "af_heart af_bella af_nicole af_sarah am_adam am_michael am_puck bf_emma bm_george am_fenrir".split()
WORDS = "tape cape tub cub corn tool gear deer key tea gate date car tar coast toast".split()
PHRASES = ["We see a red moon above the sea.", "My father has a blue boat.", "Five happy elephants run to the tree."]
k = Kokoro(C + "model.onnx", C + "voices.bin"); shard, n = int(sys.argv[1]), int(sys.argv[2])
for v in VOICES[shard::n]:
    d = f"datos/synth/{v}/"; os.makedirs(d, exist_ok=True)
    for name, text in [(w, w.capitalize() + ".") for w in WORDS] + [(f"p{i}", p) for i, p in enumerate(PHRASES)]:
        if os.path.exists(d + name + ".wav"): continue
        y, sr = k.create(text, voice=v, speed=0.9, lang="en-gb" if v[0] == "b" else "en-us"); sf.write(d + name + ".wav", y, sr)
    print(v, flush=True)
