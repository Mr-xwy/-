"""自检：这个包能不能自己复现出成品。给接手的人一条命令验证。

python tools/selfcheck.py
  ├─ 1. 依赖齐全（three / OrbitControls / kit3d / 关怀 / 模板）
  ├─ 2. 一键构建 demo-成品-v3.html
  ├─ 3. 产物校验（体积、四个关键标记、无占位符残留）
  ├─ 4. 结构对照表是否比模板新（防文档漂移）
  └─ 5. 关怀语料 audit（不许出现教学词）
"""

import io
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PY = sys.executable

REQUIRED = [
    "vendor/three.module.js",
    "vendor/OrbitControls.js",
    "assets/kit3d.js",
    "assets/关怀系统.js",
    "assets/成品CDN模板.html",
    "assets/partkit.js",
    "assets/工程图模式.js",
    "tools/build_dual_from_cdn.py",
]

MARKERS = ["PRODUCT_DATA", "data-pane=", "btnEngMode", "ENG.init", "taobao", "codefiles-data"]

BANNED = ["应该", "建议", "试试", "复习", "效率", "进度", "加油", "先学", "前置", "方法", "记得要"]


def main():
    ok = True

    def check(name, cond, detail=""):
        nonlocal ok
        mark = "✅" if cond else "❌"
        print(f"{mark} {name}" + (f"  {detail}" if detail else ""))
        if not cond:
            ok = False

    print("── 1. 依赖 ──")
    for rel in REQUIRED:
        p = ROOT / rel if (ROOT / rel).exists() else Path(r"D:\deepseek\os-3d") / rel
        check(rel, p.exists(), "" if p.exists() else "缺失")

    print("── 2. 构建 ──")
    try:
        r = subprocess.run([PY, str(ROOT / "tools" / "build_dual_from_cdn.py")],
                           capture_output=True, text=True, encoding="utf-8",
                           errors="replace", timeout=180)
    except subprocess.TimeoutExpired:
        print("❌ build_dual_from_cdn.py  超过 180s 未返回（卡死）")
        return 1
    tail = (r.stdout or "").strip().splitlines()
    check("build_dual_from_cdn.py", r.returncode == 0, tail[-1] if tail else (r.stderr or "")[:120])

    print("── 3. 产物（学生端 / 教师端）──")
    for name in ["学生端.html", "教师端.html"]:
        out = ROOT / name
        if not out.exists():
            check(f"{name} 存在", False)
            continue
        html = io.open(out, encoding="utf-8").read()
        kb = out.stat().st_size / 1024
        check(f"{name} 体积 150–600 KB", 150 <= kb <= 600, f"{kb:.0f} KB")
        for m in MARKERS:
            if m not in html:
                check(f"{name} 包含 {m}", False)
        check(f"{name} 无占位符残留", "/*__" not in html)

    print("── 4. 文档新鲜度 ──")
    doc = ROOT / "references" / "成品结构对照表.md"
    tpl = ROOT / "assets" / "成品CDN模板.html"
    if doc.exists() and tpl.exists():
        check("结构对照表 不旧于 模板", doc.stat().st_mtime >= tpl.stat().st_mtime,
              "旧了就跑 python tools/derive_structure.py")
    else:
        check("结构对照表存在", doc.exists())

    print("── 5. 关怀语料 ──")
    care = io.open(ROOT / "assets" / "关怀系统.js", encoding="utf-8").read()
    msgs = {m for m in re.findall(r"'([^'\n]{6,})'", care) if re.search(r"[\u4e00-\u9fa5]", m)}
    hit = [m for m in msgs if any(b in m for b in BANNED)]
    check(f"语料 {len(msgs)} 条，零教学词", not hit, "、".join(hit[:3]))

    print()
    print("结论：" + ("可以复现，允许交付" if ok else "不可复现，先修上面标 ❌ 的项"))
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
