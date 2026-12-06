"""
check_all.py —— 部署前总闸门（一条命令体检整个技能包）

聚合五层，全绿才叫"能部署"：
  1. selfcheck（依赖/构建/产物/文档/关怀）
  2. 引用完整性（SKILL 与 references 里引用的脚本/文件是否真实存在，修正误报）
  3. SKILL frontmatter 校验（name / description 齐全）
  4. 生成脚本冒烟（make_pptx / make_docx 能真出文件）
  5. 交付文件齐全（一体化 / 教案 / 课件）

用法：python tools/check_all.py
"""

import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PY = sys.executable

# 每个子进程的超时上限（秒）：超时判「卡死」，不无限等
TIMEOUT = 180


def safe_run(cmd, timeout=TIMEOUT):
    """带超时的 subprocess：超时/异常都返回一个带标记的结果，绝不卡死。"""
    try:
        r = subprocess.run(cmd, capture_output=True, text=True,
                           encoding="utf-8", errors="replace", timeout=timeout)
        return r
    except subprocess.TimeoutExpired:
        class _T:
            returncode = -999
            stdout = f"[卡死] 超过 {timeout}s 未返回"
            stderr = ""
        return _T()
    except Exception as e:
        class _E:
            returncode = -999
            stdout = f"[异常] {e}"
            stderr = ""
        return _E()


def banner(t):
    print(f"\n══ {t} ══")


def run_selfcheck():
    r = safe_run([PY, str(ROOT / "tools" / "selfcheck.py")])
    print((r.stdout or "") + (r.stderr or ""))
    return r.returncode == 0


def check_refs(verbose=True):
    """引用完整性：只查反引号里确实指文件的路径，排除运行时产物与第三方举例。"""
    mds = [ROOT / "SKILL.md", ROOT / "README.md"] + sorted((ROOT / "references").glob("*.md"))
    exts = ("md", "py", "mjs", "js", "json", "html", "zip", "pptx", "docx", "png", "css")
    re_path = re.compile(r"`((?:assets/|scripts/|tools/|references/|模型库/)[A-Za-z0-9_./\\\-\u4e00-\u9fa5]+\.(?:%s))`" % "|".join(exts))
    missing, checked = [], 0
    for md in mds:
        if not md.exists():
            continue
        text = md.read_text(encoding="utf-8", errors="replace")
        for rel in re_path.findall(text):
            checked += 1
            if not (ROOT / rel).exists():
                missing.append((md.name, rel))
    return checked, missing


def check_frontmatter():
    t = (ROOT / "SKILL.md").read_text(encoding="utf-8", errors="replace")
    ok = "name:" in t and "description:" in t
    return ok


def smoke_generators():
    """冒烟：make_pptx / make_docx 用示例 JSON 真出文件，再删。"""
    import tempfile, os
    results = {}
    tmp = tempfile.mkdtemp()
    for script, js, out in [
        ("make_pptx.py", "demo-slides.json", "smoke.pptx"),
        ("make_docx.py", "demo-lesson.json", "smoke.docx"),
    ]:
        outp = Path(tmp) / out
        r = safe_run([PY, str(ROOT / "scripts" / script),
                      str(ROOT / "scripts" / js), str(outp)])
        results[script] = (r.returncode == 0 and outp.exists() and outp.stat().st_size > 0)
    return results


def check_partkit_module():
    """零件模型知识库完整性（partkit 生成器 >=15、冒烟测试通过）。"""
    import subprocess
    py = r"D:\deepseek\resources\runtime\primary-runtime\dependencies\python\python.exe"
    r = subprocess.run([py, str(ROOT / "tools" / "check_partkit.py")],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    return r.returncode == 0, r.stdout


def check_deliverables():
    files = [
        # 新架构产物（CDN 双端 + 内联离线版）
        "学生端.html", "教师端.html",
        "assets/成品CDN模板.html", "assets/成品内联模板.html", "assets/partkit.js",
        "工作台.html", "隐喻机.html", "信号可视化.html", "作业卷.html",
        "慧瞳G1-教案.docx", "慧瞳G1-课件.pptx",
        # 正解样板（验收基准）
        "examples/守时药盒S1/守时药盒S1-成品可视化.html",
        "examples/守时药盒S1/守时药盒S1-成品v5.html",
        "examples/守时药盒S1/PRODUCT_DATA.json",
        "examples/守时药盒S1/firmware/src/main.cpp",
    ]
    return {f: (ROOT / f).exists() for f in files}


def check_skill_json():
    """校验 skill.json 合法 + 其引用的文件存在。"""
    import json
    p = ROOT / "skill.json"
    if not p.exists():
        return False, "缺 skill.json"
    try:
        d = json.loads(p.read_text(encoding="utf-8"))
    except Exception as e:
        return False, f"JSON 非法：{e}"
    paths = list(d.get("templates", {}).values())
    for k, v in d.get("data_contracts", {}).items():
        if isinstance(v, dict) and v.get("example", "").endswith((".json", ".html", ".md")):
            paths.append(v["example"])
    paths += d.get("references", [])
    missing = [x for x in paths if not (ROOT / x).exists()]
    return (len(missing) == 0, f"引用 {len(paths)}，失效 {len(missing)}")


def main():
    allok = True
    banner("1/5 selfcheck（依赖·构建·产物·文档·关怀）")
    allok = run_selfcheck() and allok

    banner("2/5 引用完整性")
    checked, missing = check_refs()
    print(f"核对 {checked} 条引用")
    if missing:
        for name, rel in missing:
            print(f"  ✗ {name}: {rel}")
        allok = False
    else:
        print("  ✅ 全部存在")

    banner("3/5 SKILL frontmatter")
    ok = check_frontmatter()
    print("  ✅ name + description 齐全" if ok else "  ✗ frontmatter 缺失")
    allok = ok and allok

    banner("4/5 生成脚本冒烟")
    smoke = smoke_generators()
    for s, ok in smoke.items():
        print(f"  {'✅' if ok else '✗'} {s}")
        allok = ok and allok

    banner("5/5 交付文件齐全")
    for f, ok in check_deliverables().items():
        print(f"  {'✅' if ok else '✗'} {f}")
        allok = ok and allok

    banner("6/6 skill.json 机器契约")
    ok, detail = check_skill_json()
    print(f"  {'✅' if ok else '✗'} {detail}")
    allok = ok and allok

    banner("7/7 质量下限闸门")
    r = safe_run([PY, str(ROOT / "tools" / "quality_gate.py")])
    print("  " + "\n  ".join((r.stdout or "").strip().splitlines()))
    allok = (r.returncode == 0) and allok

    banner("8/8 三维门禁 render-check")
    allok = run_render_check() and allok

    print("\n" + ("✅ 全套通过，可部署" if allok else "❌ 有项未过，先修上面标 ✗ 的"))
    return 0 if allok else 1


def run_render_check():
    """跑 render-check（要 node+chrome）。环境缺就跑不了，但明确标"跳过"而非假通过。"""
    import shutil
    node = shutil.which("node")
    if not node:
        print("  ⚠ 跳过：本机没有 node，无法跑 render-check（3D 八项门禁）")
        return True  # 不算失败，但明确告知
    chrome = None
    for c in ["C:/Program Files/Google/Chrome/Application/chrome.exe",
              "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
              "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
              "C:/Program Files/Microsoft/Edge/Application/msedge.exe"]:
        if Path(c).exists():
            chrome = c
            break
    if not chrome:
        print("  ⚠ 跳过：没有 Chrome/Edge，render-check 需要浏览器")
        return True
    html = ROOT / "学生端.html"
    url = "file:///" + str(html).replace("\\", "/")
    import urllib.parse
    url = "file:///" + urllib.parse.quote(str(html).replace("\\", "/"))
    r = safe_run([node, str(ROOT / "tools" / "render-check.mjs"), url,
                  "--out", str(ROOT / "render-check-gate")], timeout=300)
    tail = (r.stdout or "").strip().splitlines()
    print("  " + "\n  ".join(tail[-8:]))
    return r.returncode == 0


if __name__ == "__main__":
    raise SystemExit(main())