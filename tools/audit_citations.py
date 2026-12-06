"""核对成品里的知识库引用是否真实存在于 references/（防"引用造假"）。"""

import io
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TPL = ROOT / "assets" / "成品CDN模板.html"
REFS = ROOT / "references"

REF_FILES = {
    "MAT": ["物料价格库.md"],
    "CS": ["代码规范库.md"],
    "hw": ["硬件型号库.md"],
    "ERR": ["错误案例库.md"],
    "TC": ["测试用例库.md"],
    "模板": ["代码模板库.md"],
}


def load_ref_ids():
    """从各知识库文件里抽取真实存在的条目编号。"""
    ids = {"MAT": set(), "CS": set(), "hw": set(), "ERR": set(), "TC": set(), "模板": set()}
    for kind, files in REF_FILES.items():
        for fn in files:
            p = REFS / fn
            if not p.exists():
                continue
            t = io.open(p, encoding="utf-8", errors="replace").read()
            if kind == "MAT":
                ids[kind] |= set(re.findall(r"MAT-\d+", t))
            elif kind == "CS":
                ids[kind] |= set(re.findall(r"CS-\d+", t))
            elif kind == "hw":
                ids[kind] |= set(re.findall(r"hw-[a-z0-9][a-z0-9-]*", t))
            elif kind == "ERR":
                ids[kind] |= set(re.findall(r"ERR-\d+", t))
            elif kind == "TC":
                ids[kind] |= set(re.findall(r"TC-[A-Za-z0-9-]+", t))
            elif kind == "模板":
                # 模板库标题写法是 "### 21. xxx"，取编号
                ids[kind] |= set(re.findall(r"^###\s*(\d+)\.", t, re.M))
    return ids


def main():
    tpl = io.open(TPL, encoding="utf-8").read()
    ref_ids = load_ref_ids()

    used = {
        "MAT": sorted(set(re.findall(r"MAT-\d+", tpl))),
        "CS": sorted(set(re.findall(r"CS-\d+", tpl))),
        "hw": sorted(set(re.findall(r"hw-[a-z0-9][a-z0-9-]*", tpl))),
        "ERR": sorted(set(re.findall(r"ERR-\d+", tpl))),
        "TC": sorted(set(re.findall(r"TC-[A-Za-z0-9-]+", tpl))),
        "模板": sorted(set(re.findall(r"模板\s*(\d+)", tpl)), key=lambda x: int(x)),
    }

    print("类别  成品引用  知识库实有  失效(成品有库里无)")
    print("-" * 62)
    total_ok, total_bad = 0, 0
    for k in ["MAT", "CS", "hw", "ERR", "TC", "模板"]:
        have = ref_ids[k]
        u = used[k]
        if k == "模板":
            bad = [x for x in u if x not in have]
        else:
            bad = [x for x in u if x not in have]
        ok = len(u) - len(bad)
        total_ok += ok
        total_bad += len(bad)
        print(f"{k:4}  {len(u):8}  {len(have):9}  {len(bad)}")
        if bad:
            print(f"       失效: {', '.join(bad[:12])}")

    print("-" * 62)
    print(f"合计：有效引用 {total_ok} 个，失效 {total_bad} 个")


if __name__ == "__main__":
    main()