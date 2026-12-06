"""把一体化模板的产品从「阅读灯」迁移到「守时药盒 S1」：建模 + P_DESC + setView 引用。"""

import io
from pathlib import Path

P = Path(r"D:\deepseek\review\upgrade\assets\一体化模板.html")
s = io.open(P, encoding="utf-8").read()

# ---------- 1. 建模段：阅读灯 8 件 → 药盒 8 件 ----------
old_model_start = s.index("kit.add({ id:'base', name:'底座'")
old_model_end = s.index("kit.fit();")

new_model = r'''const R = kit.recipe;
const shell = R.layeredBody({ w:0.110, d:0.076, bodyH:0.017, bandH:0.006, lidH:0.008, r:0.006, bandInset:0.0005 });
kit.add({ id:'shell', name:'外壳', group:'housing', object: shell.group });
const TOP = shell.top;

const wells = new THREE.Group();
const WPOS = [[-0.026,-0.017],[0.026,-0.017],[-0.026,0.017],[0.026,0.017]];
const pillMat = new THREE.MeshPhysicalMaterial({ color:0xFFFFFF, metalness:0, roughness:0.35, clearcoat:0.6 });
WPOS.forEach(function (p, i) {
  const w = R.well({ r:0.0122, depth:0.0016 });
  w.position.set(p[0], 0, p[1]); wells.add(w);
  if (i < 2) { const pill = new THREE.Mesh(new THREE.CapsuleGeometry(0.0042,0.0060,6,16), pillMat);
    pill.rotation.z = Math.PI/2; pill.rotation.y = i*0.6; pill.position.set(p[0],0.0018,p[1]); wells.add(pill); }
});
kit.add({ id:'wells', name:'药格', group:'sensor', object:wells, position:new THREE.Vector3(0,TOP,0) });

const seam = R.panelSeam({ w:0.086, at:0.030 });
kit.add({ id:'seam', name:'面板缝', group:'structure', object:seam, position:new THREE.Vector3(0,TOP,0) });

const screenG = new THREE.Group();
screenG.add(new THREE.Mesh(P.roundedBox(0.027,0.0022,0.017,0.0022,0.0004), new THREE.MeshStandardMaterial({color:0x6D5BD0,metalness:.5,roughness:.3})));
const gp = new THREE.Mesh(new THREE.PlaneGeometry(0.021,0.011), new THREE.MeshPhysicalMaterial({color:0x0B0F14,metalness:.1,roughness:.06,transparent:true,opacity:.9,clearcoat:1}));
gp.rotation.x = -Math.PI/2; gp.position.y = 0.0014; screenG.add(gp);
const oled = new THREE.Mesh(new THREE.PlaneGeometry(0.018,0.0085), new THREE.MeshBasicMaterial({color:0x8FF0D0}));
oled.rotation.x = -Math.PI/2; oled.position.y = 0.0013; screenG.add(oled);
kit.add({ id:'screen', name:'OLED 屏', group:'optic', object:screenG, position:new THREE.Vector3(-0.012,TOP+0.0006,-0.019) });

const leds = new THREE.Group();
WPOS.forEach(function(p){ const d = R.ledDot({r:0.0024,color:0xFFB86B}); d.position.set(p[0],0,p[1]); leds.add(d); });
kit.add({ id:'leds', name:'指示灯', group:'ui', object:leds, position:new THREE.Vector3(0,TOP+0.0006,0) });

const btn = new THREE.Group();
btn.add(new THREE.Mesh(new THREE.CylinderGeometry(0.0042,0.0046,0.0022,32), M.steel));
kit.add({ id:'button', name:'确认键', group:'ui', object:btn, position:new THREE.Vector3(0.038,TOP+0.0011,-0.020) });

const pcbG = new THREE.Group();
pcbG.add(new THREE.Mesh(P.roundedBox(0.078,0.0016,0.050,0.004,0.0003), M.pcb));
kit.add({ id:'pcb', name:'控制板', group:'control', object:pcbG, position:new THREE.Vector3(0,0.006,0), meta:{internal:true} });

const feet = R.footPads({ dx:0.045, dz:0.028 });
kit.add({ id:'feet', name:'脚垫', group:'structure', object:feet });

'''

s = s[:old_model_start] + new_model + s[old_model_end:]

# ---------- 2. P_DESC：药盒零件描述 ----------
s = s.replace("""const P_DESC = {
  base:'底子重，放得稳，肚子里塞电路板。', stem:'两截钢杆，电线从中间穿过去。', shade:'灯罩把光打散，看起来柔和不刺眼。',
  joint:'灯头能抬头低头，转 120°。', led:'这排小灯就是光源，亮着不闪。', pcb:'控制板就藏在这，灯怎么亮它说了算。',
  sensor:'它抬头看周围的亮暗，灯才跟着变。', knob:'你不手动拧了，但这个旋钮留作备用。'
};""",
"""const P_DESC = {
  shell:'三段叠起来：主体、腰线、顶盖，腰线内缩形成阴影缝。',
  wells:'四个凹井，前两格有药片，井口一圈识别环。',
  seam:'顶面两道细缝，打破大白面。',
  screen:'黑玻璃下面是发光面，显示该吃哪格。',
  leds:'每格一颗，命中服药点就亮。',
  button:'按下即记「已服」。',
  pcb:'主板藏在壳内，拆解才露出。',
  feet:'四角橡胶垫，让产品坐稳。'
};""")

# ---------- 3. setView run/section 的 part id 引用 ----------
s = s.replace("kit.focus('base', 2.9)", "kit.focus('shell', 2.9)")
s = s.replace("kit.highlight(['sensor','pcb']); kit.flow && kit.flow('sensor','pcb',{ speed:.55 })",
              "kit.highlight(['wells','pcb']); kit.flow && kit.flow('wells','pcb',{ speed:.55 })")

io.open(P, "w", encoding="utf-8").write(s)
print("药盒迁移完成")

# 校验：不应再有阅读灯残留
import re
left = re.findall(r"阅读灯|灯杆|灯罩|遮光罩|光敏|旋钮|旋钮|底座|转轴", s)
print("残留阅读灯相关词：", left if left else "无 ✅")