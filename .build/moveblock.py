import io
p = r"C:\Project\WorkGo-web\web\src\styles.css"
c = io.open(p, encoding="utf-8").read()
block = """/* 移动端：步骤条默认收起，点标题栏展开 */
@media (max-width: 900px) {
  .stepper-block .stepper {
    display: none;
  }
  .stepper-block.open .stepper {
    display: grid;
  }
  .stepper-head {
    padding: 8px 0;
  }
}

"""
if block in c:
    c = c.replace(block, "")
    anchor = """.stepper {
  grid-template-columns: repeat(var(--stepper-count, 5), minmax(0, 1fr));
}"""
    if anchor not in c:
        raise SystemExit('anchor not found')
    c = c.replace(anchor, anchor + "\n\n" + block.rstrip() + "\n", 1)
    io.open(p, "w", encoding="utf-8", newline="\n").write(c)
    print('moved')
else:
    print('block already moved')
