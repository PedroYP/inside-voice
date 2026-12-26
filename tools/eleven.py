"""Guide voice from ElevenLabs. The key is read from a file outside this repository and is never printed or shipped."""
import json, re, sys, urllib.request
KEY = next(m.group(1) for l in open("D:/Workspace/.env", encoding="utf-8") if (m := re.match(r"\s*(?:export\s+)?[A-Z_0-9]*ELEVEN[A-Z_0-9]*\s*=\s*[\"']?([^\"'\s#]+)", l, re.I)))
def call(path, body=None, raw=False):
    r = urllib.request.Request("https://api.elevenlabs.io/v1/" + path, data=json.dumps(body).encode() if body else None, headers={"xi-api-key": KEY, "Content-Type": "application/json"})
    b = urllib.request.urlopen(r, timeout=60).read(); return b if raw else json.loads(b)
if __name__ == "__main__":
    try: s = call("user/subscription"); print({k: s.get(k) for k in ("tier", "character_count", "character_limit", "status")})
    except Exception as e: print("subscription:", e)
    try:
        for v in call("voices")["voices"][:40]: print(v["voice_id"], v["name"], v.get("category"), {k: v["labels"].get(k) for k in ("accent", "age", "gender", "use_case", "descriptive", "description")})
    except Exception as e: print("voices:", e)
