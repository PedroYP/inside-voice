"""Cut WavLM-large down to the 9 layers SPARC reads, and unpack SPARC's linear head.

SPARC (Berkeley Speech Group, MIT) maps hidden state 9 of WavLM-large to 12 articulator
channels with one linear layer. Layers 10-24 never influence the output, so we drop them:
same numbers, ~40 % of the size.

usage: python tools/prepare_weights.py <dir with wavlm-large.bin, config.json, linear.pkl> <out dir>
"""
import io, json, os, pickle, re, sys
import numpy as np
import torch
from safetensors.torch import save_file

N_LAYERS = 9


class LinearOnly(pickle.Unpickler):
    """Only lets through what a pickled sklearn LinearRegression needs. Nothing else can run."""
    def find_class(self, module, name):
        if (module, name) == ("sklearn.linear_model._base", "LinearRegression"):
            return type("LinearRegression", (), {})
        if module in ("numpy.core.multiarray", "numpy._core.multiarray") and name in ("_reconstruct", "scalar"):
            import numpy._core.multiarray as m
            return getattr(m, name)
        if module == "numpy" and name in ("ndarray", "dtype"):
            return getattr(np, name)
        raise pickle.UnpicklingError(f"blocked: {module}.{name}")


def main(src, out):
    os.makedirs(out, exist_ok=True)
    head = LinearOnly(io.BytesIO(open(os.path.join(src, "linear.pkl"), "rb").read())).load()
    np.savez(os.path.join(out, "head.npz"), weight=head.coef_.astype(np.float32), bias=head.intercept_.astype(np.float32))
    print("head", head.coef_.shape, head.intercept_.shape)

    path = os.path.join(src, "wavlm-large.bin")
    try:
        sd = torch.load(path, map_location="cpu", weights_only=True, mmap=True)
    except RuntimeError as e:  # pre-zip checkpoints cannot be memory-mapped
        print("no mmap:", str(e)[:80])
        sd = torch.load(path, map_location="cpu", weights_only=True)
    keep = {}
    for k in list(sd):
        m = re.search(r"encoder\.layers\.(\d+)\.", k)
        if not m or int(m.group(1)) < N_LAYERS:
            keep[k] = sd[k].contiguous().clone()
        del sd[k]
    print(len(keep), "tensors,", round(sum(v.numel() for v in keep.values()) / 1e6, 1), "M parameters")
    save_file(keep, os.path.join(out, "model.safetensors"), metadata={"format": "pt"})
    cfg = json.load(open(os.path.join(src, "config.json")))
    cfg.update(num_hidden_layers=N_LAYERS, layerdrop=0.0, apply_spec_augment=False)
    json.dump(cfg, open(os.path.join(out, "config.json"), "w"), indent=1)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
