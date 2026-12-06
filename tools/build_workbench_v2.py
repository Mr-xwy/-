"""构建工作台：
   1) 注入 19 件零件的完整建模代码（从成品模板抽取，与成品完全一致）
   2) three / kit3d / PRODUCT_DATA 内联
   3) 替换场景为车间工位

零件代码段落依赖 scene/root/THREE，工作台里统一指向 kit 的场景。
"""

import io
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOCAL = ROOT / "assets" / "vendor"
VENDOR = LOCAL if (LOCAL / "three.module.js").exists() else Path(r"D:\deepseek\os-3d\vendor")
SRC = ROOT / "assets" / "工作台模板.html"
PARTS_JS = ROOT / "tools" / "_extracted_parts.js"
KIT = ROOT / "assets" / "kit3d.js"
PRODUCT = ROOT / "assets" / "成品CDN模板.html"
OUT = ROOT / "工作台.html"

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
    s = io.open(PRODUCT, encoding="utf-8").read()
    m = re.search(r"const PRODUCT_DATA\s*=\s*\{", s)
    assert m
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
    parts = io.open(PARTS_JS, encoding="utf-8").read()
    pdata = extract_product_data()

    orbit = IMPORT_RE.sub("", orbit, count=1)
    orbit = ORBIT_EXPORT_RE.sub("", orbit)
    orbit = "const OrbitControls = (function () {\n" + orbit + "\nreturn OrbitControls;\n})();\n"
    three_js = EXPORT_RE.sub("", three) + "\n" + orbit + "\n" + namespace(three)

    # 零件代码里的 scene/root 指向 kit 的场景根
    # 剔除成品模板自带的场景/根节点声明（工作台用自己的）
    parts_clean = re.sub(r"^const scene = new THREE\.Scene\(\);\s*$", "", parts, flags=re.M)
    parts_clean = re.sub(r"^const root = new THREE\.Group\(\);\s*$", "", parts_clean, flags=re.M)
    # 剔除成品模板自己的场景设置（背景/雾/相机/灯光/渲染器都已由 kit 提供）
    # 剔除成品模板里的 DOM/场景初始化（工作台自有）
    for line_pat in [
        'const canvas = $("#c");',
        "const canvas = $('#c');",
        'const scene = new THREE.Scene();',
        'const root = new THREE.Group();',
    ]:
        parts_clean = "\n".join(l for l in parts_clean.split("\n") if line_pat not in l)

    for pat in [
        r"^scene\.background = .*?;\s*$",
        r"^scene\.fog = .*?;\s*$",
        r"^const camera = new THREE\.PerspectiveCamera.*?;\s*$",
        r"^const renderer = new THREE\.WebGLRenderer.*?;\s*$",
    ]:
        parts_clean = re.sub(pat, "", parts_clean, flags=re.M)

    parts_wrapped = (
        "/* ===== 19 件零件完整建模（从成品模板抽取，与成品一致） ===== */\n"
        "function __buildParts(PARTS_root, PARTS_scene) {\n"
        "  var scene = PARTS_scene, root = PARTS_root;\n"
        + parts_clean +
        "\n  /* 依次构建全部零件 */\n"
        "  buildShell(); buildCarbon(); buildTray(); buildGrid(); buildPcb();\n"
        "  buildEsp32(); buildOled(); buildRtc(); buildBatt(); buildBattBox();\n"
        "  buildPower(); buildUsb(); buildBuzzer(); buildLed(); buildSensor();\n"
        "  buildBtn(); buildScrew(); buildLid();\n"
        "  return PARTS;\n"
        "}\n"
    )

    partkit_js = io.open(ROOT / "assets" / "partkit.js", encoding="utf-8").read()
    diy_js = io.open(ROOT / "assets" / "DIY安装系统.js", encoding="utf-8").read()

    for token, val in [("/*__THREE__*/", three_js), ("/*__KIT3D__*/", kit),
                       ("/*__PRODUCT__*/", pdata), ("/*__PARTS__*/", parts_wrapped),
                       ("/*__PARTKIT__*/", partkit_js), ("/*__DIY__*/", diy_js),
                       ("/*__ENGINE__*/", "window.__boot && window.__boot();\n")]:
        if token in html:
            html = html.replace(token, val)
        elif token in ("/*__PARTS__*/", "/*__PARTKIT__*/", "/*__DIY__*/"):
            raise SystemExit(f"模板缺 {token} 占位符")

    io.open(OUT, "w", encoding="utf-8").write(html)
    print(f"已生成 {OUT.name}  ({OUT.stat().st_size/1024:.0f} KB)")


if __name__ == "__main__":
    main()