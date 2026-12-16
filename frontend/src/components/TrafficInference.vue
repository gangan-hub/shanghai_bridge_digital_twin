<template>
  <div class="traffic-inference">
    <!-- =====================================================
         面板 1: 流量预测模块（平铺直接显示 · 空间曜石子区块）
         ===================================================== -->
    <div class="glass-panel flat-panel pred-engine-panel">
      <div class="subbox">
        <div class="subbox-head">
          <div class="subbox-title">
            <span class="accent-bar"></span>
            流量预测模块
          </div>
          <span class="micro-badge">V-STGRN</span>
        </div>
        <h2 class="gradient-title">交通流实时预测系统</h2>

        <!-- 精密微芯片开关组：流量徽标 / 全量底图 / 路网连线 -->
        <div class="micro-chip-grid">
          <div
            class="micro-chip"
            :class="{ active: localShowFlowBadge }"
            @click="toggleFlowBadge(!localShowFlowBadge)"
          >
            <i class="chip-led"></i><span>流量徽标 (推演后)</span>
          </div>
          <div class="micro-chip disabled" :class="{ active: localShowHighway }" title="Cesium 底图常开">
            <i class="chip-led"></i><span>全量底图 (Cesium)</span>
          </div>
          <div
            class="micro-chip span-2"
            :class="{ active: localShowLinkMatrix }"
            @click="toggleLinkMatrix(!localShowLinkMatrix)"
          >
            <i class="chip-led"></i><span>显示路网连线 (link_matrix)</span>
          </div>
        </div>

        <!-- 拓扑规模仪表条 -->
        <div class="topo-stats-bar" v-if="topologyStats">
          <span class="topo-stat">网络节点 <b>{{ topologyStats.num_nodes }}</b></span>
          <span class="topo-stat">路网连线 <b>{{ topologyStats.num_links }}</b></span>
        </div>

        <!-- 时间选择 -->
        <div class="field-label">选择推演时间</div>
        <div class="time-row">
          <el-select v-model="params.weekday" class="glass-select" placeholder="星期">
            <el-option v-for="w in weekdays" :key="w.value" :label="w.labelFull" :value="w.value" />
          </el-select>
          <el-select v-model="params.hourStr" class="glass-select" placeholder="时刻">
            <el-option v-for="hh in 24" :key="hh-1" :label="String(hh-1).padStart(2,'0') + ':00'" :value="String(hh-1).padStart(2,'0') + ':00'" />
          </el-select>
        </div>

        <!-- 流光主按钮 -->
        <button
          class="run-pred-btn"
          :disabled="running"
          @click="runInference"
        >
          <span v-if="running" class="spin-dot"></span>
          {{ running ? 'V-STGRN 推演计算中...' : '▶ 启动全局流量预测' }}
        </button>

        <div class="pred-timeline" v-if="inferenceResult">
          <div class="pred-time-label mono">预测推演时间: {{ stats.currentTime }}</div>
        </div>
      </div>
    </div>

    <!-- =====================================================
         面板 4: 推演结果与播放控制（有数据才显示）
         ===================================================== -->
    <div v-if="inferenceResult" class="glass-panel flat-panel result-panel">
      <div class="subbox">
        <div class="subbox-head">
          <div class="subbox-title">
            <span class="accent-bar cyan"></span>
            推演结果与播放
          </div>
          <span class="micro-badge">Step {{ stats.current.step }}/{{ stats.current.total }}</span>
        </div>

        <!-- 三列精密 KPI 统计卡片 -->
        <div class="kpi-grid">
          <div class="kpi-card red">
            <div class="kpi-num mono">{{ stats.current.red }}</div>
            <div class="kpi-label">拥堵 RED</div>
            <div class="kpi-range mono">(≥1200 辆/h)</div>
          </div>
          <div class="kpi-card yellow">
            <div class="kpi-num mono">{{ stats.current.orange }}</div>
            <div class="kpi-label">缓行 YELLOW</div>
            <div class="kpi-range mono">(≥600 辆/h)</div>
          </div>
          <div class="kpi-card green">
            <div class="kpi-num mono">{{ stats.current.green }}</div>
            <div class="kpi-label">畅通 GREEN</div>
            <div class="kpi-range mono">(&lt;600 辆/h)</div>
          </div>
        </div>

        <div class="meta-line mono">基准时刻：<b>{{ inferenceResult.map_data.base_timestamp }}</b></div>

        <!-- 播放控制栏 -->
        <div class="playback-bar">
          <button class="step-circle-btn" :disabled="stepIndex <= 0 || playing" @click="prevStep" title="上一步">
            <svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
          <button class="play-pill-btn" :class="{ playing }" @click="togglePlay">
            <svg v-if="!playing" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>
            <svg v-else viewBox="0 0 24 24"><rect x="7" y="5" width="3.4" height="14" rx="1" fill="currentColor"/><rect x="13.6" y="5" width="3.4" height="14" rx="1" fill="currentColor"/></svg>
            <span>{{ playing ? '停止播放' : '循环播放' }}</span>
          </button>
          <button class="step-circle-btn" :disabled="stepIndex >= inferenceResult.map_data.total_steps - 1 || playing" @click="nextStep" title="下一步">
            <svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
          <span class="step-caption mono">{{ stats.current.step }}/{{ stats.current.total }} 步</span>
        </div>

        <!-- 时间轴滑块 + 刻度 -->
        <div class="scrubber-wrap">
          <el-slider
            v-model="stepIndex"
            :min="0"
            :max="inferenceResult.map_data.total_steps - 1"
            :step="1"
            size="small"
            @change="onSliderChange"
          />
          <div class="scrubber-ticks mono">
            <span v-for="(t, i) in scrubberTickList" :key="i">{{ t }}</span>
          </div>
        </div>

        <button class="couture-slim-btn" @click="resetVisual">↺ 重置视觉</button>
      </div>
    </div>

    <!-- =========================================================
         节点折线图底部抽屉（替代原 el-dialog）
         点击 3D 地球上任意桥梁自动弹出
         仍用 <Teleport to="body"> 抽离侧栏，避免被左栏 transform/backdrop-filter 影响 fixed 定位
         ========================================================= -->
    <Teleport to="body">
      <transition name="drawer-slide">
        <div v-show="chartModal.visible" class="vstgrn-drawer">
          <div class="drawer-header">
            <div class="drawer-title-group">
              <span class="drawer-icon">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
              </span>
              <span class="drawer-title">V-STGRN 时空流量推演曲线</span>
              <span class="drawer-meta mono">{{ chartModal.bridgeName }}<template v-if="chartModal.bridgeCode"> ({{ chartModal.bridgeCode }})</template> · 节点 #{{ chartModal.displayIdx }} · 粒度 30min · 模型 V-STGRN</span>
            </div>
            <div class="drawer-metrics">
              <span class="chart-badge">节点编号 <b>#{{ chartModal.displayIdx }}</b></span>
              <span class="chart-badge">粒度 <b>30min</b></span>
            </div>
            <button class="drawer-close" @click="closeChart">×</button>
          </div>
          <div ref="echartsDomRef" class="echarts-container"></div>
        </div>
      </transition>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onBeforeUnmount, reactive, ref, watch } from "vue";
import { ElMessage, ElNotification } from "element-plus";
import * as echarts from "echarts";
import client from "../api/client";


/* --- 折线图底部抽屉 & ECharts 实例 --- */
const chartModal = reactive({
  visible: false,
  bridgeName: "",
  bridgeCode: "",
  displayIdx: "",
  arrayIdx: -1,
  node0Base: -1,
});
const echartsDomRef = ref(null);
let myChart = null;

function disposeChart() {
  if (myChart) { try { myChart.dispose(); } catch {} myChart = null; }
}

/* 关闭抽屉并释放图表（原 el-dialog destroy-on-close + @closed 逻辑） */
function closeChart() {
  chartModal.visible = false;
  disposeChart();
}

onBeforeUnmount(() => { stopPlay(); disposeChart(); });

/* 给 App.vue 调用：点击 Cesium 上的桥梁时触发
   新增参数 node0Base → 优先用 0 基 node_id 精确匹配 chart_data 里的 "Node_{node0Base}"（用户要求连线/节点都对齐 CSV 的 0 基）
*/
async function openBridgeChart({ bridge, arrayIndex, node0Base }) {
  if (!inferenceResult.value || !Array.isArray(inferenceResult.value.chart_data)) {
    ElMessage.warning("请先执行 V-STGRN 推演，再点击节点查看折线图");
    return;
  }
  const chartDataLen = inferenceResult.value.chart_data.length;

  /* ✅ 关键修复：优先用 node0Base 定位；如果 chart_data[i].node_id === Node_{node0Base} 就用它；否则 fallback arrayIndex */
  let useIdx = -1;
  const n0bFinite = Number.isFinite(node0Base) && node0Base >= 0;
  if (n0bFinite) {
    const idxByNodeStr = inferenceResult.value.chart_data.findIndex((d) => {
      const nid = String(d.node_id ?? d.node ?? d.index ?? "");
      return nid === `Node_${node0Base}` || nid === String(node0Base) || Number(d.node_0base ?? d.node_idx) === Number(node0Base);
    });
    if (idxByNodeStr >= 0) useIdx = idxByNodeStr;
    else if (node0Base < chartDataLen) useIdx = node0Base;
  }
  if (useIdx < 0 && Number.isFinite(arrayIndex) && arrayIndex >= 0 && arrayIndex < chartDataLen) {
    useIdx = arrayIndex;
  }

  if (useIdx < 0) {
    ElMessage.warning("该节点不在推演的 chart_data 范围内");
    return;
  }
  chartModal.visible = true;
  chartModal.bridgeName = bridge?.name || `节点 ${useIdx + 1}`;
  chartModal.bridgeCode = bridge?.code || "";
  chartModal.arrayIdx = useIdx;
  chartModal.node0Base = n0bFinite ? Number(node0Base) : -1;
  const disp =
    bridge?.display_idx != null && !Number.isNaN(Number(bridge.display_idx))
      ? Number(bridge.display_idx)
      : n0bFinite
        ? Number(node0Base) + 1
        : useIdx + 1;
  chartModal.displayIdx = String(disp);
  /* 副标题仅展示：网络拓扑节点 + 节点编号（模板中直接渲染） */

  await nextTick();
  if (!echartsDomRef.value) return;
  if (!myChart) myChart = echarts.init(echartsDomRef.value);
  else myChart.resize();
  renderBridgeChart(useIdx);
}

/* 完全对齐 link_shanghai HTML openChart() 的 ECharts option 配置 */
function renderBridgeChart(arrayIdx) {
  const dataObj = inferenceResult.value.chart_data[arrayIdx];
  if (!dataObj || !myChart) return;
  const xAxisData = dataObj.x_axis_times || [];
  const pastData = dataObj.series?.history_data || [];
  const futureData = dataObj.series?.forecast_data || [];

  let splitIndex = 0;
  for (let i = 0; i < futureData.length; i++) {
    if (futureData[i] !== null) { splitIndex = i; break; }
  }

  /* 模板风格：平滑曲线 + 青色面积渐变 + 紫色虚线预测 */
  const option = {
    backgroundColor: "transparent",
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "line", lineStyle: { color: "#334155", type: "dashed" } },
      backgroundColor: "rgba(8, 15, 29, 0.96)",
      borderColor: "rgba(56, 189, 248, 0.3)",
      textStyle: { color: "#E2E8F0" },
    },
    legend: {
      data: ["Past Data", "Forecast Data"],
      textStyle: { color: "#94A3B8", fontSize: 12 },
      right: "2%",
      top: "0%",
      icon: "roundRect",
      itemWidth: 14,
      itemHeight: 4,
    },
    grid: { left: "3%", right: "4%", bottom: "5%", top: "12%", containLabel: true },
    xAxis: {
      type: "category",
      boundaryGap: false,
      data: xAxisData,
      axisLine: { lineStyle: { color: "rgba(148,163,184,0.25)" } },
      axisLabel: { color: "#94A3B8", fontSize: 11 },
      splitLine: { show: true, lineStyle: { color: "rgba(148,163,184,0.07)" } },
    },
    yAxis: {
      type: "value",
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: "#94A3B8" },
      splitLine: { lineStyle: { color: "rgba(148,163,184,0.07)" } },
    },
    series: [
      {
        name: "Past Data",
        type: "line",
        smooth: true,
        symbol: "none",
        lineStyle: { color: "#38BDF8", width: 2.5, shadowColor: "rgba(56,189,248,0.45)", shadowBlur: 10 },
        itemStyle: { color: "#38BDF8" },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: "rgba(56,189,248,0.28)" },
            { offset: 1, color: "rgba(56,189,248,0)" },
          ]),
        },
        data: pastData,
        markLine: {
          symbol: ["none", "none"],
          label: { show: false },
          lineStyle: { color: "#64748B", type: "dashed", width: 1.5 },
          data: [{ xAxis: splitIndex }],
        },
      },
      {
        name: "Forecast Data",
        type: "line",
        smooth: true,
        symbol: "none",
        lineStyle: { color: "#C084FC", width: 2.5, type: "dashed" },
        itemStyle: { color: "#C084FC" },
        data: futureData,
      },
    ],
  };
  myChart.setOption(option, true);
}

defineExpose({ openBridgeChart });

const props = defineProps({
  mapRef: { type: Object, default: null },
});

const emit = defineEmits(["open-deduction-page", "open-chart"]);

const weekdays = [
  { value: 1, label: "周一", labelFull: "星期一" },
  { value: 2, label: "周二", labelFull: "星期二" },
  { value: 3, label: "周三", labelFull: "星期三" },
  { value: 4, label: "周四", labelFull: "星期四" },
  { value: 5, label: "周五", labelFull: "星期五" },
  { value: 6, label: "周六", labelFull: "星期六" },
  { value: 7, label: "周日", labelFull: "星期日" },
];

const params = reactive({
  weekday: 1,       // 对齐实测成功：周一 8:00
  hourStr: "08:00",
});

/* 顶部并列开关的独立状态（模块私有，互不影响） */
const localShowFlowBadge = ref(true);
const localShowHighway = ref(true);
/* 流量徽标：切换仅作用于本模块图层的徽标显示 */
function toggleFlowBadge(v) {
  localShowFlowBadge.value = v;
  const mapRef = props.mapRef;
  if (mapRef && typeof mapRef.setLabelLayer === "function") {
    mapRef.setLabelLayer({ showFlowBadge: v });
  }
}

const topologyStats = ref(null);
/* 开关状态完全由本模块独立持有（模块私有状态），
   不再与父组件或其他模块共享/联动，开/关仅影响本模块控制的图层 */
const localShowTopology = ref(true);
const localShowLinkMatrix = ref(true);
const running = ref(false);
const inferenceResult = ref(null);
const stepIndex = ref(0);
const playing = ref(false);
let playTimer = null;

const sliderMarks = computed(() => {
  if (!inferenceResult.value) return {};
  const data = inferenceResult.value.map_data.data || [];
  const N = inferenceResult.value.map_data.total_steps;
  const mk = {};
  // forecast_time 从 base+30min 开始，只有整点步（HH:00）才显示时间标记
  for (let i = 0; i < N; i++) {
    const t = data[i]?.forecast_time || "";
    const hm = t.split(" ")[1] ? t.split(" ")[1].slice(0, 5) : "";
    if (hm.endsWith(":00")) mk[i] = { label: hm };
  }
  return mk;
});

/* 滑块下方时间刻度（仅展示，数据源与 sliderMarks 相同） */
const scrubberTickList = computed(() => Object.values(sliderMarks.value).map((m) => m.label));

const stats = computed(() => {
  if (!inferenceResult.value) return { current: { step: 0, total: 0, red: 0, orange: 0, green: 0 } };
  const stepData = inferenceResult.value.map_data.data[stepIndex.value];
  let red = 0, orange = 0, green = 0;
  (stepData?.nodes || []).forEach((n) => {
    const f = parseFloat(n.flow_pred);
    if (f >= 1200) red++;
    else if (f >= 600) orange++;
    else green++;
  });
  return {
    current: {
      step: stepIndex.value + 1,
      total: inferenceResult.value.map_data.total_steps,
      red, orange, green,
      timeLabel: stepData?.forecast_time || "",
    },
    currentTime: `T+${stepIndex.value * 30} 分钟 (${stepData?.forecast_time || ""})`,
  };
});

async function loadTopology() {
  try {
    const { data } = await client.get("/gnn/topology");
    topologyStats.value = data;
    const mapRef = props.mapRef;
    if (mapRef && typeof mapRef.renderTopology === "function") {
      mapRef.renderTopology(data);
      setTimeout(() => mapRef.setTopologyVisible?.(localShowTopology.value), 100);
    }
    console.log("[Topology] 载入完成:", data.num_nodes, "节点,", data.num_links, "连线");
  } catch (e) {
    console.warn("[Topology] 加载失败:", e.message);
  }
}

/* 拓扑连线开关：仅本模块生效，不回写父组件、不联动其他模块 */
function toggleTopology(v) {
  localShowTopology.value = v;
  const mapRef = props.mapRef;
  if (mapRef) mapRef.setTopologyVisible?.(v);
}

/* 路网连线开关：仅本模块生效，不回写父组件、不联动其他模块 */
function toggleLinkMatrix(v) {
  localShowLinkMatrix.value = v;
  const mapRef = props.mapRef;
  if (mapRef) mapRef.setLinkMatrixVisible?.(v);
}

function hourFromStr() {
  if (!params.hourStr) return 8;
  return parseInt(params.hourStr.split(":")[0], 10) || 8;
}

async function runInference() {
  if (running.value) return;
  stopPlay();
  running.value = true;
  const weekLabel = weekdays.find((w) => w.value === params.weekday)?.label || "";
  const hh = hourFromStr();
  try {
    ElNotification({
      title: "AI 开始推演",
      message: `时段: ${weekLabel} ${String(hh).padStart(2, "0")}:00，模型: V-STGRN，预计用时 30-60 秒`,
      type: "info",
      duration: 6000,
      position: "bottom-right",
    });
    const t0 = Date.now();
    // 单独给这个长耗时接口设置 10 分钟超时，不受全局 2 分钟限制
    const { data } = await client.post("/gnn/inference_real", {
      weekday: params.weekday,
      hour: hh,
    }, { timeout: 600 * 1000 });
    const dt = ((Date.now() - t0) / 1000).toFixed(1);
    if (!data.map_data) {
      ElMessage.error(data.error || "推演无数据返回");
      return;
    }
    inferenceResult.value = data;
    stepIndex.value = 0;
    ElMessage.success(`推演完成！耗时 ${dt}s，共 ${data.map_data.total_steps} 个时间步`);
    applyStep(0);
  } catch (e) {
    const msg = e.response?.data?.error || e.response?.data?.message || e.message || "推演失败";
    ElMessage.error(msg);
    console.error(e);
  } finally {
    running.value = false;
  }
}

function applyStep(idx) {
  const mapRef = props.mapRef;
  if (!mapRef || !inferenceResult.value) return;
  const stepData = inferenceResult.value.map_data.data[idx];
  if (!stepData) return;
  if (typeof mapRef.updateInferenceVisualization === "function") {
    mapRef.updateInferenceVisualization({
      stepData,
      stepIndex: idx,
      totalSteps: inferenceResult.value.map_data.total_steps,
    });
  } else if (typeof mapRef.updateGnnVisualization === "function") {
    mapRef.updateGnnVisualization({
      stepData, stepIndex: idx, totalSteps: inferenceResult.value.map_data.total_steps,
    });
  }
}

function onSliderChange(v) {
  applyStep(v);
}

function prevStep() { if (stepIndex.value > 0) { stepIndex.value--; applyStep(stepIndex.value); } }
function nextStep() {
  if (!inferenceResult.value) return;
  if (stepIndex.value < inferenceResult.value.map_data.total_steps - 1) {
    stepIndex.value++; applyStep(stepIndex.value);
  }
}

function togglePlay() { playing.value ? stopPlay() : startPlay(); }
function startPlay() {
  playing.value = true;
  playTimer = setInterval(() => {
    if (!inferenceResult.value) return stopPlay();
    const total = inferenceResult.value.map_data.total_steps;
    // 循环播放：到末尾后回到第 0 步继续，直到用户点击停止播放
    stepIndex.value = (stepIndex.value + 1) % total;
    applyStep(stepIndex.value);
  }, 1500);
}
function stopPlay() {
  playing.value = false;
  if (playTimer) { clearInterval(playTimer); playTimer = null; }
}

function resetVisual() {
  const mapRef = props.mapRef;
  if (mapRef) mapRef.resetVisualization?.();
  ElMessage.info("已重置 3D 地球视觉");
}

watch(() => props.mapRef, (ref) => {
  if (ref && topologyStats.value) {
    setTimeout(() => {
      ref.renderTopology?.(topologyStats.value);
      ref.setTopologyVisible?.(localShowTopology.value);
      ref.setLinkMatrixVisible?.(localShowLinkMatrix.value);
    }, 200);
  }
});

onMounted(() => {
  setTimeout(() => loadTopology(), 1500);
});
onBeforeUnmount(() => stopPlay());
</script>

<style scoped>
/* =========================================================
   空间曜石 · 液态玻璃 (Spatial Obsidian / Liquid Glass)
   ========================================================= */
.traffic-inference {
  /* --- 设计 Tokens --- */
  --bg-glass: rgba(10, 18, 34, 0.72);
  --bg-glass-strong: rgba(8, 15, 29, 0.86);
  --bg-input: rgba(6, 10, 18, 0.68);
  --bg-inner: rgba(6, 10, 18, 0.5);
  --border-hairline: rgba(56, 189, 248, 0.18);
  --border-hover: rgba(255, 255, 255, 0.16);
  --accent-cyan: #38BDF8;
  --accent-blue: #3B82F6;
  --accent-indigo: #6366F1;
  --status-jam: #F43F5E;
  --status-slow: #F59E0B;
  --status-smooth: #10B981;
  --text-primary: #F8FAFC;
  --text-secondary: #94A3B8;
  --text-muted: #475569;
  --font-mono: 'JetBrains Mono', ui-monospace, monospace;
  --shadow-spatial: 0 22px 54px rgba(0, 0, 0, 0.68), 0 4px 16px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.13);
  --ease-spring: cubic-bezier(0.22, 1, 0.36, 1);

  padding: 4px 2px 12px 2px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.mono {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}

/* --- 外层玻璃面板：bg-glass + blur(24px) saturate(160%) + hairline + shadow-spatial --- */
.glass-panel {
  background: var(--bg-glass);
  backdrop-filter: blur(24px) saturate(160%);
  -webkit-backdrop-filter: blur(24px) saturate(160%);
  border: 1px solid var(--border-hairline);
  border-radius: 16px;
  box-shadow: var(--shadow-spatial);
  overflow: hidden;
  transition: border-color 0.3s var(--ease-spring);
}
.glass-panel:hover { border-color: var(--border-hover); }

.flat-panel {
  padding: 12px 14px;
  overflow: hidden;
}

/* --- 功能区子区块 --- */
.subbox {
  background: var(--bg-inner);
  border: 1px solid var(--border-hairline);
  border-radius: 12px;
  padding: 12px;
  margin-bottom: 10px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.03);
}
.subbox:last-child { margin-bottom: 0; }

.subbox-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 9px;
  margin-bottom: 2px;
  border-bottom: 1px solid var(--border-hairline);
}
.subbox-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 500;
  color: #f8fafc;
  letter-spacing: 0.5px;
}
.accent-bar {
  width: 3px;
  height: 10px;
  border-radius: 9999px;
  background: linear-gradient(180deg, #38bdf8, #6366f1);
  box-shadow: 0 0 8px rgba(56, 189, 248, 0.5);
  flex-shrink: 0;
}
.accent-bar.cyan {
  background: linear-gradient(180deg, #38bdf8, #3b82f6);
}
.micro-badge {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  color: #7dd3fc;
  background: rgba(56, 189, 248, 0.12);
  border: 1px solid rgba(56, 189, 248, 0.28);
  border-radius: 9999px;
  padding: 2px 8px;
  white-space: nowrap;
}

/* --- 装饰副标题 --- */
.gradient-title {
  text-align: center;
  font-family: var(--font-mono);
  font-size: 11.5px;
  font-weight: 500;
  color: #475569;
  letter-spacing: 1px;
  margin: 4px 0 14px;
}

/* --- Tactile Micro-Chips 微芯片开关组 --- */
.micro-chip-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 6px;
  margin: 10px 0 2px;
}
.micro-chip {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 8px;
  background: rgba(6, 10, 18, 0.5);
  border: 1px solid var(--border-hairline);
  font-size: 12.5px;
  font-weight: 500;
  color: #94a3b8;
  cursor: pointer;
  transition: all 0.3s var(--ease-spring);
  white-space: nowrap;
  overflow: hidden;
  user-select: none;
}
.micro-chip:hover {
  border-color: var(--border-hover);
  color: #cbd5e1;
}
.micro-chip.span-2 { grid-column: span 2; }
.micro-chip.disabled {
  cursor: not-allowed;
  opacity: 0.75;
}
.chip-led {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #334155;
  flex-shrink: 0;
  transition: all 0.22s ease;
}
.micro-chip.active {
  background: linear-gradient(90deg, rgba(56, 189, 248, 0.16), rgba(99, 102, 241, 0.14));
  border-color: rgba(56, 189, 248, 0.45);
  color: #f8fafc;
}
.micro-chip.active .chip-led {
  background: #38bdf8;
  box-shadow: 0 0 6px #38bdf8;
}

/* --- 拓扑规模仪表条 --- */
.topo-stats-bar {
  display: flex;
  align-items: center;
  padding: 8px 0;
  border-bottom: 1px solid var(--border-hairline);
  margin-bottom: 10px;
}
.topo-stat {
  font-family: var(--font-mono);
  font-size: 11.5px;
  color: #475569;
  letter-spacing: 0.3px;
}
.topo-stat b {
  font-family: var(--font-mono);
  font-size: 11.5px;
  font-weight: 500;
  color: #f8fafc;
  margin-left: 4px;
}
.topo-stat + .topo-stat {
  border-left: 1px solid var(--border-hairline);
  padding-left: 12px;
  margin-left: 12px;
}

/* --- 字段标签 + 时间选择 --- */
.field-label {
  font-family: var(--font-mono);
  font-size: 11.5px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: #94a3b8;
  margin-bottom: 6px;
}
.time-row {
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
}
.glass-select { flex: 1; }
:deep(.glass-select .el-select__wrapper) {
  background: var(--bg-input);
  border: 1px solid var(--border-hairline);
  border-radius: 8px;
  box-shadow: none;
  min-height: 30px;
  transition: border-color 0.3s var(--ease-spring), box-shadow 0.3s var(--ease-spring);
}
:deep(.glass-select .el-select__wrapper .el-select__placeholder) {
  font-size: 12.5px;
  color: #f8fafc;
}
:deep(.glass-select .el-select__wrapper:hover) {
  border-color: var(--border-hover);
}
:deep(.glass-select .el-select__wrapper.is-focused),
:deep(.glass-select .el-select__wrapper.is-hovering:not(.is-focused)) {
  border-color: rgba(56, 189, 248, 0.55);
  box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.12);
}

/* --- 实色深蓝主按钮 --- */
.run-pred-btn {
  width: 100%;
  height: 28px;
  background: linear-gradient(135deg, #0ea5e9 0%, #2563eb 100%);
  color: #ffffff;
  border: 1px solid rgba(56, 189, 248, 0.35);
  border-radius: 8px;
  box-shadow: 0 4px 14px rgba(37, 99, 235, 0.28);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: filter 0.3s var(--ease-spring), transform 0.3s var(--ease-spring);
  letter-spacing: 0.5px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}
.run-pred-btn:hover:not(:disabled) {
  filter: brightness(1.08);
  transform: translateY(-1px);
}
.run-pred-btn:disabled {
  background: rgba(148, 163, 184, 0.06);
  border-color: var(--border-hairline);
  box-shadow: none;
  color: rgba(148, 163, 184, 0.5);
  cursor: not-allowed;
}
.spin-dot {
  width: 12px; height: 12px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.45);
  border-top-color: #fff;
  animation: spin-dot 0.8s linear infinite;
}
@keyframes spin-dot { to { transform: rotate(360deg); } }

.pred-timeline {
  margin-top: 12px;
  text-align: center;
}
.pred-time-label {
  font-size: 11.5px;
  color: #475569;
  letter-spacing: 0.3px;
}

/* --- 三列精密 KPI 统计卡片 --- */
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 7px;
  margin: 10px 0;
}
.kpi-card {
  position: relative;
  overflow: hidden;
  text-align: center;
  padding: 10px 6px 8px;
  border-radius: 10px;
  border: 1px solid var(--border-hairline);
  background: rgba(6, 10, 18, 0.55);
}
.kpi-card::before {
  content: "";
  position: absolute;
  top: 0; left: 0; right: 0;
  height: 2px;
}
.kpi-card.red::before {
  background: rgba(244, 63, 94, 0.6);
  box-shadow: 0 0 8px #f43f5e;
}
.kpi-card.yellow::before {
  background: #f59e0b;
  box-shadow: 0 0 8px #f59e0b;
}
.kpi-card.green::before {
  background: #10b981;
  box-shadow: 0 0 8px #10b981;
}
.kpi-num {
  font-family: var(--font-mono);
  font-size: 20px;
  font-weight: 600;
  color: #f8fafc;
  line-height: 1.15;
  margin-bottom: 3px;
}
.kpi-label {
  font-size: 11.5px;
  font-weight: 500;
  color: #94a3b8;
}
.kpi-range {
  font-size: 11.5px;
  color: #475569;
  margin-top: 1px;
}

.meta-line {
  font-size: 11.5px;
  color: #475569;
  padding: 2px 0 0;
}
.meta-line b {
  font-weight: 500;
  color: #94a3b8;
  margin-left: 2px;
}

/* --- 播放控制栏 --- */
.playback-bar {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 10px;
}
.step-circle-btn {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--border-hairline);
  color: #94a3b8;
  cursor: pointer;
  transition: all 0.3s var(--ease-spring);
}
.step-circle-btn svg { width: 16px; height: 16px; }
.step-circle-btn:hover:not(:disabled) {
  border-color: rgba(56, 189, 248, 0.5);
  color: #7dd3fc;
  background: rgba(56, 189, 248, 0.12);
}
.step-circle-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}
.play-pill-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 28px;
  padding: 0 16px;
  border-radius: 9999px;
  background: linear-gradient(90deg, #38bdf8, #4f46e5);
  border: 1px solid rgba(56, 189, 248, 0.5);
  box-shadow: 0 4px 16px rgba(56, 189, 248, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.3);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 500;
  letter-spacing: 0.5px;
  cursor: pointer;
  transition: all 0.3s var(--ease-spring);
}
.play-pill-btn svg { width: 13px; height: 13px; }
.play-pill-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 6px 20px rgba(56, 189, 248, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.4);
}
.play-pill-btn.playing {
  background: linear-gradient(90deg, #f59e0b, #ea580c);
  border-color: #f59e0b;
  box-shadow: 0 0 16px rgba(245, 158, 11, 0.45);
}
.step-caption {
  font-size: 11.5px;
  color: #475569;
  white-space: nowrap;
}

/* --- 时间轴滑块 (el-slider obsidian 覆写) --- */
.scrubber-wrap { margin-top: 4px; }
:deep(.el-slider) { padding: 10px 6px 2px; }
:deep(.el-slider__runway) {
  height: 4px;
  background: rgba(255, 255, 255, 0.08);
  border-radius: 2px;
}
:deep(.el-slider__bar) {
  height: 4px;
  background: linear-gradient(90deg, #38bdf8, #6366f1);
  border-radius: 2px;
}
:deep(.el-slider__button) {
  width: 12px;
  height: 12px;
  background: #ffffff;
  border: 2px solid #38bdf8;
  box-shadow: 0 0 8px rgba(56, 189, 248, 0.6);
}
:deep(.el-slider__button-wrapper) {
  width: 24px;
  height: 24px;
  top: -11px;
}
:deep(.el-slider__button:hover),
:deep(.el-slider__button.dragging) {
  border-color: #7dd3fc;
}
.scrubber-ticks {
  display: flex;
  justify-content: space-between;
  font-size: 11.5px;
  color: #475569;
  padding: 2px 4px 0;
  pointer-events: none;
}

/* --- 重置视觉：精巧线性按钮 --- */
.couture-slim-btn {
  width: 100%;
  height: 26px;
  margin-top: 12px;
  padding-top: 8px;
  border-top: 1px dashed rgba(56, 189, 248, 0.18);
  border-radius: 0;
  background: transparent;
  border-left: none;
  border-right: none;
  border-bottom: none;
  color: #475569;
  font-family: var(--font-mono);
  font-size: 11.5px;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 1px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
  transition: color 0.3s var(--ease-spring);
}
.couture-slim-btn:hover { color: #7dd3fc; }

/* =========================================================
   底部折线图抽屉（Teleport 到 body，变量在本规则内自带）
   ========================================================= */
.vstgrn-drawer {
  --font-mono: 'JetBrains Mono', ui-monospace, monospace;
  --ease-spring: cubic-bezier(0.22, 1, 0.36, 1);
  position: fixed;
  left: 364px;
  right: 14px;
  bottom: 14px;
  height: 242px;
  z-index: 30;
  background: rgba(8, 15, 29, 0.86);
  backdrop-filter: blur(24px) saturate(160%);
  -webkit-backdrop-filter: blur(24px) saturate(160%);
  border: 1px solid rgba(56, 189, 248, 0.18);
  border-radius: 16px;
  box-shadow: 0 22px 54px rgba(0, 0, 0, 0.68), inset 0 1px 0 rgba(255, 255, 255, 0.13);
  padding: 14px 20px;
  display: flex;
  flex-direction: column;
}
.drawer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
  flex-wrap: wrap;
}
.drawer-title-group {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}
.drawer-icon {
  color: #38bdf8;
  display: flex;
  flex-shrink: 0;
  filter: drop-shadow(0 0 6px rgba(56, 189, 248, 0.6));
}
.drawer-title {
  font-size: 13.5px;
  font-weight: 600;
  color: #ffffff;
  letter-spacing: 0.3px;
  white-space: nowrap;
  flex-shrink: 0;
}
.drawer-meta {
  font-size: 11.5px;
  color: #475569;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}
.drawer-metrics {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.chart-badge {
  font-family: var(--font-mono);
  font-size: 11.5px;
  font-weight: 500;
  text-transform: uppercase;
  color: #94a3b8;
  padding: 3px 9px;
  border-radius: 9999px;
  background: rgba(6, 10, 18, 0.5);
  border: 1px solid rgba(56, 189, 248, 0.18);
  white-space: nowrap;
}
.chart-badge b {
  color: #7dd3fc;
  font-weight: 500;
  margin-left: 3px;
  font-variant-numeric: tabular-nums;
}
.drawer-close {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(56, 189, 248, 0.18);
  color: #94a3b8;
  font-size: 16px;
  font-weight: 300;
  line-height: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  transition: all 0.3s var(--ease-spring);
}
.drawer-close:hover {
  background: rgba(244, 63, 94, 0.14);
  border-color: rgba(244, 63, 94, 0.38);
  color: #fda4af;
}
.echarts-container {
  flex: 1;
  width: 100%;
  min-height: 0;
  background: transparent;
  border: none;
}

/* 抽屉滑入滑出过渡 */
.drawer-slide-enter-active,
.drawer-slide-leave-active {
  transition: transform 0.45s var(--ease-spring), opacity 0.35s ease;
}
.drawer-slide-enter-from,
.drawer-slide-leave-to {
  transform: translateY(120%);
  opacity: 0;
}
</style>
