"""
verify_zip.py —— 验收「skill 压缩包」本身，而非工作目录。

针对 pbl-engine-v*.zip 逐项硬验：
  1. zip 可正常读取、CRC 完整（解压不报错）
  2. 顶层结构齐全（SKILL.md / skill.json / assets / references / 模型库 / scripts / tools / eval / memory / README / CREDITS / 成品 html+docx+pptx）
  3. 不该进包的东西不存在（运行时产物 render-check-*、__pycache__、.pyc、_archive 历史脚本、demo-* 过期、shots）
  4. SKILL.md 引用的相对路径在 zip 里都存在
  5. skill.json 合法且引用文件都在 zip 里
  6. 关键成品体积在合理区间（html 1–2MB、docx/pptx 非空）

用法：python tools/verify_zip.py <路径/to/pbl-engine.zip>
退出码：0 通过；1 有缺失/多余。
"""

import io
import re
import sys
import json
import zipfile
from pathlib import Path

# 必须存在的顶层项
REQUIRED_TOP = [
    "SKILL.md", "skill.json", "README.md", "CREDITS.md",
    "assets", "references", "模型库", "scripts", "tools", "eval", "memory",
    "学生端.html", "教师端.html", "工作台.html",
    "慧瞳G1-教案.docx", "慧瞳G1-课件.pptx", "examples",
]

# 必须存在（去了顶层就是这些）
REQUIRED_ASSETS = [
    "assets/kit3d.js", "assets/关怀系统.js", "assets/成品CDN模板.html", "assets/成品内联模板.html",
    "assets/partkit.js", "assets/工程图模式.js", "assets/DIY安装系统.js",
    "assets/知识地图-3D模板.html", "assets/工作台模板.html",
    "assets/vendor/three.module.js", "assets/vendor/OrbitControls.js",
]

# 不该出现（运行时产物目录 / 缓存 / 过期 demo 产物 / 一次性脚本归档）
# 注意：精确匹配，别用宽前缀误伤 "scripts/demo-*.json"（合法示例数据）和 "render-check.mjs"（核心脚本）
FORBIDDEN_DIRS = [
    "render-check-gate", "render-check-out", "render-check-out2", "render-check-final",
    "__pycache__", "_archive",
]
FORBIDDEN_FILES = {
    "demo-成品-v3.html", "demo-教案.docx", "demo-课件.pptx", "demo-上课PPT.pptx",
    "SKILL.md.bak", "_ooxmltest.html",
}
FORBIDDEN_SUFFIX = (".pyc",)


def is_forbidden(name: str) -> str:
    """返回命中原因或空串。"""
    parts = name.split("/")
    for i, p in enumerate(parts):
        # "shots" 只禁根目录的运行时截图；examples/ 下三风格截图为合法交付物
        if p == "shots" and i == 0:
            return p
        if p in FORBIDDEN_DIRS:
            return p
    if parts[-1] in FORBIDDEN_FILES:
        return parts[-1]
    if name.endswith(FORBIDDEN_SUFFIX):
        return parts[-1]
    return ""

# 关键引用文件的扩展名（SKILL 链接可能指向这些）
LINK_EXTS = (".md", ".py", ".mjs", ".js", ".json", ".html", ".zip", ".pptx", ".docx", ".png", ".css")


def main():
    if len(sys.argv) < 2:
        print("用法: python tools/verify_zip.py <pbl-engine.zip>")
        sys.exit(2)

    zp = Path(sys.argv[1])
    if not zp.exists():
        print(f"✗ 找不到 {zp}")
        sys.exit(1)

    ok = True
    def rep(name, cond, detail=""):
        nonlocal ok
        print(f"{'✅' if cond else '❌'} {name}" + (f"  {detail}" if detail else ""))
        if not cond:
            ok = False

    # 1. 可读 + CRC
    print("══ 1/5 zip 完整性 ══")
    try:
        with zipfile.ZipFile(zp) as z:
            bad = z.testzip()
            names = z.namelist()
            top = sorted(set(n.split("/")[0] for n in names))
    except Exception as e:
        print(f"❌ zip 无法读取：{e}")
        sys.exit(1)
    rep("zip 可读、CRC 完整", bad is None, "损坏文件：" + bad if bad else "全部完整")
    print(f"   条目 {len(names)} 个 · 解压后 {sum((z.open(n) if False else None) is not None for n in [])}")
    with zipfile.ZipFile(zp) as z:
        total = sum(i.file_size for i in z.infolist())
    print(f"   体积 {total/1024/1024:.2f} MB")

    # 2. 顶层齐全
    print("\n══ 2/5 顶层结构 ══")
    missing_top = [t for t in REQUIRED_TOP if t not in top]
    rep("必备顶层项齐全", not missing_top, "缺：" + "、".join(missing_top) if missing_top else "")
    missing_assets = [a for a in REQUIRED_ASSETS if a not in names]
    rep("核心 assets 齐全", not missing_assets, "缺：" + "、".join(missing_assets) if missing_assets else "")

    # 3. 不该有的
    print("\n══ 3/5 无杂物 ══")
    extra = [n for n in names if is_forbidden(n)]
    rep("无运行时产物/缓存/过期/一次性脚本", not extra,
        ("违禁 " + str(len(extra)) + " 项：" + extra[0] + (" …" if len(extra) > 1 else "")) if extra else "")

    # 4. SKILL 链接 + skill.json 引用都在 zip 里
    print("\n══ 4/5 文档引用完整性 ══")
    fileset = set(names)
    missing_links = []
    try:
        with zipfile.ZipFile(zp) as z:
            skill = z.read("SKILL.md").decode("utf-8", errors="replace")
        for rel in re.findall(r"\]\(([^)#]+)\)", skill):
            rel = rel.strip()
            if rel.startswith("http") or rel in ("", "#"):
                continue
            # 去掉锚点、处理可能的 URL 编码
            clean = rel.split("#")[0]
            if clean and clean not in fileset and clean + "/" not in fileset:
                missing_links.append(clean)
    except KeyError:
        missing_links = ["SKILL.md 不存在"]
    rep("SKILL 链接全在包里", not missing_links, "失效：" + "、".join(missing_links[:5]) if missing_links else "")

    sj_missing = []
    try:
        with zipfile.ZipFile(zp) as z:
            sj = json.loads(z.read("skill.json").decode("utf-8"))
        refs = list(sj.get("templates", {}).values())
        for k, v in sj.get("data_contracts", {}).items():
            if isinstance(v, dict) and v.get("example", "").endswith((".json", ".html", ".md")):
                refs.append(v["example"])
        refs += sj.get("references", [])
        sj_missing = [r for r in refs if r not in fileset]
    except KeyError:
        sj_missing = ["skill.json 不存在"]
    except json.JSONDecodeError as e:
        sj_missing = [f"skill.json 非法：{e}"]
    rep("skill.json 合法且引用在包里", not sj_missing, "失效：" + "、".join(sj_missing[:5]) if sj_missing else "")

    # 5. 成品体积
    print("\n══ 5/5 成品体积 ══")
    with zipfile.ZipFile(zp) as z:
        def size_of(n):
            try:
                return z.getinfo(n).file_size
            except KeyError:
                return -1
        for n in ["学生端.html", "教师端.html"]:
            s = size_of(n)
            rep(f"{n} 100KB–2MB", 100*1024 <= s <= 2*1024*1024, f"{s/1024:.0f}KB" if s > 0 else "缺")
        for n in ["assets/成品CDN模板.html"]:
            s = size_of(n)
            rep(f"{n} 100–400KB", 100*1024 <= s <= 400*1024, f"{s/1024:.0f}KB" if s > 0 else "缺")
        for n in ["assets/成品内联模板.html"]:
            s = size_of(n)
            rep(f"{n} 1–2MB", 1024*1024 <= s <= 2*1024*1024, f"{s/1024:.0f}KB" if s > 0 else "缺")
        for n in ["慧瞳G1-教案.docx", "慧瞳G1-课件.pptx"]:
            s = size_of(n)
            rep(f"{n} 非空", s > 1000, f"{s/1024:.0f}KB" if s > 0 else "缺")

    print("\n" + ("✅ 压缩包验收通过" if ok else "❌ 压缩包有问题，先修上面标 ❌ 的项"))
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()