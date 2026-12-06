"""知识地图三风格构建：把 __DEFAULT_STYLE__ 换成目标风格，产出三个文件。"""

import io
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "知识地图.html"

NAMES = {"picture": "知识地图-绘本.html", "real": "知识地图-写实.html", "sao": "知识地图-SAO.html"}


def build(style: str) -> Path:
    html = io.open(SRC, encoding="utf-8").read()
    assert "__DEFAULT_STYLE__" in html, "模板里没有 __DEFAULT_STYLE__ 占位"
    out = ROOT / NAMES[style]
    io.open(out, "w", encoding="utf-8").write(html.replace("__DEFAULT_STYLE__", style))
    print(f"已生成 {out.name}  ({out.stat().st_size/1024:.0f} KB)  默认风格={style}")
    return out


if __name__ == "__main__":
    styles = ["picture", "real", "sao"] if "--all" in sys.argv else [sys.argv[1] if len(sys.argv) > 1 else "picture"]
    for s in styles:
        build(s)
