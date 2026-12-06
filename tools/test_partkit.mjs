/**
 * partkit 冒烟测试：用生成器搭一个完整产品，验证 17 个生成器都能产出几何。
 * 运行：node tools/test_partkit.mjs
 */
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../assets/partkit.js', import.meta.url), 'utf8');

// 最小 THREE 桩，只记录调用，验证生成器不崩
let uid = 0;
const V3 = class { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} 
  set(x,y,z){this.x=x;this.y=y;this.z=z;return this;}
  copy(v){this.x=v.x;this.y=v.y;this.z=v.z;return this;}
  clone(){return new V3(this.x,this.y,this.z);}
  add(v){this.x+=v.x;this.y+=v.y;this.z+=v.z;return this;}
  multiplyScalar(s){this.x*=s;this.y*=s;this.z*=s;return this;}
  distanceTo(v){return Math.hypot(this.x-v.x,this.y-v.y,this.z-v.z);} };

const geo = (type, params={}) => ({ type, parameters: params, attributes: { position: { count: 24, getX:()=>0,getY:()=>0,getZ:()=>0,setXYZ:()=>{} } }, computeVertexNormals(){}, setAttribute(){}, getAttribute(){return {count:0};}, dispose(){} });

const THREE = {
  Vector3: V3,
  Color: class { constructor(c){this.c=c;} getHexString(){return 'ffffff';} getHSL(){return {h:0,s:0.5,l:0.5};} setHSL(){return this;} multiplyScalar(){return this;} },
  Group: class { constructor(){ this.children=[]; this.position=new V3(); this.rotation={x:0,y:0,z:0}; this.scale=new V3(1,1,1); this.userData={}; }
    add(o){ this.children.push(o); return this; } traverse(fn){ fn(this); this.children.forEach(c=>c.traverse&&c.traverse(fn)); } },
  Mesh: class { constructor(g,m){ this.geometry=g; this.material=m; this.position=new V3(); this.rotation={x:0,y:0,z:0}; this.scale=new V3(1,1,1); this.userData={}; }
    traverse(fn){ fn(this); } },
  Object3D: class { constructor(){ this.children=[]; this.position=new V3(); this.rotation={x:0,y:0,z:0}; this.scale=new V3(1,1,1); this.userData={}; }
    add(o){ this.children.push(o); return this; } traverse(fn){ fn(this); this.children.forEach(c=>c.traverse&&c.traverse(fn)); } },
  BoxGeometry: class { constructor(w,h,d){ this.type='Box'; this.parameters={width:w,height:h,depth:d}; this.attributes={ position:{ count:24, getX:()=>0,getY:()=>0,getZ:()=>0,setXYZ:()=>{} } }; } computeVertexNormals(){} },
  CylinderGeometry: class { constructor(rt,rb,h,s){ this.type='Cyl'; this.parameters={radiusTop:rt,radiusBottom:rb,height:h}; this.attributes={ position:{ count:24, getX:()=>0.001,getY:()=>0.001,getZ:()=>0.001,setXYZ:()=>{} } }; } computeVertexNormals(){} },
  SphereGeometry: class { constructor(r){ this.type='Sph'; this.parameters={radius:r}; } },
  PlaneGeometry: class { constructor(w,h){ this.type='Plane'; this.parameters={width:w,height:h}; } },
  TorusGeometry: class { constructor(r,t){ this.type='Torus'; this.parameters={radius:r,tube:t}; } },
  TubeGeometry: class { constructor(){ this.type='Tube'; this.parameters={}; } },
  QuadraticBezierCurve3: class { constructor(a,b,c){ this.a=a;this.b=b;this.c=c; } },
  Shape: class { constructor(){ } moveTo(){} lineTo(){} quadraticCurveTo(){} },
  MeshPhysicalMaterial: class { constructor(o){ Object.assign(this,o||{}); } },
  MeshStandardMaterial: class { constructor(o){ Object.assign(this,o||{}); } },
  MeshBasicMaterial: class { constructor(o){ Object.assign(this,o||{}); } }
};

const sandbox = { THREE, window: { THREE } };
sandbox.window.THREE = THREE;
const fn = new Function('THREE', 'window', src + '\nreturn window.PARTKIT;');
const PARTKIT = fn(THREE, sandbox.window);

const M = PARTKIT.makeMaterials({ accent: '#34d399' });

const tests = [
  ['shell',      () => PARTKIT.shell({ w:0.11, d:0.076, mat:M })],
  ['gridTray',   () => PARTKIT.gridTray({ cols:2, rows:2, mat:M })],
  ['pcb',        () => PARTKIT.pcb({ w:0.08, d:0.05, chips:3, mat:M })],
  ['oled',       () => PARTKIT.oled({ mat:M })],
  ['button',     () => PARTKIT.button({ mat:M })],
  ['buzzer',     () => PARTKIT.buzzer({ mat:M })],
  ['led',        () => PARTKIT.led({ mat:M })],
  ['irSensor',   () => PARTKIT.irSensor({ mat:M })],
  ['battery',    () => PARTKIT.battery({ kind:'18650', mat:M })],
  ['batteryCoin',() => PARTKIT.battery({ kind:'coin', mat:M })],
  ['screw',      () => PARTKIT.screw({ mat:M })],
  ['footPad',    () => PARTKIT.footPad({ mat:M })],
  ['grille',     () => PARTKIT.grille({ mat:M })],
  ['usbPort',    () => PARTKIT.usbPort({ mat:M })],
  ['capacitor',  () => PARTKIT.capacitor({ mat:M })],
  ['pinHeader',  () => PARTKIT.pinHeader({ pins:4, mat:M })],
  ['wire',       () => PARTKIT.wire({ mat:M })],
  ['nameplate',  () => PARTKIT.nameplate({ mat:M })],
];

let ok = 0, fail = 0;
const meshCounts = [];

for (const [name, fn2] of tests) {
  try {
    const g = fn2();
    let meshes = 0;
    g.traverse(o => { if (o.geometry) meshes++; });
    meshCounts.push([name, meshes]);
    if (meshes === 0) { console.log(`  ✗ ${name}: 无几何`); fail++; }
    else { ok++; }
  } catch (e) {
    console.log(`  ✗ ${name}: ${e.message}`);
    fail++;
  }
}

console.log(`\n=== partkit 冒烟测试 ===`);
console.log(`生成器通过: ${ok}/${tests.length}`);
console.log(`\n每个生成器产出的网格数：`);
meshCounts.forEach(([n, c]) => console.log(`  ${n.padEnd(14)} ${c} 个网格`));

const totalMeshes = meshCounts.reduce((s, [, c]) => s + c, 0);
console.log(`\n18 种零件合计 ${totalMeshes} 个网格`);
console.log(fail === 0 ? '✅ 全部生成器可用' : `❌ ${fail} 个生成器失败`);
process.exit(fail === 0 ? 0 : 1);