/* ============================================================================
 * 银河背景（v23）：Blender 建模渲染的“涡状星系”底图 + WebGL 实时动态合成
 *   - 底图：blender_assets/library/cosmos/galaxy_whirlpool.blend（Blender 5.3 / EEVEE）
 *           渲染输出 galaxy_plate.jpg 4096²（40 万+ 加色精灵 + Bloom 合成）
 *   - 动效（同一块 WebGL 画布内逐帧合成，DPR≤2、mipmap + 各向异性过滤保持高清）：
 *       1) 星系整体极慢自转（周期 fx.rotation_period_s）
 *       2) 236 颗亮星闪烁（fx.twinkle：逐星相位/频率/幅度，加色光晕）
 *       3) 流星雨：9 颗 Blender 关键帧流星（fx.meteors）+ 18 个随机槽位，
 *          精灵 meteor_sprite.png 加色绘制；色温 hue 0 冰蓝 / 1 暖白
 *       4) 底图方形之外由程序化深空星野无缝续接（底图边缘本身为近黑深空）
 *   - 接口不变：createGalaxyBackdrop(canvas) -> { setActive(bool), resize(), dispose() }
 * ========================================================================== */

const ASSET_BASE = (import.meta && import.meta.env && import.meta.env.BASE_URL) || '/';
const URL_PREVIEW = ASSET_BASE + 'galaxy/galaxy_plate_1024.jpg';   // 1024² 首屏预览（约 230 KB，立刻出画面）
const URL_PLATE_WEBP = ASSET_BASE + 'galaxy/galaxy_plate.webp';    // 4096² 全清晰度（WebP，约 1.4 MB）
const URL_PLATE_JPG = ASSET_BASE + 'galaxy/galaxy_plate.jpg';      // 4096² 全清晰度（JPEG 回退）
const URL_METEOR = ASSET_BASE + 'galaxy/meteor_sprite.png';
const URL_FX = ASSET_BASE + 'galaxy/galaxy_fx.json';

/* 与 galaxy_build.py 中 CAM_Meteor_Sprite 保持一致：贴图 34 单位宽 × 8.5 高，中心在流星头后方 10.92 单位 */
const METEOR_TEX_SPAN = 34.0;
const METEOR_TEX_BACK = 10.92;
const METEOR_LEN_K = 1.5;      // 精灵沿运动方向拉长系数（更醒目的划痕）
const METEOR_GAIN = 4.0;       // 加色增益（精灵本身较暗，头部峰值 ~206）
const EXTRA_SLOTS = 18;        // 额外随机流星槽位数
const PLATE_S = 1.0;           // 底图方形半边长（以屏幕半高为单位；1.0 = 方形边长 = 屏高）
const PLATE_CX = 0.0;
const PLATE_CY = 0.0;

/* ------------------------------- 着色器 ---------------------------------- */

/* 全屏底图：采样 Blender 渲染的星系盘，按自转角度旋转坐标；方形之外混入程序化深空 */
const PLATE_FS = `
precision highp float;
uniform sampler2D uPlate;
uniform vec3 uRes;        // (W, H, W/H)
uniform float uTime;
uniform float uSpin;
uniform float uS;
uniform vec2 uCenter;
varying vec2 vNdc;

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}
/* 程序化深空星点层：网格哈希 + 高斯星点，参数经与底图四角深空的直方图/均值对齐标定 */
vec3 deepLayer(vec2 n, float scale, float density, float seed, float r0, float r1, float p0, float p1, float pw) {
  vec2 g = n * scale + seed * 13.7;
  vec2 id = floor(g);
  float rnd = hash21(id + seed);
  if (rnd < 1.0 - density) return vec3(0.0);
  vec2 off = (hash22(id + seed * 3.1) - 0.5) * 0.70;
  vec2 dd = fract(g) - 0.5 - off;
  float mag = hash21(id * 1.9 + seed * 5.3);
  float mw = pow(mag, pw);
  float R = r0 + (r1 - r0) * mw;
  float Pk = p0 + (p1 - p0) * mw;
  float q = dot(dd, dd) / (R * R);
  if (q > 7.0) return vec3(0.0);
  float v = Pk * (exp(-q * 2.2) + 0.55 * exp(-q * 9.0));
  float ct = hash21(id + seed * 8.1);
  vec3 col = vec3(0.80 + 0.20 * ct, 0.86 + 0.10 * ct, 1.00 - 0.22 * ct);
  return col * v;
}
void main() {
  float aspect = uRes.z;
  vec2 n = vec2(vNdc.x * aspect, vNdc.y);          // 以屏幕半高为单位：y∈[-1,1]
  vec2 p = (n - uCenter) / uS;                     // 底图方形坐标 [-1,1]²
  float c = cos(uSpin), s = sin(uSpin);
  vec2 q = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);   // 逆旋转采样 → 画面整体缓慢自转
  vec2 uv = q * 0.5 + 0.5;
  float m = max(abs(q.x), abs(q.y));
  float inP = 1.0 - smoothstep(0.952, 0.998, m);
  vec3 plateCol = texture2D(uPlate, clamp(uv, vec2(0.0015), vec2(0.9985))).rgb;

  // 底图方形之外的深空（近黑深蓝 + 稀疏星点）
  // 底图方形之外的深空（与底图四角深空同一亮度/星点密度：均值≈2.9/255，98.5% 像素近黑）
  vec3 bg = vec3(0.0042, 0.0046, 0.0061) * (0.82 + 0.36 * vnoise(n * 2.3 + 3.1));
  bg += deepLayer(n, 46.0, 0.80, 1.0, 0.085, 0.240, 0.036, 0.130, 2.0);
  bg += deepLayer(n, 22.0, 0.40, 5.0, 0.085, 0.260, 0.060, 0.250, 2.0);
  bg += deepLayer(n, 9.5, 0.26, 9.0, 0.050, 0.150, 0.150, 0.520, 1.5);

  vec3 col = mix(bg, plateCol, inP);

  // 极轻暗角 + 抖动去色带
  float vig = 1.0 - 0.13 * smoothstep(0.45, 1.12, length(vec2(n.x / aspect, n.y)));
  col *= vig;
  col += (hash21(gl_FragCoord.xy + fract(uTime) * 61.3) - 0.5) * 0.008;
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}
`;

/* 闪烁星：GL_POINTS + gl_PointSize，位置随星系自转，亮度按逐星相位/频率脉动 */
const TW_VS = `
attribute vec2 aUV;
attribute vec4 aCol;   // rgb + amp
attribute vec4 aPar;   // sizeUV, phase, speed, unused
uniform float uSpin, uS, uAspect, uPxPerUV, uTime, uPtMax;
uniform vec2 uCenter;
varying vec3 vCol;
varying float vGain;
void main() {
  vec2 q = (aUV * 2.0 - 1.0) * uS;
  float c = cos(uSpin), s = sin(uSpin);
  vec2 n = vec2(c * q.x - s * q.y, s * q.x + c * q.y) + uCenter;
  gl_Position = vec4(n.x / uAspect, n.y, 0.0, 1.0);
  float ph = aPar.y, sp = aPar.z;
  float pulse = 0.5 + 0.5 * sin(uTime * sp + ph + 0.6 * sin(uTime * sp * 0.37 + ph * 1.7));
  vGain = aCol.a * (0.18 + 1.55 * pulse * pulse) * 0.95;
  gl_PointSize = clamp(aPar.x * uPxPerUV * 1.3, 2.0, uPtMax);
  vCol = aCol.rgb;
}
`;
const TW_FS = `
precision mediump float;
varying vec3 vCol;
varying float vGain;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  float g = exp(-r * r * 5.5) * 0.55 + exp(-r * r * 26.0) * 0.85;
  g *= 1.0 - smoothstep(0.80, 1.0, r);
  gl_FragColor = vec4(vCol * (g * vGain), 1.0);
}
`;

/* 流星：加色四边形采样 meteor_sprite.png（黑底 RGB 精灵） */
const FULL_VS = `
attribute vec2 aPos;
varying vec2 vNdc;
void main() {
  vNdc = aPos;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;
const MET_VS = `
attribute vec2 aClip;
attribute vec2 aUV;
attribute vec4 aCol;
varying vec2 vUV;
varying vec4 vCol;
void main() {
  vUV = aUV;
  vCol = aCol;
  gl_Position = vec4(aClip, 0.0, 1.0);
}
`;
const MET_FS = `
precision mediump float;
uniform sampler2D uMeteor;
varying vec2 vUV;
varying vec4 vCol;
void main() {
  vec3 s = texture2D(uMeteor, vUV).rgb;
  s = max(s - vec3(0.012), 0.0);
  gl_FragColor = vec4(s * vCol.rgb * vCol.a, 1.0);
}
`;

/* ------------------------------- GL 工具 ---------------------------------- */

function compileShader(gl, type, source) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error('shader compile failed: ' + log);
  }
  return sh;
}

function linkProgram(gl, vsSrc, fsSrc) {
  const prog = gl.createProgram();
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error('program link failed: ' + log);
  }
  return prog;
}

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function frac(x) {
  return x - Math.floor(x);
}

/* 整数哈希 → [0,1)，用于额外流星的逐事件随机 */
function hashInt(seed) {
  let x = (seed | 0) + 0x7ed55d16;
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d);
  x = Math.imul(x ^ (x >>> 12), 0x297a2d39);
  x ^= x >>> 15;
  return (x >>> 0) / 4294967296;
}

function loadImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => {
      console.warn('[galaxy-bg] 贴图加载失败: ' + url);
      resolve(null);
    };
    img.src = url;
  });
}

/* ----------------------------- 主入口 ------------------------------------ */

export function createGalaxyBackdrop(canvas) {
  const noop = { setActive() {}, resize() {}, dispose() {} };
  let gl = null;
  try {
    const opts = { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: 'high-performance' };
    gl = canvas.getContext('webgl2', opts) || canvas.getContext('webgl', opts);
  } catch (e) {
    gl = null;
  }
  if (!gl) {
    console.warn('[galaxy-bg] WebGL 不可用，银河背景跳过');
    return noop;
  }

  let active = false;
  let disposed = false;
  let raf = 0;
  let startAt = 0;
  let elapsed = 0;
  let ro = null;
  let ctxLost = false;

  /* 资源：gl 侧对象（上下文恢复时重建） */
  const G = { ready: false };
  /* 数据：图片与 fx 参数（与 gl 无关） */
  let imgPlate = null;
  let imgMeteor = null;
  let fx = null;
  let fxReady = false;
  let twinkleCount = 0;
  let twinkleArr = null;
  let metScratch = new Float32Array(64 * 6 * 8);

  const params = {
    rotPeriod: 480,
    meteorPeriod: 12.6,
    orthoUnits: 280,
    meteors: [],
  };

  /* ------------------------- GL 初始化 / 贴图上传 ------------------------- */
  function uploadTexture(img, placeholder) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (img) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(placeholder || [0, 0, 0, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (img) {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      const aniso = gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
      if (aniso) {
        try {
          const maxA = gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1;
          gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maxA));
        } catch (e) { /* ignore */ }
      }
    } else {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    return tex;
  }

  function initGL() {
    const G2 = {};
    G2.plateProg = linkProgram(gl, FULL_VS, PLATE_FS);
    G2.twProg = linkProgram(gl, TW_VS, TW_FS);
    G2.metProg = linkProgram(gl, MET_VS, MET_FS);

    G2.pPlate = {
      uPlate: gl.getUniformLocation(G2.plateProg, 'uPlate'),
      uRes: gl.getUniformLocation(G2.plateProg, 'uRes'),
      uTime: gl.getUniformLocation(G2.plateProg, 'uTime'),
      uSpin: gl.getUniformLocation(G2.plateProg, 'uSpin'),
      uS: gl.getUniformLocation(G2.plateProg, 'uS'),
      uCenter: gl.getUniformLocation(G2.plateProg, 'uCenter'),
      aPos: gl.getAttribLocation(G2.plateProg, 'aPos'),
    };
    G2.pTw = {
      aUV: gl.getAttribLocation(G2.twProg, 'aUV'),
      aCol: gl.getAttribLocation(G2.twProg, 'aCol'),
      aPar: gl.getAttribLocation(G2.twProg, 'aPar'),
      uSpin: gl.getUniformLocation(G2.twProg, 'uSpin'),
      uS: gl.getUniformLocation(G2.twProg, 'uS'),
      uAspect: gl.getUniformLocation(G2.twProg, 'uAspect'),
      uPxPerUV: gl.getUniformLocation(G2.twProg, 'uPxPerUV'),
      uTime: gl.getUniformLocation(G2.twProg, 'uTime'),
      uPtMax: gl.getUniformLocation(G2.twProg, 'uPtMax'),
      uCenter: gl.getUniformLocation(G2.twProg, 'uCenter'),
    };
    G2.pMet = {
      aClip: gl.getAttribLocation(G2.metProg, 'aClip'),
      aUV: gl.getAttribLocation(G2.metProg, 'aUV'),
      aCol: gl.getAttribLocation(G2.metProg, 'aCol'),
      uMeteor: gl.getUniformLocation(G2.metProg, 'uMeteor'),
    };

    G2.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, G2.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    G2.twBuf = gl.createBuffer();
    G2.metBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, G2.metBuf);
    gl.bufferData(gl.ARRAY_BUFFER, metScratch.byteLength, gl.DYNAMIC_DRAW);

    let ptMax = 64;
    try {
      const rng = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE);
      if (rng && rng[1]) ptMax = Math.max(2, Math.min(72, rng[1]));
    } catch (e) { /* ignore */ }
    G2.ptMax = ptMax;

    G2.plateTex = uploadTexture(imgPlate, [0, 0, 0, 255]);
    G2.meteorTex = uploadTexture(imgMeteor, [0, 0, 0, 255]);

    // 闪烁星 VBO
    if (twinkleArr && twinkleArr.length) {
      gl.bindBuffer(gl.ARRAY_BUFFER, G2.twBuf);
      gl.bufferData(gl.ARRAY_BUFFER, twinkleArr, gl.STATIC_DRAW);
    } else {
      gl.bindBuffer(gl.ARRAY_BUFFER, G2.twBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(40), gl.STATIC_DRAW);
    }

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.clearColor(0.003, 0.004, 0.008, 1);

    Object.assign(G, G2);
    G.ready = true;
  }

  function dropGL() {
    G.ready = false;
    for (const k of ['plateProg', 'twProg', 'metProg', 'quad', 'twBuf', 'metBuf', 'plateTex', 'meteorTex']) {
      if (!G[k]) continue;
      try {
        if (k === 'plateProg' || k === 'twProg' || k === 'metProg') gl.deleteProgram(G[k]);
        else if (k === 'plateTex' || k === 'meteorTex') gl.deleteTexture(G[k]);
        else gl.deleteBuffer(G[k]);
      } catch (e) { /* ignore */ }
      G[k] = null;
    }
  }

  /* ------------------------------ 数据准备 -------------------------------- */

  function buildTwinkle(fxObj) {
    const list = (fxObj && fxObj.twinkle) || [];
    const n = list.length;
    twinkleArr = new Float32Array(n * 10);
    for (let i = 0; i < n; i++) {
      const s = list[i];
      const o = i * 10;
      twinkleArr[o] = s.u;
      twinkleArr[o + 1] = s.v;
      const c = s.c || [1, 1, 1];
      twinkleArr[o + 2] = c[0];
      twinkleArr[o + 3] = c[1];
      twinkleArr[o + 4] = c[2];
      twinkleArr[o + 5] = s.a == null ? 0.25 : s.a;
      twinkleArr[o + 6] = s.s == null ? 0.008 : s.s;
      twinkleArr[o + 7] = s.ph == null ? 0 : s.ph;
      twinkleArr[o + 8] = s.sp == null ? 1.5 : s.sp;
      twinkleArr[o + 9] = 0;
    }
    twinkleCount = n;
  }

  function applyFx(fxObj) {
    fx = fxObj || {};
    if (fx.rotation_period_s > 0) params.rotPeriod = fx.rotation_period_s;
    if (fx.meteor_period > 0) params.meteorPeriod = fx.meteor_period;
    if (fx.ortho_units > 0) params.orthoUnits = fx.ortho_units;
    params.meteors = Array.isArray(fx.meteors) ? fx.meteors : [];
    buildTwinkle(fx);
    fxReady = true;
    if (G.ready && !ctxLost) {
      gl.bindBuffer(gl.ARRAY_BUFFER, G.twBuf);
      gl.bufferData(gl.ARRAY_BUFFER, twinkleArr, gl.STATIC_DRAW);
    }
  }

  /* ------------------------------ 渲染尺寸 -------------------------------- */

  function resize() {
    if (disposed) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = canvas.clientWidth || window.innerWidth || 1;
    const ch = canvas.clientHeight || window.innerHeight || 1;
    const w = Math.max(1, Math.round(cw * dpr));
    const h = Math.max(1, Math.round(ch * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    if (G.ready && !ctxLost) gl.viewport(0, 0, canvas.width, canvas.height);
  }

  /* ------------------------------ 流星几何 -------------------------------- */

  function pushMeteor(hx, hy, ux, uy, scale, tr, tg, tb, alpha, W, H, unit, state) {
    // hx,hy: 流星头位置（设备像素，y 向下）；(ux,uy): 单位运动方向（设备像素，y 向下）
    if (!(alpha > 0.002)) return;
    const k = state.count;
    if (k >= 64) return;
    const sc = scale * METEOR_LEN_K;
    const halfL = 0.5 * METEOR_TEX_SPAN * unit * sc;
    const halfW = halfL * 0.25;
    const back = METEOR_TEX_BACK * unit * sc;
    const mx = hx - ux * back;
    const my = hy - uy * back;
    const px = -uy, py = ux;                 // 垂直方向
    const arr = state.arr;
    let o = k * 48;
    const r = tr * alpha, g = tg * alpha, b = tb * alpha;
    // 四个角：0 尾上, 1 尾下, 2 头上, 3 头下（v 方向对称，无需区分）
    // tail-left
    const place = (along, perp, u, v) => {
      const wx = mx + ux * along + px * perp;
      const wy = my + uy * along + py * perp;
      arr[o++] = (wx / W) * 2 - 1;
      arr[o++] = 1 - (wy / H) * 2;
      arr[o++] = u;
      arr[o++] = v;
      arr[o++] = r;
      arr[o++] = g;
      arr[o++] = b;
      arr[o++] = 1;
    };
    place(-halfL, -halfW, 0, 0);
    place(-halfL, halfW, 0, 1);
    place(halfL, -halfW, 1, 0);
    place(halfL, -halfW, 1, 0);
    place(-halfL, halfW, 0, 1);
    place(halfL, halfW, 1, 1);
    state.count = k + 1;
  }

  function buildMeteors(t, W, H, aspect, unit) {
    const state = { arr: metScratch, count: 0 };
    const S = PLATE_S;
    const halfW = W * 0.5, halfH = H * 0.5;
    // 底图 uv → 设备像素
    const toPxX = (u) => halfW + ((u * 2 - 1) * S + PLATE_CX) * halfH;
    const toPxY = (v) => halfH - ((v * 2 - 1) * S + PLATE_CY) * halfH;
    const GAIN = METEOR_GAIN;
    const TINT_ICY = [0.84, 0.92, 1.08];
    const TINT_WARM = [1.10, 0.92, 0.74];

    // ---- 1) Blender 关键帧流星（9 颗，周期 meteorPeriod 循环）
    const period = params.meteorPeriod;
    const list = params.meteors;
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      let lt = (t - m.t0) % period;
      if (lt < 0) lt += period;
      if (lt > m.dur) continue;
      const tt = lt / m.dur;
      const env = smoothstep(0, 0.10, tt) * (1 - smoothstep(0.70, 1.0, tt));
      const ax = toPxX(m.u0), ay = toPxY(m.v0);
      const bx = toPxX(m.u1), by = toPxY(m.v1);
      const dx = bx - ax, dy = by - ay;
      const len = Math.hypot(dx, dy) || 1;
      const hx = ax + dx * tt, hy = ay + dy * tt;
      const T = m.hue === 1 ? TINT_WARM : TINT_ICY;
      const br = (m.bright == null ? 0.9 : m.bright) * GAIN * env;
      pushMeteor(hx, hy, dx / len, dy / len, m.scale == null ? 1 : m.scale, T[0] * br, T[1] * br, T[2] * br, 1, W, H, unit, state);
    }

    // ---- 2) 额外随机流星（18 个槽位，各自独立周期；从上方两个辐射点向下洒落）
    const uMinV = 0.5 + (PLATE_CX - aspect) / (2 * S) + 0.03;   // 当前宽高比下可视 uv 范围（留边）
    const uMaxV = 0.5 + (PLATE_CX + aspect) / (2 * S) - 0.03;
    const vMinV = 0.5 + (PLATE_CY - 1) / (2 * S) + 0.03;
    const vMaxV = 0.5 + (PLATE_CY + 1) / (2 * S) - 0.03;
    for (let i = 0; i < EXTRA_SLOTS; i++) {
      const per = 7.0 + 15.0 * hashInt(i * 131 + 7);
      let local = (t + hashInt(i * 977 + 31) * per) % per;
      if (local < 0) local += per;
      const cyc = Math.floor((t + hashInt(i * 977 + 31) * per) / per);
      const seedBase = i * 7919 + cyc * 104729;
      const dur = 0.42 + 0.58 * hashInt(seedBase + 1);
      if (local > dur) continue;
      const tt = local / dur;
      const env = smoothstep(0, 0.12, tt) * (1 - smoothstep(0.66, 1.0, tt));
      const side = hashInt(seedBase + 2) < 0.5 ? 0 : 1;             // 0: 向右下  1: 向左下
      const ang = ((side ? -140 : -40) + (hashInt(seedBase + 3) - 0.5) * 30) * Math.PI / 180;
      const du = Math.cos(ang), dv = Math.sin(ang);
      const lenUV = 0.085 + 0.24 * Math.pow(hashInt(seedBase + 4), 1.5);
      const range = (lo, hi, d) => (d >= 0 ? [lo, hi - d] : [lo - d, hi]);
      const ru = range(uMinV, uMaxV, du * lenUV);
      const rv = range(vMinV, vMaxV, dv * lenUV);
      const su = ru[0] + (ru[1] - ru[0]) * hashInt(seedBase + 5);
      const sv = rv[0] + (rv[1] - rv[0]) * hashInt(seedBase + 6);
      const eu = su + du * lenUV, ev = sv + dv * lenUV;
      const ax = toPxX(su), ay = toPxY(sv);
      const bx = toPxX(eu), by = toPxY(ev);
      const dx = bx - ax, dy = by - ay;
      const plen = Math.hypot(dx, dy) || 1;
      const hx = ax + dx * tt, hy = ay + dy * tt;
      const sizeR = hashInt(seedBase + 7);
      const scale = 0.42 + 0.95 * Math.pow(sizeR, 1.7);
      const warm = hashInt(seedBase + 8) < 0.22;
      const T = warm ? TINT_WARM : TINT_ICY;
      const br = (0.40 + 0.55 * hashInt(seedBase + 9)) * GAIN * env * (0.65 + 0.35 * Math.min(1, scale));
      pushMeteor(hx, hy, dx / plen, dy / plen, scale, T[0] * br, T[1] * br, T[2] * br, 1, W, H, unit, state);
    }
    return state.count * 6;
  }

  /* ------------------------------ 逐帧渲染 -------------------------------- */

  function draw(t) {
    const W = canvas.width, H = canvas.height;
    if (!W || !H) return;
    const aspect = W / H;
    const spin = (t / params.rotPeriod) * Math.PI * 2;

    // ---- Pass 1：星系底图 ----
    gl.disable(gl.BLEND);
    gl.useProgram(G.plateProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, G.quad);
    gl.enableVertexAttribArray(G.pPlate.aPos);
    gl.vertexAttribPointer(G.pPlate.aPos, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, G.plateTex);
    gl.uniform1i(G.pPlate.uPlate, 0);
    gl.uniform3f(G.pPlate.uRes, W, H, aspect);
    gl.uniform1f(G.pPlate.uTime, t);
    gl.uniform1f(G.pPlate.uSpin, spin);
    gl.uniform1f(G.pPlate.uS, PLATE_S);
    gl.uniform2f(G.pPlate.uCenter, PLATE_CX, PLATE_CY);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disableVertexAttribArray(G.pPlate.aPos);

    // ---- Pass 2：闪烁亮星 ----
    if (twinkleCount > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(G.twProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, G.twBuf);
      const stride = 40;
      gl.enableVertexAttribArray(G.pTw.aUV);
      gl.vertexAttribPointer(G.pTw.aUV, 2, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(G.pTw.aCol);
      gl.vertexAttribPointer(G.pTw.aCol, 4, gl.FLOAT, false, stride, 8);
      gl.enableVertexAttribArray(G.pTw.aPar);
      gl.vertexAttribPointer(G.pTw.aPar, 4, gl.FLOAT, false, stride, 24);
      gl.uniform1f(G.pTw.uSpin, spin);
      gl.uniform1f(G.pTw.uS, PLATE_S);
      gl.uniform1f(G.pTw.uAspect, aspect);
      gl.uniform1f(G.pTw.uPxPerUV, PLATE_S * H);
      gl.uniform1f(G.pTw.uTime, t);
      gl.uniform1f(G.pTw.uPtMax, G.ptMax);
      gl.uniform2f(G.pTw.uCenter, PLATE_CX, PLATE_CY);
      gl.drawArrays(gl.POINTS, 0, twinkleCount);
      gl.disableVertexAttribArray(G.pTw.aUV);
      gl.disableVertexAttribArray(G.pTw.aCol);
      gl.disableVertexAttribArray(G.pTw.aPar);
    }

    // ---- Pass 3：流星雨 ----
    const unit = (PLATE_S * H) / params.orthoUnits;      // 设备像素 / 星盘单位（1 单位 = 1/280 底图）
    const nVerts = buildMeteors(t, W, H, aspect, unit);
    if (nVerts > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(G.metProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, G.metBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, metScratch.subarray(0, nVerts * 8));
      const stride = 32;
      gl.enableVertexAttribArray(G.pMet.aClip);
      gl.vertexAttribPointer(G.pMet.aClip, 2, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(G.pMet.aUV);
      gl.vertexAttribPointer(G.pMet.aUV, 2, gl.FLOAT, false, stride, 8);
      gl.enableVertexAttribArray(G.pMet.aCol);
      gl.vertexAttribPointer(G.pMet.aCol, 4, gl.FLOAT, false, stride, 16);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, G.meteorTex);
      gl.uniform1i(G.pMet.uMeteor, 0);
      gl.drawArrays(gl.TRIANGLES, 0, nVerts);
      gl.disableVertexAttribArray(G.pMet.aClip);
      gl.disableVertexAttribArray(G.pMet.aUV);
      gl.disableVertexAttribArray(G.pMet.aCol);
    }
    gl.disable(gl.BLEND);
  }

  function frame(now) {
    if (!active || disposed) return;
    const t = elapsed + (now - startAt) / 1000;
    resize();
    if (G.ready && !ctxLost) {
      if (fxReady) draw(t);
      else gl.clear(gl.COLOR_BUFFER_BIT);
    }
    raf = requestAnimationFrame(frame);
  }

  function setActive(on) {
    if (disposed) return;
    const want = !!on;
    if (want === active) return;
    active = want;
    if (active) {
      resize();
      startAt = performance.now();
      raf = requestAnimationFrame(frame);
    } else {
      cancelAnimationFrame(raf);
      elapsed += (performance.now() - startAt) / 1000;
    }
  }

  function dispose() {
    disposed = true;
    active = false;
    cancelAnimationFrame(raf);
    if (ro) ro.disconnect();
    ro = null;
    dropGL();
  }

  /* ------------------------------ 事件绑定 -------------------------------- */

  const onLost = (e) => {
    e.preventDefault();
    ctxLost = true;
    G.ready = false;
  };
  const onRestored = () => {
    ctxLost = false;
    try {
      initGL();
      resize();
    } catch (e) {
      console.warn('[galaxy-bg] WebGL 上下文恢复失败', e);
    }
  };
  canvas.addEventListener('webglcontextlost', onLost, false);
  canvas.addEventListener('webglcontextrestored', onRestored, false);

  if (window.ResizeObserver) {
    ro = new ResizeObserver(() => {
      if (active) resize();
    });
    ro.observe(canvas);
  }

  /* 启动：建 GL 对象 → 异步加载贴图与 fx → 就绪后按需渲染 */
  try {
    initGL();
    resize();
  } catch (e) {
    console.warn('[galaxy-bg] WebGL 初始化失败，银河背景跳过', e);
    return noop;
  }

  (async () => {
    const fetchFx = async () => {
      try {
        const r = await fetch(URL_FX, { cache: 'force-cache' });
        if (r.ok) return await r.json();
        console.warn('[galaxy-bg] fx 加载失败 HTTP ' + r.status);
      } catch (e) {
        console.warn('[galaxy-bg] fx 加载失败', e);
      }
      return null;
    };
    // 第一步：预览底图 + 流星精灵 + fx 并行加载（约 0.4 MB，窄带下也能几秒内出画面）
    const [pPrev, mImg, fxObj] = await Promise.all([loadImage(URL_PREVIEW), loadImage(URL_METEOR), fetchFx()]);
    if (disposed) return;
    imgMeteor = mImg;
    try {
      if (!ctxLost && G.ready) {
        if (pPrev) {
          if (G.plateTex) gl.deleteTexture(G.plateTex);
          G.plateTex = uploadTexture(pPrev, [0, 0, 0, 255]);
        }
        if (mImg) {
          if (G.meteorTex) gl.deleteTexture(G.meteorTex);
          G.meteorTex = uploadTexture(mImg, [0, 0, 0, 255]);
        }
      }
    } catch (e) {
      console.warn('[galaxy-bg] 预览贴图上传失败', e);
    }
    imgPlate = pPrev;
    applyFx(fxObj || {});

    // 第二步：后台加载 4096² 全清晰度底图，就绪后无缝替换（同一 uv 布局）
    let canWebp = false;
    try {
      const cv = document.createElement('canvas');
      canWebp = cv.toDataURL('image/webp').indexOf('data:image/webp') === 0;
    } catch (e) { canWebp = false; }
    let full = canWebp ? await loadImage(URL_PLATE_WEBP) : null;
    if (!full) full = await loadImage(URL_PLATE_JPG);
    if (!full || disposed) return;
    try {
      const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
      if (full.naturalWidth > maxTex && window.createImageBitmap) {
        const s = Math.min(maxTex, 4096);
        full = await createImageBitmap(full, { resizeWidth: s, resizeHeight: s, resizeQuality: 'high', imageOrientation: 'flipY' });
      }
    } catch (e) { /* 保持原图 */ }
    if (disposed) return;
    imgPlate = full;
    try {
      if (!ctxLost && G.ready) {
        if (G.plateTex) gl.deleteTexture(G.plateTex);
        G.plateTex = uploadTexture(full, [0, 0, 0, 255]);
      }
    } catch (e) {
      console.warn('[galaxy-bg] 全清晰度贴图上传失败', e);
    }
  })();

  return { setActive, resize, dispose };
}
