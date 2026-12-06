"""完整性核对：逐项列出 skill 包里"应该有"和"实际有"的内容。"""
import zipfile
from pathlib import Path

ZIP = Path(r"D:\deepseek\review\pbl-engine-v9.zip")

REQUIRED = {
    "顶层文件": ["SKILL.md", "skill.json", "README.md", "CREDITS.md"],
    "交付页面": [
        "学生端.html", "教师端.html", "工作台.html", "隐喻机.html",
        "知识地图.html", "信号可视化.html", "作业卷.html", "一体化.html",
        "守时药盒S1-成品v3.html", "守时药盒S1-成品可视化.html",
        "守时药盒S1-教学资源包.html", "守时药盒S1-方案与过程回执.html",
        "守时药盒S1-作业卷.html",
        "lesson-word.html", "scoreboard.html", "student-wall.html",
    ],
    "核心 assets": [
        "assets/成品CDN模板.html", "assets/成品内联模板.html",
        "assets/工作台模板.html", "assets/内部运转模板.html",
        "assets/知识地图-3D模板.html", "assets/信号可视化模板.html",
        "assets/作业卷模板.html", "assets/一体化模板.html",
        "assets/kit3d.js", "assets/partkit.js", "assets/关怀系统.js",
        "assets/工程图模式.js", "assets/DIY安装系统.js",
        "assets/vendor/three.module.js", "assets/vendor/OrbitControls.js",
    ],
    "核心 tools": [
        "tools/build_dual_from_cdn.py", "tools/build_workbench_v2.py",
        "tools/build_metaphor.py", "tools/build_knowledge_map.py",
        "tools/build_signal.py", "tools/build_quiz.py",
        "tools/check_all.py", "tools/quality_gate.py",
        "tools/verify_zip.py", "tools/package.py",
        "tools/audit_links.py", "tools/check_partkit.py",
        "tools/test_partkit.mjs",
    ],
    "文档 references": [
        "references/成品达标标准.md", "references/双端需求分析.md",
        "references/产品数据契约.md", "references/动效与流动规范.md",
        "references/建模细节规范.md", "references/视觉下限.md",
        "references/零件模型知识库.md", "references/工程图式可视化规范.md",
        "references/物料价格库.md", "references/代码规范库.md",
        "references/硬件型号库.md", "references/错误案例库.md",
        "references/测试用例库.md", "references/代码模板库.md",
    ],
    "正解样板": [
        "examples/守时药盒S1/PRODUCT_DATA.json",
        "examples/守时药盒S1/firmware/src/main.cpp",
        "examples/守时药盒S1/守时药盒S1-成品可视化.html",
        "examples/守时药盒S1/守时药盒S1-作业卷.html",
        "examples/守时药盒S1/student-wall.html",
        "examples/守时药盒S1/scoreboard.html",
        "examples/守时药盒S1/lesson-word.html",
    ],
    "模型库": ["模型库/README.md"],
}

with zipfile.ZipFile(ZIP) as z:
    names = set(z.namelist())
    total = len(names)

    print(f"压缩包: {ZIP.name}  ({ZIP.stat().st_size/1024/1024:.2f} MB)")
    print(f"总条目: {total}\n")

    all_ok = True
    for group, items in REQUIRED.items():
        print(f"── {group} ──")
        for it in items:
            ok = it in names
            if not ok:
                all_ok = False
            print(f"  {'✓' if ok else '✗'} {it}")
        print()

    # 统计各目录
    print("── 各目录文件数 ──")
    for d in sorted({n.split('/')[0] for n in names if '/' in n}):
        cnt = len([n for n in names if n.startswith(d + '/')])
        print(f"  {d:14} {cnt} 个")

    print()
    print("✅ 全部必备项齐全" if all_ok else "❌ 有缺失项，见上面标 ✗ 的")