/* ============================================================================
 * 宇宙尺度视图（v6）：地月系 → 太阳系 → 银河系（Canvas 2D 实时运算绘制）
 *   - 轨道物理：八大行星 + 月球按开普勒方程（真实半长轴 / 偏心率 / 公转周期）实时求解位置；
 *     地球自西向东绕日公转，决定了地面视角的太阳方位与四季（平台日照系统与其时间同步）
 *   - 默认时间基准 J2000，按「天/秒」推进（默认 4 天/秒 × 速度滑块），可看到行星真实相对运动
 *   - 行星 / 月球 / 太阳贴图：public/sky/planets/*.png（scripts/make_planets.py 程序化生成并着色）
 *   - 银河系：4 条旋臂 + 核球 + 盘面共 ~2000 颗恒星，按半径差异角速度旋转（内快外慢）；
 *     太阳位于距银心 2.6 万光年处，随旋臂公转
 *   - 接口：window.__twinCosmos { enter, exit, zoomTo, getBodies, state }，其中 getBodies() 返回
 *     地球 / 月球 / 太阳在屏幕上的位置与半径，供后续「星舰地月飞行」任务动画使用
 * ========================================================================== */
import * as Cesium from 'cesium';

const KM_PER_AU = 1.495978707e8;
const KM_PER_LY = 9.4607e12;
const GALAXY_R_KM = 4.7e17; // 银河系可视半径（约 5 万光年）
const LN_MIN = Math.log(4.2e5); // 地月系最近：约 42 万 km
const LN_MAX = Math.log(1.02e18); // 最远：约 1.08 亿光年视角，银河系完整呈现
const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);
const SIM_EPOCH_MS = Date.UTC(2026, 11, 24, 12, 0, 0);

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/* 行星轨道根数（J2000）：a (AU), e, 周期 (天), 近日点经度 ω (deg), J2000 平近点角 M0 (deg), 颜色 */
const PLANETS = [
  { id: 'mercury', name: '水星', a: 0.3871, e: 0.2056, T: 87.97, w: 77.46, M0: 174.8, minR: 4.2, col: '#c9c2b8' },
  { id: 'venus', name: '金星', a: 0.7233, e: 0.0068, T: 224.7, w: 131.6, M0: 50.4, minR: 5.6, col: '#f0d9a0' },
  { id: 'earth', name: '地球', a: 1.0, e: 0.0167, T: 365.256, w: 102.9, M0: 357.5, minR: 6.2, col: '#7fc3ff' },
  { id: 'mars', name: '火星', a: 1.5237, e: 0.0934, T: 686.98, w: 336.1, M0: 19.4, minR: 5.6, col: '#ff8a5a' },
  { id: 'jupiter', name: '木星', a: 5.2029, e: 0.0484, T: 4332.6, w: 14.75, M0: 20.0, minR: 11, col: '#f2c48a' },
  { id: 'saturn', name: '土星', a: 9.537, e: 0.0539, T: 10759.2, w: 92.4, M0: 317.0, minR: 12.5, col: '#f3ddb0' },
  { id: 'uranus', name: '天王星', a: 19.19, e: 0.0473, T: 30685, w: 170.96, M0: 142.2, minR: 7.5, col: '#9fe2ea' },
  { id: 'neptune', name: '海王星', a: 30.07, e: 0.0086, T: 60190, w: 44.97, M0: 256.2, minR: 7.5, col: '#6f95ff' },
];
const MOON_T = 27.3217;

function solveKepler(M, e) {
  let E = M + e * Math.sin(M) * (1 + e * Math.cos(M));
  for (let i = 0; i < 5; i += 1) {
    const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= d;
    if (Math.abs(d) < 1e-7) break;
  }
  return E;
}

/* 返回日心黄道坐标（km） */
function planetPos(p, days) {
  const M = ((p.M0 * Math.PI) / 180 + (days / p.T) * Math.PI * 2) % (Math.PI * 2);
  const E = solveKepler(M, p.e);
  const xv = p.a * KM_PER_AU * (Math.cos(E) - p.e);
  const yv = p.a * KM_PER_AU * Math.sqrt(1 - p.e * p.e) * Math.sin(E);
  const w = (p.w * Math.PI) / 180;
  return { x: xv * Math.cos(w) - yv * Math.sin(w), y: xv * Math.sin(w) + yv * Math.cos(w) };
}

/* 旋臂 / 盘面 / 核球粒子（r ∈ [0,1] 归一化银心距） */
function buildGalaxy() {
  const rnd = rng(20261224);
  const parts = [];
  // 4 条主旋臂（对数螺线 + 散点云）
  for (let arm = 0; arm < 4; arm += 1) {
    for (let i = 0; i < 430; i += 1) {
      const r = 0.10 + 0.92 * Math.pow(rnd(), 0.72);
      const spread = (rnd() + rnd() + rnd() - 1.5) * 0.26 * (0.55 + r);
      const th = (arm * Math.PI) / 2 + r * 3.6 + spread;
      const rr = r + (rnd() - 0.5) * 0.045;
      const t = clamp((rr - 0.2) / 0.75, 0, 1);
      const warm = [255, 214, 160];
      const blue = [176, 208, 255];
      const pink = [255, 170, 210];
      const k = rnd();
      let c = k < 0.14 ? pink : blue.map((v, j) => Math.round(warm[j] + (v - warm[j]) * t));
      parts.push({ r: Math.max(0.04, rr), th, size: 0.65 + rnd() * 1.25, a: 0.35 + rnd() * 0.6, c: c.join(',') });
    }
  }
  // 盘面弥散恒星
  for (let i = 0; i < 520; i += 1) {
    const r = 0.06 + Math.sqrt(rnd()) * 0.96;
    parts.push({ r, th: rnd() * Math.PI * 2, size: 0.5 + rnd() * 0.9, a: 0.18 + rnd() * 0.35, c: '190,210,255' });
  }
  // 核球（偏暖黄）
  for (let i = 0; i < 300; i += 1) {
    const r = 0.2 * Math.pow(rnd(), 1.7);
    parts.push({ r: Math.max(0.004, r), th: rnd() * Math.PI * 2, size: 0.8 + rnd() * 1.4, a: 0.45 + rnd() * 0.5, c: '255,224,170' });
  }
  return parts;
}

/* 小行星带 */
function buildAsteroids() {
  const rnd = rng(88);
  const out = [];
  for (let i = 0; i < 420; i += 1) {
    const a = 2.15 + rnd() * 1.15;
    out.push({ a, akm: a * KM_PER_AU, th0: rnd() * Math.PI * 2, w: (Math.PI * 2) / (365.256 * Math.pow(a, 1.5)), s: 0.5 + rnd() * 0.8, al: 0.3 + rnd() * 0.45 });
  }
  return out;
}

export function createCosmos({ rootEl, skyBase, onState, onExit, getSpeed }) {
  const cv = document.createElement('canvas');
  cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;z-index:4;display:none;background:#01030a;outline:none;';
  cv.tabIndex = 0;
  rootEl.appendChild(cv);
  const ctx = cv.getContext('2d');

  let active = false;
  let disposed = false;
  let W = 1280;
  let H = 760;
  let dpr = 1;
  let lnR = Math.log(4.6e5);
  let targetLn = lnR;
  let simDays = (SIM_EPOCH_MS - J2000_MS) / 86400000;
  let tAnim = 0;
  let lastNow = performance.now();
  let raf = 0;
  let lastBodies = null;

  const galaxy = buildGalaxy();
  const asteroids = buildAsteroids();
  const stars = [];
  {
    const rnd = rng(4242);
    for (let i = 0; i < 620; i += 1) {
      stars.push({ x: rnd(), y: rnd(), r: 0.4 + rnd() * rnd() * 1.6, a: 0.25 + rnd() * 0.65, ph: rnd() * 6.283, c: rnd() < 0.2 ? '255,225,190' : rnd() < 0.5 ? '190,215,255' : '255,255,255' });
    }
  }

  const imgs = {};
  const PLANET_IDS = ['sun', 'mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];
  function loadImages() {
    PLANET_IDS.forEach((id) => {
      const im = new Image();
      im.onload = () => {
        imgs[id] = im;
      };
      im.src = `${skyBase}planets/${id}.png`;
    });
  }
  loadImages();

  function resize() {
    const w = rootEl.clientWidth || window.innerWidth || 1280;
    const h = rootEl.clientHeight || window.innerHeight || 720;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = w;
    H = h;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /* ---------------------------- 交互：滚轮缩放 ---------------------------- */
  function onWheel(e) {
    if (!active) return;
    e.preventDefault();
    e.stopPropagation();
    const dir = e.deltaY > 0 ? 1 : -1;
    const step = 0.40;
    const next = clamp(targetLn + dir * step, LN_MIN, LN_MAX);
    if (dir < 0 && targetLn <= LN_MIN + 0.01) {
      // 已缩放到地月系最近仍继续放大 → 回到 Cesium 地球视角
      exit(true);
      return;
    }
    targetLn = next;
  }
  cv.addEventListener('wheel', onWheel, { passive: false });
  cv.addEventListener('mousedown', (e) => e.stopPropagation());

  function stateInfo() {
    const R = Math.exp(lnR);
    let level = '地月系';
    if (R > 5.2e17) level = '银河系';
    else if (R > 6e13) level = '星际空间 / 奥尔特云';
    else if (R > 6e9) level = '太阳系';
    else if (R > 2.4e6) level = '内太阳系';
    let dist;
    if (R < 1e7) dist = `${Math.round(R).toLocaleString('en-US')} km`;
    else if (R < 3e12) dist = `${(R / KM_PER_AU).toFixed(R < 1e9 ? 3 : 1)} AU`;
    else dist = `${(R / KM_PER_LY).toFixed(2)} 光年`;
    let phase = 'day';
    const days = ((simDays % 365.256) + 365.256) % 365.256;
    if (days < 88) phase = '春分 → 夏至';
    else if (days < 180) phase = '夏至 → 秋分';
    else if (days < 270) phase = '秋分 → 冬至';
    else phase = '冬至 → 春分';
    return { level, dist, lnR, R, era: phase, daysPerSec };
  }
  let daysPerSec = 4.0;
  function emit() {
    if (onState) onState(active, stateInfo());
  }

  function enter(km) {
    if (disposed || active) return;
    active = true;
    resize();
    cv.style.display = 'block';
    const start = km ? Math.log(km) : Math.log(4.6e5);
    lnR = start;
    targetLn = start;
    lastNow = performance.now();
    try {
      cv.focus({ preventScroll: true });
    } catch (e) {
      /* ignore */
    }
    emit();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }
  function exit(toCesium) {
    if (!active) return;
    active = false;
    cancelAnimationFrame(raf);
    cv.style.display = 'none';
    emit();
    if (toCesium && onExit) onExit();
  }
  function zoomTo(km) {
    if (disposed) return;
    if (!active) enter(km);
    else targetLn = clamp(Math.log(km), LN_MIN, LN_MAX);
    emit();
  }

  /* ------------------------------- 绘图工具 ------------------------------- */
  function drawSprite(id, x, y, r, glow) {
    const im = imgs[id];
    if (glow) {
      const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * glow.r);
      g.addColorStop(0, glow.c0);
      g.addColorStop(1, glow.c1);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r * glow.r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (im) {
      ctx.drawImage(im, x - r, y - r, r * 2, r * 2);
    } else {
      ctx.fillStyle = '#cfd8e6';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function label(text, x, y, color, align, size) {
    ctx.font = `${size || 12}px "Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif`;
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(2,6,16,0.72)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color || 'rgba(224,236,255,0.92)';
    ctx.fillText(text, x, y);
  }

  function drawStars(R) {
    for (let i = 0; i < stars.length; i += 1) {
      const s = stars[i];
      const tw = 0.72 + 0.28 * Math.sin(tAnim * 1.6 + s.ph);
      ctx.fillStyle = `rgba(${s.c},${(s.a * tw).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // 银河带（低对比度斜向柔光）
    if (R < 2e15) {
      ctx.save();
      ctx.translate(W * 0.5, H * 0.5);
      ctx.rotate(-0.62);
      const g = ctx.createLinearGradient(0, -H * 0.26, 0, H * 0.26);
      g.addColorStop(0, 'rgba(70,100,160,0)');
      g.addColorStop(0.42, 'rgba(90,120,180,0.07)');
      g.addColorStop(0.5, 'rgba(180,190,220,0.12)');
      g.addColorStop(0.58, 'rgba(90,120,180,0.07)');
      g.addColorStop(1, 'rgba(70,100,160,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-W, -H * 0.26, W * 2, H * 0.52);
      ctx.restore();
    }
  }

  function drawGalaxy(R, cx, cy) {
    const ga = smooth(Math.log(1.1e17), Math.log(3.0e17), Math.log(R));
    if (ga <= 0.001) return;
    const ppk = (Math.min(W, H) * 0.42) / R;
    const Rg = GALAXY_R_KM * ppk; // 银河系半径（像素）
    const spin = tAnim * 0.055 * speedFactor();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = ga;
    // 核球辉光
    const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(Rg * 0.34, 20));
    cg.addColorStop(0, 'rgba(255,240,210,0.92)');
    cg.addColorStop(0.18, 'rgba(255,214,150,0.55)');
    cg.addColorStop(0.45, 'rgba(210,150,90,0.20)');
    cg.addColorStop(1, 'rgba(120,90,60,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(Rg * 0.34, 20), 0, Math.PI * 2);
    ctx.fill();
    // 盘面柔光
    const dg = ctx.createRadialGradient(cx, cy, Rg * 0.08, cx, cy, Rg * 1.05);
    dg.addColorStop(0, 'rgba(190,200,255,0.16)');
    dg.addColorStop(0.6, 'rgba(120,150,230,0.07)');
    dg.addColorStop(1, 'rgba(60,90,180,0)');
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.arc(cx, cy, Rg * 1.05, 0, Math.PI * 2);
    ctx.fill();
    // 恒星粒子（内快外慢差动旋转）
    for (let i = 0; i < galaxy.length; i += 1) {
      const p = galaxy[i];
      const w = 0.60 + 2.0 / (0.30 + p.r * 2.4);
      const th = p.th + spin * w;
      const x = cx + Math.cos(th) * p.r * Rg;
      const y = cy + Math.sin(th) * p.r * Rg * 0.94;
      const sz = Math.max(0.55, p.size * clamp(Rg / 240, 0.7, 2.2));
      ctx.fillStyle = `rgba(${p.c},${p.a})`;
      ctx.beginPath();
      ctx.arc(x, y, sz, 0, Math.PI * 2);
      ctx.fill();
    }
    // 太阳公转轨道 + 太阳位置（距银心 2.6 万光年 ≈ 0.55 R）
    const rSun = 0.55;
    const wSun = 0.60 + 2.0 / (0.30 + rSun * 2.4);
    const thSun = 0.9 + spin * wSun;
    ctx.strokeStyle = 'rgba(255,226,150,0.30)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.arc(cx, cy, rSun * Rg, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    const sx = cx + Math.cos(thSun) * rSun * Rg;
    const sy = cy + Math.sin(thSun) * rSun * Rg * 0.94;
    ctx.restore();
    // 太阳标记（不叠加发光混合）
    ctx.save();
    ctx.globalAlpha = ga;
    const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 14);
    sg.addColorStop(0, 'rgba(255,246,200,0.95)');
    sg.addColorStop(0.35, 'rgba(255,210,110,0.55)');
    sg.addColorStop(1, 'rgba(255,180,60,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sx, sy, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff6cf';
    ctx.beginPath();
    ctx.arc(sx, sy, 2.6, 0, Math.PI * 2);
    ctx.fill();
    label('太阳系（我们在这里）', sx + 10, sy - 12, 'rgba(255,238,190,0.95)', 'left', 12);
    label('银河系 · 棒旋星系 · 直径约 10 万光年', cx, cy - Rg - 18, 'rgba(210,228,255,0.9)', 'center', 15);
    label('银心 · 人马座 A*', cx, cy + Rg * 0.12 + 16, 'rgba(255,224,170,0.8)', 'center', 11);
    label('太阳公转周期 ≈ 2.25 亿年', cx, cy + Rg + 20, 'rgba(180,204,235,0.75)', 'center', 11);
    ctx.restore();
  }

  function speedFactor() {
    const hs = getSpeed ? getSpeed() : 0.18;
    return clamp(hs / 0.18, 0.15, 6.5);
  }

  /* --------------------------------- 主渲染 --------------------------------- */
  function drawSolar(R, cx, cy, earthPos, sunScreenY) {
    const ppk = (Math.min(W, H) * 0.42) / R;
    const flat = 0.46; // 俯视黄道面的透视压扁系数
    const sx = cx - earthPos.x * 0; // 太阳屏幕位置：中心（过渡阶段由调用方给出）
    void sx;
    // 小行星带
    if (R > 2.4e8 && R < 2.2e10) {
      const aSt = simDays * (Math.PI * 2);
      for (let i = 0; i < asteroids.length; i += 1) {
        const a = asteroids[i];
        const th = a.th0 + aSt / (365.256 * Math.pow(a.a, 1.5));
        const x = cx + Math.cos(th) * a.akm * ppk;
        const y = cy + Math.sin(th) * a.akm * ppk * flat;
        if (x < -10 || x > W + 10 || y < -10 || y > H + 10) continue;
        ctx.fillStyle = `rgba(200,190,175,${a.al})`;
        ctx.beginPath();
        ctx.arc(x, y, a.s * clamp(R / 1.5e9, 0.7, 1.5), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // 行星轨道 + 行星
    const bodies = [];
    for (let i = 0; i < PLANETS.length; i += 1) {
      const p = PLANETS[i];
      const aKm = p.a * KM_PER_AU;
      const orbitAlpha = clamp(0.34 - Math.log10(R / 1e8) * 0.06, 0.10, 0.34);
      const w = (p.w * Math.PI) / 180;
      // 椭圆轨道线（中心在太阳，近日点方向 w，半长轴 a，半短轴 b）
      ctx.strokeStyle = `rgba(140,180,255,${orbitAlpha.toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      const bKm = aKm * Math.sqrt(1 - p.e * p.e);
      for (let s = 0; s <= 72; s += 1) {
        const th = (s / 72) * Math.PI * 2;
        const ex = aKm * Math.cos(th) - p.e * aKm;
        const ey = bKm * Math.sin(th);
        const x = cx + (ex * Math.cos(w) - ey * Math.sin(w)) * ppk;
        const y = cy + (ex * Math.sin(w) + ey * Math.cos(w)) * ppk * flat;
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      const pos = planetPos(p, simDays);
      const x = cx + pos.x * ppk;
      const y = cy + pos.y * ppk * flat;
      const trueR = ({ mercury: 2440, venus: 6052, earth: 6371, mars: 3390, jupiter: 69911, saturn: 58232, uranus: 25362, neptune: 24622 })[p.id];
      const rr = Math.max(p.minR, trueR * ppk * 9);
      bodies.push({ p, x, y, r: rr, pos });
    }
    // 太阳（画在中心，带大范围光晕）
    const sunR = Math.max(17, 696000 * ppk * 6);
    drawSprite('sun', cx, cy, sunR, { r: 3.6, c0: 'rgba(255,210,120,0.55)', c1: 'rgba(255,150,60,0)' });
    label('太阳', cx, cy + sunR + 14, 'rgba(255,232,170,0.95)', 'center', 12);
    // 行星（由内到外）
    for (let i = 0; i < bodies.length; i += 1) {
      const b = bodies[i];
      if (b.x < -60 || b.x > W + 60 || b.y < -60 || b.y > H + 60) continue;
      drawSprite(b.p.id, b.x, b.y, b.r, b.p.id === 'earth' ? { r: 3.2, c0: 'rgba(110,180,255,0.55)', c1: 'rgba(60,120,255,0)' } : { r: 2.2, c0: 'rgba(255,255,255,0.18)', c1: 'rgba(255,255,255,0)' });
      if (i === 2) {
        // 地球旁的小月亮
        const ma = (simDays / MOON_T) * Math.PI * 2;
        const mDist = 384400 * ppk;
        const mx = b.x + Math.cos(ma) * Math.max(mDist, b.r + 6);
        const my = b.y + Math.sin(ma) * Math.max(mDist, b.r + 6) * 0.7;
        ctx.fillStyle = 'rgba(225,225,220,0.95)';
        ctx.beginPath();
        ctx.arc(mx, my, Math.max(1.6, b.r * 0.28), 0, Math.PI * 2);
        ctx.fill();
      }
      const ly = b.y - b.r - 10;
      label(b.p.name, b.x, ly, b.p.col, 'center', 12);
    }
    // 标签避让：内行星拥挤时交错高度
    return { sunR, flat };
  }

  function drawEarthMoon(R, cx, cy, earthPos) {
    const ppk = (Math.min(W, H) * 0.42) / R;
    const flat = 0.60;
    const ex = cx - earthPos.x * ppk;
    const ey = cy - earthPos.y * ppk * flat;
    // 月球轨道（真实半径 384,400 km）
    const mDist = 384400 * ppk;
    ctx.strokeStyle = 'rgba(150,190,255,0.36)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.ellipse(ex, ey, mDist, mDist * flat, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // 地球
    const eR = Math.max(9, 6371 * ppk * 9);
    drawSprite('earth', ex, ey, eR, { r: 2.1, c0: 'rgba(110,180,255,0.42)', c1: 'rgba(50,110,255,0)' });
    label('地球', ex, ey + eR + 16, 'rgba(170,214,255,0.98)', 'center', 13);
    // 月球
    const ma = (simDays / MOON_T) * Math.PI * 2 + 0.6;
    const mx = ex + Math.cos(ma) * mDist * 1.0;
    const my = ey + Math.sin(ma) * mDist * flat;
    const mR = Math.max(5, 1737 * ppk * 9);
    drawSprite('moon', mx, my, mR, { r: 2.4, c0: 'rgba(220,230,255,0.28)', c1: 'rgba(200,220,255,0)' });
    label('月球', mx, my - mR - 12, 'rgba(232,238,248,0.95)', 'center', 12);
    // 地月连线距离标注 + 阳光方向
    ctx.strokeStyle = 'rgba(255,230,160,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(mx, my);
    ctx.stroke();
    label('地月距离 384,400 km（示意）', (ex + mx) / 2, (ey + my) / 2 - 10, 'rgba(170,196,230,0.72)', 'center', 11);
    // 来自太阳方向的阳光（地球左上方淡金色射线）
    const ang = -2.42;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(ex + Math.cos(ang) * W * 0.7, ey + Math.sin(ang) * W * 0.7, ex, ey);
    g.addColorStop(0, 'rgba(255,215,130,0.0)');
    g.addColorStop(0.7, 'rgba(255,215,130,0.10)');
    g.addColorStop(1, 'rgba(255,230,170,0.22)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(ex + Math.cos(ang - 0.08) * W, ey + Math.sin(ang - 0.08) * W);
    ctx.lineTo(ex + Math.cos(ang + 0.08) * W, ey + Math.sin(ang + 0.08) * W);
    ctx.lineTo(ex + Math.cos(ang + 0.05) * eR, ey + Math.sin(ang + 0.05) * eR);
    ctx.lineTo(ex + Math.cos(ang - 0.05) * eR, ey + Math.sin(ang - 0.05) * eR);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    label('☀ 阳光（来自 1 AU 外的太阳）', ex + Math.cos(ang) * W * 0.30, ey + Math.sin(ang) * W * 0.30, 'rgba(255,224,160,0.72)', 'center', 11);
    return { earth: { x: ex, y: ey, r: eR }, moon: { x: mx, y: my, r: mR, orbit: mDist } };
  }

  function draw(dt) {
    ctx.clearRect(0, 0, W, H);
    // 深空底色
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.5, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    bg.addColorStop(0, '#050a18');
    bg.addColorStop(1, '#010206');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const R = Math.exp(lnR);
    const cx = W * 0.5;
    const cy = H * 0.5;
    drawStars(R);

    const earthPos = planetPos(PLANETS[2], simDays);
    const galaxyAlpha = smooth(Math.log(1.1e17), Math.log(3.0e17), lnR);
    if (galaxyAlpha > 0.001) drawGalaxy(R, cx, cy);

    // 黄道坐标系原点由地心平滑过渡到日心：lnR 1.6e6 → 1.4e8 km
    const s = smooth(Math.log(1.6e6), Math.log(1.5e8), lnR);
    // 世界坐标（以太阳为原点 km）：屏幕点 = center + (P - C) * ppk
    // C = earthPos * (1 - s)（s=0 时 C=earthPos 即地心视角；s=1 时 C=0 即日心视角）
    const Cx = earthPos.x * (1 - s);
    const Cy = earthPos.y * (1 - s);
    void Cx;
    void Cy;

    let out = { earth: null, moon: null, sun: null };
    // —— 日心 / 地心合成：把太阳与行星都按 (P - C) 投影
    const ppk = (Math.min(W, H) * 0.42) / R;
    const flat = 0.46 + 0.14 * (1 - s);
    // 轨道线（当 s>0.15 才画，否则地月系视图里地球轨道巨大且无意义）
    const solarAlpha = clamp((s - 0.10) * 1.6, 0, 1) * (1 - galaxyAlpha);
    if (s > 0.12 && solarAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = solarAlpha;
      const bodies = [];
      for (let i = 0; i < PLANETS.length; i += 1) {
        const p = PLANETS[i];
        const aKm = p.a * KM_PER_AU;
        const alpha = clamp(0.36 - Math.log10(Math.max(R, 1) / 1e8) * 0.055, 0.10, 0.36);
        ctx.strokeStyle = `rgba(140,180,255,${(alpha * clamp((s - 0.1) * 3, 0, 1)).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        const bKm = aKm * Math.sqrt(1 - p.e * p.e);
        const w = (p.w * Math.PI) / 180;
        for (let k = 0; k <= 84; k += 1) {
          const th = (k / 84) * Math.PI * 2;
          const ex = aKm * Math.cos(th) - p.e * aKm;
          const ey = bKm * Math.sin(th);
          const wx = ex * Math.cos(w) - ey * Math.sin(w);
          const wy = ex * Math.sin(w) + ey * Math.cos(w);
          const x = cx + (wx - Cx) * ppk;
          const y = cy + (wy - Cy) * ppk * flat;
          if (k === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        const pos = planetPos(p, simDays);
        bodies.push({ p, pos, x: cx + (pos.x - Cx) * ppk, y: cy + (pos.y - Cy) * ppk * flat });
      }
      // 小行星带
      if (R > 2.4e8 && R < 2.2e10) {
        for (let i = 0; i < asteroids.length; i += 1) {
          const a = asteroids[i];
          const th = a.th0 + (simDays / (365.256 * Math.pow(a.a, 1.5))) * Math.PI * 2;
          const x = cx + (Math.cos(th) * a.akm - Cx) * ppk;
          const y = cy + (Math.sin(th) * a.akm - Cy) * ppk * flat;
          if (x < -8 || x > W + 8 || y < -8 || y > H + 8) continue;
          ctx.fillStyle = `rgba(200,190,175,${(a.al * clamp((s - 0.1) * 3, 0, 1)).toFixed(3)})`;
          ctx.fillRect(x, y, a.s, a.s);
        }
      }
      // 太阳
      const sunX = cx + (0 - Cx) * ppk;
      const sunY = cy + (0 - Cy) * ppk * flat;
      const sunR = Math.max(17, 696000 * ppk * 6);
      drawSprite('sun', sunX, sunY, sunR, { r: 3.6, c0: 'rgba(255,210,120,0.55)', c1: 'rgba(255,150,60,0)' });
      if (sunX > -80 && sunX < W + 80) label('太阳', sunX, sunY + sunR + 14, 'rgba(255,232,170,0.95)', 'center', 12);
      out.sun = { x: sunX, y: sunY, r: sunR };
      // 行星
      for (let i = 0; i < bodies.length; i += 1) {
        const b = bodies[i];
        if (b.x < -70 || b.x > W + 70 || b.y < -70 || b.y > H + 70) continue;
        const trueR = ({ mercury: 2440, venus: 6052, earth: 6371, mars: 3390, jupiter: 69911, saturn: 58232, uranus: 25362, neptune: 24622 })[b.p.id];
        // 近地月系视图：真实比例 ×9 并随距离增大；行星系视图：最小可见半径
        const rr = Math.max(b.p.minR * (s < 0.5 ? 0.85 + s * 0.3 : 1), trueR * ppk * 9);
        const scaleIn = clamp((s - 0.12) * 4, 0, 1);
        ctx.save();
        ctx.globalAlpha = scaleIn * solarAlpha;
        drawSprite(
          b.p.id,
          b.x,
          b.y,
          rr,
          b.p.id === 'earth'
            ? { r: 3.0, c0: 'rgba(110,180,255,0.50)', c1: 'rgba(60,120,255,0)' }
            : { r: 2.1, c0: 'rgba(255,255,255,0.16)', c1: 'rgba(255,255,255,0)' }
        );
        // 地月系：画出地球卫星轨道与月球
        if (b.p.id === 'earth') {
          const mDist = 384400 * ppk;
          if (mDist > rr + 4) {
            ctx.strokeStyle = 'rgba(150,190,255,0.30)';
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 5]);
            ctx.beginPath();
            ctx.ellipse(b.x, b.y, mDist, mDist * 0.62, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            const ma = (simDays / MOON_T) * Math.PI * 2 + 0.6;
            const mx = b.x + Math.cos(ma) * mDist;
            const my = b.y + Math.sin(ma) * mDist * 0.62;
            const mr = Math.max(2.6, Math.min(14, 1737 * ppk * 9));
            drawSprite('moon', mx, my, mr, { r: 2.2, c0: 'rgba(220,230,255,0.25)', c1: 'rgba(200,220,255,0)' });
            out.moon = { x: mx, y: my, r: mr, orbit: mDist };
            if (s < 0.45) label('月球', mx, my - mr - 11, 'rgba(232,238,248,0.92)', 'center', 11);
          }
        }
        label(b.p.name, b.x, b.y - rr - 10, b.p.col, 'center', 12);
        ctx.restore();
        if (b.p.id === 'earth') out.earth = { x: b.x, y: b.y, r: rr };
      }
      ctx.restore();
    }

    // 地月系近景（s 很小）：放大地球 / 月球 / 月球轨道 / 阳光标注
    if (s < 0.35 && galaxyAlpha < 0.01) {
      ctx.save();
      ctx.globalAlpha = clamp(1 - s / 0.35, 0, 1);
      const ppk2 = (Math.min(W, H) * 0.42) / R;
      const ex = cx + (earthPos.x - Cx) * ppk2;
      const ey = cy + (earthPos.y - Cy) * ppk2 * flat;
      const eR = Math.max(10, 6371 * ppk2 * 9);
      const mDist = 384400 * ppk2;
      // 地球重绘（覆盖小地球）与月球轨道
      ctx.strokeStyle = 'rgba(150,190,255,0.38)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.ellipse(ex, ey, mDist, mDist * 0.62, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      drawSprite('earth', ex, ey, eR, { r: 2.05, c0: 'rgba(110,180,255,0.42)', c1: 'rgba(50,110,255,0)' });
      const ma = (simDays / MOON_T) * Math.PI * 2 + 0.6;
      const mx = ex + Math.cos(ma) * mDist;
      const my = ey + Math.sin(ma) * mDist * 0.62;
      const mR = Math.max(6, Math.min(34, 1737 * ppk2 * 9));
      ctx.strokeStyle = 'rgba(255,230,160,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(mx, my);
      ctx.stroke();
      drawSprite('moon', mx, my, mR, { r: 2.4, c0: 'rgba(220,230,255,0.28)', c1: 'rgba(200,220,255,0)' });
      label('地球', ex, ey + eR + 17, 'rgba(170,214,255,0.98)', 'center', 13);
      label('月球', mx, my - mR - 13, 'rgba(232,238,248,0.95)', 'center', 12);
      label('地月距离 384,400 km（示意）', (ex + mx) / 2, (ey + my) / 2 + 13, 'rgba(170,196,230,0.72)', 'center', 11);
      // 阳光方向（来自左上方）
      const ang = -2.42;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createLinearGradient(ex + Math.cos(ang) * W * 0.7, ey + Math.sin(ang) * W * 0.7, ex, ey);
      g.addColorStop(0, 'rgba(255,215,130,0.0)');
      g.addColorStop(0.7, 'rgba(255,215,130,0.10)');
      g.addColorStop(1, 'rgba(255,230,170,0.22)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(ex + Math.cos(ang - 0.07) * W, ey + Math.sin(ang - 0.07) * W);
      ctx.lineTo(ex + Math.cos(ang + 0.07) * W, ey + Math.sin(ang + 0.07) * W);
      ctx.lineTo(ex + Math.cos(ang + 0.04) * eR, ey + Math.sin(ang + 0.04) * eR);
      ctx.lineTo(ex + Math.cos(ang - 0.04) * eR, ey + Math.sin(ang - 0.04) * eR);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      label('☀ 阳光来自 1 AU 外的太阳', ex + Math.cos(ang) * W * 0.28, ey + Math.sin(ang) * W * 0.28, 'rgba(255,224,160,0.72)', 'center', 11);
      out.earth = { x: ex, y: ey, r: eR };
      out.moon = { x: mx, y: my, r: mR, orbit: mDist };
      ctx.restore();
    }

    // 过渡区（地月系 -> 行星系）太阳在远处的方向提示
    if (s >= 0.02 && s < 0.6 && out.sun) {
      const ax = out.sun.x;
      const ay = out.sun.y;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255,220,150,0.35)';
      ctx.lineWidth = 1.2;
      const dd = Math.hypot(ax - cx, ay - cy) || 1;
      const ux = (ax - cx) / dd;
      const uy = (ay - cy) / dd;
      ctx.beginPath();
      ctx.moveTo(cx + ux * 40, cy + uy * 40);
      ctx.lineTo(cx + ux * Math.min(dd, 200), cy + uy * Math.min(dd, 200));
      ctx.stroke();
      ctx.restore();
    }

    // 奥尔特云 / 星际空间提示
    if (R > 2e12 && R < 1.4e17) {
      const a = smooth(Math.log(2e12), Math.log(2e13), lnR) * (1 - smooth(Math.log(4e16), Math.log(1.2e17), lnR));
      ctx.save();
      ctx.globalAlpha = a * 0.9;
      const oc = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(W, H) * 0.36);
      oc.addColorStop(0, 'rgba(130,170,255,0.16)');
      oc.addColorStop(0.65, 'rgba(90,130,220,0.08)');
      oc.addColorStop(1, 'rgba(60,90,180,0)');
      ctx.fillStyle = oc;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.min(W, H) * 0.36, 0, Math.PI * 2);
      ctx.fill();
      // 邻近恒星（半人马座 α 等）作为方向标记
      const NEAR = [
        { n: '比邻星 4.24 光年', d: 4.24, a: 0.7 },
        { n: '半人马座 α', d: 4.37, a: 0.9 },
        { n: '巴纳德星 5.96 光年', d: 5.96, a: 2.1 },
        { n: '天狼星 8.6 光年', d: 8.6, a: 3.4 },
      ];
      for (let i = 0; i < NEAR.length; i += 1) {
        const nb = NEAR[i];
        const px = cx + Math.cos(nb.a) * (nb.d * KM_PER_LY) * ppk;
        const py = cy + Math.sin(nb.a) * (nb.d * KM_PER_LY) * ppk * 0.82;
        if (px < -40 || px > W + 40 || py < -40 || py > H + 40) continue;
        const sg2 = ctx.createRadialGradient(px, py, 0, px, py, 9);
        sg2.addColorStop(0, 'rgba(255,250,230,0.95)');
        sg2.addColorStop(1, 'rgba(255,240,200,0)');
        ctx.fillStyle = sg2;
        ctx.beginPath();
        ctx.arc(px, py, 9, 0, Math.PI * 2);
        ctx.fill();
        label(nb.n, px + 9, py - 8, 'rgba(220,232,255,0.85)', 'left', 11);
      }
      // 太阳系位置标记（位于中心）
      label('太阳系', cx, cy + 22, 'rgba(255,238,190,0.9)', 'center', 12);
      ctx.restore();
    }

    // 星舰任务接口：任何尺度都返回地/月/日投影位置（不可见时按当前投影外推，便于任务动画读取）
    if (!out.earth) {
      const epx = cx + (earthPos.x - Cx) * ppk;
      const epy = cy + (earthPos.y - Cy) * ppk * flat;
      const eR0 = Math.max(10, 6371 * ppk * 9);
      const mDist0 = 384400 * ppk;
      const ma0 = (simDays / MOON_T) * Math.PI * 2 + 0.6;
      out.earth = { x: epx, y: epy, r: eR0 };
      out.moon = {
        x: epx + Math.cos(ma0) * mDist0,
        y: epy + Math.sin(ma0) * mDist0 * 0.62,
        r: Math.max(6, Math.min(34, 1737 * ppk * 9)),
        orbit: mDist0,
      };
    }
    if (!out.sun) out.sun = { x: cx + (0 - Cx) * ppk, y: cy + (0 - Cy) * ppk * flat, r: Math.max(17, 696000 * ppk * 6) };

    lastBodies = { ...out, cx, cy, R, lnR };
  }

  function loop(now) {
    if (!active || disposed) return;
    const dtRaw = (now - lastNow) / 1000;
    lastNow = now;
    const dt = clamp(dtRaw > 0.0005 ? dtRaw : 0.016, 0.001, 0.25);
    // 缩放平滑
    lnR += (targetLn - lnR) * clamp(dt * 7.5, 0, 1);
    if (Math.abs(targetLn - lnR) < 0.0008) lnR = targetLn;
    tAnim += dt;
    daysPerSec = 4.0 * speedFactor();
    simDays += dt * daysPerSec;
    draw(dt);
    if (onState) onState(true, stateInfo());
    raf = requestAnimationFrame(loop);
  }

  function dispose() {
    disposed = true;
    active = false;
    cancelAnimationFrame(raf);
    cv.removeEventListener('wheel', onWheel);
    if (cv.parentNode) cv.parentNode.removeChild(cv);
  }

  return {
    get active() {
      return active;
    },
    get lnR() {
      return lnR;
    },
    enter,
    exit,
    zoomTo,
    getBodies() {
      return lastBodies;
    },
    tick(dt) {
      // 供外部在激活时同步调用（当前渲染循环自治，此方法保留做时间推进备用）
      if (active) simDays += (dt || 0) * daysPerSec;
    },
    dispose,
  };
}
