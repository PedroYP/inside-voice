# Credits and AI disclosure

Everything in this repository was started on December 26, 2026, during GenHacks.

| What | Used for | Licence |
|---|---|---|
| [SPARC](https://github.com/Berkeley-Speech-Group/Speech-Articulatory-Coding) (Berkeley Speech Group) | Linear head that maps speech features to tongue, lip and jaw positions | MIT |
| [WavLM-large](https://huggingface.co/microsoft/wavlm-large) (Microsoft) | Speech features. We keep 9 of 24 layers and quantise them to 4 bits | [CC BY-SA 3.0](https://github.com/microsoft/UniSpeech/blob/main/LICENSE); our reduced weights carry the same licence |
| ONNX Runtime / onnxruntime-web | Running the model in the browser | MIT |
| MediaPipe Tasks Vision, Face Landmarker model and canonical face mesh (Google) | Finding the face; the canonical mesh is the base of the 3D head | Apache-2.0 |
| three.js | Drawing the see-through cheek, the mouth and the head | MIT |
| Grandstander, Atkinson Hyperlegible (via Fontsource) | Typefaces | SIL OFL 1.1 |
| ElevenLabs, multilingual v2, voice "Jessica" | The guide's voice and the "Hear it" words. Twelve more of its voices were used to test the rule | Generated with our own account |
| [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) | The synthetic voice in the demo. Ten of its voices were used to choose the rule, and 37 taught the layer that names each sound | Apache-2.0 |
| Vite, TypeScript | Build | MIT, Apache-2.0 |
| ElevenLabs voice "George" and ElevenLabs Music; GSAP; pages of Preston and others, 2016 (CC BY 4.0) | The demo video only | Generated with our own account; GSAP standard licence; CC BY 4.0 |
| PyTorch, Transformers, scikit-learn, SciPy, NumPy, SoundFile | Model conversion and evaluation only | BSD / Apache-2.0 |
| [UltraSuite UXTD](https://ultrasuite.github.io/) (Eshky and others, Interspeech 2018) | Local evaluation only, with children's voices. Not redistributed, not used to train or tune anything | CC BY-NC 4.0 |
| TIMIT sample distributed with NLTK | Local evaluation only. Not redistributed, not used to train anything shipped | Non-commercial |
| Claude (Anthropic), via Claude Code | Research, code, 3D models, illustrations, evaluation scripts and writing, directed and reviewed by the author | AI tool |

The mouth, the tongue, the head's hair and shirt, the paper world, the picture cards, the icons and the sound effects are made in code in this repository. No template was used.
