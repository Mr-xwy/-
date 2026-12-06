/*
 * main.cpp —— 守时药盒 S1 固件主程序
 * 平台：ESP32-S3-WROOM-1（Arduino-ESP32 / PlatformIO）
 * 结构：非阻塞状态机 + 深睡轮询 + 维护串口帧协议 + 本地 HTTP 看板接口
 *
 * 规则依据：
 *   CS-009 非阻塞（millis 状态机，无长 delay）
 *   CS-014/CS-043 状态机
 *   CS-017 I2C 超时；CS-018/019 串口帧 + CRC；CS-027 超时上限
 *   CS-030/041 版本号；CS-070/071 低功耗与唤醒
 *   CS-020/099 失效安全（上电默认蜂鸣器关闭、LED 熄灭）
 * 复用模板：代码模板库 模板 21（ESP32 工程骨架）、模板 22（帧协议）
 */
#include <Arduino.h>
#include <Wire.h>
#include <WiFi.h>
#include <WebServer.h>
#include <Preferences.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <RTClib.h>
#include <Adafruit_NeoPixel.h>
#include <ArduinoJson.h>
#include "config.h"
#include "protocol.h"

/* ---------------- 数据结构 ---------------- */
struct SlotPlan {
  uint8_t hour;
  uint8_t minute;
  uint8_t enabled;
  char    label[8];          /* ASCII：SSD1306 内置字库无中文，中文标签见方案文档说明 */
};

struct LogRec {
  uint16_t year;
  uint8_t  mon, day, hour, minute;
  uint8_t  slot;
  uint8_t  status;           /* 1=已服 2=漏服 */
};

enum PillState : uint8_t { ST_BOOT, ST_ALARM, ST_RESOLVED, ST_IDLE };

/* ---------------- 全局对象 ---------------- */
RTC_DS3231             rtc;
Adafruit_SSD1306       oled(OLED_W, OLED_H, &Wire, -1);
Adafruit_NeoPixel      leds(SLOT_COUNT, PIN_WS2812, NEO_GRB + NEO_KHZ800);
WebServer              server(HTTP_PORT);
Preferences            prefs;
HardwareSerial         uart1(1);

static SlotPlan  g_plan[SLOT_COUNT];
static PillState g_state = ST_BOOT;
static uint8_t   g_dueSlot = 0xFF;
static uint32_t  g_alarmStartMs = 0;
static uint32_t  g_resolvedMs = 0;
static uint32_t  g_lastBeepMs = 0;
static uint32_t  g_beepOffAt = 0;
static bool      g_beepOn = false;
static bool      g_syncDone = false;
static bool      g_serverUp = false;
static uint32_t  g_lastTCRTMs = 0;
static uint32_t  g_lastUartMs = 0;
static uint32_t  g_lastLedMs = 0;
static bool      g_hasPill[SLOT_COUNT] = {true, true, true, true};
static bool      g_prevPill[SLOT_COUNT] = {true, true, true, true};
static uint16_t  g_battMv = 0;
static bool      g_wifiReady = false;
static uint32_t  g_awakeDeadlineMs = 0;
static bool      g_configMode = false;
static frame_rx_t g_rx;
static uint8_t   g_err = ERR_NONE;

/* 保留在 RTC 内存：深睡不清零，掉电清零（仅做“本次是否已提醒”去抖，不作为唯一记录） */
RTC_DATA_ATTR static uint8_t s_lastAlarmSlot = 0xFF;
RTC_DATA_ATTR static uint16_t s_lastAlarmY = 0;
RTC_DATA_ATTR static uint8_t s_lastAlarmM = 0;
RTC_DATA_ATTR static uint8_t s_lastAlarmD = 0;

/* 日志环形缓冲（NVS 持久化，掉电不丢） */
static LogRec g_log[40];
static uint8_t g_logCount = 0;
static uint8_t g_logHead = 0;

/* ---------------- 小工具 ---------------- */
static const uint32_t SLOT_COLOR[SLOT_COUNT] = {
  0xFF9F1C, 0x2ED573, 0x2D9CDB, 0xBB6BD9
};
static const char* SLOT_DEFAULT_LABEL[SLOT_COUNT] = { "MORN", "NOON", "EVE", "NIGHT" };

static void beep(bool on) {
  if (on) {
    tone(PIN_BUZZER, BEEP_FREQ_HZ);
  } else {
    noTone(PIN_BUZZER);
    digitalWrite(PIN_BUZZER, LOW);
  }
}

/* ---------------- 计划读写 ---------------- */
static void loadDefaultPlan() {
  const uint8_t h[SLOT_COUNT] = { 7, 12, 18, 21 };
  const uint8_t m[SLOT_COUNT] = { 30, 30, 30, 0 };
  for (uint8_t i = 0; i < SLOT_COUNT; i++) {
    g_plan[i].hour = h[i];
    g_plan[i].minute = m[i];
    g_plan[i].enabled = 1;
    strncpy(g_plan[i].label, SLOT_DEFAULT_LABEL[i], sizeof(g_plan[i].label) - 1);
    g_plan[i].label[sizeof(g_plan[i].label) - 1] = '\0';
  }
}

static void loadPlan() {
  size_t n = prefs.getBytesLength("plan");
  if (n == sizeof(g_plan) && prefs.getBytes("plan", g_plan, sizeof(g_plan)) == sizeof(g_plan)) {
    return;
  }
  loadDefaultPlan();
}

static void savePlan() {
  prefs.putBytes("plan", g_plan, sizeof(g_plan));
}

static void loadLog() {
  g_logCount = prefs.getUChar("ln", 0);
  g_logHead  = prefs.getUChar("lh", 0);
  if (g_logCount > 40) g_logCount = 0;
  size_t n = prefs.getBytesLength("log");
  if (n == sizeof(g_log)) {
    prefs.getBytes("log", g_log, sizeof(g_log));
  } else {
    memset(g_log, 0, sizeof(g_log));
    g_logCount = 0;
    g_logHead = 0;
  }
}

static void appendLog(const DateTime &t, uint8_t slot, uint8_t status) {
  LogRec r;
  r.year = (uint16_t)t.year();
  r.mon = (uint8_t)t.month();
  r.day = (uint8_t)t.day();
  r.hour = (uint8_t)t.hour();
  r.minute = (uint8_t)t.minute();
  r.slot = slot;
  r.status = status;

  g_log[g_logHead] = r;
  g_logHead = (uint8_t)((g_logHead + 1) % 40);
  if (g_logCount < 40) g_logCount++;

  prefs.putBytes("log", g_log, sizeof(g_log));
  prefs.putUChar("ln", g_logCount);
  prefs.putUChar("lh", g_logHead);
}

/* 当天该格是否已有记录（防重复提醒） */
static bool loggedToday(const DateTime &now, uint8_t slot) {
  for (uint8_t i = 0; i < g_logCount; i++) {
    uint8_t idx = (uint8_t)((g_logHead + 40 - 1 - i) % 40);
    const LogRec &r = g_log[idx];
    if (r.year == (uint16_t)now.year() && r.mon == now.month() &&
        r.day == now.day() && r.slot == slot) {
      return true;
    }
  }
  return false;
}

/* 找出“现在应提醒”的药格：落在 [计划时间, 计划时间+10min] 且当天未记录 */
static int findDueSlot(const DateTime &now) {
  uint16_t nowMin = (uint16_t)(now.hour() * 60 + now.minute());
  for (uint8_t i = 0; i < SLOT_COUNT; i++) {
    if (!g_plan[i].enabled) continue;
    uint16_t planMin = (uint16_t)(g_plan[i].hour * 60 + g_plan[i].minute);
    if (nowMin >= planMin && nowMin <= planMin + 10) {
      if (loggedToday(now, i)) continue;
      if (s_lastAlarmSlot == i && s_lastAlarmD == now.day() &&
          s_lastAlarmM == now.month() && s_lastAlarmY == (uint16_t)now.year()) {
        continue;
      }
      return (int)i;
    }
  }
  return -1;
}

/* 计算下一次提醒（分钟数，相对当天 0 点；跨天则 +1440） */
static int nextSlotMinutes(const DateTime &now) {
  uint16_t nowMin = (uint16_t)(now.hour() * 60 + now.minute());
  int best = 24 * 60;
  for (uint8_t i = 0; i < SLOT_COUNT; i++) {
    if (!g_plan[i].enabled) continue;
    int planMin = g_plan[i].hour * 60 + g_plan[i].minute;
    if (planMin >= nowMin && planMin < best) best = planMin;
  }
  return best;
}

/* ---------------- 电池 ---------------- */
static uint16_t readBatteryMv() {
  uint32_t acc = 0;
  for (uint8_t i = 0; i < 8; i++) {           /* 8 次平均，抑制 ADC 跳变（ERR-027） */
    acc += analogReadMilliVolts(PIN_VBAT_ADC);
  }
  float mv = (acc / 8.0f) * VBAT_DIVIDER;
  return (uint16_t)mv;
}

static uint8_t batteryPercent(uint16_t mv) {
  if (mv >= VBAT_FULL_MV) return 100;
  if (mv <= VBAT_CRIT_MV) return 0;
  return (uint8_t)(((uint32_t)(mv - VBAT_CRIT_MV) * 100u) / (VBAT_FULL_MV - VBAT_CRIT_MV));
}

/* ---------------- 显示 ---------------- */
static void oledBoot() {
  oled.clearDisplay();
  oled.setTextSize(1);
  oled.setTextColor(SSD1306_WHITE);
  oled.setCursor(0, 0);
  oled.println("PILLBOX S1");
  oled.print("v"); oled.println(FW_VERSION);
  oled.println("booting...");
  oled.display();
}

static void oledIdle(const DateTime &now) {
  char buf[24];
  oled.clearDisplay();
  oled.setTextSize(2);
  oled.setCursor(0, 0);
  snprintf(buf, sizeof(buf), "%02d:%02d", now.hour(), now.minute());
  oled.print(buf);
  oled.setTextSize(1);
  oled.setCursor(0, 20);
  snprintf(buf, sizeof(buf), "%04d-%02d-%02d", now.year(), now.month(), now.day());
  oled.println(buf);

  oled.setCursor(0, 32);
  snprintf(buf, sizeof(buf), "BATT %u%% %umV", batteryPercent(g_battMv), g_battMv);
  oled.println(buf);

  oled.setCursor(0, 44);
  if (g_configMode) {
    oled.println("CONFIG MODE");
    oled.println("192.168.4.1");
  } else {
    int nx = nextSlotMinutes(now);
    snprintf(buf, sizeof(buf), "NEXT %02d:%02d", (nx % 1440) / 60, (nx % 1440) % 60);
    oled.println(buf);
    oled.println(g_wifiReady ? "WiFi OK" : "WiFi OFF");
  }
  oled.display();
}

static void oledAlarm(uint8_t slot, uint32_t remainMs) {
  char buf[24];
  oled.clearDisplay();
  oled.setTextSize(2);
  oled.setCursor(0, 0);
  snprintf(buf, sizeof(buf), "DOSE %u", (unsigned)(slot + 1));
  oled.println(buf);
  oled.setTextSize(1);
  oled.setCursor(0, 22);
  snprintf(buf, sizeof(buf), "%02d:%02d %s", g_plan[slot].hour, g_plan[slot].minute,
           g_plan[slot].label);
  oled.println(buf);
  oled.setCursor(0, 36);
  oled.println("TAKE NOW");
  oled.setCursor(0, 50);
  snprintf(buf, sizeof(buf), "auto-miss %lus", (unsigned long)(remainMs / 1000UL));
  oled.println(buf);
  oled.display();
}

static void oledMsg(const char *l1, const char *l2) {
  oled.clearDisplay();
  oled.setTextSize(1);
  oled.setCursor(0, 0);
  oled.println(l1);
  if (l2) oled.println(l2);
  oled.display();
}

/* ---------------- LED 呼吸灯 ---------------- */
static void ledBreathe(uint8_t slot, float k) {
  if (k < 0.05f) k = 0.05f;
  if (k > 1.0f) k = 1.0f;
  uint32_t c = SLOT_COLOR[slot];
  uint8_t r = (uint8_t)(((c >> 16) & 0xFF) * k);
  uint8_t g = (uint8_t)(((c >> 8) & 0xFF) * k);
  uint8_t b = (uint8_t)((c & 0xFF) * k);
  for (uint8_t i = 0; i < SLOT_COUNT; i++) {
    leds.setPixelColor(i, i == slot ? leds.Color(r, g, b) : 0);
  }
  leds.show();
}

static void ledTaken(uint8_t slot) {
  for (uint8_t i = 0; i < SLOT_COUNT; i++) {
    leds.setPixelColor(i, i == slot ? leds.Color(0, 120, 30) : 0);
  }
  leds.show();
}

static void ledOff() {
  leds.clear();
  leds.show();
}

/* ---------------- 取药检测（传感器电源门控）---------------- */
static void samplePills() {
  digitalWrite(PIN_SENSOR_PWR, HIGH);
  delay(TCRT_PWR_SETTLE_MS);                   /* 短延时仅用于传感器上电稳定（<=5ms） */
  const uint8_t pins[SLOT_COUNT] = { PIN_TCRT_1, PIN_TCRT_2, PIN_TCRT_3, PIN_TCRT_4 };
  for (uint8_t i = 0; i < SLOT_COUNT; i++) {
    g_prevPill[i] = g_hasPill[i];
    g_hasPill[i] = (digitalRead(pins[i]) == TCRT_ACTIVE_LEVEL);
  }
  digitalWrite(PIN_SENSOR_PWR, LOW);           /* 断电，占空比 <1%：CS-070 */
}

/* ---------------- 提醒状态机 ---------------- */
static void enterAlarm(uint8_t slot, const DateTime &now) {
  g_state = ST_ALARM;
  g_dueSlot = slot;
  g_alarmStartMs = millis();
  g_lastBeepMs = 0;
  s_lastAlarmSlot = slot;
  s_lastAlarmY = (uint16_t)now.year();
  s_lastAlarmM = (uint8_t)now.month();
  s_lastAlarmD = (uint8_t)now.day();

  samplePills();                                /* 先记下初始“有药”状态 */
  oledAlarm(slot, ALARM_TIMEOUT_MS);
  Serial.printf("[ALARM] slot=%u plan=%02u:%02u %s\n", (unsigned)(slot + 1),
                g_plan[slot].hour, g_plan[slot].minute, g_plan[slot].label);
}

static void resolveAlarm(uint8_t slot, uint8_t status, const char *reason) {
  DateTime now = rtc.now();
  appendLog(now, slot, status);
  g_state = ST_RESOLVED;
  g_resolvedMs = millis();
  g_syncDone = false;

  beep(false);
  g_beepOn = false;

  if (status == 1) {
    ledTaken(slot);
    oledMsg("DOSE TAKEN", reason);
  } else {
    ledOff();
    oledMsg("DOSE MISSED", reason);
  }
  Serial.printf("[RESOLVE] slot=%u status=%u reason=%s\n",
                (unsigned)(slot + 1), status, reason);
}

static void handleAlarm() {
  uint32_t elapsed = millis() - g_alarmStartMs;

  /* 超时 → 记漏服（CS-020：不静默失败） */
  if (elapsed >= ALARM_TIMEOUT_MS) {
    resolveAlarm(g_dueSlot, 2, "timeout 5min");
    return;
  }

  /* 蜂鸣：前 60s 急促，之后 5s 一短响，避免持续噪声 */
  uint32_t nowMs = millis();
  if (elapsed < 60000UL) {
    uint32_t period = BEEP_ON_MS + BEEP_OFF_MS;
    bool shouldOn = ((nowMs - g_alarmStartMs) % period) < BEEP_ON_MS;
    if (shouldOn != g_beepOn) {
      g_beepOn = shouldOn;
      beep(shouldOn);
    }
  } else {
    if (nowMs - g_lastBeepMs > 5000UL && !g_beepOn) {
      g_lastBeepMs = nowMs;
      g_beepOn = true;
      g_beepOffAt = nowMs + 150UL;               /* 非阻塞短响：CS-009 */
      beep(true);
    }
    if (g_beepOn && nowMs >= g_beepOffAt) {
      g_beepOn = false;
      beep(false);
    }
  }

  /* LED 呼吸（约 20fps 刷新，降低总线占用） */
  if (nowMs - g_lastLedMs > 50) {
    g_lastLedMs = nowMs;
    float k = 0.5f + 0.5f * sinf((float)nowMs / 420.0f);
    ledBreathe(g_dueSlot, k);
  }

  /* 每 500ms 采一次取药检测：有→无 判为已取药 */
  if (nowMs - g_lastTCRTMs > TCRT_SAMPLE_MS) {
    g_lastTCRTMs = nowMs;
    samplePills();
    if (g_prevPill[g_dueSlot] && !g_hasPill[g_dueSlot]) {
      resolveAlarm(g_dueSlot, 1, "pill removed");
      return;
    }
  }

  /* OLED 倒计时（每秒刷新） */
  static uint32_t lastUi = 0;
  if (nowMs - lastUi > 1000) {
    lastUi = nowMs;
    oledAlarm(g_dueSlot, ALARM_TIMEOUT_MS - elapsed);
  }
}

/* ---------------- 网络 / HTTP ---------------- */
static bool wifiConnect() {
  if (WiFi.status() == WL_CONNECTED) return true;
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  uint32_t t0 = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t0 < WIFI_CONNECT_MS) {
    delay(100);                                  /* 有上限的等待：CS-027 */
  }
  g_wifiReady = (WiFi.status() == WL_CONNECTED);
  if (!g_wifiReady) {
    g_err = ERR_WIFI;
    Serial.println("[WIFI] connect timeout");
  } else {
    configTime(TZ_OFFSET_S, 0, NTP_SERVER);      /* 校时；失败不影响本地 RTC */
  }
  return g_wifiReady;
}

static String statusJson() {
  DateTime now = rtc.now();
  String s = "{";
  s += "\"fw\":\"" FW_VERSION "\",";
  s += "\"time\":\"" + String(now.year()) + "-" +
       (now.month() < 10 ? "0" : "") + String(now.month()) + "-" +
       (now.day() < 10 ? "0" : "") + String(now.day()) + " " +
       (now.hour() < 10 ? "0" : "") + String(now.hour()) + ":" +
       (now.minute() < 10 ? "0" : "") + String(now.minute()) + "\",";
  s += "\"batt_mv\":" + String(g_battMv) + ",";
  s += "\"batt_pct\":" + String(batteryPercent(g_battMv)) + ",";
  s += "\"state\":" + String((int)g_state) + ",";
  s += "\"slots\":[";
  for (uint8_t i = 0; i < SLOT_COUNT; i++) {
    if (i) s += ",";
    s += "{\"id\":" + String(i + 1) +
         ",\"h\":" + String(g_plan[i].hour) +
         ",\"m\":" + String(g_plan[i].minute) +
         ",\"enabled\":" + String(g_plan[i].enabled) +
         ",\"label\":\"" + String(g_plan[i].label) + "\"" +
         ",\"pill\":" + String(g_hasPill[i] ? 1 : 0) + "}";
  }
  s += "],\"log\":[";
  uint8_t shown = g_logCount > 8 ? 8 : g_logCount;
  for (uint8_t i = 0; i < shown; i++) {
    uint8_t idx = (uint8_t)((g_logHead + 40 - 1 - i) % 40);
    const LogRec &r = g_log[idx];
    if (i) s += ",";
    char e[96];
    snprintf(e, sizeof(e),
             "{\"t\":\"%04u-%02u-%02u %02u:%02u\",\"slot\":%u,\"status\":%u}",
             r.year, r.mon, r.day, r.hour, r.minute,
             (unsigned)r.slot + 1u, (unsigned)r.status);
    s += e;
  }
  s += "]}";
  return s;
}

static void handleStatus() {
  server.send(200, "application/json; charset=utf-8", statusJson());
}

static void handlePlanGet() {
  handleStatus();
}

static void handlePlanPost() {
  if (!server.hasArg("plain")) {
    server.send(400, "application/json", "{\"ok\":0,\"err\":\"no body\"}");
    return;
  }
  JsonDocument doc;
  DeserializationError e = deserializeJson(doc, server.arg("plain"));
  if (e) {
    server.send(400, "application/json", "{\"ok\":0,\"err\":\"bad json\"}");
    return;
  }
  JsonArray arr = doc["slots"].as<JsonArray>();
  if (arr.isNull() || arr.size() != SLOT_COUNT) {
    server.send(400, "application/json", "{\"ok\":0,\"err\":\"need 4 slots\"}");
    return;
  }
  for (uint8_t i = 0; i < SLOT_COUNT; i++) {
    JsonObject o = arr[i].as<JsonObject>();
    int h = o["h"] | -1;
    int m = o["m"] | -1;
    if (h < 0 || h > 23 || m < 0 || m > 59) {           /* CS-089：输入校验 */
      server.send(400, "application/json", "{\"ok\":0,\"err\":\"time range\"}");
      return;
    }
    g_plan[i].hour = (uint8_t)h;
    g_plan[i].minute = (uint8_t)m;
    g_plan[i].enabled = (o["enabled"] | 1) ? 1 : 0;
    const char *lb = o["label"] | SLOT_DEFAULT_LABEL[i];
    strncpy(g_plan[i].label, lb, sizeof(g_plan[i].label) - 1);
    g_plan[i].label[sizeof(g_plan[i].label) - 1] = '\0';
  }
  savePlan();
  server.send(200, "application/json", "{\"ok\":1}");
}

static void handleLog() {
  String s = "{\"log\":[";
  for (uint8_t i = 0; i < g_logCount; i++) {
    uint8_t idx = (uint8_t)((g_logHead + 40 - 1 - i) % 40);
    const LogRec &r = g_log[idx];
    if (i) s += ",";
    char e[96];
    snprintf(e, sizeof(e),
             "{\"t\":\"%04u-%02u-%02u %02u:%02u\",\"slot\":%u,\"status\":%u}",
             r.year, r.mon, r.day, r.hour, r.minute,
             (unsigned)r.slot + 1u, (unsigned)r.status);
    s += e;
  }
  s += "]}";
  server.send(200, "application/json; charset=utf-8", s);
}

static void startServer() {
  server.on("/api/status", HTTP_GET, handleStatus);
  server.on("/api/plan", HTTP_GET, handlePlanGet);
  server.on("/api/plan", HTTP_POST, handlePlanPost);
  server.on("/api/log", HTTP_GET, handleLog);
  server.onNotFound([]() {
    server.send(404, "application/json", "{\"ok\":0,\"err\":\"not found\"}");
  });
  server.begin();
  g_serverUp = true;
  Serial.printf("[HTTP] http://%s/\n", WiFi.localIP().toString().c_str());
}

/* ---------------- 维护串口（帧协议）---------------- */
static void sendFrame(uint8_t cmd, const uint8_t *data, uint8_t len) {
  uint8_t payload[FRAME_MAX_LEN];
  uint8_t total = 0;
  uint8_t out[FRAME_MAX_LEN + 8];
  size_t n;

  if (len > FRAME_MAX_LEN - 1) return;
  payload[0] = cmd;
  for (uint8_t i = 0; i < len; i++) payload[1 + i] = data[i];
  total = (uint8_t)(len + 1);

  n = frame_build(out, sizeof(out), payload, total);
  if (n > 0) {
    uart1.write(out, n);
  }
}

static void sendStatusFrame() {
  DateTime now = rtc.now();
  uint8_t d[12];
  d[0] = 1; d[1] = 2;                                   /* 版本 1.2 */
  d[2] = (uint8_t)now.hour();
  d[3] = (uint8_t)now.minute();
  d[4] = (uint8_t)now.second();
  d[5] = (uint8_t)(g_battMv / 10);                      /* 单位 10mV，节省一字节 */
  d[6] = (uint8_t)g_state;
  uint8_t mask = 0;
  for (uint8_t i = 0; i < SLOT_COUNT; i++) if (g_plan[i].enabled) mask |= (uint8_t)(1u << i);
  d[7] = mask;
  d[8] = g_dueSlot;
  d[9] = (uint8_t)batteryPercent(g_battMv);
  d[10] = g_err;
  d[11] = (uint8_t)(g_logCount > 255 ? 255 : g_logCount);
  sendFrame(RSP_STATUS, d, sizeof(d));
}

static void handleCommand(const uint8_t *payload, uint8_t len) {
  if (len < 1) return;
  uint8_t cmd = payload[0];
  uint8_t ack[2];

  switch (cmd) {
    case CMD_GET_STATUS:
      sendStatusFrame();
      break;

    case CMD_SET_TIME: {
      if (len < 7) { ack[0] = cmd; ack[1] = ERR_FRAME; sendFrame(RSP_ERROR, ack, 2); return; }
      rtc.adjust(DateTime(2000 + payload[1], payload[2], payload[3],
                          payload[4], payload[5], payload[6]));
      ack[0] = cmd; ack[1] = ERR_NONE;
      sendFrame(RSP_ACK, ack, 2);
      break;
    }

    case CMD_SET_PLAN: {
      if (len < 1 + SLOT_COUNT * 3) { ack[0] = cmd; ack[1] = ERR_FRAME; sendFrame(RSP_ERROR, ack, 2); return; }
      for (uint8_t i = 0; i < SLOT_COUNT; i++) {
        uint8_t h = payload[1 + i * 3];
        uint8_t m = payload[2 + i * 3];
        uint8_t en = payload[3 + i * 3];
        if (h > 23 || m > 59) { ack[0] = cmd; ack[1] = ERR_PLAN; sendFrame(RSP_ERROR, ack, 2); return; }
        g_plan[i].hour = h;
        g_plan[i].minute = m;
        g_plan[i].enabled = en ? 1 : 0;
      }
      savePlan();
      ack[0] = cmd; ack[1] = ERR_NONE;
      sendFrame(RSP_ACK, ack, 2);
      break;
    }

    case CMD_GET_LOG: {
      DateTime now = rtc.now();
      uint8_t d[1] = { (uint8_t)(g_logCount > 20 ? 20 : g_logCount) };
      sendFrame(RSP_LOG, d, 1);                /* 头包：条数；详细记录走 HTTP /api/log */
      (void)now;
      break;
    }

    default: {
      ack[0] = cmd; ack[1] = ERR_FRAME;
      sendFrame(RSP_ERROR, ack, 2);
      break;
    }
  }
}

static void handleUart() {
  uint8_t frame_len = 0;
  while (uart1.available() > 0) {
    uint8_t b = (uint8_t)uart1.read();
    if (frame_rx_feed(&g_rx, b, &frame_len)) {
      uint8_t payload[FRAME_MAX_LEN];
      uint8_t pay_len = 0;
      if (frame_parse(g_rx.buf, frame_len, payload, &pay_len, sizeof(payload))) {
        handleCommand(payload, pay_len);
      } else {
        g_err = ERR_FRAME;                     /* CRC 错：记录但不崩（CS-019） */
      }
      frame_rx_init(&g_rx);
    }
  }

  if (millis() - g_lastUartMs > UART_STATUS_MS) {
    g_lastUartMs = millis();
    sendStatusFrame();
  }
}

/* ---------------- 按键 ---------------- */
struct Button {
  uint8_t pin;
  bool    stable;
  bool    last;
  uint32_t tChange;
  uint32_t tPress;
  bool    longFired;
};

static Button g_btnOk  = { PIN_BTN_OK, true, true, 0, 0, false };
static Button g_btnNext = { PIN_BTN_NEXT, true, true, 0, 0, false };

/* 返回：0 无事件，1 短按，2 长按 */
static uint8_t pollButton(Button *b, uint32_t longMs) {
  bool now = (digitalRead(b->pin) == LOW);
  uint8_t ev = 0;

  if (now != b->last) { b->tChange = millis(); b->last = now; }
  if (millis() - b->tChange > 20 && now != b->stable) {   /* CS-016 消抖 */
    b->stable = now;
    if (b->stable) {
      uint32_t held = millis() - b->tPress;
      if (!b->longFired) ev = (held >= longMs) ? 2 : 1;
      b->longFired = false;
    } else {
      b->tPress = millis();
    }
  }
  if (b->stable && !b->longFired && longMs > 0 && (millis() - b->tPress >= longMs)) {
    b->longFired = true;
    ev = 2;
  }
  return ev;
}

static void handleButtons() {
  uint8_t evOk = pollButton(&g_btnOk, 0);
  uint8_t evNext = pollButton(&g_btnNext, LONG_PRESS_MS);

  if (g_state == ST_ALARM && evOk == 1) {
    resolveAlarm(g_dueSlot, 1, "button ok");
  }
  if (evNext == 2 && g_state != ST_ALARM) {
    g_configMode = true;
    g_awakeDeadlineMs = millis() + CONFIG_MODE_MS;
    oledMsg("CONFIG MODE", "keep awake 3min");
    Serial.println("[MODE] config window 3min");
  }
}

/* ---------------- 同步 + 休眠 ---------------- */
static void sleepNow(uint32_t seconds) {
  beep(false);
  ledOff();
  oled.clearDisplay();
  oled.display();
  oled.ssd1306_command(SSD1306_DISPLAYOFF);
  if (g_serverUp) { server.stop(); g_serverUp = false; }
  WiFi.disconnect(true);
  WiFi.mode(WIFI_OFF);

  Serial.printf("[SLEEP] %lus\n", (unsigned long)seconds);
  Serial.flush();
  esp_sleep_enable_timer_wakeup((uint64_t)seconds * 1000000ULL);
  esp_deep_sleep_start();
}

static void syncAndServe() {
  DateTime now = rtc.now();
  /* 每 15 分钟或提醒后同步一次；失败直接跳过，不影响本地计时 */
  bool needSync = (now.minute() % 15 == 0) || (g_state == ST_RESOLVED) || g_configMode;
  if (!needSync && !g_configMode) {
    oledIdle(now);
    delay(300);
    sleepNow(POLL_PERIOD_S);
    return;
  }

  oledMsg("SYNC...", "WiFi connecting");
  if (wifiConnect()) {
    startServer();
    g_awakeDeadlineMs = millis() + (g_configMode ? CONFIG_MODE_MS : AWAKE_WINDOW_MS);
  } else {
    g_awakeDeadlineMs = millis();       /* 连不上就立刻睡，省电 */
  }
}

/* ---------------- 主流程 ---------------- */
void setup() {
  Serial.begin(115200);
  delay(50);
  Serial.printf("\n[BOOT] PillBox S1 fw=%s build=%s\n", FW_VERSION, FW_BUILD_DATE);

  /* 失效安全初态：蜂鸣器关、LED 灭、传感器断电（CS-020） */
  pinMode(PIN_BUZZER, OUTPUT);
  digitalWrite(PIN_BUZZER, LOW);
  pinMode(PIN_SENSOR_PWR, OUTPUT);
  digitalWrite(PIN_SENSOR_PWR, LOW);
  pinMode(PIN_BTN_OK, INPUT_PULLUP);
  pinMode(PIN_BTN_NEXT, INPUT_PULLUP);
  pinMode(PIN_TCRT_1, INPUT);
  pinMode(PIN_TCRT_2, INPUT);
  pinMode(PIN_TCRT_3, INPUT);
  pinMode(PIN_TCRT_4, INPUT);

  Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL, I2C_FREQ_HZ);
  Wire.setTimeOut(I2C_TIMEOUT_MS);

  leds.begin();
  leds.setBrightness(LED_BRIGHTNESS);
  ledOff();

  uart1.begin(115200, SERIAL_8N1, PIN_UART1_RX, PIN_UART1_TX);
  frame_rx_init(&g_rx);

  analogReadResolution(12);
  g_battMv = readBatteryMv();

  prefs.begin("pillbox", false);
  loadPlan();
  loadLog();

  if (!rtc.begin()) {
    g_err = ERR_RTC_INIT;
    Serial.println("[ERR] DS3231 not found");
  } else if (rtc.lostPower()) {
    Serial.println("[RTC] lost power, need set time");
    rtc.adjust(DateTime(F(__DATE__), F(__TIME__)));   /* 临时兜底，正式请在配网时校时 */
  }

  if (!oled.begin(SSD1306_SWITCHCAPVCC, OLED_I2C_ADDR)) {
    g_err = ERR_OLED_INIT;
    Serial.println("[ERR] OLED init failed");
  } else {
    oled.setContrast(OLED_CONTRAST);
    oledBoot();
  }

  /* 低电保护：低于 3.3V 只提示不提醒，避免电芯过放 */
  if (g_battMv < VBAT_CRIT_MV) {
    g_err = ERR_LOW_BATT;
    oledMsg("LOW BATTERY", "please charge");
    Serial.println("[BATT] critical, sleep 10min");
    sleepNow(600);
  }

  DateTime now = rtc.now();
  Serial.printf("[RTC] %04d-%02d-%02d %02d:%02d:%02d  batt=%umV\n",
                now.year(), now.month(), now.day(), now.hour(), now.minute(), now.second(),
                g_battMv);

  int due = findDueSlot(now);
  if (due >= 0) {
    enterAlarm((uint8_t)due, now);
  } else {
    g_state = ST_IDLE;
  }
}

void loop() {
  handleButtons();
  handleUart();

  switch (g_state) {
    case ST_ALARM:
      handleAlarm();
      break;

    case ST_RESOLVED:
      /* 已处理：给 3 秒展示结果，然后同步并休眠 */
      if (millis() - g_resolvedMs > 3000UL) {
        g_state = ST_IDLE;
      }
      break;

    case ST_IDLE:
      if (!g_syncDone) {
        g_syncDone = true;
        syncAndServe();             /* 无需同步时内部直接进入深睡 */
      }
      break;

    case ST_BOOT:
    default:
      g_state = ST_IDLE;
      break;
  }

  /* 配网/展示窗口内持续处理 HTTP 请求 */
  if (g_wifiReady) {
    server.handleClient();
    if (g_configMode && millis() > g_awakeDeadlineMs) {
      g_configMode = false;
    }
    if (!g_configMode && g_awakeDeadlineMs && millis() > g_awakeDeadlineMs) {
      sleepNow(POLL_PERIOD_S);
    }
  }

  /* 提醒状态下 OLED 每秒刷新，其他状态维持低频 */
  if (g_state != ST_ALARM) {
    static uint32_t lastIdleUi = 0;
    if (millis() - lastIdleUi > 5000) {
      lastIdleUi = millis();
      if (g_state == ST_IDLE && !g_wifiReady) oledIdle(rtc.now());
    }
  }
}