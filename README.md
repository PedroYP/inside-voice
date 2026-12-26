# Inside Voice

**You can't fix what you can't see.** Say a word. Your cheek turns to glass over your own face, and you watch in slow motion where your tongue touched, worked out from your voice alone, and where it should have touched.

Built for children who say *tea* when they mean *key*. Say *tea*, and you get tea: the door stays locked. Say *key*, and it opens.

> Estimated from sound. Not a medical device. Not yet tried with children in person.

## The problem

K and G are made at the back of the mouth, where nobody can see them. A child who says T for K hears "no, *key*" again and again, but nobody can point at the place that has to move. For a child with hearing loss, listening harder is not an answer.

Clinics can show the tongue with ultrasound, and studies with children who swap these sounds found that seeing it helps ([Cleland and others, 2019](https://doi.org/10.1044/2018_JSLHR-S-17-0360); [Cleland and Scobbie, 2021](https://doi.org/10.1044/2020_JSLHR-20-00373)). That needs a machine, a probe under the chin and a specialist in the room. We wanted a picture of the same movement on the phone that is already in the house. The evidence above is about ultrasound, not about this method.

## What happens

1. **Wake up your tongue.** Three short sentences teach the network this person's range. None of them has a K or a G, because a child who can't say K can't calibrate with one.
2. **Tongue check.** Eight pictures to name. Each K is compared with this person's *own* T.
3. **Four words, one trip.** A key, a gate, a car, the coast. The word you *said* is the thing you *get*. Your tongue is replayed inside your own cheek.
4. **Same face, different tongue.** Your *tea* and your *key*, side by side.
5. **Practice and re-check.** Blocks of six words, five right to move on, and the first eight pictures again, which were never practised.

There is a **voice only** mode, a **demo** with a synthetic voice, and a **recording mode** that never shows anything above the nose.

## How it works

```
microphone ─► word found by loudness ─► 1 s of sound ─► speech network ─► 3 tongue points, 50 times a second ─┐
                                        (in this tab)   98 MB, 4 bits                                         ├─► the glass cheek
camera ─────► face mesh ─► where the mouth is, how the head is turned ───────────────────────────────────────┘
```

- **Voice to tongue.** The first 9 layers of WavLM-large and the linear map published with SPARC, which was fitted to sensors glued to a real speaker's tongue. We cut it from 1262 MB to 98 MB so it runs in a browser tab. It gives **three real points**: tip, middle and back. The rest of the outline is drawn between them.
- **Front or back.** No classifier. The rule is one subtraction: how high the back is minus how high the tip is, compared with the same number in this person's own T. When it is close, the app says it isn't sure.
- **The drawing.** When the answer is "front" or "back", the drawing closes the last gap to the roof of the mouth. The network decides *where*; it does not measure the gap.
- **The cheek.** The face mesh says where the skin is; a shader opens it and draws a 3D mouth behind it, turned a little further than the face so the tongue can be seen from the side.
- **Privacy.** Sound and picture stay in the page's memory. No account, no server that listens, no recording. After the first visit it works without a connection.

The method (word pairs, blocks, when to show the tongue and when to stop showing it) follows published speech therapy procedures, listed with their sources in the app under **For grown-ups**.

## What we measured

Everything, including what failed, is in [eval/RESULTS.md](eval/RESULTS.md).

| Does it tell K/G from T/D? | Right, when it answers | Answers |
|---|---|---|
| **30 children, 6 to 11 years**, real recordings of *tap, cap, gap* | **89 %** | 91 % |
| **25 children, 5 to 12 years**, real recordings of longer word lists | **86 %** | 83 % |
| 16 adults, real recordings of sentences | 98.6 % | 92 % |
| 9 synthetic voices it had never heard, whole path | 100 % | 94 % |

The children's recordings come from [UltraSuite](https://ultrasuite.github.io/) and were used only to test, never to tune. These children do not swap the sounds. The weak spot is T before "ee": *tea* came out right 67 % of the time and *teeth* 50 %, and children under 8 do worse than older ones.

| On a real device | |
|---|---|
| From the end of the word to the replay, Redmi Note 11 Pro+ 5G, demo voice | 1.5 to 1.7 s |
| Drawing on the same phone, demo mode | 50 frames per second |
| Browser against our Python reference | r = 0.995 |

## What it is not

- Not a diagnosis, not a medical device and not a replacement for a speech therapist.
- Not tried with children in person, nor as a treatment.
- Only K, G, T and D at the start of English words. We tried S and SH with the same kind of rule and it did not work, so they are not in the app.

## Run it

You need Node 22 or later, Python 3.13 and about 3 GB of free disk to build the network once.

```bash
# 1. The network: put these three files in models/src
#    wavlm-large.bin and config.json   huggingface.co/microsoft/wavlm-large (pytorch_model.bin, renamed)
#    linear.pkl                        the "en" linear model of the SPARC repository
pip install torch transformers safetensors onnx onnxruntime numpy scipy soundfile
python tools/prepare_weights.py models/src models/sparc9   # keep 9 layers of 24
python tools/export_onnx.py                                # one graph, one second in, 50 frames out
python tools/quantize.py 4                                 # 98 MB
python tools/pack_web_model.py                             # 20 MB parts in web/public/model

# 2. The app
cd web
npm install
npm run dev        # http://localhost:5173
```

It needs a browser with WebGL 2 and WebAssembly threads. The page must be served with the two cross-origin isolation headers set in `web/vite.config.ts`.

| Folder | What is inside |
|---|---|
| `web/src/engine` | Microphone, word finding, the network, calibration and the rule |
| `web/src/stage` | Face, glass cheek, 3D mouth, 3D head |
| `web/src/story` | The story, the paper world, the pictures, the guide |
| `eval` | Every measurement, with its script |
| `tools` | Model conversion, synthetic voices, and a robot visitor that plays the whole app |

## Credits

Libraries, models, data, voices and AI help are listed in [CREDITS.md](CREDITS.md). The reduced network keeps WavLM's licence, CC BY-SA 3.0.
