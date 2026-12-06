"""构建工作台：three + kit3d 内联进单文件 工作台.html。"""

import io
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOCAL = ROOT / "assets" / "vendor"
VENDOR = LOCAL if (LOCAL / "three.module.js").exists() else Path(r"D:\deepseek\os-3d\vendor")
SRC = ROOT / "assets" / "工作台模板.html"
KIT = ROOT / "assets" / "kit3d.js"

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


def extract_product_data() -> str:
    """从正解样板的成品模板里抽出 PRODUCT_DATA 数据块，供工作台同源使用。"""
    src = ROOT / "assets" / "成品CDN模板.html"
    s = io.open(src, encoding="utf-8").read()
    m = re.search(r"const PRODUCT_DATA\s*=\s*\{", s)
    assert m, "成品CDN模板 里找不到 PRODUCT_DATA"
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
    return "const PRODUCT_DATA = " + s[i:j + 1] + ";\nwindow.PRODUCT_DATA = PRODUCT_DATA;\n"


def main():
    three = io.open(VENDOR / "three.module.js", encoding="utf-8").read()
    orbit = io.open(VENDOR / "OrbitControls.js", encoding="utf-8").read()
    kit = io.open(KIT, encoding="utf-8").read()
    html = io.open(SRC, encoding="utf-8").read()
    pdata = extract_product_data()

    orbit = IMPORT_RE.sub("", orbit, count=1)
    orbit = ORBIT_EXPORT_RE.sub("", orbit)
    orbit = "const OrbitControls = (function () {\n" + orbit + "\nreturn OrbitControls;\n})();\n"
    three_js = EXPORT_RE.sub("", three) + "\n" + orbit + "\n" + namespace(three)

    for token in ("/*__THREE__*/", "/*__KIT3D__*/", "/*__PRODUCT__*/", "/*__ENGINE__*/"):
        assert token in html, f"模板缺 {token}"

    html = (html.replace("/*__THREE__*/", three_js)
                .replace("/*__KIT3D__*/", kit)
                .replace("/*__PRODUCT__*/", pdata)
                .replace("/*__ENGINE__*/", "window.__boot && window.__boot();\n"))

    out = ROOT / "工作台.html"
    io.open(out, "w", encoding="utf-8").write(html)
    print(f"已生成 {out.name}  ({out.stat().st_size/1024:.0f} KB)")


if __name__ == "__main__":
    main()