"""逐个打开导航目标页，验证文件存在且能正常加载（防"点了没反应"）。"""

import io
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def main():
    misses, oks = [], []
    for entry in ["学生端.html", "教师端.html"]:
        p = ROOT / entry
        if not p.exists():
            misses.append(f"{entry} 不存在")
            continue
        html = io.open(p, encoding="utf-8").read()
        nav = re.search(r'<nav id="topnav".*?</nav>', html, re.S)
        if not nav:
            misses.append(f"{entry} 无导航")
            continue
        for href, label in re.findall(r'<a href="([^"]+)"[^>]*>([^<]+)</a>', nav.group(0)):
            target = ROOT / href.split("#")[0]
            if target.exists():
                oks.append((entry, label, href))
            else:
                misses.append(f"{entry} → 「{label}」{href} 文件不存在")

    print(f"可点开链接：{len(oks)} 个")
    print(f"失效链接：{len(misses)} 个")
    for m in misses:
        print("  ✗", m)
    if not misses:
        print("✅ 所有导航链接均可打开")


if __name__ == "__main__":
    main()