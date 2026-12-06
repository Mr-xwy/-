/**
 * 零件模型知识库 · partkit.js
 * ------------------------------------------------------------------
 * 目的：把「零件建模」从每次重写变成「查表 + 调参」。
 * 任何 AI 接到产品建模任务，先来这里找零件，找不到再自己写。
 *
 * 约定：
 *  - 每个生成器返回 THREE.Group，原点在**零件底面中心**，Y 向上
 *  - 单位：米
 *  - 所有生成器都接受 { mat } 覆盖默认材质
 *  - 统一带倒角（bevel）与分缝，避免"几何体拼凑感"
 */
(function (global) {
  'use strict';

  /* ================= 基础几何（带倒角） ================= */

  /** 圆角立方体：等价于带 bevel 的盒子，避免锐边 */
  function roundedBox(w, h, d, r, seg) {
    r = Math.min(r === undefined ? 0.002 : r, Math.min(w, h, d) / 2.2);
    seg = seg || 2;
    const shape = new THREE.Shape();
    const hw = w / 2 - r, hd = d / 2 - r;
    shape.moveTo(-hw - r, -hd - r);
    shape.lineTo(hw + r, -hd - r);
    shape.quadraticCurveTo(hw + r, -hd, hw + r, -hd);
    // 用 ExtrudeGeometry 做圆角柱
    const g = new THREE.BoxGeometry(w, h, d, 1, 1, 1);
    // 手动倒角：用 BevelGeometry 思路，简化为切角
    const pos = g.attributes.position;
    const nx = w / 2, ny = h / 2, nz = d / 2;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const sx = Math.abs(x) / nx, sy = Math.abs(y) / ny, sz = Math.abs(z) / nz;
      const over = Math.max(sx + sy + sz - 0.98, 0);
      if (over > 0) {
        x -= Math.sign(x) * r * over;
        y -= Math.sign(y) * r * over;
        z -= Math.sign(z) * r * over;
      }
      pos.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    return g;
  }

  /** 圆柱（可带倒角） */
  function cylinder(rt, rb, h, seg, bevel) {
    seg = seg || 24;
    const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1);
    if (bevel) {
      const pos = g.attributes.position, half = h / 2;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (Math.abs(Math.abs(y) - half) < 1e-6) {
          const r0 = Math.hypot(pos.getX(i), pos.getZ(i));
          if (r0 > 1e-6) {
            const k = (r0 - bevel) / r0;
            pos.setX(i, pos.getX(i) * k);
            pos.setZ(i, pos.getZ(i) * k);
          }
          pos.setY(i, y - Math.sign(y) * bevel);
        }
      }
      g.computeVertexNormals();
    }
    return g;
  }

  /* ================= 材质库（≥5 类，满足视觉下限） ================= */

  function makeMaterials(opts) {
    const o = opts || {};
    const accent = o.accent || '#34d399';
    return {
      shell:    new THREE.MeshPhysicalMaterial({ color: 0xE7EBEE, metalness: 0.05, roughness: 0.42, clearcoat: 0.65, clearcoatRoughness: 0.28 }),
      shellDark:new THREE.MeshStandardMaterial({ color: 0x9AA3AC, metalness: 0.25, roughness: 0.55 }),
      steel:    new THREE.MeshStandardMaterial({ color: 0xB8C0C7, metalness: 0.92, roughness: 0.28 }),
      dark:     new THREE.MeshStandardMaterial({ color: 0x2A2F35, metalness: 0.55, roughness: 0.58 }),
      rubber:   new THREE.MeshStandardMaterial({ color: 0x1B1E21, metalness: 0.03, roughness: 0.96 }),
      glass:    new THREE.MeshPhysicalMaterial({ color: 0xBFD8E4, metalness: 0.02, roughness: 0.06, transmission: 0.65, transparent: true, opacity: 0.42 }),
      pcb:      new THREE.MeshStandardMaterial({ color: 0x0D3B26, metalness: 0.3, roughness: 0.62 }),
      accent:   new THREE.MeshStandardMaterial({ color: new THREE.Color(accent), metalness: 0.55, roughness: 0.36 }),
      led:      new THREE.MeshBasicMaterial({ color: 0xFFB86B }),
      screen:   new THREE.MeshBasicMaterial({ color: 0x8FF0D0 }),
      brass:    new THREE.MeshStandardMaterial({ color: 0xC9A227, metalness: 0.85, roughness: 0.32 })
    };
  }

  /* ================= 通用零件生成器 ================= */

  /* --- 1. 外壳主体（分层：底壳 + 腰线 + 上盖） --- */
  function shell(o) {
    o = Object.assign({ w: 0.11, d: 0.076, bodyH: 0.017, bandH: 0.006, lidH: 0.008,
                        r: 0.006, bandInset: 0.002, mat: null }, o || {});
    const M = o.mat || makeMaterials();
    const g = new THREE.Group();

    const base = new THREE.Mesh(roundedBox(o.w, o.bodyH, o.d, o.r), M.shell);
    base.position.y = o.bodyH / 2;
    g.add(base);

    const band = new THREE.Mesh(roundedBox(o.w - o.bandInset * 2, o.bandH, o.d - o.bandInset * 2, o.r * 0.7), M.dark);
    band.position.y = o.bodyH + o.bandH / 2;
    g.add(band);

    const lid = new THREE.Mesh(roundedBox(o.w - 0.002, o.lidH, o.d - 0.002, o.r * 0.9), M.shell);
    lid.position.y = o.bodyH + o.bandH + o.lidH / 2;
    g.add(lid);

    g.userData.top = o.bodyH + o.bandH + o.lidH;
    return g;
  }

  /* --- 2. 分格托盘（药格 / 电池仓 / 零件仓通用） --- */
  function gridTray(o) {
    o = Object.assign({ w: 0.09, d: 0.06, h: 0.006, cols: 2, rows: 2, wall: 0.002, mat: null }, o || {});
    const M = o.mat || makeMaterials();
    const g = new THREE.Group();

    const base = new THREE.Mesh(roundedBox(o.w, o.h * 0.35, o.d, 0.0015), M.shellDark);
    base.position.y = o.h * 0.175;
    g.add(base);

    const cw = o.w / o.cols, cd = o.d / o.rows;
    for (let i = 1; i < o.cols; i++) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(o.wall, o.h, o.d), M.shellDark);
      wall.position.set(-o.w / 2 + i * cw, o.h / 2, 0);
      g.add(wall);
    }
    for (let j = 1; j < o.rows; j++) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(o.w, o.h, o.wall), M.shellDark);
      wall.position.set(0, o.h / 2, -o.d / 2 + j * cd);
      g.add(wall);
    }
    // 外围框
    [[0, -o.d / 2], [0, o.d / 2]].forEach(function (p) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(o.w, o.h, o.wall), M.shellDark);
      w.position.set(p[0], o.h / 2, p[1]);
      g.add(w);
    });
    [[-o.w / 2, 0], [o.w / 2, 0]].forEach(function (p) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(o.wall, o.h, o.d), M.shellDark);
      w.position.set(p[0], o.h / 2, p[1]);
      g.add(w);
    });
    return g;
  }

  /* --- 3. PCB 板（可选元件） --- */
  function pcb(o) {
    o = Object.assign({ w: 0.08, d: 0.05, h: 0.0016, chips: 3, mat: null }, o || {});
    const M = o.mat || makeMaterials();
    const g = new THREE.Group();

    const board = new THREE.Mesh(roundedBox(o.w, o.h, o.d, 0.001), M.pcb);
    board.position.y = o.h / 2;
    g.add(board);

    // 安装孔
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) {
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0016, o.h * 1.2, 12), M.dark);
      hole.position.set(p[0] * (o.w / 2 - 0.004), o.h / 2, p[1] * (o.d / 2 - 0.004));
      g.add(hole);
    });

    // 芯片（随机分布，带引脚）
    for (let i = 0; i < o.chips; i++) {
      const cw = 0.008 + Math.random() * 0.008;
      const cd = 0.006 + Math.random() * 0.006;
      const chip = new THREE.Mesh(roundedBox(cw, 0.0016, cd, 0.0006), M.dark);
      chip.position.set((Math.random() - 0.5) * (o.w - cw - 0.01),
                         o.h + 0.0008,
                         (Math.random() - 0.5) * (o.d - cd - 0.01));
      g.add(chip);
      // 引脚
      const pins = Math.max(3, Math.floor(cw / 0.0016));
      for (let k = 0; k < pins; k++) {
        [-1, 1].forEach(function (s) {
          const pin = new THREE.Mesh(new THREE.BoxGeometry(0.0012, 0.0006, 0.0022), M.steel);
          pin.position.set(chip.position.x - cw / 2 + (k + 0.5) * (cw / pins),
                           o.h + 0.0004,
                           chip.position.z + s * (cd / 2 + 0.0012));
          g.add(pin);
        });
      }
    }
    return g;
  }

  /* --- 4. OLED / LCD 屏（带遮光圈 + 玻璃盖 + 发光面） --- */
  function oled(o) {
    o = Object.assign({ w: 0.024, h: 0.014, frame: 0.003, mat: null }, o || {});
    const M = o.mat || makeMaterials();
    const g = new THREE.Group();

    const bezel = new THREE.Mesh(roundedBox(o.w + o.frame * 2, 0.0018, o.h + o.frame * 2, 0.0008), M.dark);
    bezel.position.y = 0.0009;
    g.add(bezel);

    const glass = new THREE.Mesh(roundedBox(o.w, 0.0012, o.h, 0.0006), M.glass);
    glass.position.y = 0.0020;
    g.add(glass);

    const face = new THREE.Mesh(new THREE.PlaneGeometry(o.w * 0.94, o.h * 0.9), M.screen);
    face.rotation.x = -Math.PI / 2;
    face.position.y = 0.0027;
    g.add(face);

    return g;
  }

  /* --- 5. 按键（带按键帽 + 行程槽 + 防滑纹） --- */
  function button(o) {
    o = Object.assign({ r: 0.004, h: 0.0024, mat: null }, o || {});
    const M = o.mat || makeMaterials();
    const g = new THREE.Group();

    const ring = new THREE.Mesh(cylinder(o.r * 1.25, o.r * 1.3, 0.0008, 28), M.dark);
    ring.position.y = 0.0004;
    g.add(ring);

    const cap = new THREE.Mesh(cylinder(o.r, o.r * 1.02, o.h, 28, 0.0002), M.steel);
    cap.position.y = 0.0008 + o.h / 2;
    g.add(cap);

    // 防滑纹（十字）
    for (let i = 0; i < 2; i++) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(o.r * 1.3, 0.0003, 0.0004), M.dark);
      slot.position.y = 0.0008 + o.h + 0.0001;
      slot.rotation.y = i * Math.PI / 2;
      g.add(slot);
    }
    return g;
  }

  /* --- 6. 蜂鸣器（圆柱 + 出声孔阵列） --- */
  function buzzer(o) {
    o = Object.assign({ r: 0.005, h: 0.006, holes: 7, mat: null }, o || {});
    const M = o.mat || makeMaterials();
    const g = new THREE.Group();

    const body = new THREE.Mesh(cylinder(o.r, o.r, o.h, 28, 0.0003), M.dark);
    body.position.y = o.h / 2;
    g.add(body);

    // 顶面出声孔
    for (let i = 0; i < o.holes; i++) {
      const a = (i / o.holes) * Math.PI * 2;
      const rr = o.r * 0.45;
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.0008, 0.0008, 0.0006, 8), M.rubber);
      hole.position.set(Math.cos(a) * rr, o.h + 0.0001, Math.sin(a) * rr);
      g.add(hole);
    }
    // 中心孔
    const center = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.0006, 12), M.rubber);
    center.position.y = o.h + 0.0001;
    g.add(center);
    return g;
  }

  /* --- 7. 指示灯（透镜 + 底座） --- */
  function led(o) {
    o = Object.assign({ r: 0.0022, mat: null, color: 0xFFB86B }, o || {});
    const M = o.mat || makeMaterials();
    const g = new THREE.Group();
    const base = new THREE.Mesh(cylinder(o.r * 1.3, o.r * 1.3, 0.0006, 20), M.dark);
    base.position.y = 0.0003;
    g.add(base);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(o.r, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: o.color }));
    dome.position.y = 0.0006;
    g.add(dome);
    return g;
  }

  /* --- 8. 红外对管（发射/接收双管 + 遮光壁） --- */
  function irSensor(o) {
    o = Object.assign({ r: 0.0016, h: 0.004, gap: 0.004, mat: null }, o || {});
    const M = o.mat || makeMaterials();
    const g = new THREE.Group();
    [-1, 1].forEach(function (s) {
      const tube = new THREE.Mesh(cylinder(o.r, o.r, o.h, 16, 0.0002), M.dark);
      tube.position.set(s * o.gap / 2, o.h / 2, 0);
      g.add(tube);
      const lens = new THREE.Mesh(new THREE.SphereGeometry(o.r * 0.8, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: s > 0 ? 0xff5544 : 0x44aaff }));
      lens.position.set(s * o.gap / 2, o.h, 0);
      g.add(lens);
    });
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.0012, o.h * 0.9, o.r * 2), M.rubber);
    wall.position.set(0, o.h * 0.45, 0);
    g.add(wall);
    return g;
  }

  /* --- 9. 电池（18650 / 纽扣） --- */
  function battery(o) {
    o = Object.assign({ kind: '18650', r: 0.009, h: 0.032, mat: null }, o || {});
    const M = o.mat || makeMaterials();
    const g = new THREE.Group();

    if (o.kind === 'coin') {
      const c = new THREE.Mesh(cylinder(o.r * 0.5, o.r * 0.5, 0.0032, 28, 0.0003), M.steel);
      c.position.y = 0.0016;
      g.add(c);
    } else {
      const body = new THREE.Mesh(cylinder(o.r, o.r, o.h, 28, 0.0004), M.steel);
      body.position.y = o.h / 2;
      g.add(body);
      // 正极帽
      const cap = new THREE.Mesh(cylinder(o.r * 0.35, o.r * 0.35, 0.002, 20), M.brass);
      cap.position.y = o.h + 0.001;
      g.add(cap);
      // 绝缘环
      const ring = new THREE.Mesh(new THREE.TorusGeometry(o.r * 0.85, 0.0006, 8, 28), M.rubber);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = o.h - 0.002;
      g.add(ring);
    }
    return g;
  }

  /* --- 10. 螺丝（沉头 + 十字槽） --- */
  function screw(o) {
    o = Object.assign({ r: 0.0022, h: 0.0008, mat: null }, o || {});
    const M = o.mat || makeMaterials();
    const g = new THREE.Group();

    const head = new THREE.Mesh(cylinder(o.r, o.r * 1.05, o.h, 20, 0.00015), M.steel);
    head.position.y = o.h / 2;
    g.add(head);

    for (let i = 0; i < 2; i++) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(o.r * 1.5, 0.00025, o.r * 0.32), M.dark);
      slot.position.y = o.h + 0.00002;
      slot.rotation.y = i * Math.PI / 2;
      g.add(slot);
    }
    return g;
  }

  /* --- 11. 脚垫（橡胶 + 中心凹） --- */
  function footPad(o) {
    o = Object.assign({ r: 0.005, h: 0.0016, mat: null }, o || {});
    const M = o.mat || makeMaterials();
    const g = new THREE.Group();
    const pad = new THREE.Mesh(cylinder(o.r, o.r * 1.08, o.h, 20, 0.0003), M.rubber);
    pad.position.y = o.h / 2;
    g.add(pad);
    return g;
  }

  /* --- 12. 散热格栅（多片薄鳍） --- */
  function grille(o) {
    o = Object.assign({ w: 0.02, h: 0.012, fins: 6, mat: null }, o || {});
    const M = o.mat || makeMaterials();
    const g = new THREE.Group();
    for (let i = 0; i < o.fins; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(o.w * 0.06, o.h, o.w * 0.9), M.dark);
      fin.position.set(-o.w / 2 + (i + 0.5) * (o.w / o.fins), o.h / 2, 0);
      g.add(fin);
    }
    return g;
  }

  /* --- 13. USB 口（金属壳 + 内舌） --- */
  function usbPort(o) {
    o = Object.assign({ w: 0.009, h: 0.0034, d: 0.007, mat: null }, o || {});
    const M = o.mat || makeMaterials();
    const g = new THREE.Group();

    const shell = new THREE.Mesh(roundedBox(o.w, o.h, o.d, 0.0006), M.steel);
    shell.position.y = o.h / 2;
    g.add(shell);
    const tongue = new THREE.Mesh(new THREE.BoxGeometry(o.w * 0.7, o.h * 0.35, o.d * 0.8), M.dark);
    tongue.position.y = o.h * 0.45;
    g.add(tongue);
    return g;
  }

  /* --- 14. 电容（电解/陶瓷） --- */
  function capacitor(o) {
    o = Object.assign({ r: 0.0028, h: 0.0055, mat: null }, o || {});
    const M = o.mat || makeMaterials();
    const g = new THREE.Group();
    const body = new THREE.Mesh(cylinder(o.r, o.r, o.h, 20, 0.0002), M.dark);
    body.position.y = o.h / 2;
    g.add(body);
    // 顶部十字防爆纹
    for (let i = 0; i < 2; i++) {
      const mark = new THREE.Mesh(new THREE.BoxGeometry(o.r * 1.4, 0.0002, o.r * 0.3), M.steel);
      mark.position.y = o.h + 0.00005;
      mark.rotation.y = i * Math.PI / 2;
      g.add(mark);
    }
    return g;
  }

  /* --- 15. 排针 / 排母 --- */
  function pinHeader(o) {
    o = Object.assign({ pins: 4, pitch: 0.00254, h: 0.0085, mat: null }, o || {});
    const M = o.mat || makeMaterials();
    const g = new THREE.Group();
    const w = o.pins * o.pitch;
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.0025, 0.00254), M.dark);
    base.position.y = 0.00125;
    g.add(base);
    for (let i = 0; i < o.pins; i++) {
      const pin = new THREE.Mesh(new THREE.BoxGeometry(0.00064, o.h, 0.00064), M.brass);
      pin.position.set(-w / 2 + o.pitch / 2 + i * o.pitch, o.h / 2, 0);
      g.add(pin);
    }
    return g;
  }

  /* --- 16. 线束（贝塞尔管） --- */
  function wire(o) {
    o = Object.assign({ from: [0, 0, 0], to: [0.02, 0.01, 0], sag: 0.006, r: 0.0008, color: 0xcc3333 }, o || {});
    const g = new THREE.Group();
    const p0 = new THREE.Vector3(o.from[0], o.from[1], o.from[2]);
    const p2 = new THREE.Vector3(o.to[0], o.to[1], o.to[2]);
    const mid = p0.clone().add(p2).multiplyScalar(0.5);
    mid.y -= o.sag;
    const curve = new THREE.QuadraticBezierCurve3(p0, mid, p2);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 24, o.r, 6, false),
      new THREE.MeshStandardMaterial({ color: o.color, metalness: 0.1, roughness: 0.75 })
    );
    g.add(tube);
    return g;
  }

  /* --- 17. 品牌铭牌（凹槽 + 丝印条） --- */
  function nameplate(o) {
    o = Object.assign({ w: 0.03, h: 0.008, mat: null }, o || {});
    const M = o.mat || makeMaterials();
    const g = new THREE.Group();
    const plate = new THREE.Mesh(roundedBox(o.w, 0.0008, o.h, 0.0004), M.shellDark);
    plate.position.y = 0.0004;
    g.add(plate);
    for (let i = 0; i < 3; i++) {
      const tick = new THREE.Mesh(new THREE.BoxGeometry(o.w * 0.22, 0.0003, o.h * 0.14), M.steel);
      tick.position.set(-o.w * 0.28 + i * o.w * 0.28, 0.0009, 0);
      g.add(tick);
    }
    return g;
  }

  /* --- 18. 垫片（平垫 / 弹垫） --- */
  function washer(o) {
    o = Object.assign({ r: 0.0032, h: 0.0005, mat: null, kind: 'flat' }, o || {});
    const M = o.mat || makeMaterials();
    const g = new THREE.Group();
    const geo = new THREE.TorusGeometry(o.r, o.h, 6, 20);
    geo.rotateX(Math.PI / 2);
    const w = new THREE.Mesh(geo, M.steel);
    w.position.y = o.h;
    g.add(w);
    return g;
  }

  /* --- 19. 螺母（六角） --- */
  function nut(o) {
    o = Object.assign({ r: 0.0028, h: 0.0020, mat: null }, o || {});
    const M = o.mat || makeMaterials();
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(o.r, o.r, o.h, 6), M.steel);
    body.position.y = o.h / 2;
    g.add(body);
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(o.r * 0.48, o.r * 0.48, o.h * 1.05, 12), M.dark);
    hole.position.y = o.h / 2;
    g.add(hole);
    return g;
  }

  /* --- 20. 电阻（贴片 / 直插） --- */
  function resistor(o) {
    o = Object.assign({ w: 0.0016, h: 0.0008, d: 0.0008, mat: null }, o || {});
    const M = o.mat || makeMaterials();
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(o.w, o.h, o.d), M.dark);
    body.position.y = o.h / 2;
    g.add(body);
    [-1, 1].forEach(function (s) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(o.w * 0.22, o.h * 1.05, o.d * 1.05), M.steel);
      cap.position.set(s * o.w * 0.38, o.h / 2, 0);
      g.add(cap);
    });
    return g;
  }

  /* --- 21. 杜邦线端子（母头） --- */
  function dupont(o) {
    o = Object.assign({ w: 0.0025, h: 0.0025, d: 0.006, mat: null, color: 0xcc3333 }, o || {});
    const M = o.mat || makeMaterials();
    const g = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.BoxGeometry(o.w, o.h, o.d),
      new THREE.MeshStandardMaterial({ color: o.color, metalness: 0.1, roughness: 0.7 }));
    shell.position.y = o.h / 2;
    g.add(shell);
    const pin = new THREE.Mesh(new THREE.BoxGeometry(o.w * 0.4, o.w * 0.4, o.d * 0.5), M.steel);
    pin.position.set(0, o.h / 2, -o.d * 0.6);
    g.add(pin);
    return g;
  }

  /* --- 22. 扎带 --- */
  function zipTie(o) {
    o = Object.assign({ r: 0.012, w: 0.0012, mat: null, color: 0xf0f0f0 }, o || {});
    const M = o.mat || makeMaterials();
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(o.r, o.w * 0.5, 6, 22),
      new THREE.MeshStandardMaterial({ color: o.color, metalness: 0.05, roughness: 0.8 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = o.w;
    g.add(ring);
    const head = new THREE.Mesh(new THREE.BoxGeometry(o.w * 2.4, o.w * 1.4, o.w * 1.4), M.dark);
    head.position.set(o.r, o.w, 0);
    g.add(head);
    return g;
  }

  /* --- 23. 跳线帽 --- */
  function jumper(o) {
    o = Object.assign({ pins: 2, mat: null }, o || {});
    const M = o.mat || makeMaterials();
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.00254 * o.pins + 0.001, 0.004, 0.00254),
      new THREE.MeshStandardMaterial({ color: 0x1a4a9a, metalness: 0.15, roughness: 0.65 }));
    body.position.y = 0.002;
    g.add(body);
    return g;
  }

  /* ================= 导出 ================= */
  const PARTKIT = {
    // 基础
    roundedBox: roundedBox, cylinder: cylinder, makeMaterials: makeMaterials,
    // 零件生成器（23 种）
    shell: shell, gridTray: gridTray, pcb: pcb, oled: oled, button: button,
    buzzer: buzzer, led: led, irSensor: irSensor, battery: battery, screw: screw,
    footPad: footPad, grille: grille, usbPort: usbPort, capacitor: capacitor,
    pinHeader: pinHeader, wire: wire, nameplate: nameplate,
    washer: washer, nut: nut, resistor: resistor, dupont: dupont,
    zipTie: zipTie, jumper: jumper
  };

  global.PARTKIT = PARTKIT;

})(typeof window !== 'undefined' ? window : this);