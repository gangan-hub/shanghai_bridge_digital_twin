/* ============================================================================
 * 真三维宇宙尺度场景（v8 · Three.js WebGL）—— 替换 v6 的 Canvas 2D 宇宙视图
 *
 *  物理与尺度（1 场景单位 = 1000 km，日心黄道坐标系：X 春分点 / Y 黄道北 / Z = -Y黄道）：
 *   - 太阳位于原点，半径 696,340 km；地球绕日按开普勒方程公转（a=1 AU, e=0.0167, T=365.256 d）
 *   - 地球自转轴倾角 23.44°，自转周期 23.934 h（与地面 Cesium 日照时间同步 → 晨昏线/昼夜随之移动）
 *   - 月球绕地 384,400 km、轨道倾角 5.145°、周期 27.32 d、潮汐锁定；被太阳照亮呈现真实月相
 *   - 水星…海王星八大行星按真实轨道根数运行（远距离时按最小屏幕像素放大显示）
 *
 *  渲染（全部 3D 球体 + 真实纹理 + 程序化着色器，不用 2D 贴图冒充）：
 *   - 地球：8K 日面/夜面城市灯光/云层/水体掩膜，自定义 PBR 风格着色器（晨昏线暖色、海洋镜面高光、
 *           云影、夜面灯光、大气边缘瑞利辉光）
 *   - 太阳：程序化米粒组织着色器球体 + 日冕/星芒/横向光条 全屏加色着色器（HDR）
 *   - 月球/行星：真实表面贴图 + 太阳方向光照（无贴图黑球问题）
 *   - 星空：真实 3D 点云（色温/星等分布 + 银河带密集成带）挂相机；银河系为 3D 棒旋点云
 *
 *  交互：滚轮缩放（lnR 平滑）、拖拽绕焦点旋转；焦点在地球↔太阳↔银心之间平滑过渡
 *  接口与 twinCosmos 保持一致：{ active, lnR, enter, exit, zoomTo, getBodies, dispose, state }
 * ========================================================================== */
import * as THREE from 'three';

const KM_PER_AU = 1.495978707e8;
const KM_PER_LY = 9.4607e12;
const AU = KM_PER_AU / 1000; // units
const LY = KM_PER_LY / 1000; // units
const RE = 6.371; // 地球半径 units
const RM = 1.7374; // 月球半径
const RS = 696.34; // 太阳半径
const MOON_D = 384.4; // 地月距离 units
const GAL_R = 4.4e4 * LY; // 银河系半径 units（约 4.4 万光年可视半径）
const LN_MIN = Math.log(2.2e4); // 最近：2.2 万 km（贴地）
const LN_MAX = Math.log(2.8e18); // 最远：银河系全景
const ZOOM_K = 0.5; // 相机距焦点 = R/1000 * ZOOM_K（units）
const FOV = 48;
const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);
const DEFAULT_DAYS = (Date.UTC(2026, 8, 23, 6, 0, 0) - J2000_MS) / 86400000;
const OBLIQUITY = (23.4393 * Math.PI) / 180;
const MOON_INC = (5.145 * Math.PI) / 180;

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

/* 行星轨道根数（J2000）：a(AU) e T(天) ω(°) M0(°) 半径(km) 最小像素 贴图 名称 */
const PLANETS = [
  { id: 'mercury', name: '水星', a: 0.3871, e: 0.2056, T: 87.97, w: 77.46, M0: 174.8, rk: 2439.7, minPx: 1.8, tex: 'mercury.jpg', col: 'rgba(214,206,196,0.95)' },
  { id: 'venus', name: '金星', a: 0.7233, e: 0.0068, T: 224.7, w: 131.6, M0: 50.4, rk: 6051.8, minPx: 2.4, tex: 'venus_atmosphere.jpg', col: 'rgba(244,222,170,0.95)' },
  { id: 'earth', name: '地球', a: 1.0, e: 0.0167, T: 365.256, w: 102.9, M0: 357.5, rk: 6371, minPx: 3.4, tex: null, col: 'rgba(170,214,255,0.98)' },
  { id: 'mars', name: '火星', a: 1.5237, e: 0.0934, T: 686.98, w: 336.1, M0: 19.4, rk: 3389.5, minPx: 2.2, tex: 'mars.jpg', col: 'rgba(255,160,120,0.95)' },
  { id: 'jupiter', name: '木星', a: 5.2029, e: 0.0484, T: 4332.6, w: 14.75, M0: 20.0, rk: 69911, minPx: 3.8, tex: 'jupiter.jpg', col: 'rgba(244,206,160,0.95)' },
  { id: 'saturn', name: '土星', a: 9.537, e: 0.0539, T: 10759.2, w: 92.4, M0: 317.0, rk: 58232, minPx: 3.8, tex: 'saturn.jpg', col: 'rgba(243,226,184,0.95)' },
  { id: 'uranus', name: '天王星', a: 19.19, e: 0.0473, T: 30685, w: 170.96, M0: 142.2, rk: 25362, minPx: 2.6, tex: 'uranus.jpg', col: 'rgba(170,232,240,0.95)' },
  { id: 'neptune', name: '海王星', a: 30.07, e: 0.0086, T: 60190, w: 44.97, M0: 256.2, rk: 24622, minPx: 2.6, tex: 'neptune.jpg', col: 'rgba(130,165,255,0.95)' },
];
const EARTH_P = PLANETS[2];

function solveKepler(M, e) {
  let E = M + e * Math.sin(M) * (1 + e * Math.cos(M));
  for (let i = 0; i < 6; i += 1) {
    const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= d;
    if (Math.abs(d) < 1e-8) break;
  }
  return E;
}
/* 日心坐标（units）：返回 {x, y}（黄道面内，y 为前进方向） */
function planetPosAU(p, days) {
  const M = (p.M0 * Math.PI) / 180 + (days / p.T) * Math.PI * 2;
  const E = solveKepler(((M % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2), p.e);
  const xv = p.a * (Math.cos(E) - p.e);
  const yv = p.a * Math.sqrt(1 - p.e * p.e) * Math.sin(E);
  const w = (p.w * Math.PI) / 180;
  return { x: (xv * Math.cos(w) - yv * Math.sin(w)) * AU, y: (xv * Math.sin(w) + yv * Math.cos(w)) * AU };
}

/* ============================== 着色器 ============================== */
const NOISE_GLSL = `
float hash31(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x){
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash31(i + vec3(0.0,0.0,0.0)), hash31(i + vec3(1.0,0.0,0.0)), f.x),
                 mix(hash31(i + vec3(0.0,1.0,0.0)), hash31(i + vec3(1.0,1.0,0.0)), f.x), f.y),
             mix(mix(hash31(i + vec3(0.0,0.0,1.0)), hash31(i + vec3(1.0,0.0,1.0)), f.x),
                 mix(hash31(i + vec3(0.0,1.0,1.0)), hash31(i + vec3(1.0,1.0,1.0)), f.x), f.y), f.z);
}
float fbm(vec3 p){ float a = 0.5; float s = 0.0; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s; }
`;

const EARTH_VS = `
varying vec3 vN;
varying vec3 vW;
varying vec2 vUv;
void main(){
  vUv = uv;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const EARTH_FS = `
uniform sampler2D uDay;
uniform sampler2D uNight;
uniform sampler2D uCloud;
uniform sampler2D uWater;
uniform sampler2D uTopo;
uniform vec3 uSunDir;
uniform float uCloudShift;
uniform float uTime;
varying vec3 vN;
varying vec3 vW;
varying vec2 vUv;
void main(){
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 L = normalize(uSunDir);
  float ndl = dot(N, L);
  vec3 dayC = texture2D(uDay, vUv).rgb;
  vec3 nightC = texture2D(uNight, vUv).rgb;
  float cloud = texture2D(uCloud, vec2(fract(vUv.x + uCloudShift), vUv.y)).r;
  float water = texture2D(uWater, vUv).r;
  float topo = texture2D(uTopo, vUv).r;

  // 昼半球：软晨昏线 + 地形明暗（用高程做一点假凹凸光照）
  float lit = clamp((ndl + 0.10) / 1.10, 0.0, 1.0);
  float dayAmt = smoothstep(-0.055, 0.22, ndl);
  float relief = 0.90 + 0.20 * topo;
  vec3 col = dayC * relief * (0.065 + 1.08 * pow(lit, 0.86)) * vec3(1.0, 0.975, 0.93);

  // 瑞利散射：向光面边缘泛蓝
  float ndv = max(dot(N, V), 0.0);
  float fres = pow(1.0 - ndv, 2.6);
  col = mix(col, col * vec3(0.80, 0.90, 1.08) + vec3(0.014, 0.028, 0.056) * lit, fres * 0.40);

  // 晨昏带暖色（日出 / 日落）
  float term = smoothstep(0.34, 0.0, abs(ndl - 0.02));
  col = mix(col, col * vec3(1.28, 0.80, 0.52) + vec3(0.085, 0.030, 0.004), term * (0.34 + 0.42 * fres) * dayAmt);

  // 海洋镜面高光（太阳反射点）
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 110.0) * water * smoothstep(0.0, 0.22, ndl);
  col += vec3(1.0, 0.95, 0.84) * spec * 1.15;

  // 云层：受光 + 云影
  float cl = cloud * (0.16 + 0.86 * smoothstep(-0.06, 0.30, ndl));
  vec3 cloudCol = vec3(1.0, 0.99, 0.975) * (0.22 + 0.82 * lit);
  col = mix(col, cloudCol, clamp(cl * 0.90, 0.0, 1.0));
  col *= 1.0 - 0.30 * cloud * smoothstep(0.08, 0.55, ndl) * (1.0 - cloud);

  // 夜面：城市灯光 + 极弱地球反照
  float nightAmt = 1.0 - dayAmt;
  vec3 lights = nightC * vec3(1.05, 0.86, 0.58) * 1.65;
  col += lights * nightAmt * (1.0 - cloud * 0.86);
  col += dayC * vec3(0.009, 0.016, 0.030) * nightAmt;

  // v21: 去掉发光边缘，只留极薄的真实大气轮廓
  float halo = pow(1.0 - ndv, 4.2) * (0.10 + 0.45 * smoothstep(-0.12, 0.40, ndl));
  col += vec3(0.30, 0.48, 0.86) * halo * 0.12;

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const ROCK_VS = `
varying vec3 vN;
varying vec3 vW;
varying vec2 vUv;
void main(){
  vUv = uv;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const ROCK_FS = `
uniform sampler2D uMap;
uniform vec3 uSunDir;
uniform float uAmbient;
uniform float uGain;
uniform float uLimb;
varying vec3 vN;
varying vec3 vW;
varying vec2 vUv;
void main(){
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 L = normalize(uSunDir);
  float ndl = dot(N, L);
  vec3 alb = texture2D(uMap, vUv).rgb;
  float lit = clamp((ndl + 0.015) / 1.015, 0.0, 1.0);
  vec3 col = alb * (uAmbient + pow(lit, 0.88) * uGain);
  // 背光面微弱星光/行星反照
  col += alb * vec3(0.020, 0.024, 0.032) * (1.0 - lit);
  float ndv = max(dot(N, V), 0.0);
  col *= mix(1.0, 0.72 + 0.28 * pow(ndv, 0.45), uLimb);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const SUN_VS = `
varying vec3 vN;
varying vec3 vW;
varying vec3 vL;
void main(){
  vL = position;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const SUN_FS = `
uniform float uTime;
varying vec3 vN;
varying vec3 vW;
varying vec3 vL;
${NOISE_GLSL}
void main(){
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float ndv = max(dot(N, V), 0.0);
  float t = uTime * 0.022;
  float n1 = fbm(vL * 2.4 + vec3(0.0, t, 0.0));
  float n2 = fbm(vL * 6.2 - vec3(t * 1.2, 0.0, t * 0.6));
  float gran = 0.52 + 0.46 * n1 + 0.30 * (n2 - 0.5);
  vec3 cool = vec3(0.70, 0.18, 0.02);
  vec3 mid = vec3(1.0, 0.58, 0.14);
  vec3 hot = vec3(1.0, 0.93, 0.70);
  vec3 c = mix(cool, mid, smoothstep(0.18, 0.60, gran));
  c = mix(c, hot, smoothstep(0.60, 0.94, gran));
  // 亮斑（谱斑）
  c += vec3(1.0, 0.85, 0.55) * pow(max(n2 - 0.62, 0.0) * 2.6, 2.0) * 0.8;
  // 临边昏暗
  c *= 0.48 + 0.62 * pow(ndv, 0.55);
  gl_FragColor = vec4(c * 2.9, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const GLOW_VS = `
varying vec2 vUv;
void main(){
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const GLOW_FS = `
uniform float uTime;
varying vec2 vUv;
void main(){
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float ang = atan(p.y, p.x);
  float n = 0.5 + 0.5 * sin(ang * 11.0 + uTime * 0.15) * sin(ang * 5.0 - uTime * 0.11 + 1.7);
  float core = exp(-r * r * 300.0);
  float halo1 = exp(-r * 6.8) * 0.58;
  float halo2 = exp(-r * 2.75) * 0.16;
  halo2 *= 0.85 + 0.15 * n;
  float ray6 = pow(abs(cos(ang * 3.0 + 0.45)), 64.0) * exp(-r * 4.0) * 0.95;
  float ray12 = pow(abs(cos(ang * 6.0 + 1.05)), 110.0) * exp(-r * 6.2) * 0.55;
  float rayDiag = pow(abs(cos(ang * 4.0 + 0.78)), 160.0) * exp(-r * 8.5) * 0.42;
  float streak = exp(-abs(p.y) * 190.0) * exp(-abs(p.x) * 2.7) * 0.55;
  vec3 cCore = vec3(1.0, 0.985, 0.94);
  vec3 cRay = vec3(1.0, 0.80, 0.46);
  vec3 cHalo = vec3(1.0, 0.56, 0.20);
  vec3 col = cCore * core * 11.0 + cRay * (ray6 + ray12 + rayDiag + streak) * 1.9 + cHalo * (halo1 + halo2) * 1.5;
  col *= smoothstep(1.0, 0.70, r);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const POINT_VS = `
uniform float uPx;
attribute float aSize;
attribute vec3 aColor;
attribute float aAlpha;
varying vec3 vC;
varying float vA;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = max(1.0, aSize * uPx);
  vC = aColor;
  vA = aAlpha;
}
`;
const POINT_FS = `
varying vec3 vC;
varying float vA;
void main(){
  vec2 q = gl_PointCoord - 0.5;
  float d = length(q) * 2.0;
  if (d > 1.0) discard;
  float a = exp(-d * d * 3.6) * (1.0 - smoothstep(0.78, 1.0, d));
  gl_FragColor = vec4(vC * a * vA, a * vA);
  #include <colorspace_fragment>
}
`;

const LINE_VS = `
void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const LINE_FS = `
uniform vec3 uColor;
uniform float uAlpha;
void main(){
  gl_FragColor = vec4(uColor * uAlpha, uAlpha);
  #include <colorspace_fragment>
}
`;

/* ============================== 星空生成 ============================== */
/* 黑体色温 -> RGB（简化 Tanner Helland 近似） */
function bbColor(temp) {
  const t = temp / 100;
  let r; let g; let b;
  if (t <= 66) {
    r = 255;
    g = 99.47 * Math.log(t) - 161.12;
    b = t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  } else {
    r = 329.7 * Math.pow(t - 60, -0.1332);
    g = 288.12 * Math.pow(t - 60, -0.0755);
    b = 255;
  }
  return [clamp(r, 0, 255) / 255, clamp(g, 0, 255) / 255, clamp(b, 0, 255) / 255];
}

/* 银河坐标系（用于把密集星带放在天球上的固定倾斜大圆） */
const GAL_NORMAL = new THREE.Vector3(0.42, 0.80, -0.42).normalize();
const GAL_T1 = new THREE.Vector3().crossVectors(GAL_NORMAL, new THREE.Vector3(0, 1, 0)).normalize();
const GAL_T2 = new THREE.Vector3().crossVectors(GAL_NORMAL, GAL_T1).normalize();

function buildStarGeometry() {
  const rnd = rng(90210);
  const pos = []; const col = []; const size = []; const alpha = [];
  const add = (dir, r, g, b, s, a) => {
    pos.push(dir.x, dir.y, dir.z); col.push(r, g, b); size.push(s); alpha.push(a);
  };
  const randDir = () => {
    const z = rnd() * 2 - 1; const t = rnd() * Math.PI * 2; const s = Math.sqrt(1 - z * z);
    return new THREE.Vector3(s * Math.cos(t), z, s * Math.sin(t));
  };
  // 1) 各向同性背景星（按星等分布：暗多亮少）
  for (let i = 0; i < 5200; i += 1) {
    const mag = Math.pow(rnd(), 5.2); // 0..1，越大越亮
    const temp = 3200 + rnd() * 9000;
    const c = bbColor(temp);
    const k = 0.55 + 0.45 * mag;
    add(randDir(), c[0] * k, c[1] * k, c[2] * k, 0.8 + 2.4 * mag, 0.55 + 0.45 * mag);
  }
  // 2) 银河带：沿大圆高斯分布（银经方向朝银心更密更亮）
  for (let i = 0; i < 9000; i += 1) {
    const lon = rnd() * Math.PI * 2;
    // 朝银心方向（lon≈0）密度加权：拒绝采样
    const w = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.cos(lon), 1.6);
    if (rnd() > w) continue;
    const lat = (rnd() + rnd() + rnd() - 1.5) * 0.20; // 约 ±17° 高斯
    const latR = lat * Math.PI;
    const d = new THREE.Vector3()
      .addScaledVector(GAL_T1, Math.cos(lon) * Math.cos(latR))
      .addScaledVector(GAL_T2, Math.sin(lon) * Math.cos(latR))
      .addScaledVector(GAL_NORMAL, Math.sin(latR));
    const core = Math.pow(0.5 + 0.5 * Math.cos(lon), 2.2);
    const temp = 3400 + rnd() * 4500 + core * 900;
    const c = bbColor(temp);
    const k = (0.30 + 0.45 * rnd()) * (0.65 + 0.55 * core);
    add(d, c[0] * k * 1.05, c[1] * k * 0.98, c[2] * k * 0.90, 0.6 + 0.85 * rnd(), 0.28 + 0.36 * rnd() + 0.22 * core);
  }
  // 3) 银河尘埃带（沿银道面略偏一侧，更暗，形成明暗层次）
  for (let i = 0; i < 1400; i += 1) {
    const lon = rnd() * Math.PI * 2;
    const lat = (rnd() + rnd() - 1.0) * 0.055;
    const latR = lat * Math.PI;
    const d = new THREE.Vector3()
      .addScaledVector(GAL_T1, Math.cos(lon) * Math.cos(latR))
      .addScaledVector(GAL_T2, Math.sin(lon) * Math.cos(latR))
      .addScaledVector(GAL_NORMAL, Math.sin(latR));
    add(d, 0.012, 0.014, 0.022, 2.2 + 2.0 * rnd(), 0.55);
  }
  // 4) 亮星（带十字光芒感：中心大点 + 微弱光晕点）
  const BRIGHT = [
    { n: '天狼星', temp: 9900, mag: 1.0 }, { n: '织女星', temp: 9600, mag: 0.86 }, { n: '大角星', temp: 4300, mag: 0.9 },
    { n: '参宿四', temp: 3500, mag: 0.92 }, { n: '参宿七', temp: 12000, mag: 0.85 }, { n: '牛郎星', temp: 7700, mag: 0.8 },
    { n: '老人星', temp: 7400, mag: 1.0 }, { n: '南门二', temp: 5800, mag: 0.86 }, { n: '五车二', temp: 5000, mag: 0.82 },
    { n: '毕宿五', temp: 3900, mag: 0.84 }, { n: '心宿二', temp: 3400, mag: 0.8 }, { n: '轩辕十四', temp: 10000, mag: 0.74 },
  ];
  for (let i = 0; i < BRIGHT.length; i += 1) {
    const b = BRIGHT[i];
    const c = bbColor(b.temp);
    const d = randDir();
    // 亮星偏向银道面/黄道附近
    add(d, c[0] * b.mag, c[1] * b.mag, c[2] * b.mag, 3.4 + 2.0 * b.mag, 1.0);
    add(d, c[0] * 0.55, c[1] * 0.55, c[2] * 0.55, 7.0 + 4.0 * b.mag, 0.16);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
  g.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alpha, 1));
  return g;
}

/* 3D 银河系（棒旋）：位置单位 units，中心在原点（group 负责放置与倾斜） */
function buildGalaxyGeometry() {
  const rnd = rng(777001);
  const pos = []; const col = []; const size = []; const alpha = [];
  const push = (x, y, z, r, g, b, s, a) => { pos.push(x, y, z); col.push(r, g, b); size.push(s); alpha.push(a); };
  // 旋臂
  for (let arm = 0; arm < 4; arm += 1) {
    const phase = (arm * Math.PI) / 2 + (arm % 2 ? 0.28 : 0);
    for (let i = 0; i < 3400; i += 1) {
      const t = Math.pow(rnd(), 0.62); // 0..1 沿旋臂
      const rr = 0.07 + 0.93 * t;
      const spread = (rnd() + rnd() + rnd() - 1.5) * (0.10 + 0.14 * t);
      const th = phase + t * 4.4 + spread;
      const x = Math.cos(th) * rr * GAL_R;
      const z = Math.sin(th) * rr * GAL_R;
      const y = (rnd() + rnd() - 1.0) * GAL_R * (0.012 + 0.02 * (1 - t));
      // 内暖外蓝，少量粉色电离氢区
      const k = rnd();
      let c;
      if (k < 0.05) c = [1.0, 0.62, 0.78];
      else c = [0.62 + 0.38 * (1 - t), 0.72 + 0.16 * (1 - t), 1.0 - 0.22 * (1 - t)];
      const br = 0.62 + 0.55 * rnd();
      push(x, y, z, c[0] * br, c[1] * br, c[2] * br, 0.9 + 1.8 * rnd(), 0.5 + 0.45 * rnd());
      // 旋臂柔光（稀疏的大尺寸低透明点叠加出星云感）
      if (rnd() < 0.06) push(x, y, z, c[0] * 0.55, c[1] * 0.55, c[2] * 0.6, 16 + 22 * rnd(), 0.035);
    }
  }
  // 盘面弥散
  for (let i = 0; i < 5200; i += 1) {
    const rr = Math.pow(rnd(), 0.55) * 1.02;
    const th = rnd() * Math.PI * 2;
    const x = Math.cos(th) * rr * GAL_R; const z = Math.sin(th) * rr * GAL_R;
    const y = (rnd() + rnd() - 1.0) * GAL_R * 0.028;
    const br = 0.34 + 0.36 * rnd();
    push(x, y, z, 0.74 * br, 0.80 * br, 1.0 * br, 0.8 + 1.2 * rnd(), 0.34 + 0.36 * rnd());
  }
  // 核球 + 棒
  for (let i = 0; i < 4200; i += 1) {
    const rr = 0.15 * Math.pow(rnd(), 1.9);
    const th = rnd() * Math.PI * 2; const ph = Math.acos(rnd() * 2 - 1);
    const x = rr * Math.sin(ph) * Math.cos(th) * GAL_R * 1.5;
    const z = rr * Math.sin(ph) * Math.sin(th) * GAL_R * 0.85;
    const y = rr * Math.cos(ph) * GAL_R * 0.55;
    const br = 0.55 + 0.45 * rnd();
    push(x, y, z, 1.0 * br, 0.86 * br, 0.62 * br, 1.0 + 1.6 * rnd(), 0.55 + 0.45 * rnd());
  }
  // 核球柔光（少量大尺寸暖色点叠加）
  for (let i = 0; i < 90; i += 1) {
    const rr = 0.05 * Math.pow(rnd(), 1.4) * GAL_R;
    const th = rnd() * Math.PI * 2; const ph = Math.acos(rnd() * 2 - 1);
    push(rr * Math.sin(ph) * Math.cos(th), rr * Math.cos(ph) * 0.5, rr * Math.sin(ph) * Math.sin(th), 1.0, 0.84, 0.58, 34 + 40 * rnd(), 0.13);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
  g.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alpha, 1));
  return g;
}

/* 某个行星轨道椭圆采样（黄道面，units） */
function orbitPoints(p, n = 256) {
  const pts = new Float32Array((n + 1) * 3);
  const e = p.e; const a = p.a * AU; const b = a * Math.sqrt(1 - e * e);
  const w = (p.w * Math.PI) / 180;
  for (let k = 0; k <= n; k += 1) {
    const th = (k / n) * Math.PI * 2;
    const ex = a * Math.cos(th) - e * a;
    const ey = b * Math.sin(th);
    const wx = ex * Math.cos(w) - ey * Math.sin(w);
    const wy = ex * Math.sin(w) + ey * Math.cos(w);
    pts[k * 3] = wx; pts[k * 3 + 1] = 0; pts[k * 3 + 2] = -wy;
  }
  return pts;
}

export function createCosmos({ rootEl, skyBase, onState, onExit, getSpeed, getDays }) {
  const TEX = `${skyBase}tex/`;
  // 两个画布：WebGL + 2D 标签层
  const cv = document.createElement('canvas');
  cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;z-index:4;display:none;background:#01030a;outline:none;touch-action:none;cursor:grab;';
  cv.tabIndex = 0;
  rootEl.appendChild(cv);
  const lcv = document.createElement('canvas');
  lcv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;z-index:5;display:none;pointer-events:none;';
  rootEl.appendChild(lcv);
  const lctx = lcv.getContext('2d');

  let active = false;
  let disposed = false;
  let started = false;
  let W = 1280;
  let H = 760;
  let dpr = 1;
  let lnR = Math.log(6.5e4);
  let targetLn = lnR;
  let yaw = 0; let pitch = 0.1; let tYaw = 0; let tPitch = 0.1;
  let simDays = getDays ? getDays() : DEFAULT_DAYS;
  let tAnim = 0;
  let lastNow = performance.now();
  let raf = 0;
  let lastBodies = null;
  let daysPerSec = 0.42;
  let dragging = false;
  let dragX = 0; let dragY = 0; let dragMoved = 0;

  let renderer; let scene; let camera;
  let sunMesh; let sunGlow; let sunGlowMat; let sunMat;
  let earthTilt; let earthMesh; let earthMat;
  let moonOrbitGroup; let moonMesh; let moonMat; let moonOrbitLine;
  let planetObjs = []; // {p, mesh, mat, orbit, ring}
  let earthOrbitLine; let orbitLineMat;
  let starPts; let starMat; let starGroup; let galaxyPts; let galaxyGroup; let galaxyMat;
  let sunMarker; // 银河系中的太阳位置标记

  const galaxyCenter = new THREE.Vector3(-0.56 * 26000 * LY, 0.05 * 26000 * LY, 0.83 * 26000 * LY);

  /* ------------------------------ Three 初始化 ------------------------------ */
  function initThree() {
    if (started) return;
    started = true;
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setClearColor(0x01030a, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.1, 1e9);
    camera.up.set(0, 1, 0);
    scene.add(camera);

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const loader = new THREE.TextureLoader();
    const loadTex = (name, srgb = true) => {
      const t = loader.load(TEX + name);
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = THREE.ClampToEdgeWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      t.anisotropy = maxAniso;
      return t;
    };

    /* ---- 太阳 ---- */
    sunMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: SUN_VS,
      fragmentShader: SUN_FS,
    });
    sunMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), sunMat);
    sunMesh.scale.setScalar(RS);
    scene.add(sunMesh);
    sunGlowMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: GLOW_VS,
      fragmentShader: GLOW_FS,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
    });
    sunGlow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), sunGlowMat);
    sunGlow.renderOrder = 2;
    scene.add(sunGlow);

    /* ---- 地球 ---- */
    earthMat = new THREE.ShaderMaterial({
      uniforms: {
        uDay: { value: loadTex('earth_day.jpg') },
        uNight: { value: loadTex('earth_night.jpg') },
        uCloud: { value: loadTex('earth_clouds.jpg') },
        uWater: { value: loadTex('earth_water.png', false) },
        uTopo: { value: loadTex('earth_topo.png', false) },
        uSunDir: { value: new THREE.Vector3(1, 0, 0) },
        uCloudShift: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: EARTH_VS,
      fragmentShader: EARTH_FS,
    });
    earthMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 160, 96), earthMat);
    earthMesh.scale.setScalar(RE);
    earthTilt = new THREE.Group();
    earthTilt.add(earthMesh);
    scene.add(earthTilt);

    /* ---- 月球 ---- */
    moonMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: loadTex('moon.jpg') },
        uSunDir: { value: new THREE.Vector3(1, 0, 0) },
        uAmbient: { value: 0.012 },
        uGain: { value: 1.18 },
        uLimb: { value: 0.6 },
      },
      vertexShader: ROCK_VS,
      fragmentShader: ROCK_FS,
    });
    moonMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), moonMat);
    moonMesh.scale.setScalar(RM);
    moonOrbitGroup = new THREE.Group();
    moonOrbitGroup.rotation.x = MOON_INC;
    moonOrbitGroup.add(moonMesh);
    // 月球轨道线
    {
      const pts = [];
      for (let k = 0; k <= 180; k += 1) {
        const a = (k / 180) * Math.PI * 2;
        pts.push(Math.cos(a) * MOON_D, 0, -Math.sin(a) * MOON_D);
      }
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      moonOrbitLine = new THREE.Line(lg, new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(0.42, 0.62, 1.0) }, uAlpha: { value: 0.34 } },
        vertexShader: LINE_VS, fragmentShader: LINE_FS, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      moonOrbitGroup.add(moonOrbitLine);
    }
    scene.add(moonOrbitGroup);

    /* ---- 行星 ---- */
    for (let i = 0; i < PLANETS.length; i += 1) {
      const p = PLANETS[i];
      if (p.id === 'earth') { planetObjs.push({ p, mesh: null }); continue; }
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: loadTex(p.tex) },
          uSunDir: { value: new THREE.Vector3(1, 0, 0) },
          uAmbient: { value: 0.018 },
          uGain: { value: 1.12 },
          uLimb: { value: p.id === 'jupiter' || p.id === 'saturn' || p.id === 'uranus' || p.id === 'neptune' ? 0.85 : 0.35 },
        },
        vertexShader: ROCK_VS,
        fragmentShader: ROCK_FS,
      });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), mat);
      mesh.scale.setScalar(p.rk / 1000);
      scene.add(mesh);
      let ring = null;
      if (p.id === 'saturn') {
        const rg = new THREE.RingGeometry(1.28, 2.32, 160, 1);
        // 修正 ring 的 uv：让贴图沿半径方向展开（u=半径）
        const pos = rg.attributes.position; const uv = rg.attributes.uv;
        for (let k = 0; k < pos.count; k += 1) {
          const x = pos.getX(k); const y = pos.getY(k);
          const r = Math.hypot(x, y);
          uv.setXY(k, (r - 1.28) / (2.32 - 1.28), 0.5);
        }
        const rt = loadTex('saturn_ring.png');
        rt.wrapS = THREE.ClampToEdgeWrapping;
        const rm = new THREE.ShaderMaterial({
          uniforms: { uMap: { value: rt }, uSunDir: { value: new THREE.Vector3(1, 0, 0) } },
          vertexShader: `
            varying vec2 vUv; varying vec3 vN; varying vec3 vW;
            void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
          fragmentShader: `
            uniform sampler2D uMap; uniform vec3 uSunDir;
            varying vec2 vUv; varying vec3 vN; varying vec3 vW;
            void main(){
              vec4 t = texture2D(uMap, vec2(vUv.x, 0.5));
              float lit = 0.42 + 0.58 * abs(dot(normalize(vN), normalize(uSunDir)));
              gl_FragColor = vec4(t.rgb * lit * 1.15, t.a * 0.92);
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
            }`,
          transparent: true, side: THREE.DoubleSide, depthWrite: false,
        });
        ring = new THREE.Mesh(rg, rm);
        ring.rotation.x = -Math.PI / 2;
        ring.scale.setScalar((p.rk / 1000) * 1.0);
        mesh.add(ring); // ring 半径以行星半径为单位（RingGeometry 1.28..2.32 × 行星半径）
        ring.scale.setScalar(1.0);
      }
      const orbit = new THREE.Line(
        new THREE.BufferGeometry(),
        new THREE.ShaderMaterial({
          uniforms: { uColor: { value: new THREE.Color(0.40, 0.58, 1.0) }, uAlpha: { value: 0.28 } },
          vertexShader: LINE_VS, fragmentShader: LINE_FS, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
        })
      );
      orbit.frustumCulled = false;
      scene.add(orbit);
      planetObjs.push({ p, mesh, mat, orbit, ring, ringMat: ring ? ring.material : null });
    }
    // 地球轨道线（亮一些）
    {
      const pts = orbitPoints(EARTH_P, 360);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      earthOrbitLine = new THREE.Line(g, new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(0.46, 0.66, 1.0) }, uAlpha: { value: 0.42 } },
        vertexShader: LINE_VS, fragmentShader: LINE_FS, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      earthOrbitLine.frustumCulled = false;
      scene.add(earthOrbitLine);
    }

    /* ---- 星空（挂相机） ---- */
    starMat = new THREE.ShaderMaterial({
      uniforms: { uPx: { value: dpr } },
      vertexShader: POINT_VS,
      fragmentShader: POINT_FS,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
    });
    starPts = new THREE.Points(buildStarGeometry(), starMat);
    starPts.frustumCulled = false;
    starPts.renderOrder = -10;
    starGroup = new THREE.Group();
    starGroup.add(starPts);
    scene.add(starGroup);

    /* ---- 银河系 ---- */
    galaxyMat = new THREE.ShaderMaterial({
      uniforms: { uPx: { value: dpr } },
      vertexShader: POINT_VS,
      fragmentShader: POINT_FS,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: true,
    });
    galaxyPts = new THREE.Points(buildGalaxyGeometry(), galaxyMat);
    galaxyPts.frustumCulled = false;
    galaxyPts.renderOrder = -9;
    // 银盘相对黄道倾斜约 60°（倾斜放在外层 group，内层 galaxyPts 只绕自身法线自转）
    const galaxyTilt = new THREE.Group();
    galaxyTilt.quaternion.setFromEuler(new THREE.Euler(1.02, 0.3, 0.22));
    galaxyTilt.add(galaxyPts);
    galaxyGroup = new THREE.Group();
    galaxyGroup.add(galaxyTilt);
    galaxyGroup.position.copy(galaxyCenter);
    scene.add(galaxyGroup);
    // 银河系中的太阳位置标记（距银心 2.6 万光年，位于一条旋臂上）
    {
      const g = new THREE.BufferGeometry();
      const sunLocal = new THREE.Vector3(0.55 * GAL_R, 0, 0.05 * GAL_R);
      g.setAttribute('position', new THREE.Float32BufferAttribute([sunLocal.x, sunLocal.y, sunLocal.z], 3));
      g.setAttribute('aColor', new THREE.Float32BufferAttribute([1.0, 0.88, 0.55], 3));
      g.setAttribute('aSize', new THREE.Float32BufferAttribute([6.0], 1));
      g.setAttribute('aAlpha', new THREE.Float32BufferAttribute([1.0], 1));
      sunMarker = new THREE.Points(g, new THREE.ShaderMaterial({
        uniforms: { uPx: { value: dpr } }, vertexShader: POINT_VS, fragmentShader: POINT_FS,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
      }));
      sunMarker.frustumCulled = false;
      galaxyGroup.add(sunMarker);
    }

    onResize();
    window.addEventListener('resize', onResize);
  }

  function onResize() {
    if (!renderer) return;
    const w = rootEl.clientWidth || window.innerWidth || 1280;
    const h = rootEl.clientHeight || window.innerHeight || 720;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = w; H = h;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    lcv.width = Math.round(w * dpr); lcv.height = Math.round(h * dpr);
    lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (starMat) starMat.uniforms.uPx.value = dpr;
    if (galaxyMat) galaxyMat.uniforms.uPx.value = dpr;
  }

  /* ------------------------------ 交互 ------------------------------ */
  function onWheel(e) {
    if (!active) return;
    e.preventDefault();
    e.stopPropagation();
    const dir = e.deltaY > 0 ? 1 : -1;
    const step = 0.40;
    const next = clamp(targetLn + dir * step, LN_MIN, LN_MAX);
    if (dir < 0 && targetLn <= LN_MIN + 0.01) {
      exit(true);
      return;
    }
    targetLn = next;
  }
  function onDown(e) {
    if (!active) return;
    dragging = true;
    dragMoved = 0;
    dragX = e.clientX; dragY = e.clientY;
    cv.style.cursor = 'grabbing';
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  }
  function onMove(e) {
    if (!active || !dragging) return;
    const dx = e.clientX - dragX; const dy = e.clientY - dragY;
    dragX = e.clientX; dragY = e.clientY;
    dragMoved += Math.abs(dx) + Math.abs(dy);
    tYaw += dx * 0.0052;
    tPitch = clamp(tPitch + dy * 0.0042, -1.45, 1.45);
  }
  function onUp(e) {
    dragging = false;
    cv.style.cursor = 'grab';
    try { cv.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  }
  cv.addEventListener('wheel', onWheel, { passive: false });
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', onUp);
  cv.addEventListener('mousedown', (e) => e.stopPropagation());

  /* ------------------------------ 状态信息 ------------------------------ */
  function speedFactor() {
    const hs = getSpeed ? getSpeed() : 0.09;
    return clamp(hs / 0.09, 0.1, 8.0);
  }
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
    let phase = '春分 → 夏至';
    const days = ((simDays % 365.256) + 365.256) % 365.256;
    if (days < 88) phase = '春分 → 夏至';
    else if (days < 180) phase = '夏至 → 秋分';
    else if (days < 270) phase = '秋分 → 冬至';
    else phase = '冬至 → 春分';
    return { level, dist, lnR, R, era: phase, daysPerSec };
  }
  function emit() {
    if (onState) onState(active, stateInfo());
  }

  function enter(km) {
    if (disposed || active) return;
    initThree();
    active = true;
    onResize();
    cv.style.display = 'block';
    lcv.style.display = 'block';
    const start = km ? Math.log(km) : Math.log(6.5e4);
    lnR = start;
    targetLn = start;
    if (getDays) simDays = getDays();
    if (!(simDays > 0)) simDays = DEFAULT_DAYS;
    // 初始机位：朝向地球，太阳落在画面左侧（与截图一致）
    {
      const ep = planetPosAU(EARTH_P, simDays);
      const earthW = new THREE.Vector3(ep.x, 0, -ep.y);
      const s = earthW.clone().negate().normalize(); // 地球 -> 太阳
      const upRef = new THREE.Vector3(0, 1, 0);
      const side = new THREE.Vector3().crossVectors(s, upRef).normalize();
      // 相机位于地球夜侧斜后方：地球呈半受光相位（夜面城市灯光可见），太阳出现在画面左侧
      const c = s.clone().multiplyScalar(-0.90).addScaledVector(side, -0.335).addScaledVector(upRef, 0.06).normalize();
      pitch = Math.asin(clamp(c.y, -1, 1));
      yaw = Math.atan2(c.z, c.x);
      tPitch = pitch; tYaw = yaw;
    }
    lastNow = performance.now();
    try { cv.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    emit();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }
  function exit(toCesium) {
    if (!active) return;
    active = false;
    cancelAnimationFrame(raf);
    cv.style.display = 'none';
    lcv.style.display = 'none';
    emit();
    if (toCesium && onExit) onExit();
  }
  function zoomTo(km) {
    if (disposed) return;
    if (!active) enter(km);
    else targetLn = clamp(Math.log(km), LN_MIN, LN_MAX);
    if (km > 1.2e17) {
      // 银河系尺度：让镜头正对银盘（沿银盘法线方向）
      const n = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(1.02, 0.3, 0.22));
      tPitch = Math.asin(clamp(n.y, -1, 1)) - 0.10;
      tYaw = Math.atan2(n.z, n.x);
    }
    emit();
  }

  /* ------------------------------ 标签绘制 ------------------------------ */
  const _v = new THREE.Vector3();
  function project(world, out) {
    _v.copy(world).project(camera);
    if (_v.z > 1 || _v.z < -1) return false;
    const x = (_v.x * 0.5 + 0.5) * W;
    const y = (-_v.y * 0.5 + 0.5) * H;
    if (x < -120 || x > W + 120 || y < -60 || y > H + 60) return false;
    out.x = x; out.y = y;
    return true;
  }
  function labelText(text, x, y, color, align, size) {
    lctx.font = `${size || 12}px "Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif`;
    lctx.textAlign = align || 'center';
    lctx.textBaseline = 'middle';
    lctx.lineWidth = 3;
    lctx.strokeStyle = 'rgba(2,6,16,0.72)';
    lctx.strokeText(text, x, y);
    lctx.fillStyle = color || 'rgba(224,236,255,0.92)';
    lctx.fillText(text, x, y);
  }

  /* ------------------------------ 主循环 ------------------------------ */
  const _earthW = new THREE.Vector3();
  const _pivot = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  const _tmp = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _s2 = new THREE.Vector3();
  const _v2 = new THREE.Vector3();
  const _n2 = new THREE.Vector3();
  const _scr = { x: 0, y: 0 };
  const _moonW = new THREE.Vector3();
  const _sunW = new THREE.Vector3(0, 0, 0);

  function draw() {
    const R_km = Math.exp(lnR);
    const camDist = (R_km / 1000) * ZOOM_K;
    const days = simDays;

    // 地球位置（日心）
    const ep = planetPosAU(EARTH_P, days);
    _earthW.set(ep.x, 0, -ep.y);

    // 焦点：地球 → 太阳 → 银心
    // 焦点在地球↔太阳之间过渡：R < 2.2e7 km 时始终以地球为焦点；1.5e8 km（1 AU）时过渡到太阳
    const sE = smooth(Math.log(2.2e7), Math.log(1.5e8), lnR);
    const sG = smooth(Math.log(1.1e17), Math.log(3.2e17), lnR);
    _pivot.copy(_earthW).multiplyScalar(1 - sE);
    if (sG > 0.0001) _pivot.lerp(galaxyCenter, sG);

    // 相机
    yaw += (tYaw - yaw) * 0.14;
    pitch += (tPitch - pitch) * 0.14;
    _dir.set(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), Math.cos(pitch) * Math.sin(yaw));
    camera.position.copy(_pivot).addScaledVector(_dir, camDist);
    camera.up.set(0, 1, 0);
    camera.lookAt(_pivot);
    camera.near = Math.max(0.02, Math.min(camDist * 0.008, camDist * 0.5));
    camera.far = Math.max(camDist * 90, 2.6e6);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const halfTan = Math.tan((FOV * Math.PI) / 360);
    const pxPerUnit = (d) => (H * 0.5) / (halfTan * Math.max(d, 1e-6));
    const minScale = (minPx, radius, d) => Math.max(1, minPx / (radius * pxPerUnit(d)));

    // 星空挂相机
    const starDist = Math.max(camDist * 1.9, 1.6e6);
    starGroup.position.copy(camera.position);
    starGroup.scale.setScalar(starDist);
    if (starMat) starMat.uniforms.uPx.value = dpr;
    if (galaxyMat) galaxyMat.uniforms.uPx.value = dpr;

    // 银河系可见度
    const galAlpha = smooth(Math.log(1.0e17), Math.log(3.2e17), lnR);
    galaxyGroup.visible = galAlpha > 0.001;
    if (galaxyGroup.visible) {
      galaxyPts.rotation.y = tAnim * 0.006 * speedFactor();
      if (galaxyMat) {
        // 通过整体亮度控制淡入
        galaxyMat.uniforms.uPx.value = dpr;
      }
      galaxyGroup.traverse((o) => { if (o.material && o.material.uniforms && o.material.uniforms.uAlpha) o.material.uniforms.uAlpha.value = 0.9 * galAlpha; });
    }

    // ---------- 太阳 ----------
    const dSun = camera.position.distanceTo(_tmp.set(0, 0, 0));
    const sunScale = minScale(13, RS, dSun);
    sunMesh.scale.setScalar(RS * sunScale);
    sunMesh.visible = galAlpha < 0.55;
    sunMat.uniforms.uTime.value = tAnim;
    sunGlowMat.uniforms.uTime.value = tAnim;
    // 光晕：球体直径的 7 倍；同时保证最小时屏幕直径 ~ 150px（远处看是一个带星芒的亮太阳）
    const zoomOut = smooth(Math.log(2.0e6), Math.log(5.0e7), lnR);
    const gMinPx = 150 - 128 * zoomOut;
    const gMinWorld = gMinPx * (2 * halfTan * dSun / H);
    const gSize = Math.max(RS * sunScale * (7.2 - 4.8 * zoomOut), gMinWorld);
    sunGlow.position.set(0, 0, 0);
    sunGlow.quaternion.copy(camera.quaternion);
    sunGlow.scale.setScalar(gSize);
    sunGlow.visible = galAlpha < 0.55;

    // ---------- 地球 ----------
    _s2.copy(_earthW).negate().normalize(); // 地球 -> 太阳
    earthMat.uniforms.uSunDir.value.copy(_s2);
    earthMat.uniforms.uCloudShift.value = (days * 0.0021) % 1;
    earthMat.uniforms.uTime.value = tAnim;
    const dEarth = camera.position.distanceTo(_earthW);
    const eScale = minScale(4.2, RE, dEarth);
    earthTilt.visible = galAlpha < 0.55;
    earthTilt.position.copy(_earthW);
    // 地轴倾角：局部 +Y 指向 (0, cosε, -sinε)
    const tiltQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -OBLIQUITY);
    earthTilt.quaternion.copy(tiltQ);
    // 自转：格林尼治对准太阳的角 + 随 UTC 时间推进
    {
      const sLoc = _s2.clone().applyQuaternion(_q.copy(tiltQ).invert());
      const utcFrac = (((days + 0.5) % 1) + 1) % 1;
      earthMesh.rotation.y = Math.atan2(-sLoc.z, sLoc.x) + (utcFrac - 0.5) * Math.PI * 2;
    }
    earthMesh.scale.setScalar(RE * eScale);

    // ---------- 月球 ----------
    const ma = (days / 27.3217) * Math.PI * 2 + 0.6;
    moonOrbitGroup.position.copy(_earthW);
    moonMesh.position.set(Math.cos(ma) * MOON_D, 0, -Math.sin(ma) * MOON_D);
    moonMesh.rotation.y = ma;
    const moonW = _v2.copy(moonMesh.position).applyMatrix4(moonOrbitGroup.matrixWorld);
    // 注意：moonOrbitGroup.matrixWorld 本帧尚未更新，手工计算世界坐标
    const sinI = Math.sin(MOON_INC); const cosI = Math.cos(MOON_INC);
    const mx = _earthW.x + Math.cos(ma) * MOON_D;
    const my = _earthW.y + Math.sin(ma) * MOON_D * sinI;
    const mz = _earthW.z - Math.sin(ma) * MOON_D * cosI;
    const moonWorld = _moonW.set(mx, my, mz);
    const dMoon = camera.position.distanceTo(moonWorld);
    const mScale = minScale(3.2, RM, dMoon);
    moonMesh.scale.setScalar(RM * mScale);
    moonMat.uniforms.uSunDir.value.copy(_s2);
    moonOrbitGroup.visible = (dEarth < 1.2e4 || lnR < Math.log(1.0e7)) && galAlpha < 0.55;
    moonOrbitLine.visible = moonOrbitGroup.visible;

    // ---------- 行星 ----------
    const solarAlpha = clamp((sE - 0.02) * 3.0, 0, 1) * (1 - galAlpha);
    for (let i = 0; i < planetObjs.length; i += 1) {
      const o = planetObjs[i];
      if (o.p.id === 'earth') {
        o.world = _earthW.clone();
        o.screenR = RE * eScale;
        o.visible = true;
        continue;
      }
      const pos = planetPosAU(o.p, days);
      const wx = pos.x; const wz = -pos.y;
      o.world = o.world || new THREE.Vector3();
      o.world.set(wx, 0, wz);
      const d = camera.position.distanceTo(o.world);
      const sc = minScale(o.p.minPx, o.p.rk / 1000, d);
      o.mesh.position.set(wx, 0, wz);
      o.mesh.scale.setScalar((o.p.rk / 1000) * sc);
      o.mesh.rotation.y = days * 0.35 + i;
      o.mat.uniforms.uSunDir.value.copy(o.world).negate().normalize();
      o.visible = solarAlpha > 0.02 && galAlpha < 0.55;
      o.mesh.visible = o.visible;
      o.screenR = (o.p.rk / 1000) * sc;
      // 轨道线
      if (o.orbit) {
        if (!o.orbitInited) {
          o.orbit.geometry.setAttribute('position', new THREE.Float32BufferAttribute(orbitPoints(o.p, 256), 3));
          o.orbit.geometry.setDrawRange(0, 257);
          o.orbitInited = true;
        }
        o.orbit.visible = o.visible;
        o.orbit.material.uniforms.uAlpha.value = 0.26 * solarAlpha;
      }
      if (o.ringMat) o.ringMat.uniforms.uSunDir.value.copy(o.world).negate().normalize();
    }
    if (earthOrbitLine) {
      // 地月系视角时淡出（轨道太大画面上只有一段弧线）
      const a = clamp((sE - 0.10) * 2.2, 0, 1) * (1 - galAlpha);
      earthOrbitLine.visible = a > 0.01;
      earthOrbitLine.material.uniforms.uAlpha.value = 0.42 * a;
    }

    // 月光方向（供标签）
    tAnim += 0;

    // ---------- 渲染 ----------
    renderer.render(scene, camera);

    // ---------- 标签 ----------
    lctx.clearRect(0, 0, W, H);
    const put = (world, text, color, dy, size, align) => {
      if (!project(world, _scr)) return;
      labelText(text, _scr.x + (align === 'left' ? (dy || 0) : 0), _scr.y + (align === 'left' ? 0 : (dy || 0)), color, align || 'center', size || 12);
    };
    const bodies = { earth: null, moon: null, sun: null };
    // 太阳
    if (project(_sunW, _scr)) {
      const sr = Math.max(6, RS * sunScale * pxPerUnit(dSun));
      bodies.sun = { x: _scr.x, y: _scr.y, r: sr };
      if (galAlpha < 0.35) labelText('太阳', _scr.x, _scr.y + sr + 16, 'rgba(255,232,170,0.95)', 'center', 12);
    }
    // 地球
    {
      const er = Math.max(2, RE * eScale * pxPerUnit(dEarth));
      if (project(_earthW, _scr)) {
        bodies.earth = { x: _scr.x, y: _scr.y, r: er };
        if (er > 3 && galAlpha < 0.6) labelText('地球', _scr.x, _scr.y + er + 16, 'rgba(170,214,255,0.98)', 'center', 13);
      }
    }
    // 月球
    {
      const mr = Math.max(1.5, RM * mScale * pxPerUnit(dMoon));
      if (project(moonWorld, _scr)) {
        bodies.moon = { x: _scr.x, y: _scr.y, r: mr };
        const farFromEarth = !bodies.earth || Math.hypot(_scr.x - bodies.earth.x, _scr.y - bodies.earth.y) > bodies.earth.r * 1.25;
        if (lnR < Math.log(3.0e6) && galAlpha < 0.3 && farFromEarth) labelText('月球', _scr.x, _scr.y - mr - 12, 'rgba(232,238,248,0.95)', 'center', 12);
      }
    }
    // 地月距离
    if (bodies.earth && bodies.moon && lnR < Math.log(1.8e6)) {
      const ax = (bodies.earth.x + bodies.moon.x) / 2; const ay = (bodies.earth.y + bodies.moon.y) / 2;
      lctx.strokeStyle = 'rgba(160,190,240,0.28)';
      lctx.lineWidth = 1;
      lctx.beginPath(); lctx.moveTo(bodies.earth.x, bodies.earth.y); lctx.lineTo(bodies.moon.x, bodies.moon.y); lctx.stroke();
      labelText('地月距离 384,400 km', ax, ay + 14, 'rgba(170,196,230,0.72)', 'center', 11);
    }
    // 行星标签
    if (solarAlpha > 0.25) {
      for (let i = 0; i < planetObjs.length; i += 1) {
        const o = planetObjs[i];
        if (o.p.id === 'earth' || !o.visible || !o.world) continue;
        if (!project(o.world, _scr)) continue;
        const rr = Math.max(o.p.minPx, (o.screenR || 0) * pxPerUnit(camera.position.distanceTo(o.world)));
        labelText(o.p.name, _scr.x, _scr.y - rr - 10, o.p.col, 'center', 12);
      }
    }
    // 银河系标签
    if (galAlpha > 0.25) {
      lctx.save();
      lctx.globalAlpha = galAlpha;
      const gp = new THREE.Vector3();
      if (project(gp.copy(galaxyCenter).setY(galaxyCenter.y - GAL_R * 0.55), _scr)) {
        // 位置估算：galaxyCenter 在画面中心附近，标题放在画面下方
      }
      labelText('银河系 · 棒旋星系 · 直径约 10 万光年', W * 0.5, H * 0.86, 'rgba(214,230,255,0.92)', 'center', 15);
      labelText('太阳系（我们在这里） · 距银心约 2.6 万光年 · 公转周期 ≈ 2.25 亿年', W * 0.5, H * 0.86 + 24, 'rgba(255,236,186,0.86)', 'center', 12);
      lctx.restore();
    }
    // 银河系中的太阳标记标签
    if (galAlpha > 0.5 && sunMarker) {
      sunMarker.getWorldPosition(_tmp);
      if (project(_tmp, _scr)) labelText('太阳系', _scr.x + 12, _scr.y - 12, 'rgba(255,238,190,0.95)', 'left', 12);
    }

    lastBodies = { ...bodies, cx: W * 0.5, cy: H * 0.5, R: R_km, lnR };
  }

  function loop(now) {
    if (!active || disposed) return;
    const dtRaw = (now - lastNow) / 1000;
    lastNow = now;
    const dt = clamp(dtRaw > 0.0005 ? dtRaw : 0.016, 0.001, 0.25);
    lnR += (targetLn - lnR) * clamp(dt * 7.5, 0, 1);
    if (Math.abs(targetLn - lnR) < 0.0008) lnR = targetLn;
    tAnim += dt;
    daysPerSec = 0.42 * speedFactor();
    if (!dragging) simDays += dt * daysPerSec;
    else simDays += dt * daysPerSec * 0.15;
    draw();
    if (onState) onState(true, stateInfo());
    raf = requestAnimationFrame(loop);
  }

  function dispose() {
    disposed = true;
    active = false;
    cancelAnimationFrame(raf);
    cv.removeEventListener('wheel', onWheel);
    cv.removeEventListener('pointerdown', onDown);
    cv.removeEventListener('pointermove', onMove);
    cv.removeEventListener('pointerup', onUp);
    cv.removeEventListener('pointercancel', onUp);
    window.removeEventListener('resize', onResize);
    try {
      if (renderer) {
        scene.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material) {
            const ms = Array.isArray(o.material) ? o.material : [o.material];
            ms.forEach((m) => {
              if (m.uniforms) Object.values(m.uniforms).forEach((u) => { if (u && u.value && u.value.isTexture) u.value.dispose(); });
              m.dispose();
            });
          }
        });
        renderer.dispose();
      }
    } catch (e) { /* ignore */ }
    if (cv.parentNode) cv.parentNode.removeChild(cv);
    if (lcv.parentNode) lcv.parentNode.removeChild(lcv);
  }

  return {
    get active() { return active; },
    get lnR() { return lnR; },
    enter,
    exit,
    zoomTo,
    getBodies() { return lastBodies; },
    tick(dt) { if (active) simDays += (dt || 0) * daysPerSec; },
    dispose,
  };
}
