"""One linear layer from the network's own state to 40 sounds. Labels come from the text that the synthetic voices were asked to say; the timing is learned by aligning and refitting."""
import glob, os, sys, time
import numpy as np, torch
sys.path.insert(0, "."); from engine.phones import P, I, phones, align
torch.manual_seed(0); torch.set_num_threads(4); t0 = time.time(); X = {}
for p in glob.glob("datos/phone_states_[0-9].npz"): z = np.load(p); X.update({k: z[k].astype(np.float32) for k in z.files})
K = sorted(X); S = {k: phones(open(f"datos/phones/{k}.txt", encoding="utf-8").read()) for k in K}; N = {k: len(X[k]) for k in K}
import soundfile as sf
mu = np.concatenate([X[k] for k in K]).mean(0); sd = np.concatenate([X[k] for k in K]).std(0) + 1e-3
for k in K: X[k] = (X[k] - mu) / sd
# Start: spread each utterance's sounds evenly over its loud frames, word by word when there are pauses.
Y = {}
for k in K:
    y, sr = sf.read(f"datos/phones/{k}.wav"); h = sr // 50; r = np.sqrt((y[:len(y) // h * h].reshape(-1, h) ** 2).mean(1)); r = np.r_[np.zeros(10), r, np.zeros(N[k])][:N[k]]; on = r > r.max() * .03
    lab = np.zeros(N[k], int); q = [I[p] for p, o in S[k] if not o]; ix = np.flatnonzero(on); lab[ix] = [q[min(len(q) - 1, i * len(q) // len(ix))] for i in range(len(ix))]; Y[k] = lab
val = [k for i, k in enumerate(K) if k[:-2] in sorted({x[:-2] for x in K})[::6]]; tr = [k for k in K if k not in val]
A = torch.from_numpy(np.concatenate([X[k] for k in tr])); prior = None
def fit(Y, steps, wd):
    y = torch.from_numpy(np.concatenate([Y[k] for k in tr])); W = torch.zeros(1024, len(P), requires_grad=True); b = torch.zeros(len(P), requires_grad=True); o = torch.optim.Adam([W, b], 3e-3)
    for i in range(steps):
        j = torch.randint(0, len(A), (1024,)); x = torch.nn.functional.dropout(A[j], .3); l = torch.nn.functional.cross_entropy(x @ W + b, y[j], label_smoothing=.05) + wd * (W ** 2).sum(); o.zero_grad(); l.backward(); o.step()
    return W.detach().numpy(), b.detach().numpy()
def logp(x, W, b, scale=1.0): z = x @ W + b; z -= z.max(1, keepdims=True); return (z - np.log(np.exp(z).sum(1, keepdims=True))) * scale
for it in range(8):
    W, b = fit(Y, 250 if it < 7 else 900, 1e-4); c = 0; n = 0
    pr = np.bincount(np.concatenate([Y[k] for k in tr]), minlength=len(P)) + 5.; pr = np.log(pr / pr.sum())
    for k in K:
        new = align(logp(X[k], W, b) - .5 * pr, S[k])[1]; c += (new != Y[k]).sum(); n += len(new); Y[k] = new
    va = np.concatenate([logp(X[k], W, b).argmax(1) for k in val]); vy = np.concatenate([Y[k] for k in val]); print(it, f"moved {c / n:.1%}  held-out voices: frame accuracy {(va == vy).mean():.1%}, speech only {(va == vy)[vy > 0].mean():.1%}  {time.time() - t0:.0f} s", flush=True)
np.savez("models/phones.npz", W=(W / sd[:, None]).astype(np.float32), b=(b - (mu / sd) @ W).astype(np.float32), prior=pr.astype(np.float32), names=np.array(P)); np.savez("datos/phone_labels.npz", **{k: Y[k] for k in K})
