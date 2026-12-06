"""检查 assets 下每个模板/脚本是否被 skill.json、构建脚本或文档引用。"""
import io
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# 收集所有引用来源
sources = {}
for pat in ["SKILL.md", "README.md", "skill.json"]:
    p = ROOT / pat
    if p.exists():
        sources[pat] = io.open(p, encoding="utf-8", errors="replace").read()

for d in ["tools", "scripts"]:
    for p in (ROOT / d).glob("*"):
        if p.suffix in (".py", ".mjs", ".js"):
            sources[f"{d}/{p.name}"] = io.open(p, encoding="utf-8", errors="replace").read()

for p in (ROOT / "references").glob("*.md"):
    sources[f"references/{p.name}"] = io.open(p, encoding="utf-8", errors="replace").read()

print(f"{'文件':46}{'KB':>6}  引用方")
print("-" * 100)

for p in sorted((ROOT / "assets").rglob("*")):
    if p.is_dir():
        continue
    rel = str(p.relative_to(ROOT)).replace("\\", "/")
    name = p.name
    refs = []
    for src, content in sources.items():
        if name in content or rel in content:
            refs.append(src)
    kb = p.stat().st_size / 1024
    mark = "✓" if refs else "✗ 无人引用"
    refstr = ", ".join(refs[:3]) + (f" +{len(refs)-3}" if len(refs) > 3 else "")
    print(f"{rel:46}{kb:6.1f}  {mark:12} {refstr}")