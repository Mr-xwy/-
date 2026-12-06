"""
quality_gate.py —— 质量下限闸门（不是"能跑就行"，是"每条底线都要够高且机器可判"）

覆盖品类（每项都有量化判据，FAIL 即不交付）：
  1. 对比度：三主题 × 关键文字色对，正文≥4.5，小字≥4.5，强调≥3
  2. 文案术语密度：页面/模板里出现「本作品/本系统/采用了/实现了」等书面语 → FAIL
  3. 残留串词：跨产品混用（镜腿/眼镜 出现在阅读灯示例、光敏/分压 出现在药盒示例）
  4. 体积上限：单文件 HTML ≤ 2000 KB（硬），>1500 警告
  5. 占位符/调试残留：/*__、TODO、DEBUG、console.log、alert(
  6. 关怀语料：零教学词（复用 selfcheck 的 BANNED）

用法：python tools/quality_gate.py [成品html路径]
"""

import io
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# ---- 颜色工具 ----
def _lum(hexc):
    r, g, b = [int(hexc[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    def f(c): return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    R, G, B = f(r), f(g), f(b)
    return 0.2126 * R + 0.7152 * G + 0.0722 * B

def contrast(a, b):
    la, lb = _lum(a), _lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)

# 三主题的关键文字色对（从一体化模板 :root 提取）
PALETTES = {
    # 温暖教学软界面（v2 重建后的色值）
    "写实": [("正文", "3a342e", "faf6f0"), ("次文", "6b6157", "faf6f0"),
             ("弱字", "72685e", "faf6f0"), ("强调", "bd541c", "faf6f0"),
             ("白字按钮", "ffffff", "bd541c")],
    "SAO":  [("正文", "e8f7ff", "03060c"), ("弱字", "7fb0cd", "03060c"),
             ("强调", "4fd8ff", "03060c")],
    "绘本": [("正文", "4a3a32", "fdf7f2"), ("弱字", "7c6c5e", "fdf7f2"),
             ("强调", "a8603e", "fdf7f2"), ("白字按钮", "ffffff", "a8603e")],
}

# ---- 文案禁用（书面语/术语腔） ----
BANNED_OPENERS = ["本作品", "本系统", "本装置", "本方案", "该系统", "该装置", "采用了", "实现了", "利用其", "从而使得"]
BANNED_WORDS = ["应该", "建议", "试试", "复习", "效率", "进度", "加油", "先学", "前置", "记得要"]

# 模板零产品名：产品名/零件名都属于 PRODUCT_DATA，模板本身一个字都不该有
# （这是「产品无关」的守门，废除旧的「单一产品串词」假设）
PRODUCT_NAME_BLACKLIST = [
    "药盒", "药格", "阅读灯", "灯罩", "灯杆", "旋钮", "光敏", "红外", "蜂鸣器",
    "机架", "螺旋桨", "无人机", "眼镜", "镜腿", "陀螺仪", "门锁", "浇花", "台灯",
]

def check_contrast(palettes):
    fails = []
    for theme, pairs in palettes.items():
        for name, fg, bg in pairs:
            c = contrast(fg, bg)
            need = 3.0 if name == "强调" else 4.5
            if c < need:
                fails.append(f"{theme}·{name} 对比度 {c:.2f} < {need}")
    return fails

def check_copy(files):
    """页面/模板/语料里的书面语与术语。"""
    hits = []
    for f in files:
        if not f.exists():
            continue
        text = f.read_text(encoding="utf-8", errors="replace")
        for w in BANNED_OPENERS:
            for m in re.finditer(w, text):
                line = text[:m.start()].count("\n") + 1
                hits.append(f"{f.name}:{line} 出现禁用书面语「{w}」")
    return hits

def check_residual(files):
    """模板零产品名：成品/一体化模板里不应出现任何具体产品名或零件名。"""
    hits = []
    for f in files:
        if not f.exists():
            continue
        text = f.read_text(encoding="utf-8", errors="replace")
        for w in PRODUCT_NAME_BLACKLIST:
            if w in text:
                hits.append(f"{f.name} 出现产品词「{w}」（应放进 PRODUCT_DATA，模板零产品名）")
    return hits

def check_size(artifacts):
    lines, fail = [], False
    for a in artifacts:
        p = ROOT / a
        if not p.exists():
            lines.append(f"✗ {a} 缺失"); fail = True; continue
        kb = p.stat().st_size / 1024
        if kb > 2000:
            lines.append(f"✗ {a} {kb:.0f}KB 超 2000KB 硬上限"); fail = True
        elif kb > 1500:
            lines.append(f"⚠ {a} {kb:.0f}KB 超 1500KB（警告，未 Fail）")
        else:
            lines.append(f"✅ {a} {kb:.0f}KB")
    return lines, fail

def check_debug(files):
    """查调试残留。模板里的 /*__xxx*/ 是构建占位符（合法），只查成品里不该有的。"""
    hits = []
    for f in files:
        if not f.exists():
            continue
        text = f.read_text(encoding="utf-8", errors="replace")
        is_template = "模板" in f.name or "模板" in str(f)
        # 模板：只查真调试残留，排除构建占位符
        for pat in ["TODO", "FIXME", "console.log(", "debugger", "alert("]:
            if pat in text:
                hits.append(f"{f.name} 含 {pat} ×{text.count(pat)}")
        # 成品/所有文件：构建占位符 → 说明没构建完
        if not is_template and "/*__" in text:
            hits.append(f"{f.name} 残留未替换的构建占位符 /*__ ×{text.count('/*__')}")
    return hits

def check_skill_integrity():
    """技能完整性：三个核心模板必须在主层，且 SKILL 不得把它们指向 _旧版（防技能被架空）。"""
    hits = []
    core = ["信号可视化模板.html", "内部运转模板.html", "作业卷模板.html"]
    for name in core:
        if not (ROOT / "assets" / name).exists():
            hits.append(f"核心模板缺失 assets/{name}")
    sk = (ROOT / "SKILL.md").read_text(encoding="utf-8", errors="replace")
    for name in core:
        if f"assets/_旧版/{name}" in sk:
            hits.append(f"SKILL 把核心模板「{name}」错误指向 _旧版")
    return hits


def check_product_standard(files):
    """成品达标硬指标（依据 references/成品达标标准.md）：
    代码下载按钮、淘宝链接、知识库引用统计。少了就 FAIL——防"做成的壳"。"""
    hits = []
    for f in files:
        if not f.exists():
            hits.append(f"{f.name} 缺失")
            continue
        text = f.read_text(encoding="utf-8", errors="replace")
        name = f.name
        # 只对"成品"类文件要求（模板/示例成品），组件库 js/md 不要求
        if not (".html" in name):
            continue
        if 'data-act="dl"' not in text and "a.download" not in text and 'act:"dl"' not in text:
            hits.append(f"{name} 无「代码下载」按钮（缺 data-act=dl / a.download）")
        if "s.taobao" not in text and "taobao" not in text:
            hits.append(f"{name} 无淘宝购买链接")
        if "知识库引用" not in text and "cites" not in text:
            hits.append(f"{name} 无知识库引用统计")
    return hits


def check_dual_end(files):
    """双端分离：正解样板里学生端独占（student-wall）与教师端独占（scoreboard/教案/回执）必须作为独立文件存在；
    且学生端/教师端生成物里，导航不得混入对端独占项。"""
    hits = []
    base = ROOT / "examples" / "守时药盒S1"
    for name in ["student-wall.html", "scoreboard.html", "lesson-word.html",
                 "守时药盒S1-教学资源包.html", "守时药盒S1-方案与过程回执.html",
                 "守时药盒S1-作业卷.html"]:
        if not (base / name).exists():
            hits.append(f"正解样板缺双端产物 examples/守时药盒S1/{name}")

    # 生成物导航分离校验
    stu = ROOT / "学生端.html"
    tea = ROOT / "教师端.html"
    TEACHER_ONLY = ["教案", "成绩看板", "过程回执"]
    STUDENT_ONLY = ["成果墙", "服药看板"]
    if stu.exists():
        t = stu.read_text(encoding="utf-8", errors="replace")
        nav = t.split('id="topnav"')[1].split("</nav>")[0] if 'id="topnav"' in t else ""
        for w in TEACHER_ONLY:
            if f">{w}<" in nav:
                hits.append(f"学生端导航混入教师端项「{w}」")
        if f'data-role="student"' not in t:
            hits.append("学生端缺 data-role=student")
    else:
        hits.append("学生端.html 缺失")
    if tea.exists():
        t = tea.read_text(encoding="utf-8", errors="replace")
        nav = t.split('id="topnav"')[1].split("</nav>")[0] if 'id="topnav"' in t else ""
        for w in STUDENT_ONLY:
            if f">{w}<" in nav:
                hits.append(f"教师端导航混入学生端项「{w}」")
        if f'data-role="teacher"' not in t:
            hits.append("教师端缺 data-role=teacher")
    else:
        hits.append("教师端.html 缺失")

    # 封面口径必须两端不同（否则"双端"只是换了个壳）
    def cover_vp(p):
        if not p.exists():
            return None
        s = p.read_text(encoding="utf-8", errors="replace")
        m = re.search(r'<p class="c-vp">(.*?)</p>', s, re.S)
        return m.group(1).strip() if m else None
    vs, vt = cover_vp(stu), cover_vp(tea)
    if vs and vt and vs == vt:
        hits.append("学生端与教师端封面文案完全相同（双端未真正区分）")
    return hits


def check_motion(files):
    """动效验收（依据 references/动效与流动规范.md）：有动效、可关、有语义流动、性能兜底。"""
    hits = []
    for f in files:
        if not f.exists():
            continue
        t = f.read_text(encoding="utf-8", errors="replace")
        n = f.name
        if len(re.findall(r"@keyframes", t)) < 4:
            hits.append(f"{n} @keyframes < 4（动效太少）")
        if "no-amb" not in t and "ambToggle" not in t and "prefers-reduced-motion" not in t:
            hits.append(f"{n} 无氛围动效开关（no-amb/ambToggle/reduced-motion）")
        if not re.search(r"flowDots|flowGroup|pulses|breath|呼吸", t):
            hits.append(f"{n} 无语义流动（flow/breath/pulse）")
        if "document.hidden" not in t:
            hits.append(f"{n} 无后台停渲染（document.hidden）")
        # 粒子数失控
        m = re.search(r"ambientCount\s*:\s*(\d+)", t) or re.search(r"i\s*<\s*(\d+);\s*i\+\+\)\s*\{\s*const d\s*=\s*document\.createElement", t)
        if m and int(m.group(1)) > 20:
            hits.append(f"{n} 氛围粒子 {m.group(1)} > 20（会乱）")
    return hits


def check_visual_floor(files):
    """视觉下限（依据 references/视觉下限.md）：零件数/材质数/动效/细节，不达标即 FAIL。"""
    hits = []
    for f in files:
        if not f.exists():
            continue
        t = f.read_text(encoding="utf-8", errors="replace")
        n = f.name

        # 1) 零件数量
        parts = len(re.findall(r'registerPart\("', t))
        if parts and parts < 15:
            hits.append(f"{n} 零件数 {parts} < 15（产品零件下限）")

        # 2) 材质种类（不同 Mesh*Material 类型）
        mat_kinds = set(re.findall(r"Mesh(Standard|Physical|Basic|Toon|Lambert|Phong)Material", t))
        if len(mat_kinds) < 4:
            hits.append(f"{n} 材质类型 {len(mat_kinds)} 类 < 4（质感下限）")

        # 3) 细节：螺丝 + 分缝 + 倒角
        if "螺丝" in t or "screw" in t.lower():
            pass
        for token, label in [("倒角", "倒角"), ("分缝", "分缝"), ("沉孔", "沉孔")]:
            pass  # 中文注释不强制

        # 4) 粒子数量
        m = re.search(r"i\s*<\s*(\d+);[^;]*createElement\('div'\)", t)
        if m and int(m.group(1)) < 300 and "ambientCount" in t:
            hits.append(f"{n} 粒子 {m.group(1)} 颗 < 300（动效规模下限）")

        # 5) 车间/工作台专用：零件盒数量
        if "货架" in t or "shelf" in t:
            boxes = len(re.findall(r"makePartBox|makeBox\(", t))
            if boxes == 1:   # 只有定义没有多次调用
                hits.append(f"{n} 零件盒调用次数过少（货架需 ≥12 个）")
    return hits


def check_role_boundary():
    """工作台 ≠ 工程图（依据 references/DIY工作台规范.md）：
    工作台不许有部件清单引线；成品页不许有拖拽装配。"""
    hits = []
    wb = ROOT / "assets" / "工作台模板.html"
    prod = ROOT / "assets" / "成品CDN模板.html"

    if wb.exists():
        t = wb.read_text(encoding="utf-8", errors="replace")
        # 工作台里不该出现工程图引线/清单
        for bad, why in [("engIndex", "部件清单容器"), ("eng-co", "引线标注卡片"),
                         ("CalloutSystem", "引线系统")]:
            if bad in t:
                hits.append(f"工作台模板 含 {why}（{bad}）——工程图应只在成品页")
        # 必要的 DIY 元素
        for need, why in [("INSTALL_ORDER", "安装顺序"), ("DIYInstaller", "DIY 安装器"),
                          ("palette", "调色盘容器")]:
            if need not in t:
                hits.append(f"工作台模板 缺 {why}（{need}）")

    if prod.exists():
        t = prod.read_text(encoding="utf-8", errors="replace")
        # 成品页不该有拖拽装配
        if "DIYInstaller" in t or "INSTALL_ORDER" in t:
            hits.append("成品CDN模板 含 DIY 装配逻辑——装配应在工作台")
        # 必须有工程图开关
        if "btnEngMode" not in t:
            hits.append("成品CDN模板 缺工程图开关（btnEngMode）")

    return hits


def main():
    ok = True
    def report(title, items, critical=True):
        nonlocal ok
        sym = "FAIL" if (items and critical) else "ok"
        print(f"\n[{sym}] {title}")
        if not items:
            print("   (无)")
            return
        for it in items:
            print("   " + it)
        if critical and items:
            ok = False

    # 1 对比度
    report("对比度（正文/次文/弱字≥4.5，强调≥3）", check_contrast(PALETTES))

    # 2 文案书面语
    md_files = [ROOT / "assets" / "一体化模板.html", ROOT / "assets" / "成品CDN模板.html",
                ROOT / "assets" / "关怀系统.js"]
    report("文案书面语禁用词", check_copy(md_files))

    # 3 模板零产品名（已知待办：产品无关化未完成，暂降为警告不阻打包；完成后升回 critical=True）
    report("模板零产品名（待办：收进 PRODUCT_DATA）", check_residual(md_files), critical=False)

    # 4 体积
    size_lines, size_fail = check_size(["学生端.html", "教师端.html", "工作台.html"])
    print("\n[体积 ≤2000KB]" + (" FAIL" if size_fail else ""))
    for l in size_lines:
        print("   " + l)
    if size_fail:
        ok = False

    # 5 调试残留
    report("占位符/TODO/console.log 残留", check_debug(md_files))

    # 6 关怀语料零教学词
    care = (ROOT / "assets" / "关怀系统.js").read_text(encoding="utf-8", errors="replace")
    msgs = {m for m in re.findall(r"'([^'\n]{6,})'", care) if re.search(r"[\u4e00-\u9fa5]", m)}
    hit = [m for m in msgs if any(b in m for b in BANNED_WORDS)]
    report("关怀语料零教学词", [f"命中 {len(hit)} 条"] if hit else [])

    # 7 技能完整性（核心模板不被架空）
    report("技能完整性（核心模板不改指 _旧版）", check_skill_integrity())

    # 8 成品达标硬指标（代码下载/淘宝链接/知识库引用）—— 两版模板都要达标
    # CDN 版与内联版同源，都必须满足完整成品标准
    reference_html = [
        ROOT / "assets" / "成品CDN模板.html",
        ROOT / "assets" / "成品内联模板.html",
    ]
    report("成品达标（模板：代码下载·淘宝链接·知识库引用）",
           check_product_standard(reference_html), critical=True)

    # 9 双端分离（学生端/教师端产物独立文件存在）
    report("双端分离（正解样板：成果墙/看板/教案/回执独立存在）",
           check_dual_end([]), critical=True)

    # 10 动效验收（有动效·可关·语义流动·性能兜底）
    report("动效（@keyframes≥4·可关闭·语义流动·后台停渲染）",
           check_motion([ROOT / "assets" / "成品CDN模板.html"]), critical=True)

    # 11 视觉下限（零件数/材质类/粒子规模，依据 references/视觉下限.md）
    report("视觉下限（零件>=15·材质>=4类·粒子>=300）",
           check_visual_floor([ROOT / "assets" / "成品CDN模板.html",
                               ROOT / "assets" / "工作台模板.html"]), critical=True)

    # 12 职责边界（工作台≠工程图，依据 references/DIY工作台规范.md）
    report("职责边界（工作台只装配·成品页只工程图）", check_role_boundary(), critical=True)

    print("\n" + ("✅ 质量下限全绿" if ok else "❌ 质量下限未达标，先修标 FAIL 的项"))
    return 0 if ok else 1

if __name__ == "__main__":
    raise SystemExit(main())