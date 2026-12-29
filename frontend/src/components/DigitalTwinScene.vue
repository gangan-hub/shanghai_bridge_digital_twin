<template>
  <div ref="rootEl" class="twin-scene" :style="{ '--left-col-w': leftW + 'px', '--right-col-w': rightW + 'px' }" :class="[theme === 'day' ? 'is-day' : 'is-night', { 'is-space': spaceUi.inSpace, 'is-cosmos': cosmosUi.active, 'is-clean': cleanScreen }]">
    <!-- 天空 / 夜空背景（Cesium 画布透明，由 CSS 提供背景） -->
    <div class="scene-backdrop"></div>
    <!-- v21: 程序化银河背景（WebGL 全屏着色器，太空视角显示） -->
    <canvas ref="galaxyEl" class="galaxy-bg" :class="{ show: spaceUi.inSpace && !cosmosUi.active }" aria-hidden="true"></canvas>
    <div
      ref="cesiumEl"
      class="twin-canvas"
      :class="{ pickable: !!hoverBridge || droneUi.active, 'drone-view': droneUi.view, 'drone-pick': droneUi.pick }"
      @mousemove="onPointerMove"
      @mouseleave="clearHover"
      @mousedown="onCanvasDown"
      @click="onCanvasClick"
    ></div>
    <div class="sky-fx" :style="skyFxStyle"></div>
    <div class="scene-tint"></div>

    <!-- 标题 -->
    <div class="hud title-card">
      <div class="title-row">
        <span class="title-dot"></span>
        <span class="title-main">上海数字孪生 · 桥梁 / 隧道 / 道路</span>
        <span class="title-tag">3D TILES 1.1</span>
        <button
          class="title-help"
        :class="{ active: descHeld }"
        type="button"
        aria-label="按住查看场景数据与图层说明"
        :aria-expanded="descHeld"
        title="按住显示数据与图层说明 · 松开隐藏"
        @pointerdown="descDown"
        @pointerup="descUp"
        @pointercancel="descUp"
        @lostpointercapture="descUp"
        @keydown.enter.prevent="descDownKey"
        @keydown.space.prevent="descDownKey"
        @keyup.enter="descUp"
        @keyup.space="descUp"
        @blur="descUp"
          @contextmenu.prevent
        >?</button>
      </div>
    </div>

    <div v-if="descHeld" class="title-desc-pop" role="tooltip">{{ DESC_TEXT }}</div>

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
    <div class="left-col" :class="{ collapsed: leftCollapsed, compact: leftW < 196 }">
      <div class="hud left-panel">
        <div class="panel-title">搜索 · 桥梁 / 坐标 / 地标</div>
        <div class="search-box">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.5" y2="16.5" /></svg>
          <input
            ref="searchInputEl"
            v-model="searchKw"
            class="search-input"
            type="text"
            placeholder="桥名 / 序号 / 经纬度 / 地标…（/ 聚焦）"
            @input="runSearch()"
            @keyup.enter="runSearch(true)"
            @focus="onSearchFocus"
          />
          <button v-if="searchKw" class="search-clear" title="清空" @click="clearSearch">×</button>
        </div>
        <div v-if="searchOpen && searchResults.length" class="search-drop">
          <button v-for="(r, i) in searchResults" :key="i" class="search-item" @click="chooseSearch(r)">
            <span class="si-label">{{ r.label }}</span>
            <span class="si-sub">{{ r.sub }}</span>
          </button>
        </div>
        <div v-else-if="searchOpen && searchKw && !searchResults.length" class="search-empty">
          未找到匹配项（支持桥名 / 数据库序号 "296" / 经纬度 "121.4997,31.2397"）
        </div>
        <div class="panel-divider"></div>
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
        <div class="panel-divider"></div>
        <div class="panel-title">动态图层</div>
        <div class="toggle-row">
          <div class="toggle-text">
            <span class="toggle-name">桥上车辆</span>
            <span class="toggle-sub">{{ vehiclesOn ? trafficCount + ' 辆行驶中' : '已隐藏' }}</span>
          </div>
          <button
            class="switch"
            :class="{ on: vehiclesOn }"
            role="switch"
            :aria-checked="vehiclesOn"
            aria-label="显示或隐藏桥上车辆"
            @click="setVehicles(!vehiclesOn)"
          >
            <i></i>
          </button>
        </div>
        <div class="toggle-row lamp-row">
          <div class="toggle-text">
            <span class="toggle-name">夜间路灯</span>
            <span class="toggle-sub">{{ lampsOn ? lampCount + ' 盏 · 夜间自动点亮' : '已关闭' }}</span>
          </div>
          <button
            class="switch"
            :class="{ on: lampsOn }"
            role="switch"
            :aria-checked="lampsOn"
            aria-label="显示或隐藏夜间路灯"
            @click="setLamps(!lampsOn)"
          >
            <i></i>
          </button>
        </div>
        <div class="toggle-row veg-row">
          <div class="toggle-text">
            <span class="toggle-name">花草树木 LOD</span>
            <span class="toggle-sub">{{ vegOn ? vegCount.toLocaleString('en-US') + ' 株 · 三级 LOD 按视距实例化加载' : '已隐藏' }}</span>
          </div>
          <button
            class="switch"
            :class="{ on: vegOn }"
            role="switch"
            :aria-checked="vegOn"
            aria-label="显示或隐藏花草树木"
            @click="setVeg(!vegOn)"
          >
            <i></i>
          </button>
        </div>
        <div class="toggle-row ground-row">
          <div class="toggle-text">
            <span class="toggle-name">高程地面（整块厚板 · 不分块）</span>
            <span class="toggle-sub">{{ groundOn ? '顶 2.05 m / 底 0.40 m（板厚 1.65 m）· 水面 0.35 m · 岸壁高出水面 1.70 m' : '已隐藏' }}</span>
          </div>
          <button
            class="switch"
            :class="{ on: groundOn }"
            role="switch"
            :aria-checked="groundOn"
            aria-label="显示或隐藏地面层"
            @click="setGround(!groundOn)"
          >
            <i></i>
          </button>
        </div>
        <div v-if="blockTotal > 0" class="block-panel" :class="{ off: !groundOn }">
          <div class="bp-head">
            <span class="bp-title">高程板块 · 编号 / 海拔</span>
            <span class="bp-count">{{ shownBlockCount.toLocaleString('en-US') }}/{{ blockTotal.toLocaleString('en-US') }} 显示</span>
          </div>
          <div class="bp-tools">
            <input
              v-model="blockKw"
              class="bp-search"
              type="text"
              :placeholder="'板块编号 1–' + (blockTotal || '…')"
              @keyup.enter="jumpBlock()"
            />
            <button class="bp-mini" title="全部显示" @click="toggleAllBlocks(true)">全显</button>
            <button class="bp-mini" title="全部隐藏" @click="toggleAllBlocks(false)">全隐</button>
          </div>
          <div v-if="activeBlock" class="bp-sel">
            <span>已选 #{{ activeBlock.id }} · 实测海拔 {{ activeBlock.h.toFixed(2) }} m · 板顶 {{ activeBlock.z.toFixed(3) }} m</span>
          </div>
          <div class="bp-list">
            <div
              v-for="b in blockPage"
              :key="b.id"
              class="bp-row"
              :class="{ sel: activeBlockId === b.id, off: hiddenBlocks.has(b.id) }"
            >
              <button class="bp-id" title="定位并高亮该板块" @click="focusBlock(b)">#{{ b.id }}</button>
              <span class="bp-h">{{ b.h.toFixed(2) }} m</span>
              <span class="bp-z">顶 {{ b.z.toFixed(3) }}</span>
              <button
                class="mini-switch"
                :class="{ on: !hiddenBlocks.has(b.id) }"
                role="switch"
                :aria-checked="!hiddenBlocks.has(b.id)"
                :aria-label="'显示或隐藏板块 ' + b.id"
                @click="toggleBlock(b.id)"
              >
                <i></i>
              </button>
            </div>
            <div v-if="!blockPage.length" class="bp-empty">{{ groundBlocks.length ? '本页无板块' : '正在读取 ground.json …' }}</div>
          </div>
          <div class="bp-pager">
            <button class="bp-mini" :disabled="blockPageIdx <= 0" @click="blockPageIdx -= 1">‹ 上页</button>
            <span class="bp-page">{{ blockPageIdx + 1 }} / {{ blockPageCount }}</span>
            <button class="bp-mini" :disabled="blockPageIdx >= blockPageCount - 1" @click="blockPageIdx += 1">下页 ›</button>
          </div>
        </div>
        <div class="toggle-row node-row">
          <div class="toggle-text">
            <span class="toggle-name">桥隧节点 · 序号 / 名称</span>
            <span class="toggle-sub">{{ nodesOn ? sceneNodes.length + ' 个节点（' + (sceneNodes.length - tunnelCount) + ' 桥 / ' + tunnelCount + ' 隧道）· 点击节点定位高亮' : '已隐藏标注' }}</span>
          </div>
          <button
            class="switch"
            :class="{ on: nodesOn }"
            role="switch"
            :aria-checked="nodesOn"
            aria-label="显示或隐藏桥隧节点名称与序号"
            @click="setNodeLabels(!nodesOn)"
          >
            <i></i>
          </button>
        </div>
        <div class="toggle-row plane-row">
          <div class="toggle-text">
            <span class="toggle-name">空中飞机</span>
            <span class="toggle-sub">{{ planesOn ? planeCount + ' 架航班巡航' : '已停飞' }}</span>
          </div>
          <button
            class="switch"
            :class="{ on: planesOn }"
            role="switch"
            :aria-checked="planesOn"
            aria-label="显示或隐藏空中飞机"
            @click="setPlanes(!planesOn)"
          >
            <i></i>
          </button>
        </div>
      </div>
      <div class="hud legend-card">
        <div class="legend-title">图层 · 点击开关</div>
        <button
          v-for="it in LEGEND"
          :key="it.id"
          class="legend-item"
          :class="[{ off: !layerOn(it) }, it.id === 'all' ? 'sw-all' : '', it.id === 'imagery' ? 'sw-sat' : '', it.id === 1 ? 'sw-road' : '']"
          :title="it.id === 'imagery' ? '开关底图图层（纯色瓦片 / 卫星影像）' : (LAYER_ASSET_MAP[it.id] ? ('开关 ID ' + it.id + ' ｜ 原始模型与平台 GLB 同名目录：' + LAYER_ASSET_MAP[it.id].key) : '点击显示 / 隐藏该图层')"
          @click="toggleLayer(it)"
        >
          <em :style="it.id === 'imagery' || it.id === 1 ? {} : { background: it.color }"></em>{{ it.name }}
        </button>
      </div>
    </div>

    <!-- v21: 左栏宽度拖拽手柄 -->
    <div
      v-if="!leftCollapsed"
      class="col-resizer col-resizer-left"
      title="左右拖动调整左栏宽度 · 双击复位"
      @mousedown="startColDrag($event, 'left')"
      @dblclick="resetColWidth('left')"
    ><i></i></div>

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
    <div class="right-col" :class="{ collapsed: rightCollapsed, compact: rightW < 200 }">
      <div class="hud time-card">
        <div class="bc-head">
          <span class="time-dot" :class="{ sun: theme === 'day' }"></span>
          <span class="bc-name">时间 · 太阳轨迹</span>
          <span class="tc-clock">{{ timeUi.label }}</span>
        </div>
        <div class="tc-row"><span>太阳高度</span><b>{{ timeUi.sunEl }}°</b></div>
        <div class="tc-row"><span>太阳方位</span><b>{{ timeUi.sunAz }}°</b></div>
        <input
          class="tc-slider"
          type="range"
          min="0"
          max="24"
          step="0.05"
          :value="timeUi.hour"
          aria-label="一天中的时间"
          @input="onHourInput"
        />
        <div class="tc-row"><span>轨迹速度</span><b>{{ speedLabel }}</b></div>
        <input
          class="tc-slider tc-slider-speed"
          type="range"
          min="0.015"
          max="0.6"
          step="0.005"
          :value="cycleSpeed"
          aria-label="太阳月亮轨迹速度"
          @input="onSpeedInput"
        />
        <div class="tc-actions">
          <div class="tc-cycle-text">
            <span class="toggle-name">日照循环</span>
            <span class="toggle-sub">{{ sunCycle ? '太阳持续移动 · 自动昼夜' : '已暂停 · 拖动滑块选时间' }}</span>
          </div>
          <button
            class="switch"
            :class="{ on: sunCycle }"
            role="switch"
            :aria-checked="sunCycle"
            aria-label="开关日照循环"
            @click="toggleCycle"
          >
            <i></i>
          </button>
        </div>
      </div>
      <div class="hud render-card">
        <div class="bc-head">
          <span class="time-dot" :class="{ sun: effectsOn && shadowsOn }"></span>
          <span class="bc-name">渲染控制</span>
          <span class="rc-tag">{{ !effectsOn ? '默认渲染' : shadowsOn ? '标准' : '无阴影' }}</span>
        </div>
        <div class="toggle-row slim">
          <div class="toggle-text">
            <span class="toggle-name">太阳阴影</span>
            <span class="toggle-sub">{{ shadowsOn ? '建筑 / 桥梁投射实影' : '已关闭阴影 · 恢复无影渲染' }}</span>
          </div>
          <button class="switch" :class="{ on: shadowsOn && effectsOn }" role="switch" :aria-checked="shadowsOn && effectsOn" aria-label="开关太阳阴影" @click="setShadows(!shadowsOn)">
            <i></i>
          </button>
        </div>
        <div class="toggle-row slim">
          <div class="toggle-text">
            <span class="toggle-name">底图瓦片</span>
            <span class="toggle-sub">{{ basemapOn ? basemapLabel : '已关闭 · 仅三维模型' }}</span>
          </div>
          <button class="switch" :class="{ on: basemapOn }" role="switch" :aria-checked="basemapOn" aria-label="开关底图瓦片" @click="setBasemap(!basemapOn)">
            <i></i>
          </button>
        </div>
        <div class="chip-row basemap-row">
          <button
            v-for="b in BASEMAPS"
            :key="b.id"
            class="mini-chip bm-chip"
            :class="{ active: basemapStyle === b.id }"
            :title="b.sub"
            @click="setBasemapStyle(b.id)"
          >{{ b.name }}</button>
        </div>
        <div class="toggle-row slim">
          <div class="toggle-text">
            <span class="toggle-name">全部效果总开关</span>
            <span class="toggle-sub">{{ effectsOn ? '夜景 / 云鸟 / 天气 / 阴影 已开启' : '全部特效已关闭 · 默认渲染' }}</span>
          </div>
          <button class="switch" :class="{ on: effectsOn }" role="switch" :aria-checked="effectsOn" aria-label="全部效果总开关" @click="setEffects(!effectsOn)">
            <i></i>
          </button>
        </div>
      </div>
      <div class="hud moon-card">
        <div class="bc-head">
          <span class="time-dot moon" :class="{ on: theme === 'night' && effectsOn }"></span>
          <span class="bc-name">月亮 · 亮度与色调</span>
          <span class="tc-clock">{{ moonUi.el }}°</span>
        </div>
        <div class="tc-row"><span>月光亮度</span><b>{{ moonUi.strength.toFixed(2) }}×</b></div>
        <input
          class="tc-slider tc-slider-moon"
          type="range"
          min="0"
          max="2"
          step="0.05"
          :value="moonUi.strength"
          aria-label="月亮亮度"
          @input="onMoonStrength"
        />
        <div class="chip-row">
          <button
            v-for="c in MOON_TINTS"
            :key="c.id"
            class="mini-chip tint-chip"
            :class="{ active: moonUi.tint === c.id }"
            :style="{ color: c.css }"
            @click="setMoonTint(c)"
          >{{ c.name }}</button>
        </div>
        <div class="tc-row"><span>月亮方位</span><b>{{ moonUi.az }}°</b></div>
      </div>
      <div class="hud wx-card">
        <div class="bc-head">
          <span class="time-dot wx" :class="{ on: weatherUi.weather !== 'clear' || weatherUi.event !== 'none' }"></span>
          <span class="bc-name">天气 · 奇观场景</span>
          <span class="rc-tag">{{ weatherUi.weatherName }}</span>
        </div>
        <div class="wx-grid">
          <button
            v-for="w in WEATHERS"
            :key="w.id"
            class="mini-chip"
            :class="{ active: weatherUi.weather === w.id }"
            @click="setWeather(w.id)"
          >{{ w.name }}</button>
        </div>
        <div class="wx-sub">奇观事件</div>
        <div class="wx-grid">
          <button
            v-for="e in EVENTS"
            :key="e.id"
            class="mini-chip event"
            :class="{ active: weatherUi.event === e.id }"
            @click="setWeatherEvent(e.id)"
          >{{ e.name }}</button>
        </div>
      </div>
      <div class="hud stats-card">
        <div class="stat-row"><span>就绪瓦片</span><b>{{ stats.ready }}</b></div>
        <div class="stat-row"><span>渲染三角面</span><b>{{ stats.tris }}</b></div>
        <div class="stat-row"><span>桥上车辆</span><b>{{ vehiclesOn ? trafficCount : 0 }}</b></div>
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
      <div v-if="activeNode" class="hud node-card">
        <div class="nc-head">
          <span class="nc-idx">#{{ activeNode.idx }}</span>
          <span class="nc-name">{{ activeNode.name }}</span>
          <button class="nc-close" title="关闭高亮" @click="clearNode">×</button>
        </div>
        <div class="nc-tags">
          <span class="nc-tag" :class="activeNode.is_tunnel ? 'tunnel' : 'bridge'">{{ activeNode.type }}</span>
          <span v-if="activeNode.district" class="nc-tag plain">{{ activeNode.district }}</span>
          <span v-if="tunnelXray" class="nc-tag xray">隧道透视中</span>
        </div>
        <div class="nc-row"><span>数据库编号</span><b>{{ activeNode.code || '—' }} · id {{ activeNode.id }}</b></div>
        <template v-if="!activeNode.is_tunnel">
          <div class="nc-row"><span>所在道路</span><b>{{ activeNode.road_name || activeNode.road || '—' }}{{ activeNode.road_class ? ' · ' + activeNode.road_class : '' }}</b></div>
          <div class="nc-row"><span>桥长 / 桥宽</span><b>{{ activeNode.len ? activeNode.len + ' m' : '—' }} / {{ activeNode.width ? activeNode.width + ' m' : '—' }}</b></div>
          <div class="nc-row"><span>桥面标高</span><b>{{ activeNode.z ? activeNode.z.toFixed(2) + ' m' : '—' }}</b></div>
          <div v-if="activeNode.big" class="nc-row"><span>结构</span><b>高架 / 大型跨线桥（独立模型）</b></div>
          <div v-else-if="activeNode.standalone" class="nc-row"><span>结构</span><b>独立桥（周边无 OSM 道路）</b></div>
          <div v-else class="nc-row"><span>结构</span><b>沿 OSM 道路剖面贴合浇筑</b></div>
          <div class="nc-row"><span>模型文件</span><b class="mono">{{ activeNode.model ? activeNode.model.replace('tiles/nodes/', '') : '—' }}</b></div>
        </template>
        <template v-else>
          <div class="nc-row"><span>对应隧道</span><b>{{ activeNode.run ? activeNode.run.name : '—' }}</b></div>
          <div v-if="activeNode.run" class="nc-row"><span>断面形式</span><b>{{ activeNode.run.kind === 'shield' ? '盾构圆隧道 外径 Ø' + Number(activeNode.run.d_out || 11.36).toFixed(2) + ' m / 内径 Ø' + Number(activeNode.run.d_in || 10.4).toFixed(2) + ' m' : '地道箱涵（明挖矩形断面）' }}</b></div>
          <div v-if="activeNode.run" class="nc-row"><span>隧道全长</span><b>{{ activeNode.run.len ? activeNode.run.len.toFixed(0) + ' m' : '—' }}</b></div>
          <div class="nc-row"><span>定位深度</span><b>埋于地面下 · 过江段下沉至河床以下</b></div>
          <div class="nc-row"><span>高亮模型</span><b class="mono">{{ activeNode.run && activeNode.run.model ? activeNode.run.model.replace('tiles/nodes/', '') : '—' }}</b></div>
          <div class="nc-btns">
            <button class="nc-btn" :class="{ active: tunnelXray }" @click="toggleTunnelXray">{{ tunnelXray ? '恢复全部图层' : '隧道透视' }}</button>
            <button class="nc-btn" @click="selectNode(activeNode, { noFly: true })">重新定位</button>
          </div>
        </template>
        <div class="nc-row"><span>经纬度</span><b>{{ activeNode.lon.toFixed(5) }}, {{ activeNode.lat.toFixed(5) }}</b></div>
      </div>
      <div class="hud drone-card" :class="{ live: droneUi.active }">
        <div class="bc-head">
          <span class="dc-dot"></span>
          <span class="dc-name">无人机巡航</span>
          <span class="dc-state">{{ droneUi.stateText }}</span>
        </div>
        <div class="dc-hud">
          <div><span>高度</span><b>{{ droneUi.alt }} m</b></div>
          <div><span>速度</span><b>{{ droneUi.spd }} m/s</b></div>
          <div><span>航向</span><b>{{ droneUi.yaw }}°</b></div>
        </div>
        <div v-if="!droneUi.active" class="dc-btns">
          <button class="dc-btn primary" @click="droneActivate">放出无人机</button>
          <button class="dc-btn" @click="droneToggleView">无人机视角</button>
        </div>
        <template v-else>
          <div class="dc-btns">
            <button class="dc-btn primary" :disabled="droneUi.mode === 'flying' || droneUi.mode === 'landing'" @click="droneTakeoff">起飞</button>
            <button class="dc-btn" :disabled="droneUi.mode === 'docked' || droneUi.mode === 'landed' || droneUi.mode === 'landing'" @click="droneLandHere">降落</button>
          </div>
          <div class="dc-btns">
            <button class="dc-btn" :class="{ active: droneUi.pick }" @click="droneArmPick">指定点降落</button>
            <button class="dc-btn" :class="{ active: droneUi.view }" @click="droneToggleView">{{ droneUi.view ? '退出视角' : '无人机视角' }}</button>
          </div>
          <div class="dc-btns">
            <button class="dc-btn danger" @click="droneClose">关闭（保持当前视角）</button>
          </div>
          <div class="dc-msg">{{ droneUi.msg }}</div>
          <div class="dc-keys">W/S 前后 · A/D 左右 · Q/E 升降 · ←/→ 转向 · ↑/↓ 俯仰 · 无人机视角下鼠标拖拽旋转</div>
        </template>
      </div>
    </div>

    <!-- v21: 右栏宽度拖拽手柄 -->
    <div
      v-if="!rightCollapsed"
      class="col-resizer col-resizer-right"
      title="左右拖动调整右栏宽度 · 双击复位"
      @mousedown="startColDrag($event, 'right')"
      @dblclick="resetColWidth('right')"
    ><i></i></div>

    <!-- 宇宙尺度 HUD -->
    <div v-if="cosmosUi.active" class="cosmos-hud">
      <div class="cosmos-head">
        <span class="cosmos-dot"></span>
        <span class="cosmos-title">宇宙尺度 · {{ cosmosUi.level }}</span>
        <span class="cosmos-dist">{{ cosmosUi.dist }}</span>
      </div>
      <div class="cosmos-sub">{{ cosmosUi.era }} · 三维球体·真实光照：地球绕日 365.26 天 · 月球绕地 27.32 天 · 地球自转 23.93 小时 · 当前 {{ cosmosUi.daysPerSec.toFixed(2) }} 天/秒（轨迹速度滑块可调）</div>
      <div class="cosmos-btns">
        <button class="mini-chip" :class="{ active: cosmosUi.preset === 'moon' }" @click="cosmosGo('moon')">地月近景</button>
        <button class="mini-chip" :class="{ active: cosmosUi.preset === 'orbit' }" @click="cosmosGo('orbit')">地月轨道</button>
        <button class="mini-chip" :class="{ active: cosmosUi.preset === 'inner' }" @click="cosmosGo('inner')">内太阳系</button>
        <button class="mini-chip" :class="{ active: cosmosUi.preset === 'solar' }" @click="cosmosGo('solar')">太阳系</button>
        <button class="mini-chip" :class="{ active: cosmosUi.preset === 'galaxy' }" @click="cosmosGo('galaxy')">银河系</button>
        <button class="mini-chip back" @click="cosmosExit()">返回地球</button>
      </div>
      <div class="cosmos-tip">滚轮缩放：继续放大回到地球 · 拖拽旋转视角 · 缩小经地月系 → 内太阳系 → 太阳系 → 银河系（真实三维球体 · 太阳光实时照亮地月）</div>
    </div>

    <!-- 悬停桥名提示 -->
    <div
      v-if="hoverBridge || droneHover"
      class="pick-tip"
      :style="{ transform: 'translate(' + (tip.x + 16) + 'px,' + (tip.y - 14) + 'px)' }"
    >
      <template v-if="hoverBridge"><b>{{ hoverBridge.name }}</b><span>点击聚焦</span></template>
      <template v-else><b>无人机</b><span>点击聚焦 · 再点「起飞」</span></template>
    </div>

    <div class="hud hint">左键旋转 · 右键平移 · 滚轮缩放（一路拉远：3D 地球 → 宇宙视角地月系 / 太阳系 / 银河系）· 点击桥梁/无人机聚焦 ｜ 昼夜循环自动开灯 · 天气与奇观 ｜ 数据 © OpenStreetMap contributors (ODbL)</div>

    <!-- v41: 借鉴 utsz-3d 界面 —— 罗盘 / 缩放升降 / 截图 / 净屏 / 实时信息（/ 搜索 · H 净屏 · P 截图 · F8 信息） -->
    <div class="v41-compass" v-show="!cleanScreen">
      <button class="v41-compass-btn" type="button" title="朝向正北" aria-label="朝向正北" @click="resetNorth">
        <svg viewBox="0 0 60 60" width="52" height="52">
          <circle cx="30" cy="30" r="26" fill="none" stroke="currentColor" stroke-dasharray="1.2 5.6" stroke-width="2.6" stroke-opacity="0.65" />
          <circle cx="30" cy="30" r="21" fill="rgba(10,22,32,0.55)" />
          <g :style="{ transform: 'rotate(' + (-headingDeg) + 'deg)', transformOrigin: '30px 30px' }">
            <text x="30" y="15" text-anchor="middle" fill="#fff" font-size="9" font-weight="700">N</text>
            <path d="M30 17L35 31L30 28L25 31Z" fill="#ff9767" />
            <path d="M30 43L35 31L30 34L25 31Z" fill="#fff" />
          </g>
        </svg>
      </button>
      <div class="v41-zoom">
        <button type="button" title="推近" aria-label="推近" @click="zoomStep(0.55)">＋</button>
        <button type="button" title="拉远" aria-label="拉远" @click="zoomStep(1.8)">−</button>
      </div>
    </div>
    <div class="v41-tools" v-show="!cleanScreen">
      <button class="v41-tbtn" type="button" title="截图（P）" aria-label="截图" @click="takeShot">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h3l2-3h8l2 3h3v12H3z" /><circle cx="12" cy="13" r="3.4" /></svg>
      </button>
      <button class="v41-tbtn" :class="{ on: showInfo }" type="button" title="实时信息（F8）" aria-label="实时信息" @click="showInfo = !showInfo">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.2v.2" /></svg>
      </button>
      <button class="v41-tbtn" type="button" title="净屏（H）" aria-label="净屏" @click="cleanScreen = true">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18M10.6 5.2A9.8 9.8 0 0 1 12 5c5 0 9 4.5 10 7a13.6 13.6 0 0 1-3.2 4.4M6.2 6.4A13.4 13.4 0 0 0 2 12c1 2.5 5 7 10 7 1.5 0 2.9-.4 4.1-1" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>
      </button>
    </div>
    <button class="v41-restore" v-show="cleanScreen" type="button" title="恢复界面（H）" aria-label="恢复界面" @click="cleanScreen = false">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" /><circle cx="12" cy="12" r="3" /></svg>
    </button>
    <div class="hud v41-info" v-if="showInfo && !cleanScreen">
      <div class="stat-row"><span>渲染分辨率</span><b>{{ infoW }}×{{ infoH }}</b></div>
      <div class="stat-row"><span>帧率 FPS</span><b>{{ stats.fps }}</b></div>
      <div class="stat-row"><span>相机高度</span><b>{{ camAlt }}</b></div>
      <div class="stat-row"><span>朝向</span><b>{{ Math.round(headingDeg) }}°</b></div>
      <div class="v41-keys">/ 搜索 · H 净屏 · P 截图 · F8 信息 · Esc 恢复</div>
    </div>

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
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import * as Cesium from 'cesium';
import client from '../api/client.js';
import { createAtmosphere } from './twinAtmosphere.js';
import { createWeather, WEATHERS, EVENTS } from './twinWeather.js';
import { createCosmos } from './twinSpace3d.js';
import { createGalaxyBackdrop } from './twinGalaxyBg.js';

const emit = defineEmits(['ready']);

/* ---------------- 坐标系：与 data/model.json meta 一致（ENU 原点人民广场，单位米） ---------------- */
const LON0 = 121.4737;
const LAT0 = 31.2304;
const KX = 95273.86975477682; // m / deg lon
const KY = 110873.43266206376; // m / deg lat
const BASE = import.meta.env.BASE_URL || '/';
const TILESET_URL = `${BASE}tiles/tileset.json`;
const BRIDGE_INDEX_URL = `${BASE}tiles/scene_bridges.json`;
const LAMPS_URL = `${BASE}tiles/lamps.json`;
const LANDMARK_GLB = `${BASE}tiles/landmarks.glb`;
const VEG_TILESET_URL = `${BASE}tiles/veg/tileset.json`;
const LAMP_TILESET_URL = `${BASE}tiles/lamps/tileset.json`;
const VEG_STATS_URL = `${BASE}tiles/veg_stats.json`;
const GROUND_GLB = `${BASE}tiles/ground.glb`;
// v11: 数据库桥隧节点（332 个）——节点模型合并渲染 + 节点标注数据 + 选中时按需加载的独立模型
const SCENE_NODES_URL = `${BASE}tiles/scene_nodes.json`;
const NODES_GLB = `${BASE}tiles/nodes_bridges.glb`;
const MODEL_BASE = `${BASE}models/`;
const SKY3D_DIR = `${BASE}tiles/sky3d/`;
const DRONE_GLB = `${BASE}tiles/vehicles/drone.glb`;
const PLANE_GLB = `${BASE}tiles/vehicles/plane.glb`;
// 卫星影像底图（Esri World Imagery，OpenStreetMap 生态常用的高分影像瓦片源）
const IMAGERY_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
/* v32: 本地对照底图「标准地图」——由 pipeline/scripts/build_basemap.py 用与三维模型同一份 OSM 数据
   （model_v28.json + ground_blocks_v14.pkl）按 WGS-84 / WebMercator XYZ 直接渲染，坐标逐点一致；
   原「普通地图」高德在线瓦片是 GCJ-02 坐标系，与 WGS-84 模型有约 400~500 m 系统偏移，已弃用。 */
const ATLAS_TILE_BASE = `${BASE}tiles/basemap/`;
const ATLAS_MIN_LEVEL = 9;
const ATLAS_MAX_LEVEL = 17;
// 高精度区（模型原点 ±11 km，覆盖陆家嘴 / 外滩 / 杨浦·南浦·卢浦大桥）z16、z17 的瓦片编号范围
// [xmin, xmax, ymin, ymax]，与 tiles/basemap/basemap.json 的 detail_tiles 一致
const ATLAS_DETAIL_TILES = { 16: [54860, 54902, 26757, 26799], 17: [109721, 109805, 53514, 53598] };
// 各层实际出图的瓦片编号范围（与 tiles/basemap/basemap.json 的 levels.range 一致），范围外直接返回空白、不发请求
const ATLAS_RANGE = {
  9: [427, 429, 208, 210], 10: [855, 859, 416, 420], 11: [1711, 1719, 832, 840],
  12: [3422, 3438, 1664, 1681], 13: [6844, 6877, 3329, 3362], 14: [13689, 13755, 6658, 6725],
  15: [27379, 27510, 13317, 13450], 16: [54860, 54902, 26757, 26799], 17: [109721, 109805, 53514, 53598],
};
// 底图覆盖范围（z9 起 3×3 块：x 427..429、y 208..210，对齐 WebMercator 瓦片边界）
// 必须把 rectangle 交给 Cesium：否则地球任意位置都会去请求瓦片，全景/拉远时会瞬间涌出几千个请求把渲染线程拖死
const ATLAS_RECT = { west: 120.234375, south: 30.145127183376115, east: 122.34375, north: 31.952162238024968 };

/* ---------------- v12 自建纯色瓦片底图（默认底图）----------------
   在浏览器里按瓦片实时绘制 256×256 的纯色瓦片：只保留纯色底 + 极柔和的中心光晕，不再画网格 / 定位点 / 角标，
   整幅底图是一张干净纯粹的色面；不请求任何外网瓦片服务，离线可用。
   浅色系（暖白 / 浅蓝 / 浅黄 / 浅紫）均为纯浅色底图，暖白已从刺眼的 #f3f5f9 压柔到 #e6ebf2；
   「标准对照地图」（id=map）走本地 tiles/basemap 矢量瓦片（WGS-84 精确对齐，见上），卫星影像走 Esri World Imagery（在线）。 */
const BASEMAPS = [
  { id: 'light', name: '暖白', sub: '自建纯色瓦片 · 柔和暖白（不刺眼）' },
  { id: 'sky', name: '浅蓝', sub: '自建纯色瓦片 · 清透浅蓝' },
  { id: 'sand', name: '浅黄', sub: '自建纯色瓦片 · 柔和浅黄' },
  { id: 'lilac', name: '浅紫', sub: '自建纯色瓦片 · 淡雅浅紫' },
  { id: 'tech', name: '暗海蓝', sub: '自建纯色瓦片 · 纯色暗海蓝' },
  { id: 'map', name: '标准对照地图', sub: '本地矢量渲染 · 道路 / 建筑 / 水系 / 路名 · WGS-84 与模型逐点对齐' },
  { id: 'sat', name: '卫星影像', sub: 'Esri World Imagery 卫星影像（在线）' },
];
const SOLID_STYLE = {
  tech: { base: '#0b1b31', glow: 'rgba(38,104,168,0.16)' },
  light: { base: '#e6ebf2', glow: 'rgba(255,255,255,0.34)' },
  sky: { base: '#d5e6f6', glow: 'rgba(255,255,255,0.36)' },
  sand: { base: '#f2ead4', glow: 'rgba(255,255,255,0.36)' },
  lilac: { base: '#e7e1f4', glow: 'rgba(255,255,255,0.36)' },
};
/* 底图调色（ImageryLayer 亮度/对比/饱和/伽马/色相）：自建纯色瓦片按日/夜分别给定 */
const SOLID_LOOK = {
  tech: { day: { brightness: 1.0, contrast: 1.02, saturation: 1.0, gamma: 1.0, hue: 0.0 }, night: { brightness: 0.70, contrast: 1.03, saturation: 0.95, gamma: 1.02, hue: 0.0 } },
  light: { day: { brightness: 1.0, contrast: 1.0, saturation: 0.96, gamma: 1.0, hue: 0.0 }, night: { brightness: 0.24, contrast: 1.04, saturation: 0.5, gamma: 1.1, hue: 0.55 } },
  sky: { day: { brightness: 1.0, contrast: 1.0, saturation: 0.98, gamma: 1.0, hue: 0.0 }, night: { brightness: 0.24, contrast: 1.04, saturation: 0.52, gamma: 1.1, hue: 0.52 } },
  sand: { day: { brightness: 1.0, contrast: 1.0, saturation: 0.98, gamma: 1.0, hue: 0.0 }, night: { brightness: 0.24, contrast: 1.04, saturation: 0.5, gamma: 1.1, hue: 0.58 } },
  lilac: { day: { brightness: 1.0, contrast: 1.0, saturation: 0.98, gamma: 1.0, hue: 0.0 }, night: { brightness: 0.24, contrast: 1.04, saturation: 0.52, gamma: 1.1, hue: 0.50 } },
  map: { day: { brightness: 1.0, contrast: 0.97, saturation: 0.90, gamma: 1.0, hue: 0.0 }, night: { brightness: 0.26, contrast: 1.05, saturation: 0.42, gamma: 1.12, hue: 0.52 } },
};
/* 着色器地表重着色编码（u_mapstyle）：0 暖白 · 1 暗海蓝 · 2 卫星（保持 GLB 原色）· 3 浅蓝 · 4 浅黄 · 5 浅紫 · 6 普通地图 */
const MAPSTYLE_CODE = { light: 0, tech: 1, sat: 2, sky: 3, sand: 4, lilac: 5, map: 6 };
function drawSolidTile(styleId, canvas) {
  const s = SOLID_STYLE[styleId] || SOLID_STYLE.tech;
  const W = 256;
  const c = canvas.getContext('2d');
  // 纯色底：只用一种颜色铺满，无网格、无刻度、无方格
  c.fillStyle = s.base;
  c.fillRect(0, 0, W, W);
  // 极柔和的大半径光晕（相邻瓦片无缝衔接，不产生任何方块边界感）
  const g = c.createRadialGradient(W * 0.5, W * 0.5, 10, W * 0.5, W * 0.5, W * 0.95);
  g.addColorStop(0, s.glow);
  g.addColorStop(0.55, s.glow.replace(/[\d.]+\)$/, '0.05)'));
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, W);
}
/* 自定义 ImageryProvider：请求哪块瓦片就现画哪块（同步、无网络），Cesium 按瓦片自行缓存 */
class SolidTileProvider {
  constructor(styleId) {
    this.styleId = styleId;
    this.tileWidth = 256;
    this.tileHeight = 256;
    this.minimumLevel = 0;
    this.maximumLevel = 18;
    this.tilingScheme = new Cesium.WebMercatorTilingScheme();
    this.rectangle = this.tilingScheme.rectangle;
    this.tileDiscardPolicy = undefined;
    this.errorEvent = new Cesium.Event();
    this.credit = new Cesium.Credit('纯色瓦片底图 · 自建');
    this.hasAlpha = false;
    this.ready = true;
    this.readyPromise = Promise.resolve(true);
  }
  getTileCredits() {
    return undefined;
  }
  pickFeatures() {
    return undefined;
  }
  requestImage() {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 256;
    drawSolidTile(this.styleId, cv);
    return Promise.resolve(cv);
  }
}
/* v32 本地对照底图瓦片提供者：XYZ / WebMercator，与三维模型同一套 WGS-84 坐标（逐点对齐）
   - z9~z15 覆盖模型数据全幅；z16/z17 只在高精度区出图，其余返回空白画布（由 z15 放大显示）
   - 瓦片缺失（数据范围外）返回空白画布而不是报错，地球底色由 scene.globe.baseColor 兜底 */
let _atlasBlankCanvas = null;
function atlasBlankTile() {
  if (!_atlasBlankCanvas) {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 256;
    _atlasBlankCanvas = cv;
  }
  return _atlasBlankCanvas;
}
class AtlasTileProvider {
  constructor() {
    this.tileWidth = 256;
    this.tileHeight = 256;
    this.minimumLevel = ATLAS_MIN_LEVEL;
    this.maximumLevel = ATLAS_MAX_LEVEL;
    this.tilingScheme = new Cesium.WebMercatorTilingScheme();
    // 只覆盖模型数据范围（否则 Cesium 会按全球范围在地球各处请求 z9 瓦片，实测一次加载 >10 万请求、渲染线程卡死）
    this.rectangle = new Cesium.Rectangle(
      Cesium.Math.toRadians(ATLAS_RECT.west), Cesium.Math.toRadians(ATLAS_RECT.south),
      Cesium.Math.toRadians(ATLAS_RECT.east), Cesium.Math.toRadians(ATLAS_RECT.north),
    );
    this.tileDiscardPolicy = undefined;
    this.errorEvent = new Cesium.Event();
    this.credit = new Cesium.Credit('OSM 对照底图 · 本地矢量渲染 (ODbL)');
    this.hasAlpha = true;
    this.ready = true;
    this.readyPromise = Promise.resolve(true);
  }
  getTileCredits() {
    return undefined;
  }
  pickFeatures() {
    return undefined;
  }
  requestImage(x, y, level) {
    const r = ATLAS_RANGE[level];
    if (!r || x < r[0] || x > r[1] || y < r[2] || y > r[3]) return Promise.resolve(atlasBlankTile());
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(atlasBlankTile());
      img.src = `${ATLAS_TILE_BASE}${level}/${x}/${y}.png`;
    });
  }
}

// 桥上车辆模型（scripts/make_vehicles.py 生成，单位为米；导出时已把车头旋转到 glTF +Z，匹配 Cesium 的 Z 向前约定）
const VEHICLE_TYPES = [
  { file: 'car.glb', weight: 28, vmin: 14, vmax: 21 },
  { file: 'car_taxi.glb', weight: 14, vmin: 14, vmax: 21 },
  { file: 'suv.glb', weight: 16, vmin: 14, vmax: 21 },
  { file: 'suv_silver.glb', weight: 14, vmin: 14, vmax: 21 },
  { file: 'bus.glb', weight: 11, vmin: 11, vmax: 16 },
  { file: 'truck.glb', weight: 17, vmin: 10, vmax: 16 },
];

function enuToCart(e, n, u) {
  return Cesium.Cartesian3.fromDegrees(LON0 + e / KX, LAT0 + n / KY, u || 0);
}

/* 3D Tiles 的根变换是原点 (LON0, LAT0, 0) 处的东-北-天切平面：瓦片坐标 (e, n, u) 严格等于该切平面内的
   e·east + n·north + u·up 偏移。距离原点 6 km 处切平面比椭球面高约 3 m，桥上车辆若用 enuToCart 会沉到
   桥面以下，所以车辆用与瓦片完全一致的切平面坐标换算。 */
let enuFrame = null;
const _enuScratch = new Cesium.Cartesian3();
function enuPlaneToCart(e, n, u, result) {
  if (!enuFrame) {
    enuFrame = Cesium.Transforms.eastNorthUpToFixedFrame(Cesium.Cartesian3.fromDegrees(LON0, LAT0, 0));
  }
  _enuScratch.x = e;
  _enuScratch.y = n;
  _enuScratch.z = u;
  return Cesium.Matrix4.multiplyByPoint(enuFrame, _enuScratch, result || new Cesium.Cartesian3());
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
  { id: 'lujiazui', name: '陆家嘴三件套', eye: [980, 1700, 470], tgt: [2540, 850, 250] },
  { id: 'nanpu', name: '南浦 · 卢浦', eye: [-2800, -7600, 900], tgt: [1800, -3300, 60] },
  { id: 'river', name: '黄浦江低空', eye: [1000, -6200, 420], tgt: [6400, 2800, 120] },
  { id: 'changjiang', name: '长江大桥', eye: [23300, 25600, 950], tgt: [25970, 23070, 60] },
  { id: 'space', name: '太空视角', space: true },
  { id: 'cosmos', name: '宇宙视角', cosmos: true },
];
const LOADS = [
  { id: 'l0', name: '仅 L0', sub: '水系 · 驳岸 · 高速骨架（配卫星底图）', sse: 600 },
  { id: 'auto', name: '自动 LOD', sub: '按视距自动细化（默认）', sse: 16 },
  { id: 'max', name: '最高精度', sub: 'L2 全量 + 杨浦大桥精细模型', sse: 1.5 },
];

const KIND_LABEL = {
  reuse: '斜拉桥 · 混凝土主塔',
  cable_H: '斜拉桥 · H 型主塔',
  cable_A: '斜拉桥 · A 型主塔',
  cable_H_double: '双层斜拉桥',
  arch: '提篮式钢箱拱桥',
  cable_ren: '斜拉桥 · 人字主塔',
  truss2: '钢桁架桥',
};

/* 图例 = 可点击图层开关（v29 与模型分层一一对应）：
   all=一键显隐全部模型；imagery=底图；1..10（不含冗余层 8）=瓦片/模型材质类别（COLOR_0.a 编码，着色器 discard）；
   ground=高程分块地块板；nodes=数据库节点标注；veg/lamps/vehicle=独立模型图层 */
const ALL_MODEL_LAYERS = [1, 2, 3, 4, 5, 6, 7, 9, 10];
const ALL_MODEL_MASK = ALL_MODEL_LAYERS.reduce((a, id) => a | (1 << (id - 1)), 0); // 0x37f = 895
const LEGEND = [
  { id: 'all', name: '全部模型 · 一键显隐', color: '#7DD3FC' },
  { id: 'imagery', name: '底图 · 纯色瓦片 / 卫星', color: '#4e9b6c' },
  { id: 1, name: '地面道路 · 路面 / 标线', color: '#c9ced6' },   // 仅地面道路；高架/立交/桥墩在层 5
  { id: 2, name: '跨江大桥 · 含斜拉索 / 钢构', color: '#C63A2C' },
  { id: 3, name: '隧道 · 盾构 / 地道', color: '#8A5BD9' },
  { id: 4, name: '水系 / 驳岸', color: '#2C6D8C' },
  { id: 5, name: '高架 / 立交 · 桥墩', color: '#D3CDC1' },
  { id: 6, name: '普通建筑', color: '#E5DCCB' },
  { id: 7, name: '玻璃高层', color: '#9DB9CD' },
  { id: 9, name: '普通桥梁 · 节点桥', color: '#E06B4F' },
  { id: 10, name: '地标 · 三件套 / 东方明珠', color: '#F4C96A' },
  { id: 'ground', name: '高程地面 · 整块厚板', color: '#8FA3AE' },
  { id: 'nodes', name: '桥隧节点 · 编号名称', color: '#FF8A3D' },
  { id: 'veg', name: '花草树木 · 樱花 / 油菜花', color: '#5FAE58' },
  { id: 'lamps', name: '路灯 · 光锥 LOD', color: '#FFD27A' },
  { id: 'vehicle', name: '桥上车辆', color: '#F2AE3C' },
];
/* v31: 前端开关 ID ↔ 原始模型资产目录 ↔ 平台同名 GLB 目录（与 workspace/tools/layout.py V31_LAYER_SWITCHES 一致） */
const LAYER_ASSET_MAP = {
  1:  { key: '10_Roads_地面道路',          blendDir: 'layers/01_road_道路与高架/assets/10_Roads_地面道路',          glbDir: 'tiles/assets/10_Roads_地面道路' },
  2:  { key: '70_Bridges_跨江大桥',        blendDir: 'layers/04_bridge_桥梁/assets/70_Bridges_跨江大桥',            glbDir: 'tiles/assets/70_Bridges_跨江大桥' },
  3:  { key: '30_Tunnels_隧道',            blendDir: 'layers/03_tunnel_隧道/assets/30_Tunnels_隧道',                glbDir: 'tiles/assets/30_Tunnels_隧道' },
  4:  { key: '50_Water_水系',              blendDir: 'layers/05_water_terrain_水系与地形/assets（ground.blend · water.blend）', glbDir: 'tiles/ground.glb（厚板）· tiles/root.glb（水面）' },
  5:  { key: '15_Viaducts_高架立交',       blendDir: 'layers/01_road_道路与高架/assets/15_Viaducts_高架立交',       glbDir: 'tiles/assets/15_Viaducts_高架立交' },
  6:  { key: '23_NormalBuildings_普通建筑', blendDir: 'layers/02_building_建筑/assets/23_NormalBuildings_普通建筑', glbDir: 'tiles/assets/23_NormalBuildings_普通建筑' },
  7:  { key: '22_GlassHighrise_玻璃高层',  blendDir: 'layers/02_building_建筑/assets/22_GlassHighrise_玻璃高层',    glbDir: 'tiles/assets/22_GlassHighrise_玻璃高层' },
  9:  { key: '74_Bridges_普通桥梁',        blendDir: 'layers/04_bridge_桥梁/assets/74_Bridges_普通桥梁',            glbDir: 'tiles/assets/74_Bridges_普通桥梁' },
  10: { key: '21_Landmarks_地标',          blendDir: 'layers/02_building_建筑/assets/21_Landmarks_地标',            glbDir: 'tiles/assets/21_Landmarks_地标' },
};
const MOON_TINTS = [
  { id: 'cool', name: '冷白', css: '#dbe9ff', rgb: [0.92, 0.96, 1.0] },
  { id: 'warm', name: '暖金', css: '#ffd9a0', rgb: [1.0, 0.84, 0.62] },
  { id: 'silver', name: '银蓝', css: '#a9c8ff', rgb: [0.66, 0.8, 1.0] },
  { id: 'blood', name: '血色', css: '#ff8a75', rgb: [1.0, 0.45, 0.35] },
];

const rootEl = ref(null);
const cesiumEl = ref(null);
const galaxyEl = ref(null);
const theme = ref('day');
const loading = ref(true);
const loadError = ref('');
const loadProgress = ref(0);
const loadMsg = ref('连接 tileset.json …');
const activePreset = ref('bird');
const activeLod = ref('auto');
const leftCollapsed = ref(false);
const rightCollapsed = ref(false);
/* v21: 左右面板可手动拖拽调宽（拖到更窄，双击复位；本地记忆） */
const LEFT_COL_DEFAULT = 222;
const RIGHT_COL_DEFAULT = 226;
const COL_MIN_W = 148;
const COL_MAX_W = 440;
const leftW = ref(LEFT_COL_DEFAULT);
const rightW = ref(RIGHT_COL_DEFAULT);
const descHeld = ref(false);
const DESC_TEXT = 'OSM 真实地理坐标 + 自建纯色瓦片底图（纯色暗海蓝 / 暖白 / 卫星影像，无网格）· 城市四级 LOD + 植被 / 路灯 LOD · 8.3 万条道路 / 285 段真实断面隧道（盾构 + 地道）/ 7 座跨江大桥 · 5.2 万栋建筑 / 4 万株花草树木（含樱花 · 油菜花绿化带）· 整块连续高程地面厚板（顶 2.05 m / 底 0.40 m，岸壁高出水面 1.70 m，不分块）· 建筑分地标 / 玻璃高层 / 普通建筑三组 · 数据库 332 个桥隧节点（独立模型 / 标注序号名称 / 搜索定位高亮 / 隧道透视）· 动态车流与空中航班 · 昼夜日照 / 星空银河 · 图层开关与模型分层一一对应 + 全部模型一键显隐 / 天气奇观 / 地月-太阳系-银河系宇宙尺度';

function clampColW(v) {
  const vw = (typeof window !== 'undefined' ? window.innerWidth : 1440);
  return Math.max(COL_MIN_W, Math.min(COL_MAX_W, vw * 0.42, Math.round(v)));
}
function loadColWidths() {
  try {
    const lw = Number(localStorage.getItem('twin.colW.left'));
    const rw = Number(localStorage.getItem('twin.colW.right'));
    if (Number.isFinite(lw) && lw > 0) leftW.value = clampColW(lw);
    if (Number.isFinite(rw) && rw > 0) rightW.value = clampColW(rw);
  } catch (e) { /* ignore */ }
}
function saveColWidths() {
  try {
    localStorage.setItem('twin.colW.left', String(leftW.value));
    localStorage.setItem('twin.colW.right', String(rightW.value));
  } catch (e) { /* ignore */ }
}
function startColDrag(e, side) {
  if (e.button !== undefined && e.button !== 0) return;
  e.preventDefault();
  const startX = e.clientX;
  const startW = side === 'left' ? leftW.value : rightW.value;
  const move = (ev) => {
    const dx = ev.clientX - startX;
    if (side === 'left') leftW.value = clampColW(startW + dx);
    else rightW.value = clampColW(startW - dx);
  };
  const up = () => {
    window.removeEventListener('mousemove', move);
    window.removeEventListener('mouseup', up);
    document.body.style.userSelect = '';
    document.body.style.cursor = '';
    saveColWidths();
  };
  document.body.style.userSelect = 'none';
  document.body.style.cursor = 'col-resize';
  window.addEventListener('mousemove', move);
  window.addEventListener('mouseup', up);
}
function resetColWidth(side) {
  if (side === 'left') leftW.value = LEFT_COL_DEFAULT;
  else rightW.value = RIGHT_COL_DEFAULT;
  saveColWidths();
}
/* v21: 标题说明 —— 按住显示，松开隐藏 */
function descDown(e) {
  descHeld.value = true;
  try {
    if (e && e.currentTarget && e.pointerId !== undefined) e.currentTarget.setPointerCapture(e.pointerId);
  } catch (err) { /* ignore */ }
}
function descDownKey() {
  descHeld.value = true;
}
function descUp() {
  descHeld.value = false;
}
function onGlobalPointerUp() {
  if (descHeld.value) descHeld.value = false;
}
const vehiclesOn = ref(true);
const lampsOn = ref(true);
const lampCount = ref(0);
const trafficCount = ref(0);
const droneHover = ref(false);
const searchKw = ref('');
const searchInputEl = ref(null);

/* ---------------- v41: 借鉴 utsz-3d 的界面交互（罗盘 / 缩放 / 净屏 / 截图 / 信息） ---------------- */
const cleanScreen = ref(false);
const showInfo = ref(false);
const headingDeg = ref(0);
const infoW = ref(0);
const infoH = ref(0);
const camAlt = ref('—');
let shotPending = false;
watch(cleanScreen, (v) => {
  document.body.classList.toggle('v41-clean', v);
});
function zoomStep(f) {
  if (!viewer || destroyed) return;
  const h = viewer.camera.positionCartographic.height;
  if (f < 1) viewer.camera.zoomIn(h * (1 - f));
  else viewer.camera.zoomOut(h * (f - 1));
}
function resetNorth() {
  if (!viewer || destroyed) return;
  viewer.camera.setView({
    destination: viewer.camera.positionWC,
    orientation: { heading: 0, pitch: viewer.camera.pitch, roll: 0 },
  });
}
function takeShot() {
  if (!viewer || destroyed) return;
  shotPending = true;
  viewer.scene.requestRender();
}
function v41PostFrame(scene) {
  headingDeg.value = Cesium.Math.toDegrees(viewer.camera.heading);
  infoW.value = scene.canvas.width;
  infoH.value = scene.canvas.height;
  const h = viewer.camera.positionCartographic.height;
  camAlt.value = h >= 1000 ? (h / 1000).toFixed(1) + ' km' : Math.round(h) + ' m';
}
function v41Shot(scene) {
  if (!shotPending) return;
  shotPending = false;
  try {
    const url = scene.canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = 'shanghai-twin-' + Date.now() + '.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch (err) {
    console.warn('[digital-twin] screenshot failed', err && err.message);
  }
}
const searchResults = ref([]);
const searchOpen = ref(false);
const dbBridges = ref([]);
const dbBridgeTotal = ref(0);
const sunCycle = ref(true);
const cycleSpeed = ref(0.07);
const shadowsOn = ref(true);
const basemapOn = ref(true);
const basemapStyle = ref('map');     // v32: 默认「标准对照地图」（本地矢量瓦片，WGS-84 与模型逐点对齐）
const vegOn = ref(true);
const groundOn = ref(true);
// v14: 高程地面板块（OSM 河道/陆地/海岸线原边界 + 地面道路切割出的 7,162 个独立板块，数据来自 tiles/ground.json）
const groundBlocks = ref([]);         // [[id, x, y, area, z, h], ...]：id 板块编号 · z 板顶标高(m) · h 实测平均海拔(m)
const hiddenBlocks = ref(new Set());  // 已隐藏的板块编号（单块开关）
const activeBlockId = ref(0);         // 当前选中高亮的板块编号
const blockPageIdx = ref(0);          // 板块列表分页
const blockKw = ref('');              // 板块编号跳转输入
const nodesOn = ref(true);          // v11: 数据库桥隧节点标注（序号 + 名称 + 点位）总开关
const sceneNodes = ref([]);         // v11: tiles/scene_nodes.json 全部 332 个桥隧节点
const activeNode = ref(null);       // v11: 当前搜索/点击选中的数据库节点（信息卡 + 高亮）
const tunnelXray = ref(false);      // v11: 隧道透视模式（仅显示隧道层 + 高亮当前隧道）
const vegCount = ref(0);
const effectsOn = ref(true);
const layerMask = ref(ALL_MODEL_MASK);
const planesOn = ref(true);
const planeCount = ref(0);
const moonUi = reactive({ strength: 1.0, tint: 'cool', el: '–', az: '–' });
const weatherUi = reactive({ weather: 'clear', weatherName: '晴朗', event: 'none', eventName: '无' });
const cosmosUi = reactive({ active: false, level: '地月系', dist: '', era: '', daysPerSec: 0.4, preset: 'moon' });
const speedLabel = computed(() => (cycleSpeed.value / 0.07).toFixed(1) + '×');
const basemapLabel = computed(() => {
  const b = BASEMAPS.find((x) => x.id === basemapStyle.value);
  return b ? b.sub : '自建纯色瓦片';
});
const spaceUi = reactive({ inSpace: false });
const timeUi = reactive({ hour: 14.4, label: '14:24', sunEl: '40', sunAz: '232' });
const skyUi = reactive({ sunX: 50, sunY: 20, golden: 0 });
const droneUi = reactive({
  active: false, mode: 'docked', view: false, pick: false,
  alt: '0.0', spd: '0.0', yaw: '0', stateText: '待命', msg: '点击场景中的无人机可先聚焦，再点「起飞」',
});
const bridges = ref([]);
const hoverBridge = ref(null);
const activeBridge = ref('');
const tip = reactive({ x: 0, y: 0 });
const stats = reactive({ ready: 0, tris: '0', sse: 16, fps: '–', lv: [0, 0, 0, 0], lodText: '加载中' });

const currentBridge = computed(() => bridges.value.find((b) => b.key === activeBridge.value) || null);
const tunnelCount = computed(() => (sceneNodes.value || []).filter((n) => n.is_tunnel).length);
/* v14: 高程地面板块列表（分页 60 块/页，编号搜索可直达任意板块） */
const BLOCK_PAGE_SIZE = 60;
const blockTotal = computed(() => groundBlocks.value.length);
const shownBlockCount = computed(() => Math.max(0, groundBlocks.value.length - hiddenBlocks.value.size));
const blockPageCount = computed(() => Math.max(1, Math.ceil(groundBlocks.value.length / BLOCK_PAGE_SIZE)));
const blockPage = computed(() => {
  const lo = blockPageIdx.value * BLOCK_PAGE_SIZE;
  return groundBlocks.value.slice(lo, lo + BLOCK_PAGE_SIZE).map((b) => ({ id: b[0], x: b[1], y: b[2], area: b[3], z: b[4], h: b[5] }));
});
const activeBlock = computed(() => {
  const id = activeBlockId.value;
  if (!id) return null;
  const hit = groundBlocks.value.find((r) => r[0] === id);
  return hit ? { id: hit[0], x: hit[1], y: hit[2], area: hit[3], z: hit[4], h: hit[5] } : null;
});

let viewer = null;
let tileset = null;
let imageryLayer = null;
let preRenderHandler = null;
let postRenderHandler = null;
let resizeObserver = null;
let destroyed = false;
let trafficDS = null;
let traffic = [];
let trafficShown = true;
let lastTrafficT = 0;
let nightShader = null;
let gradeStage = null; // v9 电影级调色（对比 / 饱和 / 暖冷分离 / 暗角）
let lampCollection = null;
let lampShown = true;
let droneDS = null;
let droneEntity = null;
let droneLastT = 0;
let droneHudT = 0;
let droneDrag = null;
let _invEnu = null;
let atmosphere = null;
let weather = null;
let cosmos = null;
let effectsSaved = null;
let poolWarm = null;
let poolLandmarks = [];
let landmarkModel = null;
let lampTileset = null;
let vegTileset = null;
let groundModel = null;
// v11: 数据库桥隧节点
let nodeDS = null;            // 节点标注（点位 + 序号名称标签）CustomDataSource
let nodeModel = null;         // tiles/nodes_bridges.glb（285 座节点桥合并模型）
let nodeOverlay = null;       // 选中节点时加载的独立模型（高亮着色）
let nodeOverlayUrl = '';
let xraySaved = null;         // 进入隧道透视前的图层状态
let nodeLabelT = 0;
let earthSpaceLayers = [];
let earthSpaceToken = 0;
let galaxyBg = null;
let planeDS = null;
let flights = [];

/* ---------------- 日间 / 夜间外观参数 ---------------- */
const THEME_CFG = {
  day: {
    intensity: 3.0,
    color: [1.0, 0.975, 0.93],
    ibl: 1.02,
    bloom: false,
    // v9: 电影级调色 —— 更通透的对比、更饱满的日照色彩、暖高光/冷暗部与轻微暗角
    grade: { contrast: 1.10, saturation: 1.16, vignette: 0.22, lift: [0.006, 0.008, 0.012], gain: [1.035, 1.012, 0.968] },
    // 卫星底图：日间略提亮、提饱和，贴近真实航拍观感
    imagery: { brightness: 1.05, contrast: 1.06, saturation: 1.12, gamma: 1.0, hue: 0.0 },
  },
  night: {
    intensity: 0.12,
    color: [0.58, 0.7, 1.0],
    ibl: 0.15, // 模型环境光（IBL）在夜间压暗，只留路网 / 桥梁 / 玻璃地标的发光材质与微弱月光
    bloom: true,
    grade: { contrast: 1.07, saturation: 1.08, vignette: 0.32, lift: [0.003, 0.005, 0.010], gain: [0.985, 1.0, 1.045] },
    // 卫星底图：夜间压暗成深蓝夜色，只保留城市轮廓，让发光路网与桥梁成为主角
    imagery: { brightness: 0.17, contrast: 1.12, saturation: 0.42, gamma: 1.12, hue: 0.55 },
  },
};

function applyTheme() {
  if (!viewer) return;
  const eff = effectsOn.value;
  const t = eff ? theme.value : 'day';
  const cfg = eff
    ? THEME_CFG[t] || THEME_CFG.day
    : { intensity: 1, color: [1, 1, 1], ibl: 1.0, bloom: false, grade: null, imagery: { brightness: 1, contrast: 1, saturation: 1, gamma: 1, hue: 0 } };
  const scene = viewer.scene;
  // 光照强度/色温由 twinAtmosphere 按太阳高度与昼夜实时驱动
  if (atmosphere) atmosphere.setTheme(t);
  if (scene.postProcessStages && scene.postProcessStages.bloom) {
    scene.postProcessStages.bloom.enabled = eff && cfg.bloom && !spaceUi.inSpace;
  }
  if (gradeStage) {
    const g = cfg.grade;
    gradeStage.enabled = !!g && !cosmosUi.active && !spaceUi.inSpace;
    if (g) {
      gradeStage.uniforms.u_contrast = g.contrast;
      gradeStage.uniforms.u_sat = g.saturation;
      gradeStage.uniforms.u_vig = g.vignette;
      gradeStage.uniforms.u_lift = new Cesium.Cartesian3(g.lift[0], g.lift[1], g.lift[2]);
      gradeStage.uniforms.u_gain = new Cesium.Cartesian3(g.gain[0], g.gain[1], g.gain[2]);
    }
  }
  // 底图调色（ImageryLayer 独立于模型光照）：卫星影像走 THEME_CFG，自建纯色瓦片走 SOLID_LOOK
  applyImageryLook(t, !eff);
  if (scene.globe) {
    // 底图瓦片加载前 / 失败时的地球底色：与当前底图风格一致（浅色底图不再先闪一块深蓝，普通地图在瓦片未到时也是浅色）
    const st = SOLID_STYLE[basemapStyle.value];
    const lightBase = basemapStyle.value === 'map' ? '#e6e2d9' : (st ? st.base : '#0d2233');
    scene.globe.baseColor = Cesium.Color.fromCssColorString(eff && t === 'night' ? '#030b18' : lightBase);
  }
  // 3D Tiles 的 PBR 模型同时受环境光（IBL）与场景平行光影响：夜间把 IBL 系数压低，城市才会真正入夜
  const fac = tileset && tileset.imageBasedLighting && tileset.imageBasedLighting.imageBasedLightingFactor;
  if (fac && typeof fac.x === 'number') {
    fac.x = cfg.ibl;
    fac.y = cfg.ibl;
  }
  if (nightShader) {
    nightShader.setUniform('u_night', eff && t === 'night' ? 1.0 : 0.0);
    nightShader.setUniform('u_fx', eff ? 1.0 : 0.0);
    nightShader.setUniform('u_mapstyle', MAPSTYLE_CODE[basemapStyle.value] ?? 0);
    pushLayerMask();
    applyMoonGlow();
  }
  updateLampVisibility();
}

function applyImageryLook(t, neutral) {
  if (!imageryLayer) return;
  let adj;
  if (neutral) {
    adj = { brightness: 1, contrast: 1, saturation: 1, gamma: 1, hue: 0 };
  } else if (basemapStyle.value === 'sat') {
    adj = THEME_CFG[t].imagery;
  } else {
    const st = SOLID_LOOK[basemapStyle.value] || SOLID_LOOK.tech;
    adj = st[t] || st.day;
  }
  imageryLayer.brightness = adj.brightness;
  imageryLayer.contrast = adj.contrast;
  imageryLayer.saturation = adj.saturation;
  imageryLayer.gamma = adj.gamma;
  imageryLayer.hue = adj.hue;
}

function flyTo(eye, tgt, duration = 1.6) {
  if (!viewer) return;
  const e = enuToCart(eye[0], eye[1], eye[2]);
  const t = enuToCart(tgt[0], tgt[1], tgt[2]);
  const dir = Cesium.Cartesian3.normalize(Cesium.Cartesian3.subtract(t, e, new Cesium.Cartesian3()), new Cesium.Cartesian3());
  const up = Cesium.Cartesian3.normalize(e, new Cesium.Cartesian3());
  viewer.camera.flyTo({ destination: e, orientation: { direction: dir, up }, duration });
}

function flyToSpace(duration = 2.8) {
  if (!viewer) return;
  const C = Cesium;
  // 相机位于东经 100°、北纬 8° 上空 2.15 万公里，正对地球中心：整个 3D 地球 + 星空/银河同框
  const dest = C.Cartesian3.fromDegrees(100, 8, 3.3e7);
  const dir = C.Cartesian3.normalize(C.Cartesian3.negate(dest, new C.Cartesian3()), new C.Cartesian3());
  const zAxis = C.Cartesian3.UNIT_Z;
  const up = C.Cartesian3.normalize(
    C.Cartesian3.subtract(zAxis, C.Cartesian3.multiplyByScalar(dir, C.Cartesian3.dot(dir, zAxis), new C.Cartesian3()), new C.Cartesian3()),
    new C.Cartesian3()
  );
  viewer.camera.flyTo({ destination: dest, orientation: { direction: dir, up }, duration });
}

function goPreset(p) {
  activePreset.value = p.id;
  activeBridge.value = '';
  if (activeNode.value) clearNode();
  if (p.cosmos) {
    if (cosmos && cosmos.active) cosmos.exit(false);
    enterCosmos();
    return;
  }
  if (cosmos && cosmos.active) cosmos.exit(false);
  if (p.space) {
    // 太空视角：先挂载本地 NASA 地球贴图 + 银河背景，再飞相机到太空（否则只有一个深色球体，看不到 3D 地球）
    handleSpace(true);
    flyToSpace();
    return;
  }
  handleSpace(false);
  flyTo(p.eye, p.tgt);
}

function setLod(l) {
  activeLod.value = l.id;
  stats.sse = l.sse;
  if (tileset) tileset.maximumScreenSpaceError = l.sse;
}

function setTheme(t) {
  if (!effectsOn.value) {
    // 总开关处于「默认渲染」时点击日/夜：先恢复效果再切换
    setEffects(true).then(() => setTheme(t));
    return;
  }
  theme.value = t;
  if (atmosphere) {
    // 手动切换昼夜：暂停日照循环并跳到对应时刻（日间 15:24 / 夜间 21:36）
    if (sunCycle.value) {
      sunCycle.value = false;
      atmosphere.setCycle(false);
    }
    atmosphere.setHour(t === 'night' ? 21.6 : 15.4);
    atmosphere.setTheme(t);
  }
  applyTheme();
}

function handleAutoTheme(t) {
  if (theme.value === t) return;
  theme.value = t;
  applyTheme();
}

function onAtmosTime(h, el, az, sky) {
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  timeUi.hour = Math.round(h * 100) / 100;
  timeUi.label = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  timeUi.sunEl = el.toFixed(0);
  timeUi.sunAz = az.toFixed(0);
  if (sky) {
    skyUi.sunX = sky.sunX;
    skyUi.sunY = sky.sunY;
    skyUi.golden = sky.golden;
    if (sky.moonEl != null) {
      moonUi.el = Number(sky.moonEl).toFixed(0);
      moonUi.az = Number(sky.moonAz || 0).toFixed(0);
    }
  }
}

/* 黄昏暖色霞光：跟随太阳屏幕位置的径向渐变叠加（日间低太阳角自动增强，夜间关闭） */
const skyFxStyle = computed(() => {
  const g = skyUi.golden;
  if (theme.value !== 'day' || !effectsOn.value || cosmosUi.active) return { opacity: 0 };
  const a = 0.10 + 0.80 * g;
  const x = skyUi.sunX.toFixed(1);
  const y = skyUi.sunY.toFixed(1);
  return {
    opacity: 1,
    background:
      `radial-gradient(ellipse 66% 56% at ${x}% ${y}%, rgba(255,206,128,${Math.min(0.95, a).toFixed(3)}) 0%, ` +
      `rgba(255,158,108,${Math.min(0.9, a * 0.70).toFixed(3)}) 24%, rgba(255,124,146,${Math.min(0.8, a * 0.34).toFixed(3)}) 46%, rgba(255,124,146,0) 70%), ` +
      `linear-gradient(180deg, rgba(255,170,120,0) 44%, rgba(255,142,116,${Math.min(0.8, a * 0.42).toFixed(3)}) 100%)`,
  };
});

/* v21: 太空视角真实地球 —— 本地 NASA 昼面 / 夜面灯光 / 云层三套贴图，真实昼夜晨昏线，无大气辉光 */
function clearSpaceEarth() {
  earthSpaceToken += 1;
  if (viewer) {
    for (const l of earthSpaceLayers) {
      try { viewer.imageryLayers.remove(l, true); } catch (e) { /* ignore */ }
    }
  }
  earthSpaceLayers = [];
}
async function addSpaceEarth() {
  if (!viewer) return;
  clearSpaceEarth();
  const token = earthSpaceToken;
  const C = Cesium;
  const texBase = `${BASE}textures/earth/`;
  try {
    const [dayP, nightP, cloudP] = await Promise.all([
      C.SingleTileImageryProvider.fromUrl(`${texBase}day.jpg`, { credit: new C.Credit('NASA Blue Marble · Visible Earth') }),
      C.SingleTileImageryProvider.fromUrl(`${texBase}night.jpg`, { credit: new C.Credit('NASA Earth at Night · Visible Earth') }),
      C.SingleTileImageryProvider.fromUrl(`${texBase}clouds.png`, { credit: new C.Credit('NASA Cloud Composite · Visible Earth') }),
    ]);
    if (token !== earthSpaceToken || !spaceUi.inSpace || !viewer || destroyed) return;
    // 底层：昼面真实卫星色
    const dayL = viewer.imageryLayers.addImageryProvider(dayP);
    dayL.brightness = 1.06;
    dayL.contrast = 1.06;
    dayL.saturation = 1.08;
    dayL.gamma = 1.0;
    // 夜面：城市灯光（白天透明，夜晚显示并提亮）
    const nightL = viewer.imageryLayers.addImageryProvider(nightP);
    nightL.dayAlpha = 0.0;
    nightL.nightAlpha = 1.0;
    nightL.brightness = 2.5;
    nightL.contrast = 1.18;
    nightL.saturation = 1.28;
    nightL.gamma = 0.92;
    nightL.color = C.Color.fromCssColorString('#fff0d2');
    // 云层：白天可见，夜间极淡
    const cloudL = viewer.imageryLayers.addImageryProvider(cloudP);
    cloudL.dayAlpha = 0.78;
    cloudL.nightAlpha = 0.035;
    cloudL.brightness = 1.04;
    cloudL.saturation = 0.0;
    earthSpaceLayers = [dayL, nightL, cloudL];
  } catch (err) {
    console.warn('[digital-twin] local earth texture failed', err && err.message ? err.message : err);
  }
}

function handleSpace(sp) {
  spaceUi.inSpace = !!sp;
  if (!viewer) return;
  // 太空视角：本地真实地球贴图 + 银河背景；返回地面视角后移除，地面仍用自建纯色瓦片底图
  if (spaceUi.inSpace) {
    addSpaceEarth();
    if (!galaxyBg && galaxyEl.value) galaxyBg = createGalaxyBackdrop(galaxyEl.value);
    if (galaxyBg) galaxyBg.setActive(!cosmosUi.active);
  } else {
    clearSpaceEarth();
    if (galaxyBg) galaxyBg.setActive(false);
  }
  applyTheme();
}

function toggleCycle() {
  sunCycle.value = !sunCycle.value;
  if (atmosphere) atmosphere.setCycle(sunCycle.value);
}

function onHourInput(e) {
  const v = Number(e.target.value);
  if (!Number.isFinite(v)) return;
  if (sunCycle.value) {
    sunCycle.value = false;
    if (atmosphere) atmosphere.setCycle(false);
  }
  if (atmosphere) atmosphere.setHour(v);
}

/* ---------------- v6：图例图层开关 / 渲染控制 / 月亮 / 速度 / 天气 / 飞机 / 宇宙 ---------------- */
const allModelsOn = computed(() =>
  (layerMask.value & ALL_MODEL_MASK) === ALL_MODEL_MASK &&
  groundOn.value && vegOn.value && lampsOn.value && vehiclesOn.value);
function layerOn(it) {
  if (it.id === 'all') return allModelsOn.value;
  if (it.id === 'imagery') return basemapOn.value;
  if (it.id === 'vehicle') return vehiclesOn.value;
  if (it.id === 'veg') return vegOn.value;
  if (it.id === 'lamps') return lampsOn.value;
  if (it.id === 'ground') return groundOn.value;
  if (it.id === 'nodes') return nodesOn.value;
  return !!(layerMask.value & (1 << (it.id - 1)));
}
function pushLayerMask() {
  if (nightShader) nightShader.setUniform('u_layers', layerMask.value);
  // 三件套精细地标由独立 landmarks.glb 渲染（COLOR_0.a=1.0，不受着色器 discard），随层 10 同步显隐
  if (landmarkModel) landmarkModel.show = !!(layerMask.value & (1 << 9));
}
function toggleAllModels(force) {
  const on = force === undefined ? !allModelsOn.value : !!force;
  layerMask.value = on ? ALL_MODEL_MASK : 0;
  setGround(on);
  setVeg(on);
  setLamps(on);
  setVehicles(on);
  pushLayerMask();
}
function toggleLayer(it) {
  if (it.id === 'all') {
    toggleAllModels();
    return;
  }
  if (it.id === 'imagery') {
    setBasemap(!basemapOn.value);
    return;
  }
  if (it.id === 'vehicle') {
    setVehicles(!vehiclesOn.value);
    return;
  }
  if (it.id === 'veg') {
    setVeg(!vegOn.value);
    return;
  }
  if (it.id === 'lamps') {
    setLamps(!lampsOn.value);
    return;
  }
  if (it.id === 'ground') {
    setGround(!groundOn.value);
    return;
  }
  if (it.id === 'nodes') {
    setNodeLabels(!nodesOn.value);
    return;
  }
  layerMask.value ^= 1 << (it.id - 1);
  pushLayerMask();
}
function setBasemap(on) {
  basemapOn.value = !!on;
  if (imageryLayer) imageryLayer.show = basemapOn.value;
}
/* v12: 底图多套 —— 自建纯色瓦片（暖白 / 浅蓝 / 浅黄 / 浅紫 / 暗海蓝）+ 普通地图瓦片 + 卫星影像；切换时只重建 ImageryLayer */
function buildBasemapLayer(id) {
  if (id === 'sat') {
    const p = new Cesium.UrlTemplateImageryProvider({
      url: IMAGERY_URL,
      maximumLevel: 19,
      credit: new Cesium.Credit('Esri, Maxar, Earthstar Geographics'),
    });
    p.errorEvent.addEventListener((err) => {
      console.warn('[digital-twin] imagery tile failed', err && err.message ? err.message : err);
    });
    return viewer.imageryLayers.addImageryProvider(p);
  }
  if (id === 'map') {
    return viewer.imageryLayers.addImageryProvider(new AtlasTileProvider());
  }
  return viewer.imageryLayers.addImageryProvider(new SolidTileProvider(id));
}
function setBasemapStyle(id) {
  if (!viewer || destroyed || !BASEMAPS.some((b) => b.id === id)) return;
  if (id === basemapStyle.value && imageryLayer) return;
  const old = imageryLayer;
  basemapStyle.value = id;
  imageryLayer = buildBasemapLayer(id);
  imageryLayer.show = basemapOn.value;
  if (old) viewer.imageryLayers.remove(old, true);
  for (const l of earthSpaceLayers) { try { viewer.imageryLayers.raiseToTop(l); } catch (e) { /* ignore */ } }
  applyTheme();
  window.__twinBasemap = { style: basemapStyle.value, layer: imageryLayer };
}
function setVeg(on) {
  vegOn.value = !!on;
  if (vegTileset) vegTileset.show = vegOn.value;
}
function setGround(on) {
  groundOn.value = !!on;
  if (groundModel) groundModel.show = groundOn.value;
}

/* ---------------- v14：高程地面板块块表纹理 / 单块开关 / 选中高亮 / 编号定位 ----------------
 * ground.glb 的 g_land 顶点色 COLOR_0 = (0.97, 1.0, 板块编号/65536, 层码)：b 通道即板块编号（1..7162）。
 * 块表纹理 u_blockMap = 2048×4 RGBA8（8192 像素 ≥ 7162 块，NEAREST + CLAMP）：
 *   R = 1 可见 / 0 已隐藏（单块开关 → 片元 discard）  G = 1 选中高亮  B = 实测海拔归一化  A = 1
 * 每次开关 / 选中重建 32 KB 块表并经 CustomShader.setUniform 替换（TextureManager 下一帧上传）。 */
const BLOCK_TEX_W = 2048;
const BLOCK_TEX_H = 4;
const BLOCK_TEX_N = BLOCK_TEX_W * BLOCK_TEX_H; // 8192 ≥ 7162
const BLOCK_H_LO = 2.4;   // 与 build_ground.py H_LO 一致（m）
const BLOCK_H_HI = 5.2;   // 与 build_ground.py H_HI 一致（m）
let blockTexSyncs = 0;

function makeBlockTexture() {
  const data = new Uint8Array(BLOCK_TEX_N * 4);
  for (let p = 0; p < BLOCK_TEX_N; p += 1) {
    data[p * 4] = 255;        // R 默认可见
    data[p * 4 + 3] = 255;    // A
  }
  const hid = hiddenBlocks.value;
  const act = activeBlockId.value;
  for (const b of groundBlocks.value) {
    const p = b[0];
    if (!(p > 0) || p >= BLOCK_TEX_N) continue;
    data[p * 4] = hid.has(p) ? 0 : 255;
    data[p * 4 + 1] = p === act ? 255 : 0;
    const hn = (b[5] - BLOCK_H_LO) / (BLOCK_H_HI - BLOCK_H_LO);
    data[p * 4 + 2] = Math.round(Math.max(0, Math.min(1, hn)) * 255);
  }
  return new Cesium.TextureUniform({
    typedArray: data,
    width: BLOCK_TEX_W,
    height: BLOCK_TEX_H,
    pixelFormat: Cesium.PixelFormat.RGBA,
    pixelDatatype: Cesium.PixelDatatype.UNSIGNED_BYTE,
    minificationFilter: Cesium.TextureMinificationFilter.NEAREST,
    magnificationFilter: Cesium.TextureMagnificationFilter.NEAREST,
    repeat: false,
  });
}

function syncBlockTexture() {
  if (nightShader) {
    nightShader.setUniform('u_blockMap', makeBlockTexture());
    blockTexSyncs += 1;
  }
  if (viewer && viewer.scene && viewer.scene.requestRender) viewer.scene.requestRender();
}

function blockRow(id) {
  const nid = Number(id);
  if (!Number.isFinite(nid) || nid < 1) return null;
  const hit = groundBlocks.value.find((r) => r[0] === nid);
  return hit ? { id: hit[0], x: hit[1], y: hit[2], area: hit[3], z: hit[4], h: hit[5] } : null;
}

// 单块显示 / 隐藏（on=true 显示）
function setBlockVisible(id, on) {
  const nid = Number(id);
  if (!Number.isFinite(nid) || nid < 1 || nid > groundBlocks.value.length) return;
  const next = new Set(hiddenBlocks.value);
  if (on) next.delete(nid);
  else next.add(nid);
  hiddenBlocks.value = next;
  syncBlockTexture();
}
function toggleBlock(id) {
  setBlockVisible(id, hiddenBlocks.value.has(Number(id)));
}
// 全部显示 / 全部隐藏
function toggleAllBlocks(on) {
  if (on) hiddenBlocks.value = new Set();
  else hiddenBlocks.value = new Set(groundBlocks.value.map((b) => b[0]));
  syncBlockTexture();
}
// 选中高亮（选中被隐藏的板块时自动恢复显示；传 0 / null 取消选中）
function selectBlock(id) {
  const nid = id && typeof id === 'object' ? Number(id.id) : Number(id);
  if (!nid || !Number.isFinite(nid)) {
    activeBlockId.value = 0;
    syncBlockTexture();
    return null;
  }
  const b = blockRow(nid);
  if (!b) return null;
  if (hiddenBlocks.value.has(nid)) {
    const next = new Set(hiddenBlocks.value);
    next.delete(nid);
    hiddenBlocks.value = next;
  }
  activeBlockId.value = nid;
  blockPageIdx.value = Math.floor((nid - 1) / BLOCK_PAGE_SIZE);
  syncBlockTexture();
  return b;
}
// 选中 + 相机飞至该板块上空
function focusBlock(b) {
  const row = !b ? null : typeof b === 'object' ? b : blockRow(b);
  const hit = row ? selectBlock(row.id ?? row) : null;
  if (!hit || !viewer) return;
  const r = Math.max(95, Math.min(30000, Math.sqrt(Math.max(1, hit.area || 0)) * 2.2));
  activePreset.value = '';
  activeBridge.value = '';
  flyTo([hit.x - r * 0.45, hit.y - r * 0.8, hit.z + r * 0.72], [hit.x, hit.y, hit.z], 1.5);
}
// 编号输入框直达（"5123" / "#5123" 均可）
function jumpBlock() {
  const digits = String(blockKw.value || '').replace(/[^0-9]/g, '');
  const nid = Number(digits);
  if (!nid || nid < 1 || nid > groundBlocks.value.length) return;
  focusBlock(nid);
}

const GROUND_JSON_URL = `${BASE}tiles/ground.json`;
function loadGroundBlocks() {
  if (!viewer || destroyed) return;
  fetch(GROUND_JSON_URL)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((d) => {
      if (destroyed) return;
      const list = Array.isArray(d && d.blocks) ? d.blocks : [];
      groundBlocks.value = list;
      blockPageIdx.value = 0;
      window.__twinGroundMeta = {
        version: d.version || '',
        counts: d.counts || null,
        h_stats_m: d.h_stats_m || null,
        slab_z_top: d.slab_z_top,
        slab_z_low: d.slab_z_low,
        blocks: list.length,
      };
      syncBlockTexture();
    })
    .catch((err) => console.warn('[digital-twin] ground blocks load failed', err && err.message));
}
function setShadows(on) {
  shadowsOn.value = !!on;
  if (viewer) viewer.scene.shadowMap.enabled = shadowsOn.value && effectsOn.value;
}
function setPlanes(on) {
  planesOn.value = !!on;
  if (planeDS) planeDS.show = planesOn.value;
}
function onSpeedInput(e) {
  const v = Number(e.target.value);
  if (!Number.isFinite(v)) return;
  cycleSpeed.value = v;
  if (atmosphere) atmosphere.setSpeed(v);
}
function applyMoonGlow() {
  if (!nightShader) return;
  const c = MOON_TINTS.find((x) => x.id === moonUi.tint) || MOON_TINTS[0];
  const k = 0.030 * (0.25 + 0.75 * moonUi.strength) * (effectsOn.value ? 1 : 0);
  nightShader.setUniform('u_moon', new Cesium.Cartesian3(c.rgb[0] * k, c.rgb[1] * k, c.rgb[2] * k));
}
function applyMoon() {
  const c = MOON_TINTS.find((x) => x.id === moonUi.tint) || MOON_TINTS[0];
  if (atmosphere) atmosphere.setMoon({ strength: moonUi.strength, color: c.rgb });
  applyMoonGlow();
}
function onMoonStrength(e) {
  const v = Number(e.target.value);
  if (!Number.isFinite(v)) return;
  moonUi.strength = v;
  applyMoon();
}
function setMoonTint(c) {
  moonUi.tint = c.id;
  applyMoon();
}
/* 总效果开关：关闭 → 暂停日照、隐藏云/鸟/太阳/月亮、关阴影与 Bloom、关夜景着色器与光晕/光池、
   底图恢复原色、关闭天气特效，整场景回到「无特效默认渲染」；重新打开时恢复之前的时刻与主题 */
async function setEffects(on) {
  const next = !!on;
  if (next === effectsOn.value) return;
  const scene = viewer ? viewer.scene : null;
  if (next) {
    effectsOn.value = true;
    if (atmosphere) {
      atmosphere.setEffects(true);
      if (effectsSaved) {
        sunCycle.value = effectsSaved.cycle;
        atmosphere.setCycle(effectsSaved.cycle);
        atmosphere.setHour(effectsSaved.hour);
        effectsSaved = null;
      }
    }
    if (weather) weather.setEnabled(true);
    if (scene) scene.shadowMap.enabled = shadowsOn.value;
    applyTheme();
    return;
  }
  effectsOn.value = false;
  if (weather) weather.setEnabled(false);
  if (atmosphere) {
    effectsSaved = { hour: atmosphere.hour, cycle: sunCycle.value, theme: theme.value };
    sunCycle.value = false;
    atmosphere.setCycle(false);
    atmosphere.setEffects(false);
    atmosphere.setHour(12.2);
  }
  theme.value = 'day';
  if (scene) scene.shadowMap.enabled = false;
  applyTheme();
  if (atmosphere) atmosphere.setHour(12.2);
  applyTheme();
}
function setWeather(id) {
  if (!weather) return;
  if (!effectsOn.value) setEffects(true);
  weather.setWeather(id);
  weatherUi.weather = id;
  const w = WEATHERS.find((x) => x.id === id);
  weatherUi.weatherName = w ? w.name : id;
}
function setWeatherEvent(id) {
  if (!weather) return;
  if (!effectsOn.value) setEffects(true);
  weather.setEvent(id);
  weatherUi.event = id;
  const ev = EVENTS.find((x) => x.id === id);
  weatherUi.eventName = ev ? ev.name : id;
}
function initWeather() {
  if (!viewer || !rootEl.value) return;
  weather = createWeather({
    viewer,
    enuToCart: (e, n, u) => enuToCart(e, n, u),
    rootEl: rootEl.value,
    skyBase: `${BASE}sky/`,
    onCloudSpeed: (mul) => {
      if (atmosphere) atmosphere.setCloudSpeedMul(mul);
    },
    onInfo: (st) => {
      weatherUi.weather = st.weather;
      weatherUi.event = st.event;
      const w = WEATHERS.find((x) => x.id === st.weather);
      weatherUi.weatherName = w ? w.name : st.weather;
    },
  });
  window.__twinWeather = weather;
}
/* ---------------- 宇宙尺度 ---------------- */
function handleCosmos(active, info) {
  cosmosUi.active = active;
  if (galaxyBg) galaxyBg.setActive(!!active ? false : spaceUi.inSpace);
  if (active && info) {
    cosmosUi.level = info.level;
    cosmosUi.dist = info.dist;
    cosmosUi.era = info.era;
    cosmosUi.daysPerSec = info.daysPerSec;
  }
}
function initCosmos() {
  if (!rootEl.value) return;
  cosmos = createCosmos({
    rootEl: rootEl.value,
    skyBase: `${BASE}sky/`,
    getSpeed: () => cycleSpeed.value,
    getDays: () => {
      const h = atmosphere ? atmosphere.hour : 14.4;
      const ms = Date.UTC(2026, 8, 23, 0, 0, 0) + (h - 8) * 3600 * 1000;
      return (ms - Date.UTC(2000, 0, 1, 12, 0, 0)) / 86400000;
    },
    onState: handleCosmos,
    onExit: () => {
      activePreset.value = 'space';
      flyToSpace(1.1);
    },
  });
  window.__twinCosmos = cosmos;
}
function enterCosmos(km) {
  if (!cosmos || cosmos.active) return;
  if (droneS.view) droneToggleView();
  if (weatherUi.weather !== 'clear' || weatherUi.event !== 'none') {
    // 宇宙尺度下天气叠加层无意义：暂时收起
    weather.setWeather('clear');
    weather.setEvent('none');
    weatherUi.weather = 'clear';
    weatherUi.weatherName = '晴朗';
    weatherUi.event = 'none';
  }
  cosmosUi.preset = km ? '' : 'moon';
  activePreset.value = 'cosmos';
  activeBridge.value = '';
  cosmos.enter(km || 6.5e4);
}
function cosmosExit() {
  if (cosmos) cosmos.exit(true);
}
function cosmosGo(kind) {
  const map = { moon: 6.5e4, orbit: 2.6e6, inner: 4.2e8, solar: 6.5e9, galaxy: 1.9e18 };
  if (!cosmos) return;
  cosmosUi.preset = kind;
  cosmos.zoomTo(map[kind] || map.moon);
}
function onCesiumWheel(e) {
  if (!cosmos || cosmos.active) return;
  if (!viewer || e.deltaY <= 0) return;
  const h = viewer.camera.positionCartographic.height;
  // 一路缩小：先停在太空地球视角（2.15 万公里，可看完整 3D 地球），
  // 已在太空地球时继续向外缩小才无缝进入宇宙视角（地月系 → 太阳系 → 银河系）。
  if (h > 2.9e7) {
    if (spaceUi.inSpace) enterCosmos();
    return;
  }
}
/* ---------------- 空中航班 ---------------- */
const FLIGHT_ROUTES = [
  { cx: 2600, cy: 900, rx: 2100, ry: 1500, alt: 980, w: 0.045, ph: 0.0, scale: 2.3 },
  { cx: 2600, cy: 900, rx: 2800, ry: 1900, alt: 1250, w: -0.035, ph: 2.1, scale: 2.6 },
  { cx: 1000, cy: -1800, rx: 2600, ry: 1700, alt: 760, w: 0.052, ph: 1.1, scale: 2.2 },
  { cx: 6200, cy: 3000, rx: 1900, ry: 1200, alt: 860, w: 0.055, ph: 3.4, scale: 2.2 },
  { cx: 2500, cy: 1200, rx: 3200, ry: 2300, alt: 1520, w: 0.03, ph: 4.2, scale: 2.9 },
  { cx: -2500, cy: -5200, rx: 2400, ry: 1500, alt: 820, w: 0.048, ph: 5.0, scale: 2.3 },
];
function flightState(f, t) {
  const a = f.ph + t * f.w;
  const e = f.cx + Math.cos(a) * f.rx;
  const n = f.cy + Math.sin(a) * f.ry;
  const tx = -Math.sin(a) * f.rx * f.w;
  const ty = Math.cos(a) * f.ry * f.w;
  const u = f.alt + Math.sin(a * 2 + f.ph) * 12;
  return { e, n, u, tx, ty };
}
function initPlanes() {
  if (!viewer || destroyed) return;
  enuPlaneToCart(0, 0, 0);
  planeDS = new Cesium.CustomDataSource('planes');
  viewer.dataSources.add(planeDS);
  flights = [];
  for (let i = 0; i < FLIGHT_ROUTES.length; i += 1) {
    const f = FLIGHT_ROUTES[i];
    const entity = planeDS.entities.add({
      name: 'twin-plane-' + i,
      position: new Cesium.CallbackProperty(() => {
        const st = flightState(f, performance.now() * 0.001);
        return enuPlaneToCart(st.e, st.n, st.u, new Cesium.Cartesian3());
      }, false),
      orientation: new Cesium.CallbackProperty(() => {
        const st = flightState(f, performance.now() * 0.001);
        const p = enuPlaneToCart(st.e, st.n, st.u, new Cesium.Cartesian3());
        // 实体模型 +X 指向 (sin h, cos h)：让机头（glTF +Z → 本地 +X）沿航线切线
        const h = Math.atan2(st.tx, st.ty);
        return Cesium.Transforms.headingPitchRollQuaternion(p, new Cesium.HeadingPitchRoll(h, 0, 0));
      }, false),
      model: new Cesium.ModelGraphics({
        uri: PLANE_GLB,
        scale: f.scale,
        minimumPixelSize: 28,
        maximumScale: 260,
        shadows: Cesium.ShadowMode.DISABLED,
      }),
    });
    flights.push({ entity });
  }
  planeCount.value = flights.length;
  planeDS.show = planesOn.value;
}
/* ---------------- 夜间光池：路灯 / 地标灯光洒在路面的暖色光斑（照亮周围空间） ---------------- */
function buildPoolGeometry(quads) {
  const n = quads.length;
  const pos = new Float64Array(n * 12);
  const st = new Float32Array(n * 8);
  const idx = new Uint32Array(n * 6);
  const c = new Cesium.Cartesian3();
  const uv = [0, 1, 1, 1, 1, 0, 0, 0];
  for (let i = 0; i < n; i += 1) {
    const q = quads[i];
    const r = q.r;
    const cs = [[q.e - r, q.n - r], [q.e + r, q.n - r], [q.e + r, q.n + r], [q.e - r, q.n + r]];
    for (let k = 0; k < 4; k += 1) {
      enuPlaneToCart(cs[k][0], cs[k][1], q.z, c);
      const o = (i * 4 + k) * 3;
      pos[o] = c.x;
      pos[o + 1] = c.y;
      pos[o + 2] = c.z;
      st[(i * 4 + k) * 2] = uv[k * 2];
      st[(i * 4 + k) * 2 + 1] = uv[k * 2 + 1];
    }
    const b = i * 4;
    idx.set([b, b + 1, b + 2, b, b + 2, b + 3], i * 6);
  }
  return new Cesium.Geometry({
    attributes: {
      position: new Cesium.GeometryAttribute({ componentDatatype: Cesium.ComponentDatatype.DOUBLE, componentsPerAttribute: 3, values: pos }),
      st: new Cesium.GeometryAttribute({ componentDatatype: Cesium.ComponentDatatype.FLOAT, componentsPerAttribute: 2, values: st }),
    },
    indices: idx,
    primitiveType: Cesium.PrimitiveType.TRIANGLES,
    boundingSphere: Cesium.BoundingSphere.fromVertices(pos),
  });
}
function addPoolPrimitive(quads, imageUrl) {
  if (!viewer || !quads.length) return null;
  const geometry = buildPoolGeometry(quads);
  const material = new Cesium.Material({ fabric: { type: 'Image', uniforms: { image: imageUrl } }, translucent: true });
  const appearance = new Cesium.MaterialAppearance({ material: material, translucent: true, closed: false, flat: true, faceForward: true });
  const prim = new Cesium.Primitive({
    geometryInstances: new Cesium.GeometryInstance({ geometry: geometry }),
    appearance: appearance,
    asynchronous: false,
    allowPicking: false,
    releaseGeometryInstances: false,
  });
  prim.show = false;
  viewer.scene.primitives.add(prim);
  return prim;
}
function makePoolDataUrl(rgb) {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.95)`);
  g.addColorStop(0.32, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.55)`);
  g.addColorStop(0.68, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.16)`);
  g.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  return cv.toDataURL('image/png');
}
function initLightPools(arr) {
  if (!viewer || destroyed) return;
  try {
    const road = [];
    const bridge = [];
    for (let i = 0; i < arr.length; i += 1) {
      const L = arr[i];
      const isBridge = L[4] === 1;
      const z = L[2] - (isBridge ? 8.70 : 9.62) + 0.32;
      (isBridge ? bridge : road).push({ e: L[0], n: L[1], z: z, r: isBridge ? 13.5 : 15.0 });
    }
    // 街灯与桥灯的光池合并为一个 Primitive（约 6 万个顶点，一次绘制）
    poolWarm = addPoolPrimitive(road.concat(bridge), `${BASE}sky/lamp_pool.png`);
    const LM_GLOW = [
      { e: 2054.6, n: 1274.7, r: 150, rgb: [255, 80, 160] },
      { e: 2630.3, n: 569.8, r: 195, rgb: [130, 190, 255] },
      { e: 2790.9, n: 686.4, r: 175, rgb: [110, 160, 255] },
      { e: 2638.4, n: 761.0, r: 145, rgb: [255, 205, 120] },
    ];
    poolLandmarks = LM_GLOW.map((g) => addPoolPrimitive([{ e: g.e, n: g.n, z: 3.0, r: g.r }], makePoolDataUrl(g.rgb)));
  } catch (err) {
    console.warn('[digital-twin] light pools failed', err && err.message);
  }
  updatePoolVisibility();
}
function updatePoolVisibility() {
  const on = effectsOn.value && theme.value === 'night' && lampsOn.value;
  if (poolWarm) poolWarm.show = on;
  for (let i = 0; i < poolLandmarks.length; i += 1) {
    if (poolLandmarks[i]) poolLandmarks[i].show = on;
  }
  if (lampTileset) lampTileset.show = on;
}

/* v7 真三维模型：三件套（Blender 玻璃贴图 PBR）+ 路灯光锥。
   modelMatrix 采用 tileset 根变换保证同一坐标空间；实测 Blender 导出的 glb 在 Cesium
   独立 Model 通道里相对 3D Tiles 多绕 Z 转 +90°，用 RotZ(-90°) 抵消。 */
function initExtraModels() {
  if (!viewer || destroyed) return;
  const applyRoot = (m, rotZ, cb) => {
    if (tileset && tileset.root && tileset.root.transform) {
      Cesium.Matrix4.clone(tileset.root.transform, m.modelMatrix);
      if (rotZ) {
        const rot = Cesium.Matrix4.fromRotationTranslation(Cesium.Matrix3.fromRotationZ(rotZ));
        Cesium.Matrix4.multiply(m.modelMatrix, rot, m.modelMatrix);
      }
    }
    if (cb) cb();
  };
  Cesium.Model.fromGltfAsync({ url: LANDMARK_GLB, customShader: nightShader, shadows: Cesium.ShadowMode.ENABLED })
    .then((m) => {
      if (destroyed) { m.destroy(); return; }
      landmarkModel = m;
      m.show = !!(layerMask.value & (1 << 9));
      viewer.scene.primitives.add(m);
      applyRoot(m, -Cesium.Math.PI_OVER_TWO);
    })
    .catch((err) => console.warn('[digital-twin] landmarks load failed', err && err.message));
  // v35: 整块厚板地面 ground.glb（板底 0.40 > 水面 0.35 < 板顶 2.05 < 道路 2.08；岸壁高出水面 1.70 m），只接收阴影不投射
  const groundShadows = Cesium.ShadowMode.RECEIVE_ONLY ?? Cesium.ShadowMode.ENABLED;
  Cesium.Model.fromGltfAsync({ url: GROUND_GLB, customShader: nightShader, shadows: groundShadows })
    .then((m) => {
      if (destroyed) { m.destroy(); return; }
      groundModel = m;
      m.show = groundOn.value;
      viewer.scene.primitives.add(m);
      applyRoot(m, -Cesium.Math.PI_OVER_TWO);
    })
    .catch((err) => console.warn('[digital-twin] ground layer load failed', err && err.message));
  // v11: 数据库 290 座桥节点模型（285 座节点桥合并 GLB；JSON 中 5 座跨江大桥复用场景内既有精细模型）
  Cesium.Model.fromGltfAsync({ url: NODES_GLB, customShader: nightShader, shadows: Cesium.ShadowMode.ENABLED })
    .then((m) => {
      if (destroyed) { m.destroy(); return; }
      nodeModel = m;
      viewer.scene.primitives.add(m);
      applyRoot(m, -Cesium.Math.PI_OVER_TWO);
      window.__twinNodeModel = m;
    })
    .catch((err) => console.warn('[digital-twin] node bridges load failed', err && err.message));
}

/* ============================================================================
 * v11: 数据库桥隧节点（search box 数据库 bridge_twin.bridges，332 条：290 桥 + 42 隧道）
 *   tiles/scene_nodes.json 给出每个节点的 ENU 坐标、桥面/地面标高、长度、宽度、独立模型路径、隧道 run 信息。
 *   · 标注层：nodeDS 点位 + 标签「#序号 名称」，distanceDisplayCondition 随视距显隐，由「桥隧节点标注」开关控制
 *   · 选中：搜索框命中 / 点击点位 → 飞行定位 → 按需加载该节点的独立 GLB（models/bridges_db | tunnels_db）
 *     叠在高亮色里；跨江大桥节点直接聚焦场景内模型；隧道节点进入「透视」模式（只显示隧道层）以看到地下隧道
 * ========================================================================== */
function nodeColor(node) {
  return node.is_tunnel ? Cesium.Color.fromCssColorString('#b388ff') : Cesium.Color.fromCssColorString('#ff8a3d');
}

function loadSceneNodes() {
  if (!viewer || destroyed) return;
  fetch(SCENE_NODES_URL)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((d) => {
      if (destroyed) return;
      const list = Array.isArray(d && d.nodes) ? d.nodes : [];
      sceneNodes.value = list;
      buildNodeEntities(list);
    })
    .catch((err) => console.warn('[digital-twin] scene nodes load failed', err && err.message));
}

function buildNodeEntities(list) {
  if (!viewer || destroyed) return;
  if (nodeDS) {
    viewer.dataSources.remove(nodeDS, true);
    nodeDS = null;
  }
  nodeDS = new Cesium.CustomDataSource('db-nodes');
  for (const n of list) {
    const col = nodeColor(n);
    const pos = enuPlaneToCart(n.x, n.y, (n.z || 2.08) + 0.8);
    nodeDS.entities.add({
      id: `node-${n.idx}`,
      nodeTunnel: !!n.is_tunnel,
      position: pos,
      point: {
        pixelSize: n.is_tunnel ? 6 : 7,
        color: col.withAlpha(0.92),
        outlineColor: Cesium.Color.fromCssColorString('#ffffff').withAlpha(0.85),
        outlineWidth: 1.2,
        disableDepthTestDistance: 300,
        distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0.0, 9000.0),
      },
      label: {
        text: `#${n.idx} ${n.name}`,
        font: '500 12px "PingFang SC","Microsoft YaHei",sans-serif',
        fillColor: Cesium.Color.WHITE,
        outlineColor: Cesium.Color.fromCssColorString('#06121f'),
        outlineWidth: 2.2,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE,
        showBackground: true,
        backgroundColor: n.is_tunnel ? Cesium.Color.fromCssColorString('#2a1a4a').withAlpha(0.62) : Cesium.Color.fromCssColorString('#1a1208').withAlpha(0.62),
        backgroundPadding: new Cesium.Cartesian2(6, 3),
        pixelOffset: new Cesium.Cartesian2(0, -16),
        horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
        disableDepthTestDistance: 300,
        distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0.0, 3200.0),
        scaleByDistance: new Cesium.NearFarScalar(400, 1.0, 3200, 0.84),
      },
    });
  }
  nodeDS.show = nodesOn.value;
  viewer.dataSources.add(nodeDS);
  window.__twinNodes = { ds: nodeDS, entities: nodeDS.entities.values.length };
}

function setNodeLabels(on) {
  nodesOn.value = !!on;
  if (nodeDS) nodeDS.show = nodesOn.value;
  if (viewer && viewer.scene && viewer.scene.requestRender) viewer.scene.requestRender();
}

/* 选中节点后：标签放大置顶常显、点位高亮；取消选中后恢复 */
function refreshNodeLabels() {
  if (!nodeDS) return;
  const act = activeNode.value ? activeNode.value.idx : -1;
  for (const e of nodeDS.entities.values) {
    const idx = Number(String(e.id).replace('node-', ''));
    const on = idx === act;
    const tun = e.nodeTunnel && e.nodeTunnel.getValue ? !!e.nodeTunnel.getValue() : !!e.nodeTunnel;
    e.label.font = on ? '700 14px "PingFang SC","Microsoft YaHei",sans-serif' : '500 12px "PingFang SC","Microsoft YaHei",sans-serif';
    e.label.fillColor = on ? Cesium.Color.fromCssColorString('#ffe27a') : Cesium.Color.WHITE;
    e.label.distanceDisplayCondition = on ? new Cesium.DistanceDisplayCondition(0.0, 90000.0) : new Cesium.DistanceDisplayCondition(0.0, 3200.0);
    e.label.pixelOffset = on ? new Cesium.Cartesian2(0, -22) : new Cesium.Cartesian2(0, -16);
    e.label.scaleByDistance = on ? new Cesium.NearFarScalar(1, 1.0, 90000, 1.0) : new Cesium.NearFarScalar(400, 1.0, 3200, 0.84);
    e.point.pixelSize = on ? 13 : (tun ? 6 : 7);
    e.point.outlineWidth = on ? 3.0 : 1.2;
    e.point.color = on ? Cesium.Color.fromCssColorString('#ffe27a') : nodeColor({ is_tunnel: tun });
    e.point.distanceDisplayCondition = on ? new Cesium.DistanceDisplayCondition(0.0, 90000.0) : new Cesium.DistanceDisplayCondition(0.0, 9000.0);
  }
}

function clearNodeOverlay() {
  if (nodeOverlay && viewer) viewer.scene.primitives.remove(nodeOverlay);
  nodeOverlay = null;
  nodeOverlayUrl = '';
}

function loadNodeOverlay(modelPath, css) {
  if (!viewer || !modelPath) return;
  const url = BASE + String(modelPath).replace(/^\//, '');   // scene_nodes.json 中为相对 public 的路径 tiles/nodes/…
  if (nodeOverlay && nodeOverlayUrl === url) return;
  clearNodeOverlay();
  nodeOverlayUrl = url;
  Cesium.Model.fromGltfAsync({ url, customShader: nightShader, shadows: Cesium.ShadowMode.DISABLED, color: Cesium.Color.fromCssColorString(css || '#ff8a3d'), colorBlendMode: Cesium.ColorBlendMode.MIX, colorBlendAmount: 0.55 })
    .then((m) => {
      if (destroyed || nodeOverlayUrl !== url) { m.destroy(); return; }
      nodeOverlay = m;
      viewer.scene.primitives.add(m);
      if (tileset && tileset.root && tileset.root.transform) {
        Cesium.Matrix4.clone(tileset.root.transform, m.modelMatrix);
        const rot = Cesium.Matrix4.fromRotationTranslation(Cesium.Matrix3.fromRotationZ(-Cesium.Math.PI_OVER_TWO));
        Cesium.Matrix4.multiply(m.modelMatrix, rot, m.modelMatrix);
      }
      window.__twinNodeOverlay = m;
    })
    .catch((err) => console.warn('[digital-twin] node overlay load failed', url, err && err.message));
}

function enterTunnelXray() {
  if (!viewer) return;
  if (!xraySaved) {
    xraySaved = { ground: groundOn.value, mask: layerMask.value, veg: vegOn.value, lamps: lampsOn.value };
  }
  tunnelXray.value = true;
  if (groundOn.value) setGround(false);
  if (vegOn.value) setVeg(false);
  if (lampsOn.value) setLamps(false);
  // 只保留隧道层（层 3 → 位掩码 1 << 2），道路 / 桥梁 / 建筑全部 discard，地下隧道与洞门清晰可见
  layerMask.value = 1 << 2;
  pushLayerMask();
}

/* 退出隧道透视：恢复进入透视前的图层状态（地面 / 植被 / 路灯 / 图层位掩码） */
function exitTunnelXray() {
  tunnelXray.value = false;
  if (!xraySaved) return;
  const s = xraySaved;
  xraySaved = null;
  setGround(s.ground);
  setVeg(s.veg);
  setLamps(s.lamps);
  layerMask.value = s.mask;
  pushLayerMask();
}

function flyToNodeBridge(node) {
  const a = ((node.angle || 0) * Math.PI) / 180;
  const ax = Math.cos(a);
  const ay = Math.sin(a);
  const sx = -ay;
  const sy = ax;
  const L = Math.max(14, Math.min(120, node.len || 24));
  const z = (node.z || 2.08) + 1.2;
  const tx = node.x;
  const ty = node.y;
  const D = Math.max(55, L * 1.15 + 42);
  const eye = [tx - ax * D * 0.78 + sx * D * 0.72, ty - ay * D * 0.78 + sy * D * 0.72, z + Math.max(26, D * 0.46)];
  flyTo(eye, [tx, ty, z], 1.7);
}

function flyToTunnelNode(node) {
  const r = node.run;
  if (!r || !r.portalA) return;
  const pa = r.portalA;
  const pb = r.portalB || r.mid || pa;
  const mx = r.mid ? r.mid[0] : (pa[0] + pb[0]) * 0.5;
  const my = r.mid ? r.mid[1] : (pa[1] + pb[1]) * 0.5;
  let ax = pb[0] - pa[0];
  let ay = pb[1] - pa[1];
  let al = Math.hypot(ax, ay) || 1;
  ax /= al;
  ay /= al;
  const sx = -ay;
  const sy = ax;
  const span = Math.max(60, Math.min(420, (r.len || 200) * 0.42));
  const eye = [mx + sx * span * 0.62 - ax * span * 0.45, my + sy * span * 0.62 - ay * span * 0.45, 98 + span * 0.42];
  flyTo(eye, [mx, my, -4], 1.8);
}

function selectNode(node, opts) {
  if (!viewer || !node) return;
  const o = opts || {};
  exitTunnelXray();
  clearNodeOverlay();
  activePreset.value = '';
  activeNode.value = node;
  if (node.is_tunnel) {
    // 隧道节点：进入透视（隐藏地面 / 植被 / 路灯，只保留隧道层），加载该隧道独立模型并着色高亮
    enterTunnelXray();
    if (node.run && node.run.model) loadNodeOverlay(node.run.model, '#ffb347');
    if (!o.noFly) flyToTunnelNode(node);
  } else {
    activeBridge.value = '';
    if (node.iconic) {
      const b = bridges.value.find((x) => x.key === node.iconic);
      if (b) {
        focusBridge(b);
      } else if (!o.noFly) {
        flyToNodeBridge(node);
      }
    } else {
      if (node.model) loadNodeOverlay(node.model, '#ff8a3d');
      if (!o.noFly) flyToNodeBridge(node);
      else {
        // keep camera
      }
    }
  }
  refreshNodeLabels();
  if (nodeDS && nodesOn.value) {
    const e = nodeDS.entities.getById(`node-${node.idx}`);
    if (e) e.label.show = true;
  }
  window.__twinNodes.sel = { idx: node.idx, name: node.name, type: node.type, xray: tunnelXray.value };
}

function clearNode() {
  exitTunnelXray();
  clearNodeOverlay();
  activeNode.value = null;
  refreshNodeLabels();
  if (window.__twinNodes) window.__twinNodes.sel = null;
}

function toggleTunnelXray() {
  if (!activeNode.value || !activeNode.value.is_tunnel) return;
  if (tunnelXray.value) {
    // 退出透视但保持选中：恢复全部图层（高亮模型仍叠在场景里）
    exitTunnelXray();
  } else {
    enterTunnelXray();
  }
}

function pickNodeAt(mx, my) {
  if (!viewer || !nodeDS || !nodesOn.value) return null;
  const id = pickEntityId(mx, my);
  if (id && String(id).startsWith('node-')) {
    const idx = Number(String(id).replace('node-', ''));
    return sceneNodes.value.find((n) => n.idx === idx) || null;
  }
  return null;
}

function pickEntityId(mx, my) {
  if (!viewer) return null;
  const p = viewer.scene.pick(new Cesium.Cartesian2(mx, my));
  if (p && p.id) return p.id.id !== undefined ? p.id.id : p.id;
  return null;
}

/* v10: 植被 / 路灯 3D Tiles LOD —— 替代一次性加载全部 1.6 万盏光锥的 tiles/lamp_cones.glb（10 MB）
   植被：L1 36 km 远景 low-poly → L2 9 km 中景 → L3 2.25 km 近景扫描级，GLB 内用 EXT_mesh_gpu_instancing 实例化
   路灯：L1 12 km 4 段锥（8 tri）→ L2 3 km 6 段锥（24 tri），同样按视锥/视距只加载看得到的瓦片 */
function initEcoLods() {
  if (!viewer || destroyed) return;
  Cesium.Cesium3DTileset.fromUrl(VEG_TILESET_URL, {
    customShader: nightShader,
    shadows: Cesium.ShadowMode.ENABLED,
    maximumScreenSpaceError: 14,
    maximumMemoryUsage: 384,
    cullWithChildrenBounds: true,
    skipLevelOfDetail: false,
    dynamicScreenSpaceError: false,
    preloadWhenHidden: false,
    cullRequestsWhileMoving: true,
    cullRequestsWhileMovingMultiplier: 20,
  })
    .then((ts) => {
      if (destroyed) { ts.destroy(); return; }
      vegTileset = ts;
      window.__twinVeg = ts;
      viewer.scene.primitives.add(ts);
      ts.show = vegOn.value;
      ts.tileFailed.addEventListener((e) => console.warn('[digital-twin] veg tile failed', e.url, e.message));
    })
    .catch((err) => console.warn('[digital-twin] veg tileset load failed', err && err.message));
  Cesium.Cesium3DTileset.fromUrl(LAMP_TILESET_URL, {
    customShader: nightShader,
    shadows: Cesium.ShadowMode.DISABLED,
    maximumScreenSpaceError: 10,
    maximumMemoryUsage: 128,
    skipLevelOfDetail: false,
    dynamicScreenSpaceError: false,
    preloadWhenHidden: false,
    cullRequestsWhileMoving: true,
    cullRequestsWhileMovingMultiplier: 20,
  })
    .then((ts) => {
      if (destroyed) { ts.destroy(); return; }
      lampTileset = ts;
      window.__twinLampTs = ts;
      ts.show = false;
      viewer.scene.primitives.add(ts);
      ts.tileFailed.addEventListener((e) => console.warn('[digital-twin] lamp tile failed', e.url, e.message));
      updatePoolVisibility();
    })
    .catch((err) => console.warn('[digital-twin] lamp tileset load failed', err && err.message));
  fetch(VEG_STATS_URL)
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (d && d.counts) vegCount.value = Object.keys(d.counts).reduce((a, k) => a + d.counts[k], 0);
    })
    .catch(() => {});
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
  if (activeNode.value && !activeNode.value.iconic) clearNode();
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
  const d = pickDrone(tip.x, tip.y);
  droneHover.value = !!d;
  hoverBridge.value = d ? null : pickBridge(tip.x, tip.y);
}

function clearHover() {
  hoverBridge.value = null;
  droneHover.value = false;
}

function onCanvasClick(e) {
  if (!viewer || !rootEl.value) return;
  const rect = rootEl.value.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;
  if (droneS.pick) {
    pickLandingPoint(mx, my);
    return;
  }
  if (pickDrone(mx, my)) {
    droneFocus();
    droneS.msg = '已聚焦无人机 · 点「起飞」或按空格起飞，再点「无人机视角」可切换为机上视角';
    droneSetUi();
    return;
  }
  // v11: 先拾取数据库桥隧节点（点位 / 标签），命中则定位 + 高亮 + 信息卡
  const nd = pickNodeAt(mx, my);
  if (nd) {
    selectNode(nd);
    return;
  }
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
      buildTraffic(bridges.value);
    })
    .catch((err) => console.warn('[digital-twin] bridge index load failed', err && err.message, err && err.stack));
}

/* ---------------- 桥上车辆：沿 scene_bridges.json 的 path（行车中心线）按车道匀速循环行驶 ---------------- */
function buildTraffic(list) {
  if (!viewer || destroyed) return;
  const src = (list || []).filter((b) => Array.isArray(b.path) && b.path.length >= 2);
  if (!src.length) return;
  if (trafficDS) {
    viewer.dataSources.remove(trafficDS, true);
    trafficDS = null;
  }
  traffic = [];
  trafficDS = new Cesium.CustomDataSource('bridge-traffic');
  viewer.dataSources.add(trafficDS);
  trafficDS.show = trafficShown;
  let seed = 20241224;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const totalW = VEHICLE_TYPES.reduce((s, v) => s + v.weight, 0);
  const pickType = () => {
    let r = rnd() * totalW;
    for (let i = 0; i < VEHICLE_TYPES.length; i += 1) {
      r -= VEHICLE_TYPES[i].weight;
      if (r <= 0) return VEHICLE_TYPES[i];
    }
    return VEHICLE_TYPES[0];
  };
  const ROT_PI = Cesium.Quaternion.fromAxisAngle(Cesium.Cartesian3.UNIT_Z, Math.PI, new Cesium.Quaternion());
  enuPlaneToCart(0, 0, 0);
  const EAST_UNIT = Cesium.Cartesian3.fromElements(enuFrame[0], enuFrame[1], enuFrame[2], new Cesium.Cartesian3());
  const NORTH_UNIT = Cesium.Cartesian3.fromElements(enuFrame[4], enuFrame[5], enuFrame[6], new Cesium.Cartesian3());

  src.forEach((b) => {
    const path = b.path;
    const n = path.length;
    const xs = new Float64Array(n);
    const ys = new Float64Array(n);
    const zs = new Float64Array(n);
    const S = new Float64Array(n);
    const carts = new Array(n);
    const easts = new Array(n);
    const norths = new Array(n);
    const quatsF = new Array(n);
    const quatsR = new Array(n);
    const txs = new Float64Array(n);
    const tys = new Float64Array(n);
    for (let i = 0; i < n; i += 1) {
      xs[i] = path[i][0];
      ys[i] = path[i][1];
      zs[i] = path[i][2];
      if (i > 0) S[i] = S[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1], zs[i] - zs[i - 1]);
      // 与瓦片一致的切平面坐标（桥面顶 + 0.06 m，车轮胎底刚好落在沥青上）
      carts[i] = enuPlaneToCart(xs[i], ys[i], zs[i] + 0.06, new Cesium.Cartesian3());
      easts[i] = EAST_UNIT;
      norths[i] = NORTH_UNIT;
    }
    for (let i = 0; i < n; i += 1) {
      const i0 = Math.max(0, i - 1);
      const i1 = Math.min(n - 1, i + 1);
      let tx = xs[i1] - xs[i0];
      let ty = ys[i1] - ys[i0];
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl;
      ty /= tl;
      txs[i] = tx;
      tys[i] = ty;
      // 模型车头朝 +X：heading 绕本地 Z 轴顺时针旋转，+X 指向 (cos h, -sin h) => h = atan2(-ty, tx)
      const q = Cesium.Transforms.headingPitchRollQuaternion(carts[i], new Cesium.HeadingPitchRoll(Math.atan2(-ty, tx), 0, 0));
      quatsF[i] = q;
      quatsR[i] = Cesium.Quaternion.multiply(q, ROT_PI, new Cesium.Quaternion());
    }
    const L = S[n - 1];
    if (!(L > 40)) return;
    // v15: odd lane counts are kept (Waibaidu 11.2 m three-lane carriageway): the centre lane is shared and
    // the marked lanes sit symmetrically inside the deck instead of the old "odd -> force 2" which drove cars
    // on top of the dashed lane lines.  Even lane counts keep the exact previous behaviour.
    const lanes = Math.max(2, Math.round(b.lanes || (b.width || 14) / 3.6));
    const evenLanes = lanes % 2 === 0;
    const half = Math.floor(lanes / 2);
    const laneW = Math.min(3.8, (b.width || lanes * 3.6) / lanes);
    const prof = { n, S, L, carts, easts, norths, quatsF, quatsR, txs, tys };
    // 车流密度：每 55 m 一辆，双向各半，限制在 2–64 辆/桥
    const count = Math.max(2, Math.min(64, Math.round(L / 55)));
    for (let k = 0; k < count; k += 1) {
      const kind = pickType();
      const j = Math.floor(rnd() * lanes);
      const dir = evenLanes ? (k % 2 === 0 ? 1 : -1)
        : (j === (lanes - 1) / 2 ? (k % 2 === 0 ? 1 : -1) : (j > (lanes - 1) / 2 ? 1 : -1));
      const lat = evenLanes ? (Math.floor(rnd() * half) + 0.5) * laneW : (j - (lanes - 1) / 2) * laneW;
      const v = {
        prof,
        dir,
        lat,
        s0: rnd() * L,
        speed: kind.vmin + rnd() * (kind.vmax - kind.vmin),
        curPos: new Cesium.Cartesian3(),
        curQuat: new Cesium.Quaternion(),
      };
      stepOne(v, 0);
      trafficDS.entities.add({
        name: `veh_${b.key}_${k}`,
        position: new Cesium.CallbackProperty((time, result) => Cesium.Cartesian3.clone(v.curPos, result), false),
        orientation: new Cesium.CallbackProperty((time, result) => Cesium.Quaternion.clone(v.curQuat, result), false),
        model: new Cesium.ModelGraphics({
          uri: `${BASE}tiles/vehicles/${kind.file}`,
          scale: 1.0,
          minimumPixelSize: 7,
          maximumScale: 2.2,
          shadows: Cesium.ShadowMode.DISABLED,
        }),
      });
      traffic.push(v);
    }
  });
  trafficCount.value = traffic.length;
  window.__twinTraffic = traffic; // debug hook
  console.info('[digital-twin] bridge traffic ready:', traffic.length, 'vehicles');
}

function stepOne(v, now) {
  const p = v.prof;
  const T = now * 0.001;
  let s = (v.s0 + v.dir * v.speed * T) % p.L;
  if (s < 0) s += p.L;
  const S = p.S;
  let lo = 0;
  let hi = p.n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (S[mid] <= s) lo = mid;
    else hi = mid;
  }
  const seg = S[hi] - S[lo] || 1;
  const f = (s - S[lo]) / seg;
  const tx = p.txs[lo] + (p.txs[hi] - p.txs[lo]) * f;
  const ty = p.tys[lo] + (p.tys[hi] - p.tys[lo]) * f;
  // 行驶方向右侧向量（EN）：dir=+1 为 (ty, -tx)，dir=-1 取反
  const rEx = ty * v.dir;
  const rNy = -tx * v.dir;
  const C = v.curPos;
  Cesium.Cartesian3.lerp(p.carts[lo], p.carts[hi], f, C);
  const east = p.easts[lo];
  const north = p.norths[lo];
  const dE = v.lat * rEx;
  const dN = v.lat * rNy;
  C.x += dE * east.x + dN * north.x;
  C.y += dE * east.y + dN * north.y;
  C.z += dE * east.z + dN * north.z;
  const qs = v.dir > 0 ? p.quatsF : p.quatsR;
  Cesium.Quaternion.slerp(qs[lo], qs[hi], f, v.curQuat);
}

function stepTraffic(now) {
  for (let i = 0; i < traffic.length; i += 1) stepOne(traffic[i], now);
}

function setVehicles(on) {
  vehiclesOn.value = !!on;
  trafficShown = vehiclesOn.value;
  if (trafficDS) trafficDS.show = trafficShown;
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
    showRenderLoopErrors: false,
    contextOptions: { webgl: { alpha: true } },
  });

  const scene = viewer.scene;
  // 渲染循环异常：不再用默认红框遮死画面；把完整堆栈写入控制台与 window.__twinRenderErrors
  // 便于定点排查，并对偶发异常做有限次自动恢复，避免一次异常让三维场景永久停止渲染。
  let renderErrRetries = 0;
  let lastRenderErrMsg = '';
  scene.renderError.addEventListener((_scene, error) => {
    const msg = String((error && error.message) || error);
    const stack = String((error && error.stack) || '');
    const list = (window.__twinRenderErrors = window.__twinRenderErrors || []);
    if (list.length < 20 && msg !== lastRenderErrMsg) list.push({ message: msg, stack, time: Date.now() });
    lastRenderErrMsg = msg;
    console.error('[digital-twin] renderError:', msg, stack);
    if (renderErrRetries < 3) {
      renderErrRetries += 1;
      setTimeout(() => {
        if (!destroyed && viewer && !viewer.useDefaultRenderLoop) viewer.useDefaultRenderLoop = true;
      }, 120);
    }
  });
  const camera = viewer.camera;
  scene.backgroundColor = Cesium.Color.TRANSPARENT;
  // 打开椭球地面：v10 默认底图为自建纯色瓦片（暗蓝科技风 / 白色风格，离线实时绘制），
  // OSM 水系、带标线沥青道路、建筑、花草树木、桥梁、隧道与地标作为三维图层叠在上面；卫星影像可随时切换
  scene.globe.show = true;
  scene.globe.showGroundAtmosphere = false;
  scene.globe.enableLighting = false;
  scene.globe.depthTestAgainstTerrain = false;
  scene.globe.baseColor = Cesium.Color.fromCssColorString('#0d2233');
  imageryLayer = buildBasemapLayer(basemapStyle.value);
  imageryLayer.alpha = 1.0;
  window.__twinBasemap = { style: basemapStyle.value, layer: imageryLayer };
  if (scene.moon) scene.moon.show = false;
  // 真实天空大气 + 星空/云/鸟/太阳由 twinAtmosphere 接管；相机可一路拉远到太空看 3D 地球
  scene.screenSpaceCameraController.minimumZoomDistance = 12;
  // 拉远到 3.6 万公里（太空视角）；继续向外滚轮即无缝进入「宇宙视角」（地月系 → 太阳系 → 银河系）
  scene.screenSpaceCameraController.maximumZoomDistance = 36000000;
  // 太阳平行光投射建筑 / 道路 / 桥梁阴影（场景阴影贴图）
  scene.shadowMap.enabled = true;
  scene.shadowMap.softShadows = true;
  scene.shadowMap.darkness = 0.42;
  scene.shadowMap.maximumDistance = 8000;
  // v8: 更大阴影贴图（4096）+ 柔化，建筑/桥梁/地标投影更细腻
  try { scene.shadowMap.size = 4096; } catch (e) { /* ignore */ }
  if (scene.postProcessStages) {
    if (scene.postProcessStages.fxaa) scene.postProcessStages.fxaa.enabled = true;
  }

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

  // v9: 电影级调色后处理（近似 sRGB 空间做 S 曲线对比 / 饱和度 / 冷暖分离 / 暗角）
  try {
    gradeStage = new Cesium.PostProcessStage({
      fragmentShader: `
uniform sampler2D colorTexture;
uniform float u_contrast;
uniform float u_sat;
uniform float u_vig;
uniform vec3 u_lift;
uniform vec3 u_gain;
in vec2 v_textureCoordinates;
void main() {
  vec3 c = texture(colorTexture, v_textureCoordinates).rgb;
  c = pow(max(c, vec3(0.0)), vec3(0.4545));
  c = (c - 0.5) * u_contrast + 0.5;
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, u_sat);
  c = clamp(c * u_gain + u_lift, 0.0, 1.0);
  // 暗角：画面四周轻微压暗，聚焦中心
  vec2 q = v_textureCoordinates - 0.5;
  float v = 1.0 - u_vig * dot(q, q) * 1.55;
  c *= clamp(v, 0.0, 1.0);
  out_FragColor = vec4(pow(max(c, vec3(0.0)), vec3(2.2)), 1.0);
}
`,
      uniforms: {
        u_contrast: 1.06,
        u_sat: 1.1,
        u_vig: 0.22,
        u_lift: new Cesium.Cartesian3(0, 0, 0),
        u_gain: new Cesium.Cartesian3(1, 1, 1),
      },
    });
    viewer.scene.postProcessStages.add(gradeStage);
  } catch (e) {
    gradeStage = null;
    console.warn('[digital-twin] grade stage unavailable', e && e.message);
  }

  // 太阳平行光：方向由 viewer.clock 与 Cesium 天文算法自动计算（太阳轨迹 + 阴影方向一致）
  const c0 = THEME_CFG[theme.value].color;
  scene.light = new Cesium.SunLight({
    intensity: THEME_CFG[theme.value].intensity,
    color: new Cesium.Color(c0[0], c0[1], c0[2], 1),
  });
  nightShader = buildNightShader();
  preRenderHandler = () => {
    const nowMs = performance.now();
    if (atmosphere) atmosphere.tick();
    if (weather) weather.tick();
    if (traffic.length && trafficShown) stepTraffic(nowMs);
    if (nightShader) nightShader.setUniform('u_time', nowMs * 0.001);
    stepDrone(nowMs);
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
  atmosphere = createAtmosphere({
    viewer,
    enuToCart: (e, n, u) => enuToCart(e, n, u),
    skyBase: `${BASE}sky/`,
    onAutoTheme: handleAutoTheme,
    onSpace: handleSpace,
    onTime: onAtmosTime,
  });
  if (atmosphere) {
    atmosphere.setCycle(sunCycle.value);
    atmosphere.setTheme(theme.value);
  }
  applyTheme();
  window.__twinViewer = viewer; // debug / automated visual tuning hook (same idea as the standalone viewer)
  window.__twinAtm = atmosphere;
  window.__twinCesium = Cesium;
  window.__twinEnu = enuToCart;
  window.__twinSetCam = (eye, tgt) => {
    const e = enuToCart(eye[0], eye[1], eye[2]);
    const t = enuToCart(tgt[0], tgt[1], tgt[2]);
    camera.setView({
      destination: e,
      orientation: {
        direction: Cesium.Cartesian3.normalize(Cesium.Cartesian3.subtract(t, e, new Cesium.Cartesian3()), new Cesium.Cartesian3()),
        up: Cesium.Cartesian3.normalize(e, new Cesium.Cartesian3()),
      },
    });
  };
  window.__twinDrone = {
    state: droneS,
    activate: droneActivate,
    focus: droneFocus,
    takeoff: droneTakeoff,
    land: droneLandHere,
    armPick: droneArmPick,
    toggleView: droneToggleView,
    close: droneClose,
    keys: droneKeys,
    dock: DOCK,
    ui: droneUi,
  };
  window.__twinSearch = { run: runSearch, choose: chooseSearch, kw: searchKw, results: searchResults, selectNode, clearNode, flyTunnel: toggleTunnelXray };
  window.__twinLamps = () => ({ count: lampCount.value, shown: lampShown, total: lampCollection ? lampCollection.length : 0 });
  window.__twinFx = () => ({
    effects: effectsOn.value, shadows: shadowsOn.value, basemap: basemapOn.value, basemapStyle: basemapStyle.value, layers: layerMask.value,
    speed: cycleSpeed.value, moon: { strength: moonUi.strength, tint: moonUi.tint, el: moonUi.el, az: moonUi.az },
    weather: { ...weatherUi }, planes: planesOn.value, planeCount: planeCount.value, pool: !!(poolWarm && poolWarm.show),
    veg: vegOn.value, ground: groundOn.value, lamps: lampsOn.value,
    blocks: { total: groundBlocks.value.length, hidden: hiddenBlocks.value.size, selected: activeBlockId.value, texSyncs: blockTexSyncs },
  });
  window.__twinUi = { LAYER_ASSET_MAP, LEGEND, toggleLayer, layerOn, toggleAllModels, allModelsOn, ALL_MODEL_MASK, setShadows, setBasemap, setBasemapStyle, setVeg, setGround, setNodeLabels, setLamps, setEffects, setWeather, setWeatherEvent, setPlanes, onSpeedInput, setMoonTint, onMoonStrength, enterCosmos, cosmosGo, cosmosExit, moonUi, effectsOn, shadowsOn, basemapOn, basemapStyle, vegOn, groundOn, nodesOn, layerMask, cycleSpeed, planesOn, weatherUi, cosmosUi, sceneNodes, activeNode, tunnelXray, selectNode, clearNode, toggleTunnelXray, groundBlocks, hiddenBlocks, activeBlockId, blockPageIdx, blockKw, toggleBlock, setBlockVisible, toggleAllBlocks, selectBlock, focusBlock, jumpBlock, dismissLoading: () => { loading.value = false; } };
  window.__twinLods = () => ({
    veg: vegTileset ? { show: vegTileset.show, tiles: vegTileset.statistics.numberOfTilesWithContentReady, total: vegTileset.statistics.numberOfTilesTotal, tris: vegTileset.statistics.numberOfTrianglesSelected } : null,
    lamps: lampTileset ? { show: lampTileset.show, tiles: lampTileset.statistics.numberOfTilesWithContentReady, total: lampTileset.statistics.numberOfTilesTotal, tris: lampTileset.statistics.numberOfTrianglesSelected } : null,
    ground: groundModel ? { show: groundModel.show, blocks: groundBlocks.value.length, hidden: hiddenBlocks.value.size, selected: activeBlockId.value } : null,
    nodes: { model: !!nodeModel, entities: nodeDS ? nodeDS.entities.values.length : 0, show: nodesOn.value, overlay: !!nodeOverlay, xray: tunnelXray.value },
    vegCount: vegCount.value,
  });
}

function loadTileset() {
  Cesium.Cesium3DTileset.fromUrl(TILESET_URL, {
    customShader: nightShader,
    shadows: Cesium.ShadowMode.ENABLED,
    maximumScreenSpaceError: LOADS.find((l) => l.id === activeLod.value)?.sse ?? 16,
    maximumMemoryUsage: 1024,
    cullWithChildrenBounds: true,
    skipLevelOfDetail: false,
    preloadWhenHidden: false,
    dynamicScreenSpaceError: false,
    // 相机移动/缩放期间暂停新瓦片请求，移动停止后再加载：避免缩放时瓦片请求洪峰把渲染线程拖卡
    cullRequestsWhileMoving: true,
    cullRequestsWhileMovingMultiplier: 20,
  })
    .then((ts) => {
      if (destroyed) {
        ts.destroy();
        return;
      }
      tileset = ts;
      window.__twinTileset = ts;
      viewer.scene.primitives.add(tileset);
      applyTheme();
      initExtraModels();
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
    v41Shot(viewer.scene);
    if (tick % 8 !== 0) return;
    v41PostFrame(viewer.scene);
    if (!tileset) return;
    const st = tileset.statistics || {};
    stats.ready = st.numberOfTilesWithContentReady ?? 0;
    stats.tris = fmt(st.numberOfTrianglesSelected ?? 0);
    stats.sse = tileset.maximumScreenSpaceError;
    const lv = countLevels();
    stats.lv = lv;
    const names = [];
    if (lv[0]) names.push('L0 水系·驳岸·高速');
    if (lv[1]) names.push('L1 主干道·匝道');
    if (lv[2]) names.push('L2 建筑/树木/桥隧/地标');
    if (lv[3]) names.push('杨浦精细模型');
    stats.lodText = names.length ? names.join(' + ') : '加载中';
  };
  viewer.scene.postRender.addEventListener(postRenderHandler);
}

/* ============================================================================
 * 夜景灯光：统一 CustomShader（楼宇窗灯 / 玻璃幕墙 / 地标泛光 / 斜拉索与桥塔 / 路灯灯头 / 航空障碍灯）
 *   COLOR_0 = (class, seed, sub, 1)：class 0.15 窗格 · 0.30 幕墙 · 0.45 地标/桥构 · 0.60 灯头 · 0.80 障碍灯 · 1.0 无
 *   着色器先把 material.diffuse 除以 COLOR_0.rgb 还原贴图原色，因此白天观感完全不受 COLOR_0 影响；
 *   夜间（u_night=1）再按窗格坐标 / 高度 / 时间生成自发光，与夜间 Bloom 叠加出城市灯火。
 * ========================================================================== */
const NIGHT_FS = `
void fragmentMain(FragmentInput fsInput, inout czm_modelMaterial material)
{
  vec4 c0 = fsInput.attributes.color_0;
  float cls = c0.r;
  vec3 inv = max(c0.rgb, vec3(0.08));
  // v7: cls >= 0.90 的新管线模型（landmarks.glb / lamp_cones.glb）自带真实贴图与静态 emissive，
  //     不做顶点色反除；旧模型仍走 COLOR_0 夜间编码反除。
  if (cls < 0.90) {
    material.diffuse = material.diffuse / inv;
  }
  // 图层开关：COLOR_0.a 编码（v29）——
  //   单层：a = 层号/100（0.01..0.10）；v29 地标独立为层 10，普通建筑 6 / 玻璃高层 7，删除冗余层 8
  //   兼容 v12 双层「与」码：a = (10*A + B)/100（如 0.15 = 层 A 且 层 B，现模型不再写出该编码）
  //   0 或 1 表示始终显示（地面 slab 为 0；光锥 cls 0.90 的 a 是透明度渐变，不参与 discard）。
  float lid = floor(c0.a * 100.0 + 0.5);
  if (!(cls > 0.895 && cls < 0.925)) {
    if (lid >= 1.0 && lid <= 10.5) {
      if (mod(floor(u_layers / pow(2.0, lid - 1.0)), 2.0) < 0.5) {
        discard;
      }
    } else if (lid >= 11.0 && lid <= 88.5) {
      float la = floor(lid / 10.0);
      float lb = lid - la * 10.0;
      if (lb >= 1.0 && lb <= 8.5) {
        if (mod(floor(u_layers / pow(2.0, la - 1.0)), 2.0) < 0.5 ||
            mod(floor(u_layers / pow(2.0, lb - 1.0)), 2.0) < 0.5) {
          discard;
        }
      }
    }
  }
  // v12 自建底图风格：地表（闭合高程地面 g_land / g_water / g_bank / g_wall / g_bottom，cls 0.97）按 COLOR_0.g 的
  // 「地表种类」统一重着色；陆地统一城市底色（v13 的连续 greenness 插值由 v14 板块编号取代）。
  //   kind: 1.0 陆地 · 0.85 河流 · 0.70 海 · 0.60 岸坡 · 0.30 外边界侧壁 · 0.15 底板
  //   u_mapstyle: 0 暖白 · 1 暗海蓝 · 2 卫星(保持 GLB 原色) · 3 浅蓝 · 4 浅黄 · 5 浅紫 · 6 普通地图
  // v14 高程板块：COLOR_0.b = 板块编号 / 65536（陆地 1..7162）。块表纹理 u_blockMap（2048×4 RGBA8）：
  //   R=1 可见 / 0 已隐藏（单块开关 → discard  R≥0.5 判定）  G=1 选中高亮  B=实测海拔归一化  A=1
  float blockHl = 0.0;
  if (cls > 0.96 && cls < 0.98) {
    float gkind = c0.g;
    float bid = floor(c0.b * 65536.0 + 0.5);
    vec2 buv = vec2((mod(bid, 2048.0) + 0.5) / 2048.0, (floor(bid / 2048.0) + 0.5) / 4.0);
    vec4 binfo = texture(u_blockMap, buv);
    if (gkind > 0.93) {
      if (binfo.r < 0.5) {
        discard;
      }
      blockHl = binfo.g;
    }
  }
  if (cls > 0.96 && cls < 0.98 && abs(u_mapstyle - 2.0) > 0.5) {
    float kind = c0.g;
    vec3 urban; vec3 green; vec3 waterc; vec3 sea; vec3 bank; vec3 wall; vec3 bottom;
    float nf = 0.16;
    if (u_mapstyle < 0.5) {
      // 暖白（柔和纸感：底图已压柔到 #e6ebf2，地表不再过曝）
      urban = vec3(0.835, 0.858, 0.892);
      green = vec3(0.705, 0.822, 0.690);
      waterc = vec3(0.525, 0.715, 0.865);
      sea = vec3(0.415, 0.605, 0.790);
      bank = vec3(0.745, 0.812, 0.842);
      wall = vec3(0.610, 0.660, 0.735);
      bottom = vec3(0.200, 0.230, 0.300);   // v14: 底板压暗，板块隐藏后露出的基底与陆地反差清晰
      nf = 0.22;
    } else if (u_mapstyle < 1.5) {
      // 暗海蓝科技风
      urban = vec3(0.045, 0.098, 0.170);
      green = vec3(0.050, 0.190, 0.185);
      waterc = vec3(0.055, 0.300, 0.470);
      sea = vec3(0.022, 0.130, 0.260);
      bank = vec3(0.085, 0.290, 0.390);
      wall = vec3(0.030, 0.090, 0.165);
      bottom = vec3(0.008, 0.022, 0.050);
      nf = 0.62;
    } else if (u_mapstyle < 3.5) {
      // 浅蓝
      urban = vec3(0.760, 0.862, 0.962);
      green = vec3(0.575, 0.790, 0.800);
      waterc = vec3(0.365, 0.665, 0.925);
      sea = vec3(0.255, 0.520, 0.825);
      bank = vec3(0.660, 0.805, 0.915);
      wall = vec3(0.520, 0.665, 0.845);
      bottom = vec3(0.190, 0.260, 0.400);
      nf = 0.24;
    } else if (u_mapstyle < 4.5) {
      // 浅黄
      urban = vec3(0.930, 0.888, 0.765);
      green = vec3(0.735, 0.810, 0.560);
      waterc = vec3(0.505, 0.745, 0.805);
      sea = vec3(0.415, 0.640, 0.745);
      bank = vec3(0.865, 0.815, 0.685);
      wall = vec3(0.760, 0.690, 0.565);
      bottom = vec3(0.330, 0.295, 0.230);
      nf = 0.24;
    } else if (u_mapstyle < 5.5) {
      // 浅紫
      urban = vec3(0.855, 0.822, 0.935);
      green = vec3(0.690, 0.730, 0.860);
      waterc = vec3(0.535, 0.690, 0.915);
      sea = vec3(0.420, 0.565, 0.835);
      bank = vec3(0.790, 0.770, 0.905);
      wall = vec3(0.650, 0.600, 0.795);
      bottom = vec3(0.270, 0.240, 0.390);
      nf = 0.24;
    } else {
      // v32 标准对照地图底图上的高程地面（与本地矢量瓦片同一套色：米白陆地 / 浅蓝水系 / 淡绿地块）
      urban = vec3(0.945, 0.933, 0.906);
      green = vec3(0.776, 0.886, 0.729);
      waterc = vec3(0.651, 0.796, 0.941);
      sea = vec3(0.690, 0.816, 0.933);
      bank = vec3(0.820, 0.860, 0.880);
      wall = vec3(0.720, 0.740, 0.770);
      bottom = vec3(0.300, 0.325, 0.370);
      nf = 0.24;
    }
    vec3 c;
    if (kind > 0.93) c = urban;
    else if (kind > 0.78) c = waterc;
    else if (kind > 0.65) c = sea;
    else if (kind > 0.45) c = bank;
    else if (kind > 0.22) c = wall;
    else c = bottom;
    c *= mix(1.0, nf, u_night);
    // 浅色系（暖白/浅蓝/浅黄/浅紫/普通地图）：色板按 sRGB 设计色给出，但场景日光强度 3.0 + IBL≈1.0 会把 0.8+ 的
    // 反照率直接推到过曝纯白（这就是「白色地图太白」的根因）。这里乘 0.42 反照率系数把设计色折算到线性 PBR 受光
    // 范围，受光后恰好回到柔和的浅色；暗海蓝科技风本身已是低反照率，保持 1.0。
    if (u_mapstyle < 0.5 || u_mapstyle > 1.5) {
      c *= 0.42;
    }
    // v14: 选中板块高亮（暖橙），压过底图色与 0.42 系数，日夜均可见
    if (blockHl > 0.5) {
      c = mix(c, vec3(1.0, 0.56, 0.18), 0.78);
    }
    material.diffuse = c;
  }
  if (u_fx < 0.5) {
    return;
  }
  float seed = c0.g;
  float sub = c0.b;
  float tm = u_time;
  vec3 em = vec3(0.0);
  vec3 p = fsInput.attributes.positionMC; // glTF 模型坐标：p.y = 高度，p.xz = 水平面
  vec3 alb = max(material.diffuse, vec3(0.02));
  if (cls >= 0.90) {
    if (cls > 0.99 && cls < 1.01) {
      // v12 道路贴图材质（cls=1.0，去掉静态 emissive 后不再白天发灰）：夜间用自身反照率自发光，白/黄标线自然最亮，
      // 沥青底色很暗 —— 等效于被路灯照亮的湿亮路面 + 发光标线；白天 u_night=0 完全不自发光。
      em = material.diffuse * vec3(1.0, 0.86, 0.68) * (0.85 * u_night);
    } else {
      // v7 真实贴图模型（三件套玻璃幕墙 / 路灯光锥）：白天无自发光，夜间点亮 GLB 静态 emissive
      em = material.emissive * u_night;
    }
    // v14: 选中的高程板块夜间带暖橙自发光（Bloom 下一眼可见）
    if (blockHl > 0.5) {
      em += vec3(1.0, 0.56, 0.20) * (0.22 * u_night);
    }
  } else if (cls < 0.22) {
    // 窗格：住宅/办公/老楼。按「楼层 + 窗格」双随机：整层点亮 + 单窗零散，整体偏暖、低饱和，避免整片 LED 墙
    vec2 cuv = fsInput.attributes.texCoord_0 * 4.0;
    vec2 id = floor(cuv);
    vec2 f = fract(cuv);
    vec3 lo = vec3(0.20, 0.26, 0.0);
    vec3 hi = vec3(0.80, 0.74, 0.0);
    float litRatio = 0.22;
    float gain = 0.80;
    float office = 0.0;
    if (sub > 0.55) {
      lo = vec3(0.28, 0.29, 0.0);
      hi = vec3(0.72, 0.69, 0.0);
      litRatio = 0.18;
      gain = 0.82;
    } else if (sub > 0.33) {
      lo = vec3(0.15, 0.23, 0.0);
      hi = vec3(0.85, 0.77, 0.0);
      litRatio = 0.26;
      gain = 0.92;
      office = 1.0;
    }
    float mask = step(lo.x, f.x) * step(f.x, hi.x) * step(lo.y, f.y) * step(f.y, hi.y);
    float bLit = mix(0.62, 1.32, fract(seed * 13.7));
    float fl = fract(sin((id.y + 1.0) * 12.9898 + seed * 78.233) * 43758.5453);
    float h1 = fract(sin(dot(id + vec2(seed * 37.0, seed * 17.0), vec2(127.1, 311.7))) * 43758.5453);
    float h2 = fract(sin(dot(id + vec2(seed * 11.0, seed * 5.0), vec2(269.5, 183.3))) * 43758.5453);
    float floorOn = step(1.0 - clamp(litRatio * bLit, 0.0, 0.92), fl);
    float lit;
    float bright;
    if (office > 0.5) {
      lit = max(floorOn * step(0.05, h1), step(0.95, h1));
      bright = mix(0.55, 1.0, h2);
    } else {
      float p = clamp(litRatio * bLit * (0.45 + 0.95 * fl), 0.0, 0.95);
      lit = step(1.0 - p, h1);
      bright = mix(0.50, 1.0, h2);
    }
    vec3 warm = mix(vec3(1.0, 0.56, 0.26), vec3(1.0, 0.80, 0.52), h2);
    vec3 tint = mix(warm, vec3(0.74, 0.85, 1.0), step(0.87, h2));
    float grad = mix(0.70, 1.0, smoothstep(0.0, 0.9, f.y));
    em = tint * mask * lit * bright * grad * gain;
  } else if (cls < 0.38) {
    // 玻璃幕墙：以整层为单位亮灯（同层贯通），大多数楼层为暗蓝色反光
    vec2 cuv = fsInput.attributes.texCoord_0 * 4.0;
    vec2 id = floor(cuv);
    vec2 f = fract(cuv);
    float bLit = mix(0.60, 1.35, fract(seed * 13.7));
    float fl = fract(sin((id.y + 1.0) * 12.9898 + seed * 78.233) * 43758.5453);
    float h2 = fract(sin(dot(id + vec2(seed * 5.0, seed * 3.0), vec2(269.5, 183.3))) * 43758.5453);
    float litFloor = step(1.0 - clamp(0.20 * bLit, 0.0, 0.6), fl);
    float glassMask = step(0.03, f.x) * step(f.x, 0.96) * step(0.04, f.y) * step(f.y, 0.82);
    vec3 tint = mix(vec3(0.74, 0.85, 1.0), vec3(1.0, 0.84, 0.60), step(0.62, h2));
    em = tint * glassMask * litFloor * (0.28 + 0.42 * h2) * (0.40 + 0.70 * f.y) * 0.66;
    em += vec3(0.012, 0.020, 0.034) * glassMask;
  } else if (cls < 0.52) {
    if (sub < 0.18) {
      // 上海中心：扭转玻璃幕墙（竖向铝制竖梃 + 层间带）+ 夜间螺旋冷白灯带
      float ang = atan(p.z, p.x);
      float h = p.y;
      float finU = ang * 6.0 + h * 0.0046;
      float fin = smoothstep(0.84, 0.97, abs(fract(finU) - 0.5) * 2.0);
      float fl = smoothstep(0.90, 0.985, abs(fract(h * 0.044) - 0.5) * 2.0);
      material.diffuse = mix(alb, vec3(0.78, 0.86, 0.95), 0.38 * fin + 0.10 * fl);
      material.diffuse *= 0.84 + 0.16 * sin(h * 0.13 + ang * 2.0);
      float spiral = sin(h * 0.016 + ang * 2.0);
      float band = 0.40 + 0.60 * smoothstep(-0.45, 0.85, spiral);
      float top = 0.50 + 0.70 * smoothstep(380.0, 630.0, h);
      em = mix(vec3(0.10, 0.22, 0.46), vec3(0.52, 0.74, 1.0), 0.35 + 0.45 * band) * (0.22 + 0.20 * band);
      em += vec3(0.78, 0.89, 1.0) * fin * 0.62 * (0.50 + 0.50 * smoothstep(120.0, 520.0, h));
      em += vec3(0.36, 0.56, 0.86) * fl * 0.35;
      em *= top;
    } else if (sub < 0.28) {
      // 环球金融中心：竖向铝框 + 蓝色玻璃 + 顶部开口光环
      float ang = atan(p.z, p.x);
      float h = p.y;
      float fin = smoothstep(0.82, 0.96, abs(fract(ang * 3.8197) - 0.5) * 2.0);
      float fl = smoothstep(0.88, 0.98, abs(fract(h * 0.22) - 0.5) * 2.0);
      material.diffuse = mix(alb, vec3(0.80, 0.84, 0.90), 0.40 * fin + 0.14 * fl);
      material.diffuse *= 0.90 + 0.10 * sin(h * 0.19);
      float top = 0.55 + 0.60 * smoothstep(300.0, 492.0, h);
      em = mix(vec3(0.06, 0.18, 0.42), vec3(0.36, 0.64, 1.0), 0.35 + 0.45 * smoothstep(120.0, 420.0, h)) * (0.20 + 0.16 * (1.0 - fin));
      em += vec3(0.62, 0.84, 1.0) * fin * 0.62 * top;
      em += vec3(0.30, 0.52, 0.86) * fl * 0.32;
    } else if (sub < 0.38) {
      // 金茂大厦：金色层间灯带 + 竖向金色棱线
      float ang = atan(p.z, p.x);
      float h = p.y;
      float band = smoothstep(0.78, 0.96, abs(fract(h * 0.235) - 0.5) * 2.0);
      float rib = smoothstep(0.84, 0.97, abs(fract(ang * 2.5465) - 0.5) * 2.0);
      material.diffuse = mix(alb, vec3(0.80, 0.68, 0.46), 0.34 * band + 0.24 * rib);
      float top = 0.60 + 0.55 * smoothstep(280.0, 420.0, h);
      em = vec3(1.0, 0.70, 0.34) * (0.16 + 0.40 * band + 0.22 * rib) * top;
      em += vec3(0.55, 0.36, 0.14) * 0.30;
    } else if (sub < 0.415) {
      // 东方明珠球体：玫红呼吸灯（按球面纬度做轻微明暗，避免整球死白）
      float pulse = 0.86 + 0.14 * sin(tm * 0.9 + p.y * 0.012);
      float shade = 0.74 + 0.26 * smoothstep(-0.8, 0.8, sin(p.y * 0.14));
      em = mix(alb, vec3(1.0, 0.27, 0.54), 0.74) * pulse * shade * 0.86;
    } else if (sub < 0.425) {
      em = alb * vec3(0.82, 0.90, 1.0) * 0.72;
    } else if (sub < 0.435) {
      em = mix(alb, vec3(0.92, 0.82, 0.92), 0.42) * 0.52;
    } else if (sub < 0.445) {
      em = alb * vec3(1.0, 0.88, 0.72) * 0.60;
    } else if (sub < 0.515) {
      em = mix(alb, vec3(1.0, 0.95, 0.86), 0.38) * 1.15;
    } else if (sub < 0.525) {
      em = alb * vec3(0.88, 0.94, 1.0) * 1.05;
    } else if (sub < 0.545) {
      em = alb * vec3(1.0, 0.88, 0.72) * 0.95;
    } else if (sub < 0.575) {
      em = alb * vec3(0.72, 0.82, 0.95) * 0.42;
    } else {
      em = alb * vec3(0.78, 0.84, 0.95) * 0.24;
    }
  } else if (cls < 0.70) {
    em = alb * vec3(1.0, 0.83, 0.58) * 4.2;
  } else if (cls < 0.90) {
    float blink = 0.35 + 0.65 * step(0.0, sin(tm * 2.4 + seed * 6.283));
    em = vec3(1.0, 0.10, 0.05) * blink * 3.0;
  }
  material.emissive = em + material.diffuse * u_moon;
}
`;

function buildNightShader() {
  return new Cesium.CustomShader({
    uniforms: {
      u_night: { type: Cesium.UniformType.FLOAT, value: 0.0 },
      u_time: { type: Cesium.UniformType.FLOAT, value: 0.0 },
      u_fx: { type: Cesium.UniformType.FLOAT, value: 1.0 },
      u_layers: { type: Cesium.UniformType.FLOAT, value: 895.0 },
      u_mapstyle: { type: Cesium.UniformType.FLOAT, value: 1.0 },
      u_moon: { type: Cesium.UniformType.VEC3, value: new Cesium.Cartesian3(0.03, 0.033, 0.04) },
      // v14: 高程地面板块块表纹理（2048×4 RGBA8，R 可见 / G 选中 / B 海拔归一化）
      u_blockMap: { type: Cesium.UniformType.SAMPLER_2D, value: makeBlockTexture() },
    },
    fragmentShaderText: NIGHT_FS,
  });
}

/* ---------------- 夜间路灯：光晕精灵（tiles/lamps.json，仅夜间显示，可开关） ---------------- */
function makeGlowCanvas() {
  const cv = document.createElement('canvas');
  cv.width = 48;
  cv.height = 48;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(24, 24, 0, 24, 24, 24);
  g.addColorStop(0.0, 'rgba(255,255,255,1)');
  g.addColorStop(0.16, 'rgba(255,244,214,0.95)');
  g.addColorStop(0.40, 'rgba(255,206,120,0.42)');
  g.addColorStop(0.72, 'rgba(255,180,80,0.12)');
  g.addColorStop(1.0, 'rgba(255,170,60,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 48, 48);
  return cv.toDataURL('image/png');
}

function updateLampVisibility() {
  if (lampCollection) lampCollection.show = effectsOn.value && theme.value === 'night' && lampsOn.value;
  lampShown = !!(lampCollection && lampCollection.show);
  updatePoolVisibility();
}

function setLamps(on) {
  lampsOn.value = !!on;
  updateLampVisibility();
}

function initLamps() {
  if (!viewer || destroyed) return;
  enuPlaneToCart(0, 0, 0);
  lampCollection = new Cesium.BillboardCollection({ scene: viewer.scene });
  lampCollection.show = false;
  viewer.scene.primitives.add(lampCollection);
  const img = makeGlowCanvas();
  fetch(LAMPS_URL)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))))
    .then((d) => {
      if (destroyed || !lampCollection) return;
      const arr = (d && d.lamps) || [];
      const warm = Cesium.Color.fromCssColorString('#FFD7A0');
      const cool = Cesium.Color.fromCssColorString('#E6F0FF');
      const pos = new Cesium.Cartesian3();
      // 同一张光晕贴图按 (尺寸, 颜色) 复用少量图集条目；路灯数量大时按距离中心截取，避免图集膨胀
      const MAX_HALO = 9000;
      refs: for (let i = 0; i < arr.length; i += 1) {
        const L = arr[i];
        enuPlaneToCart(L[0], L[1], L[2] + 0.18, pos);
        const isBridge = L[4] === 1;
        lampCollection.add({
          position: Cesium.Cartesian3.clone(pos),
          image: img,
          color: isBridge ? warm : (i % 4 === 0 ? cool : warm),
          width: isBridge ? 12 : 9,
          height: isBridge ? 12 : 9,
          sizeInMeters: true,
          scaleByDistance: new Cesium.NearFarScalar(50, 1.3, 3200, 0.55),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0.0, 5600.0),
        });
      }
      lampCount.value = arr.length;
      updateLampVisibility();
      initLightPools(arr);
    })
    .catch((err) => console.warn('[digital-twin] lamps load failed', err && err.message));
}

/* ---------------- 无人机：陆家嘴停机坪 · 聚焦 · 起飞 · 键盘/鼠标飞行 · 指定点降落 · 关闭 ---------------- */
const DOCK = { e: 2715.0, n: 976.0, u: 3.0, yaw: 2.25 };
const DRONE_FLOOR = 2.3;
const DRONE_CEIL = 1300.0;
const droneS = {
  e: DOCK.e, n: DOCK.n, u: DOCK.u, yaw: DOCK.yaw, pitch: -0.16,
  vf: 0, vr: 0, vu: 0, mode: 'docked', view: false, pick: false,
  tgt: null, active: false, msg: '',
};
const droneKeys = Object.create(null);
const _projCart = new Cesium.Cartesian3();

function droneKeysClear() {
  for (const k in droneKeys) droneKeys[k] = false;
}

function droneStateText() {
  const m = droneS.mode;
  if (m === 'flying') return '飞行中';
  if (m === 'landing') return '进场降落';
  if (m === 'landed') return '已降落';
  return '停泊待命';
}

function droneSetUi() {
  droneUi.active = droneS.active;
  droneUi.mode = droneS.mode;
  droneUi.view = droneS.view;
  droneUi.pick = droneS.pick;
  droneUi.alt = droneS.u.toFixed(1);
  droneUi.spd = Math.hypot(droneS.vf, droneS.vr, droneS.vu).toFixed(1);
  droneUi.yaw = String(Math.round((((droneS.yaw * 180) / Math.PI) % 360 + 360) % 360));
  droneUi.stateText = droneStateText();
  droneUi.msg = droneS.msg;
}

function initDrone() {
  if (!viewer || destroyed) return;
  enuPlaneToCart(0, 0, 0);
  droneDS = new Cesium.CustomDataSource('drone');
  viewer.dataSources.add(droneDS);
  droneEntity = droneDS.entities.add({
    name: 'twin-drone',
    position: new Cesium.CallbackProperty(() => enuPlaneToCart(droneS.e, droneS.n, droneS.u, new Cesium.Cartesian3()), false),
    orientation: new Cesium.CallbackProperty(() => {
      const p = enuPlaneToCart(droneS.e, droneS.n, droneS.u, new Cesium.Cartesian3());
      // heading 顺时针自北起算：模型 +X（机头）指向 (sin h, cos h) => h = π/2 − yaw（yaw 为自东逆时针）
      return Cesium.Transforms.headingPitchRollQuaternion(p, new Cesium.HeadingPitchRoll(Math.PI / 2 - droneS.yaw, 0, 0));
    }, false),
    model: new Cesium.ModelGraphics({
      uri: DRONE_GLB,
      scale: 3.2,
      minimumPixelSize: 20,
      maximumScale: 90,
      shadows: Cesium.ShadowMode.DISABLED,
    }),
  });
  droneDS.show = false;
  droneSetUi();
}

function projectPlanePoint(e, n, u) {
  if (!viewer) return null;
  const cart = enuPlaneToCart(e, n, u, _projCart);
  const cam = viewer.camera;
  Cesium.Cartesian3.subtract(cart, cam.positionWC, _toPoint);
  if (Cesium.Cartesian3.dot(_toPoint, cam.directionWC) <= 0) return null;
  const w = Cesium.SceneTransforms.worldToWindowCoordinates(viewer.scene, cart, _proj);
  if (!w || !isFinite(w.x) || !isFinite(w.y)) return null;
  return { x: w.x, y: w.y };
}

function pickDrone(mx, my) {
  if (!viewer || !droneS.active) return false;
  const w = projectPlanePoint(droneS.e, droneS.n, droneS.u + 0.4);
  if (!w) return false;
  return Math.hypot(mx - w.x, my - w.y) <= 28;
}

function cartToEnu(cart) {
  if (!enuFrame) enuPlaneToCart(0, 0, 0);
  if (!_invEnu) _invEnu = Cesium.Matrix4.inverseTransformation(enuFrame, new Cesium.Matrix4());
  const p = Cesium.Matrix4.multiplyByPoint(_invEnu, cart, new Cesium.Cartesian3());
  return { e: p.x, n: p.y, u: p.z };
}

function vecToEnu(v) {
  if (!enuFrame) enuPlaneToCart(0, 0, 0);
  if (!_invEnu) _invEnu = Cesium.Matrix4.inverseTransformation(enuFrame, new Cesium.Matrix4());
  const p = Cesium.Matrix4.multiplyByPointAsVector(_invEnu, v, new Cesium.Cartesian3());
  return { e: p.x, n: p.y, u: p.z };
}

function droneActivate() {
  if (!droneDS) return;
  droneS.active = true;
  droneS.mode = 'docked';
  droneS.e = DOCK.e;
  droneS.n = DOCK.n;
  droneS.u = DOCK.u;
  droneS.yaw = DOCK.yaw;
  droneS.pitch = -0.16;
  droneS.vf = droneS.vr = droneS.vu = 0;
  droneS.tgt = null;
  droneS.pick = false;
  droneS.view = false;
  droneS.msg = '无人机已停放在陆家嘴中心绿地停机坪 · 点击无人机聚焦';
  droneDS.show = true;
  if (droneEntity) droneEntity.show = true;
  droneSetUi();
}

function droneFocus(duration = 1.25) {
  if (!droneS.active || !viewer) return;
  const cz = cartToEnu(viewer.camera.positionWC);
  let dx = cz.e - droneS.e;
  let dy = cz.n - droneS.n;
  const dl = Math.hypot(dx, dy) || 1;
  dx /= dl;
  dy /= dl;
  const eyeH = Math.max(droneS.u + 9.0, Math.min(cz.u, droneS.u + 40));
  flyTo([droneS.e + dx * 17, droneS.n + dy * 17, eyeH], [droneS.e, droneS.n, droneS.u + 0.8], duration);
}

function droneTakeoff() {
  if (!droneS.active) return;
  if (droneS.mode === 'flying' || droneS.mode === 'landing') return;
  droneS.mode = 'flying';
  droneS.tgt = null;
  droneS.vu = 3.5;
  droneS.msg = droneS.view
    ? '无人机视角飞行中 · W/S 前后 A/D 左右 Q/E 升降 · 鼠标拖拽旋转'
    : '已起飞 · W/S 前后 A/D 左右 Q/E 升降 · ←/→ 转向 ↑/↓ 俯仰';
  droneSetUi();
}

function groundUnder(e, n) {
  try {
    const w = projectPlanePoint(e, n, 2.4);
    if (w) {
      const win = new Cesium.Cartesian2(w.x, w.y);
      const pk = viewer.scene.pick(win);
      if (!(pk && pk.id === droneEntity)) {
        const cart = viewer.scene.pickPosition(win);
        if (cart) {
          const en = cartToEnu(cart);
          if (isFinite(en.u)) return Math.max(DRONE_FLOOR, Math.min(en.u, 900));
        }
      }
    }
  } catch (err) {
    /* pickPosition may be unavailable on some GPUs: fall back to the street datum */
  }
  return DRONE_FLOOR;
}

function droneLandHere() {
  if (!droneS.active) return;
  if (droneS.mode === 'docked' || droneS.mode === 'landed') return;
  const g = groundUnder(droneS.e, droneS.n);
  droneS.tgt = { e: droneS.e, n: droneS.n, u: g };
  droneS.mode = 'landing';
  droneS.pick = false;
  droneS.msg = '原地降落中…';
  droneSetUi();
}

function droneArmPick() {
  if (!droneS.active) return;
  droneS.pick = !droneS.pick;
  if (droneS.pick) {
    if (droneS.mode === 'docked' || droneS.mode === 'landed') {
      // 先升空悬停，才能飞往指定点
      droneS.mode = 'flying';
      droneS.vu = 3.0;
    }
    droneS.msg = '请在地面或楼顶点击选择降落点（Esc 取消）';
  } else {
    droneS.msg = '已取消选择降落点';
  }
  droneSetUi();
}

function pickLandingPoint(mx, my) {
  const win = new Cesium.Cartesian2(mx, my);
  let cart = null;
  try {
    // 无人机视角下相机就在机身里：点击若先命中自身模型则忽略，改用地表椭球求交
    const pk = viewer.scene.pick(win);
    if (!(pk && pk.id === droneEntity)) cart = viewer.scene.pickPosition(win);
  } catch (err) {
    cart = null;
  }
  if (!cart) {
    try {
      cart = viewer.camera.pickEllipsoid(win, viewer.scene.globe.ellipsoid);
    } catch (err) {
      cart = null;
    }
  }
  if (!cart) {
    droneS.msg = '未拾取到位置，请点击地面 / 桥面 / 楼顶';
    droneSetUi();
    return;
  }
  const en = cartToEnu(cart);
  if (!isFinite(en.e) || Math.hypot(en.e - droneS.e, en.n - droneS.n) > 4000) {
    droneS.msg = '降落点超出 4 km 范围，请重新选择';
    droneSetUi();
    return;
  }
  droneS.tgt = { e: en.e, n: en.n, u: Math.max(DRONE_FLOOR, Math.min(en.u, 900)) };
  droneS.pick = false;
  droneS.mode = 'landing';
  droneS.msg = '前往指定点降落…';
  droneSetUi();
}

function droneToggleView() {
  if (!viewer) return;
  if (!droneS.view) {
    // 从当前相机视角直接接管：无人机瞬移到相机位置，沿相机朝向继续飞行
    const cam = viewer.camera;
    const cp = cartToEnu(cam.positionWC);
    const cd = vecToEnu(cam.directionWC);
    if (!droneS.active) {
      droneS.active = true;
      if (droneDS) droneDS.show = true;
    }
    droneS.e = cp.e;
    droneS.n = cp.n;
    droneS.u = Math.max(DRONE_FLOOR, Math.min(DRONE_CEIL, cp.u));
    droneS.yaw = Math.atan2(cd.n, cd.e);
    droneS.pitch = Math.max(-1.25, Math.min(0.45, Math.asin(Math.max(-1, Math.min(1, cd.u)))));
    droneS.vf = droneS.vr = droneS.vu = 0;
    droneS.view = true;
    droneS.pick = false;
    if (droneS.mode !== 'landing') droneS.mode = 'flying';
    // 第一人称视角：相机就在机身位置，隐藏自身模型，避免双面材质内壁挡住画面
    if (droneEntity) droneEntity.show = false;
    droneS.msg = '无人机视角已开启 · 从当前视角继续飞行（W/S/A/D/Q/E，鼠标拖拽旋转）';
    viewer.scene.screenSpaceCameraController.enableInputs = false;
  } else {
    droneS.view = false;
    droneS.vf = droneS.vr = droneS.vu = 0;
    if (droneEntity) droneEntity.show = droneS.active;
    droneS.msg = '已退出无人机视角 · 相机保持当前位置';
    viewer.scene.screenSpaceCameraController.enableInputs = true;
  }
  droneSetUi();
}

function droneClose() {
  droneS.active = false;
  droneS.view = false;
  droneS.pick = false;
  droneS.mode = 'docked';
  droneS.vf = droneS.vr = droneS.vu = 0;
  droneS.tgt = null;
  droneS.e = DOCK.e;
  droneS.n = DOCK.n;
  droneS.u = DOCK.u;
  droneS.yaw = DOCK.yaw;
  if (droneDS) droneDS.show = false;
  if (droneEntity) droneEntity.show = true;
  if (viewer) viewer.scene.screenSpaceCameraController.enableInputs = true;
  droneS.msg = '无人机已关闭 · 当前视角保持不变';
  droneSetUi();
}

function applyDroneCamera() {
  const cam = viewer.camera;
  const pos = enuPlaneToCart(droneS.e, droneS.n, droneS.u, new Cesium.Cartesian3());
  const ce = Math.cos(droneS.yaw) * Math.cos(droneS.pitch);
  const cn = Math.sin(droneS.yaw) * Math.cos(droneS.pitch);
  const cu = Math.sin(droneS.pitch);
  const F = enuFrame;
  const dir = new Cesium.Cartesian3(
    F[0] * ce + F[4] * cn + F[8] * cu,
    F[1] * ce + F[5] * cn + F[9] * cu,
    F[2] * ce + F[6] * cn + F[10] * cu,
  );
  Cesium.Cartesian3.normalize(dir, dir);
  const up = new Cesium.Cartesian3(F[8], F[9], F[10]);
  cam.setView({ destination: pos, orientation: { direction: dir, up } });
}

function stepDrone(nowMs) {
  if (!droneS.active || !viewer) {
    droneLastT = nowMs;
    return;
  }
  const dt = Math.min(0.06, Math.max(0.001, (nowMs - (droneLastT || nowMs)) / 1000));
  droneLastT = nowMs;
  const k = droneKeys;
  if (droneS.mode === 'flying') {
    const rot = dt * 1.6;
    if (k.ArrowLeft) droneS.yaw += rot;
    if (k.ArrowRight) droneS.yaw -= rot;
    if (k.ArrowUp) droneS.pitch = Math.min(0.55, droneS.pitch + dt * 0.9);
    if (k.ArrowDown) droneS.pitch = Math.max(-1.25, droneS.pitch - dt * 0.9);
    const fIn = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0);
    const rIn = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
    const uIn = ((k.KeyE || k.Space) ? 1 : 0) - ((k.KeyQ || k.ShiftLeft || k.KeyC) ? 1 : 0);
    const kk = Math.min(1, dt * 4.0);
    droneS.vf += (fIn * 34.0 - droneS.vf) * kk;
    droneS.vr += (rIn * 18.0 - droneS.vr) * kk;
    droneS.vu += (uIn * 13.0 - droneS.vu) * kk;
    const cy = Math.cos(droneS.yaw);
    const sy = Math.sin(droneS.yaw);
    droneS.e += (cy * droneS.vf + sy * droneS.vr) * dt;
    droneS.n += (sy * droneS.vf - cy * droneS.vr) * dt;
    droneS.u = Math.max(DRONE_FLOOR, Math.min(DRONE_CEIL, droneS.u + droneS.vu * dt));
  } else if (droneS.mode === 'landing' && droneS.tgt) {
    const t = droneS.tgt;
    const dx = t.e - droneS.e;
    const dy = t.n - droneS.n;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.25) {
      const hSpd = Math.min(38.0, Math.max(3.0, dist * 0.9));
      const st = Math.min(dist, hSpd * dt);
      droneS.e += (dx / dist) * st;
      droneS.n += (dy / dist) * st;
      const ty = Math.atan2(dy, dx);
      let dyaw = ty - droneS.yaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      droneS.yaw += dyaw * Math.min(1, dt * 3.0);
      if (droneS.u > t.u + 1.2) droneS.u = Math.max(t.u + 1.2, droneS.u - 4.0 * dt);
    } else if (droneS.u > t.u + 0.06) {
      droneS.u = Math.max(t.u, droneS.u - Math.max(2.6, (droneS.u - t.u) * 2.4) * dt);
    } else {
      droneS.u = t.u;
      droneS.mode = 'landed';
      droneS.vf = droneS.vr = droneS.vu = 0;
      droneS.tgt = null;
      droneS.msg = '已降落指定位置 · 可再次起飞或关闭';
    }
  }
  if (droneS.view && droneS.mode !== 'docked') applyDroneCamera();
  if (nowMs - droneHudT > 110) {
    droneHudT = nowMs;
    droneUi.alt = droneS.u.toFixed(1);
    droneUi.spd = Math.hypot(droneS.vf, droneS.vr, droneS.vu).toFixed(1);
    droneUi.yaw = String(Math.round((((droneS.yaw * 180) / Math.PI) % 360 + 360) % 360));
    droneUi.mode = droneS.mode;
    droneUi.stateText = droneStateText();
    droneUi.msg = droneS.msg;
    droneUi.pick = droneS.pick;
    droneUi.view = droneS.view;
    droneUi.active = droneS.active;
  }
}

function isTyping(e) {
  const t = e && e.target;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
}

function onKeyDown(e) {
  if (isTyping(e)) return;
  if (e.key === '/') {
    e.preventDefault();
    if (searchInputEl.value) searchInputEl.value.focus();
    return;
  }
  if (e.code === 'KeyH') { cleanScreen.value = !cleanScreen.value; return; }
  if (e.code === 'KeyP') { takeShot(); return; }
  if (e.code === 'F8') { e.preventDefault(); showInfo.value = !showInfo.value; return; }
  if (e.code === 'Escape') {
    cleanScreen.value = false;
    showInfo.value = false;
    if (droneS.pick) {
      droneS.pick = false;
      droneS.msg = '已取消选择降落点';
      droneSetUi();
    }
    return;
  }
  if (!droneS.active) return;
  if ((e.code === 'Space' || e.code === 'Enter') && (droneS.mode === 'docked' || droneS.mode === 'landed')) {
    e.preventDefault();
    droneTakeoff();
    return;
  }
  droneKeys[e.code] = true;
  if (droneS.view && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].indexOf(e.code) >= 0) {
    e.preventDefault();
  }
}

function onKeyUp(e) {
  droneKeys[e.code] = false;
  if (droneS.view && (e.code === 'Space' || e.code.indexOf('Arrow') === 0)) e.preventDefault();
}

function onCanvasDown(e) {
  if (!droneS.active || !droneS.view || e.button !== 0) return;
  droneDrag = { x: e.clientX, y: e.clientY };
}

function onDragMove(e) {
  if (!droneDrag || !droneS.view) return;
  const dx = e.clientX - droneDrag.x;
  const dy = e.clientY - droneDrag.y;
  droneDrag.x = e.clientX;
  droneDrag.y = e.clientY;
  droneS.yaw -= dx * 0.0026;
  droneS.pitch = Math.max(-1.25, Math.min(0.5, droneS.pitch - dy * 0.0020));
}

function onDragUp() {
  droneDrag = null;
}

/* ---------------- 场景内搜索框：数据库桥梁（/api/bridges）+ 三维桥梁 + 地标 + 经纬度 ---------------- */
const POI = [
  { name: '东方明珠广播电视塔', keys: '东方明珠 明珠 电视塔 pearl tower', e: 2054.6, n: 1274.7, eye: [1180, 2060, 250], tgt: [2054.6, 1274.7, 190] },
  { name: '上海中心大厦', keys: '上海中心 中心大厦 shanghai tower 第一高楼', e: 2630.3, n: 569.8, eye: [1780, 1330, 280], tgt: [2630.3, 569.8, 260] },
  { name: '上海环球金融中心', keys: '环球金融中心 环球 开瓶器 swfc', e: 2790.9, n: 686.4, eye: [1820, 1320, 250], tgt: [2790.9, 686.4, 220] },
  { name: '金茂大厦', keys: '金茂 金茂大厦 jinmao', e: 2638.4, n: 761.0, eye: [1800, 1420, 215], tgt: [2638.4, 761.0, 180] },
  { name: '陆家嘴中心绿地', keys: '陆家嘴 中心绿地 公园 停机坪 无人机', e: 2715.0, n: 976.0, eye: [2080, 1600, 175], tgt: [2715.0, 976.0, 40] },
  { name: '外滩', keys: '外滩 万国建筑博览群 bund 黄浦江', e: 1730.0, n: 1130.0, eye: [1150, 1760, 170], tgt: [1830.0, 900.0, 30] },
  { name: '人民广场', keys: '人民广场 市政府 南京路', e: 0.0, n: 60.0, eye: [360, -660, 250], tgt: [0.0, 60.0, 10] },
  { name: '豫园', keys: '豫园 城隍庙', e: 1743.0, n: -320.0, eye: [1330, -760, 190], tgt: [1743.0, -320.0, 12] },
];

async function loadDbBridges() {
  try {
    const { data } = await client.get('/bridges', { params: { page: 1, pageSize: 2000 } });
    const recs = (data && data.records) || [];
    recs.forEach((r, i) => {
      r._displayIdx = i + 1;
    });
    dbBridges.value = recs;
    dbBridgeTotal.value = (data && data.total) || recs.length;
  } catch (e) {
    console.warn('[digital-twin] bridge database search unavailable:', e && e.message);
  }
}

function findNodeForRec(rec) {
  if (!rec) return null;
  const list = sceneNodes.value || [];
  if (!list.length) return null;
  const idx = Number(rec._displayIdx);
  const code = String(rec.code || '');
  const name = String(rec.name || '');
  return (
    list.find((n) => (code && n.code && n.code === code) || (n.idx === idx && (!name || n.name === name))) ||
    list.find((n) => name && n.name === name && Math.abs((n.lon || 0) - Number(rec.lon || 0)) < 0.001) ||
    null
  );
}

function runSearch(commit) {
  const kw = String(searchKw.value || '').trim();
  if (!kw) {
    searchResults.value = [];
    searchOpen.value = false;
    return;
  }
  const low = kw.toLowerCase();
  const out = [];
  const cm = kw.match(/^(-?\d{1,3}(?:\.\d+)?)\s*[,，\s]\s*(-?\d{1,2}(?:\.\d+)?)$/);
  if (cm) {
    const lon = Number(cm[1]);
    const lat = Number(cm[2]);
    if (lon > 120.8 && lon < 122.3 && lat > 30.5 && lat < 32.0) {
      out.push({ type: 'coord', label: `坐标 ${lon.toFixed(5)}, ${lat.toFixed(5)}`, sub: 'WGS84 经纬度 · 聚焦该坐标', lon, lat });
    }
  }
  for (let i = 0; i < POI.length; i += 1) {
    const p = POI[i];
    if (p.name.toLowerCase().indexOf(low) >= 0 || p.keys.toLowerCase().indexOf(low) >= 0) {
      out.push({ type: 'poi', label: p.name, sub: '地标 / 片区 · 飞行聚焦', poi: p });
    }
  }
  for (let i = 0; i < bridges.value.length; i += 1) {
    const b = bridges.value[i];
    if (String(b.name || '').toLowerCase().indexOf(low) >= 0 || String(b.key || '').toLowerCase().indexOf(low) >= 0) {
      out.push({ type: 'bridge3d', label: b.name, sub: '三维场景桥梁 · 聚焦桥体', bridge: b });
    }
  }
  let nDb = 0;
  for (let i = 0; i < dbBridges.value.length && nDb < 10; i += 1) {
    const r = dbBridges.value[i];
    const nm = String(r.name || '');
    if (String(r._displayIdx) === kw || nm.toLowerCase().indexOf(low) >= 0 || String(r.code || '').toLowerCase().indexOf(low) >= 0) {
      const lon = Number(r.lon);
      const lat = Number(r.lat);
      const coordTxt = Number.isFinite(lon) && Number.isFinite(lat) && Math.abs(lon) > 1 ? ` · ${lon.toFixed(4)}, ${lat.toFixed(4)}` : '';
      const nd = findNodeForRec(r);
      const sub = nd
        ? `数据库${nd.is_tunnel ? '隧道' : '桥梁'}节点 · #${nd.idx} · ${nd.type}${nd.district ? ' · ' + nd.district : ''}${nd.road_name ? ' · ' + nd.road_name : ''}`
        : `数据库坐标 · #${r._displayIdx}${r.district ? ' · ' + r.district : ''}${coordTxt}`;
      out.push({ type: 'db', label: nm || `桥梁 #${r._displayIdx}`, sub, rec: r, node: nd });
      nDb += 1;
    }
  }
  searchResults.value = out.slice(0, 16);
  searchOpen.value = true;
  if (commit && out.length) chooseSearch(out[0]);
}

function onSearchFocus() {
  if (searchResults.value.length) searchOpen.value = true;
}

function clearSearch() {
  searchKw.value = '';
  searchResults.value = [];
  searchOpen.value = false;
}

function chooseSearch(r) {
  searchOpen.value = false;
  if (!viewer) return;
  if (r.type === 'coord') {
    const e = (r.lon - LON0) * KX;
    const n = (r.lat - LAT0) * KY;
    activePreset.value = '';
    activeBridge.value = '';
    flyTo([e - 220, n - 340, 210], [e, n, 8], 1.8);
  } else if (r.type === 'poi') {
    activePreset.value = '';
    activeBridge.value = '';
    flyTo(r.poi.eye, r.poi.tgt, 1.8);
  } else if (r.type === 'bridge3d') {
    // v11: 跨江大桥同时是数据库节点 → 走节点选中（聚焦 + 标签高亮 + 信息卡），否则仅聚焦
    const nd = (sceneNodes.value || []).find((n) => n.iconic === r.bridge.key);
    if (nd) selectNode(nd);
    else focusBridge(r.bridge);
  } else if (r.type === 'db') {
    const rec = r.rec;
    const node = r.node || findNodeForRec(rec);
    if (node) {
      // v11: 命中数据库桥隧节点 → 定位 + 高亮独立模型 + 名称序号标注 + 信息卡（隧道自动进入透视）
      selectNode(node);
    } else {
      const lon = Number(rec.lon);
      const lat = Number(rec.lat);
      if (Number.isFinite(lon) && Number.isFinite(lat) && Math.abs(lon) > 1) {
        const e = (lon - LON0) * KX;
        const n = (lat - LAT0) * KY;
        activePreset.value = '';
        activeBridge.value = '';
        flyTo([e - 240, n - 360, 225], [e, n, 8], 1.8);
      }
    }
  }
  // keep the chosen keyword in the box (like the map view search) but collapse the list
  if (r.type !== 'coord') searchKw.value = r.label;
  else searchKw.value = r.label;
}

onMounted(() => {
  loadColWidths();
  window.addEventListener('pointerup', onGlobalPointerUp, true);
  window.addEventListener('blur', onGlobalPointerUp);
  initViewer();
  startStatsLoop();
  loadBridgeIndex();
  loadDbBridges();
  loadSceneNodes();
  loadGroundBlocks();
  initLamps();
  initDrone();
  initWeather();
  initCosmos();
  initPlanes();
  initEcoLods();
  loadTileset();
  if (rootEl.value) rootEl.value.addEventListener('wheel', onCesiumWheel, { passive: true });
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onDragMove);
  window.addEventListener('mouseup', onDragUp);
  if (window.ResizeObserver && cesiumEl.value) {
    resizeObserver = new ResizeObserver(() => {
      if (viewer && !destroyed) viewer.resize();
    });
    resizeObserver.observe(cesiumEl.value);
  }
});

onBeforeUnmount(() => {
  destroyed = true;
  document.body.classList.remove('v41-clean');
  window.removeEventListener('pointerup', onGlobalPointerUp, true);
  window.removeEventListener('blur', onGlobalPointerUp);
  if (galaxyBg) {
    try { galaxyBg.dispose(); } catch (e) { /* ignore */ }
    galaxyBg = null;
  }
  traffic = [];
  trafficShown = false;
  window.removeEventListener('keydown', onKeyDown);
  window.removeEventListener('keyup', onKeyUp);
  window.removeEventListener('mousemove', onDragMove);
  window.removeEventListener('mouseup', onDragUp);
  if (rootEl.value) rootEl.value.removeEventListener('wheel', onCesiumWheel);
  if (weather) {
    try {
      weather.dispose();
    } catch (e) {
      /* ignore */
    }
    weather = null;
  }
  if (cosmos) {
    try {
      cosmos.dispose();
    } catch (e) {
      /* ignore */
    }
    cosmos = null;
  }
  planeDS = null;
  flights = [];
  droneKeysClear();
  droneS.active = false;
  droneS.view = false;
  if (window.__twinTraffic) window.__twinTraffic = null;
  if (atmosphere) {
    try {
      atmosphere.dispose();
    } catch (e) {
      /* ignore */
    }
    atmosphere = null;
  }
  if (trafficDS) {
    trafficDS = null;
  }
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
      if (landmarkModel) {
        viewer.scene.primitives.remove(landmarkModel);
        landmarkModel = null;
      }
      if (lampTileset) {
        viewer.scene.primitives.remove(lampTileset);
        lampTileset = null;
      }
      if (vegTileset) {
        viewer.scene.primitives.remove(vegTileset);
        vegTileset = null;
      }
      if (groundModel) {
        viewer.scene.primitives.remove(groundModel);
        groundModel = null;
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

/* v21: 程序化银河背景（太空视角淡入） */
.galaxy-bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 0;
  display: block;
  opacity: 0;
  pointer-events: none;
  background: #000;
  transition: opacity 0.9s ease;
}
.galaxy-bg.show {
  opacity: 1;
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

/* 黄昏霞光层（跟随太阳） */
.sky-fx {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  transition: opacity 0.5s ease;
  mix-blend-mode: screen;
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
  /* 夜间：城市灯光映亮的青蓝色地平线薄雾 + 暗角，贴近星空夜景参考图 */
  background:
    linear-gradient(180deg, rgba(0, 0, 0, 0) 48%, rgba(64, 156, 188, 0.10) 70%, rgba(26, 92, 132, 0.22) 100%),
    radial-gradient(ellipse at 50% 46%, rgba(0, 0, 0, 0) 40%, rgba(0, 6, 18, 0.58) 100%);
}
.is-space .scene-tint {
  background: none;
}
.is-space .scene-backdrop {
  background: #000 !important;
}

/* ---------- 时间 / 太阳轨迹卡片 ---------- */
.time-card {
  padding: 10px 12px 10px;
}
.time-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #8aa4bf;
  box-shadow: 0 0 8px rgba(138, 164, 191, 0.7);
  flex: none;
}
.time-dot.sun {
  background: #ffd166;
  box-shadow: 0 0 10px rgba(255, 190, 80, 0.9);
}
.tc-clock {
  margin-left: auto;
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.5px;
  color: #f3f8ff;
}
.tc-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 6px;
  font-size: 11.5px;
  color: var(--dim);
}
.tc-row b {
  color: #f3f8ff;
  font-weight: 600;
  font-family: "JetBrains Mono", Consolas, monospace;
}
.tc-slider {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 4px;
  margin: 10px 0 8px;
  border-radius: 999px;
  background: linear-gradient(90deg, #1c2f52 0%, #3f6fa8 25%, #ffd166 50%, #e2854a 75%, #1c2f52 100%);
  outline: none;
  cursor: pointer;
}
.tc-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #fff;
  border: 2px solid #38bdf8;
  box-shadow: 0 0 8px rgba(56, 189, 248, 0.8);
  cursor: pointer;
}
.tc-slider::-moz-range-thumb {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #fff;
  border: 2px solid #38bdf8;
  cursor: pointer;
}
.tc-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.tc-cycle-text {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.tc-cycle-text .toggle-name {
  font-size: 11.5px;
  color: var(--txt);
}
.tc-cycle-text .toggle-sub {
  font-size: 10px;
  color: var(--dim);
  white-space: nowrap;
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
.node-card,
.time-card,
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
  top: 96px;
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
/* v21: 标题栏「?」—— 按住显示长说明，松开隐藏 */
.title-help {
  width: 20px;
  height: 20px;
  margin-left: 2px;
  padding: 0;
  flex: none;
  border-radius: 50%;
  border: 1px solid rgba(56, 189, 248, 0.5);
  background: rgba(56, 189, 248, 0.12);
  color: var(--acc);
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 12px;
  font-weight: 700;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
  touch-action: none;
  transition: background 0.18s ease, color 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
}
.title-help:hover,
.title-help.active {
  background: rgba(56, 189, 248, 0.3);
  border-color: #38bdf8;
  color: #fff;
  box-shadow: 0 0 12px rgba(56, 189, 248, 0.5);
}
.title-desc-pop {
  position: absolute;
  z-index: 16;
  left: 22px;
  top: 148px;
  width: min(880px, calc(100% - 44px));
  padding: 11px 15px 12px;
  border-radius: 12px;
  background: rgba(7, 16, 30, 0.92);
  border: 1px solid rgba(56, 189, 248, 0.3);
  color: #cfe1f3;
  font-size: 11.5px;
  line-height: 1.75;
  letter-spacing: 0.25px;
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  box-shadow: 0 12px 34px rgba(2, 10, 22, 0.55);
  pointer-events: none;
  animation: descIn 0.16s ease-out;
}
@keyframes descIn {
  from { opacity: 0; transform: translateY(-4px); }
  to { opacity: 1; transform: none; }
}

/* 日间 / 夜间切换 */
.theme-switch {
  position: absolute;
  z-index: 5;
  right: 22px;
  top: 96px;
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
  top: 184px;
  border-left: none;
  border-radius: 0 10px 10px 0;
}
.edge-left.collapsed svg {
  transform: rotate(180deg);
}
.edge-right {
  right: 0;
  top: 176px;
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
  max-height: calc(100% - 192px);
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
  top: 172px;
  width: var(--left-col-w, 222px);
  gap: 8px;
}
.left-col.collapsed {
  transform: translateX(-128%);
  opacity: 0;
  pointer-events: none;
}
.right-col {
  right: 28px;
  top: 156px;
  width: var(--right-col-w, 226px);
}

/* v21: 左右栏宽度拖拽手柄（贴在面板内侧边缘，拖拽实时改变列宽） */
.col-resizer {
  position: absolute;
  z-index: 8;
  width: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: col-resize;
  touch-action: none;
}
.col-resizer-left {
  left: calc(28px + var(--left-col-w, 222px) - 7px);
  top: 172px;
  bottom: 96px;
}
.col-resizer-right {
  right: calc(28px + var(--right-col-w, 226px) - 7px);
  top: 156px;
  bottom: 96px;
}
.col-resizer i {
  display: block;
  width: 4px;
  height: 58px;
  border-radius: 4px;
  background: rgba(125, 211, 252, 0.42);
  opacity: 0.85;
  transition: opacity 0.18s ease, background 0.18s ease, box-shadow 0.18s ease, height 0.18s ease;
}
.col-resizer:hover i,
.col-resizer:active i {
  opacity: 1;
  height: 84px;
  background: #38bdf8;
  box-shadow: 0 0 12px rgba(56, 189, 248, 0.85);
}
.right-col.collapsed {
  transform: translateX(128%);
  opacity: 0;
  pointer-events: none;
}

/* v21: 侧栏拖窄后的紧凑排版（保持可读、不裁切） */
.left-col.compact .left-panel { padding: 9px 8px; }
.left-col.compact .panel-title { font-size: 9.5px; letter-spacing: 1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.left-col.compact .preset-grid { gap: 4px; }
.left-col.compact .chip-btn { padding: 5px 3px; font-size: 10px; overflow: hidden; text-overflow: ellipsis; }
.left-col.compact .lod-btn { padding: 5px 7px; }
.left-col.compact .lod-name { font-size: 11px; }
.left-col.compact .lod-sub { font-size: 9px; max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.left-col.compact .search-box { padding-left: 6px; padding-right: 6px; }
.left-col.compact .search-input { font-size: 10px; }
.left-col.compact .legend-card { padding: 7px 6px 7px 7px; gap: 1px 2px; }
.left-col.compact .legend-card .legend-item { font-size: 9.5px; }
.left-col.compact .toggle-sub { display: none; }
.left-col.compact .toggle-name { font-size: 11px; }
.right-col.compact .hud { padding-left: 8px; padding-right: 8px; }
.right-col.compact .bc-head { gap: 4px; }
.right-col.compact .bc-name { font-size: 10.5px; letter-spacing: 0.2px; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.right-col.compact .tc-clock { font-size: 10px; margin-left: auto; flex: none; }
.right-col.compact .rc-tag { font-size: 9px; padding: 1px 4px; flex: none; }
.right-col.compact .tc-row,
.right-col.compact .stat-row,
.right-col.compact .bc-row { font-size: 10px; }
.right-col.compact .wx-grid { gap: 3px; }
.right-col.compact .wx-grid .mini-chip { font-size: 9.5px; padding: 3px 1px; }
.right-col.compact .chip-row { gap: 3px; }
.right-col.compact .mini-chip { font-size: 9.5px; padding-left: 2px; padding-right: 2px; }
.right-col.compact .wx-sub { letter-spacing: .8px; margin-top: 5px; }

/* 左侧面板 */
.left-panel {
  padding: 10px 11px;
  flex-shrink: 0;
}
.panel-title {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--dim);
  letter-spacing: 2px;
  margin-bottom: 6px;
}
.preset-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 5px;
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
  padding: 5px 4px;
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
  margin: 8px 0 7px;
}
.lod-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.lod-btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1px;
  padding: 5px 9px;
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

/* 动态图层开关（桥上车辆） */
.toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 9px;
  border-radius: 8px;
  border: 1px solid rgba(244, 201, 106, 0.26);
  background: rgba(18, 40, 66, 0.55);
}
.toggle-text {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.toggle-name {
  font-size: 12px;
  font-weight: 600;
  color: #f7e2b4;
  letter-spacing: 0.5px;
}
.toggle-sub {
  font-size: 10px;
  color: var(--dim);
  white-space: nowrap;
}
/* v14: 高程地面行副标题较长（板块数 / 海拔范围 / 河床海床），允许换行避免溢出左栏 */
.ground-row .toggle-sub {
  white-space: normal;
  line-height: 1.35;
}
.switch {
  position: relative;
  flex-shrink: 0;
  width: 36px;
  height: 20px;
  padding: 0;
  border-radius: 999px;
  border: 1px solid rgba(244, 201, 106, 0.35);
  background: rgba(20, 34, 52, 0.9);
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}
.switch i {
  position: absolute;
  left: 2px;
  top: 2px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #93a3b5;
  transition: transform 0.2s cubic-bezier(0.4, 0, 0.2, 1), background 0.2s ease;
}
.switch.on {
  background: rgba(242, 174, 60, 0.42);
  border-color: rgba(244, 201, 106, 0.85);
  box-shadow: 0 0 10px rgba(242, 174, 60, 0.35);
}
.switch.on i {
  transform: translateX(16px);
  background: #ffe6ad;
}
.switch:focus-visible {
  outline: 2px solid var(--acc);
  outline-offset: 2px;
}

/* ===================== v14：高程地面板块面板（编号 / 实测海拔 / 单块开关） ===================== */
.block-panel {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 5px;
  padding: 6px 8px 6px;
  border-radius: 8px;
  border: 1px solid rgba(56, 189, 248, 0.26);
  background: rgba(12, 26, 44, 0.62);
}
.block-panel.off {
  opacity: 0.45;
}
.bp-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
}
.bp-title {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--dim);
  letter-spacing: 1.4px;
}
.bp-count {
  font-size: 10px;
  color: #9fd8ff;
  white-space: nowrap;
}
.bp-tools {
  display: flex;
  align-items: center;
  gap: 4px;
}
.bp-search {
  flex: 1 1 auto;
  min-width: 0;
  height: 22px;
  padding: 0 6px;
  border-radius: 5px;
  border: 1px solid rgba(56, 189, 248, 0.32);
  background: rgba(8, 20, 36, 0.85);
  color: #e6f2ff;
  font-size: 11px;
  font-family: inherit;
  outline: none;
}
.bp-search:focus {
  border-color: var(--acc);
}
.bp-search::placeholder {
  color: rgba(138, 164, 191, 0.75);
}
.bp-mini {
  flex-shrink: 0;
  height: 22px;
  padding: 0 6px;
  border-radius: 5px;
  border: 1px solid rgba(56, 189, 248, 0.3);
  background: rgba(18, 40, 66, 0.7);
  color: #cfe8ff;
  font-size: 10.5px;
  font-family: inherit;
  cursor: pointer;
  transition: all 0.15s ease;
}
.bp-mini:hover:not(:disabled) {
  border-color: var(--acc);
  background: rgba(30, 74, 112, 0.8);
}
.bp-mini:disabled {
  opacity: 0.35;
  cursor: default;
}
.bp-sel {
  font-size: 10px;
  color: #ffd9a0;
  padding: 2px 4px;
  border-radius: 4px;
  background: rgba(244, 160, 60, 0.14);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.bp-list {
  height: 158px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding-right: 2px;
  scrollbar-width: thin;
  scrollbar-color: rgba(56, 189, 248, 0.35) transparent;
}
.bp-list::-webkit-scrollbar {
  width: 4px;
}
.bp-list::-webkit-scrollbar-thumb {
  background: rgba(56, 189, 248, 0.35);
  border-radius: 2px;
}
.bp-row {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 1px 2px;
  border-radius: 4px;
  border: 1px solid transparent;
  flex-shrink: 0;
}
.bp-row.sel {
  border-color: rgba(255, 176, 84, 0.8);
  background: rgba(255, 158, 60, 0.16);
}
.bp-row.off .bp-id,
.bp-row.off .bp-h,
.bp-row.off .bp-z {
  opacity: 0.38;
  text-decoration: line-through;
}
.bp-id {
  border: none;
  background: transparent;
  color: #bfe4ff;
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  padding: 0 2px;
  min-width: 40px;
  text-align: left;
}
.bp-id:hover {
  color: #fff;
  text-decoration: underline;
}
.bp-h {
  font-size: 10.5px;
  color: #ffe2ad;
  min-width: 44px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.bp-z {
  font-size: 10px;
  color: var(--dim);
  flex: 1 1 auto;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.mini-switch {
  position: relative;
  flex-shrink: 0;
  width: 26px;
  height: 14px;
  padding: 0;
  border-radius: 999px;
  border: 1px solid rgba(244, 201, 106, 0.35);
  background: rgba(20, 34, 52, 0.9);
  cursor: pointer;
  transition: background 0.18s ease, border-color 0.18s ease;
}
.mini-switch i {
  position: absolute;
  left: 1.5px;
  top: 1.5px;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #93a3b5;
  transition: transform 0.18s ease, background 0.18s ease;
}
.mini-switch.on {
  background: rgba(242, 174, 60, 0.42);
  border-color: rgba(244, 201, 106, 0.85);
}
.mini-switch.on i {
  transform: translateX(12px);
  background: #ffe6ad;
}
.bp-empty {
  font-size: 10.5px;
  color: var(--dim);
  padding: 8px 2px;
}
.bp-pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}
.bp-page {
  font-size: 10px;
  color: var(--dim);
  font-variant-numeric: tabular-nums;
}

/* 图例（两列） */
.legend-card {
  flex-shrink: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2px 8px;
  padding: 8px 11px;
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
/* 卫星影像底图 / 沥青道路图例色块 */
.legend-card em.sw-sat {
  height: 9px;
  border-radius: 2px;
  background: linear-gradient(135deg, #3f6b4a 0%, #4d7d55 28%, #8fa3b5 50%, #2f5f86 64%, #7d8b6a 100%);
  background-size: 200% 200%;
}
.legend-card em.sw-road {
  height: 9px;
  border-radius: 2px;
  background:
    repeating-linear-gradient(90deg, rgba(255, 255, 255, 0) 0 5px, rgba(240, 240, 236, 0.9) 5px 8px),
    #2e3136;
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

/* v11: 数据库桥隧节点信息卡 */
.node-card {
  padding: 10px 14px 11px;
  border-color: rgba(255, 138, 61, 0.45);
  flex-shrink: 0;
}
.node-card .nc-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.node-card .nc-idx {
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 12px;
  font-weight: 700;
  color: #1a1208;
  background: linear-gradient(135deg, #ffd27a, #ff8a3d);
  border-radius: 6px;
  padding: 1px 6px;
  flex-shrink: 0;
}
.node-card .nc-name {
  font-size: 13.5px;
  font-weight: 600;
  color: #fff3e2;
  letter-spacing: 0.4px;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.node-card .nc-close {
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: rgba(255, 255, 255, 0.06);
  color: #ffe6c8;
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
}
.node-card .nc-close:hover {
  background: rgba(255, 138, 61, 0.28);
}
.node-card .nc-tags {
  display: flex;
  gap: 5px;
  flex-wrap: wrap;
  margin-bottom: 5px;
}
.node-card .nc-tag {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 5px;
  letter-spacing: 0.3px;
}
.node-card .nc-tag.bridge {
  color: #ffd9b8;
  background: rgba(255, 138, 61, 0.22);
  border: 1px solid rgba(255, 138, 61, 0.45);
}
.node-card .nc-tag.tunnel {
  color: #e2d4ff;
  background: rgba(138, 91, 217, 0.26);
  border: 1px solid rgba(160, 120, 240, 0.5);
}
.node-card .nc-tag.plain {
  color: var(--dim);
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.12);
}
.node-card .nc-tag.xray {
  color: #0b1622;
  background: #ffcf5a;
  font-weight: 700;
}
.node-card .nc-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 10px;
  font-size: 11.5px;
  padding: 2px 0;
}
.node-card .nc-row span {
  color: var(--dim);
  white-space: nowrap;
  flex-shrink: 0;
}
.node-card .nc-row b {
  color: #ffe8cc;
  font-weight: 600;
  text-align: right;
  word-break: break-all;
}
.node-card .nc-row b.mono {
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 10.5px;
  color: #f0cfa0;
}
.node-card .nc-btns {
  display: flex;
  gap: 6px;
  margin: 6px 0 3px;
}
.node-card .nc-btn {
  flex: 1;
  font-size: 11px;
  padding: 4px 0;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(255, 255, 255, 0.06);
  color: #ffe6c8;
  cursor: pointer;
}
.node-card .nc-btn:hover {
  border-color: rgba(255, 138, 61, 0.7);
}
.node-card .nc-btn.active {
  background: rgba(255, 207, 90, 0.9);
  border-color: rgba(255, 207, 90, 0.9);
  color: #1a1208;
  font-weight: 700;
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

/* ---------- 场景内搜索框 ---------- */
.search-box {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  border-radius: 8px;
  border: 1px solid rgba(56, 189, 248, 0.32);
  background: rgba(10, 26, 46, 0.78);
  color: var(--dim);
  margin-bottom: 6px;
}
.search-box:focus-within {
  border-color: rgba(56, 189, 248, 0.85);
  box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.16);
}
.search-box svg {
  flex-shrink: 0;
  color: var(--acc);
}
.search-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: #f1f7ff;
  font-size: 12px;
  font-family: inherit;
}
.search-input::placeholder {
  color: rgba(138, 164, 191, 0.8);
}
.search-clear {
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  line-height: 16px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: rgba(138, 164, 191, 0.25);
  color: #dbe7f5;
  font-size: 13px;
  cursor: pointer;
}
.search-clear:hover {
  background: rgba(56, 189, 248, 0.4);
}
.search-drop {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin: -2px 0 2px;
  max-height: 206px;
  overflow-y: auto;
  scrollbar-width: thin;
}
.search-item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1px;
  padding: 5px 8px;
  border-radius: 7px;
  border: 1px solid rgba(56, 189, 248, 0.16);
  background: rgba(16, 36, 60, 0.7);
  color: var(--txt);
  cursor: pointer;
  text-align: left;
  font-family: inherit;
  transition: all 0.15s ease;
}
.search-item:hover {
  border-color: rgba(56, 189, 248, 0.7);
  background: rgba(28, 70, 108, 0.8);
}
.si-label {
  font-size: 12px;
  font-weight: 600;
  color: #f1f7ff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
.si-sub {
  font-size: 10px;
  color: var(--dim);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
.search-empty {
  margin: -2px 0 4px;
  padding: 6px 8px;
  border-radius: 7px;
  font-size: 10.5px;
  line-height: 1.5;
  color: var(--dim);
  background: rgba(16, 36, 60, 0.6);
  border: 1px dashed rgba(56, 189, 248, 0.22);
}

/* 路灯开关（夜间自动点亮提示） */
.lamp-row {
  margin-top: 5px;
  border-color: rgba(56, 189, 248, 0.26);
}
.lamp-row .toggle-name {
  color: #cfe8ff;
}

/* ---------- 无人机巡航面板 ---------- */
.drone-card {
  padding: 10px 12px 11px;
  border-color: rgba(56, 189, 248, 0.35);
  flex-shrink: 0;
}
.drone-card.live {
  border-color: rgba(52, 211, 153, 0.55);
  box-shadow: 0 0 18px rgba(52, 211, 153, 0.14), 0 8px 28px rgba(2, 10, 22, 0.28);
}
.dc-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #38bdf8;
  box-shadow: 0 0 8px #38bdf8;
  flex-shrink: 0;
}
.drone-card.live .dc-dot {
  background: #34d399;
  box-shadow: 0 0 8px #34d399;
}
.dc-name {
  font-size: 13px;
  font-weight: 600;
  color: #eaf6ff;
  letter-spacing: 0.5px;
}
.dc-state {
  margin-left: auto;
  font-size: 10px;
  color: #9fd8ff;
  white-space: nowrap;
}
.dc-hud {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  margin: 2px 0 7px;
}
.dc-hud div {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 4px 6px;
  border-radius: 6px;
  background: rgba(16, 36, 60, 0.6);
  border: 1px solid rgba(56, 189, 248, 0.14);
}
.dc-hud span {
  font-size: 9.5px;
  color: var(--dim);
}
.dc-hud b {
  font-size: 11.5px;
  color: #dff3ff;
  font-family: "JetBrains Mono", Consolas, monospace;
  font-variant-numeric: tabular-nums;
}
.dc-btns {
  display: flex;
  gap: 5px;
  margin-bottom: 5px;
}
.dc-btn {
  flex: 1;
  padding: 5px 4px;
  border-radius: 7px;
  border: 1px solid rgba(56, 189, 248, 0.28);
  background: rgba(18, 40, 66, 0.62);
  color: var(--txt);
  font-size: 11.5px;
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.15s ease;
}
.dc-btn:hover:not(:disabled) {
  border-color: rgba(56, 189, 248, 0.8);
  background: rgba(28, 70, 108, 0.8);
}
.dc-btn:disabled {
  opacity: 0.38;
  cursor: not-allowed;
}
.dc-btn.primary {
  border-color: rgba(52, 211, 153, 0.55);
  background: rgba(16, 84, 66, 0.55);
  color: #d9ffee;
}
.dc-btn.primary:hover:not(:disabled) {
  background: rgba(22, 120, 92, 0.75);
}
.dc-btn.active {
  border-color: #f4c96a;
  background: rgba(244, 201, 106, 0.22);
  color: #fff3d6;
}
.dc-btn.danger {
  border-color: rgba(248, 113, 113, 0.45);
  color: #ffd9d9;
  background: rgba(90, 26, 26, 0.5);
}
.dc-btn.danger:hover {
  background: rgba(127, 32, 32, 0.7);
  border-color: rgba(248, 113, 113, 0.85);
}
.dc-msg {
  margin-top: 2px;
  font-size: 10.5px;
  line-height: 1.5;
  color: #ffe2a8;
}
.dc-keys {
  margin-top: 5px;
  font-size: 9.5px;
  line-height: 1.55;
  color: var(--dim);
}

/* 无人机视角 / 选点降落 光标 */
.twin-canvas.drone-view {
  cursor: grab;
}
.twin-canvas.drone-pick {
  cursor: crosshair;
}

/* ---------- 场景内搜索框 ---------- */
.search-box {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  border-radius: 8px;
  border: 1px solid rgba(56, 189, 248, 0.32);
  background: rgba(10, 26, 46, 0.78);
  color: var(--dim);
  margin-bottom: 6px;
}
.search-box:focus-within {
  border-color: rgba(56, 189, 248, 0.85);
  box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.16);
}
.search-box svg {
  flex-shrink: 0;
  color: var(--acc);
}
.search-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: #f1f7ff;
  font-size: 12px;
  font-family: inherit;
}
.search-input::placeholder {
  color: rgba(138, 164, 191, 0.8);
}
.search-clear {
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  line-height: 16px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: rgba(138, 164, 191, 0.25);
  color: #dbe7f5;
  font-size: 13px;
  cursor: pointer;
}
.search-clear:hover {
  background: rgba(56, 189, 248, 0.4);
}
.search-drop {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin: -2px 0 2px;
  max-height: 206px;
  overflow-y: auto;
  scrollbar-width: thin;
}
.search-item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1px;
  padding: 5px 8px;
  border-radius: 7px;
  border: 1px solid rgba(56, 189, 248, 0.16);
  background: rgba(16, 36, 60, 0.7);
  color: var(--txt);
  cursor: pointer;
  text-align: left;
  font-family: inherit;
  transition: all 0.15s ease;
}
.search-item:hover {
  border-color: rgba(56, 189, 248, 0.7);
  background: rgba(28, 70, 108, 0.8);
}
.si-label {
  font-size: 12px;
  font-weight: 600;
  color: #f1f7ff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
.si-sub {
  font-size: 10px;
  color: var(--dim);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
.search-empty {
  margin: -2px 0 4px;
  padding: 6px 8px;
  border-radius: 7px;
  font-size: 10.5px;
  line-height: 1.5;
  color: var(--dim);
  background: rgba(16, 36, 60, 0.6);
  border: 1px dashed rgba(56, 189, 248, 0.22);
}

/* 路灯开关（夜间自动点亮提示） */
.lamp-row {
  margin-top: 5px;
  border-color: rgba(56, 189, 248, 0.26);
}
.lamp-row .toggle-name {
  color: #cfe8ff;
}

/* ---------- 无人机巡航面板 ---------- */
.drone-card {
  padding: 10px 12px 11px;
  border-color: rgba(56, 189, 248, 0.35);
  flex-shrink: 0;
}
.drone-card.live {
  border-color: rgba(52, 211, 153, 0.55);
  box-shadow: 0 0 18px rgba(52, 211, 153, 0.14), 0 8px 28px rgba(2, 10, 22, 0.28);
}
.dc-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #38bdf8;
  box-shadow: 0 0 8px #38bdf8;
  flex-shrink: 0;
}
.drone-card.live .dc-dot {
  background: #34d399;
  box-shadow: 0 0 8px #34d399;
}
.dc-name {
  font-size: 13px;
  font-weight: 600;
  color: #eaf6ff;
  letter-spacing: 0.5px;
}
.dc-state {
  margin-left: auto;
  font-size: 10px;
  color: #9fd8ff;
  white-space: nowrap;
}
.dc-hud {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  margin: 2px 0 7px;
}
.dc-hud div {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 4px 6px;
  border-radius: 6px;
  background: rgba(16, 36, 60, 0.6);
  border: 1px solid rgba(56, 189, 248, 0.14);
}
.dc-hud span {
  font-size: 9.5px;
  color: var(--dim);
}
.dc-hud b {
  font-size: 11.5px;
  color: #dff3ff;
  font-family: "JetBrains Mono", Consolas, monospace;
  font-variant-numeric: tabular-nums;
}
.dc-btns {
  display: flex;
  gap: 5px;
  margin-bottom: 5px;
}
.dc-btn {
  flex: 1;
  padding: 5px 4px;
  border-radius: 7px;
  border: 1px solid rgba(56, 189, 248, 0.28);
  background: rgba(18, 40, 66, 0.62);
  color: var(--txt);
  font-size: 11.5px;
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.15s ease;
}
.dc-btn:hover:not(:disabled) {
  border-color: rgba(56, 189, 248, 0.8);
  background: rgba(28, 70, 108, 0.8);
}
.dc-btn:disabled {
  opacity: 0.38;
  cursor: not-allowed;
}
.dc-btn.primary {
  border-color: rgba(52, 211, 153, 0.55);
  background: rgba(16, 84, 66, 0.55);
  color: #d9ffee;
}
.dc-btn.primary:hover:not(:disabled) {
  background: rgba(22, 120, 92, 0.75);
}
.dc-btn.active {
  border-color: #f4c96a;
  background: rgba(244, 201, 106, 0.22);
  color: #fff3d6;
}
.dc-btn.danger {
  border-color: rgba(248, 113, 113, 0.45);
  color: #ffd9d9;
  background: rgba(90, 26, 26, 0.5);
}
.dc-btn.danger:hover {
  background: rgba(127, 32, 32, 0.7);
  border-color: rgba(248, 113, 113, 0.85);
}
.dc-msg {
  margin-top: 2px;
  font-size: 10.5px;
  line-height: 1.5;
  color: #ffe2a8;
}
.dc-keys {
  margin-top: 5px;
  font-size: 9.5px;
  line-height: 1.55;
  color: var(--dim);
}

/* 无人机视角 / 选点降落 光标 */
.twin-canvas.drone-view {
  cursor: grab;
}
.twin-canvas.drone-pick {
  cursor: crosshair;
}

@media (max-width: 1100px) {
  .title-sub {
    display: none;
  }
}

/* ===================== v6：图例开关 / 渲染 / 月亮 / 天气 / 宇宙 ===================== */
.legend-card {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1px 6px;
  padding: 8px 9px 8px 11px;
}
.legend-card .legend-title {
  grid-column: 1 / -1;
  font-size: 10px;
  letter-spacing: 1.6px;
  color: var(--dim);
  margin-bottom: 3px;
}
.legend-card .legend-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 3px;
  margin: 0 -3px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: #c9dcef;
  font-family: inherit;
  font-size: 11px;
  line-height: 1.5;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.15s ease, opacity 0.15s ease, color 0.15s ease;
}
.legend-card .legend-item:hover {
  background: rgba(56, 189, 248, 0.14);
  color: #fff;
}
.legend-card .legend-item em {
  width: 13px;
  height: 6px;
  border-radius: 3px;
  flex-shrink: 0;
  transition: opacity 0.15s ease, transform 0.15s ease;
}
.legend-card .legend-item.sw-all {
  font-weight: 600;
  color: #8ce0ff;
  border-bottom: 1px solid rgba(56, 189, 248, 0.3);
  margin-bottom: 2px;
  padding-bottom: 3px;
}
.legend-card .legend-item.sw-all em {
  height: 9px;
  background: linear-gradient(90deg, #38bdf8, #8ce0ff, #38bdf8);
}
.legend-card .legend-item.sw-sat em {
  height: 9px;
  background: linear-gradient(135deg, #3f6b4a 0%, #4d7d55 28%, #8fa3b5 50%, #2f5f86 64%, #7d8b6a 100%);
}
.legend-card .legend-item.sw-road em {
  height: 9px;
  background: repeating-linear-gradient(90deg, rgba(255, 255, 255, 0) 0 5px, rgba(240, 240, 236, 0.9) 5px 8px), #2e3136;
}
.legend-card .legend-item.off {
  color: rgba(138, 164, 191, 0.55);
  text-decoration: line-through;
}
.legend-card .legend-item.off em {
  opacity: 0.22;
  filter: grayscale(0.8);
  transform: scaleY(0.55);
}
.plane-row {
  margin-top: 5px;
}
.toggle-row.slim {
  padding: 5px 8px;
  margin-top: 5px;
}
.render-card,
.moon-card,
.wx-card {
  padding: 10px 12px 10px;
  flex-shrink: 0;
}
.rc-tag {
  margin-left: auto;
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 999px;
  border: 1px solid rgba(56, 189, 248, 0.35);
  color: #a9d8f5;
  background: rgba(56, 189, 248, 0.10);
  white-space: nowrap;
}
.time-dot.moon {
  background: #b9c9e6;
  box-shadow: 0 0 8px rgba(190, 215, 255, 0.6);
}
.time-dot.moon.on {
  background: #f4f1e2;
  box-shadow: 0 0 12px rgba(235, 240, 255, 0.95);
}
.time-dot.wx {
  background: #7d93ad;
  box-shadow: 0 0 6px rgba(120, 160, 200, 0.5);
}
.time-dot.wx.on {
  background: #6fd3ff;
  box-shadow: 0 0 10px rgba(90, 200, 255, 0.9);
}
.tc-slider-speed {
  margin: 8px 0 6px;
  background: linear-gradient(90deg, #1c2f52 0%, #3f6fa8 40%, #38bdf8 75%, #a5f3fc 100%);
}
.tc-slider-moon {
  margin: 8px 0 6px;
  background: linear-gradient(90deg, #101826 0%, #3b4d68 35%, #c9d8f2 75%, #ffffff 100%);
}
.chip-row {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
  margin: 2px 0 4px;
}
.basemap-row {
  margin: 6px 0 2px;
}
.basemap-row .mini-chip {
  flex: 1;
}
.mini-chip {
  border: 1px solid rgba(56, 189, 248, 0.22);
  background: rgba(18, 40, 66, 0.55);
  color: #cfe2f5;
  border-radius: 6px;
  padding: 4px 6px;
  font-family: inherit;
  font-size: 11px;
  line-height: 1.3;
  text-align: center;
  white-space: nowrap;
  cursor: pointer;
  transition: all 0.15s ease;
}
.mini-chip:hover {
  border-color: rgba(56, 189, 248, 0.7);
  background: rgba(28, 70, 108, 0.72);
  color: #fff;
}
.mini-chip.active {
  border-color: var(--acc);
  background: rgba(56, 189, 248, 0.28);
  color: #fff;
  box-shadow: 0 0 8px rgba(56, 189, 248, 0.28);
}
.tint-chip {
  flex: 1;
  padding: 4px 2px;
  font-weight: 600;
}
.tint-chip.active {
  border-color: currentColor;
  background: rgba(255, 255, 255, 0.10);
  box-shadow: 0 0 8px rgba(255, 255, 255, 0.18);
}
.wx-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  margin-top: 4px;
}
.wx-grid .mini-chip {
  padding: 4px 2px;
}
.wx-grid .mini-chip.event {
  border-color: rgba(244, 201, 106, 0.26);
}
.wx-grid .mini-chip.event.active {
  border-color: #f4c96a;
  background: rgba(244, 201, 106, 0.26);
  box-shadow: 0 0 8px rgba(244, 201, 106, 0.30);
}
.wx-sub {
  margin-top: 7px;
  font-size: 10px;
  letter-spacing: 1.4px;
  color: var(--dim);
}
.is-cosmos .twin-canvas,
.is-cosmos .galaxy-bg,
.is-cosmos .scene-tint,
.is-cosmos .sky-fx {
  opacity: 0;
  visibility: hidden;
}
.is-cosmos .scene-backdrop {
  background: #01030a !important;
}
.cosmos-hud {
  position: absolute;
  z-index: 9;
  left: 50%;
  bottom: 44px;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  max-width: min(760px, calc(100% - 80px));
  padding: 10px 16px 9px;
  border-radius: 14px;
  background: rgba(5, 12, 26, 0.84);
  border: 1px solid rgba(120, 170, 255, 0.34);
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.55), 0 0 24px rgba(60, 120, 255, 0.12);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}
.cosmos-head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.cosmos-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 35%, #fff, #8fbcff 55%, #2d5bd0);
  box-shadow: 0 0 10px rgba(120, 170, 255, 0.9);
}
.cosmos-title {
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 1px;
  color: #f2f7ff;
}
.cosmos-dist {
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 12px;
  color: #9fd2ff;
  padding: 1px 7px;
  border-radius: 999px;
  border: 1px solid rgba(120, 170, 255, 0.35);
  background: rgba(60, 110, 220, 0.18);
}
.cosmos-sub {
  font-size: 11px;
  color: #a8bcd8;
  text-align: center;
  line-height: 1.5;
}
.cosmos-btns {
  display: flex;
  gap: 5px;
  flex-wrap: wrap;
  justify-content: center;
}
.cosmos-btns .mini-chip {
  padding: 5px 12px;
  font-size: 12px;
}
.cosmos-btns .mini-chip.back {
  border-color: rgba(244, 201, 106, 0.5);
  color: #ffe7b0;
}
.cosmos-tip {
  font-size: 10px;
  color: #7f93ae;
  text-align: center;
}
@media (max-width: 1100px) {
  .title-sub {
    display: none;
  }
}

/* ---------------- v41: 借鉴 utsz-3d 的罗盘 / 缩放 / 工具条 / 净屏 / 信息 ---------------- */
.v41-compass {
  position: absolute;
  right: 18px;
  bottom: 46px;
  z-index: 30;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  color: #e8f0f6;
}
.v41-compass-btn {
  width: 56px;
  height: 56px;
  border: none;
  border-radius: 50%;
  background: rgba(10, 22, 32, 0.45);
  backdrop-filter: blur(6px);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #e8f0f6;
  transition: background 0.2s;
}
.v41-compass-btn:hover { background: rgba(16, 34, 48, 0.7); }
.v41-zoom {
  display: flex;
  flex-direction: column;
  border-radius: 10px;
  overflow: hidden;
  background: rgba(10, 22, 32, 0.45);
  backdrop-filter: blur(6px);
}
.v41-zoom button {
  width: 40px;
  height: 32px;
  border: none;
  background: transparent;
  color: #e8f0f6;
  font-size: 16px;
  cursor: pointer;
}
.v41-zoom button:hover { background: rgba(255, 255, 255, 0.12); }
.v41-zoom button + button { border-top: 1px solid rgba(255, 255, 255, 0.14); }
.v41-tools {
  position: absolute;
  right: 18px;
  bottom: 190px;
  z-index: 30;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.v41-tbtn {
  width: 38px;
  height: 38px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 10px;
  background: rgba(10, 22, 32, 0.45);
  backdrop-filter: blur(6px);
  color: #e8f0f6;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.2s;
}
.v41-tbtn:hover { background: rgba(16, 34, 48, 0.7); }
.v41-tbtn.on { background: rgba(64, 128, 192, 0.5); border-color: rgba(128, 192, 255, 0.6); }
.v41-restore {
  position: absolute;
  right: 18px;
  bottom: 18px;
  z-index: 60;
  width: 42px;
  height: 42px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: 50%;
  background: rgba(10, 22, 32, 0.55);
  color: #e8f0f6;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}
.v41-restore:hover { background: rgba(16, 34, 48, 0.8); }
.v41-info {
  position: absolute;
  right: 70px;
  bottom: 46px;
  z-index: 30;
  min-width: 190px;
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(10, 22, 32, 0.6);
  backdrop-filter: blur(8px);
  border: 1px solid rgba(255, 255, 255, 0.14);
  color: #e8f0f6;
  font-size: 12px;
}
.v41-info .stat-row { display: flex; justify-content: space-between; gap: 14px; padding: 2px 0; }
.v41-info .stat-row span { opacity: 0.7; }
.v41-keys { margin-top: 6px; padding-top: 6px; border-top: 1px solid rgba(255, 255, 255, 0.14); opacity: 0.6; font-size: 11px; }
/* 净屏：隐藏本组件全部 HUD / 面板 / 把手（恢复按钮除外） */
.is-clean .hud,
.is-clean .left-col,
.is-clean .right-col,
.is-clean .edge-tab,
.is-clean .v41-compass,
.is-clean .v41-tools {
  opacity: 0 !important;
  pointer-events: none !important;
  transition: opacity 0.25s;
}
</style>

<style>
/* v41 净屏：App 级侧栏 / 顶栏同步隐藏（非 scoped，作用于 body 类名） */
body.v41-clean .left-sidebar-wrap,
body.v41-clean .right-panel,
body.v41-clean .right-panel-reopen {
  opacity: 0 !important;
  pointer-events: none !important;
  transition: opacity 0.25s;
}
</style>
