"""构建信号可视化：注入 PRODUCT_DATA（只为主题/品牌跟随），纯 Canvas 2D，无 three 依赖。"""

import io
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "信号可视化模板.html"
PRODUCT = ROOT / "assets" / "成品CDN模板.html"
OUT = ROOT / "信号可视化.html"


def extract_product_data() -> str:
    s = io.open(PRODUCT, encoding="utf-8").read()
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
    html = io.open(SRC, encoding="utf-8").read()
    pdata = extract_product_data()

    # 在第一个 <script> 之前插入 PRODUCT_DATA
    idx = html.find("<script>")
    assert idx > 0, "找不到 <script>"
    html = html[:idx] + "<script>\n" + pdata + "</script>\n" + html[idx:]

    io.open(OUT, "w", encoding="utf-8").write(html)
    print(f"已生成 {OUT.name}  ({OUT.stat().st_size/1024:.0f} KB)")


if __name__ == "__main__":
    main()