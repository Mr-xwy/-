/* ===== 工程图模式（模块内 IIFE 隔离，可开关） ===== */
(function () {
/**
 * 工程图模式（Engineering View）—— 可开关
 * ------------------------------------------------------------
 * 左侧部件清单 + 3D 引线标注
 * 开关：顶部「◈ 工程图」按钮 / 快捷键 E / window.ENG.on(false)
 * 关掉后完全隐藏，恢复原视图。
 * **不改动任何原有功能**（9 tab / 淘宝链接 / 代码下载 / 浅读深读 全保留）
 *
 * 适配 CDN 模板的接口：全局 PARTS{id:{group,base,explode}} + camera + root
 */
/* ===== 工程图模式（模块内执行，可开关） ===== */

  var PART_SPEC = {
    shell:      { cn:'外壳底座', en:'SHELL BASE',     spec:'210 × 150 × 62 mm', group:'结构' },
    carbonplate:{ cn:'碳纤底板', en:'CARBON PLATE',   spec:'Δ 0.16 mm',         group:'结构' },
    tray:       { cn:'药格托盘', en:'PILL TRAY',      spec:'4 格 · ⌀24 mm',     group:'药仓' },
    grid:       { cn:'隔板',     en:'DIVIDER GRID',   spec:'十字分隔',          group:'药仓' },
    lid:        { cn:'上盖',     en:'LID',            spec:'含视窗 ⌀60',        group:'结构' },
    pcb:        { cn:'主控板',   en:'CONTROL PCB',    spec:'80 × 50 mm',        group:'控制' },
    esp32:      { cn:'主控模组', en:'ESP32-S3',       spec:'240 MHz · WiFi',    group:'控制' },
    oled:       { cn:'OLED 屏',  en:'OLED DISPLAY',   spec:'0.96″ · 128×64',    group:'光学' },
    rtc:        { cn:'时钟芯片', en:'RTC DS3231',     spec:'±2 ppm',            group:'计时' },
    batt:       { cn:'电池',     en:'Li-ion CELL',    spec:'3.7V · 2200mAh',    group:'供电' },
    battbox:    { cn:'电池仓',   en:'BATTERY HOLDER', spec:'含弹片',            group:'供电' },
    power:      { cn:'电源模块', en:'POWER MODULE',   spec:'5V / 3.3V',         group:'供电' },
    usb:        { cn:'USB 口',   en:'USB-C PORT',     spec:'5V 1A',             group:'供电' },
    buzzer:     { cn:'蜂鸣器',   en:'BUZZER',         spec:'≈ 30 mA',           group:'提醒' },
    led:        { cn:'指示灯',   en:'STATUS LED',     spec:'4 × RGB',           group:'提醒' },
    sensor:     { cn:'红外对管', en:'IR SENSOR',      spec:'4 路 · 门控',       group:'感知' },
    btn:        { cn:'确认键',   en:'PUSH BUTTON',    spec:'10 万次',           group:'交互' },
    screw:      { cn:'螺丝',     en:'SCREW',          spec:'M3 · 0.5 N·m',      group:'结构' }
  };

  var GROUP_ORDER = ['结构','药仓','控制','光学','计时','供电','提醒','感知','交互','其他'];

  var CSS = [
    '#engIndex{position:absolute;left:0;top:0;bottom:0;width:212px;z-index:14;',
    '  background:linear-gradient(90deg,rgba(6,14,17,.95),rgba(6,14,17,.84) 88%,transparent);',
    '  border-right:1px solid rgba(52,211,153,.18);display:flex;flex-direction:column;',
    '  backdrop-filter:blur(8px);transition:transform .25s,opacity .2s}',
    '#engIndex.hide{transform:translateX(-100%);opacity:0;pointer-events:none}',
    '.eng-head{padding:13px 14px 10px;border-bottom:1px solid rgba(52,211,153,.16);flex:0 0 auto}',
    '.eng-kick{font-family:Consolas,monospace;font-size:8px;letter-spacing:.2em;color:#34d399}',
    '.eng-head h2{margin-top:5px;font-size:14.5px;color:#e6f1f7;letter-spacing:.4px}',
    '.eng-sub{margin-top:4px;font-size:9px;color:#5b707e;line-height:1.5}',
    '.eng-scroll{flex:1;overflow-y:auto;padding:5px 7px 12px}',
    '.eng-scroll::-webkit-scrollbar{width:4px}',
    '.eng-scroll::-webkit-scrollbar-thumb{background:rgba(52,211,153,.3);border-radius:2px}',
    '.eng-g{display:flex;justify-content:space-between;padding:7px 6px 4px;font-size:9px;',
    '  letter-spacing:.09em;color:#89a2b1;border-bottom:1px solid rgba(34,50,61,.7);margin-bottom:2px}',
    '.eng-g i{font-style:normal;font-size:8px;color:#5b707e}',
    '.eng-r{display:flex;align-items:center;gap:7px;padding:4px 6px;border-radius:5px;',
    '  cursor:pointer;transition:.13s}',
    '.eng-r:hover{background:rgba(52,211,153,.12)}',
    '.eng-r.on{background:rgba(52,211,153,.2)}',
    '.eng-no{font-family:Consolas,monospace;font-size:8.5px;color:#5b707e;width:14px;flex:0 0 auto}',
    '.eng-tb{flex:1;min-width:0}',
    '.eng-tb b{display:block;font-size:10.5px;font-weight:550;color:#e6f1f7;line-height:1.28}',
    '.eng-tb small{display:block;font-size:7px;letter-spacing:.04em;color:#5b707e;',
    '  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.eng-dot{width:5px;height:5px;border-radius:50%;flex:0 0 auto;background:var(--c);',
    '  box-shadow:0 0 6px var(--c)}',
    '#engLayer{position:absolute;inset:0;pointer-events:none;z-index:13}',
    '.eng-line{position:absolute;left:0;top:0;pointer-events:none}',
    '.eng-co{position:absolute;left:0;top:0;display:flex;align-items:center;gap:5px;',
    '  background:rgba(6,14,17,.88);border:1px solid rgba(52,211,153,.28);',
    '  border-left:2px solid #34d399;border-radius:5px;padding:3px 7px;white-space:nowrap;',
    '  backdrop-filter:blur(6px);transition:opacity .18s}',
    '.eng-co .n{font-family:Consolas,monospace;font-size:8px;color:#34d399;font-weight:700}',
    '.eng-co b{display:block;font-size:9.5px;font-weight:550;color:#e6f1f7;line-height:1.2}',
    '.eng-co small{display:block;font-size:7px;color:#5b707e}',
    '#engToggle{position:absolute;left:214px;top:50%;transform:translateY(-50%);z-index:15;',
    '  width:15px;height:48px;border-radius:0 5px 5px 0;border:1px solid rgba(52,211,153,.25);',
    '  border-left:none;background:rgba(6,14,17,.9);color:#34d399;cursor:pointer;',
    '  font-size:10px;padding:0;transition:.2s}',
    '#engToggle:hover{background:rgba(52,211,153,.18)}',
    'body.no-eng #engIndex,body.no-eng #engLayer,body.no-eng #engToggle{display:none}'
  ].join('\n');

  var inited = false;
  var items = [];
  var W = 0, H = 0, frame = 0;

  function injectCSS() {
    if (document.getElementById('engStyle')) return;
    var st = document.createElement('style');
    st.id = 'engStyle';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  function build() {
    if (inited) return;
    inited = true;
    injectCSS();

    var stageEl = document.getElementById('stage');
    var ids = Object.keys(PARTS);

    /* 左侧清单 */
    var byGroup = {};
    ids.forEach(function (id) {
      var sp = PART_SPEC[id] || {};
      (byGroup[sp.group || '其他'] = byGroup[sp.group || '其他'] || []).push(id);
    });

    var idx = document.createElement('aside');
    idx.id = 'engIndex';
    var html = '<div class="eng-head"><div class="eng-kick">ASSEMBLY INDEX</div>' +
               '<h2>部件清单</h2><div class="eng-sub">点击隔离 · 悬停追踪 · 共 ' + ids.length + ' 件</div></div>' +
               '<div class="eng-scroll">';
    GROUP_ORDER.forEach(function (g) {
      var list = byGroup[g];
      if (!list || !list.length) return;
      html += '<div class="eng-g"><span>' + g + '</span><i>' + list.length + ' 件</i></div>';
      list.forEach(function (id, i) {
        var sp = PART_SPEC[id] || {};
        html += '<div class="eng-r" data-id="' + id + '">' +
          '<span class="eng-no">' + String(i + 1).padStart(2, '0') + '</span>' +
          '<span class="eng-tb"><b>' + (sp.cn || id) + '</b><small>' + (sp.en || '') + '</small></span>' +
          '<span class="eng-dot" style="--c:#34d399"></span></div>';
      });
    });
    html += '</div>';
    idx.innerHTML = html;
    stageEl.appendChild(idx);

    idx.querySelectorAll('.eng-r').forEach(function (row) {
      var id = row.dataset.id;
      row.onclick = function () {
        var alone = !row.classList.contains('on');
        idx.querySelectorAll('.eng-r').forEach(function (r) { r.classList.remove('on'); });
        Object.keys(PARTS).forEach(function (x) {
          PARTS[x].group.visible = alone ? (x === id) : true;
        });
        if (alone) row.classList.add('on');
      };
      row.onmouseenter = function () {
        PARTS[id].group.traverse(function (o) {
          if (o.isMesh && o.material && o.material.emissive) {
            if (o.userData._e === undefined) o.userData._e = o.material.emissive.getHex();
            o.material.emissive.setHex(0x1a5a44);
          }
        });
      };
      row.onmouseleave = function () {
        PARTS[id].group.traverse(function (o) {
          if (o.isMesh && o.material && o.material.emissive && o.userData._e !== undefined) {
            o.material.emissive.setHex(o.userData._e);
          }
        });
      };
    });

    /* 引线标注层 */
    var layer = document.createElement('div');
    layer.id = 'engLayer';
    stageEl.appendChild(layer);

    ids.forEach(function (id, i) {
      var sp = PART_SPEC[id] || {};
      var el = document.createElement('div');
      el.className = 'eng-co';
      el.innerHTML = '<span class="n">' + String(i + 1).padStart(2, '0') + '</span>' +
                     '<span><b>' + (sp.cn || id) + '</b><small>' + (sp.spec || '') + '</small></span>';
      layer.appendChild(el);
      var cv = document.createElement('canvas');
      cv.className = 'eng-line';
      layer.appendChild(cv);
      items.push({ id: id, el: el, cv: cv, obj: PARTS[id].group,
                   box: new THREE.Box3(), v: new THREE.Vector3() });
    });

    /* 收拢按钮 */
    var tg = document.createElement('button');
    tg.id = 'engToggle';
    tg.textContent = '‹';
    tg.title = '收拢/展开部件清单';
    stageEl.appendChild(tg);
    tg.onclick = function () {
      idx.classList.toggle('hide');
      var h = idx.classList.contains('hide');
      tg.textContent = h ? '›' : '‹';
      tg.style.left = h ? '0' : '214px';
    };

    loop();
  }

  function loop() {
    requestAnimationFrame(loop);
    if (document.hidden) return;
    if (++frame % 3 !== 0) return;
    update();
  }

  function update() {
    if (document.body.classList.contains('no-eng')) return;
    var stageEl = document.getElementById('stage');
    if (!stageEl) return;
    var cw = stageEl.clientWidth, ch = stageEl.clientHeight;
    var resized = (W !== cw || H !== ch);
    if (resized) { W = cw; H = ch; }
    var placed = [];

    items.forEach(function (it) {
      it.box.setFromObject(it.obj);
      if (it.box.isEmpty() || !it.obj.visible) { it.el.style.opacity = 0; return; }
      it.box.getCenter(it.v);
      var p = it.v.clone().project(camera);
      if (p.z > 1) { it.el.style.opacity = 0; return; }
      var x = (p.x * 0.5 + 0.5) * cw, y = (-p.y * 0.5 + 0.5) * ch;
      if (x < -60 || x > cw + 60 || y < -40 || y > ch + 40) { it.el.style.opacity = 0; return; }

      var dir = (x > cw * 0.54) ? 1 : -1;
      var ex = x + dir * 58;
      var cy = y;
      for (var k = 0; k < 12; k++) {
        if (!placed.some(function (q) { return q.d === dir && Math.abs(q.y - cy) < 21 && Math.abs(q.x - ex) < 130; })) break;
        cy += dir * 22;
      }
      placed.push({ x: ex, y: cy, d: dir });

      it.el.style.transform = 'translate(' + ex + 'px,' + cy + 'px) translate(' + (dir > 0 ? '0' : '-100%') + ',-50%)';
      it.el.style.opacity = 1;

      if (resized) { it.cv.width = cw; it.cv.height = ch; it.cv.style.width = cw + 'px'; it.cv.style.height = ch + 'px'; }
      var ctx = it.cv.getContext('2d');
      ctx.clearRect(0, 0, cw, ch);
      ctx.strokeStyle = 'rgba(52,211,153,.5)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, cy); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = '#34d399'; ctx.fill();
    });
  }

  var ENG = {
    PART_SPEC: PART_SPEC,
    init: function () { build(); },
    on: function (v) {
      var enable = (v === undefined) ? document.body.classList.contains('no-eng') : !!v;
      document.body.classList.toggle('no-eng', !enable);
      try { localStorage.setItem('eng-mode', enable ? '1' : '0'); } catch (e) {}
      var btn = document.getElementById('btnEngMode');
      if (btn) btn.classList.toggle('on', enable);
      return enable;
    },
    isOn: function () { return !document.body.classList.contains('no-eng'); }
  };

  try {
    if (localStorage.getItem('eng-mode') === '0') document.body.classList.add('no-eng');
  } catch (e) {}

  


window.ENG = ENG;
})();
