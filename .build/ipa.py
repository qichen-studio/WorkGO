import zipfile, os
ios = r"C:\Project\WorkGo-web\.build\ios"
out = r"C:\Project\WorkGo-web\.build\out\WorkGo-1.0.0-unsigned.ipa"
if os.path.exists(out): os.remove(out)
z = zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED)
for base, dirs, files in os.walk(ios):
    for f in files:
        full = os.path.join(base, f)
        rel = os.path.relpath(full, ios).replace('\\', '/')
        z.write(full, rel)
z.close()
print('ipa', out, os.path.getsize(out))
zz = zipfile.ZipFile(out)
n = zz.namelist()
print(len(n), [x for x in n if x.endswith('Info.plist')][:1])
print([x for x in n if 'WorkGo.app/WorkGo' == x.replace('Payload/','')][:3])
