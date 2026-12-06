/**
 * KIT3D · 教学 3D 组件库（零依赖，随成品内联）
 * ------------------------------------------------------------------
 * 解决的问题：原技能包里"几何库"是十来个定尺寸的 build 函数，
 * 换产品只能改固定常量，于是所有产品都长成方块，装配位置靠手写坐标，
 * 悬空、穿模、比例失调，且没有任何可测量的验收手段。
 *
 * 本库提供四件事：
 *   1. 参数化图元：所有尺寸来自零件数据，而不是写死在函数里；
 *   2. 影棚级观感：程序化环境贴图 + 接触阴影 + 三点光 + 可选泛光；
 *   3. 装配约束：Pivot / Socket / 子系统爆炸轴，位置由关系推导；
 *   4. 可测量指标 metrics()：给"三维质量门禁"提供硬数据（包围盒/接地/悬空/穿模/材质/三角面）。
 *
 * 用法：window.THREE 就绪后 createKit({ canvas }) → kit.add({...}) → kit.fit()
 */

(function (global) {
  'use strict';

  /* ============================ 材质 ============================ */

  function makeTextures(THREE) {
    function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
    function tex(c, repeat) {
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeat || 1, repeat || 1);
      t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace;
      return t;
    }

    const carbon = canvas(128, 128);
    {
      const c = carbon.getContext('2d');
      c.fillStyle = '#15181c'; c.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const on = (x + y) % 2 === 0;
        c.fillStyle = on ? '#272d34' : '#1b2026';
        c.fillRect(x * 16, y * 16, 16, 16);
        c.strokeStyle = 'rgba(255,255,255,.05)'; c.lineWidth = 1;
        for (let k = 0; k < 16; k += 4) {
          c.beginPath();
          if (on) { c.moveTo(x*16, y*16+k); c.lineTo(x*16+16, y*16+k+2); }
          else { c.moveTo(x*16+k, y*16); c.lineTo(x*16+k+2, y*16+16); }
          c.stroke();
        }
      }
    }

    const brushed = canvas(256, 256);
    {
      const c = brushed.getContext('2d');
      c.fillStyle = '#a7b0b8'; c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 2800; i++) {
        const y = Math.random() * 256, a = 0.03 + Math.random() * 0.07;
        c.strokeStyle = Math.random() > 0.5 ? 'rgba(255,255,255,' + a + ')' : 'rgba(0,0,0,' + a + ')';
        c.beginPath(); c.moveTo(Math.random() * 256, y); c.lineTo(Math.random() * 256, y + 0.7); c.stroke();
      }
    }

    const pcbCanvas = canvas(256, 256);
    {
      const c = pcbCanvas.getContext('2d');
      c.fillStyle = '#0d3b2e'; c.fillRect(0, 0, 256, 256);
      c.strokeStyle = 'rgba(150,220,180,.30)'; c.lineWidth = 2;
      for (let i = 0; i < 26; i++) {
        let x = Math.random()*256, y = Math.random()*256;
        c.beginPath(); c.moveTo(x, y);
        for (let k = 0; k < 4; k++) {
          if (Math.random() > 0.5) x += (Math.random()-0.5)*90; else y += (Math.random()-0.5)*90;
          c.lineTo(x, y);
        }
        c.stroke();
      }
      c.fillStyle = 'rgba(220,190,90,.75)';
      for (let i = 0; i < 40; i++) { c.beginPath(); c.arc(Math.random()*256, Math.random()*256, 2.6, 0, 6.283); c.fill(); }
    }

    const noise = canvas(64, 64);
    {
      const c = noise.getContext('2d');
      const img = c.createImageData(64, 64);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = 120 + Math.random() * 60;
        img.data[i] = img.data[i+1] = img.data[i+2] = v; img.data[i+3] = 255;
      }
      c.putImageData(img, 0, 0);
    }

    return { carbon: tex(carbon, 3), brushed: tex(brushed, 2), pcb: tex(pcbCanvas, 1.5), noise: tex(noise, 6) };
  }

  function makeMaterials(THREE) {
    const M = (c, metal, rough, extra) => Object.assign(new THREE.MeshStandardMaterial({
      color: c, metalness: metal, roughness: rough
    }), extra || {});
    const T = (typeof document !== 'undefined') ? makeTextures(THREE) : null;

    return {
      aluminum: M(0xc9ced4, 0.92, 0.28),
      /* 拉丝只给平面/盒体用：回转体（lathe/tube）用会出同心环 */
      brushedPlate: T
        ? new THREE.MeshStandardMaterial({ color: 0xced6dc, metalness: 0.94, roughness: 0.3,
            map: T.brushed, roughnessMap: T.brushed })
        : M(0xc9ced4, 0.92, 0.28),
      steel: M(0x9aa3ab, 0.95, 0.2),
      brushed: M(0xb7bec6, 0.88, 0.42),
      anodized: M(0x2b3038, 0.9, 0.34),
      glossy: new THREE.MeshPhysicalMaterial({ color: 0xf2f4f6, metalness: 0.0, roughness: 0.32,
        clearcoat: 0.9, clearcoatRoughness: 0.18 }),
      gold: M(0xd9b25a, 0.95, 0.24),
      copper: M(0xb87333, 0.9, 0.3),
      carbon: T ? new THREE.MeshStandardMaterial({ color: 0xdfe4e8, map: T.carbon,
        metalness: 0.5, roughness: 0.42 }) : M(0x22262b, 0.35, 0.62),
      plastic: M(0x2f353c, 0.05, 0.55),
      plasticSoft: M(0x3a424b, 0.02, 0.72),
      white: M(0xe9edf0, 0.03, 0.45),
      rubber: T ? new THREE.MeshStandardMaterial({ color: 0x2a3036, map: T.noise,
        metalness: 0.05, roughness: 0.95 }) : M(0x14171a, 0.0, 0.92),
      pcb: T ? new THREE.MeshStandardMaterial({ color: 0xffffff, map: T.pcb,
        metalness: 0.3, roughness: 0.55 }) : M(0x1d6b4a, 0.15, 0.55),
      chip: M(0x15181c, 0.3, 0.45),
      screen: M(0x0b0f14, 0.2, 0.18, { emissive: 0x14324a, emissiveIntensity: 0.9 }),
      ledWarm: new THREE.MeshBasicMaterial({ color: 0xffd9a0 }),
      ledCool: new THREE.MeshBasicMaterial({ color: 0x9fe8ff }),
      glass: new THREE.MeshPhysicalMaterial({
        color: 0xdfe9f2, metalness: 0, roughness: 0.06,
        transparent: true, opacity: 0.32, transmission: 0.6,
        thickness: 0.4, ior: 1.45, side: THREE.DoubleSide
      })
    };
  }

  /* ============================ 图元 ============================ */

  /* ============================================================
     配方：分层产品（所有产品建模都该走这套）
     ============================================================ */
  function makeRecipe(THREE, P, M) {
    /** 分层叠放：body → band → lid，返回 { group, y } 供后续摆件 */
    function layeredBody(opt) {
      const o = Object.assign({
        w: 0.11, d: 0.076, bodyH: 0.017, bandH: 0.006, lidH: 0.008, r: 0.006,
        bandInset: 0.0005, bodyMat: null, bandMat: null, lidMat: null
      }, opt || {});

      const g = new THREE.Group();
      const bodyMat = o.bodyMat || new THREE.MeshPhysicalMaterial({
        color: 0xE7EBEE, metalness: 0.05, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.25 });
      const bandMat = o.bandMat || new THREE.MeshStandardMaterial({
        color: 0x3A3F52, metalness: 0.7, roughness: 0.35 });
      const lidMat = o.lidMat || new THREE.MeshPhysicalMaterial({
        color: 0xF4F6F7, metalness: 0.03, roughness: 0.58, clearcoat: 0.3, clearcoatRoughness: 0.45 });

      const body = new THREE.Mesh(P.roundedBox(o.w, o.bodyH, o.d, o.r, 0.0012), bodyMat);
      body.position.y = o.bodyH / 2;
      body.name = 'body';
      g.add(body);

      const band = new THREE.Mesh(
        P.roundedBox(o.w - o.bandInset * 2, o.bandH, o.d - o.bandInset * 2, 0.002, 0.0004), bandMat);
      band.position.y = o.bodyH + o.bandH / 2;
      band.name = 'band';
      g.add(band);

      const lid = new THREE.Mesh(
        P.roundedBox(o.w + 0.001, o.lidH, o.d + 0.001, o.r + 0.0004, 0.0015), lidMat);
      lid.position.y = o.bodyH + o.bandH + o.lidH / 2;
      lid.name = 'lid';
      g.add(lid);

      return {
        group: g,
        top: o.bodyH + o.bandH + o.lidH,
        body: body, band: band, lid: lid
      };
    }

    /** 凹井（假凹陷：深底 + 侧壁 + 识别环），pos 为 [x,z] */
    function well(opt) {
      const o = Object.assign({ r: 0.0122, depth: 0.0016, ringColor: 0xB08A6A }, opt || {});
      const g = new THREE.Group();
      const bottom = new THREE.Mesh(
        new THREE.CylinderGeometry(o.r * 0.97, o.r * 0.97, 0.0006, 40),
        new THREE.MeshStandardMaterial({ color: 0x39404A, metalness: 0.4, roughness: 0.62 }));
      bottom.position.y = 0.0003;
      g.add(bottom);

      const wall = new THREE.Mesh(
        new THREE.CylinderGeometry(o.r, o.r, o.depth, 40, 1, true),
        new THREE.MeshStandardMaterial({ color: 0xC9D0D6, metalness: 0.3, roughness: 0.5,
          side: THREE.DoubleSide }));
      wall.position.y = o.depth / 2;
      g.add(wall);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(o.r + 0.0004, 0.0006, 8, 40),
        new THREE.MeshStandardMaterial({ color: o.ringColor, metalness: 0.5, roughness: 0.3 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = o.depth;
      g.add(ring);
      return g;
    }

    /** 面板缝：贴在顶面打破大白面 */
    function panelSeam(opt) {
      const o = Object.assign({ w: 0.086, d: 0.0006, color: 0xB9C1C8 }, opt || {});
      const mat = new THREE.MeshStandardMaterial({ color: o.color, metalness: 0.5, roughness: 0.5 });
      const g = new THREE.Group();
      [-1, 1].forEach(function (s) {
        const l = new THREE.Mesh(new THREE.BoxGeometry(o.w, 0.0004, o.d), mat);
        l.position.set(0, 0.0002, s * (o.at || 0.03));
        g.add(l);
      });
      return g;
    }

    /** 脚垫：让产品"坐"在台面上 */
    function footPads(opt) {
      const o = Object.assign({ dx: 0.045, dz: 0.028, r: 0.005, h: 0.0018 }, opt || {});
      const g = new THREE.Group();
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) {
        const f = new THREE.Mesh(new THREE.CylinderGeometry(o.r, o.r * 1.08, o.h, 20), M.rubber);
        f.position.set(p[0] * o.dx, -o.h / 2 + 0.0002, p[1] * o.dz);
        g.add(f);
      });
      return g;
    }

    /** LED 点：微凸 0.4mm，配自发光 */
    function ledDot(opt) {
      const o = Object.assign({ r: 0.0024, color: 0xFFB86B, h: 0.0018 }, opt || {});
      const m = new THREE.Mesh(new THREE.CylinderGeometry(o.r, o.r, o.h, 20),
        new THREE.MeshBasicMaterial({ color: o.color }));
      m.position.y = o.h / 2;
      return m;
    }

    return {
      layeredBody: layeredBody,
      well: well,
      panelSeam: panelSeam,
      footPads: footPads,
      ledDot: ledDot
    };
  }

  function makePrimitives(THREE) {
    /** 圆角矩形轮廓（用于挤出） */
    function roundedRect(w, h, r) {
      const shape = new THREE.Shape();
      const x = -w / 2;
      const y = -h / 2;
      r = Math.max(0.0001, Math.min(r, w / 2, h / 2));
      shape.moveTo(x + r, y);
      shape.lineTo(x + w - r, y);
      shape.quadraticCurveTo(x + w, y, x + w, y + r);
      shape.lineTo(x + w, y + h - r);
      shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      shape.lineTo(x + r, y + h);
      shape.quadraticCurveTo(x, y + h, x, y + h - r);
      shape.lineTo(x, y + r);
      shape.quadraticCurveTo(x, y, x + r, y);
      return shape;
    }

    /** 圆角盒：w×h×d，圆角 r，沿 z 挤出后居中（带倒角，接近真实注塑件） */
    function roundedBox(w, h, d, r, bevel) {
      const shape = roundedRect(w, h, r === undefined ? Math.min(w, h) * 0.12 : r);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: Math.max(0.0001, d - (bevel || 0) * 2),
        bevelEnabled: (bevel || 0) > 0,
        bevelSize: bevel || 0,
        bevelThickness: bevel || 0,
        bevelSegments: 2,
        curveSegments: 10
      });
      geo.center();
      return geo;
    }

    /** 板件带孔（镜片孔、散热孔） */
    function plateWithHoles(w, h, depth, holes) {
      const shape = roundedRect(w, h, Math.min(w, h) * 0.08);
      (holes || []).forEach(function (hole) {
        const path = new THREE.Path();
        if (hole.r) {
          path.absarc(hole.x, hole.y, hole.r, 0, Math.PI * 2, true);
        } else {
          const rr = roundedRect(hole.w, hole.h, hole.radius || 0.5);
          const pts = rr.getPoints(24);
          pts.forEach(function (p, i) {
            const px = p.x + hole.x;
            const py = p.y + hole.y;
            if (i === 0) path.moveTo(px, py); else path.lineTo(px, py);
          });
        }
        shape.holes.push(path);
      });
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: depth, bevelEnabled: true, bevelSize: depth * 0.12,
        bevelThickness: depth * 0.12, bevelSegments: 2, curveSegments: 12
      });
      geo.center();
      return geo;
    }

    /** 回转体：profile 为 [[r,y],...] */
    function lathe(profile, segments) {
      const pts = profile.map(function (p) { return new THREE.Vector2(p[0], p[1]); });
      const geo = new THREE.LatheGeometry(pts, segments || 48);
      return geo;
    }

    /** 沿曲线管道（灯杆、线缆、机臂） */
    function tubeAlong(points, radius, tubular) {
      const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.35);
      return new THREE.TubeGeometry(curve, tubular || 64, radius, 12, false);
    }

    /** 圆环（护罩、表圈） */
    function ring(rInner, rOuter, h) {
      const shape = new THREE.Shape();
      shape.absarc(0, 0, rOuter, 0, Math.PI * 2, false);
      const hole = new THREE.Path();
      hole.absarc(0, 0, rInner, 0, Math.PI * 2, true);
      shape.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: h, bevelEnabled: true, bevelSize: h * 0.25,
        bevelThickness: h * 0.25, bevelSegments: 2, curveSegments: 48
      });
      geo.center();
      geo.rotateX(-Math.PI / 2);
      return geo;
    }

    /** 桨叶：沿展向扭转 + 弦长渐变 */
    function blade(len, chord, thick, twist) {
      const shape = new THREE.Shape();
      const n = 10;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const x = t * len;
        const c = chord * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 1.15)));
        const y = c / 2;
        if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
      }
      for (let i = n; i >= 0; i--) {
        const t = i / n;
        const x = t * len;
        const c = chord * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 1.15)));
        shape.lineTo(x, -c / 2);
      }
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: thick, bevelEnabled: false, curveSegments: 6
      });
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const t = Math.min(1, Math.max(0, x / len));
        const a = t * (twist || 0.5);
        pos.setY(i, pos.getY(i) * Math.cos(a) - z * Math.sin(a));
        pos.setZ(i, pos.getY(i) * Math.sin(a) + z * Math.cos(a));
      }
      geo.computeVertexNormals();
      return geo;
    }

    return {
      roundedRect: roundedRect,
      roundedBox: roundedBox,
      plateWithHoles: plateWithHoles,
      lathe: lathe,
      tubeAlong: tubeAlong,
      ring: ring,
      blade: blade
    };
  }

  /* ============================ 影棚 ============================ */

  function buildEnvironment(THREE, renderer, scene, opts) {
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(opts.envBackground || 0x0a0d10);
    const plane = new THREE.PlaneGeometry(1, 1);
    const panels = [];

    function panel(hex, intensity, pw, ph, pos, rx, ry) {
      const mesh = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({
        color: new THREE.Color(hex).multiplyScalar(intensity),
        side: THREE.DoubleSide, toneMapped: false
      }));
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.rotation.set(rx, ry, 0);
      mesh.scale.set(pw, ph, 1);
      envScene.add(mesh);
      panels.push(mesh);
    }

    panel(0xffffff, 3.0, 9, 9, [0, 7, 0], Math.PI / 2, 0);
    panel(0xdceaf5, 1.5, 5, 6, [-7, 2.6, 4], 0, Math.PI / 2);
    panel(0xffffff, 1.1, 4, 4, [6.4, 1.8, 2.4], 0, -Math.PI / 2);
    panel(0xf0c795, 0.8, 3.4, 4.6, [-1, 3.4, -7], 0, 0);
    panel(0x9fc4da, 0.35, 3, 4, [4, 2, -6], 0, 0);
    panel(0xffffff, 0.14, 10, 10, [0, -5, 0], -Math.PI / 2, 0);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(envScene, 0.04).texture;
    pmrem.dispose();
    panels.forEach(function (p) { p.material.dispose(); });
    plane.dispose();
  }

  function buildLights(THREE, scene, opts) {
    const hemi = new THREE.HemisphereLight(0xdfeaf2, 0x14181c, opts.hemi || 0.55);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff4e6, opts.key || 2.4);
    key.position.set(5.2, 8.0, 5.8);
    if (opts.shadows) {
      key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048);
      key.shadow.camera.near = 0.5;
      key.shadow.camera.far = 30;
      key.shadow.camera.left = -6;
      key.shadow.camera.right = 6;
      key.shadow.camera.top = 6;
      key.shadow.camera.bottom = -6;
      key.shadow.bias = -0.0006;
    }
    scene.add(key);

    const fill = new THREE.DirectionalLight(0xa9c6d8, opts.fill || 0.7);
    fill.position.set(-6.8, 2.8, 2.6);
    scene.add(fill);

    const rim = new THREE.DirectionalLight(0xe8c9a0, opts.rim || 1.15);
    rim.position.set(-3.2, 4.0, -6.6);
    scene.add(rim);

    return { key: key, fill: fill, rim: rim, hemi: hemi };
  }

  /** 接触阴影：程序化径向渐变贴图，比 shadow map 更稳（无漏光、无锯齿） */
  function buildContactShadow(THREE, scene, radius) {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.62)');
    g.addColorStop(0.45, 'rgba(0,0,0,0.32)');
    g.addColorStop(0.75, 'rgba(0,0,0,0.10)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(radius * 2.6, radius * 2.6),
      new THREE.MeshBasicMaterial({
        map: tex, transparent: true, opacity: 0.95,
        depthWrite: false, toneMapped: false
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.001;
    mesh.renderOrder = -1;
    scene.add(mesh);
    return mesh;
  }

  /* ============================ 主入口 ============================ */

  function createKit(config) {
    const THREE = config.THREE || global.THREE;
    if (!THREE) throw new Error('KIT3D: 需要先加载 three.js 并挂到 window.THREE');

    const canvas = config.canvas;
    const opts = config.options || {};
    const stage = canvas.parentElement;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: canvas, antialias: true, alpha: true, powerPreference: 'high-performance'
      });
    } catch (e) {
      renderer = null;
      // WebGL 不可用：抛出带说明的错误，调用方应显示降级提示而不是白屏
      const err = new Error('KIT3D: 当前环境不支持 WebGL');
      err.code = 'WEBGL_UNAVAILABLE';
      throw err;
    }
    if (!renderer) throw new Error('KIT3D: WebGL 初始化失败');
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2.0));
    renderer.setSize(stage.clientWidth, stage.clientHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = opts.exposure || 1.05;
    renderer.shadowMap.enabled = !!opts.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;

    // WebGL 上下文丢失 / 恢复：丢了阻止默认销毁，恢复后重建渲染状态
    let glLost = false;
    let onContextLost = null, onContextRestored = null;
    function onLost(e) { e.preventDefault(); glLost = true; if (onContextLost) onContextLost(); }
    function onRestored() { glLost = false; if (onContextRestored) onContextRestored(); }
    canvas.addEventListener('webglcontextlost', onLost, false);
    canvas.addEventListener('webglcontextrestored', onRestored, false);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(opts.fog || 0x0a0d10, 14, 34);

    const camera = new THREE.PerspectiveCamera(38, stage.clientWidth / stage.clientHeight, 0.05, 120);
    camera.position.set(4, 3, 5);

    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = false;      // 平移最容易让模型'转没了'
    controls.dampingFactor = 0.08;
    controls.rotateSpeed = 0.75;
    controls.dampingFactor = 0.075;
    controls.enablePan = false;
    controls.minPolarAngle = 0.18;
    controls.maxPolarAngle = Math.PI * 0.495;

    buildEnvironment(THREE, renderer, scene, opts);
    const lights = buildLights(THREE, scene, opts);

    const MATS = makeMaterials(THREE);
    const P = makePrimitives(THREE);

    const root = new THREE.Group();
    scene.add(root);

    const parts = [];
    const byId = new Map();
    const pickables = [];
    let contactShadow = null;

    /* ---------- 零件注册 ---------- */
    function add(spec) {
      const obj = spec.object;
      if (!obj) throw new Error('KIT3D.add: 缺少 object');
      const group = spec.group || 'default';

      // 记录装配基准位姿：爆炸/复位都从这里推导，不手写绝对坐标
      obj.position.copy(spec.position || new THREE.Vector3());
      obj.rotation.copy(spec.rotation || new THREE.Euler());
      obj.scale.copy(spec.scale || new THREE.Vector3(1, 1, 1));

      const holder = new THREE.Group();
      holder.name = spec.id;
      holder.position.copy(obj.position);
      holder.rotation.copy(obj.rotation);
      obj.position.set(0, 0, 0);
      obj.rotation.set(0, 0, 0);
      holder.add(obj);
      root.add(holder);

      const entry = {
        id: spec.id,
        name: spec.name || spec.id,
        group: group,
        holder: holder,
        object: obj,
        base: holder.position.clone(),
        pivot: spec.pivot || null,
        socket: spec.socket || null,
        meta: spec.meta || {},
        anim: spec.anim || null
      };
      parts.push(entry);
      byId.set(spec.id, entry);

      obj.traverse(function (o) {
        if (o.isMesh) {
          o.userData.partId = spec.id;
          o.userData.group = group;
          o.castShadow = !!opts.shadows;
          o.receiveShadow = !!opts.shadows;
          pickables.push(o);
        }
      });
      return entry;
    }

    /* ---------- 自动取景 ---------- */
    /* 展台：网格 + 双环（写实模式压场） */
    let stageGroup = null;
    function addStage(config) {
      const cfg = config || {};
      const C = cfg.color === undefined ? 0x7fb4d0 : cfg.color;
      if (stageGroup) { scene.remove(stageGroup); stageGroup = null; }
      const box = bounds();
      const size = box.isEmpty() ? new THREE.Vector3(2, 2, 2) : box.getSize(new THREE.Vector3());
      const R = Math.max(size.x, size.z || 0.001) * 2.6;
      const y0 = box.isEmpty() ? 0 : box.min.y;

      const g = new THREE.Group();
      const grid = new THREE.GridHelper(R * 2.4, 26, C, C);
      grid.material.transparent = true;
      grid.material.opacity = cfg.gridOpacity === undefined ? 0.10 : cfg.gridOpacity;
      grid.material.depthWrite = false;
      grid.position.y = y0 - 0.0015;
      g.add(grid);

      [1.55, 2.05].forEach(function (k, i) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(R * k, R * k + R * 0.008, 128),
          new THREE.MeshBasicMaterial({ color: C, transparent: true, opacity: i ? 0.16 : 0.28,
            side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = y0 + 0.0012;
        g.add(ring);
      });
      stageGroup = g;
      scene.add(g);
      return g;
    }

    function bounds() {
      const box = new THREE.Box3();
      let first = true;
      root.traverse(function (o) {
        if (!o.isMesh || !o.geometry) return;
        const b = new THREE.Box3().setFromObject(o);
        if (b.isEmpty()) return;
        if (first) { box.copy(b); first = false; } else box.union(b);
      });
      return box;
    }

    function fit(offsetY) {
      const box = bounds();
      if (box.isEmpty()) return;
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      center.y += (offsetY === undefined ? 0 : offsetY);

      const radius = Math.max(size.x, size.y, size.z) * 0.5;
      const vFov = camera.fov * Math.PI / 180;
      const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
      let dist = Math.max(radius / Math.tan(vFov / 2), radius / Math.tan(hFov / 2)) * 1.28;

      const dir = new THREE.Vector3(0.82, 0.62, 1).normalize();
      camera.position.copy(center).add(dir.clone().multiplyScalar(dist));
      camera.updateMatrixWorld();

      // 透视下近角会被放大，用迭代把"出画"退到安全
      const probe = new THREE.Vector3();
      for (let iter = 0; iter < 8; iter++) {
        let over = false;
        for (let i = 0; i < 8; i++) {
          probe.set(
            i & 1 ? box.max.x : box.min.x,
            i & 2 ? box.max.y : box.min.y,
            i & 4 ? box.max.z : box.min.z
          ).project(camera);
          if (Math.abs(probe.x) > 0.92 || Math.abs(probe.y) > 0.92) { over = true; break; }
        }
        if (!over) break;
        dist *= 1.07;
        camera.position.copy(center).add(dir.clone().multiplyScalar(dist));
        camera.updateMatrixWorld();
      }
      camera.near = Math.max(0.02, dist * 0.02);
      camera.far = dist * 12;
      camera.updateProjectionMatrix();
      controls.target.copy(center);
      controls.minDistance = radius * 1.4;
      controls.maxDistance = radius * 8;
      controls.update();

      if (contactShadow) scene.remove(contactShadow);
      contactShadow = buildContactShadow(THREE, scene, Math.max(size.x, size.z) * 0.62);
      contactShadow.position.y = box.min.y - 0.002;

      return { box: box, size: size, center: center, distance: dist };
    }

    /* ---------- 子系统爆炸（由 group 推导方向，不写死坐标） ---------- */
    const GROUP_AXIS = {
      structure: [0, 0, 0], housing: [0, 0.15, 0], power: [0, -0.55, 0.1],
      control: [0, 0.9, 0.25], drive: [0, 1.35, -0.2], optic: [0, 0.55, 0.9],
      sensor: [-0.9, 0.4, 0], ui: [0.9, 0.35, 0], misc: [0, 0.2, -0.9]
    };

    let exploded = false;
    let director = null;

    /* 取景保险：投影包围盒 8 角，迭代到"占屏目标比例且居中"
       任何尺寸的模型都不会被裁切，也不会只看到一半。 */
    function fitSafe(fill) {
      const box = bounds();
      if (box.isEmpty()) return null;
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());

      const corners = [];
      for (let i = 0; i < 8; i++) {
        corners.push(new THREE.Vector3(
          i & 1 ? box.max.x : box.min.x,
          i & 2 ? box.max.y : box.min.y,
          i & 4 ? box.max.z : box.min.z
        ));
      }

      const want = fill || 0.62;
      const dir = camera.position.clone().sub(controls.target);
      if (dir.lengthSq() < 1e-6) dir.set(0.82, 0.62, 1);
      dir.normalize();

      let dist = Math.max(size.x, size.y, size.z) * 2.2 + 0.5;
      for (let it = 0; it < 8; it++) {
        camera.position.copy(center).add(dir.clone().multiplyScalar(dist));
        camera.lookAt(center);
        camera.updateMatrixWorld();
        let loX = 9, hiX = -9, loY = 9, hiY = -9;
        corners.forEach(function (c) {
          const v = c.clone().project(camera);
          loX = Math.min(loX, v.x); hiX = Math.max(hiX, v.x);
          loY = Math.min(loY, v.y); hiY = Math.max(hiY, v.y);
        });
        // 同时约束宽(x)和高(y)，取"两个方向都比 want 小"的最小距离（contain，防宽扁/瘦高溢出）
        const spanX = (hiX - loX) / 2;
        const spanY = (hiY - loY) / 2;
        const worst = Math.max(spanX, spanY);
        if (Math.abs(worst - want) < 0.015) break;
        dist *= worst / want;
      }

      camera.position.copy(center).add(dir.clone().multiplyScalar(dist));
      camera.lookAt(center);
      camera.updateMatrixWorld();

      // 居中：X/Y 两个方向都要居中（只居中 Y 会让扁产品偏左）
      let loX = 9, hiX = -9, loY = 9, hiY = -9;
      corners.forEach(function (c) {
        const v = c.clone().project(camera);
        loX = Math.min(loX, v.x); hiX = Math.max(hiX, v.x);
        loY = Math.min(loY, v.y); hiY = Math.max(hiY, v.y);
      });
      const midX = (loX + hiX) / 2;
      const midY = (loY + hiY) / 2;
      const h = renderer.domElement.clientHeight || stage.clientHeight || 800;
      const w = renderer.domElement.clientWidth || stage.clientWidth || 1200;
      camera.setViewOffset(w, h, Math.round(midX * w * 0.5), Math.round(midY * h * 0.5), w, h);
      camera.updateProjectionMatrix();

      controls.target.copy(center);
      const radius = Math.max(size.x, size.y, size.z) * 0.5;
      controls.minDistance = radius * 1.7;     // 不许钻进模型里
      controls.maxDistance = radius * 9;
      controls.enablePan = false;              // 平移会让模型"跑没了"
      controls.update();
      return { dist: dist, center: center, size: size };
    }

    function explode(on, progress) {
      exploded = !!on;
      const k = Math.max(0, Math.min(1, progress === undefined ? 1 : progress));
      const box = bounds();
      const size = box.getSize(new THREE.Vector3());
      const scale = Math.max(size.x, size.y, size.z) * 0.55 * k;
      parts.forEach(function (p) {
        const axis = GROUP_AXIS[p.group] || [0, 0.4, 0];
        p.target = p.base.clone().add(
          new THREE.Vector3(axis[0], axis[1], axis[2]).multiplyScalar(scale)
        );
        p.explodeK = k;
      });
      if (!exploded) fit();
    }

    /* ---------- 指标：给质量门禁用 ---------- */
    function metrics() {
      const box = bounds();
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z) || 1;

      const boxes = parts.map(function (p) {
        return {
          id: p.id, group: p.group, internal: !!p.meta.internal,
          box: new THREE.Box3().setFromObject(p.holder)
        };
      });

      // 两两最小间距（负值 = 穿插）
      let minGap = Infinity;
      let overlaps = 0;
      const suspended = [];
      for (let i = 0; i < boxes.length; i++) {
        if (boxes[i].internal) continue;
        let nearest = Infinity;
        for (let j = 0; j < boxes.length; j++) {
          if (i === j) continue;
          const a0 = boxes[i].box;
          const b0 = boxes[j].box;
          const dx0 = Math.max(a0.min.x - b0.max.x, b0.min.x - a0.max.x, 0);
          const dy0 = Math.max(a0.min.y - b0.max.y, b0.min.y - a0.max.y, 0);
          const dz0 = Math.max(a0.min.z - b0.max.z, b0.min.z - a0.max.z, 0);
          nearest = Math.min(nearest, Math.hypot(dx0, dy0, dz0));
        }
        if (nearest > maxDim * 0.03) suspended.push(boxes[i].id);
      }
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          if (boxes[i].internal || boxes[j].internal) continue;
          const a = boxes[i].box;
          const b = boxes[j].box;
          const dx = Math.max(a.min.x - b.max.x, b.min.x - a.max.x, 0);
          const dy = Math.max(a.min.y - b.max.y, b.min.y - a.max.y, 0);
          const dz = Math.max(a.min.z - b.max.z, b.min.z - a.max.z, 0);
          const gap = Math.hypot(dx, dy, dz);
          if (gap < minGap) minGap = gap;
          if (a.intersectsBox(b)) {
            const inter = a.clone().intersect(b);
            const s = inter.getSize(new THREE.Vector3());
            const vol = s.x * s.y * s.z;
            const minVol = Math.min(
              (a.max.x - a.min.x) * (a.max.y - a.min.y) * (a.max.z - a.min.z),
              (b.max.x - b.min.x) * (b.max.y - b.min.y) * (b.max.z - b.min.z)
            );
            if (minVol > 0 && vol / minVol > 0.35) overlaps++;
          }
        }
      }

      const mats = new Set();
      let tris = 0;
      const groups = new Set();
      root.traverse(function (o) {
        if (!o.isMesh || o.userData.isOutline) return;
        const m = Array.isArray(o.material) ? o.material : [o.material];
        m.forEach(function (mm) { if (mm) mats.add(mm.uuid); });
        if (o.geometry && o.geometry.index) tris += o.geometry.index.count / 3;
        else if (o.geometry && o.geometry.attributes.position) tris += o.geometry.attributes.position.count / 3;
      });
      parts.forEach(function (p) { groups.add(p.group); });

      return {
        partCount: parts.length,
        triangleCount: Math.round(tris),
        materialCount: mats.size,
        groupCount: groups.size,
        size: { x: +size.x.toFixed(3), y: +size.y.toFixed(3), z: +size.z.toFixed(3) },
        centerOffset: +Math.hypot(center.x, center.z).toFixed(3),
        groundGap: +box.min.y.toFixed(3),
        minPartGap: +minGap.toFixed(3),
        overlapPairs: overlaps,
        suspendedParts: suspended,
        cameraDistance: +camera.position.distanceTo(controls.target).toFixed(2),
        exploded: exploded,
        fps: fps
      };
    }

    /* ---------- 门禁报告：给 render-check 用 ---------- */
    function report() {
      const m = metrics();
      const box = bounds();
      const maxDim = Math.max(m.size.x, m.size.y, m.size.z) || 1;

      // 投影覆盖率：模型包围盒 8 角投到 NDC，看它占视口的比例、有没有出画
      const v = new THREE.Vector3();
      let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, behind = 0;
      for (let i = 0; i < 8; i++) {
        v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
        v.project(camera);
        if (v.z > 1) behind++;
        minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
        minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
      }
      const cover = Math.max(maxX - minX, maxY - minY) / 2;   // NDC 跨度 2 = 满屏
      const overflow = (maxX > 1.02 || minX < -1.02 || maxY > 1.02 || minY < -1.02);

      const gates = [
        { id: 'ground', label: '接地不穿地', pass: Math.abs(m.groundGap) <= maxDim * 0.02,
          value: 'groundGap=' + m.groundGap },
        { id: 'suspended', label: '无悬空零件', pass: m.suspendedParts.length === 0,
          value: m.suspendedParts.length ? '悬空: ' + m.suspendedParts.join(',') : 'ok' },
        { id: 'frame', label: '取景占比 45%–92%', pass: cover >= 0.45 && cover <= 0.92 && !overflow,
          value: 'cover=' + (cover * 100).toFixed(0) + '%' + (overflow ? ' 出画' : '') },
        { id: 'camera', label: '无零件被裁', pass: !overflow, value: overflow ? '有裁剪' : 'ok' },
        { id: 'material', label: '材质 ≥ 6 类', pass: m.materialCount >= 6, value: String(m.materialCount) },
        { id: 'group', label: '子系统 ≥ 3 组', pass: m.groupCount >= 3, value: String(m.groupCount) },
        { id: 'parts', label: '零件 ≥ 5 个', pass: m.partCount >= 5, value: String(m.partCount) },
        { id: 'tris', label: '三角面 ≤ 12 万', pass: m.triangleCount <= 120000, value: String(m.triangleCount) }
      ];

      return {
        metrics: m,
        framing: { cover: +(cover * 100).toFixed(1), overflow: overflow },
        gates: gates,
        passed: gates.filter(function (g) { return g.pass; }).length,
        total: gates.length,
        verdict: gates.every(function (g) { return g.pass; }) ? 'PASS' : 'FAIL'
      };
    }

    /* ---------- 聚焦高亮：该亮的亮，其余压暗（讲原理时用） ---------- */
    const dimCache = new WeakMap();

    function darkClone(mat) {
      let rec = dimCache.get(mat);
      if (rec) return rec;
      const clone = mat.clone();
      if (clone.color) clone.color.multiplyScalar(0.26);
      if (clone.emissive) clone.emissive.multiplyScalar(0.3);
      dimCache.set(mat, clone);
      return clone;
    }

    function highlight(ids) {
      const set = new Set(ids || []);
      const on = set.size > 0;
      root.traverse(function (o) {
        if (!o.isMesh || o.userData.isOutline) return;
        if (!o.userData.baseMaterial) o.userData.baseMaterial = o.material;
        const isOn = !on || set.has(o.userData.partId);
        o.material = isOn ? o.userData.baseMaterial : darkClone(o.userData.baseMaterial);
      });
    }

    /* ---------- 数据流：两点之间一条发光曲线 + 流动光点 ---------- */
    const flows = [];

    const ACCENT_HEX = 0x7fe6ff;

    /** 发光点贴图（径向渐变，程序生成，不依赖外部图片） */
    let _glowTex = null;
    function glowTexture() {
      if (_glowTex) return _glowTex;
      const size = 64;
      const cv = document.createElement('canvas');
      cv.width = cv.height = size;
      const ctx = cv.getContext('2d');
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      _glowTex = new THREE.CanvasTexture(cv);
      _glowTex.colorSpace = THREE.SRGBColorSpace;
      return _glowTex;
    }

    function clearFlows() {
      flows.forEach(function (f) {
        scene.remove(f.line);
        scene.remove(f.dot);
        if (f.line.geometry) f.line.geometry.dispose();
      });
      flows.length = 0;
    }

    function flow(fromId, toId, opts) {
      const a = byId.get(fromId);
      const b = byId.get(toId);
      if (!a || !b) return null;
      const cfg = opts || {};

      const pa = new THREE.Box3().setFromObject(a.holder).getCenter(new THREE.Vector3());
      const pb = new THREE.Box3().setFromObject(b.holder).getCenter(new THREE.Vector3());
      const span = pa.distanceTo(pb);
      const mid = pa.clone().add(pb).multiplyScalar(0.5);
      // 拱高随两点距离自适应（小产品不要抬太高，否则弧线飞出机体）
      mid.y += Math.max(0.004, span * (cfg.arc === undefined ? 0.28 : cfg.arc));

      const curve = new THREE.QuadraticBezierCurve3(pa, mid, pb);
      const color = cfg.color === undefined ? ACCENT_HEX : cfg.color;

      // 轨迹用细管道画（Line 在 WebGL 里恒为 1px，小尺度下几乎看不见）
      const tubeR = cfg.tubeR === undefined ? Math.max(0.0011, span * 0.020) : cfg.tubeR;
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 48, tubeR, 6, false),
        new THREE.MeshBasicMaterial({
          color: color, transparent: true,
          opacity: cfg.opacity === undefined ? 0.5 : cfg.opacity,
          depthWrite: false, depthTest: false, toneMapped: false
        })
      );
      tube.renderOrder = 999;            // 画在透明外壳之上，否则被半透明壳挡住
      const line = tube;   // 兼容旧字段名
      scene.add(line);

      // 光点：用普通混合的小球，加色混合在浅背景上会糊成一片白
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(1, 12, 10),
        new THREE.MeshBasicMaterial({ color: color, toneMapped: false,
          depthWrite: false, depthTest: false })
      );
      dot.renderOrder = 1000;            // 与轨迹一起画在最上层
      const scale = cfg.dotSize === undefined ? Math.max(0.02, span * 0.28) : cfg.dotSize;
      dot.scale.set(scale, scale, scale);   // 三轴同缩放（球体，z 轴不能留 1）
      scene.add(dot);

      const entry = { line: line, dot: dot, curve: curve, t: 0, speed: cfg.speed || 0.45, label: cfg.label || '' };
      flows.push(entry);
      return entry;
    }

    /* ---------- 风格皮肤：写实 / 动画（同一套几何，不重做模型） ---------- */
    const styleCache = new WeakMap();
    let currentStyle = 'real';

    // 三阶硬渐变（亮 120 / 中 175 / 暗 230）：日漫 cel 分级，明暗分界清楚
    const gradientMap = (function () {
      const data = new Uint8Array([120, 175, 230]);
      const tex = new THREE.DataTexture(data, 3, 1, THREE.RedFormat);
      tex.minFilter = THREE.NearestFilter;
      tex.magFilter = THREE.NearestFilter;
      tex.needsUpdate = true;
      return tex;
    })();

    const outlineMaterial = new THREE.MeshBasicMaterial({
      color: 0x5b5348, side: THREE.BackSide, toneMapped: false   // 暖深灰，不抢戏
    });

    // 绘制风调色：保留原材质色相，提高饱和度 + 微调亮度（日漫 cel 色，不丢本色）
    function saturated(color, group) {
      const c = new THREE.Color(color);
      const hsl = { h: 0, s: 0, l: 0 };
      c.getHSL(hsl);
      // 拉高饱和度到 0.55~0.8，亮度压在 0.82 以下，避免泛白灰
      const s = Math.min(0.82, Math.max(0.55, hsl.s * 1.6));
      const l = Math.min(0.80, hsl.l * 1.05);
      return new THREE.Color().setHSL(hsl.h, s, l);
    }

    function toonify(source, group) {
      const list = Array.isArray(source) ? source : [source];
      return list.map(function (m) {
        // 自发光件（LED、屏幕）保持原样，否则会失去"亮"的感觉
        if (m.isMeshBasicMaterial) return m;
        const toon = new THREE.MeshToonMaterial({
          color: saturated(m.color, group),
          gradientMap: gradientMap
        });
        if (m.transparent) { toon.transparent = true; toon.opacity = m.opacity; }
        return toon;
      });
    }

    function addOutline(mesh) {
      if (mesh.userData.outline || !mesh.geometry) return;
      const out = new THREE.Mesh(mesh.geometry, outlineMaterial);
      out.position.copy(mesh.position);
      out.rotation.copy(mesh.rotation);
      out.scale.copy(mesh.scale).multiplyScalar(1.015);   // 1.5% 细描边：只要轮廓，不要漫画线
      out.userData.isOutline = true;
      out.renderOrder = -2;
      if (mesh.parent) mesh.parent.add(out);
      mesh.userData.outline = out;
    }

    /* ---------- 风格：写实 / 绘本 / SAO 科技 ---------- */
    let saoExtras = null;

    function buildSaoExtras() {
      const g = new THREE.Group();
      g.name = 'sao-extras';

      // 全息地网
      const grid = new THREE.GridHelper(24, 48, 0x1f6f92, 0x0e3a4f);
      grid.material.transparent = true;
      grid.material.opacity = 0.55;
      grid.material.depthWrite = false;
      grid.position.y = -0.002;
      g.add(grid);

      // 扫描环
      const ringGeo = new THREE.RingGeometry(0.9, 0.94, 96);
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
        color: 0x49d8ff, transparent: true, opacity: 0.55,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
      }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.01;
      g.add(ring);
      g.userData.ring = ring;

      // 环绕数据环（两圈不同速度）
      [1.9, 2.5].forEach((r, i) => {
        const loop = new THREE.Mesh(
          new THREE.TorusGeometry(r, 0.004, 6, 128),
          new THREE.MeshBasicMaterial({ color: 0x2fb8e0, transparent: true, opacity: 0.35,
            blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
        );
        loop.rotation.x = Math.PI / 2 + (i ? 0.16 : -0.1);
        loop.userData.spin = i ? -0.25 : 0.18;
        g.add(loop);
      });

      return g;
    }

    function setStyle(style) {
      const next = style === 'picture' ? 'picture' : (style === 'sao' ? 'sao' : 'real');
      currentStyle = next;

      root.traverse(function (o) {
        if (!o.isMesh || o.userData.isOutline || o.userData.isSaoWire) return;

        let rec = styleCache.get(o);
        if (!rec) { rec = { real: o.material }; styleCache.set(o, rec); }

        if (next === 'picture') {
          if (!rec.anime) rec.anime = o.material && o.material.isMeshToonMaterial
            ? o.material
            : (Array.isArray(rec.real) ? toonify(rec.real, o.userData.group) : toonify(rec.real, o.userData.group)[0]);
          o.material = rec.anime;
          addOutline(o);
          if (o.userData.outline) o.userData.outline.visible = true;
        } else if (next === 'sao') {
          if (!rec.sao) {
            rec.sao = new THREE.MeshStandardMaterial({
              color: 0x0c2233, emissive: 0x0a3550, emissiveIntensity: 0.85,
              metalness: 0.55, roughness: 0.35
            });
          }
          o.material = rec.sao;
          if (o.userData.outline) o.userData.outline.visible = false;
          if (!o.userData.saoWire && o.geometry) {
            const wire = new THREE.Mesh(o.geometry, new THREE.MeshBasicMaterial({
              color: 0x4fd8ff, wireframe: true, transparent: true, opacity: 0.22,
              blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
            }));
            wire.scale.setScalar(1.002);
            wire.userData.isSaoWire = true;
            o.add(wire);
            o.userData.saoWire = wire;
          }
          if (o.userData.saoWire) o.userData.saoWire.visible = true;
        } else {
          o.material = rec.real;
          if (o.userData.outline) o.userData.outline.visible = false;
          if (o.userData.saoWire) o.userData.saoWire.visible = false;
        }
      });

      if (saoExtras) { scene.remove(saoExtras); saoExtras = null; }

      if (next === 'sao') {
        scene.background = new THREE.Color(0x04070f);
        scene.fog = new THREE.Fog(0x04070f, 12, 34);
        lights.key.color.set(0xbfe9ff); lights.key.intensity = 1.1;
        lights.fill.color.set(0x1f5f88); lights.fill.intensity = 0.9;
        lights.rim.color.set(0x49d8ff); lights.rim.intensity = 1.6;
        lights.hemi.color.set(0x123246); lights.hemi.groundColor.set(0x03060b);
        lights.hemi.intensity = 0.5;
        renderer.toneMappingExposure = 1.1;
        saoExtras = buildSaoExtras();
        scene.add(saoExtras);
      } else if (next === 'picture') {
        // 绘本：背景交给页面用 CSS 画天空/云/草坡（比 3D 天空盒更像插画）
        scene.background = null;
        renderer.setClearAlpha(0);
        scene.fog = new THREE.Fog(0xd8ecf4, 16, 46);
        lights.key.color.set(0xfff2cf); lights.key.intensity = 2.1;
        lights.fill.color.set(0xcfe8ff); lights.fill.intensity = 0.85;
        lights.rim.color.set(0xffd9a0); lights.rim.intensity = 0.95;
        lights.hemi.color.set(0xcfe8ff); lights.hemi.groundColor.set(0x9dc08b);
        lights.hemi.intensity = 0.75;
        renderer.toneMappingExposure = 1.06;
      } else {
        renderer.setClearAlpha(1);
        scene.background = null;
        scene.fog = new THREE.Fog(opts.fog || 0x0a0d10, 14, 34);
        // 写实：压环境光（消"糊"）、强 key + 高 rim（出棱角）
        lights.key.intensity = opts.key || 3.0;
        lights.fill.intensity = opts.fill || 0.55;
        lights.rim.intensity = opts.rim || 1.6;
        lights.hemi.intensity = opts.hemi || 0.35;
        lights.key.color.set(0xfff6ec);
        lights.fill.color.set(0xa9c4d6);
        lights.rim.color.set(0xf0d3a8);
        lights.hemi.color.set(0xdce9f0);
        lights.hemi.groundColor.set(0x14171a);
        renderer.toneMappingExposure = opts.exposure || 1.12;
      }

      if (global.document && global.document.body) {
        global.document.body.classList.toggle('anime-mode', next === 'picture');
        global.document.body.classList.toggle('sao-mode', next === 'sao');
      }
      return currentStyle;
    }

    /* ---------- 装配动画：零件从外面飞入、咔哒合体 ---------- */
    const assembly = { running: false, t: 0, parts: [] };
    let onAssemblyEnd = null;

    function playAssembly(config) {
      const cfg = config || {};
      const dist = cfg.distance === undefined ? 2.6 : cfg.distance;
      const stagger = cfg.stagger === undefined ? 0.09 : cfg.stagger;
      const dur = cfg.duration === undefined ? 0.85 : cfg.duration;

      exploded = false;
      assembly.parts = [];
      assembly.t = 0;
      assembly.running = true;
      onAssemblyEnd = cfg.onEnd || null;

      parts.forEach(function (p, i) {
        const axis = GROUP_AXIS[p.group] || [0, 0.5, 0];
        const from = p.base.clone().add(
          new THREE.Vector3(axis[0], axis[1], axis[2]).normalize().multiplyScalar(dist)
        );
        p.holder.position.copy(from);
        p.holder.scale.setScalar(0.68);
        assembly.parts.push({ p: p, from: from, delay: i * stagger, land: 0 });
      });

      return assembly.parts.length;
    }

    function stopAssembly() {
      assembly.running = false;
      parts.forEach(function (p) {
        p.holder.position.copy(p.base);
        p.holder.scale.setScalar(1);
      });
    }

    /* ---------- 拆解动画：零件按子系统依次飞出、定住 ---------- */
    const teardown = { running: false, t: 0, items: [] };

    function playTeardown(config) {
      const cfg = config || {};
      const dist = cfg.distance === undefined ? 0.14 : cfg.distance;
      const stagger = cfg.stagger === undefined ? 0.07 : cfg.stagger;

      assembly.running = false;
      exploded = false;
      teardown.items = [];
      teardown.t = 0;
      teardown.running = true;

      const box = bounds();
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      // 位移量跟"相机距离 × 模型高度"的较小者挂钩，保证永远在画面里
      const camDistNow = camera.position.distanceTo(controls.target);
      const scale = Math.min(camDistNow * dist, size.y * 0.42);

      parts.forEach(function (p, i) {
        if (!p.base) p.base = p.holder.position.clone();
        p.holder.position.copy(p.base);
        p.holder.scale.setScalar(1);

        // 径向：从整体中心指向零件中心；再加一点按子系统的高度偏置
        const pc = new THREE.Box3().setFromObject(p.holder).getCenter(new THREE.Vector3());
        const dir = pc.clone().sub(center);
        if (dir.lengthSq() < 1e-6) dir.set(0, 1, 0);
        dir.normalize();
        const axis = GROUP_AXIS[p.group] || [0, 0.2, 0];
        dir.x += axis[0] * 0.5;
        dir.y += axis[1] * 0.35;
        dir.z += axis[2] * 0.5;
        dir.normalize();

        const to = p.base.clone().add(dir.multiplyScalar(scale));
        teardown.items.push({ p: p, from: p.base.clone(), to: to, delay: i * stagger });
      });

      const dir = camera.position.clone().sub(controls.target).normalize();
      const camDist = camera.position.distanceTo(controls.target) * 1.06;
      camera.position.copy(controls.target).add(dir.multiplyScalar(camDist));

      return teardown.items.length;
    }

    function stopTeardown() {
      teardown.running = false;
      parts.forEach(function (p) {
        if (p.base) p.holder.position.copy(p.base);
        p.holder.scale.setScalar(1);
      });
    }

    function stepTeardown(dt) {
      if (!teardown.running) return;
      teardown.t += dt;
      let done = true;
      teardown.items.forEach(function (it) {
        const k = Math.max(0, Math.min(1, (teardown.t - it.delay) / 0.8));
        if (k < 1) done = false;
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        it.p.holder.position.lerpVectors(it.from, it.to, e);
      });
      if (done) { teardown.running = false; exploded = true; }
    }

    function stepAssembly(dt) {
      if (!assembly.running) return;
      assembly.t += dt;
      let allDone = true;

      assembly.parts.forEach(function (item) {
        const k = Math.max(0, Math.min(1, (assembly.t - item.delay) / 0.85));
        if (k < 1) allDone = false;

        // easeOutBack：到位时轻微过冲，像"咔"一下卡进去
        const c1 = 1.70158, c3 = c1 + 1;
        const e = 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);

        item.p.holder.position.lerpVectors(item.from, item.p.base, Math.max(0, e));
        const s = 0.68 + 0.32 * Math.min(1, k * 1.15);
        item.p.holder.scale.setScalar(s);

        if (k >= 1 && item.land === 0) item.land = 0.001;
        if (item.land > 0) {
          item.land += dt;
          const pulse = Math.max(0, 1 - item.land / 0.32);
          item.p.holder.scale.setScalar(1 + pulse * 0.05);
          if (item.land > 0.32) item.land = 0;
        }
      });

      if (allDone && assembly.t > 1.2) {
        assembly.running = false;
        parts.forEach(function (p) { p.holder.scale.setScalar(1); });
        if (onAssemblyEnd) onAssemblyEnd();
      }
    }

    /* ---------- 剖切：一刀切开看内部（零依赖，three 自带） ---------- */
    const clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 1e6);
    let sectionOn = false;

    function setSection(config) {
      const cfg = config || {};
      sectionOn = !!cfg.enabled;
      const axis = cfg.axis || 'x';
      const normal = { x: new THREE.Vector3(-1, 0, 0), y: new THREE.Vector3(0, -1, 0), z: new THREE.Vector3(0, 0, -1) }[axis]
        || new THREE.Vector3(-1, 0, 0);
      const box = bounds();
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const span = Math.max(size[axis], 0.001);
      const at = center[axis] + (cfg.at === undefined ? 0 : cfg.at) * span * 0.5;

      clipPlane.normal.copy(normal);
      clipPlane.constant = sectionOn ? at : 1e6;

      root.traverse(function (o) {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(function (m) {
          if (!m) return;
          m.clippingPlanes = sectionOn ? [clipPlane] : [];
          m.clipShadows = true;
          m.needsUpdate = true;
        });
      });
      return { enabled: sectionOn, axis: axis, at: at };
    }

    /* ---------- 导演：机位 / 高亮 / 字幕 / 停留 四轨 ---------- */
    function createDirector(steps, hooks) {
      const list = steps || [];
      const cb = hooks || {};
      let index = -1;
      let playing = false;
      let phase = 'idle';      // idle | move | dwell
      let timer = 0;
      let tween = null;
      let captionText = '';

      function applyStep(i) {
        const step = list[i];
        if (!step) return;
        captionText = step.caption || '';

        // 机位：显式给了 pos/target 就用，否则对准 focus 零件
        if (step.cam && step.cam.pos) {
          tween = {
            fromPos: camera.position.clone(),
            toPos: new THREE.Vector3().fromArray(step.cam.pos),
            fromTgt: controls.target.clone(),
            toTgt: new THREE.Vector3().fromArray(step.cam.target || [0, 0, 0]),
            t: 0, dur: step.move || 0.9
          };
        } else if (step.focus) {
          const p = byId.get(step.focus);
          if (p) {
            const box = new THREE.Box3().setFromObject(p.holder);
            const center = box.getCenter(new THREE.Vector3());
            const radius = box.getBoundingSphere(new THREE.Sphere()).radius || 0.6;
            const dir = camera.position.clone().sub(controls.target).normalize();
            const dist = Math.max(radius * (step.scale || 3.4), 1.1);
            tween = {
              fromPos: camera.position.clone(),
              toPos: center.clone().add(dir.multiplyScalar(dist)),
              fromTgt: controls.target.clone(),
              toTgt: center.clone(),
              t: 0, dur: step.move || 0.9
            };
          }
        }

        if (step.section) setSection(step.section);
        if (cb.onStep) cb.onStep(i, step, captionText);
        phase = tween ? 'move' : 'dwell';
        timer = 0;
      }

      function play(i) {
        if (typeof i === 'number') index = i;
        else if (index < 0) index = 0;
        playing = true;
        applyStep(index);
      }

      function pause() {
        playing = false;
        phase = 'idle';
        if (cb.onPause) cb.onPause(index);
      }

      function goTo(i) {
        index = Math.max(0, Math.min(list.length - 1, i));
        tween = null;
        applyStep(index);
      }

      function update(dt) {
        if (!playing) return;
        if (phase === 'move' && tween) {
          tween.t += dt / tween.dur;
          const k = Math.min(1, tween.t);
          const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
          camera.position.lerpVectors(tween.fromPos, tween.toPos, e);
          controls.target.lerpVectors(tween.fromTgt, tween.toTgt, e);
          controls.update();
          if (k >= 1) { tween = null; phase = 'dwell'; timer = 0; }
          return;
        }
        if (phase === 'dwell') {
          timer += dt;
          const step = list[index] || {};
          if (timer >= (step.dwell === undefined ? 2.6 : step.dwell)) {
            if (index >= list.length - 1) {
              playing = false;
              phase = 'idle';
              if (cb.onEnd) cb.onEnd(index);
            } else {
              index += 1;
              applyStep(index);
            }
          }
        }
      }

      return {
        play: play,
        pause: pause,
        goTo: goTo,
        update: update,
        get index() { return index; },
        get playing() { return playing; },
        get total() { return list.length; },
        get caption() { return captionText; }
      };
    }

    /* ---------- 渲染循环 ---------- */
    let fps = 0;
    let frames = 0;
    let fpsClock = performance.now();
    let running = true;
    let visible = true;
    let clock = new THREE.Clock();

    function tick() {
      requestAnimationFrame(tick);
      const dt = Math.min(0.05, clock.getDelta());
      const t = clock.elapsedTime;

      // 爆炸插值
      parts.forEach(function (p) {
        if (!p.target) return;
        p.holder.position.lerp(p.target, Math.min(1, dt * 6));
      });

      // 零件自带动画（转子、指针、LED 呼吸）
      parts.forEach(function (p) {
        if (!p.anim) return;
        p.anim(p.object, t, dt);
      });

      if (currentStyle === 'picture') {
        root.position.y = Math.sin(t * 1.1) * 0.018;
        root.rotation.z = Math.sin(t * 0.7) * 0.004;
      } else {
        root.position.y *= 0.9;
        root.rotation.z *= 0.9;
      }

      stepTeardown(dt);
      stepAssembly(dt);

      if (saoExtras) {
        const r = saoExtras.userData.ring;
        if (r) {
          r.scale.setScalar(1 + Math.sin(t * 1.6) * 0.06);
          r.material.opacity = 0.35 + Math.sin(t * 1.6) * 0.18;
        }
        saoExtras.children.forEach(function (c) {
          if (c.userData.spin) c.rotation.z += c.userData.spin * dt;
        });
      }

      if (flows.length) {
        flows.forEach(function (f) {
          f.t = (f.t + dt * f.speed) % 1;
          const p = f.curve.getPointAt(f.t);
          f.dot.position.copy(p);
          f.dot.material.opacity = 0.85 - Math.abs(f.t - 0.5) * 0.7;
        });
      }

      if (director) director.update(dt);
      controls.update();
      if (visible) renderer.render(scene, camera);

      frames++;
      const now = performance.now();
      if (now - fpsClock > 500) {
        fps = Math.round(frames * 1000 / (now - fpsClock));
        frames = 0;
        fpsClock = now;
      }
    }

    function resize() {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    global.addEventListener('resize', resize);

    /* ---------- 拾取 + 聚焦 ---------- */
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let selected = null;
    let onSelect = null;

    function pick(clientX, clientY) {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(pickables, false);
      return hits.length ? hits[0].object.userData.partId : null;
    }

    function focus(id, scale) {
      const p = byId.get(id);
      if (!p) return;
      const box = new THREE.Box3().setFromObject(p.holder);
      const center = box.getCenter(new THREE.Vector3());
      const radius = box.getBoundingSphere(new THREE.Sphere()).radius || 0.5;
      const dir = camera.position.clone().sub(controls.target).normalize();
      const dist = Math.max(radius * (scale || 3.2), 1.2);
      camera.position.copy(center).add(dir.multiplyScalar(dist));
      controls.target.copy(center);
      controls.update();
      selected = id;
      if (onSelect) onSelect(id);
    }

    renderer.domElement.addEventListener('pointerup', function (e) {
      const id = pick(e.clientX, e.clientY);
      if (id) focus(id);
      else if (onSelect) { selected = null; onSelect(null); }
    });

    /* ---------- 助教：离线规则引擎（无 API Key） ---------- */
    function createAssistant(host, data) {
      const panel = document.createElement('div');
      panel.className = 'kit-assistant';
      panel.innerHTML = [
        '<div class="ka-head"><b>助教</b><span class="ka-close">×</span></div>',
        '<div class="ka-body"></div>',
        '<div class="ka-quick"></div>'
      ].join('');
      host.appendChild(panel);

      const body = panel.querySelector('.ka-body');
      const quick = panel.querySelector('.ka-quick');

      function say(who, text) {
        const row = document.createElement('div');
        row.className = 'ka-msg ka-' + who;
        row.textContent = text;
        body.appendChild(row);
        body.scrollTop = body.scrollHeight;
      }

      function ask(q) {
        say('me', q);
        const answer = answerOf(q);
        say('bot', answer.text);
        if (answer.focus) focus(answer.focus);
      }

      function answerOf(q) {
        const text = q.toLowerCase();
        const kws = [
          { test: ['为什么', '原理', '怎么工作', '干嘛'], pick: function () {
            return { text: data.why || data.intro || '先看封面的一句话说明。' };
          } },
          { test: ['零件', '拆', '组成', '哪些'], pick: function () {
            return { text: '一共 ' + (data.parts || []).length + ' 个零件：' + (data.parts || []).map(function (p) { return p.name; }).join('、') };
          } },
          { test: ['多少钱', '成本', '预算', '价格'], pick: function () {
            const total = (data.bom || []).reduce(function (s, i) { return s + (i.subtotal || i.unit_price * i.qty || 0); }, 0);
            return { text: '按 BOM 合计约 ¥' + total.toFixed(2) + '，最大一项是 ' + (function () {
              const top = (data.bom || []).slice().sort(function (a, b) { return (b.subtotal || 0) - (a.subtotal || 0); })[0];
              return top ? top.name : '主控';
            })() + '。' };
          } },
          { test: ['怎么用', '操作', '步骤'], pick: function () {
            return { text: '拖拽旋转，滚轮缩放，点零件看参数；右上角切换「拆解」和「运行过程」。' };
          } },
          { test: ['考我', '测验', '题'], pick: function () {
            const k = (data.knowledge || [])[0];
            return { text: k ? '小测：' + k.name + ' 在这个作品里负责什么？（先自己答，再点知识点卡片看答案）' : '先看知识点区。' };
          } }
        ];
        for (let i = 0; i < kws.length; i++) {
          if (kws[i].test.some(function (t) { return text.indexOf(t) >= 0; })) {
            return kws[i].pick();
          }
        }
        return { text: '可以问我：这个东西为什么这么设计 / 由哪些零件组成 / 一共多少钱 / 怎么操作。' };
      }

      ['为什么这么设计', '有哪些零件', '一共多少钱', '怎么操作'].forEach(function (label) {
        const b = document.createElement('button');
        b.textContent = label;
        b.onclick = function () { ask(label); };
        quick.appendChild(b);
      });

      panel.querySelector('.ka-close').onclick = function () { panel.classList.remove('open'); };
      say('bot', '我是这副作品的助教。可以问我"为什么这么设计""有哪些零件""一共多少钱"。');

      return {
        open: function () { panel.classList.add('open'); },
        ask: ask
      };
    }

    tick();

    return {
      THREE: THREE, scene: scene, camera: camera, renderer: renderer, controls: controls,
      root: root, parts: parts, byId: byId, MATS: MATS, P: P,
      onContextLost: function (fn) { onContextLost = fn; },
      onContextRestored: function (fn) { onContextRestored = fn; },
      add: add, fit: fit, fitSafe: fitSafe, addStage: addStage,
      recipe: makeRecipe(THREE, P, MATS), explode: explode, focus: focus, metrics: metrics, report: report,
      setSection: setSection,
      setStyle: setStyle,
      playAssembly: playAssembly,
      stopAssembly: stopAssembly,
      playTeardown: playTeardown,
      stopTeardown: stopTeardown,
      highlight: highlight,
      flow: flow,
      clearFlows: clearFlows,
      get style() { return currentStyle; },
      createDirector: function (steps, hooks) { director = createDirector(steps, hooks); return director; },
      resize: resize, createAssistant: createAssistant, lights: lights,
      onSelect: function (fn) { onSelect = fn; },
      get exploded() { return exploded; }
    };
  }

  global.KIT3D = { createKit: createKit, materials: makeMaterials, primitives: makePrimitives };
})(window);
