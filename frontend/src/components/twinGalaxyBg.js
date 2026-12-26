/* ============================================================================
 * 程序化银河背景（WebGL 全屏着色器，不依赖任何拼接贴图）
 *   - 完整连续的银河带：银心隆起 / 冷蓝星云 / 暖金核球 / 暗尘埃带 / HII 粉色云团
 *   - 三层独立星点（近 / 中 / 远）+ 星团微粒，带闪烁
 *   - 高清动效：整片星空极慢旋转漂移，星云缓慢呼吸；分辨率无关，自动适配 DPR
 *   - 接口：createGalaxyBackdrop(canvas) -> { setActive(bool), resize(), dispose() }
 * ========================================================================== */

const VERT = `
attribute vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;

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
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  mat2 m = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    s += a * vnoise(p);
    p = m * p * 2.03 + vec2(13.7, 7.1);
    a *= 0.5;
  }
  return s;
}
float fbm3(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  mat2 m = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    s += a * vnoise(p);
    p = m * p * 2.07 + vec2(5.3, 11.9);
    a *= 0.5;
  }
  return s;
}
vec2 rot(vec2 p, float a) {
  float c = cos(a), s = sin(a);
  return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

// 独立星点层：网格哈希，每格最多一颗星，带自然闪烁
vec3 starLayer(vec2 uv, float scale, float density, float seed, float twinkleAmt) {
  vec2 g = uv * scale + seed * 17.31;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  float rnd = hash21(id + seed);
  float present = step(1.0 - density, rnd);
  vec2 off = (hash22(id + seed * 3.7) - 0.5) * 0.72;
  float d = length(f - off);
  float mag = hash21(id * 1.7 + seed * 5.1);
  float size = mix(0.012, 0.046, pow(mag, 5.0));
  float core = smoothstep(size, size * 0.25, d);
  float glow = exp(-d * d / (size * size * 5.0)) * 0.24;
  float phase = hash21(id + seed * 9.3) * 6.2831;
  float speed = 0.7 + 2.2 * hash21(id + seed * 2.2);
  float tw = mix(1.0, 0.60 + 0.40 * sin(uTime * speed + phase), twinkleAmt);
  float b = (core + glow * mag) * tw * (0.42 + 0.68 * mag) * present;
  float ct = hash21(id + seed * 13.7);
  vec3 col = mix(vec3(0.72, 0.82, 1.00), vec3(1.00, 0.87, 0.72), smoothstep(0.45, 0.95, ct));
  col = mix(col, vec3(1.0, 0.98, 0.94), smoothstep(0.88, 1.0, hash21(id + seed * 4.4)));
  return col * b;
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;

  // 整体极慢旋转（动态星空）
  float t = uTime;
  float spin = t * 0.00125;
  vec2 q0 = rot(p, spin + 0.52);

  // 银河带坐标：q.x 沿银河带方向，q.y 为垂直带方向的偏移
  vec2 q = q0;
  q.y += 0.075 * q.x * q.x - 0.020;
  float bx = q.x;

  // ---------- 深空底色 + 极淡大尺度星云 ----------
  vec3 col = vec3(0.004, 0.007, 0.016);
  float nebA = fbm3(q * 1.5 + vec2(2.6, 8.1) + vec2(t * 0.0022, -t * 0.0015));
  float nebB = fbm3(q * 2.4 + vec2(11.4, 3.3) - vec2(t * 0.0016, t * 0.0011));
  col += mix(vec3(0.008, 0.016, 0.042), vec3(0.022, 0.010, 0.034), smoothstep(0.36, 0.80, nebB))
         * smoothstep(0.42, 0.92, nebA) * 0.55;

  // ---------- 银河主带 ----------
  float bulge = exp(-pow(bx / 0.34, 2.0));
  float width = 0.150 + 0.105 * bulge;
  float prof = exp(-pow(abs(q.y) / width, 1.8));

  // 域扭曲星云
  vec2 warp = vec2(
    fbm3(q * 3.0 + vec2(3.1, 8.2) + t * 0.002),
    fbm3(q * 3.0 + vec2(9.4, 1.7) - t * 0.0015)
  );
  vec2 wq = q + (warp - 0.5) * 0.26;
  float clouds = fbm(wq * vec2(5.2, 7.2) + vec2(1.2, 6.8));
  float cl = smoothstep(0.40, 0.70, clouds);
  float grain = fbm3(q * 34.0 + vec2(t * 0.005, -t * 0.003));
  float band = prof * (0.22 + 1.05 * cl) * (0.56 + 0.76 * grain);

  // 银心核球
  float core = exp(-pow(bx / 0.30, 2.0) * 1.25 - pow(q.y / 0.115, 2.0) * 1.6);
  float coreHot = exp(-pow(bx / 0.10, 2.0) * 1.3 - pow(q.y / 0.052, 2.0) * 1.5);

  // 暗尘埃带：细长裂隙 + 块状尘埃云
  float d1 = fbm(wq * vec2(5.4, 8.0) + vec2(1.3, 4.4));
  float dust = smoothstep(0.44, 0.68, d1);
  float dustMask = exp(-pow((q.y + 0.012) / 0.098, 2.0)) * (0.60 + 0.40 * bulge);
  float lane = dust * dustMask;
  float d2 = fbm(wq * vec2(11.0, 15.0) + vec2(7.1, 2.2));
  float lane2 = smoothstep(0.50, 0.72, d2) * exp(-pow((q.y + 0.008) / 0.080, 2.0));
  float rift = exp(-pow((q.y - 0.006 - 0.024 * sin(bx * 6.0)) / 0.022, 2.0))
             * smoothstep(0.30, 0.62, fbm3(vec2(bx * 2.8, q.y * 11.0) + vec2(2.0, 5.0)));
  band *= 1.0 - 0.82 * lane;
  band *= 1.0 - 0.46 * lane2;
  band *= 1.0 - 0.60 * rift;

  // 颜色：冷银蓝 → 暖金核球
  vec3 cool = vec3(0.66, 0.75, 1.00);
  vec3 warm = vec3(1.00, 0.85, 0.68);
  float warmMix = clamp(bulge * 0.95 + core * 0.65, 0.0, 1.0);
  vec3 bandCol = mix(cool, warm, warmMix);
  col += bandCol * band * (0.46 + 0.38 * bulge);
  col += vec3(1.00, 0.86, 0.66) * core * 0.26;
  col += vec3(1.00, 0.93, 0.80) * coreHot * 0.18;

  // 极淡 HII 粉调（只做色相点缀，不形成块）
  float hii = pow(fbm(wq * 9.5 + vec2(5.2, 2.8) + t * 0.0015), 3.0) * prof;
  col += vec3(1.00, 0.46, 0.60) * smoothstep(0.34, 0.62, hii) * 0.10;

  // 带边缘淡淡的蓝色反射星云
  float edgeNeb = exp(-pow((abs(q.y) - width * 1.05) / 0.055, 2.0)) * smoothstep(0.44, 0.82, fbm3(wq * 4.2 + 9.0));
  col += vec3(0.14, 0.24, 0.52) * edgeNeb * 0.16;

  // 星云内部的细碎星光辉（颗粒闪烁感）
  float shimmer = pow(fbm3(q * 58.0 + vec2(0.0, t * 0.012)), 3.2) * prof;
  col += vec3(0.82, 0.88, 1.0) * shimmer * 0.55;

  // ---------- 星点 ----------
  vec2 sp = rot(p, spin);
  float bandForStars = clamp(prof * 0.95 + bulge * 0.35, 0.0, 1.0);

  vec3 stars = vec3(0.0);
  // 背景细碎星点
  stars += starLayer(sp, 120.0, 0.56, 4.0, 0.35) * 0.72;
  stars += starLayer(sp, 64.0, 0.46, 1.0, 0.55) * 0.86;
  // 中层星点
  stars += starLayer(sp, 34.0, 0.22, 2.0, 0.72) * 1.00;
  // 银河带内密集星尘
  stars += starLayer(sp, 156.0, 0.72, 6.0, 0.22) * bandForStars * 0.95;
  stars += starLayer(sp, 98.0, 0.66, 5.0, 0.28) * bandForStars * 1.25;
  stars += starLayer(sp, 52.0, 0.42, 3.0, 0.45) * bandForStars * 0.95;

  // 少量明亮大星（带十字星芒）
  vec3 bigStars = vec3(0.0);
  {
    vec2 g = sp * 11.0 + 71.3;
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    vec2 off = (hash22(id + 4.1) - 0.5) * 0.7;
    vec2 dv = f - off;
    float d = length(dv);
    float rnd = hash21(id + 7.7);
    float present = step(0.88, rnd);
    float size = mix(0.015, 0.028, hash21(id + 2.2));
    float coreB = smoothstep(size, size * 0.18, d);
    float halo = exp(-d * d / (size * size * 6.5)) * 0.26;
    float cross = (exp(-abs(dv.x) * 52.0) * exp(-abs(dv.y) * 10.0) + exp(-abs(dv.y) * 52.0) * exp(-abs(dv.x) * 10.0)) * 0.14;
    float tw = 0.72 + 0.28 * sin(uTime * (0.8 + 1.6 * hash21(id + 3.3)) + rnd * 31.0);
    bigStars = vec3(0.88, 0.93, 1.0) * (coreB + halo + cross) * tw * present;
  }
  col += stars * (0.76 + 0.62 * bandForStars);
  col += bigStars * 0.95;

  // ---------- 收尾：轻微暗角 + 抖动去色带 ----------
  float vig = 1.0 - 0.24 * pow(clamp(length(p * vec2(0.82, 1.0)), 0.0, 1.35), 2.0);
  col *= vig;
  float dither = (hash21(gl_FragCoord.xy + fract(uTime) * 97.3) - 0.5) * 0.010;
  col += dither;
  col = max(col, vec3(0.0));

  gl_FragColor = vec4(col, 1.0);
}
`;

function compile(gl, type, source) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error('[galaxy-bg] shader compile failed: ' + log);
  }
  return sh;
}

export function createGalaxyBackdrop(canvas) {
  let gl = null;
  try {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' })
      || canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  } catch (e) {
    gl = null;
  }
  if (!gl) {
    console.warn('[galaxy-bg] WebGL 不可用，银河背景跳过');
    return { setActive() {}, resize() {}, dispose() {} };
  }

  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.warn('[galaxy-bg] program link failed: ' + gl.getProgramInfoLog(prog));
    return { setActive() {}, resize() {}, dispose() {} };
  }
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(prog, 'uRes');
  const uTime = gl.getUniformLocation(prog, 'uTime');

  let active = false;
  let disposed = false;
  let raf = 0;
  let startAt = 0;
  let elapsed = 0;
  let ro = null;

  function resize() {
    if (disposed) return;
    const maxDpr = 1.5;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const w = Math.max(1, Math.floor((canvas.clientWidth || 1) * dpr));
    const h = Math.max(1, Math.floor((canvas.clientHeight || 1) * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function frame(now) {
    if (!active || disposed) return;
    const t = elapsed + (now - startAt) / 1000;
    resize();
    gl.useProgram(prog);
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, t);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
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
    try {
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
    } catch (e) { /* ignore */ }
  }

  if (window.ResizeObserver) {
    ro = new ResizeObserver(() => {
      if (active) resize();
    });
    ro.observe(canvas);
  }

  return { setActive, resize, dispose };
}
