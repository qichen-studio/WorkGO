from PIL import Image
import os
src = r"C:\Project\WorkGo-web\.build\icons"
res = r"C:\Project\WorkGo-web\.build\m\android\app\src\main\res"
dens = {"mdpi":1,"hdpi":1.5,"xhdpi":2,"xxhdpi":3,"xxxhdpi":4}
# legacy launcher icon: 48dp
for d,f in dens.items():
    size = round(48*f)
    img = Image.open(os.path.join(src,"ic_store_512.png")).resize((size,size), Image.LANCZOS)
    for name in ("ic_launcher.png","ic_launcher_round.png"):
        p = os.path.join(res, f"mipmap-{d}", name)
        img.save(p)
        print("wrote", p, size)
# adaptive foreground: 108dp canvas
for d,f in dens.items():
    size = round(108*f)
    img = Image.open(os.path.join(src,"ic_adaptive_fg_432.png")).resize((size,size), Image.LANCZOS)
    p = os.path.join(res, f"mipmap-{d}", "ic_launcher_foreground.png")
    img.save(p)
    print("wrote", p, size)
