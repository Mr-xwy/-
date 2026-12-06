"""
package.py —— 打「干净的 skill 压缩包」，打完自动 verify_zip 验收。

职责：
  1. 排除运行时产物 / 缓存 / 历史一次性脚本 / 过期 demo / 截图
  2. 打出 pbl-engine-v<N>.zip
  3. 自动跑 verify_zip 验收，不过就 Fail

用法：python tools/package.py [版本号，默认 v9]
"""

import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# 这些目录/文件【不进交付包】
EXCLUDE_DIRS = {
    "tools/_archive",          # 28 个历史一次性脚本（迁移痕迹，git/工作目录里有，不进包）
    "__pycache__",             # Python 缓存
    "render-check-gate",       # 闸门运行时截图
    "render-check-out", "render-check-out2", "render-check-final",
    "_ooxmltest.html",
    ".git", ".idea", ".vscode",
}

EXCLUDE_FILES = {
    "demo-成品-v3.html", "demo-教案.docx", "demo-课件.pptx", "demo-上课PPT.pptx",
    "SKILL.md.bak",
}

EXCLUDE_SUFFIX = (".pyc",)


def should_include(root: Path, name: str) -> bool:
    rel = (root / name)
    for d in EXCLUDE_DIRS:
        if str(rel).replace("\\", "/").startswith(d + "/") or name == d:
            return False
    if name in EXCLUDE_FILES:
        return False
    if name.endswith(EXCLUDE_SUFFIX):
        return False
    return True


def collect(version):
    """递归收集应入包的文件，返回 (zip名, [(arcname, filepath)])"""
    entries = []
    for p in sorted(ROOT.rglob("*")):
        if p.is_dir():
            continue
        # 相对 ROOT 的路径
        rel = p.relative_to(ROOT)
        rels = str(rel).replace("\\", "/")
        # 逐段检查是否命中排除目录
        skip = False
        parts = rels.split("/")
        for i in range(len(parts)):
            prefix = "/".join(parts[:i + 1])
            # "shots" 只排除根目录下的运行时截图；examples/ 里的三风格截图要保留
            if parts[i] == "shots" and i == 0:
                skip = True
                break
            if prefix in EXCLUDE_DIRS or parts[i] in EXCLUDE_DIRS:
                skip = True
                break
        if skip:
            continue
        if rel.name in EXCLUDE_FILES or rels in EXCLUDE_FILES:
            continue
        if rel.name.endswith(EXCLUDE_SUFFIX):
            continue
        entries.append((rels, p))

    zipname = ROOT.parent / f"pbl-engine-{version}.zip"
    return zipname, entries


def main():
    version = sys.argv[1] if len(sys.argv) > 1 else "v9"

    def safe_run(cmd, timeout=600):
        try:
            return subprocess.run(cmd, timeout=timeout)
        except subprocess.TimeoutExpired:
            print(f"[卡死] {cmd[0]} 超过 {timeout}s 未返回")
            return None

    # 先跑工作目录全套闸门（8 层）
    print("—— 第 1 段：工作目录 8 层闸门 check_all ——")
    r1 = safe_run([sys.executable, str(ROOT / "tools" / "check_all.py")])
    if r1 is None or r1.returncode != 0:
        print("\n工作目录未过闸门，停止打包。")
        sys.exit(1 if r1 is None else r1.returncode)

    zipname, entries = collect(version)
    print(f"\n—— 第 2 段：打包 {zipname.name}（{len(entries)} 个文件）——")
    with zipfile.ZipFile(zipname, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for arc, fp in entries:
            z.write(fp, arc)
    mb = zipname.stat().st_size / 1024 / 1024
    print(f"  完成，{mb:.2f} MB")

    # 第 3 段：验包（第 9 层）
    print("\n—— 第 3 段：压缩包验收 verify_zip ——")
    r2 = safe_run([sys.executable, str(ROOT / "tools" / "verify_zip.py"), str(zipname)])
    sys.exit(0 if r2 is not None and r2.returncode == 0 else 1)


if __name__ == "__main__":
    main()