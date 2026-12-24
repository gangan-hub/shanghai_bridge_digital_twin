<template>
  <div ref="rootEl" class="twin-scene" :class="theme === 'day' ? 'is-day' : 'is-night'">
    <!-- 天空 / 夜空背景（Cesium 画布透明，由 CSS 提供背景） -->
    <div class="scene-backdrop"></div>
    <div
      ref="cesiumEl"
      class="twin-canvas"
      :class="{ pickable: !!hoverBridge }"
      @mousemove="onPointerMove"
      @mouseleave="clearHover"
      @click="onCanvasClick"
    ></div>
    <div class="scene-tint"></div>

    <!-- 标题 -->
    <div class="hud title-card">
      <div class="title-row">
        <span class="title-dot"></span>
        <span class="title-main">上海数字孪生 · 桥梁 / 隧道 / 道路</span>
        <span class="title-tag">3D TILES 1.1</span>
      </div>
      <div class="title-sub">
        OSM 真实地理坐标 · 四级 LOD · 69,959 条道路 / 369 条隧道 / 7 座跨江大桥 · 5.2 万栋建筑 / 1.7 万棵树
      </div>
    </div>

    <!-- 主题切换（日间 / 夜间） -->
    <div class="hud theme-switch" role="tablist" aria-label="场景主题">
      <button :class="['theme-btn', { active: theme === 'day' }]" @click="setTheme('day')">
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="4.2" /><path d="M12 2v2.4M12 19.6V22M2 12h2.4M19.6 12H22M4.9 4.9l1.7 1.7M17.4 17.4l1.7 1.7M19.1 4.9l-1.7 1.7M6.6 17.4l-1.7 1.7" />
        </svg>
        日间
      </button>
      <button :class="['theme-btn', { active: theme === 'night' }]" @click="setTheme('night')">
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M20.5 14.5A8.6 8.6 0 1 1 9.5 3.5a7 7 0 0 0 11 11z" />
        </svg>
        夜间
      </button>
    </div>

    <!-- 左侧收起 / 展开把手 -->
    <button
      class="edge-tab edge-left"
      :class="{ collapsed: leftCollapsed }"
      :title="leftCollapsed ? '展开左侧面板' : '收起左侧面板'"
      @click="leftCollapsed = !leftCollapsed"
    >
      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="15 5 8 12 15 19" />
      </svg>
    </button>

    <!-- 左侧：视角 + 桥梁聚焦 + LOD 策略 + 图例 -->
    <div class="left-col" :class="{ collapsed: leftCollapsed }">
      <div class="hud left-panel">
        <div class="panel-title">视角</div>
        <div class="preset-grid">
          <button
            v-for="p in PRESETS"
            :key="p.id"
            :class="['chip-btn', { active: activePreset === p.id }]"
            @click="goPreset(p)"
          >{{ p.name }}</button>
        </div>
        <div class="panel-divider"></div>
        <div class="panel-title">跨江大桥 · 点击聚焦</div>
        <div class="preset-grid">
          <button
            v-for="b in bridges"
            :key="b.key"
            :class="['chip-btn', 'bridge-chip', { active: activeBridge === b.key }]"
            @click="focusBridge(b)"
          >{{ b.name }}</button>
        </div>
        <div class="panel-divider"></div>
        <div class="panel-title">LOD 策略</div>
        <div class="lod-list">
          <button
            v-for="l in LOADS"
            :key="l.id"
            :class="['lod-btn', { active: activeLod === l.id }]"
            @click="setLod(l)"
          >
            <span class="lod-name">{{ l.name }}</span>
            <span class="lod-sub">{{ l.sub }}</span>
          </button>
        </div>
      </div>
      <div class="hud legend-card">
        <div><em style="background:#F2AE3C"></em>高速 / 快速路</div>
        <div><em style="background:#F3ECDD"></em>主干道</div>
        <div><em style="background:#C63A2C"></em>跨江大桥</div>
        <div><em style="background:#8A5BD9"></em>隧道</div>
        <div><em style="background:#2C6D8C"></em>水系</div>
        <div><em style="background:#82B064"></em>绿地 / 林地</div>
        <div><em style="background:#E5DCCB"></em>建筑</div>
        <div><em style="background:#9DB9CD"></em>玻璃高层</div>
        <div><em style="background:#CFC5B0"></em>陆地</div>
        <div><em style="background:#F4C96A"></em>斜拉索 / 钢构</div>
      </div>
    </div>

    <!-- 右侧收起 / 展开把手 -->
    <button
      class="edge-tab edge-right"
      :class="{ collapsed: rightCollapsed }"
      :title="rightCollapsed ? '展开右侧面板' : '收起右侧面板'"
      @click="rightCollapsed = !rightCollapsed"
    >
      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="9 5 16 12 9 19" />
      </svg>
    </button>

    <!-- 右侧：实时统计 + 当前聚焦桥梁 -->
    <div class="right-col" :class="{ collapsed: rightCollapsed }">
      <div class="hud stats-card">
        <div class="stat-row"><span>就绪瓦片</span><b>{{ stats.ready }}</b></div>
        <div class="stat-row"><span>渲染三角面</span><b>{{ stats.tris }}</b></div>
        <div class="stat-row"><span>屏幕空间误差</span><b>{{ stats.sse }}</b></div>
        <div class="stat-row"><span>帧率 FPS</span><b>{{ stats.fps }}</b></div>
        <div class="lod-bar">
          <i v-for="(n, i) in 4" :key="i" :class="{ on: stats.lv[i] > 0 }"></i>
        </div>
        <div class="lod-text">LOD：{{ stats.lodText }}</div>
      </div>
      <div v-if="currentBridge" class="hud bridge-card">
        <div class="bc-head">
          <span class="bc-dot"></span>
          <span class="bc-name">{{ currentBridge.name }}</span>
          <span class="bc-kind">{{ kindLabel(currentBridge) }}</span>
        </div>
        <div class="bc-row"><span>主跨</span><b>{{ currentBridge.span }} m</b></div>
        <div class="bc-row"><span>桥面标高</span><b>{{ currentBridge.deckZ }} m</b></div>
        <div v-if="currentBridge.towerH" class="bc-row"><span>主塔高度</span><b>{{ currentBridge.towerH }} m</b></div>
        <div class="bc-row"><span>走廊全长</span><b>{{ ((currentBridge.half * 2) / 1000).toFixed(2) }} km</b></div>
      </div>
    </div>

    <!-- 悬停桥名提示 -->
    <div
      v-if="hoverBridge"
      class="pick-tip"
      :style="{ transform: 'translate(' + (tip.x + 16) + 'px,' + (tip.y - 14) + 'px)' }"
    >
      <b>{{ hoverBridge.name }}</b><span>点击聚焦</span>
    </div>

    <div class="hud hint">左键旋转 · 右键平移 · 滚轮缩放 · 点击桥梁聚焦 ｜ 数据 © OpenStreetMap contributors (ODbL)</div>

    <!-- 加载 / 失败提示 -->
    <div v-if="loading" class="loading-mask">
      <div class="loading-box">
        <div class="loading-title">{{ loadError ? '瓦片加载失败' : '正在加载上海数字孪生瓦片' }}</div>
        <template v-if="!loadError">
          <div class="loading-bar"><i :style="{ width: loadProgress + '%' }"></i></div>
          <div class="loading-msg">{{ loadMsg }}</div>
        </template>
        <div v-else class="loading-msg err">
          无法访问 <code>tiles/tileset.json</code>：{{ loadError }}<br />
          请确认 <code>frontend/public/tiles/</code> 目录完整，并通过 HTTP 服务访问。
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import * as Cesium from 'cesium';

const emit = defineEmits(['ready']);

/* ---------------- 坐标系：与 data/model.json meta 一致（ENU 原点人民广场，单位米） ---------------- */
const LON0 = 121.4737;
const LAT0 = 31.2304;
const KX = 95273.86975477682; // m / deg lon
const KY = 110873.43266206376; // m / deg lat
const BASE = import.meta.env.BASE_URL || '/';
const TILESET_URL = `${BASE}tiles/tileset.json`;
const BRIDGE_INDEX_URL = `${BASE}tiles/scene_bridges.json`;

function enuToCart(e, n, u) {
  return Cesium.Cartesian3.fromDegrees(LON0 + e / KX, LAT0 + n / KY, u || 0);
}

/* ---------------- 视角预设（与 Blender 相机、独立查看器一致） ---------------- */
const yp = { cx: 6452.1, cy: 2952.3, yaw: (-42.6 * Math.PI) / 180 };
const ypEye = [
  yp.cx - Math.cos(yp.yaw) * 1150 - Math.sin(yp.yaw) * 900,
  yp.cy - Math.sin(yp.yaw) * 1150 + Math.cos(yp.yaw) * 900,
  300,
];
const PRESETS = [
  { id: 'bird', name: '全景鸟瞰', eye: [-16500, -20000, 14500], tgt: [500, 500, 0] },
  { id: 'yangpu', name: '杨浦大桥', eye: ypEye, tgt: [yp.cx, yp.cy, 85] },
  { id: 'lujiazui', name: '陆家嘴三件套', eye: [1150, 1550, 480], tgt: [2680, 720, 280] },
  { id: 'nanpu', name: '南浦 · 卢浦', eye: [-2800, -7600, 900], tgt: [1800, -3300, 60] },
  { id: 'river', name: '黄浦江低空', eye: [1000, -6200, 420], tgt: [6400, 2800, 120] },
  { id: 'changjiang', name: '长江大桥', eye: [23300, 25600, 950], tgt: [25970, 23070, 60] },
];
const LOADS = [
  { id: 'l0', name: '仅 L0', sub: '陆地 · 水系 · 驳岸 · 高速骨架', sse: 600 },
  { id: 'auto', name: '自动 LOD', sub: '按视距自动细化（默认）', sse: 16 },
  { id: 'max', name: '最高精度', sub: 'L2 全量 + 杨浦大桥精细模型', sse: 1.5 },
];

const KIND_LABEL = {
  reuse: '斜拉桥 · 混凝土主塔',
  cable_H: '斜拉桥 · H 型主塔',
  cable_A: '斜拉桥 · A 型主塔',
  cable_H_double: '双层斜拉桥',
  arch: '钢箱拱桥',
  cable_ren: '斜拉桥 · 人字主塔',
  truss2: '钢桁架桥',
};

const rootEl = ref(null);
const cesiumEl = ref(null);
const theme = ref('day');
const loading = ref(true);
const loadError = ref('');
const loadProgress = ref(0);
const loadMsg = ref('连接 tileset.json …');
const activePreset = ref('bird');
const activeLod = ref('auto');
const leftCollapsed = ref(false);
const rightCollapsed = ref(false);
const bridges = ref([]);
const hoverBridge = ref(null);
const activeBridge = ref('');
const tip = reactive({ x: 0, y: 0 });
const stats = reactive({ ready: 0, tris: '0', sse: 16, fps: '–', lv: [0, 0, 0, 0], lodText: '加载中' });

const currentBridge = computed(() => bridges.value.find((b) => b.key === activeBridge.value) || null);

let viewer = null;
let tileset = null;
let preRenderHandler = null;
let postRenderHandler = null;
let resizeObserver = null;
let destroyed = false;

/* ---------------- 日间 / 夜间外观参数 ---------------- */
const THEME_CFG = {
  day: {
    intensity: 2.6,
    color: [1.0, 0.975, 0.93],
    ibl: 0.65,
    bloom: false,
  },
  night: {
    intensity: 0.12,
    color: [0.58, 0.7, 1.0],
    ibl: 0.15, // 模型环境光（IBL）在夜间压暗，只留路网 / 桥梁 / 玻璃地标的发光材质与微弱月光
    bloom: true,
  },
};

function applyTheme() {
  if (!viewer) return;
  const cfg = THEME_CFG[theme.value] || THEME_CFG.day;
  const scene = viewer.scene;
  scene.light.intensity = cfg.intensity;
  const c = scene.light.color;
  if (c) {
    c.red = cfg.color[0];
    c.green = cfg.color[1];
    c.blue = cfg.color[2];
  }
  if (scene.postProcessStages && scene.postProcessStages.bloom) {
    scene.postProcessStages.bloom.enabled = cfg.bloom;
  }
  // 3D Tiles 的 PBR 模型同时受环境光（IBL）与场景平行光影响：夜间把 IBL 系数压低，城市才会真正入夜
  const fac = tileset && tileset.imageBasedLighting && tileset.imageBasedLighting.imageBasedLightingFactor;
  if (fac && typeof fac.x === 'number') {
    fac.x = cfg.ibl;
    fac.y = cfg.ibl;
  }
}

function flyTo(eye, tgt, duration = 1.6) {
  if (!viewer) return;
  const e = enuToCart(eye[0], eye[1], eye[2]);
  const t = enuToCart(tgt[0], tgt[1], tgt[2]);
  const dir = Cesium.Cartesian3.normalize(Cesium.Cartesian3.subtract(t, e, new Cesium.Cartesian3()), new Cesium.Cartesian3());
  const up = Cesium.Cartesian3.normalize(e, new Cesium.Cartesian3());
  viewer.camera.flyTo({ destination: e, orientation: { direction: dir, up }, duration });
}

function goPreset(p) {
  activePreset.value = p.id;
  activeBridge.value = '';
  flyTo(p.eye, p.tgt);
}

function setLod(l) {
  activeLod.value = l.id;
  stats.sse = l.sse;
  if (tileset) tileset.maximumScreenSpaceError = l.sse;
}

function setTheme(t) {
  theme.value = t;
  applyTheme();
}

/* ---------------- 桥梁聚焦 ---------------- */
function kindLabel(b) {
  return KIND_LABEL[b.kind] || b.kind || '桥梁';
}

function cameraEN() {
  if (!viewer) return null;
  const c = Cesium.Cartographic.fromCartesian(viewer.camera.positionWC);
  return {
    e: (Cesium.Math.toDegrees(c.longitude) - LON0) * KX,
    n: (Cesium.Math.toDegrees(c.latitude) - LAT0) * KY,
  };
}

function focusBridge(b, duration = 1.8) {
  if (!b || !b.center) return;
  activeBridge.value = b.key;
  activePreset.value = '';
  const yaw = ((b.yawDeg || 0) * Math.PI) / 180;
  const ax = Math.cos(yaw); // 桥轴线方向（EN）
  const ay = Math.sin(yaw);
  const px = -ay; // 垂直桥轴方向
  const py = ax;
  const deckZ = b.deckZ || 20;
  const tower = b.towerH || deckZ * 2;
  const span = b.span || 200;
  const dist = Math.max(span * 1.5, tower * 3.2, 150);
  const eyeZ = Math.max(tower * 1.08 + 18, deckZ * 2.4, 46);
  const tgtZ = b.towerH ? tower * 0.42 : Math.max(deckZ * 0.9, 6);
  const cam = cameraEN();
  let side = 1;
  if (cam) {
    const sideDot = (cam.e - b.center[0]) * px + (cam.n - b.center[1]) * py;
    side = sideDot >= 0 ? 1 : -1;
  }
  const eye = [
    b.center[0] + px * dist * side + ax * span * 0.16,
    b.center[1] + py * dist * side + ay * span * 0.16,
    eyeZ,
  ];
  const tgt = [b.center[0] + ax * span * 0.04, b.center[1] + ay * span * 0.04, tgtZ];
  flyTo(eye, tgt, duration);
}

/* ---------------- 鼠标拾取：屏幕空间到桥链中心线的距离 ---------------- */
const _proj = new Cesium.Cartesian2();
const _toPoint = new Cesium.Cartesian3();

function projectPoint(e, n, u) {
  const cart = enuToCart(e, n, u);
  const cam = viewer.camera;
  Cesium.Cartesian3.subtract(cart, cam.positionWC, _toPoint);
  if (Cesium.Cartesian3.dot(_toPoint, cam.directionWC) <= 0) return null;
  const w = Cesium.SceneTransforms.worldToWindowCoordinates(viewer.scene, cart, _proj);
  if (!w || !isFinite(w.x) || !isFinite(w.y)) return null;
  return { x: w.x, y: w.y };
}

function segDist(mx, my, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 1e-6 ? ((mx - ax) * dx + (my - ay) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + dx * t;
  const cy = ay + dy * t;
  return Math.hypot(mx - cx, my - cy);
}

function pickBridge(mx, my) {
  if (!viewer || !bridges.value.length) return null;
  let best = null;
  let bestD = Infinity;
  for (let i = 0; i < bridges.value.length; i += 1) {
    const b = bridges.value[i];
    const z = b.deckZ || 5;
    const chain = b.chain || [];
    let prev = null;
    for (let j = 0; j < chain.length; j += 1) {
      const w = projectPoint(chain[j][0], chain[j][1], z);
      if (w) {
        if (prev) {
          const d = segDist(mx, my, prev.x, prev.y, w.x, w.y);
          if (d < bestD) {
            bestD = d;
            best = b;
          }
        }
        prev = w;
      } else {
        prev = null;
      }
    }
  }
  return bestD <= 15 ? best : null;
}

function onPointerMove(e) {
  if (!viewer || !rootEl.value) return;
  const rect = rootEl.value.getBoundingClientRect();
  tip.x = e.clientX - rect.left;
  tip.y = e.clientY - rect.top;
  hoverBridge.value = pickBridge(tip.x, tip.y);
}

function clearHover() {
  hoverBridge.value = null;
}

function onCanvasClick(e) {
  if (!viewer || !rootEl.value) return;
  const rect = rootEl.value.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;
  const b = pickBridge(mx, my);
  if (b) {
    hoverBridge.value = b;
    focusBridge(b);
  }
}

function loadBridgeIndex() {
  fetch(BRIDGE_INDEX_URL)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((d) => {
      if (destroyed) return;
      bridges.value = Array.isArray(d && d.bridges) ? d.bridges : [];
    })
    .catch((err) => console.warn('[digital-twin] bridge index load failed', err));
}

/* ---------------- 瓦片与统计 ---------------- */
function tileName(node) {
  return (node._header && node._header.name) || node.name || '';
}

function countLevels() {
  const lv = [0, 0, 0, 0];
  if (!tileset || !tileset.root) return lv;
  const walk = (node) => {
    if (!node) return;
    const ready = node.contentReady === true || node._contentState === 2;
    // _selectedFrame 为本帧被选中的帧号（0 表示已加载但当前未选中渲染）
    const selected = node._selectedFrame === undefined || node._selectedFrame > 0;
    if (ready && selected) {
      const n = tileName(node);
      if (n.indexOf('yangpu_bridge_detail') >= 0) lv[3] += 1;
      else if (n.indexOf('L2_') === 0) lv[2] += 1;
      else if (n.indexOf('L1_') === 0) lv[1] += 1;
      else if (n === 'shanghai_root') lv[0] += 1;
    }
    const ch = node.children || [];
    for (let i = 0; i < ch.length; i += 1) walk(ch[i]);
  };
  walk(tileset.root);
  return lv;
}

function initViewer() {
  viewer = new Cesium.Viewer(cesiumEl.value, {
    baseLayer: false,
    animation: false,
    timeline: false,
    geocoder: false,
    homeButton: false,
    sceneModePicker: false,
    baseLayerPicker: false,
    navigationHelpButton: false,
    fullscreenButton: false,
    infoBox: false,
    selectionIndicator: false,
    shouldAnimate: false,
    requestRenderMode: false,
    contextOptions: { webgl: { alpha: true } },
  });

  const scene = viewer.scene;
  const camera = viewer.camera;
  scene.backgroundColor = Cesium.Color.TRANSPARENT;
  // 关闭椭球地面：隧道管体在 z=-8.5 m（地下），隐藏地面后隧道与桥墩下部都能看到
  scene.globe.show = false;
  scene.globe.showGroundAtmosphere = false;
  scene.globe.enableLighting = false;
  if (scene.skyAtmosphere) scene.skyAtmosphere.show = false;
  if (scene.skyBox) scene.skyBox.show = false;
  if (scene.sun) scene.sun.show = false;
  if (scene.moon) scene.moon.show = false;
  if (scene.fog) scene.fog.enabled = false;
  scene.screenSpaceCameraController.minimumZoomDistance = 20;
  scene.screenSpaceCameraController.maximumZoomDistance = 120000;

  // 抗锯齿 + 夜间泛光（让发光路网、斜拉索与地标呈现出夜景灯带感）
  if (scene.postProcessStages) {
    if (scene.postProcessStages.fxaa) scene.postProcessStages.fxaa.enabled = true;
    const bloom = scene.postProcessStages.bloom;
    if (bloom) {
      bloom.enabled = false;
      bloom.uniforms.glowOnly = false;
      bloom.uniforms.contrast = 128;
      bloom.uniforms.brightness = -0.26;
      bloom.uniforms.delta = 1.0;
      bloom.uniforms.sigma = 2.8;
      bloom.uniforms.stepSize = 1.0;
    }
  }

  // 跟随相机的平行光（略向上偏）：正面受光最亮，水平水面不出现大片镜面高光
  const c0 = THEME_CFG[theme.value].color;
  scene.light = new Cesium.DirectionalLight({
    direction: new Cesium.Cartesian3(0, 0, -1),
    intensity: THEME_CFG[theme.value].intensity,
    color: new Cesium.Color(c0[0], c0[1], c0[2], 1),
  });
  preRenderHandler = () => {
    const d = camera.directionWC;
    const c = scene.light.direction;
    c.x = d.x;
    c.y = d.y;
    c.z = d.z + 0.35;
    Cesium.Cartesian3.normalize(c, c);
  };
  scene.preRender.addEventListener(preRenderHandler);

  // 初始视角
  const p0 = PRESETS[0];
  const e0 = enuToCart(p0.eye[0], p0.eye[1], p0.eye[2]);
  const t0 = enuToCart(p0.tgt[0], p0.tgt[1], p0.tgt[2]);
  camera.setView({
    destination: e0,
    orientation: {
      direction: Cesium.Cartesian3.normalize(Cesium.Cartesian3.subtract(t0, e0, new Cesium.Cartesian3()), new Cesium.Cartesian3()),
      up: Cesium.Cartesian3.normalize(e0, new Cesium.Cartesian3()),
    },
  });
  applyTheme();
  window.__twinViewer = viewer; // debug / automated visual tuning hook (same idea as the standalone viewer)
}

function loadTileset() {
  Cesium.Cesium3DTileset.fromUrl(TILESET_URL, {
    maximumScreenSpaceError: LOADS.find((l) => l.id === activeLod.value)?.sse ?? 16,
    maximumMemoryUsage: 1024,
    cullWithChildrenBounds: true,
    skipLevelOfDetail: false,
    preloadWhenHidden: false,
    dynamicScreenSpaceError: false,
  })
    .then((ts) => {
      if (destroyed) {
        ts.destroy();
        return;
      }
      tileset = ts;
      viewer.scene.primitives.add(tileset);
      applyTheme();
      stats.sse = tileset.maximumScreenSpaceError;
      loadProgress.value = 70;
      loadMsg.value = '瓦片已就绪，正在细化 …';
      tileset.tileFailed.addEventListener((e) => {
        console.warn('[digital-twin] tile failed', e.url, e.message);
      });
      const finish = () => {
        loadProgress.value = 100;
        loadMsg.value = '加载完成';
        setTimeout(() => {
          loading.value = false;
        }, 220);
        emit('ready');
      };
      tileset.initialTilesLoaded.addEventListener(finish);
      tileset.allTilesLoaded.addEventListener(() => {
        if (loading.value) finish();
      });
    })
    .catch((err) => {
      loadError.value = String(err && err.message ? err.message : err);
      console.error('[digital-twin] tileset load failed', err);
    });
}

function startStatsLoop() {
  let frames = 0;
  let lastT = performance.now();
  let tick = 0;
  const fmt = (n) => Number(n || 0).toLocaleString('en-US');
  postRenderHandler = () => {
    frames += 1;
    const now = performance.now();
    if (now - lastT >= 500) {
      stats.fps = Math.round((frames * 1000) / (now - lastT));
      frames = 0;
      lastT = now;
    }
    tick += 1;
    if (tick % 8 !== 0) return;
    if (!tileset) return;
    const st = tileset.statistics || {};
    stats.ready = st.numberOfTilesWithContentReady ?? 0;
    stats.tris = fmt(st.numberOfTrianglesSelected ?? 0);
    stats.sse = tileset.maximumScreenSpaceError;
    const lv = countLevels();
    stats.lv = lv;
    const names = [];
    if (lv[0]) names.push('L0 陆地·水系·高速');
    if (lv[1]) names.push('L1 主干道·用地');
    if (lv[2]) names.push('L2 建筑/树木/桥隧/地标');
    if (lv[3]) names.push('杨浦精细模型');
    stats.lodText = names.length ? names.join(' + ') : '加载中';
  };
  viewer.scene.postRender.addEventListener(postRenderHandler);
}

onMounted(() => {
  initViewer();
  startStatsLoop();
  loadBridgeIndex();
  loadTileset();
  if (window.ResizeObserver && cesiumEl.value) {
    resizeObserver = new ResizeObserver(() => {
      if (viewer && !destroyed) viewer.resize();
    });
    resizeObserver.observe(cesiumEl.value);
  }
});

onBeforeUnmount(() => {
  destroyed = true;
  if (resizeObserver) {
    resizeObserver.disconnect();
    resizeObserver = null;
  }
  if (viewer) {
    try {
      if (preRenderHandler) viewer.scene.preRender.removeEventListener(preRenderHandler);
      if (postRenderHandler) viewer.scene.postRender.removeEventListener(postRenderHandler);
      if (tileset) {
        viewer.scene.primitives.remove(tileset);
        tileset = null;
      }
      viewer.destroy();
    } catch (e) {
      console.warn('[digital-twin] dispose', e);
    }
    viewer = null;
  }
  if (window.__twinViewer) window.__twinViewer = null;
});
</script>

<style scoped>
.twin-scene {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  font-family: "Segoe UI", "Microsoft YaHei", "PingFang SC", sans-serif;
  --card-bg: rgba(7, 16, 30, 0.78);
  --card-bd: rgba(56, 189, 248, 0.22);
  --txt: #e2ecf8;
  --dim: #8aa4bf;
  --acc: #38bdf8;
}

/* ---------- 背景：日间 / 夜间 ---------- */
.scene-backdrop {
  position: absolute;
  inset: 0;
  transition: background 0.6s ease;
}
.is-day .scene-backdrop {
  background:
    radial-gradient(circle at 82% 4%, rgba(255, 250, 232, 0.98) 0%, rgba(255, 241, 205, 0.5) 9%, rgba(255, 241, 205, 0) 30%),
    linear-gradient(180deg, #4d8fcc 0%, #74afdf 24%, #a6cde9 50%, #d5e6f0 76%, #eef2ec 100%);
}
.is-night .scene-backdrop {
  background:
    radial-gradient(ellipse at 78% 10%, rgba(140, 175, 235, 0.3) 0%, rgba(140, 175, 235, 0) 22%),
    radial-gradient(ellipse at 50% 114%, #1c4069 0%, #0d2646 30%, #06152b 64%, #020a16 100%);
}
.is-night .scene-backdrop::before {
  content: "";
  position: absolute;
  left: 77%;
  top: 7%;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: radial-gradient(circle at 38% 36%, #fdfbf3 0%, #e6ecf4 56%, #b6c3d6 100%);
  box-shadow: 0 0 38px 12px rgba(186, 212, 255, 0.26);
}
.is-night .scene-backdrop::after {
  content: "";
  position: absolute;
  inset: 0;
  background-image:
    radial-gradient(1px 1px at 12% 18%, rgba(255, 255, 255, 0.55) 50%, transparent 51%),
    radial-gradient(1px 1px at 28% 9%, rgba(255, 255, 255, 0.4) 50%, transparent 51%),
    radial-gradient(1.4px 1.4px at 44% 22%, rgba(255, 255, 255, 0.5) 50%, transparent 51%),
    radial-gradient(1px 1px at 63% 12%, rgba(255, 255, 255, 0.45) 50%, transparent 51%),
    radial-gradient(1.2px 1.2px at 81% 26%, rgba(255, 255, 255, 0.5) 50%, transparent 51%),
    radial-gradient(1px 1px at 92% 8%, rgba(255, 255, 255, 0.4) 50%, transparent 51%),
    radial-gradient(1px 1px at 7% 34%, rgba(255, 255, 255, 0.3) 50%, transparent 51%);
  background-size: 520px 320px;
}

.twin-canvas {
  position: absolute;
  inset: 0;
  z-index: 1;
}
.twin-canvas.pickable {
  cursor: pointer;
}
.twin-canvas :deep(.cesium-viewer),
.twin-canvas :deep(.cesium-viewer-cesiumWidgetContainer),
.twin-canvas :deep(.cesium-widget),
.twin-canvas :deep(canvas) {
  width: 100%;
  height: 100%;
}
.twin-canvas :deep(.cesium-viewer-bottom) {
  display: none !important;
}

/* 覆盖在画布上的大气 / 夜景暗角（不拦截鼠标） */
.scene-tint {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  transition: background 0.6s ease;
}
.is-day .scene-tint {
  background:
    linear-gradient(180deg, rgba(214, 232, 246, 0) 58%, rgba(216, 229, 238, 0.28) 100%),
    radial-gradient(ellipse at 50% 46%, rgba(0, 0, 0, 0) 62%, rgba(18, 44, 70, 0.2) 100%);
}
.is-night .scene-tint {
  background: radial-gradient(ellipse at 50% 42%, rgba(0, 0, 0, 0) 42%, rgba(0, 6, 18, 0.62) 100%);
}

/* ---------- 通用 HUD 卡片 ---------- */
.hud {
  color: var(--txt);
}
.title-card,
.theme-switch,
.left-panel,
.stats-card,
.bridge-card,
.legend-card {
  background: var(--card-bg);
  border: 1px solid var(--card-bd);
  border-radius: 12px;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  box-shadow: 0 8px 28px rgba(2, 10, 22, 0.28);
}

/* 标题 */
.title-card {
  position: absolute;
  z-index: 5;
  left: 22px;
  top: 18px;
  padding: 10px 16px;
}
.title-row {
  display: flex;
  align-items: center;
  gap: 9px;
}
.title-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--acc);
  box-shadow: 0 0 10px var(--acc);
}
.title-main {
  font-size: 14.5px;
  font-weight: 600;
  letter-spacing: 1px;
  color: #f3f8ff;
}
.title-tag {
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 10px;
  letter-spacing: 0.5px;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid rgba(56, 189, 248, 0.45);
  color: var(--acc);
  background: rgba(56, 189, 248, 0.12);
}
.title-sub {
  margin-top: 5px;
  font-size: 11px;
  color: var(--dim);
  letter-spacing: 0.3px;
}

/* 日间 / 夜间切换 */
.theme-switch {
  position: absolute;
  z-index: 5;
  right: 22px;
  top: 18px;
  display: flex;
  gap: 4px;
  padding: 4px;
}
.theme-btn {
  display: flex;
  align-items: center;
  gap: 5px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--dim);
  font-size: 12px;
  font-weight: 500;
  padding: 6px 13px;
  border-radius: 9px;
  cursor: pointer;
  transition: all 0.2s ease;
}
.theme-btn:hover {
  color: #fff;
  background: rgba(56, 189, 248, 0.12);
}
.theme-btn.active {
  color: #fff;
  background: linear-gradient(90deg, rgba(56, 189, 248, 0.34), rgba(59, 130, 246, 0.38));
  border-color: rgba(56, 189, 248, 0.55);
}

/* 侧边收起把手 */
.edge-tab {
  position: absolute;
  z-index: 8;
  width: 20px;
  height: 58px;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--card-bg);
  border: 1px solid var(--card-bd);
  color: var(--txt);
  cursor: pointer;
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  transition: background 0.2s ease, color 0.2s ease;
}
.edge-tab:hover {
  color: #fff;
  background: rgba(30, 96, 150, 0.9);
}
.edge-tab svg {
  transition: transform 0.32s cubic-bezier(0.4, 0, 0.2, 1);
}
.edge-left {
  left: 0;
  top: 104px;
  border-left: none;
  border-radius: 0 10px 10px 0;
}
.edge-left.collapsed svg {
  transform: rotate(180deg);
}
.edge-right {
  right: 0;
  top: 96px;
  border-right: none;
  border-radius: 10px 0 0 10px;
}
.edge-right.collapsed svg {
  transform: rotate(180deg);
}

/* 左右两栏 */
.left-col,
.right-col {
  position: absolute;
  z-index: 6;
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: calc(100% - 112px);
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: none;
  transition: transform 0.36s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.28s ease;
}
.left-col::-webkit-scrollbar,
.right-col::-webkit-scrollbar {
  display: none;
}
.left-col {
  left: 28px;
  top: 98px;
  width: 222px;
}
.left-col.collapsed {
  transform: translateX(-128%);
  opacity: 0;
  pointer-events: none;
}
.right-col {
  right: 28px;
  top: 76px;
  width: 226px;
}
.right-col.collapsed {
  transform: translateX(128%);
  opacity: 0;
  pointer-events: none;
}

/* 左侧面板 */
.left-panel {
  padding: 12px 12px;
  flex-shrink: 0;
}
.panel-title {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--dim);
  letter-spacing: 2px;
  margin-bottom: 8px;
}
.preset-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}
.chip-btn,
.lod-btn {
  border: 1px solid rgba(56, 189, 248, 0.2);
  background: rgba(18, 40, 66, 0.55);
  color: var(--txt);
  border-radius: 7px;
  cursor: pointer;
  transition: all 0.15s ease;
  font-family: inherit;
}
.chip-btn {
  padding: 7px 4px;
  font-size: 12px;
  text-align: center;
  white-space: nowrap;
}
.bridge-chip {
  border-color: rgba(244, 201, 106, 0.3);
  color: #f7e2b4;
}
.chip-btn:hover,
.lod-btn:hover {
  border-color: rgba(56, 189, 248, 0.7);
  background: rgba(28, 70, 108, 0.7);
}
.bridge-chip:hover {
  border-color: rgba(244, 201, 106, 0.8);
  background: rgba(84, 62, 18, 0.65);
}
.chip-btn.active {
  border-color: var(--acc);
  background: rgba(56, 189, 248, 0.24);
  color: #fff;
}
.bridge-chip.active {
  border-color: #f4c96a;
  background: rgba(244, 201, 106, 0.22);
  color: #fff6df;
}
.panel-divider {
  height: 1px;
  background: rgba(56, 189, 248, 0.16);
  margin: 11px 0 10px;
}
.lod-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.lod-btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1px;
  padding: 6px 10px;
  text-align: left;
}
.lod-btn.active {
  border-color: var(--acc);
  background: rgba(56, 189, 248, 0.22);
  box-shadow: inset 0 0 0 1px rgba(56, 189, 248, 0.25);
}
.lod-name {
  font-size: 12px;
  font-weight: 600;
  color: #f1f7ff;
}
.lod-sub {
  font-size: 10px;
  color: var(--dim);
}

/* 图例（两列） */
.legend-card {
  flex-shrink: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 3px 8px;
  padding: 10px 12px;
  font-size: 11px;
  color: var(--dim);
}
.legend-card div {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 1px 0;
  white-space: nowrap;
}
.legend-card em {
  width: 13px;
  height: 4px;
  border-radius: 2px;
  display: inline-block;
  flex-shrink: 0;
}

/* 右侧统计 */
.stats-card {
  padding: 11px 14px 10px;
  flex-shrink: 0;
}
.stat-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  padding: 3px 0;
  font-size: 12px;
}
.stat-row span {
  color: var(--dim);
}
.stat-row b {
  font-size: 15px;
  font-weight: 600;
  color: var(--acc);
  font-variant-numeric: tabular-nums;
  font-family: "JetBrains Mono", Consolas, monospace;
}
.lod-bar {
  display: flex;
  gap: 4px;
  margin-top: 8px;
}
.lod-bar i {
  flex: 1;
  height: 4px;
  border-radius: 2px;
  background: rgba(96, 170, 230, 0.2);
  transition: all 0.25s ease;
}
.lod-bar i.on {
  background: var(--acc);
  box-shadow: 0 0 6px var(--acc);
}
.lod-text {
  margin-top: 7px;
  font-size: 11px;
  color: var(--dim);
  line-height: 1.5;
}

/* 当前聚焦桥梁 */
.bridge-card {
  padding: 10px 14px 11px;
  border-color: rgba(244, 201, 106, 0.35);
  flex-shrink: 0;
}
.bc-head {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 6px;
}
.bc-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #f4c96a;
  box-shadow: 0 0 8px #f4c96a;
  flex-shrink: 0;
}
.bc-name {
  font-size: 13.5px;
  font-weight: 600;
  color: #fff6df;
  letter-spacing: 0.5px;
}
.bc-kind {
  margin-left: auto;
  font-size: 10px;
  color: #f0d49a;
  white-space: nowrap;
}
.bc-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 11.5px;
  padding: 2px 0;
}
.bc-row span {
  color: var(--dim);
}
.bc-row b {
  color: #f3e3bd;
  font-weight: 600;
  font-family: "JetBrains Mono", Consolas, monospace;
  font-variant-numeric: tabular-nums;
}

/* 悬停提示 */
.pick-tip {
  position: absolute;
  z-index: 9;
  left: 0;
  top: 0;
  pointer-events: none;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 10px;
  border-radius: 8px;
  background: rgba(8, 20, 36, 0.92);
  border: 1px solid rgba(244, 201, 106, 0.55);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35);
  white-space: nowrap;
}
.pick-tip b {
  font-size: 12.5px;
  color: #fff6df;
  letter-spacing: 0.5px;
}
.pick-tip span {
  font-size: 10.5px;
  color: #f0d49a;
}

.hint {
  position: absolute;
  z-index: 5;
  right: 22px;
  bottom: 18px;
  font-size: 11px;
  color: rgba(226, 236, 248, 0.72);
  text-align: right;
  line-height: 1.7;
  pointer-events: none;
  text-shadow: 0 1px 3px rgba(2, 8, 18, 0.55);
}

/* 加载遮罩 */
.loading-mask {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(4, 11, 22, 0.86);
  backdrop-filter: blur(6px);
}
.loading-box {
  min-width: 300px;
  max-width: 560px;
  padding: 22px 26px;
  border-radius: 14px;
  background: rgba(8, 20, 36, 0.9);
  border: 1px solid rgba(56, 189, 248, 0.25);
  text-align: center;
  color: var(--txt);
}
.loading-title {
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 2px;
  margin-bottom: 14px;
}
.loading-bar {
  height: 3px;
  border-radius: 2px;
  background: rgba(96, 170, 230, 0.2);
  overflow: hidden;
}
.loading-bar i {
  display: block;
  height: 100%;
  background: var(--acc);
  transition: width 0.25s ease;
}
.loading-msg {
  margin-top: 11px;
  font-size: 11.5px;
  color: var(--dim);
  line-height: 1.8;
}
.loading-msg.err {
  color: #fca5a5;
}
.loading-msg code {
  color: var(--acc);
  font-family: "JetBrains Mono", Consolas, monospace;
}

@media (max-width: 1100px) {
  .title-sub {
    display: none;
  }
}
</style>
