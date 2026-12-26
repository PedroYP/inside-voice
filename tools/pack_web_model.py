"""Cuts the 4-bit network into parts small enough for any static host."""
import hashlib, json
SRC, OUT, PART = "models/onnx/web.onnx", "web/public/model/", 20 * 1024 * 1024
b = open(SRC, "rb").read(); v = hashlib.sha256(b).hexdigest()[:10]; names = []
for i in range(0, len(b), PART):
    n = f"{v}.{i // PART}.bin"; open(OUT + n, "wb").write(b[i:i + PART]); names.append(n)
json.dump({"version": v, "bytes": len(b), "parts": names}, open(OUT + "manifest.json", "w"))
print(names, len(b))
