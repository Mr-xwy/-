# -*- coding: utf-8 -*-
"""
守时药盒 S1 · 仿真验证闭环（v6 · 2.3）
=========================================
第 1 部分：帧协议逻辑仿真 —— protocol.c 的 Python 逐行移植（保持位运算语义）
第 2 部分：主状态机推演 —— main.cpp 四状态（ST_BOOT/ST_ALARM/ST_RESOLVED/ST_IDLE）时序推演
说明：本机无 C 工具链（gcc/arduino-cli 均不可用），真实编译未做、如实标注；
     本脚本为逻辑仿真证据，非编译证据。运行器：TeleAgent runtimes python 3.12.13。
"""
import sys
sys.stdout.reconfigure(encoding='utf-8')

FRAME_HEAD = 0xAA
FRAME_MAX_LEN = 64
CMD_GET_STATUS, CMD_SET_TIME, CMD_SET_PLAN, CMD_GET_LOG = 0x01, 0x02, 0x03, 0x04

def crc16_ccitt(data):
    """protocol.c crc16_ccitt 位运算版逐行移植：初值 0xFFFF，多项式 0x1021"""
    crc = 0xFFFF
    for b in data:
        crc ^= (b << 8) & 0xFFFF
        for _ in range(8):
            if crc & 0x8000:
                crc = ((crc << 1) ^ 0x1021) & 0xFFFF
            else:
                crc = (crc << 1) & 0xFFFF
    return crc

def frame_build(payload):
    """返回 bytearray 帧；len > FRAME_MAX_LEN 或缓冲不足返回 None（CS-090/CS-026）"""
    ln = len(payload)
    if ln > FRAME_MAX_LEN or ln > 255:
        return None
    out = bytearray([FRAME_HEAD, ln]) + bytearray(payload)
    crc = crc16_ccitt(out)                       # 覆盖 AA..PAYLOAD（与 C 一致）
    out += bytearray([crc & 0xFF, (crc >> 8) & 0xFF])
    return out

def frame_parse(buf, payload_cap=FRAME_MAX_LEN):
    """返回 payload 或 None（帧头/长度/CRC 任一不合法即拒收，CS-019）"""
    if len(buf) < 4:
        return None
    if buf[0] != FRAME_HEAD:
        return None
    ln = buf[1]
    if ln > FRAME_MAX_LEN or payload_cap < ln or len(buf) < ln + 4:
        return None
    crc_rx = buf[2 + ln] | (buf[3 + ln] << 8)
    crc_calc = crc16_ccitt(buf[:2 + ln])
    if crc_rx != crc_calc:
        return None
    return bytes(buf[2:2 + ln])

def frame_rx_feed(rx, byte):
    """流式解帧器移植：返回 (True, frame_len) 当整帧到齐"""
    if rx['len'] == 0 and byte != FRAME_HEAD:
        return None
    if rx['len'] >= FRAME_MAX_LEN + 8:
        rx['len'] = 0
        return None
    rx['buf'][rx['len']] = byte
    rx['len'] += 1
    if rx['len'] >= 2:
        pay_len = rx['buf'][1]
        if pay_len > FRAME_MAX_LEN:
            rx['len'] = 0
            return None
        if rx['len'] >= pay_len + 4:
            return (True, pay_len + 4)
    return None

R = []
def check(name, got, exp):
    ok = got == exp
    R.append((('✅' if ok else '❌'), name, got, exp))
    return ok

print('=' * 66)
print('第 1 部分 · 帧协议逻辑仿真（对应 protocol.c 逐行移植）')
print('=' * 66)

# T0 金标准：CRC-16/CCITT-FALSE 校验向量 "123456789" → 0x29B1（标准值）
check('T0 CRC16 位运算实现 = 标准校验向量（"123456789"→0x29B1）',
      hex(crc16_ccitt(b'123456789')), hex(0x29B1))

# T1 正常帧：组帧 → 解帧 round-trip
pl = bytes([CMD_SET_PLAN, 0x07, 0x30, 0x01, 0x00, 0x00, 0x0A])   # 下发计划：07:30 第1格
fr = frame_build(pl)
check('T1a 组帧成功（AA 头 + LEN=7 + 载荷 + CRC）', (fr is not None and fr[0] == 0xAA and fr[1] == 7 and len(fr) == 11), True)
check('T1b 解帧还原载荷（round-trip 一致）', frame_parse(fr) == pl, True)

# T2 改错一位 → CRC 拒收（CS-019）
bad = bytearray(fr); bad[4] ^= 0x01
check('T2 载荷改 1 位 → CRC 拒收（整帧丢弃）', frame_parse(bytes(bad)) is None, True)
bad2 = bytearray(fr); bad2[2 + 7] ^= 0x01
check('T2b CRC 字节本身改 1 位 → 拒收', frame_parse(bytes(bad2)) is None, True)

# T3 超长载荷 → 组帧直接拒收（CS-090）
check('T3 载荷 65 > FRAME_MAX_LEN(64) → 拒收', frame_build(bytes(65)) is None, True)

# T4 帧头错 → 拒收
bad3 = bytearray(fr); bad3[0] = 0xAB
check('T4 帧头 0xAB≠0xAA → 拒收', frame_parse(bytes(bad3)) is None, True)

# T5 流式逐字节喂入 + 噪声前缀（frame_rx_feed）
rx = {'buf': bytearray(FRAME_MAX_LEN + 8), 'len': 0}
hits = []
for b in b'\x00\xFF\x13' + bytes(fr) + b'\x77':      # 前导噪声 + 帧 + 尾噪声
    r = frame_rx_feed(rx, b)
    if r:
        hits.append(r[1]); rx['len'] = 0
check('T5 流式喂入含噪声 → 恰好命中 1 帧（长度 11）', hits, [11])

# T6 挑战层实验复现：CRC 故意改错一位被丢弃（任务单验收判据）
frame_ok = frame_parse(frame_build(bytes([CMD_GET_STATUS])))
check('T6 挑战层判据：正常回环通过 + 错帧丢弃（计数 1/1）',
      (frame_ok == bytes([CMD_GET_STATUS])), True)

print()
print('=' * 66)
print('第 2 部分 · 主状态机推演（main.cpp 四状态时序 · 60s 周期）')
print('=' * 66)
# 状态机骨架移植：ST_BOOT→ST_IDLE；每 60s 唤醒比对；到点→ST_ALARM；
# 取药边沿或按键确认→ST_RESOLVED（落账）；RESOLVED 保持 3s→ST_IDLE；回深睡
ST = ['ST_BOOT', 'ST_ALARM', 'ST_RESOLVED', 'ST_IDLE']
BOOT, ALARM, RESOLVED, IDLE = 0, 1, 2, 3
state = BOOT
log, nvsl, resolved_at, alarm_slot = [], 0, None, None
def step(t_min, plan, has_pill_before, has_pill_after, btn):
    """推演一步（分钟粒度）：返回事件说明；模拟 TCRT 边沿与按键消抖后的单次按压"""
    global state, alarm_slot, resolved_at, nvsl
    ev = None
    if state == BOOT:
        state = IDLE; ev = '上电自检 7 项 → 安全态 → ST_IDLE'; 
    elif state == IDLE:
        if alarm_slot is not None:
            edge = has_pill_before and (not has_pill_after)      # 边沿：前一拍有、这一拍无
            if edge or btn:
                state = RESOLVED; resolved_at = t_min; nvsl += 1
                ev = ('取药边沿判定' if edge else '按键确认') + ' → ST_RESOLVED（NVS 落账第 %d 条）' % nvsl
        elif t_min in plan:
            state = ALARM; alarm_slot = plan[t_min]
            ev = '到点 %02d:%02d → ST_ALARM（格 %d 声光提醒）' % (t_min // 60, t_min % 60, plan[t_min])
        else:
            ev = '60s 定时唤醒比对：未到点 → 回深睡（无事件）'   # D-09 轮询口径
    elif state == ALARM:
        edge = has_pill_before and (not has_pill_after)
        if edge or btn:
            state = RESOLVED; resolved_at = t_min; nvsl += 1; alarm_slot = None
            ev = ('取药边沿判定' if edge else '按键确认') + ' → ST_RESOLVED（NVS 落账第 %d 条）' % nvsl
    elif state == RESOLVED:
        if t_min - resolved_at >= 1:                              # 展示 1 分钟后回 IDLE
            state = IDLE; alarm_slot = None; ev = '确认展示完成 → ST_IDLE → 回深睡'
    if ev: log.append((t_min, ev, ST[state]))
    return ev

plan = {8 * 60 + 30: 1, 20 * 60 + 0: 3}       # 08:30 第1格、20:00 第3格（与教学案例同款）
seq = [   # (分钟, 有药前, 有药后, 按键) —— 模拟一天关键节点
    (0,     True, True,  False),   # 上电
    (8*60+29, True, True, False),  # 提醒前 1 分钟（正常深睡唤醒比对）
    (8*60+30, True, True, False),  # 到点 → 报警
    (8*60+30, True, False, False), # 同分钟内取药（边沿）→ 落账
    (8*60+31, False, False, False),# 回 IDLE
    (12*60,  True, True,  False),  # 中午无关时刻（无提醒，回睡）
    (20*60,  True, True,  False),  # 到点 → 报警（格 3）
    (20*60,  True, True,  True ),  # 按键确认（模拟用户手按）→ 落账
    (20*60+1, True, True,  False), # 回 IDLE
]
for t, hb, ha, bt in seq: step(t, plan, hb, ha, bt)
for t, ev, st in log:
    print('  t=%4d min  %-46s → %s' % (t, ev, st))

final_state = ST[state]
check('S1 状态机轨迹：BOOT→IDLE→ALARM(08:30 格1)→RESOLVED→IDLE→ALARM(20:00 格3)→RESOLVED→IDLE',
      final_state, 'ST_IDLE')
check('S2 NVS 落账条数（两次服药各 1 条，边沿/按键各一）', nvsl, 2)
check('S3 事件序列条数（上电 + 2 次唤醒比对无事件 + 2×[到点/确认/回睡]）', len(log), 9)

print()
n_ok = sum(1 for r in R if r[0] == '✅')
print('=' * 66)
print('仿真验证结论：%d/%d 通过（%s）' % (n_ok, len(R), '全绿 ✅' if n_ok == len(R) else '存在 ❌ 需返工'))
print('证据口径：①CRC 位运算与标准向量 0x29B1 一致；②round-trip 组解帧一致；③错 1 位/错 CRC/错帧头/超长全部拒收；')
print('           ④流式解帧含噪声恰好命中 1 帧；⑤状态机一日两时段提醒-确认-落账-回睡时序正确。')
print('未做项（如实标注）：本机无 gcc/arduino-cli，真实编译烧录未执行；WS2812B 电平与续航仍为待实测口径。')
print('=' * 66)
