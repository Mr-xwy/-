"""从真实文件生成《成品结构对照表》——保证文档和代码不会漂移。

抽取：CSS 变量（三种模式）、DOM 结构树（id/class/data-*）、kit 与 Care 的 API 面、
模板里实际调用的 kit.* 方法。输出 references/成品结构对照表.md。
"""

import io
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TPL = ROOT / "assets" / "成品CDN模板.html"
KIT = ROOT / "assets" / "kit3d.js"
CARE = ROOT / "assets" / "关怀系统.js"
OUT = ROOT / "references" / "成品结构对照表.md"


def read(p):
    return io.open(p, encoding="utf-8").read()


def css_vars(html, selector):
    """取出某个选择器块里的 --var: value; 列表。"""
    m = re.search(re.escape(selector) + r"\s*\{(.*?)\}", html, re.S)
    if not m:
        return {}
    out = {}
    for k, v in re.findall(r"(--[\w-]+)\s*:\s*([^;]+);", m.group(1)):
        out[k] = v.strip()
    return out


def dom_tree(html):
    """粗略还原 body 里的结构树（去脚本/样式，只留标签+id+class+data-*）。"""
    body = html.split("<body", 1)[1].split(">", 1)[1]
    body = body.split("<script")[0]
    lines = []
    depth = 0
    for m in re.finditer(r"<(/?)([a-zA-Z][\w-]*)([^>]*)>", body):
        closing, tag, attrs = m.group(1), m.group(2).lower(), m.group(3)
        if tag in ("br", "img", "input", "path", "circle", "rect", "line", "svg", "text", "defs"):
            continue
        if closing:
            depth = max(0, depth - 1)
            continue
        ident = re.search(r'id="([^"]+)"', attrs)
        cls = re.search(r'class="([^"]+)"', attrs)
        datas = re.findall(r'(data-[\w-]+)="([^"]*)"', attrs)
        bits = [tag]
        if ident:
            bits.append("#" + ident.group(1))
        if cls:
            bits.append("." + ".".join(cls.group(1).split()))
        if datas:
            bits.append("[" + " ".join(f'{k}="{v}"' for k, v in datas) + "]")
        lines.append("  " * depth + " ".join(bits))
        if tag not in ("meta", "link"):
            depth += 1
    return "\n".join(lines)


def api_surface(src, marker=None):
    """取 createKit 末尾 export 块的成员名。"""
    idx = src.find("global.KIT3D")
    if idx < 0:
        return []
    start = src.rfind("    return {", 0, idx)
    if start < 0:
        return []
    seg = src[start:idx]
    seg = seg[seg.find("{") + 1:]
    seg = re.sub(r"function\s*\([^)]*\)\s*\{[^{}]*\}", "FN", seg)   # 去掉函数体
    seg = re.sub(r"\([^()]*\)", "()", seg)                          # 去掉参数
    names = []
    for chunk in seg.split(","):
        m = re.match(r"\s*(?:get\s+)?([a-zA-Z_]\w*)", chunk)
        if m:
            names.append(m.group(1))
    return sorted(set(n for n in names if n and n != "FN"))


def main():
    html, kit, care = read(TPL), read(KIT), read(CARE)

    root_vars = css_vars(html, ":root")
    sao_vars = css_vars(html, "body.sao-mode")
    pic_vars = css_vars(html, "body.anime-mode")
    tree = dom_tree(html)
    kit_api = api_surface(kit, "return {\n      add:")
    care_api = sorted(set(re.findall(r"^\s{4}(\w+)\(", care, re.M)))

    calls = sorted(set(re.findall(r"kit\.(\w+)\(", html)))
    care_calls = sorted(set(re.findall(r"Care\.(\w+)\(", html)))
    data_attrs = sorted(set(re.findall(r'data-([\w-]+)="', html)))

    keys = sorted(set(root_vars) | set(sao_vars) | set(pic_vars))

    L = []
    A = L.append
    A("# 成品结构对照表（自动生成）\n")
    A("> 由 `tools/derive_structure.py` 从 `assets/成品CDN模板.html`、`kit3d.js`、`关怀系统.js` 直接抽取。")
    A("> **改完模板或 kit3d 后重新跑一次**，本文件不会和代码脱节。\n")
    A("---\n")

    A("## 1. 文件 → 职责\n")
    A("| 文件 | 里面有什么 | 改它会发生什么 |")
    A("| --- | --- | --- |")
    A("| `assets/成品CDN模板.html` | 页面骨架 + 全部 CSS + 建模代码 + 交互 | 改界面、改产品模型 |")
    A("| `assets/kit3d.js` | 图元、材质、取景、拆解/装配、皮肤、剖切、导演、指标 | 改能力（所有产品共用） |")
    A("| `assets/关怀系统.js` | 语料 + 浮现引擎 + `audit()` | 改话术与出现规则 |")
    A("| `tools/build_dual_from_cdn.py` | 按角色裁剪生成 学生端/教师端 | 改双端口径 |")
    A("| `tools/render-check.mjs` | 八项门禁 + 四视角截图 | 改验收标准 |\n")

    A("## 2. CSS 变量对照（`--变量 = 值`）\n")
    A("同一套变量名，三种模式三套值。**改颜色只改这里，不要改组件里的字面色**。\n")
    A("| 变量 | :root（写实） | body.anime-mode（绘本） | body.sao-mode（SAO） |")
    A("| --- | --- | --- | --- |")
    for k in keys:
        A(f"| `{k}` | `{root_vars.get(k, '—')}` | `{pic_vars.get(k, '（继承）')}` | `{sao_vars.get(k, '（继承）')}` |")
    A("")

    A("## 3. 模式开关（`<body>` 上的 data 属性）\n")
    A("| 属性 | 取值 | 谁在改它 | 作用 |")
    A("| --- | --- | --- | --- |")
    A("| `data-style` | `real` / `picture` / `sao` | `applyStyle()` | 决定 CSS 变量组（真实切换靠 `kit.setStyle`，这里只为 UI 高亮） |")
    A("| `class=\"sao-mode\"` | 有/无 | `kit.setStyle` 自动加 | 青蓝 UI |")
    A("| `class=\"anime-mode\"` | 有/无 | `kit.setStyle` 自动加 | 整页转亮 |\n")
    A("模板里出现的 data 属性：" + "、".join(f"`data-{d}`" for d in data_attrs) + "\n")

    A("## 4. DOM 结构树（原样，去样式脚本）\n")
    A("```html")
    A(tree)
    A("```\n")

    A("## 5. 全局对象与 API\n")
    A("### 5.1 `KIT3D.createKit({canvas, options})` 返回的对象\n")
    A("```")
    A("  ".join(kit_api))
    A("```\n")
    A("### 5.2 `Care`（关怀模块）\n")
    A("```")
    A("  ".join(care_api))
    A("```\n")

    A("## 6. 模板实际调用的方法\n")
    A("`kit.*`：" + "、".join(f"`{c}()`" for c in calls) + "\n")
    A("`Care.*`：" + "、".join(f"`{c}()`" for c in care_calls) + "\n")

    A("## 7. 复现三步（任何人拿到包都能重做）\n")
    A("```bash")
    A("# 1) 构建：three + OrbitControls + kit3d + 关怀 全部内联成单文件")
    A("python tools/build_dual_from_cdn.py    # → 学生端.html / 教师端.html")
    A("")
    A("# 2) 验收：八门禁 + 四视角截图，任一 FAIL 不许交付")
    A("node tools/render-check.mjs \"file:///<绝对路径>/demo-成品-v3.html\" --out shots")
    A("")
    A("# 3) 结构对齐：模板改了就要重新生成本文件")
    A("python tools/derive_structure.py")
    A("```\n")
    A("期望输出：`门禁 8/8 PASS`（groundGap≈0.002、cover≈57%、材质 9 类、零件 8 个）。\n")

    A("## 8. 常见改法（想做 X → 动 Y）\n")
    A("| 我想改 | 改哪里 |")
    A("| --- | --- |")
    A("| 产品换成别的 | 模板里 `/* ---------- 模型 ---------- */` 之后的 `kit.add({...})` 若干条 + `DESC` + `STEPS` |")
    A("| 拆解散得更开 | `playTeardown({distance: 0.14 → 0.2})`（上限受 `size.y*0.42` 限制） |")
    A("| 装配更快/更慢 | `playAssembly({stagger, onEnd})`，单件时长写死 0.85s 在 `stepAssembly` |")
    A("| 皮肤配色 | `kit3d.js` 的 `TOON_PALETTE`（绘本）与 `setStyle` 里的 `sao` 分支 |")
    A("| UI 配色 | 本文件 §2 的 CSS 变量 |")
    A("| 运行步骤 | 模板 `STEPS` 数组（name/brief/caption/focus/scale） |")
    A("| 关怀话术 | `关怀系统.js` 的语料数组；改完必须 `Care.audit()` 返回空 |")
    A("| 门禁阈值 | `kit3d.js` 的 `report()` + `tools/render-check.mjs` |\n")

    io.open(OUT, "w", encoding="utf-8").write("\n".join(L))
    print(f"已生成 {OUT.relative_to(ROOT)}（{OUT.stat().st_size/1024:.0f} KB）")
    print(f"  变量 {len(keys)} 个 / kit API {len(kit_api)} 项 / Care API {len(care_api)} 项")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
