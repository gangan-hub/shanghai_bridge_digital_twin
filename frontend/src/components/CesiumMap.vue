<template>
  <div class="map-wrap">
    <div ref="mapRef" class="map"></div>
    <div ref="labelLayerRef" class="node-label-layer"></div>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch, computed } from "vue";
import * as Cesium from "cesium";
import { api } from "../api/client";

const props = defineProps({
  currentBridge: { type: Object, default: null },
  bridges: { type: Array, default: () => [] },
  modelUrl: { type: String, default: "" },
  showAllPoints: { type: Boolean, default: true },
  showAllLabels: { type: Boolean, default: false },
  showNodeIdx: { type: Boolean, default: false },
  mapMode: { type: String, default: "voyager" },
  showTopology: { type: Boolean, default: true },
  showLinkMatrix: { type: Boolean, default: true },
});

const emit = defineEmits(["bridge-click-with-index"]);

const mapRef = ref(null);
const labelLayerRef = ref(null);
let viewer;
let tileset;
let bridgeModel = null; // v34: 节点独立 GLB 模型（tiles/nodes/…）
let markerEntity;
let bridgeEntities = [];
let topoEntities = [];   // 拓扑结构连线实体（NPY邻接矩阵的边）
let particleEntities = []; // 连线上的动态粒子实体（独立开关控制）
let linkEntities = [];   // link_matrix 路网连线实体（CSV权重矩阵的边）
let gnnEdgeEntities = []; // GNN 可视化流量连线实体
let handler;
/* 连线显隐内部状态：props 仅提供初始值，之后由 setXxxVisible 单独控制，
   避免外部某一模块的开关去改 props 后反向影响其他模块的开关状态 */
const topologyVisible = ref(props.showTopology);
const linkMatrixVisible = ref(props.showLinkMatrix);
const particlesVisible = ref(true); // 连线粒子默认开启并持续来回游动
/* 上海路网明细（shanghai_edges_table.csv） */
const roadNetworkVisible = ref(false);
let roadEntities = [];
let roadLoading = false;
let roadLoaded = false;
/* 道路等级 → 线宽（px） */
const ROAD_LEVEL_WIDTH = {
  高速公路: 2.8,
  城市快速路: 2.2,
  城市主干路: 1.6,
  城市次干路: 1.2,
  城市支路: 0.9,
  普通道路: 0.7,
};
/* 记录：每个 bridge entity → { bridge, arrayIndex, node0Base } ，点击时能取到正确的 0 基 node 号 */
const entityMeta = new WeakMap();

/* 完全对齐 link_shanghai-1.py HTML 配色 */
const COLOR_GREEN = Cesium.Color.fromCssColorString("#10B981");   // 畅通 GREEN
const COLOR_YELLOW = Cesium.Color.fromCssColorString("#FACC15");  // 缓行 YELLOW
const COLOR_ORANGE = Cesium.Color.fromCssColorString("#F59E0B");  // 拥堵 ORANGE
const COLOR_RED = Cesium.Color.fromCssColorString("#EF4444");     // 拥堵 RED
const COLOR_CYAN = Cesium.Color.fromCssColorString("#38BDF8");    // 默认静态节点: 天蓝
const COLOR_LINK_DEFAULT = Cesium.Color.fromCssColorString("#38BDF8"); // 星空蓝 (HTML COLOR_EDGE)
const COLOR_LINK_GLOW = Cesium.Color.fromCssColorString("#0088FF"); // 折线图 PastData 色
const COLOR_LABEL_BG = Cesium.Color.fromCssColorString("rgba(255, 255, 255, 0.85)"); // 节点名称浅色玻璃背景（对齐图2）
const COLOR_LABEL_TEXT = Cesium.Color.fromCssColorString("#1A237E"); // 浅色玻璃背景上的深色文字
/* 玻璃磨砂泡泡风格：对齐 shanghai-link-map.html 的玻璃标签配色 */
const GLASS_BG = Cesium.Color.fromCssColorString("rgba(255, 255, 255, 0.15)");   // 白玻璃底（同 HTML glass-label-wrapper）
const GLASS_OUTLINE = Cesium.Color.fromCssColorString("rgba(255, 255, 255, 0.92)"); // 泡泡白描边
const GLASS_TEXT = Cesium.Color.fromCssColorString("#0284C7");   // 序号天蓝色（同 HTML bridge-node 色）
const LABEL_TEXT = Cesium.Color.fromCssColorString("#0B1220"); // 标签黑色文字（浅色玻璃底上）

/* 标签锚点：改为节点右侧的小胶囊（左中锚点），行数不同由 verticalOrigin CENTER 自动居中，
   无需再按行数计算纵向偏移 */
const LABEL_LINE_HEIGHT = 17;
const LABEL_BOTTOM_GAP = 8;
function labelPixelOffset(lineCount) {
  return new Cesium.Cartesian2(11, 0);
}

/* ============ 建立 node_0base → bridge 索引 ============
   ✅ 关键修复：即使 bridges 数组顺序被 ORDER BY id 打乱，我们依然能按 CSV 的 0 基 node 号正确找到对应桥！
   优先级：
   1) props.bridges 里存在 node_0base 字段 → 用 Map<node_0base, bridge> 精确匹配（最稳）
   2) 没有 node_0base 字段 → fallback 用 bridges 数组下标 i（假设后端 ORDER BY node_0base 已经排好序）
============================================================================= */
const node0BaseMap = computed(() => {
  const m = new Map();
  (props.bridges || []).forEach((b, arrayIndex) => {
    let k = b.node_0base != null ? Number(b.node_0base) : null;
    if (k == null || Number.isNaN(k)) k = Number(arrayIndex);
    m.set(k, { bridge: b, arrayIndex, node0Base: k });
  });
  return m;
});

/* ============ 节点坐标映射 (CSV node 0基 index -> lon/lat) ============
   双保险：先查 Map(node_0base)；找不到再 fallback bridges[arrayIndex]
============================================================================ */
function getBridgeIndexPosition(idx) {
  if (!props.bridges || props.bridges.length === 0) return null;
  const i = parseInt(idx, 10);
  if (!Number.isFinite(i) || i < 0) return null;
  const hit = node0BaseMap.value.get(i);
  if (hit) {
    const b = hit.bridge;
    let lon = Number(b.wgs_lon || b.lon);
    let lat = Number(b.wgs_lat || b.lat);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
    if (Math.abs(lon) <= 90 && Math.abs(lat) > 90 && Math.abs(lat) <= 180) {
      [lon, lat] = [lat, lon];
    }
    return { lon, lat, bridge: b, index: hit.arrayIndex, node0Base: hit.node0Base };
  }
  /* fallback：直接取下标（兼容没 reload_from_xlsx 的老库） */
  if (i >= props.bridges.length) return null;
  const b = props.bridges[i];
  if (!b) return null;
  let lon = Number(b.wgs_lon || b.lon);
  let lat = Number(b.wgs_lat || b.lat);
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
  if (Math.abs(lon) <= 90 && Math.abs(lat) > 90 && Math.abs(lat) <= 180) {
    [lon, lat] = [lat, lon];
  }
  return { lon, lat, bridge: b, index: i, node0Base: i };
}

/* ============ 绘制桥梁节点（天蓝节点+白外框） ============ */
function renderBridges() {
  if (!viewer) return;
  bridgeEntities.forEach((e) => viewer.entities.remove(e));
  bridgeEntities = [];
  labelEls.forEach((rec) => rec.el.remove());
  labelEls.clear();
  entityMeta; /* <- 避免未使用 lint 警告 */
  (props.bridges || []).forEach((bridge, arrayIndex) => {
    let lon = Number(bridge.wgs_lon || bridge.lon);
    let lat = Number(bridge.wgs_lat || bridge.lat);
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;
    if (Math.abs(lon) <= 90 && Math.abs(lat) > 90 && Math.abs(lat) <= 180) {
      [lon, lat] = [lat, lon];
    }
    const node0Base =
      bridge.node_0base != null && !Number.isNaN(Number(bridge.node_0base))
        ? Number(bridge.node_0base)
        : Number(arrayIndex);
    const entity = viewer.entities.add({
      id: `bridge-${bridge.id}-${node0Base}`,
      name: bridge.name,
      position: Cesium.Cartesian3.fromDegrees(lon, lat, 30),
      point: {
        pixelSize: 9,
        color: COLOR_CYAN,
        outlineColor: Cesium.Color.WHITE,  // 对齐 HTML CircleMarker 白边
        outlineWidth: 0,                 // 对齐 HTML: weight=1.0
        heightReference: Cesium.HeightReference.NONE,
        /* 节点用不透明色 + 正常深度写：让节点先占住深度，
           后面绘制的半透明连线经过节点位置时会被深度测试遮挡，从而实现“节点置顶” */
        disableDepthTestDistance: 0,
        show: props.showAllPoints,
      },
      label: {
        text: "",
        font: "500 11px 'JetBrains Mono', 'Cascadia Mono', Consolas, 'Courier New', monospace",
        fillColor: LABEL_TEXT,
        outlineWidth: 0,
        style: Cesium.LabelStyle.FILL,
        showBackground: true,
        backgroundColor: Cesium.Color.fromCssColorString("rgba(248, 250, 252, 0.88)"),
        backgroundPadding: new Cesium.Cartesian2(7, 4),
        horizontalOrigin: Cesium.HorizontalOrigin.LEFT,
        verticalOrigin: Cesium.VerticalOrigin.CENTER,
        pixelOffset: labelPixelOffset(1),
        heightReference: Cesium.HeightReference.NONE,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
        show: false, // 由 HTML 覆盖层渲染标签
      },
    });
    bridgeEntities.push(entity);
    entityMeta.set(entity, { bridge, arrayIndex, node0Base, flowText: "" });
  });
  /* 统一由同步机制拼接标签内容并应用显隐状态 */
  syncNodeState();
  /* 连线要在节点全部渲染后再画（因为连线依赖 node0BaseMap，而 node0BaseMap 依赖 bridges） */
  if (lastTopology.value) renderTopology(lastTopology.value);
}

/* ============ 加载拓扑连线 (link_matrix) ============ */
function renderTopology(topologyData) {
  if (!viewer) return;
  topoEntities.forEach((e) => viewer.entities.remove(e));
  topoEntities = [];
  particleEntities.forEach((e) => viewer.entities.remove(e));
  particleEntities = [];
  if (!topologyData || !Array.isArray(topologyData.links)) return;
  lastTopology.value = topologyData;
  const { links } = topologyData;
  let rendered = 0, skipped = 0, particleCount = 0;
  console.log(
    `[Cesium] 绘制拓扑连线：共 ${links.length} 条 （对齐 HTML 科技蓝 #0066FF，weight>0）`
  );
  links.forEach((link, li) => {
    const s = getBridgeIndexPosition(link.source);
    const t = getBridgeIndexPosition(link.target);
    if (!s || !t) { skipped++; return; }
    rendered++;
    const w = Math.min(1, Math.max(0.05, link.weight));
    // 对齐 HTML: folium.PolyLine(color=COLOR_EDGE, weight=1.5, opacity=0.6)
    const thickness = 1.0 + w * 2.5;
    const color = COLOR_LINK_DEFAULT.withAlpha(0.45 + w * 0.25);
    const positions = Cesium.Cartesian3.fromDegreesArrayHeights([
      s.lon, s.lat, 18,
      t.lon, t.lat, 18,
    ]);
    const ent = viewer.entities.add({
      polyline: {
        positions,
        width: thickness,
        material: color,
        clampToGround: false,
        show: topologyVisible.value,
      },
    });
    topoEntities.push(ent);

    /* 动态粒子：所有连线均挂粒子，沿连线来回游动（模板效果） */
    if (particleCount < 1200) {
      particleCount++;
      const sCart = Cesium.Cartesian3.fromDegrees(s.lon, s.lat, 20);
      const tCart = Cesium.Cartesian3.fromDegrees(t.lon, t.lat, 20);
      const phase = Math.random() * Math.PI * 2;
      const speed = 0.5 + Math.random() * 0.7;
      const scratch = new Cesium.Cartesian3();
      const particle = viewer.entities.add({
        position: new Cesium.CallbackProperty((time) => {
          /* sin 往返：0 → 1 → 0 周期游动 */
          const k = (Math.sin(time.secondsOfDay * speed + phase) + 1) / 2;
          return Cesium.Cartesian3.lerp(sCart, tCart, k, scratch);
        }, false),
        point: {
          pixelSize: 4,
          color: Cesium.Color.fromCssColorString("rgba(148,222,255,0.95)"),
          outlineColor: Cesium.Color.fromCssColorString("rgba(56,189,248,0.35)"),
          outlineWidth: 2,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
          show: particlesVisible.value,
        },
      });
      particleEntities.push(particle);
    }
  });
  console.log(`[Cesium]   成功绘制：${rendered} 条，跳过（没匹配到桥）：${skipped} 条`);
}

const lastTopology = ref(null);
/* 标签各部分独立显隐：序号 / 名称 / 流量徽标 由各自开关单独控制 */
const labelCfg = ref({ showNodeIdx: props.showNodeIdx, showNodeName: props.showAllLabels, showFlowBadge: true });

/* ===== HTML 标签覆盖层 =====
   Cesium 原生 label 背景只能是矩形，无法做出参考图的圆角玻璃胶囊，
   因此标签改用 DOM 元素渲染，每帧按投影坐标定位。 */
const labelEls = new Map(); // entity.id -> { el, entity, w, h }
let labelRaf = null;

/* 精致小胶囊：深色玻璃底 + 白字，密集时也不糊成一片 */
const LABEL_BASE_STYLE = [
  "position:absolute",
  "top:0",
  "left:0",
  "padding:1px 5px",
  "background:rgba(10,18,34,0.62)",
  "border:1px solid rgba(255,255,255,0.16)",
  "border-radius:3px",
  "color:#FFFFFF",
  "font-family:'Microsoft YaHei UI','Microsoft YaHei','PingFang SC',sans-serif",
  "font-size:11px",
  "font-weight:600",
  "line-height:1.35",
  "white-space:pre",
  "text-align:center",
  "text-shadow:0 1px 2px rgba(0,0,0,0.55)",
  "will-change:transform",
  "pointer-events:none",
].join(";");

const LABEL_ACTIVE_STYLE =
  "background:rgba(6,20,40,0.88);border-color:#38BDF8;box-shadow:0 0 0 1px rgba(56,189,248,0.45)";

function setOverlayLabel(entity, text, active) {
  const layer = labelLayerRef.value;
  if (!layer) return;
  let rec = labelEls.get(entity.id);
  if (!rec) {
    const el = document.createElement("div");
    el.className = "node-label";
    el.style.cssText = LABEL_BASE_STYLE;
    layer.appendChild(el);
    rec = { el, entity, w: 0, h: 0 };
    labelEls.set(entity.id, rec);
  }
  if (!text) {
    rec.el.style.display = "none";
    return;
  }
  rec.el.style.display = "";
  if (rec.el.textContent !== text) rec.el.textContent = text;
  rec.el.style.cssText = active ? LABEL_BASE_STYLE + ";" + LABEL_ACTIVE_STYLE : LABEL_BASE_STYLE;
  rec.w = rec.el.offsetWidth;
  rec.h = rec.el.offsetHeight;
}

/* 标签太多会互相压盖，这里做简单的矩形避让：
   每若干帧按顺序贪心放置，遇到重叠就暂时隐藏，缩放后自动恢复 */
let labelFrame = 0;
const labelVisible = new Set();

function updateLabelPositions() {
  if (!viewer || !labelLayerRef.value) return;
  const scene = viewer.scene;
  const toWindow =
    Cesium.SceneTransforms.worldToWindowCoordinates ||
    Cesium.SceneTransforms.wgs84ToWindowCoordinates;
  const now = viewer.clock.currentTime;
  const pts = [];

  labelEls.forEach((rec, id) => {
    const el = rec.el;
    if (!el || el.style.display === "none") return;
    const pos = rec.entity.position && rec.entity.position.getValue(now);
    if (!pos) return;
    const p = toWindow.call(Cesium.SceneTransforms, scene, pos);
    if (!p) {
      el.style.visibility = "hidden";
      return;
    }
    pts.push({ rec, id, x: p.x, y: p.y });
  });

  labelFrame++;
  if (labelFrame % 6 === 1) {
    labelVisible.clear();
    const placed = [];
    for (const it of pts) {
      const w = it.rec.w || 44;
      const h = it.rec.h || 15;
      const x1 = it.x + 9;
      const y1 = it.y - h / 2;
      const x2 = x1 + w;
      const y2 = y1 + h;
      let hit = false;
      for (let k = 0; k < placed.length; k++) {
        const r = placed[k];
        if (x1 < r.x2 && x2 > r.x1 && y1 < r.y2 && y2 > r.y1) { hit = true; break; }
      }
      if (!hit) {
        labelVisible.add(it.id);
        placed.push({ x1, y1, x2, y2 });
      }
    }
  }

  for (const it of pts) {
    const el = it.rec.el;
    if (!labelVisible.has(it.id)) {
      el.style.visibility = "hidden";
      continue;
    }
    if (el.style.visibility === "hidden") el.style.visibility = "";
    el.style.transform = `translate3d(${Math.round(it.x + 9)}px, ${Math.round(it.y - (it.rec.h || 0) / 2)}px, 0)`;
  }
}

/* rAF 驱动定位，避免依赖 Cesium 渲染事件名差异 */
function startLabelLoop() {
  const step = () => {
    try {
      updateLabelPositions();
    } catch (_e) {}
    labelRaf = requestAnimationFrame(step);
  };
  if (!labelRaf) labelRaf = requestAnimationFrame(step);
}

function stopLabelLoop() {
  if (labelRaf) cancelAnimationFrame(labelRaf);
  labelRaf = null;
}

/* ============ 核心：独立的节点与标签显隐同步机制 ============
   文字标签内容完全由开关状态独立拼接：
   A. 序号开关 -> labelCfg.showNodeIdx
   B. 名称开关 -> labelCfg.showNodeName
   C. 流量徽标 -> labelCfg.showFlowBadge 且 meta.flowText 有推演数据
   推演动画只负责改颜色和存 flowText，界面统一由本函数刷新 */
function syncNodeState() {
  if (!viewer) return;
  bridgeEntities.forEach((entity) => {
    const meta = entityMeta.get(entity);
    if (!meta) return;

    /* 1. 点的显隐 */
    if (entity.point) {
      entity.point.show = props.showAllPoints;
    }

    /* 2. 标签内容的独立解耦拼接 */
    if (entity.label) {
      const parts = [];

      /* 开关A：是否显示序号 */
      if (labelCfg.value.showNodeIdx) {
        const disp =
          meta.bridge._displayIdx != null
            ? meta.bridge._displayIdx
            : meta.bridge.display_idx != null && !Number.isNaN(Number(meta.bridge.display_idx))
              ? Number(meta.bridge.display_idx)
              : meta.node0Base + 1;
        parts.push(String(disp));
      }

      /* 开关B：是否显示名称 */
      if (labelCfg.value.showNodeName) {
        parts.push(meta.bridge.name || "");
      }

      /* 开关C：流量徽标（开关打开且当前有推演数据时才显示） */
      const showFlow = labelCfg.value.showFlowBadge && !!meta.flowText;
      if (showFlow) {
        parts.push(meta.flowText);
      }

      if (parts.length > 0) {
        /* 竖排显示：序号 / 名称 / 流量 各占一行 */
        entity.label.text = parts.join("\n");
        entity.label.show = false;
        setOverlayLabel(
          entity,
          parts.join("\n"),
          props.currentBridge && props.currentBridge.id === meta.bridge.id
        );
      } else {
        entity.label.show = false;
        setOverlayLabel(entity, "", false);
      }
    }
  });
}

watch(() => props.showNodeIdx, (v) => {
  labelCfg.value.showNodeIdx = v;
  syncNodeState();
});
watch(() => props.showAllLabels, (v) => {
  labelCfg.value.showNodeName = v;
  syncNodeState();
});
watch(() => props.showAllPoints, () => syncNodeState());
watch(() => props.currentBridge, () => syncNodeState());

function setLabelLayer(cfg) {
  if (cfg) {
    if ("showIndex" in cfg) cfg.showNodeIdx = cfg.showIndex;
    if ("showName" in cfg) cfg.showNodeName = cfg.showName;
  }
  Object.assign(labelCfg.value, cfg || {}); // showFlowBadge 经此透传
  syncNodeState();
}

function setTopologyVisible(visible) {
  topologyVisible.value = visible;
  topoEntities.forEach((e) => {
    if (e.polyline) e.polyline.show = visible;
  });
}

/* 连线粒子显隐开关（独立于连线） */
function setParticlesVisible(visible) {
  particlesVisible.value = visible;
  particleEntities.forEach((e) => {
    if (e.point) e.point.show = visible;
  });
}

/**
 * 设置路网连线（link_matrix CSV）的可见性
 * @param {boolean} visible - 是否显示路网连线
 */
function setLinkMatrixVisible(visible) {
  linkMatrixVisible.value = visible;
  // 拓扑连线与路网连线均来自 link_matrix CSV，开关统一控制
  topoEntities.forEach((e) => {
    if (e.polyline) e.polyline.show = visible;
  });
  linkEntities.forEach((e) => {
    if (e.polyline) e.polyline.show = visible;
  });
}

/**
 * 渲染路网连线（来自 link_matrix CSV 权重矩阵）
 * 使用琥珀色区别于拓扑连线（星空蓝）
 * @param {Array} edges - 边数组 [{source, target, weight}]
 * @param {Array} bridges - 桥梁数组，需含 lon/lat
 */
function renderLinkMatrix(edges, bridges) {
  // 清除旧的路网连线
  linkEntities.forEach((e) => {
    try {
      viewer.entities.remove(e);
    } catch (_err) {
      /* ignore */
    }
  });
  linkEntities.length = 0;

  if (!edges || edges.length === 0) {
    console.log("[CesiumMap] renderLinkMatrix: 无路网边数据");
    return;
  }
  if (!bridges || bridges.length === 0) {
    console.log("[CesiumMap] renderLinkMatrix: 无桥梁节点数据");
    return;
  }

  // 建立 node0Base → bridge 的映射（与 renderTopology 相同逻辑）
  // 同时用数组索引和 node_0base 两种 key 建映射，兼容不同数据源
  const nodeMap = new Map();
  bridges.forEach((b, arrayIndex) => {
    // 用 node_0base 建映射（强制转 Number 避免类型不匹配）
    if (b.node_0base != null) {
      const key = Number(b.node_0base);
      if (Number.isFinite(key)) nodeMap.set(key, b);
    }
    if (b.node0Base != null) {
      const key = Number(b.node0Base);
      if (Number.isFinite(key)) nodeMap.set(key, b);
    }
    // 用数组索引建映射（兜底，edge 的 source/target 可能是 CSV 行号）
    nodeMap.set(arrayIndex, b);
  });

  let drawn = 0;
  edges.forEach((edge) => {
    const src = nodeMap.get(Number(edge.source));
    const tgt = nodeMap.get(Number(edge.target));
    if (!src || !tgt) return;
    const sLon = src.wgs_lon ?? src.lon ?? src.x;
    const sLat = src.wgs_lat ?? src.lat ?? src.y;
    const tLon = tgt.wgs_lon ?? tgt.lon ?? tgt.x;
    const tLat = tgt.wgs_lat ?? tgt.lat ?? tgt.y;
    if (sLon == null || sLat == null || tLon == null || tLat == null) return;

    // 线宽根据权重调整（权重越大线越粗）
    const weight = edge.weight ?? 1.0;
    const lineWidth = Math.max(1.2, Math.min(3.5, 1.2 + weight * 2.5));

    const entity = viewer.entities.add({
      polyline: {
        positions: Cesium.Cartesian3.fromDegreesArrayHeights([
          Number(sLon), Number(sLat), 20,
          Number(tLon), Number(tLat), 20,
        ]),
        width: lineWidth,
        material: Cesium.Color.fromCssColorString("#0066FF").withAlpha(0.6),
        show: linkMatrixVisible.value,
      },
    });
    linkEntities.push(entity);
    drawn++;
  });

  console.log(`[CesiumMap] renderLinkMatrix: 桥梁${bridges.length}个, nodeMap keys=${nodeMap.size}, 绘制 ${drawn}/${edges.length} 条路网连线`);
}

/* ============ 上海路网明细（shanghai_edges_table.csv） ============
   后端 /api/network/edges 返回每条边的 WKT 折线（扁平 [lon,lat,...]），
   这里逐条渲染为 polyline entity，显隐只改 polyline.show，
   避免 PolylineCollection 在动态显隐时触发内部 shader 重建异常 */
async function loadRoadNetwork() {
  if (roadLoaded) {
    setRoadNetworkVisible(true);
    return;
  }
  if (roadLoading) return;
  roadLoading = true;
  try {
    const data = await api.get("/network/edges", { timeout: 60000 });
    renderRoadNetwork(data.edges || []);
    roadLoaded = true;
  } catch (e) {
    console.warn("[CesiumMap] 路网加载失败:", e.message);
  } finally {
    roadLoading = false;
  }
}

function renderRoadNetwork(edges) {
  if (!viewer) return;
  roadEntities.forEach((e) => {
    try {
      viewer.entities.remove(e);
    } catch (_e) {
      /* ignore */
    }
  });
  roadEntities = [];
  let drawn = 0;
  (edges || []).forEach((edge) => {
    const p = edge.p;
    if (!Array.isArray(p) || p.length < 4) return;
    let positions;
    try {
      positions = Cesium.Cartesian3.fromDegreesArray(p);
    } catch (_e) {
      return;
    }
    if (!positions || positions.length < 2) return;
    let color;
    try {
      color = Cesium.Color.fromCssColorString(edge.c || "#A855F7").withAlpha(0.8);
    } catch (_e) {
      color = Cesium.Color.fromCssColorString("#A855F7").withAlpha(0.8);
    }
    const entity = viewer.entities.add({
      polyline: {
        positions,
        width: ROAD_LEVEL_WIDTH[edge.lv] || 0.7,
        material: color,
        clampToGround: false,
        show: roadNetworkVisible.value,
      },
    });
    roadEntities.push(entity);
    drawn++;
  });
  console.log(`[CesiumMap] 路网渲染完成：${drawn}/${edges.length} 条`);
}

function setRoadNetworkVisible(visible) {
  roadNetworkVisible.value = visible;
  roadEntities.forEach((e) => {
    if (e.polyline) e.polyline.show = visible;
  });
  if (visible && !roadLoaded) loadRoadNetwork();
}

/* 桥隧实体线段（shanghaidata_x.xlsx 的 x_1,y_1 → x_2,y_2），琥珀色与路网区分 */
const bridgeLineVisible = ref(true);
let bridgeLineEntities = [];
let bridgeLineLoaded = false;
let bridgeLineLoading = false;
/* entity → { node, name, group }，供点击/悬停时定位对应桥隧 */
const bridgeLineMeta = new Map();
/* 洋红色桥体线：不显示端点圆点，仅一条线；悬停加粗提亮 */
const BRIDGE_LINE_WIDTH = 6;
const BRIDGE_LINE_HOVER_WIDTH = 10;
const BRIDGE_LINE_COLOR = Cesium.Color.fromCssColorString("#FF00FF").withAlpha(0.95);
const BRIDGE_LINE_HOVER_COLOR = Cesium.Color.fromCssColorString("#FF66FF").withAlpha(1);
let hoveredGroup = null;

/* 悬停态切换：只改变线本身的宽度与颜色 */
function applyLineHover(group, on) {
  if (!group || !group.poly || !group.poly.polyline) return;
  group.poly.polyline.width = on ? BRIDGE_LINE_HOVER_WIDTH : BRIDGE_LINE_WIDTH;
  group.poly.polyline.material = on ? BRIDGE_LINE_HOVER_COLOR : BRIDGE_LINE_COLOR;
}

async function loadBridgeLines() {
  if (bridgeLineLoaded || bridgeLineLoading) return;
  bridgeLineLoading = true;
  try {
    const data = await api.get("/network/bridge-lines", { timeout: 120000 });
    renderBridgeLines(data.lines || []);
    bridgeLineLoaded = true;
  } catch (e) {
    console.warn("[CesiumMap] 桥隧实体线段加载失败:", e.message);
  } finally {
    bridgeLineLoading = false;
  }
}

function renderBridgeLines(lines) {
  if (!viewer) return;
  bridgeLineEntities.forEach((e) => {
    try {
      viewer.entities.remove(e);
    } catch (_e) {
      /* ignore */
    }
  });
  bridgeLineEntities = [];
  bridgeLineMeta.clear();
  hoveredGroup = null;
  let drawn = 0;
  (lines || []).forEach((line) => {
    const p = line.p;
    if (!Array.isArray(p) || p.length < 4) return;
    const [lon1, lat1, lon2, lat2] = p;
    if (![lon1, lat1, lon2, lat2].every(Number.isFinite)) return;

    const positions = Cesium.Cartesian3.fromDegreesArray([lon1, lat1, lon2, lat2]);
    const poly = viewer.entities.add({
      polyline: {
        positions,
        width: BRIDGE_LINE_WIDTH,
        material: BRIDGE_LINE_COLOR,
        clampToGround: false,
        show: bridgeLineVisible.value,
      },
    });
    /* 不画端点圆点：只要一条干净的洋红线段 */
    const group = { poly };
    bridgeLineEntities.push(poly);
    const meta = { node: line.n, name: line.name || "", group };
    bridgeLineMeta.set(poly, meta);
    drawn++;
  });
  console.log(`[CesiumMap] 桥隧实体线段渲染完成：${drawn}/${lines.length} 条`);
}

function setBridgeLineVisible(visible) {
  bridgeLineVisible.value = visible;
  bridgeLineEntities.forEach((e) => {
    if (e.polyline) e.polyline.show = visible;
  });
  if (visible && !bridgeLineLoaded) loadBridgeLines();
}

/* 线段元数据 → 对应的桥梁对象：优先按 node 号，其次按名称兜底 */
function findBridgeByLine(meta) {
  const arr = props.bridges || [];
  if (!arr.length) return null;
  const node = Number(meta.node);
  if (Number.isFinite(node)) {
    const hit = arr.find((b) => {
      const n = b.node_0base ?? b.node0Base;
      if (n != null && Number(n) === node) return true;
      const disp = b.display_idx ?? b._displayIdx;
      if (disp != null && Number(disp) === node + 1) return true;
      return false;
    });
    if (hit) return hit;
  }
  if (meta.name) return arr.find((b) => b.name === meta.name) || null;
  return null;
}

/* ============ 推演结果可视化：节点着色 + 流量连线动画 ============ */
function updateInferenceVisualization({ stepData, nodeIds, stepIndex, totalSteps }) {
  if (!viewer) return;
  const step = stepData;
  const nodes = step.nodes || [];
  // 关键：严格按数组下标对齐 (Node_0 -> 下标0, Node_1 -> 下标1, ...)
  const nodeMap = new Map(nodes.map((n) => {
    const key = String(n.node_id).replace("Node_", "");
    return [parseInt(key, 10), n];
  }));

  gnnEdgeEntities.forEach((e) => viewer.entities.remove(e));
  gnnEdgeEntities = [];

  let redN = 0, orangeN = 0, greenN = 0;

  // bridgeEntities 的 push 顺序 === props.bridges 遍历顺序，所以直接按数组下标对应
  bridgeEntities.forEach((entity, arrayIdx) => {
    const meta = entityMeta.get(entity);
    const nodeObj = nodeMap.get(arrayIdx);
    if (!nodeObj) {
      entity.point.color = COLOR_CYAN;
      entity.point.pixelSize = 9;
      if (meta) meta.flowText = "";
      return;
    }
    const flow = parseFloat(nodeObj.flow_pred);
    let color;
    // 严格对齐 link_shanghai HTML renderStep 分级
    const lvl = nodeObj.congestion_level || (flow >= 1200 ? "RED" : (flow >= 600 ? "YELLOW" : "GREEN"));
    if (lvl === "RED") { color = COLOR_RED; redN++; }
    else if (lvl === "YELLOW") { color = COLOR_YELLOW; orangeN++; }  // 用 HTML 的亮琥珀黄
    else { color = COLOR_GREEN; greenN++; }
    /* 不透明色：让节点写入深度，遮挡半透明连线，保证节点显示在连线之上 */
    entity.point.color = color;
    entity.point.pixelSize = 9;
    entity.point.outlineColor = Cesium.Color.WHITE;
    entity.point.outlineWidth = 0;
    /* 字体颜色跟随节点拥堵状态：红/黄/绿 */
    if (meta) {
      meta.flowText = `${flow.toFixed(0)} 辆/h`;
      meta.labelColor = color;
    }
  });

  /* 界面刷新统一交给同步机制 */
  syncNodeState();

  console.log(`[Inference Step ${stepIndex + 1}/${totalSteps}] R=${redN} O=${orangeN} G=${greenN} Flow-links=${gnnEdgeEntities.length}`);
}

/* ============ 重置视图状态到默认 ============ */
function resetVisualization() {
  if (!viewer) return;
  gnnEdgeEntities.forEach((e) => viewer.entities.remove(e));
  gnnEdgeEntities = [];

  // 清除路网连线
  linkEntities.forEach((e) => {
    try {
      viewer.entities.remove(e);
    } catch (_err) {
      /* ignore */
    }
  });
  linkEntities.length = 0;

  bridgeEntities.forEach((entity) => {
    const meta = entityMeta.get(entity);
    if (meta) {
      meta.flowText = ""; // 清除流量文字
      meta.labelColor = null; // 字体颜色恢复默认天蓝
    }
    entity.point.color = COLOR_CYAN;
    entity.point.pixelSize = 9;
  });

  /* 界面刷新统一交给同步机制 */
  syncNodeState();
}
/* 新增：上海桥隧蔓延模型专用高亮与重置 */
function highlightSpreadNode(nodeId) {
  if (nodeId == null || !viewer) return;
  const targetNode0 = Number(nodeId);

  for (let i = 0; i < bridgeEntities.length; i++) {
    const entity = bridgeEntities[i];
    const meta = entityMeta.get(entity);
    const node0 = meta ? meta.node0Base : Number(entity.id.split("-")[2]);

    if (node0 === targetNode0) {
      if (entity.point) {
        entity.point.color = COLOR_RED;
        entity.point.pixelSize = 9;
      }
      break;
    }
  }
}

function resetSpreadVisualization() {
  if (!viewer) return;
  bridgeEntities.forEach((entity) => {
    if (entity.point) {
      entity.point.color = COLOR_CYAN;
      entity.point.pixelSize = 9;
    }
  });
}

/* 矢量底图：海面底色 + 上海市陆域边界纯色填充（不做河网 / 注记分层，干净利落） */
let vectorBase = null;       // { root }
let vectorBaseLoading = false;
let vectorBaseLoaded = false;
const VECTOR_SOLID_STYLE = {
  sea: "#0b2547",                        // 海面 / 球体底色：深夜藏蓝（参考图的 #0b2547）
  landFill: "rgba(24, 68, 118, 0.97)",   // 上海市陆域边界：比海面略亮的深蓝，界限清晰但不抢戏
  landLine: "rgba(125, 211, 252, 0.5)",  // 边界细描边：浅蓝微光，勾出上海市轮廓
};

function toCartoFlat(ring, height) {
  const arr = [];
  for (let i = 0; i < ring.length; i++) {
    arr.push(ring[i][0], ring[i][1], height);
  }
  return Cesium.Cartesian3.fromDegreesArrayHeights(arr);
}

function buildVectorBaseLayers(data) {
  if (!viewer || viewer.isDestroyed()) return;
  if (vectorBase) {
    try { viewer.scene.primitives.remove(vectorBase.root); } catch (_e) {}
  }
  const root = new Cesium.PrimitiveCollection();
  const C = (s) => Cesium.Color.fromCssColorString(s);
  const rings = data.rings || [];
  if (rings.length) {
    const polygons = rings.map((ring) => new Cesium.PolygonGeometry({
      polygonHierarchy: new Cesium.PolygonHierarchy(toCartoFlat(ring, 5)),
      height: 5,
      vertexFormat: Cesium.PerInstanceColorAppearance.VERTEX_FORMAT,
    }));
    const outlines = rings.map((ring) => new Cesium.PolygonOutlineGeometry({
      polygonHierarchy: new Cesium.PolygonHierarchy(toCartoFlat(ring, 5.3)),
      height: 5.3,
    }));
    root.add(new Cesium.Primitive({
      geometryInstances: polygons.map((g) => new Cesium.GeometryInstance({
        geometry: g,
        attributes: { color: Cesium.ColorGeometryInstanceAttribute.fromColor(C(VECTOR_SOLID_STYLE.landFill)) },
      })),
      appearance: new Cesium.PerInstanceColorAppearance({ flat: true, renderState: { depthTest: { enabled: true } } }),
      asynchronous: false,
    }));
    root.add(new Cesium.Primitive({
      geometryInstances: outlines.map((g) => new Cesium.GeometryInstance({
        geometry: g,
        attributes: { color: Cesium.ColorGeometryInstanceAttribute.fromColor(C(VECTOR_SOLID_STYLE.landLine)) },
      })),
      appearance: new Cesium.PerInstanceColorAppearance({
        flat: true, closed: true, renderState: { depthTest: { enabled: true } },
      }),
      asynchronous: false,
    }));
  }
  viewer.scene.primitives.add(root);
  vectorBase = { root };
  vectorBase.root.show = props.mapMode === "dark";
}

async function loadVectorBase() {
  if (vectorBaseLoaded || vectorBaseLoading) return;
  vectorBaseLoading = true;
  try {
    const resp = await fetch("/geo/shanghai_solid.json");
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    buildVectorBaseLayers(data);
    vectorBaseLoaded = true;
  } catch (e) {
    console.warn("[矢量底图] 上海市边界纯色块加载失败，退回纯色深蓝底:", e);
  } finally {
    vectorBaseLoading = false;
  }
}

function updateMapMode(mode) {
  if (!viewer) return;
  const layers = viewer.imageryLayers;
  layers.removeAll();
  const isDark = mode === "dark";
  /* 矢量模式：海面深蓝底 + 上海市陆域边界纯色块 */
  viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString(isDark ? VECTOR_SOLID_STYLE.sea : "#1a2637");
  viewer.scene.backgroundColor = Cesium.Color.fromCssColorString(isDark ? VECTOR_SOLID_STYLE.sea : "#060b14");
  viewer.scene.skyAtmosphere.show = !isDark;
  viewer.scene.globe.showGroundAtmosphere = !isDark;
  if (vectorBase) vectorBase.root.show = isDark;
  switch (mode) {
    case "satellite":
      layers.addImageryProvider(
        new Cesium.UrlTemplateImageryProvider({
          url: "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          credit: new Cesium.Credit("Esri, Maxar, Earthstar Geographics"),
        })
      );
      break;
    case "street":
      layers.addImageryProvider(
        new Cesium.OpenStreetMapImageryProvider({
          url: "https://tile.openstreetmap.org/",
        })
      );
      break;
    case "dark":
      break;
    case "light":
      layers.addImageryProvider(
        new Cesium.UrlTemplateImageryProvider({
          url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
          credit: new Cesium.Credit("Esri"),
        })
      );
      break;

    case "voyager":
      layers.addImageryProvider(
        new Cesium.UrlTemplateImageryProvider({
          url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
          credit: new Cesium.Credit("Esri"),
        })
      );
      break;

    default:
      layers.addImageryProvider(
        new Cesium.UrlTemplateImageryProvider({
          url: "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          credit: new Cesium.Credit("Esri, Maxar, Earthstar Geographics"),
        })
      );
  }
}

onMounted(() => {
  viewer = new Cesium.Viewer(mapRef.value, {
    baseLayer: false,
    terrainProvider: new Cesium.EllipsoidTerrainProvider(),
    timeline: false,
    animation: false,
    geocoder: false,
    homeButton: false,
    baseLayerPicker: false,
    sceneModePicker: false,
    navigationHelpButton: false,
    fullscreenButton: false,
    infoBox: false,
    selectionIndicator: false,
  });
  // 新增这一行,按设备像素比渲染
  viewer.resolutionScale = Math.min(window.devicePixelRatio || 1, 2);
  /* 关键：让 Cesium 时钟持续前进，CallbackProperty 粒子才能不停来回游动 */
  viewer.clock.shouldAnimate = true;
  viewer.clock.multiplier = 1;
  updateMapMode(props.mapMode);
  loadVectorBase();
  viewer.camera.setView({
    destination: Cesium.Cartesian3.fromDegrees(121.4737, 31.2304, 25000),
    orientation: {
      heading: Cesium.Math.toRadians(0),
      pitch: Cesium.Math.toRadians(-70),
      roll: 0.0,
    },
  });
  viewer.scene.globe.enableLighting = false;
  viewer.scene.skyAtmosphere.show = props.mapMode !== "dark";
  viewer.scene.globe.depthTestAgainstTerrain = false;

  /* 相机操作映射：左键拖动地图（平移），中键旋转视角，右键/滚轮缩放 */
  const camCtl = viewer.scene.screenSpaceCameraController;
  camCtl.rotateEventTypes = Cesium.CameraEventType.LEFT_DRAG;
  camCtl.tiltEventTypes = Cesium.CameraEventType.MIDDLE_DRAG;
  camCtl.zoomEventTypes = [
    Cesium.CameraEventType.RIGHT_DRAG,
    Cesium.CameraEventType.WHEEL,
    Cesium.CameraEventType.PINCH,
  ];
  camCtl.enableRotate = true;
  camCtl.enableTilt = true;
  camCtl.enableZoom = true;
  camCtl.enableLook = false;
  /* 缩放不设人为层级限制：可一直拉远到看清完整地球，也可一直拉近 */
  camCtl.minimumZoomDistance = 1;
  camCtl.maximumZoomDistance = Number.POSITIVE_INFINITY;

  handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
  /* 记录左键按下位置：拖动地图时不要误判成“点击节点” */
  let leftDownPosition = null;
  handler.setInputAction((movement) => {
    leftDownPosition = movement.position;
  }, Cesium.ScreenSpaceEventType.LEFT_DOWN);

  handler.setInputAction((movement) => {
    /* 拖动幅度超过 5px 视为拖拽地图，不触发节点选中/聚焦 */
    if (leftDownPosition) {
      const dx = movement.position.x - leftDownPosition.x;
      const dy = movement.position.y - leftDownPosition.y;
      if (Math.sqrt(dx * dx + dy * dy) > 5) return;
    }
    const picked = viewer.scene.pick(movement.position);
    if (picked && picked.id) {
      const ent = picked.id;

      /* ① 点到桥隧实体线段 → 聚焦到对应桥隧 */
      const lineMeta = bridgeLineMeta.get(ent);
      if (lineMeta) {
        const bridge = findBridgeByLine(lineMeta);
        if (bridge) {
          const ll = nodeLonLat(bridge);
          if (ll) { spawnClickRipple(ll.lon, ll.lat); setSelectionHalo(ll.lon, ll.lat); }
          const idx = props.bridges.findIndex((b) => b.id === bridge.id);
          emit("bridge-click-with-index", {
            bridge,
            arrayIndex: idx >= 0 ? idx : 0,
            node0Base: idx >= 0 ? idx : -1,
            entity: ent,
          });
        }
        return;
      }

      if (ent && typeof ent === "object" && ent.id && String(ent.id).startsWith("bridge-")) {
        const meta = entityMeta.get(ent);
        if (meta) {
          const ll = nodeLonLat(meta.bridge);
          if (ll) { spawnClickRipple(ll.lon, ll.lat); setSelectionHalo(ll.lon, ll.lat); }
          emit("bridge-click-with-index", {
            bridge: meta.bridge,
            arrayIndex: meta.arrayIndex,
            node0Base: meta.node0Base,
            entity: ent,
          });
          return;
        }
        const idStr = String(ent.id);
        const parts = idStr.split("-");
        const bid = parseInt(parts[1], 10);
        const bridge = props.bridges.find((b) => String(b.id) === String(bid));
        if (bridge) {
          const ll = nodeLonLat(bridge);
          if (ll) { spawnClickRipple(ll.lon, ll.lat); setSelectionHalo(ll.lon, ll.lat); }
          const idx = props.bridges.findIndex((b) => b.id === bridge.id);
          emit("bridge-click-with-index", {
            bridge,
            arrayIndex: idx >= 0 ? idx : 0,
            node0Base: idx >= 0 ? idx : -1,
            entity: ent,
          });
        }
        return;
      }
    }
  }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

  /* 悬停：桥隧实体线段膨胀变粗提亮，移开恢复；节点同样显示手型 */
  handler.setInputAction((movement) => {
    let lineEnt = null;
    let nodeHit = false;
    try {
      const picked = viewer.scene.pick(movement.endPosition);
      const id = picked && picked.id;
      if (id && bridgeLineMeta.has(id)) lineEnt = id;
      else if (id && entityMeta.has(id)) nodeHit = true;
    } catch (_e) {
      /* ignore */
    }

    const g = lineEnt ? bridgeLineMeta.get(lineEnt)?.group : null;
    if (hoveredGroup && hoveredGroup !== g) applyLineHover(hoveredGroup, false);
    if (g && g !== hoveredGroup) applyLineHover(g, true);
    hoveredGroup = g;

    viewer.scene.canvas.style.cursor = lineEnt || nodeHit ? "pointer" : "";
  }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);

  /* 标签覆盖层：每帧同步屏幕坐标 */
  /* 标签覆盖层：rAF 循环同步屏幕坐标 */
  startLabelLoop();

  renderBridges();

  /* 桥隧实体线段（xlsx 首尾坐标），默认开启，异步加载不阻塞地图 */
  loadBridgeLines();
});

onBeforeUnmount(() => {
  try {
    stopLabelLoop();
    labelEls.forEach((rec) => rec.el.remove());
    labelEls.clear();
    if (handler) handler.destroy();
    if (viewer && !viewer.isDestroyed()) viewer.destroy();
  } catch (_e) {}
});

/* ============ 节点点击动效：扩散涟漪 + 选中持续脉冲光环（对齐 Spatial Obsidian 设计稿） ============ */
let selectionHalo = null;

function nodeLonLat(bridge) {
  let lon = Number(bridge.wgs_lon || bridge.lon);
  let lat = Number(bridge.wgs_lat || bridge.lat);
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
  if (Math.abs(lon) <= 90 && Math.abs(lat) > 90 && Math.abs(lat) <= 180) {
    [lon, lat] = [lat, lon];
  }
  return { lon, lat };
}

/* 点击瞬间：3 圈由小到大、渐隐消失的青色涟漪 */
function spawnClickRipple(lon, lat) {
  if (!viewer || viewer.isDestroyed()) return;
  const center = Cesium.Cartesian3.fromDegrees(lon, lat, 14);
  for (let i = 0; i < 3; i++) {
    const delay = i * 0.18;
    const t0 = Cesium.JulianDate.clone(viewer.clock.currentTime);
    const ent = viewer.entities.add({
      position: center,
      point: {
        pixelSize: new Cesium.CallbackProperty(() => {
          const t = Cesium.JulianDate.secondsDifference(t0, viewer.clock.currentTime) - delay;
          return Math.max(10, 12 + t * 95);
        }, false),
        color: new Cesium.CallbackProperty(() => {
          const t = Cesium.JulianDate.secondsDifference(t0, viewer.clock.currentTime) - delay;
          return Cesium.Color.fromCssColorString("#7DD3FC").withAlpha(Math.max(0, 0.8 - t * 0.68));
        }, false),
        outlineWidth: 0,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    });
    setTimeout(() => {
      if (viewer && !viewer.isDestroyed()) viewer.entities.remove(ent);
    }, (1.25 + delay) * 1000);
  }
}

/* 选中节点：持续呼吸的脉冲光环（sin 周期 ~1.5s） */
function setSelectionHalo(lon, lat) {
  if (!viewer || viewer.isDestroyed()) return;
  const pos = Cesium.Cartesian3.fromDegrees(lon, lat, 13);
  if (!selectionHalo) {
    selectionHalo = viewer.entities.add({
      position: pos,
      point: {
        pixelSize: new Cesium.CallbackProperty(() => {
          const p = (Math.sin(viewer.clock.currentTime.secondsOfDay * 4.2) + 1) / 2;
          return 20 + 16 * p;
        }, false),
        color: new Cesium.CallbackProperty(() => {
          const p = (Math.sin(viewer.clock.currentTime.secondsOfDay * 4.2) + 1) / 2;
          return Cesium.Color.fromCssColorString("#38BDF8").withAlpha(0.4 * (1 - p) + 0.06);
        }, false),
        outlineWidth: 0,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    });
  } else {
    selectionHalo.position = pos;
  }
}

function flyToBridge(bridge, height = 1200) {
  if (!viewer || !bridge) return;
  let lon = Number(bridge.wgs_lon || bridge.lon);
  let lat = Number(bridge.wgs_lat || bridge.lat);
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;
  if (Math.abs(lon) <= 90 && Math.abs(lat) > 90 && Math.abs(lat) <= 180) {
    [lon, lat] = [lat, lon];
  }
  const position = Cesium.Cartesian3.fromDegrees(lon, lat, 20);
  if (markerEntity) viewer.entities.remove(markerEntity);
  markerEntity = viewer.entities.add({
    name: "当前选中",
    position,
    point: {
      pixelSize: 16,
      color: Cesium.Color.YELLOW.withAlpha(0.95),
      outlineWidth: 0,
      heightReference: Cesium.HeightReference.NONE,
      show: true,
    },
  });
  syncNodeState();
  /* 清掉可能存在的 lookAt 参考系，避免聚焦后左键拖动变成绕节点旋转 */
  viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY);
  viewer.camera.flyTo({
    destination: Cesium.Cartesian3.fromDegrees(lon, lat, height),
  });
}

/* =================== 兼容两种推演数据格式 ===================
   格式 A (旧 GnnDeduction): { nodes: { "QJ0001": 0~100 负载率, ... } }
   格式 B (新 inference.py): { nodes: [ {node_id:"Node_0", flow_pred:number} ] }
============================================================= */
function updateGnnVisualization(stepDataRawOrWrapperObj) {
  if (!viewer) return;
  const stepData = stepDataRawOrWrapperObj?.stepData ?? stepDataRawOrWrapperObj;
  const stepIndex = stepDataRawOrWrapperObj?.stepIndex ?? 0;
  const totalSteps = stepDataRawOrWrapperObj?.totalSteps ?? 1;

  if (Array.isArray(stepData.nodes)) {
    return updateInferenceVisualization({ stepData, stepIndex, totalSteps });
  }
  const nodesObj = stepData.nodes || {};
  gnnEdgeEntities.forEach((e) => viewer.entities.remove(e));
  gnnEdgeEntities = [];
  let redN = 0, orangeN = 0, greenN = 0;
  bridgeEntities.forEach((entity, arrayIdx) => {
    const meta = entityMeta.get(entity);
    const bridge = props.bridges[arrayIdx];
    let load = null;
    if (bridge && nodesObj[bridge.code] !== undefined) load = parseFloat(nodesObj[bridge.code]);
    else if (bridge && nodesObj[bridge.id] !== undefined) load = parseFloat(nodesObj[bridge.id]);
    if (load === null || !Number.isFinite(load)) {
      entity.point.color = COLOR_CYAN;
      entity.point.pixelSize = 9;
      if (meta) {
        meta.flowText = "";
        meta.labelColor = null;
      }
      return;
    }
    let color;
    if (load >= 60) { color = COLOR_RED; redN++; }
    else if (load >= 30) { color = COLOR_ORANGE; orangeN++; }
    else { color = COLOR_GREEN; greenN++; }
    /* 不透明色：让节点写入深度，遮挡半透明连线 */
    entity.point.color = color;
    entity.point.pixelSize = 9;
    /* 只存流量数据，界面由 syncNodeState 统一刷新 */
    if (meta) {
      meta.flowText = `${load.toFixed(1)} %`;
      meta.labelColor = color;
    }
  });
  syncNodeState();
  console.log(`[GNN 旧模式] R=${redN} O=${orangeN} G=${greenN}`);
}



/* 悬浮缩放工具栏调用 */
function zoomIn() {
  if (!viewer) return;
  viewer.camera.zoomIn(viewer.camera.positionCartographic.height * 0.3);
}
function zoomOut() {
  if (!viewer) return;
  viewer.camera.zoomOut(viewer.camera.positionCartographic.height * 0.3);
}
function resetView() {
  if (!viewer) return;
  viewer.camera.flyTo({
    destination: Cesium.Cartesian3.fromDegrees(121.4737, 31.2304, 25000),
    orientation: {
      heading: Cesium.Math.toRadians(0),
      pitch: Cesium.Math.toRadians(-70),
      roll: 0.0,
    },
    duration: 1.2,
  });
}

defineExpose({
  highlightSpreadNode,
  setSelectionHalo: (bridge) => {
    const ll = bridge ? nodeLonLat(bridge) : null;
    if (ll) setSelectionHalo(ll.lon, ll.lat);
  },
  resetSpreadVisualization,
  flyToBridge,
  zoomIn,
  zoomOut,
  resetView,
  updateGnnVisualization,
  updateInferenceVisualization,
  renderTopology,
  setTopologyVisible,
  setParticlesVisible,
  renderLinkMatrix,
  setLinkMatrixVisible,
  loadRoadNetwork,
  renderRoadNetwork,
  setRoadNetworkVisible,
  loadBridgeLines,
  renderBridgeLines,
  setBridgeLineVisible,
  resetVisualization,
  setLabelLayer,
  viewer,
});

watch(
  () => props.bridges,
  () => renderBridges(),
  { deep: true }
);
watch(() => props.showAllPoints, (val) => bridgeEntities.forEach((e) => (e.point.show = val)));
watch(() => props.mapMode, (val) => updateMapMode(val));
watch(() => props.showTopology, (val) => setTopologyVisible(val));
// props 仅作为初始值来源；运行中由各模块独立开关（setLinkMatrixVisible）控制显隐，
// props 变化只做一次性同步，不反向影响各模块自身开关状态
watch(() => props.showLinkMatrix, (val) => setLinkMatrixVisible(val));
watch(
  () => props.currentBridge,
  async (bridge) => {
    if (!viewer || !bridge) return;
    flyToBridge(bridge, 1500);
  }
);
/* v34: 节点模型加载 —— 兼容两种地址：
   · .json → 3D Tiles（旧逻辑保留）
   · .glb  → 节点独立模型（tiles/nodes/bridges_db|tunnels_db），顶点为场景 ENU 坐标（与 tiles/tileset.json 的
             root.transform 同一原点 LON0/LAT0），需要 ENU→ECEF 矩阵再绕 Z 轴 −90°，与三维场景的加载方式一致 */
function clearNodeModel() {
  if (bridgeModel) {
    try { viewer.scene.primitives.remove(bridgeModel); } catch (_e) {}
    bridgeModel = null;
  }
  if (tileset) {
    try { viewer.scene.primitives.remove(tileset); } catch (_e) {}
    tileset = null;
  }
}
function nodeModelMatrix() {
  const origin = Cesium.Cartesian3.fromDegrees(121.4737, 31.2304, 0);
  const enu = Cesium.Transforms.eastNorthUpToFixedFrame(origin);
  const rot = Cesium.Matrix4.fromRotationTranslation(Cesium.Matrix3.fromRotationZ(-Cesium.Math.PI_OVER_TWO));
  return Cesium.Matrix4.multiply(enu, rot, new Cesium.Matrix4());
}
watch(
  () => props.modelUrl,
  async (url) => {
    if (!viewer) return;
    clearNodeModel();
    if (!url) return;
    const u = String(url);
    if (/\.json(\?|$)/i.test(u)) {
      try {
        const ts = await Cesium.Cesium3DTileset.fromUrl(u);
        if (!viewer) { ts.destroy(); return; }
        tileset = ts;
        viewer.scene.primitives.add(ts);
        viewer.zoomTo(ts);
      } catch (e) {
        console.warn("[CesiumMap] tileset 加载失败", u, e && e.message);
      }
      return;
    }
    try {
      // 注意：fromGltfAsync 不支持与 modelMatrix 选项同传（会触发内部 boundingSphere 报错），
      // 与三维场景 loadNodeOverlay 一致：先加载，再设置模型矩阵
      const model = await Cesium.Model.fromGltfAsync({ url: u, shadows: Cesium.ShadowMode.ENABLED });
      if (!viewer) { model.destroy(); return; }
      bridgeModel = model;
      viewer.scene.primitives.add(model);
      model.modelMatrix = nodeModelMatrix();
      // 相机飞到桥上方：优先用模型包围球半径估算高度（Cesium 1.140 在未渲染前读 boundingSphere 会抛错，包一层兜底）
      let radius = 0;
      try {
        const bs = model.boundingSphere;
        radius = bs && bs.radius ? bs.radius : 0;
      } catch (_e) {
        radius = 0;
      }
      const b = props.currentBridge;
      if (b) {
        const lon = Number(b.wgs_lon || b.lon);
        const lat = Number(b.wgs_lat || b.lat);
        if (Number.isFinite(lon) && Number.isFinite(lat)) {
          const h = radius > 0 ? Math.min(1600, Math.max(160, radius * 5)) : 180;
          viewer.camera.flyTo({ destination: Cesium.Cartesian3.fromDegrees(lon, lat, h), duration: 1.2 });
        }
      }
    } catch (e) {
      console.warn("[CesiumMap] 节点模型加载失败", u, e && e.message);
    }
  }
);
</script>

<style scoped>
.map-wrap {
  position: relative;
  width: 100%;
  height: 100%;
}
.map {
  width: 100%;
  height: 100%;
}

/* Cesium 版权署名避开左侧控制面板，不遮挡、不隐藏 */
.map :deep(.cesium-viewer-bottom) {
  left: calc(var(--dock-w, 320px) + 14px) !important;
}

/* ===== 节点标签覆盖层容器（标签本体样式在 JS 中内联设置） ===== */
.node-label-layer {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  z-index: 5;
}
</style>

