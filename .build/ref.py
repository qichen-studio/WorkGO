import zipfile, struct, plistlib
p=r"C:\Users\qichen\xwechat_files\wxid_2eo6qmrpizd419_0e50\msg\file\2026-12\cmby-ios-v0.7.0_no_sign.ipa"
z=zipfile.ZipFile(p)
data=z.read('Payload/Runner.app/Info.plist')
try:
    d=plistlib.loads(data)
    keys=list(d.keys())
    print('xml-ok keys:',len(keys), keys[:10])
except Exception as e:
    print('xml fail', e)
    print('header', data[:8])
# list framework entries
fw=[x for x in z.namelist() if x.startswith('Payload/Runner.app/Frameworks/')]
print(len(fw)); print('\n'.join(fw[:6]))
# read a framework Info.plist
i=[x for x in fw if x.endswith('/Info.plist') and x.count('/')==4]
print(i[:2])
if i: print(z.read(i[0])[:80])
