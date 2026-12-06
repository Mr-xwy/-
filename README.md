# PBL Engine v3 · 智能硬件项目式学习技能包

> 给一个嵌入式想法就可以直接生成整套学习链路。

拿到包，先跑一条命令，确认它在你机器上真的能复现：

```bash
python tools/selfcheck.py
```

期望结尾是 `结论：可以复现，允许交付`。

---

## 三分钟上手

```bash
# 1. 构建全部页面（改完 assets/ 模板后跑这一串）
python tools/build_dual_from_cdn.py     # → 学生端.html / 教师端.html
python tools/build_workbench_v2.py      # → 工作台.html（DIY 安装）
python tools/build_metaphor.py          # → 隐喻机.html（内部运转）
python tools/build_knowledge_map.py     # → 知识地图.html
python tools/build_signal.py            # → 信号可视化.html
python tools/build_quiz.py              # → 作业卷.html

# 2. 验收：全套门禁 + 链接完整性
python tools/check_all.py               # 14 项交付物 + 12 道质量门禁
python tools/quality_gate.py            # 零件数/材质/动效/视觉下限
python tools/audit_links.py             # 导航 20 个链接全部可打开
python tools/check_partkit.py           # 零件库 23 个生成器 + 冒烟测试

# 3. 验收截图（可选，需 Chrome）
node tools/render-check.mjs "file:///<绝对路径>/学生端.html" --out shots

# 4. 打包
python tools/package.py v9              # → pbl-engine-v9.zip
```

`node tools/render-check.mjs` 需要本机有 Chrome；
没有 Node 时，至少用 `python tools/selfcheck.py` 做静态校验。

---

## 包里有什么

```
SKILL.md                       技能主文档（做什么、红线、流程）
assets/
  kit3d.js                     三维能力层：图元/材质/取景/拆解/装配/三皮肤/剖切/导演/指标/助教
  成品模板.html                 成品页模板：五视图 × 三皮肤 + 六页签 + 关怀
  关怀系统.js                   关怀模块：125 条纯温度语料 + 节流浮现 + audit() 自检
  知识地图.html                 神经元 / 世界之树二选一（绘本·写实两画法）
  vendor/                      three.js r160 + OrbitControls（构建时内联，勿手改）
tools/
  build_v3.py                  三件套 → 单文件
  render-check.mjs             CDP 八门禁 + 截图
  derive_structure.py          从真实文件抽结构对照表（变量/id/class/API）
  selfcheck.py                 复现自检
references/
  threejs实现手册.md            施工图：为什么这么写 + 关键代码 + 11 条踩坑
  成品结构对照表.md             变量 = 值、DOM 树、API 清单（自动生成）
  三维质量门禁.md / 前端视觉规范.md / 依赖与降级.md
scripts/                       PPT / 教案 / 一致性 / 环境探测
eval/                          10 个评测任务 + 评分表
memory/                        CCG 功能归档（六要素）
```

---

## 想改东西时看哪里

| 想做的事 | 打开 |
| --- | --- |
| 换产品、改模型 | `assets/成品CDN模板.html` 里 `/* ---------- 模型 ---------- */` 之后的 `kit.add({...})` |
| 改配色 | `references/成品结构对照表.md` §2（CSS 变量三套值） |
| 改三维行为 | `references/threejs实现手册.md` |
| 改关怀话术 | `assets/关怀系统.js`，改完必须 `Care.audit()` 返回空 |
| 改验收标准 | `assets/kit3d.js` 的 `report()` + `tools/render-check.mjs` |

---

## 环境要求

- Python 3.10+（无需第三方库即可构建；生成 PPT/Word 才需要 python-pptx / python-docx）
- Node 18+ 与 Chrome（仅三维验收用）
- 纯离线：成品 HTML 不依赖网络、不需要 CDN、不需要 API Key

## 主交付物：15 个可执行页面

**默认双端**（同一套代码，按角色裁剪导航与封面口径）：

| 页面 | 大小 | 说明 |
| --- | --- | --- |
| `学生端.html` | 257 KB | 陪做口径 · 9 项导航 · 9 tab · 含工程图模式 |
| `教师端.html` | 257 KB | 备课口径 · 11 项导航 · 9 tab · 含工程图模式 |

两端都自带：9 个 tab（介绍/接线/成本/FAQ/图解/信号/运行/看板/代码）、25 条淘宝链接、代码下载、浅读/深读切换、三风格（写实/绘本/SAO）、**工程图模式（◈ 按钮或 E 键开关）**。

**专项页面**：

| 页面 | 大小 | 说明 |
| --- | --- | --- |
| `工作台.html` | 1505 KB | **DIY 安装**：18 步顺序引导、拖到正确位置才吸附、装错弹回 |
| `隐喻机.html` | 1444 KB | 内部运转：6 条信号轨迹同时流动 |
| `知识地图.html` | 1416 KB | 神经元 / 世界之树双视图 |
| `信号可视化.html` | 50 KB | UART / I²C 位级波形 |
| `作业卷.html` | 49 KB | 13 客观题自动判分 + 3 主观题判分点 |

**正解样板**（`examples/守时药盒S1/`，36 文件）：完整产品系统，含成品可视化、教学资源包、方案回执、成果墙、成绩看板、教案。

> 构建顺序：`build_dual_from_cdn.py`（双端）→ `build_workbench_v2.py`（工作台）→ `build_metaphor.py` / `build_knowledge_map.py` / `build_signal.py` / `build_quiz.py`。改功能只改 `assets/` 里的模板，再重新构建。

---

## 与原包（pbl-engine技能包-最终版.zip）的结构对照

| 原包 | 本包 | 说明 |
| --- | --- | --- |
| `SKILL.md`（75 KB） | `SKILL.md` | 保留原包的硬规则骨架，换成"60 秒契约 + 五视图 + 三皮肤 + 关怀"，不再堆砌条文 |
| `assets/成品CDN模板.html` | `assets/成品CDN模板.html` | **新版**（3D、五视图、三皮肤）；原版留档为 `成品模板-1.0参考.html` |
| （旧包）`神经元学习地图模板.html`（721 KB，2D，已迁到 `assets/_旧版/`） | `assets/知识地图-3D模板.html` + `一体化.html` | 用 three.js 真三维替代（神经元 / 世界之树） |
| `assets/信号可视化模板.html`、`教学资源模板.html`、`隐喻机模板.html` | 原样保留 | 仍然可用 |
| `references/` 8 个知识库 | 原样保留 | 硬件型号 / 物料价格 / 代码模板 / 代码规范 / 测试用例 / 错误案例 / 软件工具 / 成品HTML模块规范 |
| `模型库/`（10 类硬件 + 4 类抽象主题） | 原样保留 | 概念图 + 结构拆分，29 个文件 |
| —（原包没有） | `assets/kit3d.js` | 三维能力层：图元、材质、取景、拆解/装配、三皮肤、剖切、导演、指标 |
| —（原包没有） | `assets/关怀系统.js` | 125 条纯温度语料 + 节流浮现 + `audit()` |
| —（原包没有） | `references/threejs实现手册.md` | 施工图：内联、图元、取景迭代、拆解数学、三皮肤、11 条踩坑 |
| —（原包没有） | `references/成品结构对照表.md` | 自动生成：CSS 变量 = 值、DOM 树、API 清单 |
| —（原包没有） | `tools/` `scripts/` `eval/` | 构建、验收、PPT/Word、评测 |

### PPT 能力

```bash
python scripts/make_pptx.py scripts/demo-slides.json 课件.pptx
# 已实测：8 页、427 KB；缺 python-pptx 时自动降级为可打印 HTML
```

### 一键验证

```bash
python tools/selfcheck.py     # 依赖 / 构建 / 产物 / 文档新鲜度 / 关怀语料
```

## 哪个文件演示哪个产品（别再混）

| 文件 | 演示产品 | 用途 |
| --- | --- | --- |
| `一体化.html` / `assets/一体化模板.html` | 阅读灯（自动调光） | 主交付物：产品 3D + 知识地图 + 关怀 + 双端 |
| `assets/成品CDN模板.html` | 守时药盒 S1 | 产品页模板（AI 按它抄产品的建模/文案） |
| `药盒-成品.html` | 守时药盒 S1 | 药盒独立成品页 |
| `慧瞳G1-课件.pptx` / `慧瞳G1-教案.docx` | 慧瞳 G1 智能眼镜 | 教师端生出的教学产物（python 生成） |

> 三个产品（阅读灯 / 药盒 / 眼镜）各有各的文件，互不串词。若你要把「一体化」的主示例也换成药盒或眼镜，告诉我，我统一迁一个。

## 双端：AI 先问，界面可改

触发技能后，AI **第一步只问一句**「做作品（学生）还是上课（老师）」，据此定端；界面右上角 `⇄` 只是二次切换。学生端文案=做作品语气，教师端文案=授课语气，两端不混用。
