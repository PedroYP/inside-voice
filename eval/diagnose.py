"""Post-hoc look at the gate: is the information in the full tongue shape, or missing?
Every classifier is tested on speakers it never saw (leave-one-speaker-out)."""
import os, sys, warnings; warnings.filterwarnings("ignore")
import numpy as np
from sklearn.metrics import roc_auc_score, balanced_accuracy_score, confusion_matrix
from sklearn.discriminant_analysis import LinearDiscriminantAnalysis as LDA
from sklearn.linear_model import LogisticRegression
from sklearn.decomposition import PCA
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
from sklearn.model_selection import GroupKFold, cross_val_predict
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from engine.sparc import Sparc, CHANNELS as C
h = np.load("models/sparc9/head.npz"); W, b = h["weight"], h["bias"]
Z = np.load("datos/states.npz"); emas, sts, P, S = [], [], [], []
bys = {}
for k in Z.files:
    s = Z[k].astype(np.float32); bys.setdefault(k.split("/")[1], []).append((k, s, Sparc.lowpass(s @ W.T + b)))
for spk, L in bys.items():
    al = np.concatenate([e for *_, e in L]); mu, sd = al.mean(0), al.std(0)
    for k, s, e in L:
        for l in open("datos/timit/" + k[:-4] + ".phn"):
            i, f, ph = l.split(); n = int((int(i) + int(f)) / 2 / 16000 * 50)
            if n < len(e): emas.append((e[n] - mu) / sd); sts.append(s[n]); P.append(ph); S.append(spk)
E, H, P, S = np.stack(emas), np.stack(sts), np.array(P), np.array(S)
con = {"K/G vs T/D (closure)": (["kcl", "gcl"], ["tcl", "dcl"]), "K/G vs T/D (burst)": (["k", "g"], ["t", "d"]), "S vs SH": (["s"], ["sh"]), "IY vs AA": (["iy"], ["aa"])}
print("AUC per channel, normalised per speaker"); print(" " * 22, *[f"{c:>5s}" for c in C])
for n, (u, d) in con.items():
    m = np.isin(P, u + d); y = np.isin(P[m], u)
    print(f"{n:22s}", *[f"{roc_auc_score(y, E[m, j]):5.2f}" for j in range(12)])
def loso(X, y, g, clf): return cross_val_predict(clf, X, y, groups=g, cv=GroupKFold(16))
print("\nunseen speakers, balanced accuracy:  tongue(6ch)  all(12ch)  WavLM states")
fam = {**{p: "K" for p in ["kcl", "gcl", "k", "g"]}, **{p: "T" for p in ["tcl", "dcl", "t", "d"]}, "s": "S", "z": "S", "sh": "SH", "zh": "SH"}
sets = {"T vs K": ["T", "K"], "S vs SH": ["S", "SH"], "S / SH / T / K": ["S", "SH", "T", "K"]}
F = np.array([fam.get(p, "-") for p in P])
big = lambda: make_pipeline(StandardScaler(), PCA(48, svd_solver="randomized", random_state=0), LogisticRegression(C=.1, class_weight="balanced", max_iter=300))
for n, cl in sets.items():
    m = np.isin(F, cl); r = [loso(E[m][:, :6], F[m], S[m], LDA(priors=[1/len(cl)]*len(cl))), loso(E[m], F[m], S[m], LDA(priors=[1/len(cl)]*len(cl))), loso(H[m], F[m], S[m], big())]
    print(f"{n:16s} n={m.sum():5d}               ", *[f"{balanced_accuracy_score(F[m], q):.3f}      " for q in r])
print("4-way confusion, tongue 6ch (rows = truth)", cl); print(confusion_matrix(F[m], r[0], labels=cl)); print("4-way confusion, WavLM states"); print(confusion_matrix(F[m], r[2], labels=cl))
print("\nmean position (speaker z-units)"); print("      ", *[f"{c:>5s}" for c in C[:6]])
for p in ["kcl", "tcl", "s", "sh", "iy", "aa", "uw", "l", "r"]: print(f"{p:6s}", *[f"{v:5.2f}" for v in E[P == p][:, :6].mean(0)])
