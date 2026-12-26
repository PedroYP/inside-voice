# Credits and AI disclosure

Everything in this repository was started on December 26, 2026, during GenHacks.

| What | Used for | Licence |
|---|---|---|
| [SPARC](https://github.com/Berkeley-Speech-Group/Speech-Articulatory-Coding) (Berkeley Speech Group) | Linear head that maps speech features to tongue, lip and jaw positions | MIT |
| [WavLM-large](https://huggingface.co/microsoft/wavlm-large) (Microsoft) | Speech features. We keep 9 of 24 layers and quantise them to 4 bits | [CC BY-SA 3.0](https://github.com/microsoft/UniSpeech/blob/main/LICENSE); our reduced weights carry the same licence |
| ONNX Runtime / onnxruntime-web | Running the model in the browser | MIT |
| MediaPipe Tasks Vision | Face landmarks | Apache-2.0 |
| Vite, TypeScript | Build | MIT, Apache-2.0 |
| PyTorch, Transformers, scikit-learn, SciPy, NumPy, SoundFile | Model conversion and evaluation only | BSD / Apache-2.0 |
| TIMIT sample distributed with NLTK | Local evaluation only. Not redistributed, not used to train anything shipped | Non-commercial |
| Claude (Anthropic), via Claude Code | Research, code, evaluation scripts and writing, directed and reviewed by the team | AI tool |
