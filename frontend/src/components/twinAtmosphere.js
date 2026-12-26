/* ============================================================================
 * 场景大气 / 昼夜系统（v5）
 *   - 星空立方体贴图（银河 / 星云 / 星系 / 星团）：public/sky/{px,nx,py,ny,pz,nz}.jpg
 *   - 真实太阳轨迹：按上海本地时间用 Cesium 天文算法求太阳方向，驱动 Cesium 天空大气、
 *     平行光与阴影；时间可自动流转（一天循环），主题随太阳高度自动昼夜切换
 *   - 云层：public/sky/cloud_*.png 积云精灵，随高度角变色（白天白 / 黄昏粉橙 / 夜间隐去），缓慢漂移
 *   - 飞鸟：public/sky/bird_*.png 三帧振翅剪影，多群环绕陆家嘴 / 黄浦江 / 南浦 / 杨浦飞行
 *   - 太阳精灵：public/sky/sun.png，沿太阳方向跟随相机，低角度转橙红
 *   - 镜头拉远到太空：自动开启地球昼夜光照，隐藏云/鸟，露出星空与大气辉光（由组件控制 CSS）
 * ========================================================================== */
import * as Cesium from 'cesium';

const LON0 = 121.4737;
const LAT0 = 31.2304;
// 上海本地时间 -> UTC 毫秒（以 2026-09-23 秋分为基准日，日出约 05:50、日落约 17:50）
const BASE_UTC_MS = Date.UTC(2026, 8, 23, 0, 0, 0);
const DEFAULT_HOURS_PER_SEC = 0.07; // v8: 默认日照循环速度：约 343 s 走完一天（界面速度滑块可调）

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

export function createAtmosphere({ viewer, enuToCart, skyBase, onAutoTheme, onSpace, onTime }) {
  const scene = viewer.scene;
  const camera = viewer.camera;
  const rnd = rng(20261224);

  const scratch = {
    time: new Cesium.JulianDate(),
    m3: new Cesium.Matrix3(),
    m3b: new Cesium.Matrix3(),
    sunI: new Cesium.Cartesian3(),
    sunF: new Cesium.Cartesian3(),
    sunDir: new Cesium.Cartesian3(),
    sunPos: new Cesium.Cartesian3(),
    cart: new Cesium.Cartesian3(),
    cart2: new Cesium.Cartesian3(),
    cart3: new Cesium.Cartesian3(),
    win: new Cesium.Cartesian2(),
    win2: new Cesium.Cartesian2(),
    enuDir: new Cesium.Cartesian3(),
    moonI: new Cesium.Cartesian3(),
    moonF: new Cesium.Cartesian3(),
    moonDir: new Cesium.Cartesian3(),
    moonPos: new Cesium.Cartesian3(),
  };
  // 月球方向默认指向天顶对面（computeSun 每秒刷新）
  scratch.moonDir = Cesium.Cartesian3.clone(Cesium.Cartesian3.UNIT_Z, scratch.moonDir);
  const enuFrame = Cesium.Transforms.eastNorthUpToFixedFrame(Cesium.Cartesian3.fromDegrees(LON0, LAT0, 0));
  Cesium.Matrix4.getMatrix3(enuFrame, scratch.m3b); // columns: east, north, up
  scratch.camEnuM = new Cesium.Matrix4();           // v7: 相机处 ENU 框架（每帧刷新, 用于日月 3D 模型定位）

  let hour = 14.4;
  let hoursPerSec = DEFAULT_HOURS_PER_SEC;
  let cycleOn = true;
  let effectsOn = true;
  let cloudSpeedMul = 1;
  let moonStrength = 1.0;
  let moonTint = [0.92, 0.96, 1.0];
  let moonEl = -20;
  let moonAz = 0;
  let theme = 'day';
  let sunEl = 50;
  let sunAz = 180;
  let inSpace = false;
  let disposed = false;
  let cloudT = 0;
  let flapT = 0;
  let flapFrame = 0;
  let lastSpaceCheck = 0;
  let skyInfo = { sunX: 50, sunY: 20, golden: 0, sunFront: false, moonX: -99, moonY: -99, moonEl: -20, moonAz: 0, moonFront: false };

  /* ------------------------------ skybox & sun ------------------------------ */
  if (scene.skyBox && scene.skyBox.show === false) {
    // 旧的默认 star skybox（隐藏状态）直接销毁以免资源浪费
    try {
      scene.skyBox.destroy();
    } catch (e) {
      /* ignore */
    }
  }
  scene.skyBox = new Cesium.SkyBox({
    sources: {
      positiveX: `${skyBase}px.jpg`,
      negativeX: `${skyBase}nx.jpg`,
      positiveY: `${skyBase}py.jpg`,
      negativeY: `${skyBase}ny.jpg`,
      positiveZ: `${skyBase}pz.jpg`,
      negativeZ: `${skyBase}nz.jpg`,
    },
  });
  if (scene.skyAtmosphere) {
    scene.skyAtmosphere.show = true;
    scene.skyAtmosphere.atmosphereLightIntensity = 50.0;
  }
  if (scene.fog) {
    scene.fog.enabled = true;
    scene.fog.density = 0.00005;
    scene.fog.minimumBrightness = 0.04;
  }

  const sunBC = new Cesium.BillboardCollection({ scene });
  scene.primitives.add(sunBC);
  const sunBill = sunBC.add({
    image: `${skyBase}sun.png`,
    width: 168,
    height: 168,
    color: Cesium.Color.WHITE,
    disableDepthTestDistance: 0,
  });

  // v7: 太阳/月亮改为真三维球体模型（Blender UV 球 GLB），billboard 降级为外圈光晕
  const sky3dDir = `${skyBase.replace('sky/', 'tiles/sky3d/')}`;
  let sun3D = null;
  let moon3D = null;
  // v9: 真实日面/月面贴图 + KHR_materials_unlit（恒亮，不再出现黑球）。
  //     地面视角把球体放在相机前 3.2 km 并按距离等比缩放（视角大小不变），避免 Cesium 场景雾
  //     在 5000 km 处把太阳/月亮雾化成黑盘；太空视角（雾已关闭）再放回 5000 km。角直径略大于真实值。
  if (scene.sun) scene.sun.show = false; // 关闭 Cesium 自带太阳光斑，避免与 3D 太阳重叠出现「两个太阳」
  const D_SUN_FAR = 5.2e6, D_SUN_NEAR = 3200;
  const D_MOON_FAR = 5.0e6, D_MOON_NEAR = 3200;
  Cesium.Model.fromGltfAsync({ url: `${sky3dDir}sun.glb` })
    .then((m) => { m.scale = 9.0e4; m.show = false; scene.primitives.add(m); sun3D = m; })
    .catch(() => {});
  Cesium.Model.fromGltfAsync({ url: `${sky3dDir}moon.glb` })
    .then((m) => { m.scale = 6.5e4; m.show = false; scene.primitives.add(m); moon3D = m; })
    .catch(() => {});
  // 光晕贴图（径向渐变，用于叠在 3D 球体外圈，承载月亮色调/亮度面板）
  function makeHaloImage() {
    const S = 128;
    const cv = document.createElement('canvas');
    cv.width = S;
    cv.height = S;
    const ctx = cv.getContext('2d');
    const g = ctx.createRadialGradient(S / 2, S / 2, S * 0.28, S / 2, S / 2, S * 0.5);
    g.addColorStop(0, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.16)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    return cv;
  }
  const haloImg = makeHaloImage();

  // 运行时程序化生成月面贴图（月海 + 环形山），避免额外静态资源
  function makeMoonImage() {
    const S = 256;
    const cv = document.createElement('canvas');
    cv.width = S;
    cv.height = S;
    const ctx = cv.getContext('2d');
    const c = S / 2;
    const R = S * 0.46;
    const g = ctx.createRadialGradient(c - R * 0.26, c - R * 0.3, R * 0.08, c, c, R);
    g.addColorStop(0, '#fbfaf4');
    g.addColorStop(0.55, '#dedbd2');
    g.addColorStop(0.86, '#b7b4ac');
    g.addColorStop(1, '#8f8d88');
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, R, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    const r2 = rng(777);
    for (let i = 0; i < 9; i += 1) {
      const mx = c + (r2() - 0.5) * R * 1.2;
      const my = c + (r2() - 0.5) * R * 1.2;
      const mr = R * (0.16 + r2() * 0.2);
      const mg = ctx.createRadialGradient(mx, my, 0, mx, my, mr);
      mg.addColorStop(0, 'rgba(105,108,120,0.52)');
      mg.addColorStop(1, 'rgba(105,108,120,0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 75; i += 1) {
      const a = r2() * Math.PI * 2;
      const rr = Math.sqrt(r2()) * R * 0.92;
      const x = c + Math.cos(a) * rr;
      const y = c + Math.sin(a) * rr;
      const cr = R * (0.018 + r2() * 0.065);
      ctx.fillStyle = `rgba(88,90,98,${(0.16 + r2() * 0.2).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, cr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,250,0.26)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x - cr * 0.15, y - cr * 0.15, cr, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    return cv.toDataURL('image/png');
  }
  const moonBC = new Cesium.BillboardCollection({ scene });
  scene.primitives.add(moonBC);
  const moonBill = moonBC.add({
    image: haloImg,          // v7: 月面用真 3D 模型, billboard 只是外圈光晕（承载色调/亮度）
    width: 200,
    height: 200,
    color: Cesium.Color.WHITE,
    show: false,
  });

  /* --------------------------------- clouds --------------------------------- */
  const cloudBC = new Cesium.BillboardCollection({ scene });
  scene.primitives.add(cloudBC);
  const cloudImgs = [0, 1, 2, 3].map((i) => `${skyBase}cloud_${i}.png`);
  const CLOUD_C = { e: 5000, n: 2500 };
  const CLOUD_R = 56000;
  const clouds = [];
  for (let c = 0; c < 74; c += 1) {
    // 盘状分布：越靠外越少，但覆盖整个城市场景与各座大桥上空
    const ang = rnd() * Math.PI * 2;
    const rad = CLOUD_R * Math.pow(rnd(), 0.72);
    const ce = CLOUD_C.e + Math.cos(ang) * rad;
    const cn = CLOUD_C.n + Math.sin(ang) * rad;
    const cu = 1900 + rnd() * 2100;
    const cw = 2400 + rnd() * 3600;
    const img = cloudImgs[Math.floor(rnd() * 4)];
    const nPuff = 3 + Math.floor(rnd() * 3);
    const wind = 9 + rnd() * 15;
    const wAng = rnd() * Math.PI * 2;
    const vx = Math.cos(wAng * 0.25 + 0.2) * wind;
    const vn = Math.sin(wAng * 0.25 - 0.15) * wind * 0.5;
    for (let p = 0; p < nPuff; p += 1) {
      const ox = (p === 0 ? 0 : (rnd() - 0.5) * cw * 0.85);
      const oy = (p === 0 ? 0 : (rnd() - 0.5) * cw * 0.35);
      const oz = (rnd() - 0.35) * cw * 0.10;
      const size = cw * (p === 0 ? 1.0 : 0.55 + rnd() * 0.45);
      const bb = cloudBC.add({
        image: img,
        width: size,
        height: size,
        sizeInMeters: true,
        color: new Cesium.Color(1, 1, 1, 0.9),
        distanceDisplayCondition: new Cesium.DistanceDisplayCondition(150, 105000),
      });
      clouds.push({
        bb,
        e: ce + ox,
        n: cn + oy - (p === 0 ? 0 : (p % 2) * cw * 0.06),
        u: cu + oz,
        vx,
        vn,
        baseA: 0.58 + rnd() * 0.30,
      });
    }
  }
  const cloudColor = new Cesium.Color(1, 1, 1, 0.9);
  function updateClouds(dt) {
    const showClouds = effectsOn && !inSpace && sunEl > -7.5;
    cloudBC.show = showClouds;
    if (!showClouds) return;
    // 颜色随太阳高度：正午纯白 → 低角度暖粉橙 → 日落后转暗蓝灰
    let r = 1.0, g = 1.0, b = 1.0, aMul = 0.95;
    if (sunEl >= 16) {
      r = 1.0; g = 0.995; b = 0.985;
    } else if (sunEl >= 2) {
      const t = smooth(2, 16, sunEl);
      r = 1.0;
      g = 0.60 + 0.395 * t;
      b = 0.47 + 0.515 * t;
    } else if (sunEl >= -2.5) {
      const t = smooth(-2.5, 2, sunEl);
      r = 0.92 + 0.08 * t;
      g = 0.44 + 0.16 * t;
      b = 0.42 + 0.05 * t;
    } else {
      const t = smooth(-7.5, -2.5, sunEl);
      r = 0.20 + 0.72 * t;
      g = 0.24 + 0.20 * t;
      b = 0.34 + 0.08 * t;
      aMul = 0.30 + 0.62 * t;
    }
    // 漂移（每帧更新位置）
    for (let i = 0; i < clouds.length; i += 1) {
      const cl = clouds[i];
      cl.e += cl.vx * dt * cloudSpeedMul;
      cl.n += cl.vn * dt * cloudSpeedMul;
      // 绕云场中心越界回卷
      const dx = cl.e - CLOUD_C.e;
      const dn = cl.n - CLOUD_C.n;
      if (dx * dx + dn * dn > CLOUD_R * CLOUD_R) {
        cl.e = CLOUD_C.e - dx * 0.96 + cl.vx * 60;
        cl.n = CLOUD_C.n - dn * 0.96 + cl.vn * 60;
      }
      scratch.cart = enuToCart(cl.e, cl.n, cl.u);
      cl.bb.position = scratch.cart;
    }
    cloudT += dt;
    if (cloudT > 0.12) {
      cloudT = 0;
      for (let i = 0; i < clouds.length; i += 1) {
        const cl = clouds[i];
        cloudColor.red = r;
        cloudColor.green = g;
        cloudColor.blue = b;
        cloudColor.alpha = cl.baseA * aMul;
        cl.bb.color = Cesium.Color.clone(cloudColor, cl.bb.color || new Cesium.Color());
      }
    }
  }

  /* ---------------------------------- birds ---------------------------------- */
  const birdBC = new Cesium.BillboardCollection({ scene });
  scene.primitives.add(birdBC);
  const birdImgs = [0, 1, 2].map((i) => `${skyBase}bird_${i}.png`);
  const FLOCKS = [
    { e: 2560, n: 780, alt: 228, rx: 520, ry: 400, w: 0.23 },
    { e: 4300, n: 150, alt: 170, rx: 760, ry: 330, w: -0.18 },
    { e: 950, n: -3860, alt: 150, rx: 640, ry: 460, w: 0.20 },
    { e: 6520, n: 2880, alt: 130, rx: 460, ry: 330, w: -0.24 },
    { e: 2650, n: 1150, alt: 330, rx: 300, ry: 260, w: 0.31 },
  ];
  const birds = [];
  for (let f = 0; f < FLOCKS.length; f += 1) {
    const fc = FLOCKS[f];
    const n = f === 4 ? 6 : 8;
    for (let i = 0; i < n; i += 1) {
      const bb = birdBC.add({
        image: birdImgs[(i + f) % 3],
        width: 30,
        height: 30,
        sizeInMeters: false,
        color: Cesium.Color.fromCssColorString('#0c1018'),
        rotation: 0,
        scaleByDistance: new Cesium.NearFarScalar(120, 1.25, 1500, 0.44),
        distanceDisplayCondition: new Cesium.DistanceDisplayCondition(15, 3400),
      });
      birds.push({
        bb,
        e0: fc.e + (rnd() - 0.5) * 90,
        n0: fc.n + (rnd() - 0.5) * 90,
        alt: fc.alt + (rnd() - 0.5) * 34,
        rx: fc.rx * (0.72 + rnd() * 0.5),
        ry: fc.ry * (0.72 + rnd() * 0.5),
        w: fc.w * (0.86 + rnd() * 0.28),
        phase: rnd() * Math.PI * 2,
        bob: rnd() * Math.PI * 2,
        flapOff: Math.floor(rnd() * 3),
      });
    }
  }
  function updateBirds(dt) {
    const showBirds = effectsOn && !inSpace && sunEl > 0.5;
    birdBC.show = showBirds;
    if (!showBirds) return;
    flapT += dt;
    if (flapT > 0.085) {
      flapT = 0;
      flapFrame = (flapFrame + 1) % 3;
    }
    const t = performance.now() * 0.001;
    for (let i = 0; i < birds.length; i += 1) {
      const b = birds[i];
      const a = b.phase + t * b.w;
      const e = b.e0 + Math.cos(a) * b.rx;
      const n = b.n0 + Math.sin(a) * b.ry;
      const u = b.alt + Math.sin(a * 2 + b.bob) * 9;
      const de = -Math.sin(a) * b.rx * b.w;
      const dn = Math.cos(a) * b.ry * b.w;
      const du = Math.cos(a * 2 + b.bob) * 18 * b.w;
      const cart = enuToCart(e, n, u, scratch.cart);
      b.bb.position = cart;
      // 屏幕空间朝向：用当前位置与前方 0.5 s 位置的投影差求屏幕旋转角（画布中鸟头朝 +X）
      const cartAhead = enuToCart(e + de * 0.5, n + dn * 0.5, u + du * 0.5, scratch.cart2);
      const w0 = Cesium.SceneTransforms.worldToWindowCoordinates(scene, cart, scratch.win);
      const w1 = Cesium.SceneTransforms.worldToWindowCoordinates(scene, cartAhead, scratch.win2);
      if (w0 && w1) {
        const dx = w1.x - w0.x;
        const dy = w1.y - w0.y;
        if (dx * dx + dy * dy > 0.0004) b.bb.rotation = Math.atan2(-dy, dx);
      }
      const img = birdImgs[(flapFrame + b.flapOff) % 3];
      if (b.curImg !== img) {
        b.curImg = img;
        b.bb.image = img;
      }
    }
  }

  /* ------------------------------ sun & atmosphere ------------------------------ */
  function msForHour(h) {
    return BASE_UTC_MS + (h - 8) * 3600 * 1000;
  }

  function applyClock() {
    const d = new Date(msForHour(hour));
    Cesium.JulianDate.fromDate(d, scratch.time);
    viewer.clock.currentTime = scratch.time;
  }

  function computeSun() {
    const icrf = Cesium.Transforms.computeIcrfToFixedMatrix(scratch.time, scratch.m3);
    const rot = icrf || Cesium.Transforms.computeTemeToPseudoFixedMatrix(scratch.time, scratch.m3);
    const sunI = Cesium.Simon1994PlanetaryPositions.computeSunPositionInEarthInertialFrame(scratch.time, scratch.sunI);
    Cesium.Matrix3.multiplyByVector(rot, sunI, scratch.sunF);
    Cesium.Cartesian3.normalize(scratch.sunF, scratch.sunDir);
    // 世界方向 -> ENU 局部方向 = R^T * world
    const R = scratch.m3b;
    const sx = scratch.sunDir.x;
    const sy = scratch.sunDir.y;
    const sz = scratch.sunDir.z;
    // Cesium Matrix3 列主序：列 0 = 东、列 1 = 北、列 2 = 天
    const east = R[0] * sx + R[1] * sy + R[2] * sz;
    const north = R[3] * sx + R[4] * sy + R[5] * sz;
    const up = R[6] * sx + R[7] * sy + R[8] * sz;
    sunEl = Cesium.Math.toDegrees(Math.asin(clamp(up, -1, 1)));
    sunAz = (Cesium.Math.toDegrees(Math.atan2(east, north)) + 360) % 360;
    // v9 修复：sunDir 存为 ENU（东,北,天）单位向量 —— 此前一直存的是 ECEF 向量，
    //      再经 camEnuM 旋转等于二次旋转，导致太阳/月亮的 3D 模型与光晕位置整体偏移
    scratch.sunDir.x = east; scratch.sunDir.y = north; scratch.sunDir.z = up;
    // 月球方向：Simon1994 月球星历（地心惯性系）与太阳共用同一惯性->固定旋转矩阵
    const moonI = Cesium.Simon1994PlanetaryPositions.computeMoonPositionInEarthInertialFrame(scratch.time, scratch.moonI);
    Cesium.Matrix3.multiplyByVector(rot, moonI, scratch.moonF);
    Cesium.Cartesian3.normalize(scratch.moonF, scratch.moonDir);
    const mx = scratch.moonDir.x;
    const my = scratch.moonDir.y;
    const mz = scratch.moonDir.z;
    const me = R[0] * mx + R[1] * my + R[2] * mz;
    const mn = R[3] * mx + R[4] * my + R[5] * mz;
    const mu = R[6] * mx + R[7] * my + R[8] * mz;
    moonEl = Cesium.Math.toDegrees(Math.asin(clamp(mu, -1, 1)));
    moonAz = (Cesium.Math.toDegrees(Math.atan2(me, mn)) + 360) % 360;
    // v9 修复：同上，moonDir 存为 ENU 单位向量
    scratch.moonDir.x = me; scratch.moonDir.y = mn; scratch.moonDir.z = mu;
  }

  function applySunAndAtmosphere() {
    // sunDir/moonDir 是 ENU 单位向量（见 computeSun 末尾），经相机处 ENU 框架旋转到世界系再加相机位置
    Cesium.Transforms.eastNorthUpToFixedFrame(camera.positionWC, undefined, scratch.camEnuM);
    // 太阳模型：地面视角放在相机前方 3.2 km（视角不变，雾影响≈0，可被建筑自然遮挡），太空视角放回 5200 km
    const D = inSpace ? D_SUN_FAR : D_SUN_NEAR;
    Cesium.Cartesian3.multiplyByScalar(scratch.sunDir, D, scratch.sunPos);
    Cesium.Matrix4.multiplyByPointAsVector(scratch.camEnuM, scratch.sunPos, scratch.sunPos);
    Cesium.Cartesian3.add(camera.positionWC, scratch.sunPos, scratch.sunPos);
    sunBill.position = scratch.sunPos;
    const showSun = effectsOn && sunEl > -3.0;
    sunBill.show = showSun;
    if (sun3D) {
      sun3D.show = showSun;
      if (showSun) {
        sun3D.scale = 9.0e4 * (D / D_SUN_FAR);
        sun3D.modelMatrix = Cesium.Matrix4.fromTranslation(scratch.sunPos, sun3D.modelMatrix);
      }
    }
    if (showSun) {
      const warm = 1 - smooth(1.5, 16, sunEl); // 1 低角度 → 0 高角度
      const sr = 1.0;
      const sg = 0.95 - 0.34 * warm;
      const sb = 0.86 - 0.52 * warm;
      const sc = sunBill.color;
      sc.red = sr;
      sc.green = sg;
      sc.blue = sb;
      // v7: billboard 降级为光晕, alpha 降低
      sc.alpha = 0.38 * clamp(smooth(-3.0, 0.5, sunEl) * 1.0 + 0.08, 0, 1);
      const size = 190 + 86 * warm;
      sunBill.width = size;
      sunBill.height = size;
      // 太阳在屏幕上的位置（供黄昏暖色霞光 CSS 叠加层跟随太阳）
      const sw = Cesium.SceneTransforms.worldToWindowCoordinates(scene, scratch.sunPos, scratch.win);
      if (sw) {
        const cw = scene.canvas.clientWidth || 1;
        const ch = scene.canvas.clientHeight || 1;
        skyInfo.sunX = clamp((sw.x / cw) * 100, -25, 125);
        skyInfo.sunY = clamp((sw.y / ch) * 100, -25, 125);
        skyInfo.sunFront = true;
      } else {
        skyInfo.sunFront = false;
      }
    } else {
      skyInfo.sunFront = false;
    }
    skyInfo.golden = clamp(1 - smooth(1.0, 16.0, sunEl), 0, 1);
    skyInfo.moonEl = moonEl;
    skyInfo.moonAz = moonAz;

    // 月亮模型：夜间（太阳落到地平线下）出现，位置与月相同步（v9：地面 3.2 km / 太空 5000 km，规避场景雾）
    const MD = inSpace ? D_MOON_FAR : D_MOON_NEAR;
    Cesium.Cartesian3.multiplyByScalar(scratch.moonDir, MD, scratch.moonPos);
    Cesium.Matrix4.multiplyByPointAsVector(scratch.camEnuM, scratch.moonPos, scratch.moonPos);
    Cesium.Cartesian3.add(camera.positionWC, scratch.moonPos, scratch.moonPos);
    moonBill.position = scratch.moonPos;
    const showMoon = effectsOn && moonEl > -2.0 && sunEl < 2.0;
    moonBill.show = showMoon;
    if (moon3D) {
      moon3D.show = showMoon;
      if (showMoon) {
        moon3D.scale = 6.5e4 * (MD / D_MOON_FAR);
        moon3D.modelMatrix = Cesium.Matrix4.fromTranslation(scratch.moonPos, moon3D.modelMatrix);
      }
    }
    if (showMoon) {
      const mh = clamp(Math.sin(Cesium.Math.toRadians(moonEl)) * 0.65 + 0.5, 0.3, 1.0);
      const mb = 0.45 + 0.55 * clamp(moonStrength, 0, 2);
      moonBill.color = new Cesium.Color(
        clamp(moonTint[0] * mb, 0, 1),
        clamp(moonTint[1] * mb, 0, 1),
        clamp(moonTint[2] * mb, 0, 1),
        clamp(mh * (0.45 + 0.5 * clamp(moonStrength, 0, 1.6)), 0, 1) * 0.42
      );
      const msz = 58 + 48 * clamp(moonStrength, 0, 2) * (0.65 + 0.35 * mh) * (1 - 0.50 * clamp(sunEl / 6, 0, 1));
      moonBill.width = msz;
      moonBill.height = msz;
      const mw = Cesium.SceneTransforms.worldToWindowCoordinates(scene, scratch.moonPos, scratch.win);
      if (mw) {
        const cw = scene.canvas.clientWidth || 1;
        const ch = scene.canvas.clientHeight || 1;
        skyInfo.moonX = clamp((mw.x / cw) * 100, -25, 125);
        skyInfo.moonY = clamp((mw.y / ch) * 100, -25, 125);
        skyInfo.moonFront = true;
      } else {
        skyInfo.moonFront = false;
      }
    } else {
      skyInfo.moonFront = false;
    }

    // 平行光：白天太阳色温/强度随高度变化，夜间按「月亮亮度/色调」补光
    const light = scene.light;
    if (light && light.color) {
      if (inSpace) {
        // v21: 太空视角地球由真实太阳光照明（不受地面夜间月光亮度影响）
        light.intensity = 1.18;
        light.color.red = 1.0;
        light.color.green = 0.99;
        light.color.blue = 0.97;
      } else if (theme === 'night') {
        const ms = clamp(moonStrength, 0, 2);
        light.intensity = 0.10 + 0.22 * ms;
        light.color.red = clamp(moonTint[0], 0, 1);
        light.color.green = clamp(moonTint[1], 0, 1);
        light.color.blue = clamp(moonTint[2], 0, 1);
      } else {
        // v8: 白天平行光增强（更强直射 + 更高对比），太阳高度越低色温越暖（日出日落金橙）
        const dayF = smooth(-5, 6, sunEl);
        const high = smooth(4, 28, sunEl);
        light.intensity = Math.max(0.36, dayF * (1.9 + 2.5 * high));
        light.color.red = 1.0;
        light.color.green = 0.50 + 0.47 * high;
        light.color.blue = 0.26 + 0.68 * high;
      }
    }

    // 天空大气（瑞利/米氏散射由 Cesium 物理模型负责，这里按昼夜/黄金时刻微调色相与亮度）
    const atm = scene.skyAtmosphere;
    if (atm) {
      // 地面夜景：关闭单次散射大气壳（否则太阳在地平线下 40° 仍会被算成整片亮青色天空，遮住星空），
      // 城市地平线的青蓝雾辉由 CSS .is-night .scene-tint 负责；进入太空后重新打开以显示地球大气辉光边缘。
      const nightGround = (theme === 'night' || sunEl < -4) && !inSpace;
      atm.show = !nightGround;
      if (nightGround) {
        atm.hueShift = -0.03;
        atm.saturationShift = 0.08;
        atm.brightnessShift = -0.02;
        atm.atmosphereLightIntensity = 12.0;
      } else if (inSpace) {
        // v21: 太空视角关闭大气辉光壳，地球不再「发光」
        atm.show = false;
      } else {
        const golden = 1 - smooth(3, 24, sunEl);
        // v9: 正午天空更深邃通透（压亮度、提饱和、偏蓝），日出日落时更暖更橙
        atm.hueShift = -0.02 - 0.03 * golden;
        atm.saturationShift = 0.15 + 0.22 * golden;
        atm.brightnessShift = -0.06 + 0.085 * golden;
        atm.atmosphereLightIntensity = 40.0 + 22.0 * golden;
      }
    }
  }

  function updateSpace() {
    const h = camera.positionCartographic.height;
    const sp = h > 160000;
    if (sp !== inSpace) {
      inSpace = sp;
      // v21 太空视角：真实昼夜晨昏线（按太阳光照明）；关闭大气辉光；隐藏六面拼接星空，由程序化银河背景接管
      scene.globe.enableLighting = inSpace;
      scene.globe.showGroundAtmosphere = false;
      if (inSpace) {
        scene.globe.lightingFadeOutDistance = 8.0e7;
        scene.globe.lightingFadeInDistance = 1.0e8;
        scene.globe.nightFadeOutDistance = 8.0e7;
        scene.globe.nightFadeInDistance = 1.0e8;
      }
      if (scene.skyBox) scene.skyBox.show = !inSpace;
      if (scene.fog) scene.fog.enabled = !inSpace;
      applySunAndAtmosphere();
      if (onSpace) onSpace(inSpace);
    }
  }

  function notifyTime() {
    if (onTime) onTime(hour, sunEl, sunAz, skyInfo);
  }

  let acc = 0;
  let lastNow = performance.now();

  function refresh(force) {
    applyClock();
    computeSun();
    applySunAndAtmosphere();
    notifyTime();
    if (force) {
      // 主题自动切换：太阳落到地平线以下一定程度进入夜景，升起来回到日间
      const want = sunEl < -3.0 ? 'night' : 'day';
      if (want !== theme && onAutoTheme) onAutoTheme(want);
    }
  }

  // 初始化一次
  refresh(false);

  return {
    get hour() {
      return hour;
    },
    get hoursPerSec() {
      return hoursPerSec;
    },
    get moonEl() {
      return moonEl;
    },
    get moonAz() {
      return moonAz;
    },
    get sky() {
      return skyInfo;
    },
    get sunEl() {
      return sunEl;
    },
    get sunAz() {
      return sunAz;
    },
    get inSpace() {
      return inSpace;
    },
    setHour(h) {
      hour = ((h % 24) + 24) % 24;
      applyClock();
      computeSun();
      applySunAndAtmosphere();
      notifyTime();
      // 主题自动匹配（手动拖时间也会切换昼夜）
      const want = sunEl < -3.0 ? 'night' : 'day';
      if (want !== theme && onAutoTheme) onAutoTheme(want);
    },
    setCycle(on) {
      cycleOn = !!on;
    },
    setSpeed(v) {
      hoursPerSec = clamp(Number(v) || DEFAULT_HOURS_PER_SEC, 0.01, 3.0);
    },
    setMoon(opt) {
      if (opt && opt.strength != null) moonStrength = clamp(Number(opt.strength), 0, 2);
      if (opt && Array.isArray(opt.color)) moonTint = opt.color.slice(0, 3).map((x) => clamp(Number(x), 0, 1));
      applySunAndAtmosphere();
    },
    setEffects(on) {
      effectsOn = !!on;
      applySunAndAtmosphere();
    },
    setCloudSpeedMul(m) {
      cloudSpeedMul = clamp(Number(m) || 1, 0.2, 6);
    },
    setTheme(t) {
      theme = t;
      applySunAndAtmosphere();
    },
    tick() {
      if (disposed) return;
      const now = performance.now();
      let dt = (now - lastNow) / 1000;
      lastNow = now;
      if (!(dt > 0)) dt = 0.016;
      if (dt > 0.2) dt = 0.2;

      if (cycleOn) hour = (hour + dt * hoursPerSec) % 24;
      applyClock();
      acc += dt;
      const force = acc >= 0.09;
      if (force) {
        acc = 0;
        computeSun();
        applySunAndAtmosphere();
        notifyTime();
        const want = sunEl < -3.0 ? 'night' : 'day';
        if (want !== theme && onAutoTheme) onAutoTheme(want);
      }
      updateClouds(dt);
      updateBirds(dt);
      // 太空检测（节流 0.3 s）
      lastSpaceCheck += dt;
      if (lastSpaceCheck > 0.3) {
        lastSpaceCheck = 0;
        updateSpace();
      }
    },
    dispose() {
      disposed = true;
      try {
        if (scene.primitives.contains(sunBC)) scene.primitives.remove(sunBC);
        if (scene.primitives.contains(moonBC)) scene.primitives.remove(moonBC);
        if (scene.primitives.contains(cloudBC)) scene.primitives.remove(cloudBC);
        if (scene.primitives.contains(birdBC)) scene.primitives.remove(birdBC);
        if (sun3D && scene.primitives.contains(sun3D)) scene.primitives.remove(sun3D);
        if (moon3D && scene.primitives.contains(moon3D)) scene.primitives.remove(moon3D);
      } catch (e) {
        /* ignore */
      }
    },
  };
}
