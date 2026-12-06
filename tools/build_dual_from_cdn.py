"""从成品CDN模板生成学生端 / 教师端两份入口（同一套代码，只按角色裁剪导航与默认页）。

双端分工依据 references/双端需求分析.md：
  学生端：成品3D（陪做）+ 成果墙 + 作业卷(答题) + 教学资源(自学) + 服药看板
  教师端：工程详图 + 教案 + 上课PPT + 作业卷(出题) + 成绩看板 + 过程回执 + 教学资源
共用：3D 主成品、工程详图、作业卷（但入口语义不同）
"""

import io
import json
import shutil
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "成品CDN模板.html"

# 导航项：(链接, 文案, 归属)  归属: both | student | teacher
NAV = [
    ("守时药盒S1-成品v3.html",        "3D 主成品",  "both"),
    ("工作台.html",                   "工作台",     "student"),
    ("隐喻机.html",                   "内部运转",   "both"),
    ("知识地图.html",                 "知识地图",   "both"),
    ("信号可视化.html",                "信号可视化", "student"),
    ("守时药盒S1-成品可视化.html",     "工程详图",   "teacher"),
    ("守时药盒S1-教学资源包.html",     "教学资源",   "both"),
    ("守时药盒S1-作业卷.html",         "作业卷",     "both"),
    ("守时药盒S1-方案与过程回执.html",  "过程回执",   "teacher"),
    ("web/药盒看板.html",             "服药看板",   "student"),
    ("lesson-word.html",              "教案",       "teacher"),
    ("student-wall.html",             "成果墙",     "student"),
    ("scoreboard.html",               "成绩看板",   "teacher"),
]

# 这些页面必须从 examples 同步到根目录，否则导航点了没反应
SIBLINGS = [
    "守时药盒S1-成品v3.html",
    "守时药盒S1-成品可视化.html",
    "守时药盒S1-教学资源包.html",
    "守时药盒S1-作业卷.html",
    "守时药盒S1-方案与过程回执.html",
    "lesson-word.html",
    "student-wall.html",
    "scoreboard.html",
    "web/药盒看板.html",
]


def sync_siblings():
    """把导航目标页从 examples 复制到根目录，保证双击后每个链接都能点开。"""
    src = ROOT / "examples" / "守时药盒S1"
    ok, missing = 0, []
    for rel in SIBLINGS:
        s = src / rel
        d = ROOT / rel
        if not s.exists():
            missing.append(rel)
            continue
        d.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(s, d)
        ok += 1
    return ok, missing

ROLE_META = {
    "student": {
        "label": "学生",
        "title": "守时药盒 S1 · 学生端",
        "strip": ["工程详图", "过程回执", "教案", "成绩看板"],   # 学生端不显示
        "kicker": "SMART PILLBOX · 你要做的作品",
        "h1": "守时药盒 S1",
        "nums": [
            ("4 格", "你要做出来的功能"),
            ("5 个", "我会带你学的知识点"),
            ("0 行", "不用你自己从零想"),
        ],
        "vp": "这是一个「到点会提醒你吃药」的小盒子。我带你从零把它做出来：先想清楚要解决什么，再一步步接线、写程序，最后看着它自己动起来。",
        "enter": "开始动手做 →",
    },
    "teacher": {
        "label": "教师",
        "title": "守时药盒 S1 · 教师端",
        "strip": ["成果墙", "服药看板"],                        # 教师端不显示
        # 封面（备课视角）
        "kicker": "SMART PILLBOX · 可直接上课的案例",
        "h1": "守时药盒 S1",
        "nums": [
            ("2 课时", "理实一体，含分层任务"),
            ("6 环节", "从场景到成品的完整链路"),
            ("35 分", "主观题判分点已备好"),
        ],
        "vp": "一个能直接拿去上课的嵌入式案例：教案、上课 PPT、作业卷、成绩看板、过程回执都已备好，产品 3D 可在课上直接演示拆解与运行过程。",
        "enter": "进入备课工作台 →",
    },
}


def apply_cover(html: str, meta: dict) -> str:
    """按角色改写封面文案（这是"两端口径不同"最直接的体现）。"""
    # 1) kicker
    html = re.sub(r'<div class="c-kicker">[^<]*</div>',
                  f'<div class="c-kicker">{meta["kicker"]}</div>', html, count=1)
    # 2) 三个数字
    nums_html = '<div class="c-nums">\n' + "\n".join(
        f'      <div style="animation-delay:.{5+i*2}s"><i>{v}</i><span>{d}</span></div>'
        for i, (v, d) in enumerate(meta["nums"])
    ) + '\n    </div>'
    html = re.sub(r'<div class="c-nums">.*?</div>\s*\n\s*<p class="c-vp">',
                  nums_html + '\n    <p class="c-vp">', html, count=1, flags=re.S)
    # 3) 价值主张
    html = re.sub(r'<p class="c-vp">.*?</p>',
                  f'<p class="c-vp">{meta["vp"]}</p>', html, count=1, flags=re.S)
    # 4) 进入按钮
    html = re.sub(r'<button id="coverEnter">[^<]*</button>',
                  f'<button id="coverEnter">{meta["enter"]}</button>', html, count=1)
    return html


def real_cite_counts(html: str) -> str:
    """按源码静态统计知识库条目引用（去重），注入到页面。"""
    def uniq(regex):
        return len(set(re.findall(regex, html)))
    data = [
        ["MAT-* 物料条目", uniq(r"MAT-\d+")],
        ["CS-* 规范条目", uniq(r"CS-\d+")],
        ["hw-* 硬件条目", uniq(r"hw-[a-z0-9][a-z0-9-]*")],
        ["模板（代码模板库）", uniq(r"模板\s*\d+")],
        ["ERR-* 错误案例", uniq(r"ERR-\d+")],
        ["TC-* 测试用例", uniq(r"TC-[A-Za-z0-9-]+")],
    ]
    js = "window.__CITES__ = " + json.dumps(data, ensure_ascii=False) + ";\n"
    return js


def build(role: str, out_name: str):
    html = io.open(SRC, encoding="utf-8").read()
    meta = ROLE_META[role]

    # 0a) 注入工程图模式（模块内执行，可开关）
    eng_path = ROOT / "assets" / "工程图模式.js"
    if eng_path.exists() and "/*__ENGMODE__*/" in html:
        eng_js = io.open(eng_path, encoding="utf-8").read()
        html = html.replace("/*__ENGMODE__*/", eng_js, 1)
    elif "/*__ENGMODE__*/" in html:
        html = html.replace("/*__ENGMODE__*/", "", 1)

    # 0) 先注入知识库引用真实统计（基于模板源码，不含注入内容，避免自引用）
    cites_js = real_cite_counts(html)
    html = html.replace("<script type=\"module\" id=\"app3d\">",
                        "<script>\n" + cites_js + "</script>\n<script type=\"module\" id=\"app3d\">", 1)

    # 1) 重建 topnav：剔除不属于本端的项，并在末尾加角色徽标
    def rebuild_nav(m):
        inner = m.group(1)
        items = []
        for href, label, owner in NAV:
            if label in meta["strip"]:
                continue
            cls = ' class="on"' if label == "3D 主成品" else ""
            items.append(f'  <a href="{href}"{cls}>{label}</a>')
        badge = f'  <span class="role-badge">{meta["label"]}端</span>'
        return '<nav id="topnav" aria-label="作品页面导航">\n  <b>守时药盒 <i>S1</i></b>\n' + "\n".join(items) + "\n" + badge + "\n</nav>"

    html, n = re.subn(r'<nav id="topnav"[^>]*>(.*?)</nav>', rebuild_nav, html, flags=re.S)
    assert n == 1, "topnav 替换失败"

    # 1.5) 按角色改写封面（两端口径不同的核心）
    html = apply_cover(html, meta)

    # 2) 注入角色样式
    html = html.replace(
        "</style>",
        """.role-badge{margin-left:auto;font-size:11px;font-weight:600;color:#04211c;
  background:linear-gradient(135deg,#0fa971,#34d399);padding:3px 10px;border-radius:10px}
</style>""", 1)

    # 3) 标题与 body 角色标记
    html = re.sub(r"<title>.*?</title>", f"<title>{meta['title']}</title>", html, count=1, flags=re.S)
    html = re.sub(r"<body>", f'<body data-role="{role}">', html, count=1)

    out = ROOT / out_name
    io.open(out, "w", encoding="utf-8").write(html)
    kept = [label for _, label, _ in NAV if label not in meta["strip"]]
    print(f"已生成 {out_name}  角色={role}  导航项={len(kept)}  排除={meta['strip']}")


if __name__ == "__main__":
    n, miss = sync_siblings()
    print(f"已同步导航目标页 {n} 个" + (f"，缺失 {miss}" if miss else ""))
    build("student", "学生端.html")
    build("teacher", "教师端.html")