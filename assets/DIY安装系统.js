/**
 * DIY 安装系统（工作台专用）
 * ------------------------------------------------------------
 * 核心：零件必须拖到**正确的装配位**才吸附；按安装顺序引导，装错给提示。
 * 与工程图（成品页的清单+引线）完全分开，这里只做"手搓"。
 */

/* 安装顺序：从底到顶、从大到小（真实装配逻辑），含中文名 */
var INSTALL_ORDER = [
  { id:'shell',      cn:'外壳底座',  tip:'先放外壳底座——所有东西都装在它里面' },
  { id:'carbonplate',cn:'碳纤底板',  tip:'碳纤底板垫进去，隔离电路与壳体' },
  { id:'battbox',    cn:'电池仓',    tip:'电池仓固定在底板后侧' },
  { id:'batt',       cn:'电池',      tip:'18650 电池卡进电池仓，注意正极朝上' },
  { id:'power',      cn:'电源模块',  tip:'电源模块（充电+升压）贴在底板右侧' },
  { id:'usb',        cn:'USB 口',    tip:'USB-C 口对准壳体开孔' },
  { id:'pcb',        cn:'主控板',    tip:'主控板架在电池仓上方' },
  { id:'esp32',      cn:'主控模组',  tip:'ESP32-S3 模组扣进主控板插座' },
  { id:'rtc',        cn:'时钟芯片',  tip:'DS3231 时钟芯片焊在主控板 I²C 位' },
  { id:'tray',       cn:'药格托盘',  tip:'药格托盘装进上半层' },
  { id:'grid',       cn:'隔板',      tip:'十字隔板把托盘分成 4 格' },
  { id:'sensor',     cn:'红外对管',  tip:'4 路红外对管贴在每格底部' },
  { id:'oled',       cn:'OLED 屏',   tip:'OLED 屏装到前部开窗处' },
  { id:'led',        cn:'指示灯',    tip:'4 颗 WS2812B 装在每格上方' },
  { id:'buzzer',     cn:'蜂鸣器',    tip:'蜂鸣器装在后侧，出声孔朝外' },
  { id:'btn',        cn:'确认键',    tip:'确认键装在前部右侧' },
  { id:'screw',      cn:'螺丝',      tip:'最后拧螺丝，四角各一颗' },
  { id:'lid',        cn:'上盖',      tip:'合上上盖，安装完成！' }
];

function DIYInstaller(opts) {
  this.kit = opts.kit;                 // kit3d 实例
  this.partsMap = opts.partsMap;       // id -> entry
  this.sceneRoot = opts.sceneRoot;
  this.canvas = opts.canvas;
  this.onStep = opts.onStep || function(){};
  this.onDone = opts.onDone || function(){};
  this.onWrong = opts.onWrong || function(){};

  this.placed = {};                    // 已装好的 id
  this.stepIndex = 0;
  this.dragging = null;
  this.SNAP_R = opts.snapRadius || 0.030;   // 吸附半径（世界单位）
}

/* 当前该装的零件 */
DIYInstaller.prototype.currentId = function () {
  while (this.stepIndex < INSTALL_ORDER.length && this.placed[INSTALL_ORDER[this.stepIndex].id]) {
    this.stepIndex++;
  }
  return this.stepIndex < INSTALL_ORDER.length ? INSTALL_ORDER[this.stepIndex].id : null;
};

DIYInstaller.prototype.currentStep = function () {
  return INSTALL_ORDER[this.stepIndex] || null;
};

/* 零件的正确装配位（世界坐标） */
DIYInstaller.prototype.targetOf = function (id) {
  var e = this.partsMap[id];
  if (!e || !e.group) return null;
  var v = new THREE.Vector3();
  e.group.updateWorldMatrix(true, false);
  v.setFromMatrixPosition(e.group.matrixWorld);
  return v;
};

/* 开始：所有零件隐藏，只留待装的那个在台面上 */
DIYInstaller.prototype.start = function () {
  var self = this;
  Object.keys(this.partsMap).forEach(function (id) {
    var e = self.partsMap[id];
    if (e && e.group) e.group.visible = false;
  });
  this.placed = {};
  this.stepIndex = 0;
  this.spawnCurrent();
  this.onStep(this.currentStep(), 0, INSTALL_ORDER.length);
};

/* 把当前零件放到台面待取区 */
DIYInstaller.prototype.spawnCurrent = function () {
  var id = this.currentId();
  if (!id) return;
  var e = this.partsMap[id];
  if (!e || !e.group) return;
  e.group.visible = true;
  e.group.position.copy(e.base).add(new THREE.Vector3(0, 0, 0.10));  // 前移到操作区
};

/* 检查落点：是否在正确位置附近 */
DIYInstaller.prototype.tryPlace = function (id, worldPos) {
  var target = this.targetOf(id);
  if (!target) return false;
  var d = worldPos.distanceTo(target);
  return d <= this.SNAP_R * 4;   // 装配位容差
};

DIYInstaller.prototype.place = function (id) {
  var e = this.partsMap[id];
  if (!e || !e.group) return;
  var t = this.targetOf(id);
  e.group.position.copy(e.base);      // 回到装配基准
  e.group.visible = true;
  this.placed[id] = true;
  this.stepIndex++;
  var done = Object.keys(this.placed).length;
  this.onStep(this.currentStep(), done, INSTALL_ORDER.length);
  if (done >= INSTALL_ORDER.length) this.onDone();
  else this.spawnCurrent();
};

window.INSTALL_ORDER = INSTALL_ORDER;
window.DIYInstaller = DIYInstaller;