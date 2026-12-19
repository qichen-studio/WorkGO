from PIL import Image, ImageDraw
import os
res = r"C:\Project\WorkGo-web\.build\m\android\app\src\main\res"
bg = "#050505"; fg = "#f2f2ee"
def make(w,h,scale):
    img = Image.new("RGB",(w,h),bg)
    gh = int(min(w,h)*scale); gw = int(gh*0.86)
    x0=(w-gw)//2; y0=(h-gh)//2; d=ImageDraw.Draw(img)
    def r(px0,py0,px1,py1):
        d.rounded_rectangle([x0+px0/100*gw, y0+py0/100*gh, x0+px1/100*gw, y0+py1/100*gh], radius=max(1,int(gh*0.022)), fill=fg)
    r(28,22,50,78); r(50,46,78,78); r(28,64,78,78)
    return img
for folder in ("drawable-land-mdpi","drawable-land-hdpi","drawable-land-xhdpi","drawable-land-xxhdpi","drawable-land-xxxhdpi",
               "drawable-port-mdpi","drawable-port-hdpi","drawable-port-xhdpi","drawable-port-xxhdpi","drawable-port-xxxhdpi"):
    p = os.path.join(res, folder, "splash.png")
    if not os.path.exists(p): continue
    im = Image.open(p)
    w,h = im.size
    make(w,h,0.26).save(p)
    print(folder, w, h)
