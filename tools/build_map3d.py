"""构建知识地图 3D：把 three / OrbitControls / 关怀 内联成单文件。

用法：
  python tools/build_map3d.py              # 日漫（默认）
  python tools/build_map3d.py sao          # SAO 变体（默认风格写死）
"""

import io
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOCAL = ROOT / "assets" / "vendor"
VENDOR = LOCAL if (LOCAL / "three.module.js").exists() else Path(r"D:\deepseek\os-3d\vendor")
SRC = ROOT / "assets" / "知识地图-3D模板.html"
CARE = ROOT / "assets" / "关怀系统.js"

IMPORT_RE = re.compile(r"import\s*\{[^}]*\}\s*from\s*['\"]three['\"]\s*;?", re.S)
EXPORT_RE = re.compile(r"export\s*\{([^}]*)\}\s*;?\s*$", re.S)
ORBIT_EXPORT_RE = re.compile(r"export\s*\{\s*OrbitControls\s*\}\s*;?\s*$")


def namespace(three: str) -> str:
    m = EXPORT_RE.search(three)
    assert m, "three.module.js 缺 export"
    items = []
    for chunk in m.group(1).split(","):
        chunk = chunk.strip()
        if not chunk:
            continue
        parts = chunk.split()
        if len(parts) == 3 and parts[1] == "as":
            items.append(f"{parts[2]}: {parts[0]}")
        else:
            items.append(f"{parts[0]}: {parts[0]}")
    return ("const THREE = {\n  " + ",\n  ".join(items) + "\n};\n"
            "window.THREE = THREE;\nTHREE.OrbitControls = OrbitControls;\n")


def build(style: str = "anime") -> Path:
    three = io.open(VENDOR / "three.module.js", encoding="utf-8").read()
    orbit = io.open(VENDOR / "OrbitControls.js", encoding="utf-8").read()
    care = io.open(CARE, encoding="utf-8").read()
    html = io.open(SRC, encoding="utf-8").read()

    orbit = IMPORT_RE.sub("", orbit, count=1)
    orbit = ORBIT_EXPORT_RE.sub("", orbit)
    orbit = "const OrbitControls = (function () {\n" + orbit + "\nreturn OrbitControls;\n})();\n"
    # 经典 <script> 里不允许 export，必须先剥掉（命名空间对象已由 export 列表生成）
    three_clean = EXPORT_RE.sub("", three)
    three_js = three_clean + "\n" + orbit + "\n" + namespace(three)

    for token in ("/*__THREE__*/", "/*__CARE__*/", "/*__ENGINE__*/"):
        assert token in html, f"模板缺占位符 {token}"

    html = (html.replace("/*__THREE__*/", three_js)
                .replace("/*__CARE__*/", care)
                .replace("/*__ENGINE__*/", "window.__boot();\n"))

    if style == "sao":
        html = html.replace('data-style="anime"', 'data-style="sao"', 1)

    name = "知识地图-3D.html" if style == "anime" else f"知识地图-3D-{style}.html"
    out = ROOT / name
    io.open(out, "w", encoding="utf-8").write(html)
    print(f"已生成 {name}  ({out.stat().st_size/1024:.0f} KB)  风格={style}")
    return out


if __name__ == "__main__":
    build(sys.argv[1] if len(sys.argv) > 1 else "anime")
