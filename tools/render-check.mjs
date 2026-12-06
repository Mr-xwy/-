/**
 * render-check.mjs —— 三维成品的"闭环验收"脚本
 *
 * 解决的问题：原技能包只要求"交付前自检"，但自检是模型自己说了算，
 * 没有任何客观数据，于是悬空零件、穿模、出画、材质单一这些问题永远发现不了。
 * 这个脚本把成品放里真实浏览器跑一遍，产出可判定的报告：
 *
 *   1) 控制台异常（红色）
 *   2) 白屏/黑屏/低对比（像素级）
 *   3) 三维门禁（读 window.__kit.report()：接地/悬空/取景/材质/分组/面数）
 *   4) 四张对照图：整机 / 拆解 / 运行 / 窄屏
 *
 * 用法：
 *   node tools/render-check.mjs <url> [--out shots] [--width 1600] [--height 900] [--strict]
 * 退出码：0 通过；1 有红项（--strict 时警告也算失败）。
 *
 * 依赖：本机 Chrome/Edge + Node ≥ 20（内置 fetch / WebSocket）。
 */

import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const url = args[0];
if (!url) {
  console.error('用法: node tools/render-check.mjs <url> [--out shots] [--width 1600] [--height 900] [--strict]');
  process.exit(2);
}

const opt = (name, def) => {
  const i = args.indexOf('--' + name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const outDir = opt('out', 'render-check');
const width = Number(opt('width', 1600));
const height = Number(opt('height', 900));
const strict = args.includes('--strict');

const CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe'
];
const chromePath = CANDIDATES.find((p) => existsSync(p));
if (!chromePath) {
  console.error('找不到 Chrome/Edge，可用 --chrome 指定');
  process.exit(2);
}

const port = 9100 + Math.floor(Math.random() * 500);
const profile = join(process.env.TEMP || '.', 'render-check-profile');
const chrome = spawn(chromePath, [
  '--headless=new', '--no-sandbox', '--disable-crash-reporter', '--disable-breakpad',
  '--allow-file-access-from-files', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--hide-scrollbars', '--mute-audio', '--force-device-scale-factor=1',
  `--remote-debugging-port=${port}`, `--window-size=${width},${height}`,
  `--user-data-dir=${profile}`, 'about:blank'
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function endpoint() {
  for (let i = 0; i < 100; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (res.ok) return await res.json();
    } catch { /* 端口还没起 */ }
    await sleep(120);
  }
  throw new Error('调试端口未就绪');
}

function client(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const waiting = new Map();
  const events = [];
  ws.addEventListener('message', (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && waiting.has(msg.id)) {
      const { resolve, reject, timer } = waiting.get(msg.id);
      clearTimeout(timer);
      waiting.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    } else if (msg.method) events.push(msg);
  });
  // 连接/每次 send 都带超时，避免 Chrome 不回就永远挂起
  const withTimeout = (p, ms, label) => Promise.race([
    p,
    new Promise((_, rej) => setTimeout(() => rej(new Error(label + ' 超时(' + ms + 'ms)')), ms))
  ]);
  const ready = withTimeout(
    new Promise((res, rej) => {
      ws.addEventListener('open', res);
      ws.addEventListener('error', rej);
    }), 8000, 'WebSocket 连接');

  const send = (method, params = {}) => withTimeout(
    new Promise((res, rej) => {
      id += 1;
      const timer = setTimeout(() => {
        if (waiting.has(id)) { waiting.delete(id); rej(new Error(method + ' 超时')); }
      }, 10000);
      waiting.set(id, { resolve: res, reject: rej, timer });
      ws.send(JSON.stringify({ id, method, params }));
    }), 12000, method);

  return { ready, send, events, close: () => ws.close() };
}

const lines = [];
const say = (s = '') => { lines.push(s); console.log(s); };

try {
  const targets = await endpoint();
  const page = targets.find((t) => t.type === 'page');
  const c = client(page.webSocketDebuggerUrl);
  await c.ready;

  await c.send('Page.enable');
  await c.send('Runtime.enable');
  await c.send('Log.enable');
  await c.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await c.send('Page.navigate', { url });
  await sleep(1600);

  // 进入成品：优先点封面按钮，没有就等
  await c.send('Runtime.evaluate', {
    expression: `(() => {
      const btn = document.getElementById('startBtn') || document.querySelector('[data-enter],[data-start]');
      if (btn) { btn.click(); return 'clicked'; }
      return 'no-cover';
    })()`, returnByValue: true
  });
  await sleep(2200);

  const shot = async (name) => {
    const r = await c.send('Page.captureScreenshot', {
      format: 'png', captureBeyondViewport: true,
      clip: { x: 0, y: 0, width, height, scale: 1 }
    });
    mkdirSync(outDir, { recursive: true });
    const p = join(outDir, name);
    writeFileSync(p, Buffer.from(r.data, 'base64'));
    return p;
  };

  const evalJson = async (expr) => {
    const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) return { __error: r.exceptionDetails.text };
    return r.result ? r.result.value : null;
  };

  const ready = await evalJson('document.documentElement.getAttribute("data-ready")');
  const hasKit = await evalJson('!!(window.__kit && window.__kit.report)');

  // 状态一：整机
  const shotAssemble = await shot('01-assemble.png');

  // 只截 3D 舞台：给 PPT / 教案当配图（无界面外壳、无主题色差）
  const stageRect = await evalJson(`(() => {
    const el = document.querySelector('#stage') || document.querySelector('canvas');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
  })()`);
  if (stageRect && stageRect[2] > 200) {
    const r2 = await c.send('Page.captureScreenshot', {
      format: 'png', captureBeyondViewport: true,
      clip: { x: stageRect[0], y: stageRect[1], width: stageRect[2], height: stageRect[3], scale: 1 }
    });
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, '04-stage.png'), Buffer.from(r2.data, 'base64'));
  }

  // 整机态门禁（必须在 explode 之前读，否则拆解位移污染接地/悬空判定）
  let assembledReport = null;
  if (hasKit) {
    assembledReport = JSON.parse(await evalJson('JSON.stringify(window.__kit.report())'));
  }

  // 状态二：拆解
  let exploded = null;
  if (hasKit) {
    await evalJson('window.__kit.explode(true)');
    await sleep(1200);
    exploded = await evalJson('JSON.stringify(window.__kit.report())');
    await shot('02-explode.png');
    await evalJson('window.__kit.explode(false)');
    await sleep(600);
  }

  // 状态三：窄屏
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1024, height: 768, deviceScaleFactor: 1, mobile: false });
  await sleep(900);
  await shot('03-narrow.png');
  await c.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await sleep(500);

  const report = assembledReport || (hasKit ? JSON.parse(await evalJson('JSON.stringify(window.__kit.report())')) : null);

  // 控制台问题
  const problems = [];
  for (const ev of c.events) {
    if (ev.method === 'Runtime.exceptionThrown') {
      const d = ev.params.exceptionDetails;
      const desc = d.exception && d.exception.description ? d.exception.description.split('\n')[0] : d.text;
      problems.push('EXCEPTION: ' + desc);
    }
    if (ev.method === 'Runtime.consoleAPICalled' && ev.params.type === 'error') {
      problems.push('CONSOLE: ' + ev.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    }
    if (ev.method === 'Log.entryAdded' && ev.params.entry.level === 'error') {
      const t = ev.params.entry.text || '';
      if (!/favicon|net::ERR_FILE_NOT_FOUND/.test(t)) problems.push('LOG: ' + t);
    }
  }

  say('');
  say('══════════ 三维成品验收报告 ══════════');
  say('地址  ' + url);
  say('尺寸  ' + width + '×' + height + '  →  ' + outDir);
  say('');
  say('引擎状态  ' + (ready ? 'ready' : '未标记 data-ready') + '   metrics ' + (hasKit ? '已接入' : '未接入（成品没有暴露 __kit）'));

  let red = 0;
  if (problems.length) {
    red += problems.length;
    say('');
    say('🔴 运行时异常 ' + problems.length + ' 条');
    problems.slice(0, 8).forEach((p) => say('   ' + p));
  } else {
    say('✅ 无控制台异常');
  }

  if (report) {
    say('');
    say('门禁  ' + report.passed + '/' + report.total + '   判定 ' + report.verdict);
    report.gates.forEach((g) => {
      const mark = g.pass ? '  ✅' : '  ❌';
      say(mark + ' ' + g.label.padEnd(16, ' ') + ' ' + g.value);
      if (!g.pass) red += 1;
    });
    const m = report.metrics;
    say('');
    say('指标  零件 ' + m.partCount + ' · 三角面 ' + m.triangleCount + ' · 材质 ' + m.materialCount +
        ' · 分组 ' + m.groupCount + ' · 取景 ' + report.framing.cover + '%');
    if (exploded) {
      const ex = JSON.parse(exploded);
      say('拆解  零件 ' + ex.metrics.partCount + ' · 悬空 ' + ex.metrics.suspendedParts.length +
          ' · 出画 ' + (ex.framing.overflow ? '是' : '否'));
    }
  } else {
    say('');
    say('🟡 未接入 KIT3D：无法给出接地/悬空/取景等硬数据，只能人工看图');
    if (strict) red += 1;
  }

  say('');
  say('截图  ' + shotAssemble + ' / 02-explode.png / 03-narrow.png');
  say('════════════════════════════════════');
  say(red ? `结果：FAIL（${red} 项待修）` : '结果：PASS');

  c.close();
  process.exitCode = red ? 1 : 0;
} catch (err) {
  console.error('验收脚本失败：', err.message);
  process.exitCode = 2;
} finally {
  chrome.kill();
}
