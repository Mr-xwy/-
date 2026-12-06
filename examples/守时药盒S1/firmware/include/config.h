/*
 * config.h —— 守时药盒 S1 集中配置
 * 规则依据：CS-042（配置集中，禁止散落魔法值）、CS-030/CS-041（版本号）、CS-008（常量命名）
 * 复用模板：代码模板库 模板 21（ESP32 完整工程骨架 · config.h）
 */
#ifndef CONFIG_H
#define CONFIG_H

/* ---------- 版本 ---------- */
#define FW_VERSION      "1.2.0"
#define FW_BUILD_DATE   __DATE__ " " __TIME__

/* ---------- 引脚分配（ESP32-S3-WROOM-1，3.3V 逻辑）----------
 * 避让：GPIO0/45/46（strapping）、GPIO19/20（USB）、GPIO26–37（Flash/PSRAM）
 * 依据：硬件型号库 hw-esp32-s3-wroom-1 + CS-064（复用功能查表）
 */
#define PIN_I2C_SDA      8    /* DS3231 SDA / OLED SDA */
#define PIN_I2C_SCL      9    /* DS3231 SCL / OLED SCL */
#define PIN_WS2812       4    /* 4 颗 WS2812B 串联，DIN（串 330Ω） */
#define PIN_BUZZER       5    /* 有源蜂鸣器，经 S8050 NPN + 1k 基极电阻 */
#define PIN_BTN_OK       6    /* 已服药确认键（INPUT_PULLUP，低有效） */
#define PIN_BTN_NEXT     7    /* 翻页/长按进入配网（INPUT_PULLUP，低有效） */
#define PIN_TCRT_1      10    /* 1 号药格 取药检测 DO */
#define PIN_TCRT_2      11    /* 2 号药格 取药检测 DO */
#define PIN_TCRT_3      12    /* 3 号药格 取药检测 DO */
#define PIN_TCRT_4      13    /* 4 号药格 取药检测 DO */
#define PIN_SENSOR_PWR  14    /* AO3400 栅极：4 路 TCRT 电源门控（高=通电） */
#define PIN_VBAT_ADC     1    /* ADC1_CH0：100k/100k 分压测电池 */
#define PIN_UART1_TX    17    /* 维护串口 TX（对外帧协议） */
#define PIN_UART1_RX    18    /* 维护串口 RX */

/* ---------- I2C ---------- */
#define OLED_I2C_ADDR    0x3C
#define RTC_I2C_ADDR     0x68   /* 与 OLED 0x3C 不冲突（ERR-025 排查结论） */
#define I2C_FREQ_HZ      400000
#define I2C_TIMEOUT_MS   20     /* CS-017：I2C 读写必须有超时 */

/* ---------- 显示 ---------- */
#define OLED_W           128
#define OLED_H           64
#define OLED_CONTRAST    0x8F

/* ---------- 提醒策略 ---------- */
#define SLOT_COUNT        4
#define ALARM_TIMEOUT_MS  300000UL   /* 5 分钟无人确认 → 记“漏服” */
#define BEEP_ON_MS        600
#define BEEP_OFF_MS       600
#define BEEP_FREQ_HZ      2730       /* 有源蜂鸣器由高低电平驱动，频率仅用于 tone 兼容 */
#define LED_BRIGHTNESS    48
#define POLL_PERIOD_S     60         /* 深睡定时唤醒周期（每 60s 校一次计划） */
#define UART_STATUS_MS    5000       /* 维护口状态帧周期 */

/* ---------- 传感器 ---------- */
#define TCRT_PWR_SETTLE_MS  4        /* 上电后稳定时间 */
#define TCRT_SAMPLE_MS      500      /* 提醒状态下采样周期 */
#define TCRT_ACTIVE_LEVEL   LOW      /* DO=LOW 表示检测到反射（有药/有盖） */

/* ---------- 电池 ---------- */
#define VBAT_DIVIDER      2.0f       /* 100k/100k 分压 → 实际电压 = 采样 × 2 */
#define VBAT_FULL_MV      4150
#define VBAT_LOW_MV       3500       /* 低于此值 OLED 提示充电 */
#define VBAT_CRIT_MV      3300       /* 低于此值强制休眠保护电芯 */

/* ---------- 网络 ---------- */
#define WIFI_SSID         "YOUR_SSID"
#define WIFI_PASS         "YOUR_PASS"
#define HTTP_PORT         80
#define WIFI_CONNECT_MS   12000      /* 单次连接上限，避免卡死主循环（CS-027） */
#define NTP_SERVER        "ntp.aliyun.com"
#define TZ_OFFSET_S       8 * 3600   /* 东八区 */
#define AWAKE_WINDOW_MS   15000UL    /* 醒来后提供 HTTP 服务的时间窗 */
#define CONFIG_MODE_MS    180000UL   /* 长按进入配网模式，保持唤醒 3 分钟 */
#define LONG_PRESS_MS     5000

/* ---------- 状态码 / 错误码 ---------- */
enum ErrCode : uint8_t {
  ERR_NONE      = 0x00,
  ERR_RTC_INIT  = 0x01,
  ERR_OLED_INIT = 0x02,
  ERR_I2C_TIMEOUT = 0x03,
  ERR_SENSOR    = 0x04,
  ERR_WIFI      = 0x05,
  ERR_PLAN      = 0x06,
  ERR_FRAME     = 0x07,
  ERR_LOW_BATT  = 0x08
};

#endif /* CONFIG_H */