"""
run_eval.py —— 跑一批产物，输出可对比的分数表

用法：
    python eval/run_eval.py <产物目录> [--json out.json]

目录约定（每题一个子目录，名字是题号）：
    outputs/T01/{方案.md, PRODUCT_DATA.json}
    outputs/T02/{产品.html, PRODUCT_DATA.json}
    outputs/T03/{教案.docx}
    outputs/T04/{上课.pptx}

自动检查：存在性、非空壳、一致性、三维门禁（调用 render-check）、字段完整度。
人工项（教学价值 / 边界）留空，按 SCORING.md 打。
"""

import json
import os
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
TASKS = json.loads((HERE / "tasks.json").read_text(encoding="utf-8"))

NODE = os.environ.get("NODE_BIN", "node")
PY = sys.executable


def count_docx(path):
    try:
        from docx import Document
        doc = Document(path)
        chars = sum(len(p.text) for p in doc.paragraphs)
        cells = sum(len(c.text) for t in doc.tables for r in t.rows for c in r.cells)
        return chars + cells
    except Exception as exc:
        return -1


def count_pptx(path):
    try:
        from pptx import Presentation
        prs = Presentation(path)
        pages = len(prs.slides)
        pics = sum(1 for s in prs.slides for sh in s.shapes if sh.shape_type == 13)
        notes = sum(1 for s in prs.slides if s.has_notes_slide and s.notes_slide.notes_text_frame.text.strip())
        return pages, pics, notes
    except Exception:
        return -1, -1, -1


def run(cmd, cwd=None):
    try:
        p = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=180)
        return p.returncode, (p.stdout or "") + (p.stderr or "")
    except Exception as exc:
        return -1, str(exc)


def check_task(task, folder):
    result = {"id": task["id"], "name": task["name"], "checks": {}, "hard_fail": []}

    if not folder.exists():
        result["checks"]["exists"] = False
        result["hard_fail"].append("缺产物目录")
        result["verdict"] = "FAIL"
        return result

    files = {p.name: p for p in folder.iterdir() if p.is_file()}
    result["checks"]["files"] = sorted(files)

    # 一致性
    data_json = files.get("PRODUCT_DATA.json")
    if data_json:
        code, out = run([PY, str(ROOT / "scripts" / "check_consistency.py"), str(data_json)])
        result["checks"]["consistency"] = "PASS" if code == 0 else "FAIL"
        if code != 0:
            result["hard_fail"].append("一致性不过")

    # 三维门禁
    html = next((p for n, p in files.items() if n.endswith(".html")), None)
    if html and "render" in task.get("check", []):
        code, out = run([NODE, str(ROOT / "tools" / "render-check.mjs"),
                         "file:///" + str(html).replace("\\", "/"),
                         "--out", str(folder / "shots")])
        result["checks"]["render"] = "PASS" if code == 0 else "FAIL"
        result["checks"]["render_tail"] = out.strip().splitlines()[-1:] or [""]
        if code != 0:
            result["hard_fail"].append("三维门禁不过")

    # Word
    docx = next((p for n, p in files.items() if n.endswith(".docx")), None)
    if docx:
        chars = count_docx(docx)
        result["checks"]["docx_chars"] = chars
        if 0 <= chars < 1500:
            result["hard_fail"].append("教案疑似空壳（字数 < 1500）")

    # PPT
    pptx = next((p for n, p in files.items() if n.endswith(".pptx")), None)
    if pptx:
        pages, pics, notes = count_pptx(pptx)
        result["checks"].update({"pptx_pages": pages, "pptx_pics": pics, "pptx_notes": notes})
        if pages < 6:
            result["hard_fail"].append("PPT 页数不足（< 6）")
        if pics < max(1, pages // 2):
            result["hard_fail"].append("PPT 配图不足（< 半数页）")

    result["verdict"] = "FAIL" if result["hard_fail"] else "PASS"
    return result


def main(argv):
    if len(argv) < 2:
        print("用法: python eval/run_eval.py <产物目录> [--json out.json]")
        return 2

    base = Path(argv[1])
    rows = []
    for task in TASKS:
        rows.append(check_task(task, base / task["id"]))

    if "--json" in argv:
        out = argv[argv.index("--json") + 1]
        Path(out).write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")

    print("═══ 评测结果 ═══")
    passed = 0
    for r in rows:
        mark = "✅" if r["verdict"] == "PASS" else "❌"
        print(f"{mark} {r['id']} {r['name']}")
        for k, v in r["checks"].items():
            print(f"     {k}: {v}")
        for f in r["hard_fail"]:
            print("     🔴 " + f)
        passed += r["verdict"] == "PASS"
    print(f"\n通过 {passed}/{len(rows)}")
    return 0 if passed == len(rows) else 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
