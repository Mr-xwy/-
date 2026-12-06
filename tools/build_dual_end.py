"""生成学生端 + 教师端两份独立入口（同一套一体化，注入 data-default-role）。"""

import io
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOCAL = ROOT / "assets" / "vendor"
VENDOR = LOCAL if (LOCAL / "three.module.js").exists() else Path(r"D:\deepseek\os-3d\vendor")
SRC = ROOT / "assets" / "一体化模板.html"
KIT = ROOT / "assets" / "kit3d.js"
CARE = ROOT / "assets" / "关怀系统.js"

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


def build(role: str, out_name: str):
    three = io.open(VENDOR / "three.module.js", encoding="utf-8").read()
    orbit = io.open(VENDOR / "OrbitControls.js", encoding="utf-8").read()
    kit = io.open(KIT, encoding="utf-8").read()
    care = io.open(CARE, encoding="utf-8").read()
    html = io.open(SRC, encoding="utf-8").read()

    orbit = IMPORT_RE.sub("", orbit, count=1)
    orbit = ORBIT_EXPORT_RE.sub("", orbit)
    orbit = "const OrbitControls = (function () {\n" + orbit + "\nreturn OrbitControls;\n})();\n"
    three_js = EXPORT_RE.sub("", three) + "\n" + orbit + "\n" + namespace(three)

    for token in ("/*__THREE__*/", "/*__KIT3D__*/", "/*__CARE__*/", "/*__ENGINE__*/"):
        assert token in html, f"模板缺 {token}"

    html = (html.replace("/*__THREE__*/", three_js)
                .replace("/*__KIT3D__*/", kit)
                .replace("/*__CARE__*/", care)
                .replace("/*__ENGINE__*/", "window.__boot();\n"))

    # 注入默认角色
    html = html.replace('<body data-style="real" data-page="product">',
                        f'<body data-style="real" data-page="product" data-default-role="{role}">')
    # roleGate 默认跳过：body 带默认角色时，首屏不弹（由 resolveRole 识别 data-default-role）

    out = ROOT / out_name
    io.open(out, "w", encoding="utf-8").write(html)
    print(f"已生成 {out_name}  ({out.stat().st_size/1024:.0f} KB)  默认角色={role}")


if __name__ == "__main__":
    build("student", "学生端.html")
    build("teacher", "教师端.html")