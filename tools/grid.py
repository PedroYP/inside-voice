import sys, glob
from PIL import Image
pat, cols, h = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); f = sorted(glob.glob(f"datos/shots/{pat}.jpg")); im = [Image.open(x) for x in f]; im = [i.resize((i.width * h // i.height, h)) for i in im]
w = im[0].width; r = -(-len(im) // cols); s = Image.new("RGB", (w * cols, h * r))
for k, i in enumerate(im): s.paste(i, (k % cols * w, k // cols * h))
s.save("datos/shots/sheet.jpg", quality=85); print(s.size)
