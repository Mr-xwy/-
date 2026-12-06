# CCG 归档 · 压缩包验收（verify_zip + package 打包验包合一）

- **节点 id**：`CCG-20261116-ZIPVERIFY-007`
- **写入时间**：2026-11-16
- **写入方式**：本机无 `cg` 命令，文件归档（可 grep 检索，等同落盘记忆）
- **检索键**：`ZIPVERIFY-007`、`verify_zip`、`package.py`、`压缩包验收`、`验包`

## CCG 六要素

### 1. 功能名
`tools/verify_zip.py` + `tools/package.py` —— 验收「skill 压缩包」本身（而非工作目录），打包与验包合一。

### 2. 生效条件
- 已用 `tools/package.py <版本>` 打出 `pbl-engine-<版本>.zip`；
- 或手动 `python tools/verify_zip.py <zip路径>` 验任意现成 zip。

### 3. 子功能
- verify_zip 五层：①zip 可读/CRC 完整 ②顶层结构齐全（SKILL/skill.json/assets/references/模型库/scripts/tools/eval/memory/成品） ③无杂物（运行时产物目录 render-check-gate、__pycache__、_archive、根目录 demo-*.pptx/docx/html 过期产物、.pyc） ④SKILL 链接 + skill.json 引用都在包内 ⑤成品体积（html 1–2MB、docx/pptx 非空）。
- package.py：EXCLUDE_DIRS/FILES 白名单排除 → 打 zip → 自动跑 verify_zip。

### 4. 执行
```
cd 技能包根
python tools/package.py v9
```
产出 `../pbl-engine-v9.zip` 并打印五层验收结果。

### 5. 验证方式
- 首跑抓到 36 项违禁（render-check-gate 4 图 + __pycache__ + _archive 28 脚本 + .pyc）；
- 修 FORBIDDEN 精确匹配（此前 `demo-`/`render-check-` 宽前缀误伤 scripts/demo-*.json、render-check.mjs）后全绿；
- 最终：98 条目、zip 22.02MB、五层全绿「压缩包验收通过」。

### 6. 不适用条件
- 不验工作目录（那是 check_all 的职责）；verify_zip 只针对打包产物。
- 排除规则用精确匹配：目录用完整名、过期 demo 用具体文件名，禁止宽前缀（会误伤合法示例数据与核心脚本）。
- `_archive/`（28 个历史一次性脚本）不进交付包：其价值已在 git/工作目录，进包只会误导接手者。