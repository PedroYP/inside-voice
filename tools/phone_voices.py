"""Speech with known sounds, to teach the word check. Every voice is synthetic (Kokoro-82M, Apache-2.0): no recording of a person is used.
usage: phone_voices.py <shard> <n>   -> datos/phones/<voice>_<k>.wav and .txt (IPA)"""
import os, sys, time, random
C = "D:/Workspace/Hackathons/.cache-iv/kokoro/"; OUT = "datos/phones/"
LISTS = """key tea sea me bee pea he she we three|gate date late wait eight bait hate mate rake cake|car tar far bar jar star are guard dark card
coast toast most ghost boat post nose home coat goat|cape tape shape grape cap tap map lap nap gap|cub tub rub hub bug duck cup gum come some
corn torn horn door four gorilla cork talk dog ball|tool cool school pool moon two shoe blue do goo|gear deer ear near fear here cheer year beer kick
cable table able paper baby lady giant tiger daisy cookie|gown down town cow brown now house mouse loud couch|go dough no toe so low coco banana hello yellow
kite tight guide dive five light pie bye my cry|dish fish sit give kid ten get pen kettle ten|cat dad gas bath van hand camera candle tap duck
book good could put foot wood took cook girl turtle|yes no water apple orange chicken monkey zebra cheese juice|vase zoo this that voice boy toy coin noise measure""".replace("\n", "|").split("|")
SENT = """We see a red moon above the sea.|My father has a blue boat.|Five happy elephants run to the tree.
The cat took a cup of tea to the garden gate.|Did Tom give the dog two green cookies today?|Judge the vision and measure the thick ring.
A kind girl kept ten gold coins under the couch.|Do you think the duck could get down to the dock?|She chose a cheap yellow jacket for her cousin.
Take the car keys and go to the coast together.|The tall doctor cut the cake into tiny pieces.|He would rather look at the good book by the fire.""".replace("\n", "|").split("|")
if __name__ == "__main__":
    import soundfile as sf
    from kokoro_onnx import Kokoro
    k = Kokoro(C + "model.onnx", C + "voices.bin"); os.makedirs(OUT, exist_ok=True); shard, n = int(sys.argv[1]), int(sys.argv[2])
    V = [v for v in sorted(k.get_voices()) if v[0] in "abefip"]; random.Random(1).shuffle(V); print(len(V), "voices"); t = time.time(); s = 0
    for i, v in list(enumerate(V))[shard::n]:
        lang = "en-gb" if v[0] == "b" else "en-us"
        texts = [". ".join(w.capitalize() for w in LISTS[(i * 2 + j) % len(LISTS)].split()) + "." for j in (0, 1)] + [SENT[i % len(SENT)]]
        for j, x in enumerate(texts):
            p = f"{OUT}{v}_{j}"
            if os.path.exists(p + ".wav"): continue
            ph = k.tokenizer.phonemize(x, lang); y, sr = k.create(ph, voice=v, speed=random.Random(i * 7 + j).uniform(.8, 1.05), lang=lang, is_phonemes=True)
            sf.write(p + ".wav", y, sr); open(p + ".txt", "w", encoding="utf-8").write(ph); s += len(y) / sr
        print(i, v, f"{s:.0f} s of speech in {time.time() - t:.0f} s", flush=True)
