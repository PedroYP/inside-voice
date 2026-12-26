import sys
from PIL import Image
im=[Image.open(f'datos/shots/{n}.jpg') for n in sys.argv[1:]]; h=min(i.height for i in im); im=[i.resize((i.width*h//i.height,h)) for i in im]
w=Image.new('RGB',(sum(i.width for i in im),h)); x=0
for i in im: w.paste(i,(x,0)); x+=i.width
k=min(1,2300/w.width); w.resize((int(w.width*k),int(h*k))).save('datos/shots/sheet.jpg',quality=88)
