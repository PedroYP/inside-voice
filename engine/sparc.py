"""Speech -> tongue. Truncated WavLM-large (9 layers) + SPARC's linear head."""
import os
import numpy as np
import torch
from scipy.signal import butter, filtfilt

CHANNELS = ["TDX", "TDY", "TBX", "TBY", "TTX", "TTY", "LIX", "LIY", "ULX", "ULY", "LLX", "LLY"]
SR, FPS = 16000, 50


class Sparc:
    def __init__(self, path="models/sparc9", threads=4):
        from transformers import WavLMModel
        torch.set_num_threads(threads)
        self.net = WavLMModel.from_pretrained(path, attn_implementation="eager").eval()
        # SPARC reads hidden state 9 as it leaves the layer, before WavLM's final normalisation.
        self.net.encoder.layer_norm = torch.nn.Identity()
        h = np.load(os.path.join(path, "head.npz"))
        self.W, self.b = h["weight"], h["bias"]

    @torch.inference_mode()
    def states(self, y):
        y = np.asarray(y, np.float32)
        y = (y - y.mean()) / (y.std() + 1e-7)
        x = torch.from_numpy(np.pad(y, 160))[None]
        return self.net(x).last_hidden_state[0].numpy()

    def project(self, states):
        return states @ self.W.T + self.b

    @staticmethod
    def lowpass(ema, cut=10):
        b, a = butter(5, cut, fs=FPS, btype="low")
        return filtfilt(b, a, ema, axis=0)

    def __call__(self, y):
        return self.lowpass(self.project(self.states(y)))
