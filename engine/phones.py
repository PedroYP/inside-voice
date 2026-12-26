"""Did the person say the word on the screen? A linear layer on the same network names the sound of every 20 ms frame,
and the expected word is compared with its best rivals. In pronunciation training this is called goodness of pronunciation (Witt and Young, 2000, doi 10.1016/S0167-6393(99)00044-8)."""
import re
import numpy as np
P = "sil IY IH EY EH AE AH AA AO OW UH UW ER AY AW OY P B T D K G CH JH F V TH DH S Z SH ZH HH M N NG L R W Y".split(); I = {p: i for i, p in enumerate(P)}
IPA = [("eɪ", "EY"), ("aɪ", "AY"), ("aʊ", "AW"), ("ɔɪ", "OY"), ("oʊ", "OW"), ("əʊ", "OW"), ("tʃ", "CH"), ("dʒ", "JH"), ("ʧ", "CH"), ("ʤ", "JH"), ("ɜː", "ER"), ("iə", "IY AH"), ("eə", "EH AH"), ("ɪə", "IH AH"), ("ʊə", "UH AH"), ("aɪɚ", "AY ER"), ("əl", "AH L"),
       ("i", "IY"), ("ɪ", "IH"), ("ᵻ", "IH"), ("e", "EH"), ("ɛ", "EH"), ("æ", "AE"), ("a", "AE"), ("ʌ", "AH"), ("ə", "AH"), ("ɐ", "AH"), ("ɑ", "AA"), ("ɒ", "AA"), ("ɔ", "AO"), ("o", "AO"), ("ʊ", "UH"), ("u", "UW"), ("ɚ", "ER"), ("ɝ", "ER"), ("ɜ", "ER"),
       ("p", "P"), ("b", "B"), ("t", "T"), ("ɾ", "D"), ("d", "D"), ("k", "K"), ("ɡ", "G"), ("g", "G"), ("f", "F"), ("v", "V"), ("θ", "TH"), ("ð", "DH"), ("s", "S"), ("z", "Z"), ("ʃ", "SH"), ("ʒ", "ZH"), ("h", "HH"), ("m", "M"), ("n", "N"), ("ŋ", "NG"), ("l", "L"), ("ɹ", "R"), ("r", "R"), ("w", "W"), ("j", "Y"), ("ʔ", "T")]
IPA.sort(key=lambda x: -len(x[0]))
def phones(ipa):
    """IPA to a list of (phone, optional). Silence is allowed between words."""
    out = [("sil", True)]
    for word in ipa.split():
        w = re.sub("[ˈˌ̩ː.,!?;:'\"“”—…-]", "", word.replace("ɜː", "ɝ"))
        while w:
            for a, b in IPA:
                if w.startswith(a): out += [(x, False) for x in b.split()]; w = w[len(a):]; break
            else: print("skip", repr(w[0]), hex(ord(w[0]))); w = w[1:]
        out.append(("sil", True))
    return out
def align(L, seq, least=2):
    """Best path of frames L (T, phones) through the sequence. Every phone lasts at least `least` frames, and optional ones can be skipped."""
    T = len(L); st = []  # (phone, position inside the phone, index in seq)
    for k, (p, opt) in enumerate(seq):
        n = 1 if opt else least
        st += [(I[p], j, k, n, opt) for j in range(n)]
    S = len(st); D = np.full((T, S), -1e9); B = np.zeros((T, S), int); first = {}
    for s, x in enumerate(st): first.setdefault(x[2], s)
    last = {x[2]: s for s, x in enumerate(st)}; em = L[:, [x[0] for x in st]]
    prev = []
    for s, (p, j, k, n, opt) in enumerate(st):
        c = [s] if j == n - 1 else []
        if j: c.append(s - 1)
        elif k: c.append(last[k - 1]); (k > 1 and seq[k - 1][1]) and c.append(last[k - 2])
        prev.append(c)
    D[0, 0] = em[0, 0]
    if seq[0][1] and len(seq) > 1: D[0, first[1]] = em[0, first[1]]
    for t in range(1, T):
        for s in range(S):
            if prev[s]: b = prev[s][int(np.argmax([D[t - 1, q] for q in prev[s]]))]; D[t, s] = D[t - 1, b] + em[t, s]; B[t, s] = b
    ends = [S - 1] + ([last[len(seq) - 2]] if seq[-1][1] else []); s = max(ends, key=lambda q: D[-1, q]); total = D[-1, s]; path = [s]
    for t in range(T - 1, 0, -1): s = B[t, s]; path.append(s)
    return total, np.array([st[s][0] for s in path[::-1]])
# ---- The word check, mirrored in web/src/engine/words.ts ----
TONGUE = ["T", "D", "K", "G"]
NEAR = {"IY": "IY IH", "IH": "IH IY", "EY": "EY EH IH", "EH": "EH EY AE", "AE": "AE EH AH AA", "AH": "AH AA AE UH", "AA": "AA AO AH AE", "AO": "AO AA OW AH", "OW": "OW AO UH AH", "UW": "UW UH", "AW": "AW AA AE AH", "AY": "AY", "AHL": "AH AA AO OW UH", "AH*": "AH UH OW IH", "R": "R ER AH", "L": "L OW W UH", "N": "N M NG", "P": "P B T K", "B": "B P V D", "T": "T D K P sil", "D": "D T B sil", "S": "S Z SH TH", "sil": "sil"}
OTHERS = [p for p in P if p not in TONGUE + ["sil"]]
CONS = [p for p in "P B CH JH F V TH DH S Z SH ZH HH M N L R W Y".split()]
SAY = {"key": "IY", "gate": "EY T", "car": "AA R", "coast": "OW S T", "cap": "AE P", "cable": "EY B AH* L", "gown": "AW N", "go": "OW", "tea": "IY", "date": "EY T", "tar": "AA R", "toast": "OW S T", "call": "AO L", "cart": "AA R T", "kale": "EY L", "code": "OW D", "tape": "EY P", "cape": "EY P", "tub": "AH B", "cub": "AH B", "corn": "AO R N", "tool": "UW L", "gear": "IH R", "deer": "IH R", "coat": "OW T", "tote": "OW T", "can": "AE N", "tan": "AE N", "cone": "OW N", "tone": "OW N", "kite": "AY T", "tight": "AY T", "core": "AO R", "tore": "AO R", "cot": "AA T", "tot": "AA T", "goo": "UW", "dew": "UW", "gull": "AHL L", "dull": "AHL L", "toad": "OW D"}
PRIOR, SWITCH = .5, 2.5
def path(E, need=2):
    """E: (T, K) one column per part of the word. Silence may come first and last, and the end of the word may be missing."""
    T, K = E.shape; D = np.full((K, need), -1e9); D[0, :] = E[0, 0]; D[1, 0] = E[0, 1]
    for t in range(1, T):
        N = np.full((K, need), -1e9)
        for k in range(K):
            free = k in (0, K - 1)
            come = D[k - 1, -1] if k else -1e9
            if k == K - 1: come = max(D[j, -1] for j in range(2, K - 1)) if K > 3 else D[k - 1, -1]
            if free: N[k, :] = max(D[k, 0], come) + E[t, k] if k else D[0, 0] + E[t, 0]
            else: N[k, 0] = come + E[t, k]; N[k, 1] = max(D[k, 0], D[k, 1]) + E[t, k]
        D = N
    return max(D[j, -1] for j in range(2, K))
def loop(L):
    d = L[0].copy()
    for t in range(1, len(L)): d = np.maximum(d, d.max() - SWITCH) + L[t]
    return d.max()
VOWELS = "IY IH EY EH AE AH AA AO OW UH UW ER AY AW OY".split()
def hear(logits, prior, word, end):
    """-> (first sound margin, vowel margin, fit per frame, back minus front)."""
    L = logits - logits.max(1, keepdims=True); L = L - np.log(np.exp(L).sum(1, keepdims=True)) - PRIOR * prior; L = L[8:max(end, 26)]
    g = lambda names: L[:, [I[n] for n in names]].max(1); say = SAY[word].split(); rest = [g(NEAR[p].split()) for p in say]; sil = L[:, 0]; t = g(TONGUE)
    H = lambda on, rest=rest: path(np.stack([sil, on] + rest + [sil], 1)); best = H(t); near = NEAR[say[0]].split()
    return best - max(H(L[:, I[c]]) for c in CONS), best - max(H(t, [L[:, I[v]]] + rest[1:]) for v in VOWELS if v not in near), (best - loop(L)) / len(L), H(g(["K", "G"])) - H(g(["T", "D"]))
