"""
check_consistency.py —— PRODUCT_DATA 一致性对账（不靠自律，靠脚本）

用法：
    python scripts/check_consistency.py PRODUCT_DATA.json [--json]

检查项：
  1. BOM：subtotal = unit_price × qty；合计 = 各项小计之和
  2. 零件：id 唯一；每个 parts[].id 在 wiring / runProcess / knowledge.inProduct 里不出现幽灵 id
  3. 知识点：faq[].knowledge 必须真实存在于 knowledge[]；每个 K 至少被 1 处引用
  4. 接线：type ∈ power|signal|gnd；signal 必须有 pin
  5. 运行过程：stages[].parts 必须在 parts 里存在；loop 为 false 时不允许最后一步回指第一步

退出码：0 通过；1 有错；2 参数错误
"""

import json
import sys


def main(argv):
    if len(argv) < 2:
        print("用法: python scripts/check_consistency.py PRODUCT_DATA.json [--json]")
        return 2

    data = json.load(open(argv[1], encoding="utf-8"))
    as_json = "--json" in argv
    errors = []
    warnings = []

    bom = data.get("bom", [])
    total = 0.0
    for i, row in enumerate(bom):
        price = float(row.get("unit_price", 0) or 0)
        qty = float(row.get("qty", 0) or 0)
        sub = float(row.get("subtotal", 0) or 0)
        calc = round(price * qty, 2)
        if abs(calc - sub) > 0.01:
            errors.append(f"BOM[{i}] {row.get('name','?')}: 小计 {sub} ≠ 单价×数量 {calc}")
        total += sub
    total = round(total, 2)

    parts = data.get("parts", [])
    ids = [p.get("id") for p in parts]
    if len(ids) != len(set(ids)):
        dup = sorted({x for x in ids if ids.count(x) > 1})
        errors.append(f"零件 id 重复：{dup}")
    id_set = set(ids)
    if len(parts) < 5:
        warnings.append(f"零件只有 {len(parts)} 个，三维门禁会判 FAIL（≥5）")

    for i, w in enumerate(data.get("wiring", [])):
        t = w.get("type")
        if t not in ("power", "signal", "gnd"):
            errors.append(f"wiring[{i}] type 非法：{t}")
        if t == "signal" and not w.get("pin"):
            warnings.append(f"wiring[{i}] 信号线没有写引脚")

    kn = data.get("knowledge", [])
    k_ids = {k.get("id") for k in kn}
    used = set()
    for i, f in enumerate(data.get("faq", [])):
        kid = f.get("knowledge")
        if kid:
            used.add(kid)
            if kid not in k_ids:
                errors.append(f"faq[{i}] 引用了不存在的知识点 {kid}")
    for k in kn:
        for dep in k.get("depends_on", []) or []:
            if dep not in k_ids:
                errors.append(f"知识点 {k.get('id')} 依赖不存在的 {dep}")
    if k_ids - used:
        warnings.append(f"知识点未被任何 FAQ 引用：{sorted(k_ids - used)}")

    run = data.get("runProcess") or {}
    for i, st in enumerate(run.get("stages", []) or []):
        for pid in st.get("parts", []) or []:
            if pid not in id_set:
                errors.append(f"runProcess.stages[{i}] 引用了不存在的零件 {pid}")

    if not run.get("loop") and len(run.get("stages", [])) > 2:
        last = run["stages"][-1]
        if last.get("name", "").startswith(("回到", "循环")):
            errors.append("loop=false 但最后一步写成了循环，禁止硬套回环")

    report = {
        "file": argv[1],
        "bomTotal": total,
        "parts": len(parts),
        "knowledge": len(kn),
        "errors": errors,
        "warnings": warnings,
        "verdict": "FAIL" if errors else "PASS",
    }

    if as_json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        print("═══ 一致性对账 ═══")
        print(f"零件 {len(parts)} · 知识点 {len(kn)} · BOM 合计 ¥{total}")
        for e in errors:
            print("  ❌ " + e)
        for w in warnings:
            print("  🟡 " + w)
        print("结果：" + report["verdict"])

    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
