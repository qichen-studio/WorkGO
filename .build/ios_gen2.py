import os, json, plistlib
root = r"C:\Project\WorkGo-web\.build\ios\Payload\WorkGo.app"
# copy assets catalog + launch color files
for name in ["AppIcon.appiconset","LaunchBackground.colorset"]:
    src = os.path.join(r"C:\Project\WorkGo-web\.build\ios_assets", name)
    dst = os.path.join(root, name)
    os.makedirs(dst, exist_ok=True)
    for f in os.listdir(src):
        with open(os.path.join(src,f),"rb") as fi, open(os.path.join(dst,f),"wb") as fo:
            fo.write(fi.read())
print("assets copied", sorted(os.listdir(root))[:8])
# update Info.plist with icons
p = os.path.join(root,"Info.plist")
with open(p,"rb") as f: info = plistlib.load(f)
info["CFBundleIcons"] = {"CFBundlePrimaryIcon":{"CFBundleIconFiles":["AppIcon60x60"],"CFBundleIconName":"AppIcon"}}
info["CFBundleIcons~ipad"] = {"CFBundlePrimaryIcon":{"CFBundleIconFiles":["AppIcon60x60","AppIcon76x76"],"CFBundleIconName":"AppIcon"}}
with open(p,"wb") as f: plistlib.dump(info,f)
print("plist icons added")
