"""
make_docx.py —— 教案 JSON → 可直接交的 Word 教案

用法：
    python scripts/make_docx.py lesson.json 教案.docx

lesson.json 字段对齐学校教案本（缺字段会留空并提示，不编内容）：
{
  "school": "XX中学", "course": "信息科技", "session": "第 3 次",
  "topic": "自动调光阅读灯", "type": "理实一体", "hours": "2 课时（90 分钟）",
  "objectives": {"attitude": "", "knowledge": "", "skill": ""},
  "key": ["..."], "hard": ["..."], "ideology": "…",
  "resources": ["…"], "methods": ["…"],
  "flow": [{"t":"5min","step":"导入","teacher":"…","student":"…"}],
  "practice": ["…"], "homework": {"consolidate": ["…"], "preview": ["…"]},
  "board": "…", "reflection": {"effect":"", "gain":"", "lack":"", "improve":""}
}
"""

import json
import sys

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

INK = RGBColor(0x1A, 0x1D, 0x20)
ACCENT = RGBColor(0x9A, 0x64, 0x1E)
MUTED = RGBColor(0x5A, 0x62, 0x68)


def set_font(run, size=10.5, bold=False, color=INK, ea="宋体", ascii_font="Times New Roman"):
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = color
    run.font.name = ascii_font
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.insert(0, rfonts)
    rfonts.set(qn("w:ascii"), ascii_font)
    rfonts.set(qn("w:hAnsi"), ascii_font)
    rfonts.set(qn("w:eastAsia"), ea)


def cell_text(cell, text, size=10, bold=False, color=INK):
    cell.text = ""
    p = cell.paragraphs[0]
    p.paragraph_format.space_after = Pt(2)
    run = p.add_run(text)
    set_font(run, size, bold, color)


def kv_table(doc, rows, widths=(3.2, 12.6)):
    table = doc.add_table(rows=0, cols=2)
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    for key, value in rows:
        row = table.add_row()
        row.cells[0].width = Cm(widths[0])
        row.cells[1].width = Cm(widths[1])
        cell_text(row.cells[0], key, 10, True, MUTED)
        cell_text(row.cells[1], value if value else "—", 10)
    return table


def main(argv):
    if len(argv) < 3:
        print("用法: python scripts/make_docx.py lesson.json 教案.docx")
        return 2

    data = json.load(open(argv[1], encoding="utf-8"))
    doc = Document()

    section = doc.sections[0]
    section.page_width, section.page_height = Cm(21), Cm(29.7)
    section.left_margin = section.right_margin = Cm(2.2)
    section.top_margin = section.bottom_margin = Cm(2.2)

    normal = doc.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal.font.size = Pt(10.5)
    normal.paragraph_format.line_spacing = 1.4
    normal.paragraph_format.space_after = Pt(4)

    # 抬头
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run(f"{data.get('school','')}　教案")
    set_font(run, 18, True, INK, ea="微软雅黑")

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run(f"{data.get('course','')}　·　{data.get('topic','')}")
    set_font(run, 12, False, MUTED, ea="微软雅黑")

    doc.add_paragraph()

    obj = data.get("objectives", {})
    kv_table(doc, [
        ("课次 / 课题", f"{data.get('session','')}　{data.get('topic','')}"),
        ("授课类型", data.get("type", "")),
        ("课时", data.get("hours", "")),
        ("态度目标", obj.get("attitude", "")),
        ("知识目标", obj.get("knowledge", "")),
        ("技能目标", obj.get("skill", "")),
        ("教学重点", "、".join(data.get("key", []))),
        ("教学难点", "、".join(data.get("hard", []))),
        ("课程思政", data.get("ideology", "")),
        ("教学资源", "、".join(data.get("resources", []))),
        ("教学方法", "、".join(data.get("methods", []))),
    ])

    # 教学过程
    doc.add_paragraph()
    p = doc.add_paragraph()
    run = p.add_run("教学过程（含时间分配）")
    set_font(run, 12, True, ACCENT, ea="微软雅黑")

    flow = data.get("flow", [])
    table = doc.add_table(rows=1, cols=4)
    table.style = "Table Grid"
    heads = ["时间", "环节", "教师活动", "学生活动"]
    for i, h in enumerate(heads):
        cell_text(table.rows[0].cells[i], h, 9.5, True, MUTED)
    for row in flow:
        cells = table.add_row().cells
        cell_text(cells[0], row.get("t", ""), 9.5)
        cell_text(cells[1], row.get("step", ""), 9.5, True)
        cell_text(cells[2], row.get("teacher", ""), 9.5)
        cell_text(cells[3], row.get("student", ""), 9.5)

    # 训练 / 作业 / 板书
    doc.add_paragraph()
    kv_table(doc, [
        ("课堂训练", "\n".join(data.get("practice", []))),
        ("课后作业（巩固）", "\n".join(data.get("homework", {}).get("consolidate", []))),
        ("课后作业（预习）", "\n".join(data.get("homework", {}).get("preview", []))),
        ("板书设计", data.get("board", "")),
        ("教学后记", ""),
    ])

    # 教学后记四段
    refl = data.get("reflection", {})
    table = doc.add_table(rows=0, cols=2)
    table.style = "Table Grid"
    for key, label in (("effect", "教学效果"), ("gain", "教学收获"),
                       ("lack", "不足之处"), ("improve", "改进措施")):
        cells = table.add_row().cells
        cells[0].width = Cm(3.2)
        cells[1].width = Cm(12.6)
        cell_text(cells[0], label, 10, True, MUTED)
        cell_text(cells[1], refl.get(key, "") or "（课后填写）", 10)

    doc.save(argv[2])
    missing = [k for k, v in (("objectives", obj), ("flow", flow)) if not v]
    print(f"已生成 {argv[2]}" + (f"；缺字段：{missing}" if missing else ""))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
