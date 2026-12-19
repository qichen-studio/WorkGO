from PIL import Image, ImageDraw
import os, plistlib
root = r"C:\Project\WorkGo-web\.build\ios\Payload\WorkGo.app"
res = os.path.join(root, "www")
os.makedirs(res, exist_ok=True)
# icons
icons = {
 "AppIcon60x60@2x.png":120, "AppIcon60x60@3x.png":180, "AppIcon76x76@2x~ipad.png":152,
 "AppIcon72x72@2x~ipad.png":144, "AppIcon29x29@2x.png":58, "AppIcon29x29@3x.png":87,
 "AppIcon40x40@2x.png":80, "AppIcon40x40@3x.png":120, "AppIcon20x20@2x.png":40, "AppIcon20x20@3x.png":60,
}
src = Image.open(r"C:\Project\WorkGo-web\.build\icons\ic_store_512.png")
for name,size in icons.items():
    src.resize((size,size), Image.LANCZOS).save(os.path.join(root,name))
print("icons", len(icons))
# copy web
import shutil
src_dir = r"C:\Project\WorkGo-web\.build\m\www"
for item in os.listdir(src_dir):
    s=os.path.join(src_dir,item); d=os.path.join(res,item)
    if os.path.isdir(s): shutil.copytree(s,d,dirs_exist_ok=True)
    else: shutil.copy2(s,d)
print("www copied", os.listdir(res)[:6])
info = {
 "CFBundleDevelopmentRegion":"zh_CN",
 "CFBundleDisplayName":"WorkGo",
 "CFBundleExecutable":"WorkGo",
 "CFBundleIdentifier":"ink.qichen.workgo",
 "CFBundleInfoDictionaryVersion":"6.0",
 "CFBundleName":"WorkGo",
 "CFBundlePackageType":"APPL",
 "CFBundleShortVersionString":"1.0.0",
 "CFBundleVersion":"1",
 "LSRequiresIPhoneOS":True,
 "MinimumOSVersion":"14.0",
 "UILaunchScreen":{"UIColorName":"LaunchBackground"},
 "UISupportedInterfaceOrientations":["UIInterfaceOrientationPortrait","UIInterfaceOrientationLandscapeLeft","UIInterfaceOrientationLandscapeRight"],
 "UIRequiredDeviceCapabilities":["arm64"],
 "CFBundleIconName":"AppIcon",
}
with open(os.path.join(root,"Info.plist"),"wb") as f:
    plistlib.dump(info,f)
print("plist written")
