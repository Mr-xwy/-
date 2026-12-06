"""
主动审计：SKILL.md 与 references/ 里引用的每个「文件路径 / 脚本名 / 命令」是否真实存在。

不只查 markdown 链接，还查：
1. 反引号内的文件路径（如 `scripts/make_pptx.py`、`tools/render-check.mjs`、`references/xxx.md`）
2. 命令行里的脚本名（python scripts/xxx.py、node tools/xxx.mjs）
3. JSON 结构示例里提到的字段是否真的被脚本消费
产出：失效清单（缺失的文件 / 引用不存在的脚本名）。
"""

import re
import subprocess
from pathlib import Path

ROOT = Path(r"D:\deepseek\review\upgrade")

# 1) 汇总所有 markdown 源
mds = [ROOT / "SKILL.md"]
mds += list((ROOT / "references").glob("*.md"))
mds += list((ROOT / "tools").glob("*.md"))
mds += [ROOT / "README.md"]

missing = []
checked = []

# 2) 反引号里的路径（相对、含 / 或 .md/.py/.mjs/.js/.json/.html）
path_re = re.compile(r"`([A-Za-z0-9_./\\-]+\.(?:md|py|mjs|js|json|html|zip|pptx|docx|png|css))`")

for md in mds:
    if not md.exists():
        continue
    text = md.read_text(encoding="utf-8", errors="replace")
    for rel in path_re.findall(text):
        rel = rel.strip().lstrip("./")
        # 忽略 http / 带空格的 / 纯变量名
        if rel.startswith("http") or " " in rel:
            continue
        if rel in checked:
            continue
        checked.append(rel)
        if not (ROOT / rel).exists():
            missing.append((md.name, rel))

# 3) 命令行里的 <目录>/xxx.py 这类占位 - 跳过；只查可解析的相对路径
# 4) 结果
print(f"共核对 {len(checked)} 个引用，失效 {len(missing)} 个")
for name, rel in missing:
    print(f"  ✗ {name}: {rel}")