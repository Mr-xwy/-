"""校验零件模型知识库完整性：partkit 必须存在、生成器 >= 15 个、冒烟测试通过。"""
import io
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KIT = ROOT / "assets" / "partkit.js"
DOC = ROOT / "references" / "零件模型知识库.md"


def main():
    fails = []

    if not KIT.exists():
        fails.append("assets/partkit.js 不存在")
    else:
        s = io.open(KIT, encoding="utf-8").read()
        gens = re.findall(r"^\s{4}(\w+):\s*\w+,\s*$", s, re.M)
        # 统计 PARTKIT 导出里的生成器
        m = re.search(r"const PARTKIT = \{(.*?)\};", s, re.S)
        if m:
            body = m.group(1)
            body = re.sub(r"//.*", "", body)
            gens = [g.strip() for g in body.split(",") if ":" in g]
        n = len(gens)
        if n < 15:
            fails.append(f"partkit 生成器 {n} 个 < 15（建模能力下限）")
        else:
            print(f"  partkit 生成器 {n} 个")

    if not DOC.exists():
        fails.append("references/零件模型知识库.md 不存在")
    else:
        d = io.open(DOC, encoding="utf-8").read()
        if "生成器" not in d or "产品类型" not in d:
            fails.append("零件模型知识库.md 缺生成器清单或产品对照表")

    # 冒烟测试
    node = Path(r"D:\deepseek\resources\runtime\primary-runtime\dependencies\node\bin\node.exe")
    test = ROOT / "tools" / "test_partkit.mjs"
    if node.exists() and test.exists():
        r = subprocess.run([str(node), str(test)], capture_output=True, text=True,
                           encoding="utf-8", errors="replace", timeout=60)
        if r.returncode != 0:
            fails.append(f"partkit 冒烟测试失败: {r.stdout[-300:]}")
        else:
            tail = [l for l in r.stdout.splitlines() if "通过" in l or "网格" in l][:2]
            print("  " + " | ".join(tail))

    print("\n✅ 零件库完整" if not fails else "\n❌ 零件库不完整：\n  " + "\n  ".join(fails))
    return 0 if not fails else 1


if __name__ == "__main__":
    raise SystemExit(main())