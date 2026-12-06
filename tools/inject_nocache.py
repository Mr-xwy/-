"""给产物 HTML 注入禁缓存 meta，避免用户看到浏览器缓存的旧版。"""
import io
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TARGETS = ["工作台.html", "学生端.html", "教师端.html", "隐喻机.html",
           "信号可视化.html", "作业卷.html", "知识地图.html"]

META = ('<meta http-equiv="Cache-Control" content="no-store, no-cache, must-revalidate">\n'
        '<meta http-equiv="Pragma" content="no-cache">\n')

for name in TARGETS:
    p = ROOT / name
    if not p.exists():
        print(f"  跳过 {name}（不存在）")
        continue
    s = io.open(p, encoding="utf-8").read()
    if "no-store" in s:
        print(f"  {name} 已有禁缓存 meta")
        continue
    marker = None
    for cand in ('<meta charset="utf-8">', '<meta charset="UTF-8">'):
        if cand in s:
            marker = cand
            break
    if marker:
        s = s.replace(marker, marker + "\n" + META, 1)
        io.open(p, "w", encoding="utf-8").write(s)
        print(f"  {name} 已注入禁缓存 meta")
    else:
        print(f"  {name} 未找到 charset meta，跳过")