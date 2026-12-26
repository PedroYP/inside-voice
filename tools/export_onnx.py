"""Export speech -> 12 articulator channels as one ONNX graph with a fixed 1 s window.

in : audio (1, 16320)  one second at 16 kHz, zero mean / unit variance, 160 zeros on each side
out: ema   (1, 50, 12) TD, TB, TT, LI, UL, LL as x,y pairs, 50 frames per second, not yet low-passed
"""
import os, sys, time
import numpy as np, torch
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from engine.sparc import Sparc


class Live(torch.nn.Module):
    def __init__(self, s):
        super().__init__()
        self.net, self.head = s.net, torch.nn.Linear(1024, 12)
        self.head.weight.data, self.head.bias.data = torch.from_numpy(s.W), torch.from_numpy(s.b)

    def forward(self, audio):
        return self.head(self.net(audio).last_hidden_state)


out = "models/onnx"; os.makedirs(out, exist_ok=True); t = time.time()
s = Sparc(); m = Live(s).eval()
for p in m.modules():  # fold weight_norm so the graph holds one plain kernel
    if hasattr(p, "parametrizations") and "weight" in p.parametrizations:
        torch.nn.utils.parametrize.remove_parametrizations(p, "weight")
x = torch.randn(1, 16320)
with torch.inference_mode(): ref = m(x).numpy()
prog = torch.onnx.export(m, (x,), input_names=["audio"], output_names=["ema"], dynamo=True, opset_version=21)
prog.save(f"{out}/fp32.onnx", external_data=True)
np.savez("datos/export_ref.npz", x=x.numpy(), ref=ref); print("exported", ref.shape, f"{time.time()-t:.0f} s")
