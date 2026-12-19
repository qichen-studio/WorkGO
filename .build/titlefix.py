import re, io
p = r"C:\Project\WorkGo-web\.build\m\www\offline.html"
s = io.open(p, encoding="utf-8").read()
s = re.sub(r"<title>.*?</title>", "<title>WorkGo \u00b7 \u5de5\u5355\u7cfb\u7edf</title>", s)
io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print(s.splitlines()[5])
