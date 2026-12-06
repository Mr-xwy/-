/*
 * protocol.c —— 帧组包/解包 + CRC16-CCITT（位运算实现，等价于 256 项查表）
 * 规则依据：CS-019 / CS-018 / CS-026（缓冲区边界）/ CS-090（外部长度先校验）
 * 说明：模板 22 给出查表实现，此处用位运算实现以避免“表未填满”导致两端 CRC 不一致的风险
 *       （模板 22 注意事项第 1 条已明确该坑），两端口径完全一致。
 */
#include "protocol.h"

#define FRAME_MIN_LEN  4   /* AA + LEN + CRC_L + CRC_H */

uint16_t crc16_ccitt(const uint8_t *data, size_t len) {
  uint16_t crc = 0xFFFF;
  size_t i;
  if (data == NULL) return 0;               /* CS-001：指针先判空 */
  for (i = 0; i < len; i++) {
    uint8_t b;
    crc ^= (uint16_t)((uint16_t)data[i] << 8);
    for (b = 0; b < 8; b++) {
      if (crc & 0x8000) crc = (uint16_t)((crc << 1) ^ 0x1021);
      else              crc = (uint16_t)(crc << 1);
    }
  }
  return crc;
}

size_t frame_build(uint8_t *out, size_t out_cap,
                   const uint8_t *payload, uint8_t len) {
  uint16_t crc;
  uint8_t i;
  if (out == NULL || payload == NULL) return 0;
  if (len > FRAME_MAX_LEN) return 0;                    /* CS-090 */
  if (out_cap < (size_t)len + 4u) return 0;             /* CS-026 */

  out[0] = FRAME_HEAD;
  out[1] = len;
  for (i = 0; i < len; i++) out[2 + i] = payload[i];

  crc = crc16_ccitt(out, (size_t)len + 2u);
  out[2 + len]     = (uint8_t)(crc & 0xFF);
  out[3 + len]     = (uint8_t)(crc >> 8);
  return (size_t)len + 4u;
}

int frame_parse(const uint8_t *buf, size_t buflen,
                uint8_t *payload, uint8_t *len_out, size_t payload_cap) {
  uint8_t len;
  uint16_t crc_rx, crc_calc;
  uint8_t i;

  if (buf == NULL || payload == NULL || len_out == NULL) return 0;
  if (buflen < FRAME_MIN_LEN) return 0;
  if (buf[0] != FRAME_HEAD) return 0;

  len = buf[1];
  if (len > FRAME_MAX_LEN) return 0;                    /* CS-090：长度上限 */
  if (payload_cap < len) return 0;
  if (buflen < (size_t)len + 4u) return 0;

  crc_rx   = (uint16_t)(buf[2 + len] | ((uint16_t)buf[3 + len] << 8));
  crc_calc = crc16_ccitt(buf, (size_t)len + 2u);
  if (crc_rx != crc_calc) return 0;                     /* CS-019：CRC 不符丢弃 */

  for (i = 0; i < len; i++) payload[i] = buf[2 + i];
  *len_out = len;
  return 1;
}

void frame_rx_init(frame_rx_t *rx) {
  if (rx == NULL) return;
  rx->len = 0;
}

int frame_rx_feed(frame_rx_t *rx, uint8_t byte, uint16_t *frame_len) {
  if (rx == NULL || frame_len == NULL) return 0;

  /* 帧未起始：只在遇到帧头时开始缓存（丢弃噪声字节） */
  if (rx->len == 0 && byte != FRAME_HEAD) return 0;

  if (rx->len >= sizeof(rx->buf)) {                     /* CS-002：越界保护 */
    frame_rx_init(rx);
    return 0;
  }
  rx->buf[rx->len++] = byte;

  if (rx->len >= 2) {
    uint8_t pay_len = rx->buf[1];
    if (pay_len > FRAME_MAX_LEN) { frame_rx_init(rx); return 0; }
    if (rx->len >= (uint16_t)(pay_len + 4u)) {
      *frame_len = (uint16_t)(pay_len + 4u);
      return 1;                                          /* 整帧到齐，CRC 由 frame_parse 复核 */
    }
  }
  return 0;
}