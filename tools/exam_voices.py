"""Synthetic voices that only test the rule. Local only.
usage: exam_voices.py         twelve voices, after the rule was fixed on the first set
       exam_voices.py final   nine voices nobody had listened to when the last cut was changed"""
import os, sys, concurrent.futures as cf
sys.path.insert(0, "tools")
import numpy as np, soundfile as sf
from eleven import call
V = {"sarah": "EXAVITQu4vr4xnSDxMaL", "laura": "FGY2WhTYpPnrIDTdsKH5", "liam": "TX3LPaxmHKxFdv7VOQHJ", "matilda": "XrExE9yKIg1WjnnlVkGX", "will": "bIHbv24MWmeRgasZH58o", "jessica": "cgSgspJ2msm6clMCkdW9",
     "eric": "cjVigY5qzO86Huf0OWal", "bella": "hpp4J3VqNfWAUOO0d1Us", "chris": "iP95p4xoKVk53GoZ742B", "river": "SAz9YHcvj6GT2YYXdXww", "brian": "nPczCjzI2devNBz1zQrb", "callum": "N2lVS1w4EtoT3dr4eOWO"}
FINAL = len(sys.argv) > 1 and sys.argv[1] == "final"; SET = "final" if FINAL else "eleven"
if FINAL: V = {"roger": "CwhRBWXzGAHq8TQ4Fs17", "charlie": "IKne3meq5aSn9XLyUdCD", "george": "JBFqnCBsd6RMkjVDRZzb", "harry": "SOYHLrjzK2X1ezoPC6cr", "alice": "Xb7hH8MSUJpSbSDYk0k2", "daniel": "onwK4e9ZLuTAKqWW03F9", "lily": "pFZP5JQG7iQjIQuC4Bku", "adam": "pNInz6obpgDQGcFmaJgB", "bill": "pqHfZKP75CvOlQylNhV4"}
W = "tape tub tool deer tea date tar toast cape cub corn gear key gate car coast".split()
if os.environ.get("WORDS"): W = os.environ["WORDS"].split()  # words added to the library later
P = ["We see a red moon above the sea.", "My father has a blue boat.", "Five happy elephants run to the tree."]
def one(j):
    v, n, t = j; p = f"datos/{SET}/{v}/{n}.wav"
    if os.path.exists(p): return 0
    try: b = call(f"text-to-speech/{V[v]}?output_format=pcm_16000", {"text": t, "model_id": "eleven_multilingual_v2", "voice_settings": {"stability": .6, "similarity_boost": .8, "speed": .9}}, raw=True)
    except Exception as e: print(v, n, e); return 1
    os.makedirs(os.path.dirname(p), exist_ok=True); sf.write(p, np.frombuffer(b, "<i2"), 16000); return 0
J = [(v, w, w.capitalize() + ".") for v in V for w in W] + [(v, f"p{i}", t) for v in V for i, t in enumerate(P)]
with cf.ThreadPoolExecutor(3) as ex: print("failed", sum(ex.map(one, J)), "of", len(J))
