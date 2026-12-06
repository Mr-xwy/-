/*
 * protocol.h —— 维护串口帧协议（固件与上位机/PC 工具共用同一份定义）
 * 规则依据：CS-018（帧头/长度/CRC）、CS-019（CRC 校验）、CS-080（通信规范）、CS-090（长度上限）
 * 复用模板：代码模板库 模板 22（UART 帧协议 + CRC16）
 *
 * 帧结构：AA | LEN | PAYLOAD[LEN] | CRC_L | CRC_H
 * CRC：CRC16-CCITT，多项式 0x1021，初值 0xFFFF，覆盖 AA..PAYLOAD
 */
#ifndef PROTOCOL_H
#define PROTOCOL_H

#include <stdint.h>
#include <stddef.h>

#define FRAME_HEAD      0xAA
#define FRAME_MAX_LEN   64

/* 下行命令（PC → 药盒） */
#define CMD_GET_STATUS  0x01
#define CMD_SET_TIME    0x02
#define CMD_SET_PLAN    0x03
#define CMD_GET_LOG     0x04

/* 上行应答（药盒 → PC） */
#define RSP_STATUS      0x81
#define RSP_ACK         0x82
#define RSP_ERROR       0x83
#define RSP_LOG         0x84

#ifdef __cplusplus
extern "C" {
#endif

/* 组帧：返回帧总长度（LEN+4），超长返回 0 */
size_t frame_build(uint8_t *out, size_t out_cap,
                   const uint8_t *payload, uint8_t len);

/* 解帧：返回 1 成功并输出 payload/len；失败返回 0（帧头/长度/CRC 任一不合法） */
int frame_parse(const uint8_t *buf, size_t buflen,
                uint8_t *payload, uint8_t *len_out, size_t payload_cap);

uint16_t crc16_ccitt(const uint8_t *data, size_t len);

/* 流式解帧器：逐字节喂入，命中完整帧时回调消耗长度 */
typedef struct {
  uint8_t  buf[FRAME_MAX_LEN + 8];
  uint16_t len;
} frame_rx_t;

void frame_rx_init(frame_rx_t *rx);
/* 返回 1 表示 buf 中已有一帧，*frame_len 为整帧长度（调用方负责搬运/丢弃） */
int  frame_rx_feed(frame_rx_t *rx, uint8_t byte, uint16_t *frame_len);

#ifdef __cplusplus
}
#endif

#endif /* PROTOCOL_H */