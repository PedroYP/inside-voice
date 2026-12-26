"""Speaks the guide's lines and the words. Run once; the mp3 files are part of the site."""
import json, os, sys, concurrent.futures as cf
sys.path.insert(0, "tools")
import urllib.error
from eleven import call
VOICE = os.environ.get("VOICE", "cgSgspJ2msm6clMCkdW9")
OUT = "web/public/voice/"
LINES = json.load(open("web/src/story/lines.json", encoding="utf-8"))
def one(kv):
    k, text = kv; p = OUT + k + ".mp3"
    if os.path.exists(p): return k, "kept"
    s = {"stability": .55, "similarity_boost": .8, "style": .25, "speed": .9 if k.startswith("w_") else .97}
    try: open(p, "wb").write(call(f"text-to-speech/{VOICE}?output_format=mp3_44100_64", {"text": text, "model_id": "eleven_multilingual_v2", "voice_settings": s}, raw=True)); return k, "ok"
    except urllib.error.HTTPError as e: return k, e.read()[:200]
if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    print(sum(map(len, LINES.values())), "characters")
    with cf.ThreadPoolExecutor(3) as ex: [print(*r) for r in ex.map(one, LINES.items()) if r[1] != "kept"]
