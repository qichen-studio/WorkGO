from PIL import Image, ImageDraw
import os
out = r"C:\Project\WorkGo-web\.build\icons"
os.makedirs(out, exist_ok=True)
def icon(size, fg="#f2f2ee", bg="#050505"):
    img = Image.new("RGB", (size, size), bg)
    d = ImageDraw.Draw(img)
    u = size / 100.0
    def r(x0,y0,x1,y1):
        d.rounded_rectangle([x0*u,y0*u,x1*u,y1*u], radius=max(1,int(2.2*u)), fill=fg)
    r(28,22,50,78); r(50,46,78,78); r(28,64,78,78)
    return img
# store assets
for name,size in [("ic_store_512",512),("ic_launcher_192",192),("ic_launcher_round_192",192),("ic_launcher_144",144),("ic_launcher_96",96),("ic_launcher_72",72),("ic_launcher_48",48)]:
    img = icon(size)
    img.save(os.path.join(out, name+".png"))
# adaptive foreground 108dp canvas, glyph in safe ~60% zone: work at 432px, glyph occupies x 33-67%, y 36-64%
S=432
img=Image.new("RGB",(S,S),"#050505")
d=ImageDraw.Draw(img)
u=S/100.0
def r(x0,y0,x1,y1):
    d.rounded_rectangle([x0*u,y0*u,x1*u,y1*u], radius=max(1,int(2.2*u)), fill="#f2f2ee")
r(36,38,45,62); r(45,54,61,62); r(36,57,58,62)
img.save(os.path.join(out,"ic_adaptive_fg_432.png"))
print(os.listdir(out))
