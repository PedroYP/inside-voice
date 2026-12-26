# Inside Voice

**You can't fix what you can't see.** Say a word. Your cheek turns to glass over your own face, and you watch in slow motion where your tongue touched, worked out from your voice alone, and where it should have touched.

Built for children who say *tea* when they mean *key*. Say *tea*, and you get tea: the door stays locked. Say *key*, and it opens.

**[Try it: inside-voice-8bm.pages.dev](https://inside-voice-8bm.pages.dev/)** · phone or computer, 98 MB the first time. No microphone at hand? Choose **Demo**.

> Estimated from sound. Not a medical device. Not yet tried with children in person.

![Say "coast": the cheek turns to glass and the tongue touches the back](media/say-coast.gif)

*Real recording of the app, edited for length. The tongue is estimated from the sound.* **[Watch the 3 minute video](https://youtu.be/LdN2EIhIMHY)**

## The problem

K and G are made at the back of the mouth, where nobody can see them. A child who says T for K hears "no, *key*" again and again, but nobody can point at the place that has to move. For a child with hearing loss, listening harder is not an answer.

Clinics can show the tongue with ultrasound, and studies with children who swap these sounds found that seeing it helps ([Cleland and others, 2019](https://doi.org/10.1044/2018_JSLHR-S-17-0360); [Cleland and Scobbie, 2021](https://doi.org/10.1044/2020_JSLHR-20-00373)). That needs a machine, a probe under the chin and a specialist in the room. We wanted a picture of the same movement on the phone that is already in the house. The evidence above is about ultrasound, not about this method.

## What happens

![The six steps of the app](media/journey.png)

1. **Your voice.** Three short sentences, at your own pace, teach the network this person's range. None of them has a K or a G, because a child who can't say K can't calibrate with one.
2. **Your T and your K.** Eight pictures to name. Each K is compared with this person's *own* T.
3. **Pick a story.** Four of them, four words each: *The road to the sea*, *The dark castle*, *Snow day* and *The thirsty garden*. The word you *said* is the thing you *get*, and it opens the way: say *code* and the castle door opens, say *toad* and you get a toad. Your tongue is replayed inside your own cheek. The story whose words need the most work is offered first.
4. **Same face, different tongue.** Your *tea* and your *key*, side by side.
5. **Hardest six and re-check.** Blocks of six words, the hardest for this person first, and then the first eight pictures again, which were never practised.
6. **My words.** All 20 practice words, sorted by how often they went to the front. The list is short on purpose: every word needs a partner with T or D that can be drawn, and in a study with 19 children [three to ten word pairs](https://doi.org/10.1044/jshr.3401.81) were enough for the sound to reach new words in most cases.

| Say *toad*, get a toad. Say *code*, and the castle opens | It learns your voice first (sped up) |
|---|---|
| ![Toad, then code](media/toad-then-code.gif) | ![Three sentences and eight pictures](media/learns-your-voice.gif) |
| **Same face, different tongue** | **Four stories, four words each** |
| ![Tea at the front, gate at the back](media/same-face.jpg) | ![The four stories](media/stories.jpg) |

A voice explains what each step is for, and says what happened after every word. Say another word, *sea* for *tea*, and it notices and asks again.

There is a **voice only** mode, a **demo** with a synthetic voice, and a **recording mode** that never shows anything above the nose.

## How it works

![From the microphone to the tongue on screen](media/how-it-works.png)

- **Voice to tongue.** The first 9 layers of WavLM-large and the linear map published with SPARC, which was fitted to sensors glued to a real speaker's tongue. We cut it from 1262 MB to 98 MB so it runs in a browser tab. It gives **three real points**: tip, middle and back. The rest of the outline is drawn between them.
- **Front or back, read twice.** First the tongue: how high the back is minus how high the tip is, compared with the same number in this person's own T. Then the sound: one linear layer on the same network names each 20 ms. When the two disagree, the app says it isn't sure.
- **The right word.** The same layer compares the expected word with its rivals (goodness of pronunciation, [Witt and Young, 2000](https://doi.org/10.1016/S0167-6393(99)00044-8)). It learned only from synthetic voices.
- **The drawing.** When the answer is "front" or "back", the drawing closes the last gap to the roof of the mouth. The network decides *where*; it does not measure the gap.
- **The cheek.** The face mesh says where the skin is; a shader opens it and draws a 3D mouth behind it, turned a little further than the face so the tongue can be seen from the side.
- **Privacy.** Sound and picture stay in the page's memory. The only things kept are on the device: which words went to the front or the back, and which stories are finished. No account, no server that listens, no recording. After the first visit it works without a connection.

The method (word pairs, blocks, when to show the tongue and when to stop showing it) follows published speech therapy procedures, listed with their sources in the app under **For grown-ups**.

## What we measured

Everything, including what failed, is in [eval/RESULTS.md](eval/RESULTS.md).

![Right 92 % and 91 % of the time with two groups of children; weaker on tea and teeth](media/results.png)

| Does it tell K/G from T/D? | Right, when it answers | Answers |
|---|---|---|
| **25 children, 5 to 12 years**, real recordings of word lists | **92 %** | 90 % |
| **30 children, 6 to 11 years**, real recordings, mostly *tap, cap, gap* | **91 %** | 95 % |
| 21 synthetic voices through a simulated poor microphone | 100 % | 96 % |

| Does it notice another word? Asked for *cap*, 54 children said | Accepted |
|---|---|
| *tap*, *cap* or *gap* (should pass) | 93 % |
| *Sam*, *sham* or *rap* | 6 % |
| *bap* or *chap*, which sound closer | 31 % |

**Where the children's voices come from.** We recorded no child. The recordings are the typically developing group (UXTD) of [UltraSuite](https://ultrasuite.github.io/), a public research database made in Scotland by speech researchers (Eshky and others, Interspeech 2018, CC BY-NC 4.0). They were used only to test, never to train or tune, and none of them is in the app or in this repository. These children do not swap the sounds. The weak spot is T before "ee": *tea* came out right 79 % of the time and *teeth* 65 %, and children under 8 do worse than older ones (79 to 85 %).

| On a real device | |
|---|---|
| From the end of the word to the replay, Redmi Note 11 Pro+ 5G, demo voice | 1.5 to 1.7 s, longer when the phone is hot |
| Drawing on the same phone, demo mode | 50 frames per second |
| Browser against our Python reference | r = 0.995 |

## What it is not

- Not a diagnosis, not a medical device and not a replacement for a speech therapist.
- Not tried with children in person, nor as a treatment.
- Only K, G, T and D at the start of English words. We tried S and SH with the same kind of rule and it did not work, so they are not in the app.

## Run it

You need Node 22 or later.

```bash
cd web
npm install
npm run model      # downloads the reduced network, 98 MB, from the live app
npm run dev        # http://localhost:5173
```

To build the network yourself instead, you need Python 3.13 and about 3 GB of free disk:

```bash
# Put these three files in models/src
#    wavlm-large.bin and config.json   huggingface.co/microsoft/wavlm-large (pytorch_model.bin, renamed)
#    linear.pkl                        the "en" linear model of the SPARC repository
pip install torch transformers safetensors onnx onnxruntime numpy scipy soundfile
python tools/prepare_weights.py models/src models/sparc9   # keep 9 layers of 24
python tools/export_onnx.py                                # one graph, one second in, 50 frames out
python tools/quantize.py 4                                 # 98 MB
python tools/phone_voices.py 0 1                           # synthetic speech for the sound layer (kokoro-onnx)
python tools/phone_features.py 0 1 && python tools/train_phones.py && python tools/add_phones.py
python tools/pack_web_model.py                             # 20 MB parts in web/public/model
```

It needs a browser with WebGL 2 and WebAssembly threads. The page must be served with the two cross-origin isolation headers set in `web/vite.config.ts`.

| Folder | What is inside |
|---|---|
| `web/src/engine` | Microphone, word finding, the network, calibration and the rule |
| `web/src/stage` | Face, glass cheek, 3D mouth, 3D head |
| `web/src/story` | The library of stories, the paper worlds, the pictures, the guide. A story is data: see `stories.ts` |
| `eval` | Every measurement, with its script |
| `tools` | Model conversion, synthetic voices, and a robot visitor that plays the whole app |

## Licence and credits

Libraries, models, data, voices and AI help are listed in [CREDITS.md](CREDITS.md). The code is open under the [MIT licence](LICENSE), so please take it further: other sounds, other languages, other ways of learning with the mouth. The reduced network keeps WavLM's licence, CC BY-SA 3.0. The guide's recorded voice was made with ElevenLabs and is not covered by the MIT licence.
