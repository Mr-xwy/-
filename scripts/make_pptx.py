"""
make_pptx.py —— 把教案直接变成可编辑 PPT（不依赖任何外部技能）

为什么自带：原技能包的 PPT 生成是"调用本机 ppt-generator 技能的脚本"，
一旦那台机器没装这个技能，就只能退回 Markdown 大纲——用户要的 .pptx 就没了。
这个脚本只依赖 python-pptx，输入 slides.json，输出 .pptx，图从本作品的截图里取。

用法：
    python scripts/make_pptx.py slides.json 输出.pptx

slides.json 结构：
{
  "theme": "dark" | "light",
  "footer": "显影PBL引擎",
  "slides": [
    {"type":"cover",  "title":"…", "subtitle":"…", "meta":"…"},
    {"type":"section","title":"感知层", "index":"02"},
    {"type":"bullets","title":"…", "items":["a","b"], "note":"讲稿"},
    {"type":"two_col","title":"…", "left":{"h":"难点","items":["…"]}, "right":{"h":"做法","items":["…"]}},
    {"type":"table",  "title":"…", "head":["A","B"], "rows":[["1","2"]]},
    {"type":"image",  "title":"…", "image":"shots/01.png", "caption":"…"},
    {"type":"quote",  "text":"…", "by":"…"},
    {"type":"summary","title":"…", "points":["…"], "conclusion":"…"},
    {"type":"end",    "title":"谢谢", "subtitle":"…"}
  ]
}
"""

import json
import os
import sys

try:
    from pptx import Presentation
    from pptx.dml.color import RGBColor
    from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
    from pptx.util import Emu, Pt
    PPTX_OK = True
except Exception:                      # 缺 python-pptx：走 HTML 讲义降级
    PPTX_OK = False

W, H = Emu(12192000), Emu(6858000) if PPTX_OK else (0, 0)     # 16:9
MARGIN = Emu(835660)

THEMES = {
    "dark": {
        "bg": RGBColor(0x0B, 0x0E, 0x12), "panel": RGBColor(0x16, 0x1C, 0x23),
        "ink": RGBColor(0xEE, 0xF3, 0xF6), "muted": RGBColor(0x93, 0xA1, 0xAB),
        "accent": RGBColor(0xE0, 0xA8, 0x66), "line": RGBColor(0x2A, 0x32, 0x3A)
    },
    "light": {
        "bg": RGBColor(0xFA, 0xFB, 0xFC), "panel": RGBColor(0xF1, 0xF4, 0xF6),
        "ink": RGBColor(0x1A, 0x1F, 0x24), "muted": RGBColor(0x5F, 0x6B, 0x74),
        "accent": RGBColor(0xB4, 0x71, 0x1F), "line": RGBColor(0xDD, 0xE3, 0xE8)
    }
}

FONT = "微软雅黑"
FONT_MONO = "Consolas"


def fill(shape, color):
    shape.fill.solid()
    shape.fill.fore_color.rgb = color
    shape.line.fill.background()


def textbox(slide, x, y, w, h):
    box = slide.shapes.add_textbox(x, y, w, h)
    tf = box.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = 0
    tf.margin_top = tf.margin_bottom = 0
    return box, tf


def para(tf, text, size, color, bold=False, font=FONT, space_after=6, first=False, align=None):
    p = tf.paragraphs[0] if first else tf.add_paragraph()
    p.space_after = Pt(space_after)
    if align is not None:
        p.alignment = align
    run = p.add_run()
    run.text = text
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.name = font
    run.font.color.rgb = color
    return p


def background(slide, theme):
    bg = slide.shapes.add_shape(1, 0, 0, W, H)
    fill(bg, theme["bg"])
    bg.line.fill.background()
    slide.shapes._spTree.remove(bg._element)
    slide.shapes._spTree.insert(2, bg._element)


def accent_bar(slide, theme, x, y, w=Emu(640080), h=Emu(36576)):
    bar = slide.shapes.add_shape(1, x, y, w, h)
    fill(bar, theme["accent"])


def header(slide, theme, title, kicker=None):
    y = MARGIN
    if kicker:
        _, tf = textbox(slide, MARGIN, y, W - MARGIN * 2, Emu(320000))
        para(tf, kicker, 11, theme["muted"], font=FONT_MONO, first=True, space_after=2)
        y += Emu(300000)
    _, tf = textbox(slide, MARGIN, y, W - MARGIN * 2, Emu(750000))
    para(tf, title, 30, theme["ink"], bold=True, first=True, space_after=0)
    accent_bar(slide, theme, MARGIN, y + Emu(700000))


def footer(slide, theme, text, page):
    _, tf = textbox(slide, MARGIN, H - Emu(520000), W - MARGIN * 2 - Emu(700000), Emu(300000))
    para(tf, text, 9, theme["muted"], first=True, space_after=0)
    _, tf2 = textbox(slide, W - MARGIN - Emu(600000), H - Emu(520000), Emu(600000), Emu(300000))
    para(tf2, "%02d" % page, 9, theme["muted"], first=True, space_after=0, align=PP_ALIGN.RIGHT)


def add_notes(slide, note):
    if note:
        slide.notes_slide.notes_text_frame.text = note


def new_slide(prs, theme):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    background(slide, theme)
    return slide


def build(data, out_path):
    theme = THEMES[data.get("theme", "dark")]
    prs = Presentation()
    prs.slide_width, prs.slide_height = W, H

    page = 0
    for item in data.get("slides", []):
        page += 1
        kind = item.get("type", "bullets")
        slide = new_slide(prs, theme)
        foot = data.get("footer", "")

        if kind == "cover":
            _, tf = textbox(slide, MARGIN, Emu(1900000), W - MARGIN * 2, Emu(900000))
            para(tf, item.get("title", ""), 46, theme["ink"], bold=True, first=True, space_after=10)
            accent_bar(slide, theme, MARGIN, Emu(2950000), Emu(1200000), Emu(45720))
            _, tf = textbox(slide, MARGIN, Emu(3150000), W - MARGIN * 2, Emu(500000))
            para(tf, item.get("subtitle", ""), 18, theme["accent"], first=True, space_after=8)
            _, tf = textbox(slide, MARGIN, Emu(3700000), W - MARGIN * 2, Emu(400000))
            para(tf, item.get("meta", ""), 12, theme["muted"], font=FONT_MONO, first=True)

        elif kind == "section":
            _, tf = textbox(slide, MARGIN, Emu(2500000), W - MARGIN * 2, Emu(500000))
            para(tf, item.get("index", ""), 64, theme["accent"], font=FONT_MONO, first=True,
                 space_after=0, bold=True)
            _, tf = textbox(slide, MARGIN, Emu(3200000), W - MARGIN * 2, Emu(800000))
            para(tf, item.get("title", ""), 36, theme["ink"], bold=True, first=True)

        elif kind == "bullets":
            header(slide, theme, item.get("title", ""), item.get("kicker"))
            _, tf = textbox(slide, MARGIN, Emu(2300000), W - MARGIN * 2, Emu(3600000))
            for i, line in enumerate(item.get("items", [])):
                para(tf, "· " + line, 16, theme["ink"], first=(i == 0), space_after=12)

        elif kind == "two_col":
            header(slide, theme, item.get("title", ""), item.get("kicker"))
            colw = Emu(5200000)
            for idx, key in enumerate(("left", "right")):
                col = item.get(key) or {}
                x = MARGIN + idx * (colw + Emu(500000))
                _, tf = textbox(slide, x, Emu(2300000), colw, Emu(600000))
                para(tf, col.get("h", ""), 14, theme["accent"], bold=True, first=True, space_after=6)
                _, tf2 = textbox(slide, x, Emu(2750000), colw, Emu(2900000))
                for i, line in enumerate(col.get("items", [])):
                    para(tf2, "· " + line, 14, theme["ink"], first=(i == 0), space_after=10)

        elif kind == "table":
            header(slide, theme, item.get("title", ""), item.get("kicker"))
            head = item.get("head", [])
            rows = item.get("rows", [])
            shape = slide.shapes.add_table(len(rows) + 1, len(head), MARGIN, Emu(2300000),
                                           W - MARGIN * 2, Emu(520000 * (len(rows) + 1)))
            table = shape.table
            for c, htext in enumerate(head):
                cell = table.cell(0, c)
                cell.text = htext
                cell.fill.solid()
                cell.fill.fore_color.rgb = theme["panel"]
                for p in cell.text_frame.paragraphs:
                    for r in p.runs:
                        r.font.size = Pt(12); r.font.bold = True
                        r.font.color.rgb = theme["ink"]; r.font.name = FONT
            for r_i, row in enumerate(rows, start=1):
                for c_i, val in enumerate(row):
                    cell = table.cell(r_i, c_i)
                    cell.text = str(val)
                    cell.fill.solid()
                    cell.fill.fore_color.rgb = theme["bg"]
                    for p in cell.text_frame.paragraphs:
                        for r in p.runs:
                            r.font.size = Pt(11)
                            r.font.color.rgb = theme["ink"]; r.font.name = FONT

        elif kind == "image":
            header(slide, theme, item.get("title", ""), item.get("kicker"))
            path = item.get("image", "")
            top = Emu(2150000)
            box_h = Emu(3450000)
            if path and os.path.exists(path):
                # 等比缩放并居中放进画框，绝不超出页面
                try:
                    from PIL import Image
                    iw, ih = Image.open(path).size
                except Exception:
                    iw, ih = 16, 9
                box_w = W - MARGIN * 2
                ratio = min(box_w / iw, box_h / ih)
                pw, ph = int(iw * ratio), int(ih * ratio)
                px = MARGIN + int((box_w - pw) / 2)
                slide.shapes.add_picture(path, px, top, width=Emu(pw), height=Emu(ph))
            else:
                _, tf = textbox(slide, MARGIN, top, W - MARGIN * 2, Emu(600000))
                para(tf, "（缺图：" + path + "）", 14, theme["muted"], first=True)
            if item.get("caption"):
                _, tf = textbox(slide, MARGIN, top + box_h + Emu(120000), W - MARGIN * 2, Emu(320000))
                para(tf, item["caption"], 11, theme["muted"], first=True)

        elif kind == "quote":
            _, tf = textbox(slide, Emu(1400000), Emu(2400000), W - Emu(2800000), Emu(1600000))
            tf.vertical_anchor = MSO_ANCHOR.MIDDLE
            para(tf, "“" + item.get("text", "") + "”", 28, theme["ink"], first=True, space_after=14)
            if item.get("by"):
                para(tf, "—— " + item["by"], 13, theme["muted"])

        elif kind == "summary":
            header(slide, theme, item.get("title", ""), item.get("kicker"))
            _, tf = textbox(slide, MARGIN, Emu(2200000), W - MARGIN * 2, Emu(2700000))
            for i, line in enumerate(item.get("points", [])):
                para(tf, "✓  " + line, 16, theme["ink"], first=(i == 0), space_after=12)
            if item.get("conclusion"):
                box = slide.shapes.add_shape(1, MARGIN, Emu(5200000), W - MARGIN * 2, Emu(700000))
                fill(box, theme["panel"])
                tf2 = box.text_frame
                tf2.word_wrap = True
                para(tf2, item["conclusion"], 15, theme["accent"], bold=True, first=True)

        elif kind == "end":
            _, tf = textbox(slide, 0, Emu(2700000), W, Emu(900000))
            para(tf, item.get("title", "谢谢"), 44, theme["ink"], bold=True, first=True,
                 align=PP_ALIGN.CENTER)
            _, tf = textbox(slide, 0, Emu(3600000), W, Emu(500000))
            para(tf, item.get("subtitle", ""), 14, theme["muted"], first=True, align=PP_ALIGN.CENTER)

        if kind not in ("cover", "section", "end"):
            footer(slide, theme, foot, page)
        add_notes(slide, item.get("note"))

    prs.save(out_path)
    return out_path


def build_html_fallback(data, out_path):
    """没有 python-pptx 时的降级产物：可打印的逐页讲义（Ctrl+P 存 PDF 即可投屏）。"""
    theme = THEMES_HEX.get(data.get("theme", "dark"), THEMES_HEX["dark"])
    slides = data.get("slides", [])
    pages = []

    for i, s in enumerate(slides, 1):
        kind = s.get("type", "bullets")
        body = ""
        if kind == "cover":
            body = f'<h1>{s.get("title","")}</h1><p class="sub">{s.get("subtitle","")}</p>' \
                   f'<p class="meta">{s.get("meta","")}</p>'
        elif kind == "section":
            body = f'<div class="idx">{s.get("index","")}</div><h1>{s.get("title","")}</h1>'
        elif kind == "image":
            img = s.get("image", "")
            body = f'<h2>{s.get("title","")}</h2><img src="{img}" alt=""><p class="cap">{s.get("caption","")}</p>'
        elif kind == "table":
            head = "".join(f"<th>{c}</th>" for c in s.get("head", []))
            rows = "".join("<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in s.get("rows", []))
            body = f'<h2>{s.get("title","")}</h2><table><thead><tr>{head}</tr></thead><tbody>{rows}</tbody></table>'
        elif kind == "quote":
            body = f'<blockquote>{s.get("text","")}<cite>{s.get("by","")}</cite></blockquote>'
        elif kind == "two_col":
            def col(c):
                return f'<div><h3>{c.get("h","")}</h3><ul>' + "".join(f"<li>{x}</li>" for x in c.get("items", [])) + "</ul></div>"
            body = f'<h2>{s.get("title","")}</h2><div class="two">' + col(s.get("left", {})) + col(s.get("right", {})) + "</div>"
        elif kind == "end":
            body = f'<h1>{s.get("title","谢谢")}</h1><p class="sub">{s.get("subtitle","")}</p>'
        else:
            items = "".join(f"<li>{x}</li>" for x in s.get("items", s.get("points", [])))
            body = f'<h2>{s.get("title","")}</h2><ul>{items}</ul>'
            if s.get("conclusion"):
                body += f'<p class="concl">{s["conclusion"]}</p>'

        note = f'<div class="note">讲稿：{s.get("note","")}</div>' if s.get("note") else ""
        pages.append(f'<section class="slide">{body}{note}<div class="pn">{i:02d}</div></section>')

    html = f"""<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<title>上课讲义 · HTML 降级版</title>
<style>
  @page{{size:1280px 720px;margin:0}}
  *{{box-sizing:border-box;margin:0;padding:0}}
  body{{background:{theme['bg']};color:{theme['ink']};font-family:"Microsoft YaHei","PingFang SC",sans-serif}}
  .slide{{position:relative;width:1280px;height:720px;padding:80px 96px;page-break-after:always;
    background:{theme['bg']};overflow:hidden}}
  h1{{font-size:52px;letter-spacing:-.02em;line-height:1.2;margin-bottom:18px}}
  h2{{font-size:34px;letter-spacing:-.01em;margin-bottom:26px}}
  h2::after{{content:"";display:block;width:64px;height:3px;background:{theme['accent']};margin-top:14px}}
  h3{{font-size:20px;color:{theme['accent']};margin-bottom:10px}}
  .sub{{font-size:22px;color:{theme['accent']};margin-bottom:12px}}
  .meta{{font-family:Consolas,monospace;font-size:14px;color:{theme['muted']}}}
  .idx{{font-family:Consolas,monospace;font-size:64px;color:{theme['accent']};margin-bottom:10px}}
  ul{{list-style:none}} li{{font-size:20px;line-height:1.9;margin-bottom:10px;padding-left:22px;position:relative}}
  li::before{{content:"·";position:absolute;left:0;color:{theme['accent']};font-weight:700}}
  .two{{display:grid;grid-template-columns:1fr 1fr;gap:48px}}
  table{{width:100%;border-collapse:collapse;font-size:17px}}
  th,td{{text-align:left;padding:12px 14px;border-bottom:1px solid {theme['line']}}}
  th{{color:{theme['muted']};font-weight:500;font-size:14px;border-bottom-color:{theme['accent']}}}
  img{{max-width:100%;max-height:420px;display:block;margin:0 auto}}
  .cap{{margin-top:14px;font-size:14px;color:{theme['muted']};text-align:center}}
  blockquote{{font-size:32px;line-height:1.6;padding-left:24px;border-left:3px solid {theme['accent']}}}
  blockquote cite{{display:block;margin-top:16px;font-size:16px;color:{theme['muted']};font-style:normal}}
  .concl{{margin-top:24px;padding:16px 20px;border:1px solid {theme['line']};border-radius:3px;
    font-size:20px;color:{theme['accent']}}}
  .note{{position:absolute;left:96px;right:96px;bottom:52px;font-size:13px;color:{theme['muted']};
    border-top:1px dashed {theme['line']};padding-top:10px}}
  .pn{{position:absolute;right:48px;bottom:26px;font-family:Consolas,monospace;font-size:14px;color:{theme['muted']}}}
  @media print{{.slide{{page-break-after:always}} body{{background:#fff}}}}
</style></head><body>
{''.join(pages)}
</body></html>"""

    html_path = out_path + ".html"
    with open(html_path, "w", encoding="utf-8") as fh:
        fh.write(html)
    return html_path


THEMES_HEX = {
    "dark": {"bg": "#0b0e12", "ink": "#eef3f6", "muted": "#93a1ab", "accent": "#e0a866",
             "line": "rgba(255,255,255,.12)"},
    "light": {"bg": "#fafbfc", "ink": "#1a1f24", "muted": "#5f6b74", "accent": "#b4711f",
              "line": "rgba(0,0,0,.1)"},
}


def main(argv):
    if len(argv) < 3:
        print("用法: python scripts/make_pptx.py slides.json out.pptx")
        return 2
    data = json.load(open(argv[1], encoding="utf-8"))

    if not PPTX_OK or os.environ.get("FORCE_FALLBACK") == "1":
        out = build_html_fallback(data, argv[2])
        print("⚠️  未检测到 python-pptx，已降级为可打印讲义：%s" % out)
        print("   （浏览器打开后 Ctrl+P → 另存为 PDF，即可当 PPT 投屏）")
        return 0

    out = build(data, argv[2])
    size = os.path.getsize(out) / 1024
    print("已生成 %s（%.0f KB，%d 页）" % (out, size, len(data.get("slides", []))))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
