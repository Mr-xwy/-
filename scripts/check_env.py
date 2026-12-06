"""
check_env.py —— 先探环境，再决定走哪条路

用法：
    python scripts/check_env.py            # 打印能力矩阵
    python scripts/check_env.py --json     # 机器可读

退出码：0 = 全部能力可用；1 = 有降级项（仍可交付，只是少某种格式）
"""

import importlib
import json
import os
import shutil
import sys

CAPS = [
    {
        "key": "docx",
        "name": "教案 Word（.docx）",
        "need": "python-docx",
        "module": "docx",
        "fallback": "输出 Markdown 教案（可直接粘进 Word）",
        "install": "pip install python-docx",
    },
    {
        "key": "pptx",
        "name": "上课 PPT（.pptx）",
        "need": "python-pptx",
        "module": "pptx",
        "fallback": "输出可打印的 HTML 逐页讲义（浏览器 Ctrl+P 存 PDF）",
        "install": "pip install python-pptx",
    },
    {
        "key": "image",
        "name": "PPT 嵌图（等比缩放）",
        "need": "Pillow",
        "module": "PIL",
        "fallback": "图片按 16:9 硬放，可能轻微变形",
        "install": "pip install Pillow",
    },
    {
        "key": "xlsx",
        "name": "成绩统计（.xlsx）",
        "need": "openpyxl",
        "module": "openpyxl",
        "fallback": "输出 CSV",
        "install": "pip install openpyxl",
    },
]

EXTERNALS = [
    {"key": "node", "name": "三维验收 render-check", "need": "Node.js ≥ 18", "probe": "node"},
    {"key": "chrome", "name": "无头截图 / 渲染", "need": "Chrome 或 Edge", "probe": "chrome"},
]


def has_module(name):
    try:
        importlib.import_module(name)
        return True
    except Exception:
        return False


def find_chrome():
    for p in (
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        "/usr/bin/google-chrome",
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    ):
        if os.path.exists(p):
            return p
    return shutil.which("chrome") or shutil.which("chromium") or ""


def main(argv):
    report = {"python": sys.version.split()[0], "pythonPath": sys.executable,
              "capabilities": [], "externals": []}
    degraded = 0

    for cap in CAPS:
        ok = has_module(cap["module"])
        report["capabilities"].append({**cap, "available": ok})
        if not ok:
            degraded += 1

    for ext in EXTERNALS:
        if ext["probe"] == "node":
            found = shutil.which("node") or ""
        else:
            found = find_chrome()
        report["externals"].append({**ext, "available": bool(found), "path": found})
        if not found:
            degraded += 1

    if "--json" in argv:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        print("═══ 环境能力矩阵 ═══")
        print(f"Python {report['python']}  ({report['pythonPath']})")
        print()
        for c in report["capabilities"]:
            mark = "✅" if c["available"] else "⚠️ "
            print(f"{mark} {c['name']:<20} 需要 {c['need']}")
            if not c["available"]:
                print(f"      ↳ 降级：{c['fallback']}")
                print(f"      ↳ 安装：{c['install']}")
        print()
        for e in report["externals"]:
            mark = "✅" if e["available"] else "⚠️ "
            print(f"{mark} {e['name']:<20} 需要 {e['need']}")
            if e["available"]:
                print(f"      ↳ 路径：{e['path']}")
            else:
                print("      ↳ 无此项时：跳过三维门禁与截图，改用人工看图")
        print()
        print("结论：" + ("全部可用" if degraded == 0 else f"{degraded} 项降级，可按降级路径交付"))

    return 0 if degraded == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
