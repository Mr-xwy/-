"""生成工作台：以「成品CDN模板」为底座（自带 18 件零件建模 + 材质库 + 几何辅助），
   替换掉其中的场景与面板，换成车间工位 + 零件拖拽装配。

这样工作台的零件库和成品完全一致，不再是一部简化版。
"""

import io
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = ROOT / "assets" / "成品CDN模板.html"
OUT_TMPL = ROOT / "assets" / "工作台模板.html"

# ---- 从成品模板抽取需要的代码块 ----
def slice_between(s, start_marker, end_marker):
    i = s.find(start_marker)
    assert i > 0, f"找不到起点 {start_marker}"
    j = s.find(end_marker, i)
    assert j > i, f"找不到终点 {end_marker}"
    return s[i:j]


def main():
    s = io.open(BASE, encoding="utf-8").read()

    # 提取范围：纹理函数 → 零件 build 函数结束（不含渲染器/场景/灯光初始化）
    geo_start = s.find("function texCarbon()")
    assert geo_start > 0
    head = s.rfind("/* ====", 0, geo_start)
    if head > 0 and geo_start - head < 4000:
        geo_start = head

    # 终点：零件 build 函数全部定义完、且进入「场景/相机/渲染器」之前
    last_build = s.find("buildLid();", geo_start)
    assert last_build > 0
    # 往回找「场景 / 相机 / 渲染器」段落起点，截断在那里
    scene_start = s.rfind("4. 场景", geo_start, last_build)
    if scene_start > 0:
        cut = s.rfind("/* ====", geo_start, scene_start)
        parts_end = cut if cut > 0 else scene_start
    else:
        parts_end = s.find("\n", last_build) + 1

    part_code = s[geo_start:parts_end]

    print(f"抽取零件建模区：{len(part_code)//1024} KB")
    print(f"包含零件数：{part_code.count('registerPart(')}")

    io.open(ROOT / "tools" / "_extracted_parts.js", "w", encoding="utf-8").write(part_code)
    print("已写出 tools/_extracted_parts.js 供工作台引用")


if __name__ == "__main__":
    main()