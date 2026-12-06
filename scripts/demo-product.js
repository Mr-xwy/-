// 示例产品数据：守时药盒 S1（结构通用，换产品=换这一份，模板零改动）
// 这是「唯一真源」，被成品模板、一体化模板、生成器共同读取。

const PRODUCT_DATA = {
  product: {
    name: "守时药盒 S1",
    brief: "到点响铃、取药记「已服」——按时吃药变成机器确认",
    audience: "中学生 · 信息科技 / 高职嵌入式",
    scene: "校园生活 / 居家养老"
  },

  parts: [
    { id:"shell",  name:"外壳",     geo:"layeredBox", subsystem:"housing",
      params:{ "材质":"ABS 工程塑料", "尺寸":"110×76×31mm" }, price:12 },
    { id:"wells",  name:"药格 ×4",  geo:"wells",      subsystem:"sensor",
      params:{ "数量":"4 格", "检测":"红外反射对管" }, price:3 },
    { id:"screen", name:"OLED 屏",  geo:"screen",     subsystem:"optic",
      params:{ "尺寸":"0.96 英寸", "接口":"I2C" }, price:8 },
    { id:"rtc",    name:"时钟芯片",  geo:"pcb",        subsystem:"control",
      params:{ "型号":"DS3231", "精度":"±2ppm" }, price:4.5 },
    { id:"mcu",    name:"主控",     geo:"pcb",        subsystem:"control",
      params:{ "型号":"ESP32-C3", "无线":"WiFi+BLE" }, price:12 },
    { id:"buzzer", name:"蜂鸣器",   geo:"cylinder",   subsystem:"ui",
      params:{ "类型":"无源", "驱动":"PWM" }, price:0.8 },
    { id:"leds",   name:"药格指示灯", geo:"leds",      subsystem:"ui",
      params:{ "数量":"4", "颜色":"暖白" }, price:1 },
    { id:"button", name:"确认键",   geo:"button",     subsystem:"ui",
      params:{ "类型":"轻触", "直径":"8mm" }, price:0.5 },
    { id:"feet",   name:"脚垫 ×4",  geo:"feet",       subsystem:"structure",
      params:{ "材质":"硅胶", "高度":"1.8mm" }, price:1 }
  ],

  wiring: [
    { from:"时钟 → 主控",  to:"I2C (SDA/SCL)",  type:"signal" },
    { from:"药格对管 → 主控", to:"GPIO 输入 ×4", type:"signal" },
    { from:"主控 → 蜂鸣器", to:"PWM 输出",       type:"signal" },
    { from:"主控 → OLED 屏", to:"I2C (与时钟共线)", type:"signal" },
    { from:"主控 → 药格灯", to:"GPIO 输出 ×4",   type:"signal" },
    { from:"电池",          to:"3.3V 稳压",      type:"power" },
    { from:"公共地",        to:"所有模块 GND",    type:"gnd" }
  ],

  bom: [
    { name:"主控",  model:"ESP32-C3 模组", unit_price:12,  qty:1, url:"https://s.taobao.com/search?q=ESP32-C3", price_date:"2026-11" },
    { name:"时钟",  model:"DS3231",       unit_price:4.5, qty:1, url:"https://s.taobao.com/search?q=DS3231", price_date:"2026-11" },
    { name:"屏幕",  model:"OLED 0.96\"",  unit_price:8,   qty:1, url:"https://s.taobao.com/search?q=OLED+0.96", price_date:"2026-11" },
    { name:"对管",  model:"TCRT5000",     unit_price:0.8, qty:4, url:"https://s.taobao.com/search?q=TCRT5000", price_date:"2026-11" },
    { name:"蜂鸣器", model:"无源 5V",      unit_price:0.8, qty:1, url:"https://s.taobao.com/search?q=无源蜂鸣器", price_date:"2026-11" },
    { name:"外壳",  model:"ABS 定制打印",  unit_price:38,  qty:1, url:"https://s.taobao.com/search?q=药盒外壳", price_date:"2026-11" },
    { name:"电池",  model:"18650",         unit_price:22.9,qty:1, url:"https://s.taobao.com/search?q=18650", price_date:"2026-11" }
  ],

  faq: [
    { q:"到点不响？", a:"查时钟是否上电、服药点是否写对、蜂鸣器引脚是否复用。" },
    { q:"怎么知道药被拿走了？", a:"红外对管反射式：格底有药反射强、取走反射弱，配按键双确认。" },
    { q:"漏服怎么记？", a:"到点 5 分钟内没确认，记一条「漏服」并让该格红灯亮起。" },
    { q:"没网能用吗？", a:"能。DS3231 自带温补晶振，月漂移约 5 秒，不依赖网络对时。" }
  ],

  run_process: {
    trigger: "上电 → 主控每 60 秒比对一次服药时间点",
    stages: [
      { id:"sense", name:"到点", parts:["rtc"],
        data:[{ from:"RTC", to:"主控", label:"整点/半点的服药时刻" }] },
      { id:"judge", name:"判断", parts:["mcu"],
        data:[{ from:"主控", to:"蜂鸣器", label:"命中服药点 → 响铃" },
              { from:"主控", to:"leds", label:"点亮应服的这一格" }] },
      { id:"act", name:"提醒+取药", parts:["wells","button"],
        data:[{ from:"对管", to:"主控", label:"检测该格药被取走" },
              { from:"按键", to:"主控", label:"确认 → 记「已服」熄灭" }] }
    ]
  },

  knowledge: [
    { id:"K1", name:"GPIO 与电平", deps:[], tag:"硬件", part:"mcu",
      desc:"把引脚拉高拉低，读按键点灯。", where:"按键 → GPIO 输入" },
    { id:"K2", name:"I²C 总线", deps:["K1"], tag:"通信", part:"rtc",
      desc:"两根线挂多个器件，靠地址点名。", where:"时钟 + OLED 共线" },
    { id:"K3", name:"定时与状态机", deps:["K1"], tag:"控制", part:"mcu",
      desc:"程序一边等时间，一边还能干别的事。", where:"到点→提醒→已服" },
    { id:"K4", name:"红外对管检测", deps:["K1"], tag:"感知", part:"wells",
      desc:"反射强弱判断药在不在。", where:"药格 → 取药检测" },
    { id:"K5", name:"漏服判定", deps:["K3","K4"], tag:"控制", part:"mcu",
      desc:"到点 5 分钟没确认就记漏服。", where:"状态机的一个分支" }
  ]
};