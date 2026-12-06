"""审计页面里重复/冗余的可见文案。"""

import collections
import io
import re

PAGE = r"D:\deepseek\review\upgrade\一体化.html"
html = io.open(PAGE, encoding="utf-8").read()
body = re.sub(r"<script[\s\S]*?</script>", "", html)
body = re.sub(r"<style[\s\S]*?</style>", "", body)
texts = [t.strip() for t in re.split(r"<[^>]+>", body) if t.strip()]
cnt = collections.Counter(texts)

print("可见文本片段：", len(texts))
print("重复出现的：")
for t, c in sorted(cnt.items(), key=lambda x: -x[1]):
    if c > 1 and len(t) > 1:
        print(f"  x{c}  {t[:50]}")

print("\n疑似冗余的辅助说明（功能旁边的解释性小字）：")
for t in texts:
    if any(k in t for k in ("拖拽", "滚轮", "点击", "说明", "将自动", "无需", "请谨慎", "提示")):
        print("  ·", t[:60])
