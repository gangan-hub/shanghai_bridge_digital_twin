/* ============================================================================
 * 天气与奇观系统（v6）
 *   - 天气：晴 / 多云 / 阴 / 小雨 / 雷暴 / 暴雪 / 大雾 / 台风 / 极光 / 流星雨
 *       · 降水粒子、闪电、极光、流星由叠加在画布上的 2D canvas 绘制（pointer-events:none）
 *       · 雾天 / 台风天同步调整 Cesium 场景雾密度与云层移动速度
 *   - 奇观事件（3D 场景内真实深度的公告板）：
 *       · 外星舰队：陆家嘴 / 黄浦江 / 杨浦上空悬停漂移的 6 艘飞碟
 *       · 飞人编队：V 字编队绕陆家嘴飞行的 7 名「飞人」
 *       · 火星撞地球：火星球体自天而降 → 命中陆家嘴 → 冲击波 + 红光 + 镜头震动（循环）
 * ========================================================================== */
import * as Cesium from 'cesium';

export const WEATHERS = [
  { id: 'clear', name: '晴朗' },
  { id: 'cloudy', name: '多云' },
  { id: 'overcast', name: '阴天' },
  { id: 'rain', name: '小雨' },
  { id: 'storm', name: '雷暴' },
  { id: 'snow', name: '暴雪' },
  { id: 'fog', name: '大雾' },
  { id: 'typhoon', name: '台风' },
  { id: 'aurora', name: '极光' },
  { id: 'meteor', name: '流星雨' },
];

export const EVENTS = [
  { id: 'none', name: '无' },
  { id: 'ufo', name: '外星舰队' },
  { id: 'flyman', name: '飞人编队' },
  { id: 'mars', name: '火星撞地球' },
];

const FOG_DEFAULT = 0.00005;
const WX_CFG = {
  clear: { fog: FOG_DEFAULT, cloud: 1.0, tint: [0, 0, 0, 0] },
  cloudy: { fog: 0.00008, cloud: 1.25, tint: [18, 28, 44, 0.05] },
  overcast: { fog: 0.00015, cloud: 1.55, tint: [52, 62, 78, 0.30] },
  rain: { fog: 0.00022, cloud: 1.7, tint: [26, 36, 56, 0.24] },
  storm: { fog: 0.00024, cloud: 2.1, tint: [18, 24, 40, 0.36] },
  snow: { fog: 0.0003, cloud: 1.4, tint: [190, 205, 222, 0.18] },
  fog: { fog: 0.00072, cloud: 1.25, tint: [176, 186, 198, 0.40] },
  typhoon: { fog: 0.0004, cloud: 3.4, tint: [26, 34, 48, 0.40] },
  aurora: { fog: 0.00006, cloud: 0.6, tint: [0, 0, 0, 0] },
  meteor: { fog: 0.00005, cloud: 0.5, tint: [0, 0, 0, 0] },
};

const rnd = (a, b) => a + Math.random() * (b - a);

/* ------------------------------ sprite painters ------------------------------ */
function makeUfoImage() {
  const cv = document.createElement('canvas');
  cv.width = 192;
  cv.height = 96;
  const c = cv.getContext('2d');
  // halo
  const gl = c.createRadialGradient(96, 50, 4, 96, 50, 92);
  gl.addColorStop(0, 'rgba(120,230,255,0.42)');
  gl.addColorStop(0.5, 'rgba(70,160,255,0.14)');
  gl.addColorStop(1, 'rgba(40,120,255,0)');
  c.fillStyle = gl;
  c.fillRect(0, 0, 192, 96);
  // underside beam
  const bm = c.createLinearGradient(0, 48, 0, 96);
  bm.addColorStop(0, 'rgba(140,240,255,0.40)');
  bm.addColorStop(1, 'rgba(140,240,255,0)');
  c.fillStyle = bm;
  c.beginPath();
  c.moveTo(72, 48);
  c.lineTo(120, 48);
  c.lineTo(150, 96);
  c.lineTo(42, 96);
  c.closePath();
  c.fill();
  // dome
  const dm = c.createRadialGradient(88, 26, 2, 96, 34, 28);
  dm.addColorStop(0, 'rgba(220,250,255,0.95)');
  dm.addColorStop(0.5, 'rgba(90,190,235,0.85)');
  dm.addColorStop(1, 'rgba(30,80,130,0.9)');
  c.fillStyle = dm;
  c.beginPath();
  c.ellipse(96, 36, 27, 20, 0, Math.PI, Math.PI * 2);
  c.fill();
  // saucer body
  const bd = c.createLinearGradient(0, 34, 0, 62);
  bd.addColorStop(0, '#e8eef5');
  bd.addColorStop(0.45, '#9aa7b6');
  bd.addColorStop(0.55, '#5c6878');
  bd.addColorStop(1, '#2c3542');
  c.fillStyle = bd;
  c.beginPath();
  c.ellipse(96, 46, 78, 15, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = 'rgba(190,240,255,0.55)';
  c.lineWidth = 1.5;
  c.beginPath();
  c.ellipse(96, 46, 78, 15, 0, 0, Math.PI * 2);
  c.stroke();
  // rim lights
  const cols = ['#ff4a3a', '#4ae0ff', '#ffd24a', '#7dff7a', '#ff6ae0', '#4ae0ff'];
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    const x = 96 + Math.cos(a) * 70;
    const y = 46 + Math.sin(a) * 12;
    c.fillStyle = cols[i % cols.length];
    c.shadowColor = cols[i % cols.length];
    c.shadowBlur = 8;
    c.beginPath();
    c.arc(x, y, 2.8, 0, Math.PI * 2);
    c.fill();
  }
  c.shadowBlur = 0;
  return cv.toDataURL('image/png');
}

function makeFlymanImage() {
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 96;
  const c = cv.getContext('2d');
  c.lineCap = 'round';
  // cape streaming behind (to the left)
  c.fillStyle = '#d81f2a';
  c.beginPath();
  c.moveTo(34, 30);
  c.quadraticCurveTo(12, 30, 2, 46);
  c.quadraticCurveTo(14, 50, 22, 66);
  c.quadraticCurveTo(30, 58, 38, 48);
  c.closePath();
  c.fill();
  // legs
  c.strokeStyle = '#1c3f9c';
  c.lineWidth = 7;
  c.beginPath();
  c.moveTo(36, 56);
  c.lineTo(30, 74);
  c.lineTo(36, 90);
  c.moveTo(40, 56);
  c.lineTo(44, 74);
  c.lineTo(40, 90);
  c.stroke();
  // boots
  c.strokeStyle = '#d81f2a';
  c.lineWidth = 7;
  c.beginPath();
  c.moveTo(33, 82);
  c.lineTo(37, 90);
  c.moveTo(42, 82);
  c.lineTo(41, 90);
  c.stroke();
  // torso
  c.strokeStyle = '#2456c8';
  c.lineWidth = 13;
  c.beginPath();
  c.moveTo(38, 34);
  c.lineTo(38, 56);
  c.stroke();
  // forward arm (flying pose, +X is screen-right where the sprite travels)
  c.strokeStyle = '#2456c8';
  c.lineWidth = 6;
  c.beginPath();
  c.moveTo(40, 36);
  c.lineTo(56, 28);
  c.stroke();
  c.fillStyle = '#f2c9a0';
  c.beginPath();
  c.arc(58, 27, 3.4, 0, Math.PI * 2);
  c.fill();
  // head
  c.fillStyle = '#f2c9a0';
  c.beginPath();
  c.arc(40, 22, 7, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#1a1f2b';
  c.beginPath();
  c.arc(41, 19, 6.6, Math.PI, Math.PI * 2);
  c.fill();
  // speed aura
  c.strokeStyle = 'rgba(140,200,255,0.35)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(2, 34);
  c.lineTo(18, 34);
  c.moveTo(4, 72);
  c.lineTo(20, 72);
  c.stroke();
  return cv.toDataURL('image/png');
}

export function createWeather({ viewer, enuToCart, rootEl, skyBase, onCloudSpeed, onInfo }) {
  const scene = viewer.scene;
  const cv = document.createElement('canvas');
  cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:3;display:none;';
  rootEl.appendChild(cv);
  const ctx = cv.getContext('2d');
  let W = 1;
  let H = 1;
  let dpr = 1;
  function resize() {
    const w = rootEl.clientWidth || window.innerWidth || 1280;
    const h = rootEl.clientHeight || window.innerHeight || 720;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    W = w;
    H = h;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  let enabled = true;
  let weather = 'clear';
  let event = 'none';
  let disposed = false;
  let t = 0;
  let lastNow = performance.now();
  let flash = 0;
  let flashCd = 0;
  let redFlash = 0;
  let shake = 0;
  let rain = [];
  let snow = [];
  let meteors = [];
  let meteorCd = 0;
  let blast = null; // { x, y, r, life } 火星撞击冲击波（屏幕坐标）

  function applyEnv() {
    const cfg = WX_CFG[weather] || WX_CFG.clear;
    const eff = enabled && weather !== 'clear';
    if (scene.fog) {
      scene.fog.enabled = true;
      scene.fog.density = enabled ? cfg.fog : FOG_DEFAULT;
    }
    if (onCloudSpeed) onCloudSpeed(enabled ? cfg.cloud : 1.0);
    cv.style.display = enabled ? 'block' : 'none';
    if (!enabled) {
      rain = [];
      snow = [];
      meteors = [];
      clearWxParticles();
      flash = 0;
      redFlash = 0;
      shake = 0;
      blast = null;
    }
    if (onInfo) onInfo({ weather, event, enabled });
  }

  function seedRain(n) {
    seedRain3D(Math.round(n * 2.2));
  }
  function seedSnow(n) {
    seedSnow3D(n);
  }

  function setWeather(id) {
    weather = WX_CFG[id] ? id : 'clear';
    rain = [];
    snow = [];
    meteors = [];
    clearWxParticles();
    if (weather === 'rain') seedRain(360);
    else if (weather === 'storm') seedRain(460);
    else if (weather === 'typhoon') seedRain(560);
    else if (weather === 'snow') seedSnow(300);
    applyEnv();
  }

  /* ---------------------------- 3D event billboards ---------------------------- */
  const ufoBC = new Cesium.BillboardCollection({ scene });
  scene.primitives.add(ufoBC);
  const flyBC = new Cesium.BillboardCollection({ scene });
  scene.primitives.add(flyBC);
  const marsBC = new Cesium.BillboardCollection({ scene });
  scene.primitives.add(marsBC);

  /* ---------------- v7 真 3D 空间粒子（雨 / 雪 / 流星），替代 2D 屏幕叠加 ----------------
     粒子存相机周围的局部 ENU 偏移 (e, n, u)，每帧用相机位置的 ENU 框架换算成世界坐标，
     下落沿真实重力方向（局部 u），移动相机时粒子随盒重置 —— 有真实视差与空间感。 */
  const wxPts = new Cesium.PointPrimitiveCollection();
  scene.primitives.add(wxPts);
  wxPts.show = false;
  const wxParticles = []; // { e, n, u, sp, dx, ph, type } type 0=雨 1=雪 2=流星
  let wxEnu = null;       // ENU fixed-frame 矩阵（每帧刷新）
  let wxOrigin = null;    // ENU 原点（相机位置）
  let wxOriginH = -1;
  const RAIN_COLOR = new Cesium.Color(0.74, 0.82, 0.93, 0.52);
  const SNOW_COLOR = new Cesium.Color(0.97, 0.99, 1.0, 0.85);
  const MET_COLOR = new Cesium.Color(1.0, 0.96, 0.82, 0.95);

  function seedRain3D(n) {
    wxParticles.length = 0;
    wxPts.removeAll();
    for (let i = 0; i < n; i += 1) {
      const q = { e: rnd(-150, 150), n: rnd(-150, 150), u: rnd(0, 120), sp: rnd(30, 54), dx: rnd(3.5, 7), ph: 0, type: 0 };
      wxPts.add({ position: Cesium.Cartesian3.ZERO, pixelSize: 1.7, color: RAIN_COLOR });
      wxParticles.push(q);
    }
    wxPts.show = enabled && wxParticles.length > 0;
  }
  function seedSnow3D(n) {
    wxParticles.length = 0;
    wxPts.removeAll();
    for (let i = 0; i < n; i += 1) {
      const q = { e: rnd(-150, 150), n: rnd(-150, 150), u: rnd(0, 120), sp: rnd(1.8, 3.6), dx: rnd(-1.4, 1.4), ph: rnd(0, 6.28), type: 1 };
      wxPts.add({ position: Cesium.Cartesian3.ZERO, pixelSize: 2.6, color: SNOW_COLOR });
      wxParticles.push(q);
    }
    wxPts.show = enabled && wxParticles.length > 0;
  }
  function spawnMeteor3D() {
    const q = { e: rnd(-500, 500), n: rnd(-500, 500), u: rnd(420, 620), sp: rnd(220, 330), dx: rnd(140, 260), dy: rnd(60, 150), ph: 0, type: 2, life: rnd(0.9, 1.4), age: 0 };
    wxPts.add({ position: Cesium.Cartesian3.ZERO, pixelSize: 3.2, color: MET_COLOR });
    wxParticles.push(q);
  }
  function clearWxParticles() {
    wxParticles.length = 0;
    wxPts.removeAll();
    wxPts.show = false;
  }

  const ufoImg = makeUfoImage();
  const flyImg = makeFlymanImage();

  const UFOS = [
    { e: 2700, n: 820, alt: 430, r: 260, w: 0.10, ph: 0.2, s: 150 },
    { e: 2400, n: 1100, alt: 520, r: 330, w: -0.08, ph: 1.4, s: 180 },
    { e: 3100, n: 1500, alt: 380, r: 220, w: 0.12, ph: 2.6, s: 130 },
    { e: 1900, n: 400, alt: 470, r: 300, w: -0.09, ph: 3.9, s: 165 },
    { e: 4300, n: 1300, alt: 560, r: 380, w: 0.07, ph: 5.1, s: 200 },
    { e: 6500, n: 2900, alt: 520, r: 330, w: -0.10, ph: 0.9, s: 190 },
  ];
  const ufoEntities = UFOS.map((u, i) =>
    ufoBC.add({
      position: enuToCart(u.e, u.n, u.alt),
      image: ufoImg,
      width: u.s,
      height: u.s * 0.5,
      sizeInMeters: true,
      scaleByDistance: new Cesium.NearFarScalar(200, 1.25, 9000, 0.55),
      distanceDisplayCondition: new Cesium.DistanceDisplayCondition(40, 16000),
      show: false,
    })
  );

  const FLYMEN = [];
  for (let i = 0; i < 7; i += 1) {
    const row = Math.ceil(i / 2);
    const side = i === 0 ? 0 : i % 2 === 0 ? -1 : 1;
    FLYMEN.push({ offE: -row * 14, offN: side * row * 11 + (side === 0 ? 0 : side * 4), offU: (i % 3) * 2.2, ph: i * 0.35 });
  }
  const flyEntities = FLYMEN.map((f) =>
    flyBC.add({
      position: enuToCart(2700, 1000, 300),
      image: flyImg,
      width: 34,
      height: 52,
      sizeInMeters: true,
      scaleByDistance: new Cesium.NearFarScalar(70, 1.5, 2600, 0.78),
      distanceDisplayCondition: new Cesium.DistanceDisplayCondition(12, 5200),
      show: false,
    })
  );

  const MARS_TARGET = { e: 2680, n: 760 };
  const MARS_FALL = 12.0;
  let marsT = 0;
  let marsStartNow = 0;
  let marsState = 'idle';
  // v7: 真三维火星模型（Blender 球体 GLB），替代贴图 billboard
  let marsModel = null;
  Cesium.Model.fromGltfAsync({
    url: `${skyBase.replace('sky/', 'tiles/sky3d/')}mars.glb`,
    modelMatrix: Cesium.Matrix4.fromTranslation(enuToCart(MARS_TARGET.e + 1100, MARS_TARGET.n - 900, 2700)),
  })
    .then((m) => {
      m.show = false;
      m.scale = 380;           // GLB 半径 1 -> 380 m 火星球
      scene.primitives.add(m);
      marsModel = m;
      if (enabled && event === 'mars') {
        m.show = true;
      }
    })
    .catch((err) => console.warn('[weather] mars model load failed', err && err.message));
  const marsEntity = marsBC.add({
    position: enuToCart(MARS_TARGET.e + 1100, MARS_TARGET.n - 900, 2700),
    image: `${skyBase}planets/mars.png`,
    width: 760,
    height: 760,
    sizeInMeters: true,
    distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 30000),
    disableDepthTestDistance: 0,
    show: false,
  });

  function showEvents() {
    const ufoOn = enabled && event === 'ufo';
    for (let i = 0; i < ufoEntities.length; i += 1) ufoEntities[i].show = ufoOn;
    const flyOn = enabled && event === 'flyman';
    for (let i = 0; i < flyEntities.length; i += 1) flyEntities[i].show = flyOn;
    const marsOn = enabled && event === 'mars';
    marsEntity.show = false;                       // v7: billboard 已弃用, 改用真 3D 模型
    if (marsModel) marsModel.show = marsOn && marsState === 'fall';
    if (marsOn) {
      marsT = 0;
      marsStartNow = performance.now();
      marsState = 'fall';
      blast = null;
      redFlash = 0;
      shake = 0;
    } else {
      marsState = 'idle';
      blast = null;
      redFlash = 0;
      shake = 0;
    }
  }

  function setEvent(id) {
    event = EVENTS.some((e) => e.id === id) ? id : 'none';
    showEvents();
    applyEnv();
  }

  function setEnabled(on) {
    enabled = !!on;
    showEvents();
    applyEnv();
  }

  const _p = new Cesium.Cartesian3();

  function draw(dt) {
    ctx.clearRect(0, 0, W, H);
    const cfg = WX_CFG[weather] || WX_CFG.clear;
    const cw = ctx;

    // ---- aurora (nocturnal ribbons; draw under tint)
    if (weather === 'aurora') {
      cw.save();
      cw.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 5; k += 1) {
        const baseY = H * (0.16 + k * 0.055);
        const amp = 38 + k * 9;
        const freq = 0.0042 + k * 0.0009;
        const sp = 0.35 + k * 0.11;
        const colA = k % 2 === 0 ? '96,255,170' : '150,120,255';
        cw.beginPath();
        cw.moveTo(0, H);
        for (let x = 0; x <= W; x += 14) {
          const y = baseY + Math.sin(x * freq + t * sp + k * 1.3) * amp + Math.sin(x * freq * 2.7 + t * 0.22) * amp * 0.35;
          cw.lineTo(x, y);
        }
        cw.lineTo(W, H);
        cw.closePath();
        const g = cw.createLinearGradient(0, baseY - amp * 1.5, 0, baseY + H * 0.36);
        g.addColorStop(0, `rgba(${colA},0)`);
        g.addColorStop(0.15, `rgba(${colA},${0.30 - k * 0.03})`);
        g.addColorStop(0.55, `rgba(${k % 2 === 0 ? '80,220,255' : '90,255,180'},${0.11 - k * 0.012})`);
        g.addColorStop(1, `rgba(${colA},0)`);
        cw.fillStyle = g;
        cw.fill();
      }
      cw.restore();
    }

    // ---- base tint (weather mood)
    if (cfg.tint[3] > 0) {
      cw.fillStyle = `rgba(${cfg.tint[0]},${cfg.tint[1]},${cfg.tint[2]},${cfg.tint[3]})`;
      cw.fillRect(0, 0, W, H);
    }
    if (weather === 'fog') {
      const g = cw.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgba(205,214,224,0.30)');
      g.addColorStop(0.55, 'rgba(190,200,212,0.34)');
      g.addColorStop(1, 'rgba(170,182,196,0.46)');
      cw.fillStyle = g;
      cw.fillRect(0, 0, W, H);
    }

    // ---- rain / storm / typhoon（v7: 粒子已在 3D 空间推进，此处仅保留闪电）
    // storm / typhoon lightning
    if (weather === 'storm' || weather === 'typhoon') {
      flashCd -= dt;
      if (flashCd <= 0 && Math.random() < dt * (weather === 'storm' ? 0.55 : 0.3)) {
        flash = rnd(0.6, 1.0);
        flashCd = rnd(1.2, 4.0);
        // draw a jagged bolt
        cw.save();
        cw.strokeStyle = `rgba(225,240,255,${(0.55 + 0.45 * Math.random()).toFixed(2)})`;
        cw.shadowColor = 'rgba(150,200,255,0.9)';
        cw.shadowBlur = 18;
        cw.lineWidth = 2.6;
        let bx = rnd(W * 0.1, W * 0.9);
        let by = 0;
        cw.beginPath();
        cw.moveTo(bx, by);
        while (by < H * rnd(0.42, 0.72)) {
          bx += rnd(-48, 48);
          by += rnd(22, 52);
          cw.lineTo(bx, by);
        }
        cw.stroke();
        cw.restore();
      }
    }
    if (flash > 0.001) {
      cw.fillStyle = `rgba(220,235,255,${(flash * 0.55).toFixed(3)})`;
      cw.fillRect(0, 0, W, H);
      flash *= Math.exp(-dt * 7.5);
    }

    // ---- snow / meteor（v7: 3D 空间粒子，2D 层不再绘制）

    // ---- Mars impact blast rings (screen space at impact point)
    if (blast) {
      blast.life -= dt;
      if (blast.life <= 0) {
        blast = null;
      } else {
        const k = 1 - blast.life / 2.6;
        cw.save();
        cw.globalCompositeOperation = 'lighter';
        for (let r = 0; r < 3; r += 1) {
          const rr = 30 + k * (220 + r * 150);
          const al = Math.max(0, (1 - k) * (0.75 - r * 0.2));
          cw.strokeStyle = `rgba(255,${140 - r * 30},${60},${al.toFixed(3)})`;
          cw.lineWidth = 6 - r * 1.6;
          cw.beginPath();
          cw.arc(blast.x, blast.y, rr, 0, Math.PI * 2);
          cw.stroke();
        }
        const g = cw.createRadialGradient(blast.x, blast.y, 0, blast.x, blast.y, 90 + k * 420);
        g.addColorStop(0, `rgba(255,236,190,${(Math.max(0, 1 - k * 2.2) * 0.95).toFixed(3)})`);
        g.addColorStop(0.35, `rgba(255,120,50,${(Math.max(0, 1 - k * 1.6) * 0.55).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255,60,20,0)');
        cw.fillStyle = g;
        cw.beginPath();
        cw.arc(blast.x, blast.y, 90 + k * 420, 0, Math.PI * 2);
        cw.fill();
        cw.restore();
      }
    }
    if (redFlash > 0.001) {
      cw.fillStyle = `rgba(255,70,30,${(redFlash * 0.42).toFixed(3)})`;
      cw.fillRect(0, 0, W, H);
      redFlash *= Math.exp(-dt * 2.6);
    }
  }

  function tick(dt) {
    if (disposed || !enabled) return;
    const now = performance.now();
    let step = (now - lastNow) / 1000;
    lastNow = now;
    if (!(step > 0) || step > 0.25) step = Math.min(0.1, dt || 0.016);
    t += step;

    // ---- v7 真 3D 粒子推进（雨/雪/流星）：相机 ENU 框架 + 重力方向下落
    if (wxParticles.length) {
      const cam = viewer.camera.positionCartographic;
      if (!wxOrigin || cam.height !== wxOriginH) {
        wxOrigin = Cesium.Cartesian3.fromRadians(cam.longitude, cam.latitude, cam.height);
        wxEnu = Cesium.Transforms.eastNorthUpToFixedFrame(wxOrigin);
        wxOriginH = cam.height;
      }
      const off = new Cesium.Cartesian3();
      const isRainLike = weather === 'rain' || weather === 'storm' || weather === 'typhoon';
      const wind = weather === 'typhoon' ? 2.4 : weather === 'storm' ? 1.6 : 1.0;
      for (let i = 0; i < wxParticles.length; i += 1) {
        const w = wxParticles[i];
        if (w.type === 2) {
          w.age += step;
          w.e += w.dx * step;
          w.n += w.dy * step;
          w.u -= w.sp * step;
        } else {
          w.u -= w.sp * step;
          if (w.type === 1) w.e += (w.dx + Math.sin(t * 1.3 + w.ph) * 1.3) * step;
          else w.e += w.dx * wind * step;
        }
        if (w.u < -50 || w.u > 260 || Math.abs(w.e) > 220 || Math.abs(w.n) > 220) {
          if (w.type === 2) {
            w.e = rnd(-500, 500); w.n = rnd(-500, 500); w.u = rnd(420, 620); w.age = 0;
          } else {
            w.e = rnd(-150, 150); w.n = rnd(-150, 150); w.u = rnd(30, 130);
          }
        }
        off.x = w.e; off.y = w.n; off.z = w.u;
        wxPts.get(i).position = Cesium.Matrix4.multiplyByPoint(wxEnu, off, wxPts.get(i).position);
      }
      // 流星补充（数组可能为空, 独立于推进块）
    }

    // ---- 流星雨：独立 spawn/回收（不依赖推进块内粒子数）
    if (weather === 'meteor') {
      meteorCd -= step;
      if (meteorCd <= 0 && wxParticles.filter((w) => w.type === 2).length < 4) {
        meteorCd = rnd(0.10, 0.4);
        spawnMeteor3D();
      }
      for (let i = wxParticles.length - 1; i >= 0; i -= 1) {
        const w = wxParticles[i];
        if (w.type === 2 && w.age > w.life) {
          const pt = wxPts.get(i);
          if (pt) wxPts.remove(pt);
          wxParticles.splice(i, 1);
        }
      }
      wxPts.show = enabled && wxParticles.length > 0;
    }

    // ---- weather overlay（奇观「火星撞地球」的冲击波/红光也画在这层上，晴朗天气时同样需要刷新）
    if (weather !== 'clear' || event === 'mars' || redFlash > 0.01 || blast) draw(step);
    else if (ctx) ctx.clearRect(0, 0, W, H);

    // ---- UFO drift
    if (event === 'ufo') {
      for (let i = 0; i < UFOS.length; i += 1) {
        const u = UFOS[i];
        const a = u.ph + t * u.w;
        const bob = Math.sin(t * 0.9 + u.ph * 3) * 26;
        ufoEntities[i].position = enuToCart(u.e + Math.cos(a) * u.r, u.n + Math.sin(a) * u.r, u.alt + bob, _p);
        ufoEntities[i].rotation = Math.sin(t * 0.6 + i) * 0.08;
      }
    }
    // ---- flying people formation
    if (event === 'flyman') {
      const a = t * 0.24;
      const cx = 2680;
      const cy = 980;
      const rx = 520;
      const ry = 360;
      const alt = 320 + Math.sin(t * 0.5) * 26;
      const px = cx + Math.cos(a) * rx;
      const py = cy + Math.sin(a) * ry;
      const tx = -Math.sin(a) * rx;
      const ty = Math.cos(a) * ry;
      const tl = Math.hypot(tx, ty) || 1;
      const fx = tx / tl;
      const fy = ty / tl;
      // right-hand side of travel direction
      const sx = fy;
      const sy = -fx;
      for (let i = 0; i < FLYMEN.length; i += 1) {
        const f = FLYMEN[i];
        const e = px + fx * f.offE + sx * f.offN;
        const n = py + fy * f.offE + sy * f.offN;
        const u = alt + f.offU + Math.sin(t * 1.6 + f.ph) * 3.5;
        flyEntities[i].position = enuToCart(e, n, u, _p);
      }
    }
    // ---- Mars impact loop（用墙钟计时：低帧率下也按真实 12 s 落地）
    if (event === 'mars') {
      const wall = (performance.now() - marsStartNow) / 1000;
      marsT = wall;
      if (marsState === 'fall') {
        const k = Math.min(1, wall / MARS_FALL);
        const ease = k * k;
        const startE = MARS_TARGET.e + 1500;
        const startN = MARS_TARGET.n - 1200;
        const startU = 3200;
        const e = startE + (MARS_TARGET.e - startE) * ease;
        const n = startN + (MARS_TARGET.n - startN) * ease;
        const u = startU + (95 - startU) * ease;
        marsEntity.position = enuToCart(e, n, u, _p);
        if (marsModel) {
          marsModel.modelMatrix = Cesium.Matrix4.fromTranslation(enuToCart(e, n, u, _p), marsModel.modelMatrix);
          const sc = 190 + 560 * ease;           // 3D 球随下落放大, 视觉与旧 billboard 一致
          if (Math.abs(marsModel.scale - sc) > 2) marsModel.scale = sc;
        }
        redFlash = Math.max(redFlash, 0.25 + 0.55 * k);
        if (k >= 1) {
          marsState = 'impact';
          marsT = 0;
          marsEntity.show = false;
          if (marsModel) marsModel.show = false;
          redFlash = 1.0;
          shake = 1.0;
          const w = Cesium.SceneTransforms.worldToWindowCoordinates(scene, enuToCart(MARS_TARGET.e, MARS_TARGET.n, 40, _p));
          blast = { x: w ? w.x : W * 0.55, y: w ? w.y : H * 0.55, life: 2.6 };
          marsStartNow = performance.now();
        }
      } else if (marsState === 'impact') {
        // after the blast settles, re-arm the next fall
        if (wall > 14.0) {
          marsT = 0;
          marsState = 'fall';
          marsEntity.show = false;
          if (marsModel) marsModel.show = true;
          marsStartNow = performance.now();
        }
      }
      // camera shake while impact energy remains
      if (shake > 0.001) {
        const amp = shake * 14;
        rootEl.style.transform = `translate(${(Math.random() - 0.5) * amp}px, ${(Math.random() - 0.5) * amp}px)`;
        shake *= Math.exp(-step * 2.2);
      } else if (rootEl.style.transform) {
        rootEl.style.transform = '';
      }
    } else if (rootEl.style.transform) {
      rootEl.style.transform = '';
    }
  }

  applyEnv();

  return {
    get state() {
      return { weather, event, enabled, rain: rain.length, snow: snow.length };
    },
    setWeather,
    setEvent,
    setEnabled,
    tick,
    resize,
    dispose() {
      disposed = true;
      try {
        rootEl.style.transform = '';
        window.removeEventListener('resize', resize);
        for (const bc of [ufoBC, flyBC, marsBC]) {
          if (scene.primitives.contains(bc)) scene.primitives.remove(bc);
        }
        if (marsModel) {
          if (scene.primitives.contains(marsModel)) scene.primitives.remove(marsModel);
          marsModel = null;
        }
        if (scene.primitives.contains(wxPts)) scene.primitives.remove(wxPts);
        if (cv.parentNode) cv.parentNode.removeChild(cv);
        if (scene.fog) scene.fog.density = FOG_DEFAULT;
      } catch (e) {
        /* ignore */
      }
    },
  };
}
