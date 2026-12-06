"""从「成品CDN模板.html」生成内联离线版：同一套 HTML/JS，只把 three 的加载方式换成内联。

思路：CDN 模板用 `await loadLibs()` 拿 [THREE, OrbitControls]。
内联版只需把 loadLibs() 的实现替换为「返回已内联的全局 THREE 与 OrbitControls」，
其余所有业务代码（9 tab / 浅读深读 / 知识库引用 / 淘宝链接 / 数据岛）原样保留。
"""

import io
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOCAL = ROOT / "assets" / "vendor"
VENDOR = LOCAL if (LOCAL / "three.module.js").exists() else Path(r"D:\deepseek\os-3d\vendor")
SRC = ROOT / "assets" / "成品CDN模板.html"
OUT = ROOT / "assets" / "成品内联模板.html"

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
    return ("const __THREE_NS = {\n  " + ",\n  ".join(items) + "\n};\n"
            "window.__THREE_NS = __THREE_NS;\nwindow.__ORBIT__ = OrbitControls;\n")


def main():
    three = io.open(VENDOR / "three.module.js", encoding="utf-8").read()
    orbit = io.open(VENDOR / "OrbitControls.js", encoding="utf-8").read()
    html = io.open(SRC, encoding="utf-8").read()

    orbit = IMPORT_RE.sub("", orbit, count=1)
    orbit = ORBIT_EXPORT_RE.sub("", orbit)
    orbit = "const OrbitControls = (function () {\n" + orbit + "\nreturn OrbitControls;\n})();\n"
    three_js = EXPORT_RE.sub("", three) + "\n" + orbit + "\n" + namespace(three)

    # 1) 删掉 importmap（内联版不需要）
    html = re.sub(r'<script type="importmap">.*?</script>', '', html, flags=re.S)

    # 2) 在 <body> 后插入内联引擎（普通 script，非 module）
    engine_block = (
        '<script>\n/* ===== 内联 three.js + OrbitControls（离线版，无需网络） ===== */\n'
        + three_js +
        '\n</script>\n'
    )
    html = re.sub(r'(<body[^>]*>)', r'\1\n' + engine_block.replace('\\', r'\\'), html, count=1)

    # 3) 把 loadLibs() 换成直接返回内联对象
    old_load = re.search(r'async function loadLibs\(\)\s*\{.*?\n\}\n', html, re.S)
    assert old_load, "找不到 loadLibs()"
    new_load = '''async function loadLibs() {
  // 内联离线版：three.js 已随页面打包，直接返回，不走任何 CDN
  if (!window.__THREE_NS || !window.__ORBIT__) {
    throw new Error("内联引擎缺失");
  }
  return [window.__THREE_NS, window.__ORBIT__];
}
'''
    html = html[:old_load.start()] + new_load + html[old_load.end():]

    io.open(OUT, "w", encoding="utf-8").write(html)
    print(f"已生成 {OUT.name}  ({OUT.stat().st_size/1024:.0f} KB)")


if __name__ == "__main__":
    main()