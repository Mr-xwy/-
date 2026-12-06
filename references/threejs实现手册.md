# Three.js 实现手册（kit3d v3）

> 这份文档写给"接手这个包的 AI"看的：不是介绍，是**施工图**。
> 每个子系统都给出「为什么这么写 / 怎么写 / 关键代码 / 踩过的坑」。
> 读完你应该能在不读源码的情况下，做出一个同构的新作品。

---

## 0. 一句话架构

```
three.js r160（ESM，内联成普通脚本）
  └─ window.THREE = { ...所有导出 }
       └─ KIT3D.createKit({canvas})   ← 42KB，全部能力在这一层
            ├─ 图元 primitives / 材质 MATS / 影棚 env
            ├─ add() 零件注册表      ← 唯一的建模入口
            ├─ fit() 取景            ← 唯一的相机入口
            ├─ 拆解 / 装配 / 剖切 / 导演 / 高亮 / 数据流
            └─ metrics() + report()  ← 唯一的验收入口
```

**核心约定**：产品页永远不直接 `new THREE.Mesh` 后自己 `scene.add`，一律走 `kit.add()`。
因为拆解、动画、指标、拾取、皮肤全都依赖 `kit.parts` 这份注册表。

---

## 1. 为什么把 three.js 内联进 HTML

**问题**：`<script type="module" src="./vendor/three.module.js">` 在 `file://` 下被 CORS 拦死，
而教学场景必须能"双击打开、断网可用"。

**解法**：构建期把 three 的 ESM 源码塞进一个 `<script type="module">` 里，
并把它的 `export { ... }` 改写成手搓命名空间对象：

```js
// 1) 删掉 import 语句（内联后没有模块边界）
// 2) 删掉 export { ... }，改成：
const THREE = {
  Scene: Scene, PerspectiveCamera: PerspectiveCamera, /* …全部导出… */
};
window.THREE = THREE;
```

`tools/build_dual_from_cdn.py` 用正则提取 `export { A as B, C }` 生成 `B: A, C: C`，不用手写清单。

**OrbitControls 必须包在 IIFE 里**：

```js
const OrbitControls = (function () {
  /* 原文件内容，删掉 import/export */
  return OrbitControls;
})();
```

不包会报 `Identifier '_ray' has already been declared`——它和主库有同名顶层变量。

**顺序死规**：`THREE.OrbitControls = OrbitControls;` 必须写在 `const THREE = {...}` **之后**，
否则 `Cannot access 'THREE' before initialization`。

---

## 2. 单位与坐标约定

| 项 | 约定 | 原因 |
| --- | --- | --- |
| 单位 | 1 = 1 米 | 灯光强度、阴影距离按物理量调，换产品不用重调 |
| 上方向 | +Y | three 默认 |
| 地面 | y = 0 | `metrics.groundGap` 以此判定穿地 |
| 相机朝向 | 从 `(0.82, 0.62, 1)` 方向看 | 3/4 视角，比正视图更能看出体积 |
| 建模原点 | 产品落地面中心 | 拆解方向和接触阴影都依赖它 |

---

## 3. createKit 骨架

```js
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));   // 上 2 封顶，避免 4K 屏掉帧
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, w / h, 0.05, 120);  // 38° 比 50° 更"产品照"
const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
const root = new THREE.Group();   // 所有零件挂这里，便于整体浮动/picture 皮肤
scene.add(root);
```

**渲染循环**用 `requestAnimationFrame` + `THREE.Clock`，`dt` 上限 0.05s（切标签页回来时不会跳帧）：

```js
function tick() {
  const dt = Math.min(0.05, clock.getDelta());
  stepTeardown(dt); stepAssembly(dt); if (director) director.update(dt);
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
```

---

## 4. 零件注册表：`add()`

```js
kit.add({
  id: 'shade',            // 唯一，用于 focus/highlight/flow/metrics
  name: '灯罩',            // 界面显示
  group: 'optic',         // 子系统：决定拆解方向 + toon 配色 + 统计
  object: meshOrGroup,    // 几何本体
  position: new THREE.Vector3(...),
  rotation: new THREE.Euler(...),
  meta: { internal: true } // 内部件：不参与"悬空/穿插"判定
});
```

内部结构：

```js
const holder = new THREE.Group();
holder.add(object);
holder.position.copy(spec.position || 0);
root.add(holder);
parts.push({ ...spec, holder, base: holder.position.clone(), target: null });
```

- `base` = 装配位（拆解/装配动画的终点/起点，**只记一次**，之后不再变）
- `target` = 爆炸位（`explode()` 每帧 `lerp` 过去）
- `meta.internal` 的内部件（藏在壳里的 PCB）**不参与门禁的悬空/穿插检查**，否则必然误报

---

## 5. 参数化图元

不要从外部加载模型（体积 + 版权 + file:// 限制），全部用参数化几何拼：

| 图元 | 签名 | 用在哪 | 关键实现 |
| --- | --- | --- | --- |
| `lathe(profile, segments)` | `[[r,y], …]` 剖面旋转 | 灯罩、底座、杯体、瓶身——**一切回转体** | `LatheGeometry`，剖面点从轴心到外缘单调 |
| `tubeAlong(points, radius, tubular)` | 折线 + 半径 | 灯杆、电缆、把手 | `CatmullRomCurve3` + `TubeGeometry` |
| `roundedBox(w,h,d,r,bevel)` | 圆角盒 | 主板、外壳、电池 | `Shape` + `extrude` + 圆角路径 |
| `plateWithHoles(w,h,depth,holes)` | 带孔板 | 散热板、安装板、格栅 | `Shape.holes` |
| `ring(rIn,rOut,h)` | 环 | 转轴、垫圈、镜头圈 | `CylinderGeometry` 挖空或 `Shape` 环形 |
| `blade(len,chord,thick,twist)` | 扭叶片 | 风扇叶、散热鳍 | 顶点位移做扭转 |

**图元选择口诀**：回转体用 `lathe`，细长用 `tubeAlong`，方盒用 `roundedBox`，有孔用 `plateWithHoles`。
圆角半径 ≤ 最短边 × 0.25，否则 extrude 会自交。

---

## 6. 材质与环境

`makeMaterials()` 给一套固定命名的 PBR 材质：`aluminum / steel / plasticSoft / pcb / chip / glass / gold / rubber`。
**同一产品里材质种类控制在 6–10 种**——`metrics.materialCount` 会检查，低于 6 判"塑料感"。

环境光用 PMREM 影棚：几个发光面板（大柔光箱 + 侧光 + 顶光）渲进 `WebGLRenderTarget`，
`scene.environment = pmrem.fromScene(envScene).texture`。这比 HDR 文件小几十倍，且离线可用。

三盏灯是**风格无关的骨架**，皮肤只改颜色和强度：

```js
key  = DirectionalLight(0xfff4e6, 2.4)   // 主光，45° 上方，投影
fill = DirectionalLight(0xa9c6d8, 0.7)   // 补光，对侧，不投影
rim  = DirectionalLight(0xe8c9a0, 1.15)  // 轮廓光，背后，勾边
hemi = HemisphereLight(天, 地, 0.55)
```

接触阴影不用 shadowMap 而是**程序化径向渐变贴图**贴在 y=0 平面上，
因为 shadowMap 在产品照里边缘太硬，而 AO 贴图能让产品"坐"下去。

---

## 7. 取景 `fit()`：唯一正确做法

```js
radius = max(size) * 0.5
dist = max(radius / tan(vFov/2), radius / tan(hFov/2)) * 1.28
```

`1.28` 是安全系数（给底座阴影和 UI 留白）。然后**必须迭代修正**：

```js
for (let i = 0; i < 8; i++) {
  // 把包围盒 8 个角投影到 NDC，任一角 |x|>0.92 或 |y|>0.92 就算出画
  if (!over) break;
  dist *= 1.07;  // 每次退 7%
}
```

**为什么**：透视投影下靠近相机的角会被放大，解析公式只保证"球"在画面内，
包围盒的角仍可能出画。实测 8 次迭代内必收敛。`camera.near = dist*0.02`，`far = dist*12`。

---

## 8. 拆解与装配（反向一对）

### 8.1 拆解 `playTeardown({distance, stagger})`

```js
dir = normalize(零件中心 - 模型中心)      // 径向，保证"散得开"
    + 子系统偏置(GROUP_AXIS[group] * 0.5)  // 让同组零件朝同一侧
offset = min(cameraDistance * 0.14, size.y * 0.42)
each part: from = base, to = base + dir * offset, delay = i * stagger
缓动 = easeInOutQuad, 单件 0.8s
```

**两条硬约束**（都是踩出来的）：
1. 位移必须**跟相机距离挂钩**，用包围盒尺寸当基准会飞出画面（`bounds()` 包含阴影平面，尺寸虚高）；
2. `offset` 不超过模型高度的 42%，否则顶件和底件互相离开太远，画面空。

收尾：动画结束设 `exploded = true`，`explode(false)` 才能把它们送回 `base`。

### 8.2 装配 `playAssembly({distance, stagger, onEnd})`

```js
from = base + dir * (cameraDistance * 0.35)   // 从更远处飞入
k = clamp((t - delay) / 0.85)
ease = easeOutBack(k, 1.70158)                // 到位过冲 5%，像"咔哒"卡进去
scale = 0.68 → 1
落地脉冲：k>=1 时 scale = 1 + 0.05 * (1 - land/0.32)
```

`onEnd` 里**必须重新 `fit()`**——飞入过程相机会被撑开，合体后要重新构图。

---

## 9. 三套皮肤（同一套几何）

`setStyle('real' | 'picture' | 'sao')`，实现是**遍历 root 换材质 + 换灯 + 换环境**，
`styleCache` 用 `WeakMap<Mesh, {real, anime, sao}>` 缓存三份材质，来回切不重建。

### 9.1 real（写实）
PBR 原材质 + 影棚环境 + 冷灰背景。

### 9.2 picture（绘本）
```js
toonify(src, group) → MeshToonMaterial({
  color: 按 group 取 TOON_PALETTE 的 HSL,
  gradientMap: 4 阶 DataTexture   // 关键：没有它 toon 就是平的
})
addOutline(mesh): 反向外壳
  new Mesh(同 geometry, MeshBasicMaterial({ color:0x6b5a45, side:BackSide }))
  scale 1.028   // 1.05 太粗，2.8% 才像手绘线
灯光：key 0xfff2cf 2.1 / fill 0xcfe8ff 0.85 / rim 0xffd9a0 0.95 / hemi 天蓝-草绿 0.75
背景：0xcfe6f2 + Fog(0xd8ecf4, 16, 46)，整页加 .anime-mode 变亮
```

**自发光件例外**：LED、屏幕这类 `MeshBasicMaterial` 不做 toon 化，否则"灯不亮了"，讲解直接失效。

### 9.3 sao（刀剑神域）
```js
材质：MeshStandardMaterial({ color:0x0c2233, emissive:0x0a3550, emissiveIntensity:0.85,
                            metalness:0.55, roughness:0.35 })
线框：给每个 mesh 加子节点 Mesh(同 geometry, { wireframe:true, color:0x4fd8ff,
        opacity:0.22, blending:Additive, depthWrite:false })，scale 1.002
环境组 saoExtras：
  GridHelper(24, 48, 0x1f6f92, 0x0e3a4f)  // 全息地网
  RingGeometry 扫描环（呼吸缩放 + 透明度脉动）
  两个 TorusGeometry 轨道环，不同转速
背景 0x04070f + Fog，整页加 .sao-mode（青蓝描边、发光数字）
```

**没有上的**：bloom/景深（要 EffectComposer，+30KB）。目前是"气质像"，不是"后期像"。

---

## 10. 剖切

```js
const clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 1e6); // 默认关：常数足够大
renderer.localClippingEnabled = true;
// 开：
clipPlane.constant = at;             // at 用世界坐标（相对产品中心）
renderer.clippingPlanes = [clipPlane];
```

只对 `material.clippingPlanes` 生效的材质做，**不给灯罩做**（否则看不到内部光斑）。
切面是"空的"，这是 three 的固有行为；要实心切面得自己生成 cap（本项目没做，靠壁厚骗过去）。

---

## 11. 高亮与数据流

**高亮**：`darkClone(mat)` 缓存一份 `color*0.26` 的克隆材质，
`highlight(ids)` 里把非目标件的 `material` 换成暗版，目标件用原材质。**按 mesh 换，不按材质换**——
材质是共享的，按材质换会把同材质的其他零件一起压暗。

**数据流**：
```js
curve = QuadraticBezierCurve3(centerA, mid + up, centerB)   // 中点抬高 35% 距离
line  = Line(64 点, LineBasicMaterial({ blending:Additive, depthWrite:false }))
dot   = Sprite(径向渐变贴图) 沿 curve.getPointAt(t) 移动，t = (t + dt*speed) % 1
```

---

## 12. 导演时间轴

```js
const director = kit.createDirector([
  { name:'感知', caption:'…', focus:'sensor', scale:7.2, dwell:2.4,
    section:{ enabled:false }, loop:false }
], { onStep(i, step, text) { /* 更新字幕、高亮、数据流 */ } });
director.play(0) / pause() / goTo(i) / playing / index
```

每步做四件事：**相机推到 focus 件 → 高亮该件 →（可选）剖切 → 放字幕**。
`dwell` 决定停留。步骤必须与固件状态机一一对应，不自造步骤。

---

## 13. 指标与门禁（`metrics()` / `report()`）

| 指标 | 算法 | 阈值 | 为什么 |
| --- | --- | --- | --- |
| `groundGap` | `bounds().min.y - 地面y` | \|值\| ≤ 0.02 | 穿地/悬空是 3D 最致命的错 |
| `suspendedParts` | 与最近件的 3D 间距 > `maxDim*3%` | 空 | 零件"飘着"说明装配关系错 |
| `overlapPairs` | 两两 AABB 相交体积 / 小者体积 > 0.35 | 0 | 允许贴边，不允许"长在一起" |
| `cover` | 包围盒 8 角投影 NDC 面积占比 | 45%–92% | 太小=远处一个点，太大=出画 |
| `minPartGap` | 两两 AABB 最近距离 | — | 观察用，负值=穿插 |
| `materialCount` | 唯一材质 uuid 数 | ≥ 6 | 少于 6 一定塑料感 |
| `groupCount` | `parts` 的 group 去重 | ≥ 4 | 少于 4 说明没分系统，讲不清 |
| `partCount` / `triangleCount` | — | 记录 | 三角面 > 30 万要考虑合并 |
| `fps` | 1s 帧计数 | ≥ 40 | 教室老机器也要转得动 |

`report()` 把这些跑成 8 条 PASS/FAIL，`tools/render-check.mjs` 用 CDP 打开页面、
调 `window.__kit.report()`、四个视角各截一张图，全过才算交付。

---

## 14. 拾取

```js
ndc.set((x / w) * 2 - 1, -(y / h) * 2 + 1);
raycaster.setFromCamera(ndc, camera);
const hit = raycaster.intersectObjects(root.children, true)[0];
// 沿 parent 链往上找带 userData.partId 的祖先
```

`holder.userData.partId = id` 在 `add()` 里设好，拾取时不用维护第二张表。

---

## 15. 性能与体积

- `setPixelRatio(min(dpr, 2))`；`antialias` 只在 dpr=1 时开。
- 材质数 6–10，几何尽量复用（同一颗螺丝 clone 几何而不是重建）。
- 内联后单文件 ~1.4MB（three 600KB + kit 42KB + 产品页 30KB + 关怀 14KB + 数据），
  这是"离线可用"的代价，可接受；超过 2MB 就要考虑拆 vendor 用相对路径（前提是 http 部署）。
- 切皮肤**不重建几何**，只换材质引用；`WeakMap` 缓存三份。

---

## 16. 踩过的坑（症状 → 原因 → 修法）

| 症状 | 原因 | 修法 |
| --- | --- | --- |
| `Cannot access 'THREE' before initialization` | 给 `THREE.OrbitControls` 赋值早于 `const THREE` | 赋值放到命名空间之后 |
| `Identifier '_ray' has already been declared` | OrbitControls 与主库顶层变量同名 | OrbitControls 包进 IIFE |
| 截图全是动画第一帧 | 用了 `--screenshot` + 虚拟时间，rAF 被冻结 | 改用 CDP `Page.captureScreenshot` + 真实等待 |
| 截图视口尺寸不对 | `--window-size` 会被浏览器 UI 吃掉 | `Emulation.setDeviceMetricsOverride` + clip |
| `Assignment to constant variable` | `fit()` 里 `const dist` 后面又 `dist *= 1.07` | 改 `let` |
| 门禁报 `cover=80% 出画` | 只有解析公式，没迭代 | 8 次 ×1.07 退让 |
| 拆解时零件飞出画面 | 位移用包围盒尺寸当基准 | 改成 `camDist*0.14` 且 ≤ 高度 42% |
| 高亮把别的零件也压暗 | 按材质换，材质是共享的 | 按 mesh 换 + `darkClone` |
| 绘本模式下 LED 不亮了 | toon 化吃掉了自发光 | `MeshBasicMaterial` 跳过 toonify |
| 关掉剖切后仍被切 | `clipPlane.constant` 没复位 | 关时设 `1e6` |
| 切回写实材质变黑 | 缓存被覆盖 | `WeakMap` 存 `{real, anime, sao}` 三份 |

---

## 17. 怎么扩展

**加一个产品**：只改产品页的建模段（`kit.add` × N）+ `DESC` + `STEPS`，
`kit3d.js` 一行不用动；跑 `render-check` 过 8 关即可。

**加一套皮肤**：在 `setStyle` 里加分支 + `palette` 加一组色 + 一句 `body.classList.toggle('xxx-mode')`，
CSS 里补该模式的变量覆盖。**不要**在皮肤里改几何。

**加一个图元**：写进 `makePrimitives()`，参数用对象形式，默认值给全，
返回 `BufferGeometry`（不要返回 Mesh，保持职责单一）。

**换引擎**：不建议。`metrics/report` 的门禁逻辑是引擎无关的（AABB + 投影），
但拆解/装配/剖切的实现强绑 three；换引擎等于重写第 8–10 节。

---

## 18. 参考版本

- three.js r160（内联自 `vendor/three.module.js`）
- OrbitControls 同版本（`vendor/OrbitControls.js`）
- 构建脚本：`tools/build_dual_from_cdn.py`（正则去 import/export + 命名空间 + 内联三件套）
- 验收脚本：`tools/render-check.mjs`（CDP，8 门禁 + 4 视角截图）
