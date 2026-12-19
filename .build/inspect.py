import zipfile
z=zipfile.ZipFile(r'C:\Project\WorkGo-web\download\WorkGo-1.0.0-android.apk')
js=z.read('assets/public/assets/index-D7BOtYnB.js').decode('utf-8')
import re
print('len', len(js))
for m in re.finditer(r'document\.title|title=', js):
    print(m.start(), js[max(0,m.start()-80):m.start()+120].replace('\n',' '))
print('has workgo.ink', 'work.qichen.ink' in js)
