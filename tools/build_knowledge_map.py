"""构建知识地图页：three + kit3d + 关怀系统 内联成单文件。"""

import io
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOCAL = ROOT / "assets" / "vendor"
VENDOR = LOCAL if (LOCAL / "three.module.js").exists() else Path(r"D:\deepseek\os-3d\vendor")
SRC = ROOT / "assets" / "知识地图-3D模板.html"
KIT = ROOT / "assets" / "kit3d.js"
CARE = ROOT / "assets" / "关怀系统.js"
OUT = ROOT / "知识地图.html"

IMPORT_RE = re.compile(r"import\s*\{[^}]*\}\s*from\s*['\"]three['\"]\s*;?", re.S)
EXPORT_RE = re.compile(r"export\s*\{([^}]*)\}\s*;?\s*$", re.S)
ORBIT_EXPORT_RE = re.compile(r"export\s*\{\s*OrbitControls\s*\}\s*;?\s*$")


def namespace(three: str) -> str:
    m = EXPORT_RE.search(three)
    assert m, "three 缺 export"
    items = []
    for chunk in m.group(1).split(","):
        chunk = chunk.strip()
        if not chunk:
            continue
        p = chunk.split()
        items.append(f"{p[2]}: {p[0]}" if len(p) == 3 and p[1] == "as" else f"{p[0]}: {p[0]}")
    return ("const THREE = {\n  " + ",\n  ".join(items) + "\n};\n"
            "window.THREE = THREE;\nTHREE.OrbitControls = OrbitControls;\n")


def main():
    three = io.open(VENDOR / "three.module.js", encoding="utf-8").read()
    orbit = io.open(VENDOR / "OrbitControls.js", encoding="utf-8").read()
    html = io.open(SRC, encoding="utf-8").read()

    orbit = IMPORT_RE.sub("", orbit, count=1)
    orbit = ORBIT_EXPORT_RE.sub("", orbit)
    orbit = "const OrbitControls = (function () {\n" + orbit + "\nreturn OrbitControls;\n})();\n"
    three_js = EXPORT_RE.sub("", three) + "\n" + orbit + "\n" + namespace(three)

    kit_js = io.open(KIT, encoding="utf-8").read() if KIT.exists() else ""
    care_js = io.open(CARE, encoding="utf-8").read() if CARE.exists() else ""

    for token, val in [("/*__THREE__*/", three_js), ("/*__KIT3D__*/", kit_js),
                       ("/*__CARE__*/", care_js),
                       ("/*__ENGINE__*/", "window.__boot && window.__boot();\n")]:
        if token in html:
            html = html.replace(token, val)

    # 注入 PRODUCT_DATA（主题跟随）
    prod = ROOT / "assets" / "成品CDN模板.html"
    if prod.exists():
        s = io.open(prod, encoding="utf-8").read()
        m = re.search(r"const PRODUCT_DATA\s*=\s*\{", s)
        if m:
            i = s.index("{", m.start())
            depth, j = 0, i
            while j < len(s):
                if s[j] == "{":
                    depth += 1
                elif s[j] == "}":
                    depth -= 1
                    if depth == 0:
                        break
                j += 1
            pdata = "const PRODUCT_DATA = " + s[i:j + 1] + ";\nwindow.PRODUCT_DATA = PRODUCT_DATA;\n"
            idx = html.find("<script>")
            if idx > 0:
                html = html[:idx] + "<script>\n" + pdata + "</script>\n" + html[idx:]

    io.open(OUT, "w", encoding="utf-8").write(html)
    print(f"已生成 {OUT.name}  ({OUT.stat().st_size/1024:.0f} KB)")


if __name__ == "__main__":
    main()