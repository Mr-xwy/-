/* =====================================================================
   1. 材质套件（规范 4.2：≥6 类，metalness/roughness 各自区分）
   ===================================================================== */
const SRGB = THREE.SRGBColorSpace;

/* ---- 1.1 程序纹理（4.3：全部 CanvasTexture 现场绘制） ---- */

/* 碳纤维编织纹 */
function texCarbon() {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#12161a"; g.fillRect(0, 0, 256, 256);
  const cell = 16;
  for (let y = 0; y < 256; y += cell) {
    for (let x = 0; x < 256; x += cell) {
      const alt = ((x / cell) + (y / cell)) % 2 === 0;
      const gr = g.createLinearGradient(x, y, x + cell, y + cell);
      if (alt) { gr.addColorStop(0, "#2b333b"); gr.addColorStop(.45, "#454f59"); gr.addColorStop(1, "#1b2027"); }
      else { gr.addColorStop(0, "#1a1f25"); gr.addColorStop(.5, "#2c343b"); gr.addColorStop(1, "#11151a"); }
      g.fillStyle = gr; g.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    }
  }
  g.globalAlpha = .5;
  for (let i = 0; i < 260; i++) {
    g.strokeStyle = Math.random() > .5 ? "#5a6672" : "#0c1013";
    g.lineWidth = 1;
    const x = Math.random() * 256, y = Math.random() * 256;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + 6, y - 6); g.stroke();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = SRGB; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 3);
  t.anisotropy = 4;
  return t;
}

/* PCB 走线 + 丝印 */
function texPcb() {
  const W = 512, H = 512;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = "#0d3b26"; g.fillRect(0, 0, W, H);
  /* 阻焊底色渐变 */
  const gr = g.createLinearGradient(0, 0, W, H);
  gr.addColorStop(0, "rgba(255,255,255,.05)"); gr.addColorStop(.5, "rgba(0,0,0,.10)");
  gr.addColorStop(1, "rgba(255,255,255,.03)");
  g.fillStyle = gr; g.fillRect(0, 0, W, H);

  /* 走线 */
  g.strokeStyle = "#1f7a4d"; g.lineWidth = 3; g.lineCap = "round";
  for (let i = 0; i < 26; i++) {
    g.beginPath();
    let x = 20 + Math.random() * (W - 40), y = 20 + Math.random() * (H - 40);
    g.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      if (Math.random() > .5) { x += (Math.random() - .5) * 130; g.lineTo(x, y); }
      else { y += (Math.random() - .5) * 130; g.lineTo(x, y); }
    }
    g.stroke();
  }
  /* 焊盘阵列 */
  for (let i = 0; i < 90; i++) {
    const x = 24 + Math.random() * (W - 48), y = 24 + Math.random() * (H - 48);
    g.fillStyle = "#c9a227"; g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill();
    g.fillStyle = "rgba(0,0,0,.45)"; g.beginPath(); g.arc(x, y, 1.1, 0, 7); g.fill();
  }
  /* 大焊盘（模块脚位） */
  g.fillStyle = "#d9b23c";
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 14; j++) {
      g.fillRect(120 + i * 210, 168 + j * 13, 16, 7);
    }
  }
  /* 丝印 */
  g.fillStyle = "#e8f5ee";
  g.font = "bold 20px monospace";
  g.fillText("PILLBOX S1  REV.A", 24, 40);
  g.font = "13px monospace";
  g.fillText("ESP32-S3  ·  DS3231  ·  I2C-0x3C/0x68", 24, 62);
  g.fillText("5V ──┬── WS2812  ── AMS1117-3.3 ── 3V3", 24, H - 46);
  g.fillText("BAT 3.0-4.2V   ⌀ 18650   1S", 24, H - 26);
  g.strokeStyle = "#dff3e8"; g.lineWidth = 1.5;
  g.strokeRect(14, 14, W - 28, H - 28);
  /* 丝印小元件框 */
  g.strokeStyle = "rgba(230,245,238,.7)"; g.lineWidth = 1;
  for (let i = 0; i < 12; i++) {
    const x = 30 + Math.random() * (W - 90), y = 90 + Math.random() * (H - 150);
    g.strokeRect(x, y, 18 + Math.random() * 26, 8 + Math.random() * 10);
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = SRGB; t.anisotropy = 4;
  return t;
}

/* 径向光斑（发光/粒子/地面光晕） */
function texGlow() {
  const S = 256;
  const c = document.createElement("canvas"); c.width = c.height = S;
  const g = c.getContext("2d");
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, "rgba(120,255,232,.95)");
  gr.addColorStop(.28, "rgba(46,230,197,.42)");
  gr.addColorStop(.62, "rgba(30,140,170,.12)");
  gr.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = SRGB;
  return t;
}

/* 18650 电芯包皮标签 */
function texBattery() {
  const W = 512, H = 160;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, "#0d3a52"); gr.addColorStop(.5, "#12658a"); gr.addColorStop(1, "#0a2c3d");
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  /* 银色端带 */
  g.fillStyle = "#b9c2c8"; g.fillRect(0, 0, 26, H); g.fillRect(W - 26, 0, 26, H);
  /* 文字两遍（环绕圆柱） */
  g.fillStyle = "#dff6ff";
  for (let k = 0; k < 2; k++) {
    const ox = k * 256;
    g.font = "bold 22px monospace"; g.fillText("18650 Li-ion", 44 + ox, 62);
    g.font = "16px monospace"; g.fillText("3.7V  2500mAh  9.25Wh", 44 + ox, 92);
    g.font = "11px monospace"; g.fillStyle = "#9ed7ee";
    g.fillText("CAUTION: DO NOT SHORT / DO NOT HEAT", 44 + ox, 118);
    g.fillStyle = "#dff6ff";
  }
  /* 高光条 */
  g.fillStyle = "rgba(255,255,255,.16)"; g.fillRect(60, 0, 26, H);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = SRGB; t.anisotropy = 4;
  return t;
}

/* OLED 屏幕内容 */
function texOled() {
  const W = 256, H = 128;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = "#04070a"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#63ffe4";
  g.font = "bold 44px monospace"; g.fillText("07:30", 14, 52);
  g.font = "16px monospace"; g.fillText("DOSE 1  MORN", 14, 80);
  g.fillText("TAKE NOW", 14, 102);
  /* 电量条 */
  g.strokeStyle = "#63ffe4"; g.lineWidth = 1.5; g.strokeRect(196, 16, 44, 16);
  g.fillRect(240, 21, 4, 6);
  g.fillRect(198, 18, 30, 12);
  /* 扫描线质感 */
  g.globalAlpha = .10; g.fillStyle = "#fff";
  for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = SRGB;
  return t;
}

/* 药格编号贴纸 */
function texNumber(n) {
  const S = 96;
  const c = document.createElement("canvas"); c.width = c.height = S;
  const g = c.getContext("2d");
  g.fillStyle = "rgba(0,0,0,0)"; g.fillRect(0, 0, S, S);
  g.strokeStyle = "rgba(185,140,255,.85)"; g.lineWidth = 3;
  g.beginPath(); g.arc(S / 2, S / 2, 34, 0, 7); g.stroke();
  g.fillStyle = "#d8c2ff"; g.font = "bold 46px monospace";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(String(n), S / 2, S / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = SRGB;
  return t;
}

const TEX = {
  carbon: texCarbon(),
  pcb: texPcb(),
  glow: texGlow(),
  batt: texBattery(),
  oled: texOled()
};

/* ---- 1.2 材质套件 ---- */
const MAT = {
  shell: new THREE.MeshStandardMaterial({ color: 0xd8dee2, metalness: 0.52, roughness: 0.36 }),
  shellDark: new THREE.MeshStandardMaterial({ color: 0x8e9aa2, metalness: 0.55, roughness: 0.32 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xb9c3cc, metalness: 0.9, roughness: 0.24 }),
  carbon: new THREE.MeshStandardMaterial({ color: 0xffffff, map: TEX.carbon, metalness: 0.54, roughness: 0.38 }),
  black: new THREE.MeshStandardMaterial({ color: 0x1b2126, metalness: 0.3, roughness: 0.6 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x12171a, metalness: 0.06, roughness: 0.92 }),
  pcb: new THREE.MeshStandardMaterial({ color: 0xffffff, map: TEX.pcb, metalness: 0.34, roughness: 0.56 }),
  chip: new THREE.MeshStandardMaterial({ color: 0x0e1216, metalness: 0.62, roughness: 0.34 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xd6b45a, metalness: 0.92, roughness: 0.24 }),
  glass: new THREE.MeshPhysicalMaterial({
    color: 0x9fc6d6, metalness: 0.1, roughness: 0.06, transparent: true, opacity: 0.34,
    clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide
  }),
  accent: new THREE.MeshStandardMaterial({ color: 0x34d399, metalness: 0.6, roughness: 0.3, emissive: 0x0b3d36, emissiveIntensity: 0.6 }),
  accentViolet: new THREE.MeshStandardMaterial({ color: 0x9d7bdd, metalness: 0.55, roughness: 0.34 }),
  battWrap: new THREE.MeshStandardMaterial({ color: 0xffffff, map: TEX.batt, metalness: 0.42, roughness: 0.38 }),
  oledGlass: new THREE.MeshStandardMaterial({
    color: 0x03080b, roughness: 0.12, metalness: 0.2,
    emissive: 0x34d399, emissiveMap: TEX.oled, emissiveIntensity: 1.25
  }),
  ledOn: new THREE.MeshStandardMaterial({ color: 0x9dfff0, emissive: 0x34d399, emissiveIntensity: 2.4, roughness: 0.35 }),
  capBlack: new THREE.MeshStandardMaterial({ color: 0x0a0e11, metalness: 0.2, roughness: 0.75 })
};

/* =====================================================================
   2. 基础几何工具
   ===================================================================== */
const GROUND_Y = -0.021;

function roundedShape(w, d, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -d / 2;
  r = Math.min(r, Math.min(w, d) / 2 - 0.001);
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/* 圆角棱柱：底面落在 y=0，水平居中 */
function prism(w, d, h, r, mat, bt = 0.006) {
  const geo = new THREE.ExtrudeGeometry(roundedShape(w, d, r), {
    depth: Math.max(h - bt * 2, 0.002), bevelEnabled: true,
    bevelThickness: bt, bevelSize: bt, bevelSegments: 2, curveSegments: 10
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bt, 0);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

function box(w, h, d, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

function cyl(rt, rb, h, seg, mat) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

/* 每个零件独立材质，便于选中时半透明化 */
function isolateMaterials(group) {
  group.traverse(o => {
    if (o.isMesh && o.material) {
      const src = o.material;
      const m = src.clone();
      if (m.emissiveMap) m.emissiveMap = src.emissiveMap;
      m.transparent = src.transparent;
      m.userData = { baseOpacity: typeof src.opacity === "number" ? src.opacity : 1 };
      o.material = m;
    }
  });
}

/* =====================================================================
   3. 建模（4.1：关键零件要有造型，禁止“几何体拼凑感”）
   ===================================================================== */
const W = 2.10, Dp = 1.50, BASE_H = 0.26;
const CELL_X = [0.165, 0.735];
const CELL_Z = [-0.37, 0.33];
const TRAY_Y = 0.284;

const PARTS = {};       /* id -> {group, base, explode, color} */
const pickables = [];   /* 参与拾取的网格组 */

function registerPart(id, group, explodeVec, color) {
  isolateMaterials(group);
  group.userData.partId = id;
  group.traverse(o => { o.userData.partId = id; });
  PARTS[id] = {
    group,
    base: group.position.clone(),
    explode: new THREE.Vector3(...explodeVec)
  };
  pickables.push(group);
  return group;
}

/* ---- 3.1 外壳底座 ---- */
function buildShell() {
  const g = new THREE.Group();
  const body = prism(W, Dp, BASE_H, 0.07, MAT.shell);
  g.add(body);

  /* 上沿内台 */
  const deck = prism(W - 0.05, Dp - 0.05, 0.018, 0.065, MAT.shellDark, 0.004);
  deck.position.y = BASE_H - 0.004;
  g.add(deck);

  /* 前脸品牌条 */
  const badge = prism(0.52, 0.035, 0.014, 0.008, MAT.accent, 0.003);
  badge.position.set(0.55, 0.05, Dp / 2 - 0.012);
  g.add(badge);

  /* 4 只橡胶脚垫 */
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const foot = cyl(0.052, 0.05, 0.016, 20, MAT.rubber);
    foot.position.set(sx * 0.9, -0.012, sz * 0.60);
    g.add(foot);
  }

  /* 侧面散热格栅（细条，增加真实感） */
  for (let i = 0; i < 7; i++) {
    const sl = box(0.012, 0.085, 0.012, MAT.black);
    sl.position.set(-W / 2 + 0.006, 0.115, -0.36 + i * 0.11);
    g.add(sl);
  }

  return registerPart("shell", g, [0, 0, 0], "#8794a1");
}

/* ---- 3.2 加强底板（碳纤维纹理） ---- */
function buildCarbon() {
  const g = new THREE.Group();
  const plate = prism(W - 0.16, Dp - 0.16, 0.016, 0.055, MAT.carbon, 0.003);
  plate.position.y = BASE_H + 0.012;
  g.add(plate);
  /* 加强筋（管状，非实心块） */
  for (let i = 0; i < 3; i++) {
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, Dp - 0.34, 12), MAT.carbon);
    rib.rotation.x = Math.PI / 2;
    rib.position.set(-0.78 + i * 0.5, BASE_H + 0.006, 0);
    rib.castShadow = true;
    g.add(rib);
  }
  return registerPart("carbonplate", g, [0, 0.16, 0], "#8794a1");
}

/* ---- 3.3 药仓隔板 ---- */
function buildTray() {
  const g = new THREE.Group();
  const y = TRAY_Y;
  const wallH = 0.255;

  const bars = [
    [0.032, 1.40, -1.005, 0],     /* 左外墙 */
    [0.032, 1.40, 1.005, 0],      /* 右外墙 */
    [1.94, 0.032, 0, -0.705],     /* 后墙 */
    [1.94, 0.032, 0, 0.705],      /* 前墙 */
    [1.10, 0.05, 0.45, -0.02],    /* 中间横隔 */
    [0.05, 1.36, 0.45, 0],        /* 中间纵隔 */
    [0.045, 1.36, -0.13, 0]       /* 电子仓隔墙 */
  ];
  for (const [w, d, x, z] of bars) {
    const b = prism(w, d, wallH, 0.012, MAT.accentViolet, 0.003);
    b.position.set(x, y, z);
    g.add(b);
  }
  /* 隔板内嵌金属加强条 */
  for (const z of [-0.705, 0.705]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.90, 10), MAT.steel);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(0, y + wallH - 0.012, z);
    g.add(rod);
  }
  return registerPart("tray", g, [0, 0.30, 0], "#b98cff");
}

/* ---- 3.4 四格药仓（内衬 + 翻盖 + 编号） ---- */
function buildGrid() {
  const g = new THREE.Group();
  let idx = 0;
  for (const z of CELL_Z) {
    for (const x of CELL_X) {
      idx++;
      const cw = 0.50, cd = 0.62, cy = TRAY_Y + 0.004;

      /* 底板（浅色，托住药片） */
      const pad = prism(cw - 0.02, cd - 0.02, 0.012, 0.02, MAT.shellDark, 0.002);
      pad.position.set(x, cy, z);
      g.add(pad);

      /* 四壁（薄壁，做出“空腔”）—— 克隆材质后再改色，避免污染共享材质 */
      const wallT = 0.014, wallH = 0.185;
      const walls = [
        [cw, wallT, 0, -cd / 2 + wallT / 2],
        [cw, wallT, 0, cd / 2 - wallT / 2],
        [wallT, cd, -cw / 2 + wallT / 2, 0],
        [wallT, cd, cw / 2 - wallT / 2, 0]
      ];
      for (const [w, d, dx, dz] of walls) {
        const wallMat = MAT.accentViolet.clone();
        wallMat.color.offsetHSL(0, 0, -0.06);
        const wl = prism(w, d, wallH, 0.008, wallMat, 0.002);
        wl.position.set(x + dx, cy + 0.008, z + dz);
        g.add(wl);
      }

      /* 翻盖（半透明，能看出里面有药） */
      const lid = prism(cw + 0.04, cd + 0.04, 0.014, 0.028, MAT.glass, 0.003);
      lid.position.set(x, TRAY_Y + 0.235, z);
      g.add(lid);

      /* 盖子提手 */
      const handle = prism(0.12, 0.022, 0.014, 0.008, MAT.shellDark, 0.002);
      handle.position.set(x, TRAY_Y + 0.250, z + cd / 2 - 0.05);
      g.add(handle);

      /* 编号贴纸（贴纸面朝上） */
      const numMat = new THREE.MeshStandardMaterial({
        map: texNumber(idx), transparent: true, roughness: 0.6, metalness: 0.1,
        emissive: 0x3a2358, emissiveIntensity: 0.35
      });
      const numGeo = new THREE.PlaneGeometry(0.11, 0.11);
      numGeo.rotateX(-Math.PI / 2);
      const num = new THREE.Mesh(numGeo, numMat);
      num.position.set(x - 0.14, TRAY_Y + 0.251, z - 0.18);
      g.add(num);

      /* 合页小圆柱 */
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.20, 10), MAT.steel);
      hinge.rotation.z = Math.PI / 2;
      hinge.position.set(x, TRAY_Y + 0.242, z - cd / 2);
      g.add(hinge);
    }
  }
  return registerPart("grid", g, [0, 0.62, 0], "#b98cff");
}

/* ---- 3.5 半透明上盖 ---- */
function buildLid() {
  const g = new THREE.Group();
  const baseY = 0.556;

  const frame = prism(W, Dp, 0.038, 0.07, MAT.shell, 0.005);
  frame.position.y = baseY;
  g.add(frame);

  /* 视窗：玻璃板材 */
  const win = prism(W - 0.26, Dp - 0.26, 0.010, 0.05, MAT.glass, 0.002);
  win.position.y = baseY + 0.030;
  g.add(win);

  /* 上盖压边（金属细条，勾边） */
  const rimGeo = new THREE.TorusGeometry(0.0, 0, 0, 0); // 占位避免误用，实际用 4 根条
  const rims = [
    [W - 0.10, 0.014, 0, -Dp / 2 + 0.07],
    [W - 0.10, 0.014, 0, Dp / 2 - 0.07],
    [0.014, Dp - 0.10, -W / 2 + 0.07, 0],
    [0.014, Dp - 0.10, W / 2 - 0.07, 0]
  ];
  for (const [w, d, x, z] of rims) {
    const bar = prism(w, d, 0.012, 0.006, MAT.steel, 0.002);
    bar.position.set(x, baseY + 0.036, z);
    g.add(bar);
  }

  /* OLED 视窗遮光圈 */
  const bezel = prism(0.34, 0.34, 0.006, 0.03, MAT.black, 0.002);
  bezel.position.set(-0.60, baseY + 0.034, 0.34);
  g.add(bezel);

  /* 四角沉头螺丝（真实产品必有；用圆柱 + 十字槽表现） */
  const screwPos = [
    [-W / 2 + 0.085, -Dp / 2 + 0.075],
    [W / 2 - 0.085, -Dp / 2 + 0.075],
    [-W / 2 + 0.085, Dp / 2 - 0.075],
    [W / 2 - 0.085, Dp / 2 - 0.075]
  ];
  for (const [sx, sz] of screwPos) {
    // 沉孔（深色凹陷）+ 螺丝头（金属）+ 十字槽
    const hole = cyl(0.030, 0.030, 0.004, 18, MAT.black);
    hole.position.set(sx, baseY + 0.0385, sz);
    g.add(hole);
    const head = cyl(0.024, 0.025, 0.009, 18, MAT.steel);
    head.position.set(sx, baseY + 0.0425, sz);
    g.add(head);
    for (const rot of [0, Math.PI / 2]) {
      const slot = box(0.028, 0.0035, 0.0055, MAT.black);
      slot.position.set(sx, baseY + 0.0475, sz);
      slot.rotation.y = rot;
      g.add(slot);
    }
  }

  /* 顶面分割线：把盖面划成「显示区 / 药格区」，避免大白面 */
  const seamA = box(W - 0.30, 0.002, 0.004, MAT.shellDark);
  seamA.position.set(0.30, baseY + 0.0385, -Dp / 2 + 0.16);
  g.add(seamA);
  const seamB = box(0.004, 0.002, Dp - 0.32, MAT.shellDark);
  seamB.position.set(0.30, baseY + 0.0385, 0);
  g.add(seamB);

  /* 品牌丝印位（凹下的浅槽 + 一条细线示意 logo 区） */
  const logoPlate = prism(0.42, 0.10, 0.003, 0.012, MAT.shellDark, 0.0015);
  logoPlate.position.set(0.52, baseY + 0.0388, Dp / 2 - 0.14);
  g.add(logoPlate);
  for (let i = 0; i < 3; i++) {
    const tick = box(0.075, 0.0015, 0.007, MAT.steel);
    tick.position.set(0.40 + i * 0.10, baseY + 0.0404, Dp / 2 - 0.14);
    g.add(tick);
  }

  return registerPart("lid", g, [0, 1.24, -0.05], "#8794a1");
}

/* ---- 3.6 主控 PCB ---- */
function buildPcb() {
  const g = new THREE.Group();
  const board = prism(0.80, 1.16, 0.016, 0.014, MAT.pcb, 0.002);
  board.position.set(-0.59, 0.284, 0);
  g.add(board);

  /* 定位孔铜环 */
  for (const [x, z] of [[-0.95, -0.52], [-0.23, -0.52], [-0.95, 0.52], [-0.23, 0.52]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.005, 8, 18), MAT.gold);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, 0.302, z);
    g.add(ring);
  }
  /* 主滤波电容（电解） */
  for (const [x, z, h] of [[-0.26, 0.16, 0.10], [-0.26, 0.30, 0.08]]) {
    const body = cyl(0.026, 0.026, h, 18, MAT.capBlack);
    body.position.set(x, 0.302 + h / 2, z);
    g.add(body);
    const top = cyl(0.026, 0.026, 0.004, 18, MAT.steel);
    top.position.set(x, 0.302 + h + 0.002, z);
    g.add(top);
  }
  return registerPart("pcb", g, [-0.05, 0.56, 0], "#34d399");
}

/* ---- 3.7 ESP32-S3 模组 ---- */
function buildEsp32() {
  const g = new THREE.Group();
  const cx = -0.62, cz = -0.12, y = 0.302;

  const board = prism(0.34, 0.26, 0.010, 0.012, MAT.pcb, 0.002);
  board.position.set(cx, y, cz);
  g.add(board);

  /* 金属屏蔽罩 */
  const shield = prism(0.255, 0.185, 0.032, 0.012, MAT.steel, 0.004);
  shield.position.set(cx + 0.01, y + 0.012, cz + 0.005);
  g.add(shield);

  /* 屏蔽罩上的丝印小块 */
  const label = box(0.10, 0.002, 0.032, MAT.black);
  label.position.set(cx + 0.01, y + 0.046, cz + 0.005);
  g.add(label);

  /* 板载天线：蛇形走线（金色细条） */
  for (let i = 0; i < 5; i++) {
    const t = box(0.10, 0.004, 0.006, MAT.gold);
    t.position.set(cx - 0.10, y + 0.008, cz - 0.10 + i * 0.012);
    g.add(t);
    const v = box(0.006, 0.004, 0.014, MAT.gold);
    v.position.set(cx - 0.15 + (i % 2) * 0.10, y + 0.008, cz - 0.094 + i * 0.012);
    g.add(v);
  }

  /* 两侧半孔焊盘 */
  for (let i = 0; i < 12; i++) {
    for (const sx of [-1, 1]) {
      const p = box(0.014, 0.006, 0.010, MAT.gold);
      p.position.set(cx + sx * 0.163, y + 0.006, cz - 0.105 + i * 0.019);
      g.add(p);
    }
  }
  /* 模组上方散热片 */
  for (let i = 0; i < 4; i++) {
    const fin = box(0.20, 0.006, 0.004, MAT.steel);
    fin.position.set(cx + 0.01, y + 0.050, cz - 0.03 + i * 0.02);
    g.add(fin);
  }

  return registerPart("esp32", g, [-0.18, 0.86, 0], "#34d399");
}

/* ---- 3.8 OLED ---- */
function buildOled() {
  const g = new THREE.Group();
  const cx = -0.60, cz = 0.34, y = 0.430;

  const board = prism(0.30, 0.30, 0.012, 0.012, MAT.pcb, 0.002);
  board.position.set(cx, y, cz);
  g.add(board);

  /* 屏玻璃（发光） */
  const screen = prism(0.245, 0.185, 0.006, 0.006, MAT.oledGlass, 0.0015);
  screen.position.set(cx, y + 0.014, cz - 0.005);
  g.add(screen);

  /* 屏框 */
  const bezel = prism(0.27, 0.21, 0.010, 0.008, MAT.black, 0.002);
  bezel.position.set(cx, y + 0.012, cz - 0.005);
  g.add(bezel);

  /* 排针 */
  for (let i = 0; i < 4; i++) {
    const pin = cyl(0.005, 0.005, 0.030, 8, MAT.gold);
    pin.position.set(cx - 0.07 + i * 0.024, y + 0.006, cz + 0.135);
    g.add(pin);
  }
  /* 支撑柱 */
  for (const [dx, dz] of [[-0.10, -0.10], [0.10, -0.10], [-0.10, 0.10], [0.10, 0.10]]) {
    const st = cyl(0.010, 0.010, 0.128, 10, MAT.steel);
    st.position.set(cx + dx, y - 0.064, cz + dz);
    g.add(st);
  }
  return registerPart("oled", g, [-0.22, 0.80, -0.30], "#34d399");
}

/* ---- 3.9 DS3231 ---- */
function buildRtc() {
  const g = new THREE.Group();
  const cx = -0.87, cz = 0.14, y = 0.302;

  const board = prism(0.235, 0.175, 0.012, 0.010, MAT.pcb, 0.002);
  board.position.set(cx, y, cz);
  g.add(board);

  const chip = box(0.062, 0.014, 0.052, MAT.chip);
  chip.position.set(cx - 0.03, y + 0.020, cz + 0.02);
  g.add(chip);

  /* 32.768kHz 晶振（金属壳） */
  const xtal = cyl(0.016, 0.016, 0.036, 14, MAT.steel);
  xtal.rotation.z = Math.PI / 2;
  xtal.position.set(cx + 0.06, y + 0.020, cz - 0.03);
  g.add(xtal);

  /* CR2032 纽扣电池（斜放，可见） */
  const coin = cyl(0.058, 0.058, 0.010, 26, MAT.steel);
  coin.rotation.x = 0.16;
  coin.position.set(cx + 0.02, y + 0.026, cz + 0.055);
  g.add(coin);
  const coinEdge = new THREE.Mesh(new THREE.TorusGeometry(0.057, 0.004, 8, 30), MAT.steel);
  coinEdge.rotation.x = Math.PI / 2 + 0.16;
  coinEdge.position.copy(coin.position);
  g.add(coinEdge);

  /* 排针 */
  for (let i = 0; i < 4; i++) {
    const pin = cyl(0.0045, 0.0045, 0.028, 8, MAT.gold);
    pin.position.set(cx - 0.075 + i * 0.024, y + 0.006, cz - 0.088);
    g.add(pin);
  }
  return registerPart("rtc", g, [-0.32, 0.74, 0.30], "#5aa9ff");
}

/* ---- 3.10 18650 电芯 ---- */
function buildBatt() {
  const g = new THREE.Group();
  const cx = -0.57, cy = 0.402, cz = -0.47;

  const body = cyl(0.090, 0.090, 0.648, 34, MAT.battWrap);
  body.rotation.z = Math.PI / 2;
  body.position.set(cx, cy, cz);
  g.add(body);

  /* 正负极金属帽 */
  for (const s of [-1, 1]) {
    const cap = cyl(0.078, 0.084, 0.018, 30, MAT.steel);
    cap.rotation.z = Math.PI / 2;
    cap.position.set(cx + s * 0.331, cy, cz);
    g.add(cap);
  }
  /* 正极凸起 */
  const nub = cyl(0.026, 0.030, 0.014, 16, MAT.gold);
  nub.rotation.z = Math.PI / 2;
  nub.position.set(cx + 0.345, cy, cz);
  g.add(nub);

  /* 散热/固定抱箍 */
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.093, 0.006, 8, 30), MAT.black);
  band.rotation.y = Math.PI / 2;
  band.position.set(cx + 0.10, cy, cz);
  g.add(band);

  return registerPart("batt", g, [-0.08, -0.34, -0.30], "#ffb648");
}

/* ---- 3.11 电池盒 ---- */
function buildBattBox() {
  const g = new THREE.Group();
  const cx = -0.57, cy = 0.330, cz = -0.47;

  /* 两端支架（圆角板） */
  for (const s of [-1, 1]) {
    const holder = prism(0.028, 0.235, 0.145, 0.020, MAT.black, 0.003);
    holder.position.set(cx + s * 0.345, 0.276, cz);
    g.add(holder);
    const hole = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.007, 8, 24), MAT.steel);
    hole.rotation.y = Math.PI / 2;
    hole.position.set(cx + s * 0.345, cy, cz);
    g.add(hole);
  }
  /* 弹簧（螺旋线） */
  const pts = [];
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    const a = t * Math.PI * 8;
    pts.push(new THREE.Vector3(0.10 - t * 0.11, Math.cos(a) * 0.024, -0.47 + Math.sin(a) * 0.024));
  }
  const spring = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.004, 6, false),
    MAT.steel
  );
  spring.position.set(cx + 0.28, cy, 0);
  g.add(spring);

  return registerPart("battbox", g, [-0.08, -0.46, -0.30], "#ffb648");
}

/* ---- 3.12 电源管理板（TP4056 + MT3608 + AMS1117） ---- */
function buildPower() {
  const g = new THREE.Group();
  const cx = -0.58, cz = 0.42, y = 0.294;

  const board = prism(0.52, 0.30, 0.012, 0.012, MAT.pcb, 0.002);
  board.position.set(cx, y, cz);
  g.add(board);

  /* TP4056 芯片 */
  const tp = box(0.058, 0.012, 0.046, MAT.chip);
  tp.position.set(cx - 0.16, y + 0.018, cz - 0.01);
  g.add(tp);

  /* MT3608 模块：电感 + 芯片 */
  const ind = cyl(0.036, 0.036, 0.030, 20, MAT.capBlack);
  ind.position.set(cx + 0.06, y + 0.028, cz + 0.03);
  g.add(ind);
  const indRing = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.006, 8, 22), MAT.gold);
  indRing.rotation.x = Math.PI / 2;
  indRing.position.set(cx + 0.06, y + 0.043, cz + 0.03);
  g.add(indRing);
  const mt = box(0.030, 0.010, 0.030, MAT.chip);
  mt.position.set(cx + 0.02, y + 0.016, cz - 0.06);
  g.add(mt);

  /* AMS1117（SOT-223 + 散热片） */
  const ams = box(0.026, 0.010, 0.032, MAT.chip);
  ams.position.set(cx - 0.06, y + 0.016, cz + 0.10);
  g.add(ams);
  for (let i = 0; i < 3; i++) {
    const leg = box(0.004, 0.014, 0.004, MAT.steel);
    leg.position.set(cx - 0.06 + (i - 1) * 0.009, y + 0.010, cz + 0.075);
    g.add(leg);
  }
  const hs = box(0.05, 0.004, 0.05, MAT.steel);
  hs.position.set(cx + 0.17, y + 0.020, cz + 0.09);
  g.add(hs);

  /* 保险丝/二极管/阻容点缀 */
  for (let i = 0; i < 6; i++) {
    const b = box(0.014, 0.006, 0.008, i % 2 ? MAT.black : MAT.steel);
    b.position.set(cx - 0.22 + i * 0.042, y + 0.014, cz - 0.10);
    g.add(b);
  }
  return registerPart("power", g, [-0.26, 0.34, 0.58], "#ffb648");
}

/* ---- 3.13 Type-C 口 ---- */
function buildUsb() {
  const g = new THREE.Group();
  const shell = prism(0.075, 0.052, 0.028, 0.012, MAT.steel, 0.004);
  shell.rotation.z = Math.PI / 2;
  shell.position.set(-0.985, 0.318, 0.42);
  g.add(shell);

  const tongue = box(0.012, 0.016, 0.040, MAT.black);
  tongue.position.set(-1.008, 0.318, 0.42);
  g.add(tongue);

  /* 引脚 */
  for (let i = 0; i < 6; i++) {
    const p = box(0.006, 0.002, 0.006, MAT.gold);
    p.position.set(-1.012, 0.327, 0.402 + i * 0.0072);
    g.add(p);
  }
  return registerPart("usb", g, [-0.48, 0.32, 0.62], "#ffb648");
}

/* ---- 3.14 有源蜂鸣器 + 驱动管 ---- */
function buildBuzzer() {
  const g = new THREE.Group();
  const cx = -0.88, cz = 0.02, y = 0.302;

  /* 外壳 */
  const body = cyl(0.072, 0.074, 0.086, 26, MAT.capBlack);
  body.position.set(cx, y + 0.048, cz);
  g.add(body);
  const top = cyl(0.070, 0.070, 0.006, 26, MAT.black);
  top.position.set(cx, y + 0.092, cz);
  g.add(top);
  /* 顶部发声孔 */
  for (let i = 0; i < 5; i++) {
    const hole = cyl(0.006, 0.006, 0.004, 10, MAT.rubber);
    hole.position.set(cx - 0.024 + (i % 3) * 0.024, y + 0.096, cz - 0.014 + Math.floor(i / 3) * 0.024);
    g.add(hole);
  }
  /* 引脚 */
  for (const s of [-1, 1]) {
    const leg = cyl(0.0035, 0.0035, 0.030, 8, MAT.gold);
    leg.position.set(cx + s * 0.020, y + 0.010, cz + 0.075);
    g.add(leg);
  }
  /* S8050 驱动管 */
  const npn = box(0.020, 0.024, 0.014, MAT.black);
  npn.position.set(cx + 0.09, y + 0.022, cz + 0.02);
  g.add(npn);
  for (let i = 0; i < 3; i++) {
    const leg = cyl(0.0026, 0.0026, 0.018, 6, MAT.steel);
    leg.position.set(cx + 0.09 + (i - 1) * 0.006, y + 0.006, cz + 0.02);
    g.add(leg);
  }
  return registerPart("buzzer", g, [-0.14, 0.98, 0.10], "#34d399");
}

/* ---- 3.15 WS2812B ×4 ---- */
function buildLed() {
  const g = new THREE.Group();
  CELL_Z.forEach((z, zi) => {
    CELL_X.forEach((x, xi) => {
      const px = x - 0.155, pz = z + 0.255;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.006, 8, 22), MAT.gold);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(px, TRAY_Y + 0.252, pz);
      g.add(ring);

      const body = cyl(0.023, 0.023, 0.008, 18, MAT.ledOn.clone());
      body.position.set(px, TRAY_Y + 0.258, pz);
      g.add(body);

      /* 灌封胶（半透明罩） */
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.020, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshPhysicalMaterial({ color: 0xd8fffa, roughness: 0.15, metalness: 0, transparent: true, opacity: 0.45 })
      );
      dome.position.set(px, TRAY_Y + 0.260, pz);
      g.add(dome);
    });
  });
  return registerPart("led", g, [0.30, 0.88, 0], "#34d399");
}

/* ---- 3.16 TCRT5000 ×4 ---- */
function buildSensor() {
  const g = new THREE.Group();
  CELL_Z.forEach(z => {
    CELL_X.forEach(x => {
      const px = x + 0.13, pz = z + 0.255, py = TRAY_Y + 0.254;

      const board = prism(0.105, 0.085, 0.010, 0.010, MAT.pcb, 0.002);
      board.position.set(px, py, pz);
      g.add(board);

      /* 发射管 + 接收管（黑色小圆柱，带镜面） */
      for (const [dx, mat] of [[-0.020, MAT.black], [0.020, MAT.chip]]) {
        const led = cyl(0.013, 0.013, 0.018, 14, mat);
        led.position.set(px + dx, py + 0.016, pz + 0.012);
        g.add(led);
        const lens = new THREE.Mesh(
          new THREE.SphereGeometry(0.011, 12, 8),
          new THREE.MeshPhysicalMaterial({ color: 0x0a2a2a, roughness: 0.05, metalness: 0.3, clearcoat: 1 })
        );
        lens.position.set(px + dx, py + 0.026, pz + 0.012);
        g.add(lens);
      }
      /* 限流电阻与排针 */
      const res = box(0.016, 0.006, 0.008, MAT.black);
      res.position.set(px - 0.030, py + 0.012, pz - 0.024);
      g.add(res);
      for (let i = 0; i < 3; i++) {
        const pin = cyl(0.0035, 0.0035, 0.020, 8, MAT.gold);
        pin.position.set(px + 0.030 + i * 0.012, py + 0.012, pz - 0.030);
        g.add(pin);
      }
    });
  });
  return registerPart("sensor", g, [0.30, 0.74, 0], "#5aa9ff");
}

/* ---- 3.17 按键 ×2 ---- */
function buildBtn() {
  const g = new THREE.Group();
  const cols = [0x34d399, 0xb98cff];
  [[-0.42, 0.55], [-0.28, 0.55]].forEach(([x, z], i) => {
    const base = cyl(0.040, 0.040, 0.012, 20, MAT.black);
    base.position.set(x, 0.632, z);
    g.add(base);

    const cap = cyl(0.034, 0.036, 0.016, 22, MAT.shell);
    cap.position.set(x, 0.646, z);
    g.add(cap);

    const ringMat = new THREE.MeshStandardMaterial({ color: cols[i], metalness: 0.6, roughness: 0.3, emissive: cols[i], emissiveIntensity: 0.55 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.004, 8, 24), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, 0.640, z);
    g.add(ring);

    /* 图标刻字（细条） */
    const mark = box(0.020, 0.002, 0.004, MAT.black);
    mark.position.set(x, 0.655, z);
    g.add(mark);
  });
  return registerPart("btn", g, [0.25, 1.06, 0.30], "#34d399");
}

/* ---- 3.18 螺丝 ---- */
function buildScrew() {
  const g = new THREE.Group();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * 0.965, z = sz * 0.66, y = 0.606;
    const head = cyl(0.021, 0.021, 0.010, 18, MAT.steel);
    head.position.set(x, y, z);
    g.add(head);
    const slot = box(0.026, 0.003, 0.005, MAT.black);
    slot.position.set(x, y + 0.006, z);
    slot.rotation.y = sx * sz > 0 ? 0.7 : -0.7;
    g.add(slot);
  }
  return registerPart("screw", g, [0.60, 0.90, 0.60], "#8794a1");
}

