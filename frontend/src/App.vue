<template>
  <div class="page" :style="{ '--dock-w': dockW + 'px', '--hud-w': hudW + 'px' }">
    <!-- 登录遮罩层 -->
    <div v-if="!auth.token" class="login-overlay">
      <!-- 极简深夜星空 + 流星雨 -->
      <svg class="login-sky" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="lgSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#040b18" />
            <stop offset=".52" stop-color="#071a35" />
            <stop offset="1" stop-color="#030811" />
          </linearGradient>
          <radialGradient id="lgNebula" cx="50%" cy="50%" r="50%">
            <stop offset="0" stop-color="#38bdf8" stop-opacity=".2" />
            <stop offset=".55" stop-color="#1d6fd0" stop-opacity=".08" />
            <stop offset="1" stop-color="#38bdf8" stop-opacity="0" />
          </radialGradient>
          <radialGradient id="lgHorizon" cx="50%" cy="50%" r="50%">
            <stop offset="0" stop-color="#38bdf8" stop-opacity=".16" />
            <stop offset=".6" stop-color="#2563eb" stop-opacity=".06" />
            <stop offset="1" stop-color="#38bdf8" stop-opacity="0" />
          </radialGradient>
          <linearGradient id="lgMeteor" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0" stop-color="#ffffff" stop-opacity=".98" />
            <stop offset=".18" stop-color="#d7f0ff" stop-opacity=".9" />
            <stop offset=".55" stop-color="#7dd3fc" stop-opacity=".42" />
            <stop offset="1" stop-color="#38bdf8" stop-opacity="0" />
          </linearGradient>
          <filter id="lgGlow" x="-160%" y="-160%" width="420%" height="420%">
            <feGaussianBlur stdDeviation="2.4" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          <filter id="lgBlur" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="3.2" />
          </filter>
        </defs>

        <!-- 夜空底色 -->
        <rect width="1440" height="900" fill="url(#lgSky)" />
        <!-- 极淡星云辉光 -->
        <ellipse cx="1090" cy="150" rx="600" ry="330" fill="url(#lgNebula)" />
        <ellipse cx="220" cy="720" rx="560" ry="280" fill="url(#lgNebula)" opacity=".55" />

        <!-- 星点 -->
        <g>
          <circle cx="1406.0" cy="494.4" r="1.0" fill="#bae6fd" opacity="0.59" />
          <circle cx="1399.5" cy="308.4" r="1.2" fill="#bae6fd" opacity="0.38" />
          <circle cx="1311.6" cy="594.0" r="0.9" fill="#d7ecff" opacity="0.7" />
          <circle cx="1300.7" cy="535.5" r="0.9" fill="#bae6fd" opacity="0.87" />
          <circle cx="819.1" cy="597.2" r="1.0" fill="#ffffff" opacity="0.67" />
          <circle cx="1279.0" cy="370.1" r="1.1" fill="#bae6fd" opacity="0.66" />
          <circle cx="757.7" cy="400.9" r="1.1" fill="#ffffff" opacity="0.69" />
          <circle cx="220.6" cy="607.1" r="1.4" fill="#ffffff" opacity="0.46" />
          <circle cx="1334.8" cy="653.2" r="1.2" fill="#ffffff" opacity="0.41" />
          <circle cx="1028.7" cy="32.4" r="1.8" fill="#bae6fd" opacity="0.74" />
          <circle cx="853.4" cy="161.6" r="1.1" fill="#d7ecff" opacity="0.64" />
          <circle cx="50.5" cy="543.6" r="2.0" fill="#bae6fd" opacity="0.65" />
          <circle cx="412.5" cy="335.2" r="1.1" fill="#bae6fd" opacity="0.47" />
          <circle cx="447.7" cy="658.4" r="1.4" fill="#d7ecff" opacity="0.39" />
          <circle cx="510.1" cy="463.5" r="1.5" fill="#ffffff" opacity="0.33" />
          <circle cx="557.7" cy="464.0" r="1.1" fill="#bae6fd" opacity="0.63" />
          <circle cx="1408.0" cy="6.9" r="1.1" fill="#bae6fd" opacity="0.61" />
          <circle cx="777.3" cy="678.5" r="1.2" fill="#ffffff" opacity="0.62" />
          <circle cx="1398.8" cy="16.2" r="1.2" fill="#ffffff" opacity="0.49" />
          <circle cx="1001.4" cy="290.5" r="1.1" fill="#ffffff" opacity="0.59" />
          <circle cx="890.4" cy="231.2" r="2.0" fill="#bae6fd" opacity="0.75" />
          <circle cx="1355.6" cy="405.0" r="1.5" fill="#bae6fd" opacity="0.84" />
          <circle cx="632.4" cy="76.6" r="1.5" fill="#bae6fd" opacity="0.56" />
          <circle cx="331.0" cy="275.2" r="1.0" fill="#bae6fd" opacity="0.89" />
          <circle cx="489.3" cy="742.4" r="1.4" fill="#d7ecff" opacity="0.5" />
          <circle cx="244.7" cy="377.3" r="0.9" fill="#ffffff" opacity="0.66" />
          <circle cx="1178.0" cy="549.1" r="1.4" fill="#d7ecff" opacity="0.71" />
          <circle cx="1113.8" cy="19.7" r="1.1" fill="#ffffff" opacity="0.4" />
          <circle cx="397.5" cy="187.5" r="1.2" fill="#ffffff" opacity="0.53" />
          <circle cx="914.5" cy="20.3" r="1.1" fill="#ffffff" opacity="0.48" />
          <circle cx="1057.2" cy="232.0" r="1.1" fill="#bae6fd" opacity="0.7" />
          <circle cx="341.9" cy="749.3" r="0.9" fill="#d7ecff" opacity="0.58" />
          <circle cx="281.7" cy="258.2" r="2.0" fill="#d7ecff" opacity="0.59" />
          <circle cx="52.3" cy="756.4" r="2.0" fill="#bae6fd" opacity="0.35" />
          <circle cx="1027.9" cy="587.5" r="1.1" fill="#ffffff" opacity="0.71" />
          <circle cx="87.0" cy="395.7" r="0.9" fill="#ffffff" opacity="0.36" />
          <circle cx="428.6" cy="657.6" r="0.9" fill="#ffffff" opacity="0.89" />
          <circle cx="703.2" cy="215.8" r="1.8" fill="#d7ecff" opacity="0.75" />
          <circle cx="200.5" cy="261.7" r="1.0" fill="#bae6fd" opacity="0.87" />
          <circle cx="997.8" cy="256.5" r="1.0" fill="#bae6fd" opacity="0.33" />
          <circle cx="217.2" cy="59.0" r="1.8" fill="#ffffff" opacity="0.37" />
          <circle cx="1080.7" cy="116.6" r="1.8" fill="#bae6fd" opacity="0.52" />
          <circle cx="1124.1" cy="213.6" r="1.2" fill="#bae6fd" opacity="0.76" />
          <circle cx="1323.9" cy="358.9" r="1.5" fill="#bae6fd" opacity="0.62" />
          <circle cx="696.2" cy="555.9" r="2.0" fill="#bae6fd" opacity="0.67" />
          <circle cx="942.5" cy="434.8" r="1.8" fill="#bae6fd" opacity="0.68" />
          <circle cx="1402.8" cy="492.9" r="1.5" fill="#d7ecff" opacity="0.69" />
          <circle cx="326.0" cy="133.8" r="1.8" fill="#bae6fd" opacity="0.8" />
          <circle cx="1250.6" cy="399.8" r="1.2" fill="#d7ecff" opacity="0.55" />
          <circle cx="399.9" cy="447.5" r="1.8" fill="#d7ecff" opacity="0.89" />
          <circle cx="158.6" cy="427.1" r="1.1" fill="#ffffff" opacity="0.89" />
          <circle cx="485.6" cy="588.3" r="1.5" fill="#bae6fd" opacity="0.91" />
          <circle cx="1367.2" cy="339.1" r="1.0" fill="#bae6fd" opacity="0.6" />
          <circle cx="1370.4" cy="24.5" r="1.1" fill="#d7ecff" opacity="0.38" />
          <circle cx="1162.2" cy="715.0" r="1.0" fill="#d7ecff" opacity="0.84" />
          <circle cx="661.5" cy="254.5" r="2.0" fill="#d7ecff" opacity="0.59" />
          <circle cx="142.9" cy="421.8" r="1.2" fill="#d7ecff" opacity="0.42" />
          <circle cx="1381.1" cy="67.9" r="2.0" fill="#ffffff" opacity="0.71" />
          <circle cx="216.1" cy="244.5" r="1.8" fill="#ffffff" opacity="0.49" />
          <circle cx="813.6" cy="730.2" r="1.8" fill="#bae6fd" opacity="0.76" />
          <circle cx="679.5" cy="500.5" r="0.9" fill="#bae6fd" opacity="0.86" />
          <circle cx="992.1" cy="760.0" r="1.0" fill="#d7ecff" opacity="0.47" />
          <circle cx="1251.4" cy="678.6" r="1.4" fill="#bae6fd" opacity="0.87" />
          <circle cx="172.9" cy="430.2" r="1.0" fill="#d7ecff" opacity="0.49" />
          <circle cx="760.9" cy="260.4" r="1.5" fill="#d7ecff" opacity="0.77" />
          <circle cx="570.7" cy="81.1" r="1.2" fill="#d7ecff" opacity="0.67" />
          <circle cx="465.3" cy="386.5" r="1.0" fill="#d7ecff" opacity="0.86" />
          <circle cx="454.0" cy="676.7" r="0.9" fill="#ffffff" opacity="0.54" />
          <circle cx="664.8" cy="354.9" r="1.5" fill="#ffffff" opacity="0.87" />
          <circle cx="53.9" cy="649.6" r="1.4" fill="#d7ecff" opacity="0.48" />
          <circle cx="640.4" cy="674.8" r="0.9" fill="#d7ecff" opacity="0.58" />
          <circle cx="17.3" cy="165.0" r="1.5" fill="#d7ecff" opacity="0.73" />
          <circle cx="432.2" cy="459.4" r="1.0" fill="#ffffff" opacity="0.53" />
          <circle cx="1010.3" cy="272.3" r="0.9" fill="#ffffff" opacity="0.83" />
          <circle cx="1300.8" cy="8.9" r="1.0" fill="#ffffff" opacity="0.73" />
          <circle cx="266.3" cy="722.9" r="0.9" fill="#ffffff" opacity="0.4" />
          <circle cx="1432.6" cy="418.4" r="1.8" fill="#d7ecff" opacity="0.51" />
          <circle cx="1164.0" cy="60.3" r="1.2" fill="#d7ecff" opacity="0.93" />
          <circle cx="211.3" cy="350.8" r="1.2" fill="#bae6fd" opacity="0.38" />
          <circle cx="1328.7" cy="604.6" r="2.0" fill="#d7ecff" opacity="0.91" />
          <circle cx="1184.3" cy="192.7" r="1.8" fill="#ffffff" opacity="0.35" />
          <circle cx="963.8" cy="47.2" r="1.0" fill="#ffffff" opacity="0.94" />
          <circle cx="803.5" cy="64.2" r="0.9" fill="#bae6fd" opacity="0.94" />
          <circle cx="422.0" cy="596.6" r="1.4" fill="#ffffff" opacity="0.74" />
          <circle cx="1280.9" cy="591.8" r="2.0" fill="#d7ecff" opacity="0.91" />
          <circle cx="470.5" cy="385.8" r="0.9" fill="#ffffff" opacity="0.38" />
        </g>
        <!-- 十字星芒 -->
        <g fill="#eaf6ff">
          <path d="M0 -11C1.1 -2.3 2.3 -1.1 11 0 2.3 1.1 1.1 2.3 0 11-1.1 2.3-2.3 1.1-11 0-2.3-1.1-1.1-2.3 0-11Z" transform="translate(226 120) scale(0.95)" opacity="0.92" />
          <path d="M0 -11C1.1 -2.3 2.3 -1.1 11 0 2.3 1.1 1.1 2.3 0 11-1.1 2.3-2.3 1.1-11 0-2.3-1.1-1.1-2.3 0-11Z" transform="translate(520 64) scale(0.7)" opacity="0.8" />
          <path d="M0 -11C1.1 -2.3 2.3 -1.1 11 0 2.3 1.1 1.1 2.3 0 11-1.1 2.3-2.3 1.1-11 0-2.3-1.1-1.1-2.3 0-11Z" transform="translate(812 150) scale(0.82)" opacity="0.85" />
          <path d="M0 -11C1.1 -2.3 2.3 -1.1 11 0 2.3 1.1 1.1 2.3 0 11-1.1 2.3-2.3 1.1-11 0-2.3-1.1-1.1-2.3 0-11Z" transform="translate(1048 88) scale(0.62)" opacity="0.75" />
          <path d="M0 -11C1.1 -2.3 2.3 -1.1 11 0 2.3 1.1 1.1 2.3 0 11-1.1 2.3-2.3 1.1-11 0-2.3-1.1-1.1-2.3 0-11Z" transform="translate(1284 212) scale(0.9)" opacity="0.88" />
          <path d="M0 -11C1.1 -2.3 2.3 -1.1 11 0 2.3 1.1 1.1 2.3 0 11-1.1 2.3-2.3 1.1-11 0-2.3-1.1-1.1-2.3 0-11Z" transform="translate(392 332) scale(0.55)" opacity="0.6" />
          <path d="M0 -11C1.1 -2.3 2.3 -1.1 11 0 2.3 1.1 1.1 2.3 0 11-1.1 2.3-2.3 1.1-11 0-2.3-1.1-1.1-2.3 0-11Z" transform="translate(708 286) scale(0.5)" opacity="0.55" />
          <path d="M0 -11C1.1 -2.3 2.3 -1.1 11 0 2.3 1.1 1.1 2.3 0 11-1.1 2.3-2.3 1.1-11 0-2.3-1.1-1.1-2.3 0-11Z" transform="translate(1320 420) scale(0.6)" opacity="0.62" />
        </g>

        <!-- 流星（静态，尾迹由右上拖向左下） -->
        <g fill="none">
        <path d="M1096 86 L970.2 211.8" stroke="url(#lgMeteor)" stroke-width="2.6" stroke-linecap="round" opacity="0.35" filter="url(#lgBlur)" />
        <path d="M1096 86 L970.2 211.8" stroke="url(#lgMeteor)" stroke-width="2.6" stroke-linecap="round" opacity="1.0" />
        <circle cx="970.2" cy="211.8" r="2.99" fill="#ffffff" opacity="1" filter="url(#lgGlow)" />
        <path d="M928 168 L843.2 252.8" stroke="url(#lgMeteor)" stroke-width="1.8" stroke-linecap="round" opacity="0.29" filter="url(#lgBlur)" />
        <path d="M928 168 L843.2 252.8" stroke="url(#lgMeteor)" stroke-width="1.8" stroke-linecap="round" opacity="0.82" />
        <circle cx="843.2" cy="252.8" r="2.07" fill="#ffffff" opacity="0.87" filter="url(#lgGlow)" />
        <path d="M1268 142 L1167.6 242.4" stroke="url(#lgMeteor)" stroke-width="2.0" stroke-linecap="round" opacity="0.32" filter="url(#lgBlur)" />
        <path d="M1268 142 L1167.6 242.4" stroke="url(#lgMeteor)" stroke-width="2.0" stroke-linecap="round" opacity="0.9" />
        <circle cx="1167.6" cy="242.4" r="2.3" fill="#ffffff" opacity="0.95" filter="url(#lgGlow)" />
        <path d="M760 96 L692.1 163.9" stroke="url(#lgMeteor)" stroke-width="1.5" stroke-linecap="round" opacity="0.24" filter="url(#lgBlur)" />
        <path d="M760 96 L692.1 163.9" stroke="url(#lgMeteor)" stroke-width="1.5" stroke-linecap="round" opacity="0.68" />
        <circle cx="692.1" cy="163.9" r="1.72" fill="#ffffff" opacity="0.73" filter="url(#lgGlow)" />
        <path d="M1188 262 L1111.6 338.4" stroke="url(#lgMeteor)" stroke-width="1.6" stroke-linecap="round" opacity="0.25" filter="url(#lgBlur)" />
        <path d="M1188 262 L1111.6 338.4" stroke="url(#lgMeteor)" stroke-width="1.6" stroke-linecap="round" opacity="0.72" />
        <circle cx="1111.6" cy="338.4" r="1.84" fill="#ffffff" opacity="0.77" filter="url(#lgGlow)" />
        <path d="M604 208 L544.6 267.4" stroke="url(#lgMeteor)" stroke-width="1.4" stroke-linecap="round" opacity="0.2" filter="url(#lgBlur)" />
        <path d="M604 208 L544.6 267.4" stroke="url(#lgMeteor)" stroke-width="1.4" stroke-linecap="round" opacity="0.58" />
        <circle cx="544.6" cy="267.4" r="1.61" fill="#ffffff" opacity="0.63" filter="url(#lgGlow)" />
        <path d="M1392 244 L1327.0 309.0" stroke="url(#lgMeteor)" stroke-width="1.5" stroke-linecap="round" opacity="0.22" filter="url(#lgBlur)" />
        <path d="M1392 244 L1327.0 309.0" stroke="url(#lgMeteor)" stroke-width="1.5" stroke-linecap="round" opacity="0.62" />
        <circle cx="1327.0" cy="309.0" r="1.72" fill="#ffffff" opacity="0.67" filter="url(#lgGlow)" />
        </g>

        <!-- 地平线冷光 -->
        <ellipse cx="720" cy="940" rx="820" ry="220" fill="url(#lgHorizon)" />
        <path d="M0 846H1440" stroke="#38bdf8" stroke-opacity=".16" stroke-width="1" />
      </svg>
      <div class="login-meteors" aria-hidden="true"><i></i><i></i><i></i><i></i></div>

      <div class="login-card">
        <div class="login-header">
          <div class="brand-logo brand-logo-lg">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 17h19" stroke-width="1.9"/><path d="M6.5 17V6M17.5 17V6" stroke-width="2"/><path d="M6.5 6.6C9 11.4 15 11.4 17.5 6.6"/><path d="M9.4 9.4V17M12 10.2V17M14.6 9.4V17" stroke-width="1.1" opacity=".7"/></svg>
          </div>
          <div class="brand-text">
            <div class="brand-title">上海市桥隧群数字孪生平台</div>
            <div class="brand-sub-row">
              <span class="brand-sub">群桥展示 · 查询 · 管理</span>
              <span class="title-tag">3D TILES</span>
            </div>
          </div>
        </div>
        <div class="login-body">
          <el-form label-position="top">
            <el-form-item label="用户名">
              <el-input v-model="loginForm.username" placeholder="请输入用户名" prefix-icon="User" />
            </el-form-item>
            <el-form-item label="密码">
              <el-input
                v-model="loginForm.password"
                type="password"
                placeholder="请输入密码"
                show-password
                prefix-icon="Lock"
                @keyup.enter="handleLogin"
              />
            </el-form-item>
            <el-button type="primary" class="login-btn" @click="handleLogin">
              <span>进入平台</span>
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
            </el-button>
          </el-form>
          <div class="login-foot">
            <span class="foot-item"><i class="foot-led"></i>桥隧拓扑 · 三维瓦片 · 推演引擎</span>
            <span class="foot-code">SHANGHAI · TWIN</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 主界面内容 -->
    <template v-else>
      <!-- 全屏地图舞台 -->
      <div
        id="bridge-detail-section"
        class="map-stage"
        :class="{ 'stage-inset': viewMode === 'linkmap' }"
      >
        <CesiumMap
          v-if="viewMode === 'map'"
          ref="cesiumRef"
          :current-bridge="currentBridge"
          :bridges="bridges"
          :show-all-points="showAllPoints"
          :show-all-labels="showAllLabels"
          :show-node-idx="showNodeIdx"
          :map-mode="mapMode"
          :model-url="modelUrl"
          @bridge-click-with-index="handleBridgeClickWithIndex"
        />
        <DigitalTwinScene v-else-if="viewMode === 'linkmap'" @back="viewMode = 'map'" />
        <!-- 模板风格网格叠层（仅暗色底图时显示） -->
        <div
          v-if="viewMode === 'map' && mapMode === 'dark'"
          class="map-grid-overlay"
        ></div>
      </div>

      <!-- 顶部岛状导航栏 -->
      <header class="top-hud glass-panel" :class="{ 'scene-mode': viewMode === 'linkmap' }">
        <div class="brand-group">
          <div class="brand-logo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 17h19" stroke-width="1.9"/><path d="M6.5 17V6M17.5 17V6" stroke-width="2"/><path d="M6.5 6.6C9 11.4 15 11.4 17.5 6.6"/><path d="M9.4 9.4V17M12 10.2V17M14.6 9.4V17" stroke-width="1.1" opacity=".7"/></svg></div>
          <div class="brand-text">
            <div class="brand-title">上海市桥隧群数字孪生平台</div>
            <div class="brand-sub">群桥展示 · 查询 · 管理</div>
          </div>
        </div>

        <!-- 中央视图分段切换器 -->
        <div class="view-switcher" :data-mode="viewMode">
          <div class="switcher-indicator"></div>
          <button class="switcher-btn" :class="{ active: viewMode === 'map' }" @click="viewMode = 'map'">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/></svg>
            地图视图
          </button>
          <button class="switcher-btn" :class="{ active: viewMode === 'linkmap' }" @click="viewMode = 'linkmap'">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2 3 7l9 5 9-5-9-5z"/><path d="M3 12l9 5 9-5"/><path d="M3 17l9 5 9-5"/></svg>
            三维场景
          </button>
        </div>

        <!-- 右侧用户区 -->
        <div class="hud-right">
          <div class="admin-pill">
            <span class="admin-dot"></span>
            <span>{{ auth.user?.username || '管理员' }}</span>
          </div>
          <button class="logout-btn" title="退出登录" @click="auth.logout()">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
            退出登录
          </button>
        </div>
      </header>

      <template v-if="viewMode === 'map'">
        <!-- 左侧控制面板折叠手柄 -->
        <button
          class="sidebar-toggle-btn"
          :class="{ collapsed: sidebarCollapsed }"
          title="收起/展开控制面板"
          @click="sidebarCollapsed = !sidebarCollapsed"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="15 18 9 12 15 6"/></svg>
        </button>

        <!-- 左侧悬浮控制面板 -->
        <aside class="left-sidebar-wrap" :class="{ collapsed: sidebarCollapsed }">
          <div
            v-if="!sidebarCollapsed"
            class="dock-resize-handle"
            title="拖拽调整宽度"
            @mousedown="startPanelDrag($event, 'dock')"
          ></div>
          <div class="left-sidebar">

            <!-- 卡片 1：桥梁选择列表 -->
            <section class="glass-panel card">
              <div class="card-header clickable" @click="togglePanel('bridgeList')">
                <div class="card-title-group">
                  <span class="card-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 15.5h19"/><path d="M6 15.5V6.5M18 15.5V6.5"/><path d="M6 7.2C9.5 11 14.5 11 18 7.2"/><path d="M2.5 19.5h19" stroke-opacity=".45"/></svg>
              </span>
                  桥梁选择列表
                </div>
                <div class="card-header-right">
                  <span class="micro-badge tabular-nums">{{ bridges.length }}</span>
                  <span class="chevron-wrap">
                    <svg class="chevron-icon" :class="{ open: collapse.bridgeList }" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="9 18 15 12 9 6"/></svg>
                  </span>
                </div>
              </div>
              <div class="card-body" v-show="collapse.bridgeList">
                <!-- 拓扑规模（节点数 / 连线数） -->
                <div class="net-stats-row" v-if="topologyStats">
                  <span class="net-stat">网络节点 <b>{{ topologyStats.num_nodes }}</b></span>
                  <span class="net-stat">拓扑连线 <b>{{ topologyStats.num_links }}</b></span>
                </div>

                <!-- 桥梁下拉选择 + 同步按钮 -->
                <div class="search-row">
                  <el-select
                    v-model="bridgePickerId"
                    filterable
                    remote
                    clearable
                    reserve-keyword
                    placeholder="搜索桥名 / 编码 → 展开全部"
                    :remote-method="bridgeRemoteSearch"
                    :loading="bridgePickerLoading"
                    size="default"
                    @change="onBridgePickerChange"
                    class="bridge-picker"
                    popper-class="bridge-picker-popper"
                  >
                    <el-option
                      v-for="(b, idx) in bridgePickerOptions"
                      :key="b.id"
                      :label="`#${b._displayIdx} ${b.name} · ${b.district || '-'}`"
                      :value="b.id"
                    >
                      <div class="bridge-option">
                        <span class="b-code">#{{ b._displayIdx }}</span>
                        <span class="b-name">{{ b.name }}</span>
                        <span class="b-dist">{{ b.district }}</span>
                      </div>
                    </el-option>
                  </el-select>
                  <button class="outline-mini-btn sync-btn" title="从 shanghaidata_x.xlsx 重新导入数据库" @click="syncFromExcel" :disabled="isSyncing">
                    <svg class="sync-icon" :class="{ spin: isSyncing }" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>
                    {{ isSyncing ? '同步中' : '同步' }}
                  </button>
                </div>

                <!-- 关键字搜索 -->
                <div class="search-row">
                  <div class="search-input-wrap">
                    <svg class="search-input-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.5" y2="16.5"/></svg>
                    <input
                      type="text"
                      class="glass-input with-icon"
                      v-model="searchKeyword"
                      placeholder="搜索桥名 / 序号..."
                      autocomplete="off"
                      @keyup.enter="handleSearch"
                    />
                  </div>
                  <button class="shimmer-btn" @click="handleSearch" :disabled="flyingToBridge">
                    {{ flyingToBridge ? '跳转中...' : '查询' }}
                  </button>
                </div>

                <!-- 搜索结果面板（多结果时展示） -->
                <transition name="slide-down">
                  <div v-if="searchResults.length > 0" class="search-results-panel">
                    <div class="search-results-header">
                      <span>找到 {{ searchResults.length }} 座匹配桥梁</span>
                      <button class="link-btn" @click="searchResults = []">收起</button>
                    </div>
                    <div
                      v-for="r in searchResults"
                      :key="r.id"
                      class="search-results-item"
                      :class="{ active: currentBridge?.id === r.id }"
                      @click="onSearchResultClick(r)"
                    >
                      <span class="b-code">#{{ r._displayIdx }}</span>
                      <span class="b-name">{{ r.name }}</span>
                      <span class="b-dist">{{ r.district }}</span>
                    </div>
                  </div>
                </transition>

                <!-- 显示控制 micro-chip 开关网格 -->
                <div class="toggle-grid">
                  <div class="toggle-cell" :class="{ active: showAllPoints }" @click="showAllPoints = !showAllPoints">
                    <span class="tog-ico"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2.6"/><circle cx="12" cy="12" r="7.5" stroke-opacity=".5"/></svg></span>
                    <span class="toggle-label">节点显示</span>
                    <i class="chip-led"></i>
                  </div>
                  <div class="toggle-cell" :class="{ active: showNodeIdx }" @click="showNodeIdx = !showNodeIdx">
                    <span class="tog-ico"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 4 7.5 20M16.5 4l-2 16M4.5 9h15M4 15h15"/></svg></span>
                    <span class="toggle-label">序号显示</span>
                    <i class="chip-led"></i>
                  </div>
                  <div class="toggle-cell" :class="{ active: showAllLabels }" @click="showAllLabels = !showAllLabels">
                    <span class="tog-ico"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5h16M4 12h10M4 18.5h7"/></svg></span>
                    <span class="toggle-label">名称显示</span>
                    <i class="chip-led"></i>
                  </div>
                  <div class="toggle-cell" :class="{ active: showParticles }" @click="showParticles = !showParticles">
                    <span class="tog-ico"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h15M3 16h11" stroke-dasharray="2 3"/><circle cx="20" cy="16" r="1.5" fill="currentColor"/></svg></span>
                    <span class="toggle-label">粒子流动</span>
                    <i class="chip-led"></i>
                  </div>
                  <div class="toggle-cell" :class="{ active: showRoadNetwork }" @click="toggleRoadNetwork">
                    <span class="tog-ico"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3.5v17M17 3.5v17M3.5 7h17M3.5 17h17"/></svg></span>
                    <span class="toggle-label">路网显示</span>
                    <i class="chip-led"></i>
                  </div>
                  <div class="toggle-cell" :class="{ active: showLinkMatrix }" @click="toggleLinkMatrix">
                    <span class="tog-ico"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.5" cy="12" r="2.5"/><circle cx="18.5" cy="12" r="2.5"/><path d="M8 12h8"/></svg></span>
                    <span class="toggle-label">拓扑连线</span>
                    <i class="chip-led"></i>
                  </div>
                  <div class="toggle-cell span-2 bridge-cell" :class="{ active: showBridgeLine }" @click="toggleBridgeLine">
                    <span class="tog-ico"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 16h19M4.5 16a7.5 7.5 0 0 1 15 0M4.5 16v3M19.5 16v3M9 16v-3.2M15 16v-3.2"/></svg></span>
                    <span class="toggle-label">桥隧实体</span>
                    <i class="chip-led"></i>
                  </div>
                </div>

                <button class="shimmer-btn btn-full" :disabled="!currentBridge" @click="viewBridgeChart">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
                  查看流量折线图
                </button>
              </div>
            </section>

            <!-- 卡片 2：上海桥隧蔓延预测 -->
            <section class="glass-panel card">
              <div class="card-header clickable" @click="togglePanel('gnnOld')">
                <div class="card-title-group">
                  <span class="card-icon gold">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2.7"/><circle cx="12" cy="4.4" r="1.8"/><circle cx="4.8" cy="17.6" r="1.8"/><circle cx="19.2" cy="17.6" r="1.8"/><path d="M12 7.4v1.8M6.5 16.2l2.6-2M17.5 16.2l-2.6-2"/></svg>
                  </span>
                  上海桥隧蔓延预测
                </div>
                <div class="card-header-right">
                  <span class="micro-badge gold">时空引擎 · Node.js</span>
                  <span class="chevron-wrap">
                    <svg class="chevron-icon" :class="{ open: collapse.gnnOld }" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="9 18 15 12 9 6"/></svg>
                  </span>
                </div>
              </div>
              <div class="card-body" v-show="collapse.gnnOld">
                <div class="form-grid-2">
                  <div>
                    <label class="field-label">起始节点 (node)</label>
                    <el-input-number
                      v-model="spreadParams.node"
                      :min="1"
                      :max="Math.max(bridges.length, 1)"
                      controls-position="right"
                      size="small"
                      class="dark-input-number"
                      style="width: 100%;"
                      placeholder="1 ~ N"
                    />
                  </div>
                  <div>
                    <label class="field-label">事件类型 (typ)</label>
                    <el-select v-model="spreadParams.typ" size="small" class="dark-select" style="width: 100%;">
                      <el-option label="类型 1 · 检测" :value="1" />
                      <el-option label="类型 2 · 维修" :value="2" />
                      <el-option label="类型 3 · 突发事件管控" :value="3" />
                    </el-select>
                  </div>
                </div>

                <div class="btn-row-2">
                  <button class="shimmer-btn" @click="runShanghaiSpread" :disabled="isSpreadLoading">
                    <svg v-if="!isSpreadLoading" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 4 20 12 6 20 6 4"/></svg>
                    {{ isSpreadLoading ? '推演中...' : '启动传播预测' }}
                  </button>
                  <button class="outline-mini-btn" @click="resetSpread">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
                    恢复初始
                  </button>
                </div>

                <!-- 实时蔓延统计反馈 -->
                <div class="spread-metrics" :class="{ visible: spreadStats.total > 0 }">
                  <div class="spread-metrics-grid">
                    <div>
                      <div class="metric-val tabular-nums">{{ spreadStats.step }}</div>
                      <div class="metric-label">当前步数</div>
                    </div>
                    <div>
                      <div class="metric-val tabular-nums">{{ spreadStats.affected }}</div>
                      <div class="metric-label">波及桥隧</div>
                    </div>
                    <div>
                      <div class="metric-val tabular-nums">{{ spreadStats.total }}</div>
                      <div class="metric-label">蔓延总步</div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <!-- 卡片 3：V-STGRN 流量预测 -->
            <section class="glass-panel card">
              <div class="card-header clickable" @click="togglePanel('gnnNew')">
                <div class="card-title-group">
                  <span class="card-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12.5h4l2.6-7 5.2 13 2.8-6h4.4"/></svg>
              </span>
                  V-STGRN 流量预测
                </div>
                <div class="card-header-right">
                  <span class="micro-badge">V-STGRN</span>
                  <span class="chevron-wrap">
                    <svg class="chevron-icon" :class="{ open: collapse.gnnNew }" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="9 18 15 12 9 6"/></svg>
                  </span>
                </div>
              </div>
              <div class="card-body" v-show="collapse.gnnNew">
                <TrafficInference
                  ref="trafficInfRef"
                  :map-ref="cesiumRef"
                  @open-deduction-page="viewMode = 'deduction'"
                  @topology-stats="topologyStats = $event"
                />
              </div>
            </section>

          </div>
        </aside>

        <!-- 右侧遥测 HUD 面板（可手动隐藏） -->
        <aside class="glass-panel right-panel" :class="{ hidden: rightPanelHidden }">
          <div
            class="hud-resize-handle"
            title="拖拽调整宽度"
            @mousedown="startPanelDrag($event, 'hud')"
          ></div>
          <div class="card-header">
            <div class="card-title-group">
              <span class="card-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/></svg>
              </span>
              地图视图
            </div>
            <div class="card-header-right">
              <span class="micro-badge tabular-nums">{{ bridges.length }} 节点</span>
              <button class="panel-hide-btn" title="隐藏面板" @click="rightPanelHidden = true">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="9 18 15 12 9 6"/></svg>
              </button>
            </div>
          </div>

          <div class="panel-field">
            <label class="field-label">地图模式</label>
            <div class="basemap-capsule">
              <button class="basemap-btn" :class="{ active: mapMode === 'satellite' }" @click="mapMode = 'satellite'">卫星</button>
              <button class="basemap-btn" :class="{ active: mapMode === 'dark' }" @click="mapMode = 'dark'">矢量</button>
              <button class="basemap-btn" :class="{ active: mapMode === 'light' }" @click="mapMode = 'light'">蓝图</button>
              <button class="basemap-btn" :class="{ active: mapMode === 'street' }" @click="mapMode = 'street'">街景</button>
            </div>
          </div>

          <!-- 选中节点详情区 -->
          <div class="bridge-detail-box">
            <div v-if="!currentBridge" class="bridge-detail-empty">点击地图中任意桥隧节点或在左侧选择桥梁查看详情</div>
            <div v-else>
              <div class="bridge-detail-head">
                <span class="bridge-detail-name">#{{ currentBridge._displayIdx }} {{ currentBridge.name }}</span>
                <span class="bridge-type-tag">{{ currentBridge.district || '桥隧设施' }}</span>
              </div>
              <div class="info-row">
                <span class="info-key">设施编码</span>
                <span class="info-val code-val tabular-nums">{{ currentBridge.code || '-' }}</span>
              </div>
              <div class="info-row">
                <span class="info-key">拓扑节点号</span>
                <span class="info-val tabular-nums">node_{{ currentBridge.node_0base ?? '-' }}</span>
              </div>
              <div class="info-row">
                <span class="info-key">经纬度坐标</span>
                <span class="info-val tabular-nums">{{ Number(currentBridge.wgs_lon || currentBridge.lon || 0).toFixed(4) }}, {{ Number(currentBridge.wgs_lat || currentBridge.lat || 0).toFixed(4) }}</span>
              </div>
            </div>
          </div>

          <div class="info-row" style="margin-top: 8px;">
            <span class="info-key">3D 模型状态</span>
            <span class="info-val model-status" :class="{ on: !!modelUrl }">
              <span class="pulse-dot" :style="modelUrl ? {} : { background:'#475569', boxShadow:'none', animation:'none' }"></span>
              {{ modelUrl ? '已绑定 · 3D Tiles 就绪' : '未绑定模型' }}
            </span>
          </div>

          <div class="panel-actions">
            <button class="shimmer-btn" :disabled="!currentBridge" @click="focusCurrentBridge"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="7"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>聚焦节点</button>
            <button class="outline-mini-btn" :disabled="!currentBridge" @click="viewBridgeChart"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><polyline points="12 7.5 12 12 15 14"/></svg>24h 曲线</button>
          </div>
        </aside>

        <!-- 右侧面板隐藏后的恢复按钮 -->
        <button
          v-if="rightPanelHidden"
          class="right-panel-reopen glass-panel"
          title="显示地图视图面板"
          @click="rightPanelHidden = false"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
          <svg class="reopen-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="15 18 9 12 15 6"/></svg>
        </button>

        <!-- 右下角：图例胶囊 + 工具胶囊 + 水印 -->
        <div class="bottom-right-controls">
          <div class="brc-row">
            <div class="legend-pill">
              <span class="legend-item" style="color:#34d399"><span class="legend-dot" style="background:#10b981; box-shadow:0 0 6px #10b981;"></span>畅通 &lt;600</span>
              <span class="legend-item" style="color:#fbbf24"><span class="legend-dot" style="background:#f59e0b; box-shadow:0 0 6px #f59e0b;"></span>缓行 ≥600</span>
              <span class="legend-item" style="color:#fb7185"><span class="legend-dot" style="background:#f43f5e; box-shadow:0 0 6px #f43f5e;"></span>拥堵 ≥1200</span>
              <span class="legend-item" style="color:#7dd3fc"><span class="legend-dot legend-dot-ring"></span>选中焦点</span>
            </div>

            <div class="tool-capsule">
              <button class="icon-btn" title="放大" @click="cesiumRef?.zoomIn?.()">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              </button>
              <button class="icon-btn" title="缩小" @click="cesiumRef?.zoomOut?.()">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="5" y1="12" x2="19" y2="12"/></svg>
              </button>
              <button class="icon-btn" title="复位视角" @click="cesiumRef?.resetView?.()">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>
              </button>
            </div>
          </div>

          <div class="watermark">CesiumJS Digital Twin Engine · Shanghai</div>
        </div>
      </template>
    </template>
  </div>
</template>

<script setup>
import { nextTick, onMounted, reactive, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import client from "./api/client";
import { useAuthStore } from "./stores/auth";
import CesiumMap from "./components/CesiumMap.vue";
import TrafficInference from "./components/TrafficInference.vue";
import DigitalTwinScene from "./components/DigitalTwinScene.vue";

const auth = useAuthStore();
const viewMode = ref('map');
const loginForm = reactive({ username: "admin", password: "admin123" });
const query = reactive({ keyword: "", page: 1, pageSize: 500 });
const searchKeyword = ref("");
const bridges = ref([]);
const currentBridge = ref(null);
const modelUrl = ref("");
const cesiumRef = ref(null);
const trafficInfRef = ref(null);
/* 拓扑规模（节点数/连线数），由 TrafficInference 载入拓扑后回传 */
const topologyStats = ref(null);
const showAllPoints = ref(true);
const showAllLabels = ref(false);
const showNodeIdx = ref(false);   // 节点序号显示（CesiumMap 标签中的序号部分，默认关闭）
const showParticles = ref(true);  // 连线粒子来回游动开关
watch(showParticles, (v) => cesiumRef.value?.setParticlesVisible?.(v));
/* 上海路网明细（shanghai_edges_table.csv），默认关闭，首次开启时懒加载 */
const showRoadNetwork = ref(false);
function toggleRoadNetwork() {
  showRoadNetwork.value = !showRoadNetwork.value;
  const map = cesiumRef.value;
  if (!map) return;
  if (showRoadNetwork.value) map.loadRoadNetwork?.();
  else map.setRoadNetworkVisible?.(false);
}
/* 路网拓扑连线（link_matrix），从 V-STGRN 面板移到此处统一管理 */
const showLinkMatrix = ref(true);
function toggleLinkMatrix() {
  showLinkMatrix.value = !showLinkMatrix.value;
  cesiumRef.value?.setLinkMatrixVisible?.(showLinkMatrix.value);
}
/* 桥隧实体线段（xlsx 首尾坐标），默认开启 */
const showBridgeLine = ref(true);
function toggleBridgeLine() {
  showBridgeLine.value = !showBridgeLine.value;
  cesiumRef.value?.setBridgeLineVisible?.(showBridgeLine.value);
}
const sidebarCollapsed = ref(false);
const rightPanelHidden = ref(false);
const mapMode = ref("dark");      // 默认暗色底图，匹配悬浮玻璃 HUD 设计

/* --- 左右面板拖拽调宽 --- */
const dockW = ref(340);  // 左侧 dock 宽度
const hudW = ref(264);   // 右侧 HUD 宽度
function startPanelDrag(e, which) {
  e.preventDefault();
  const startX = e.clientX;
  const startW = which === "dock" ? dockW.value : hudW.value;
  const move = (ev) => {
    const dx = ev.clientX - startX;
    if (which === "dock") dockW.value = Math.min(520, Math.max(280, startW + dx));
    else hudW.value = Math.min(420, Math.max(220, startW - dx));
  };
  const up = () => {
    window.removeEventListener("mousemove", move);
    window.removeEventListener("mouseup", up);
    document.body.style.userSelect = "";
  };
  document.body.style.userSelect = "none";
  window.addEventListener("mousemove", move);
  window.addEventListener("mouseup", up);
}

const selectedBridge = ref(null);   // 当前选中桥梁（同步 Cesium 高亮）
const flyingToBridge = ref(false);  // 跳转加载状态
const searchResults = ref([]);      // 搜索多结果列表
const isSyncing = ref(false);       // Excel → 数据库 同步状态

/* --- 从 shanghaidata_x.xlsx 同步数据到数据库 --- */
async function syncFromExcel() {
  isSyncing.value = true;
  try {
    const { data } = await client.get("/bridges/reload_from_xlsx", { timeout: 120000 });
    ElMessage.success(
      `同步完成：更新 ${data.updated} 条，新增 ${data.inserted} 条` +
      (data.removed ? `，清理旧数据 ${data.removed} 条` : "") +
      (data.skipped ? `，跳过 ${data.skipped} 条` : "")
    );
    // 同步后刷新节点列表与地图
    await loadBridges();
  } catch (e) {
    console.error("同步失败:", e);
    ElMessage.error(e.response?.data?.message || "同步失败，请检查 Excel 文件与后端服务");
  } finally {
    isSyncing.value = false;
  }
}

/* --- 上海交通蔓延预测参数与运行逻辑 --- */
const isSpreadLoading = ref(false);
const spreadResult = ref(null);
const spreadStats = reactive({ step: 0, affected: 0, total: 0 });
let spreadTimer = null;
// 1. 定义两个参数的默认值（UI 界面从 1 开始展示）
const spreadParams = reactive({
  node: 1,
  typ: 2
});

// 2. 当在地图或列表选桥时：取底层的 0 编号并 +1 同步到输入框 + 更新选中光环
watch(currentBridge, (bridge) => {
  if (bridge) {
    const raw0 = bridge.node_0base != null ? Number(bridge.node_0base) : 0;
    spreadParams.node = raw0 + 1; // 转换为 1 起始显示
  }
  cesiumRef.value?.setSelectionHalo?.(bridge);
});

async function runShanghaiSpread() {
  isSpreadLoading.value = true;
  spreadResult.value = null;
  spreadStats.step = 0;
  spreadStats.affected = 0;
  spreadStats.total = 0;

  if (spreadTimer) clearInterval(spreadTimer);
  cesiumRef.value?.resetSpreadVisualization?.();

  try {
    // 将输入的 1 起始编号减 1，还原为 Python 底层需要的 0 起始编号
    const targetNode0Base = Math.max(0, Number(spreadParams.node) - 1);
    const targetNode = String(targetNode0Base);
    const eventType = Number(spreadParams.typ);

    console.log(`🚀 启动模型推演 - 界面展示: #${spreadParams.node} -> 传给Python: node = "${targetNode}", typ = ${eventType}`);

    const response = await client.post('/python/start-shanghai', {
      node: targetNode,
      typ: eventType
    });

    const result = response.data;
    spreadResult.value = result;
    ElMessage.success("蔓延模拟完成，开始循环推演地图！"); // 提示语更新

    let sequenceList = [];
    if (Array.isArray(result)) {
      sequenceList = result;
    } else {
      const arrayKey = Object.keys(result).find(k => Array.isArray(result[k]));
      sequenceList = arrayKey ? result[arrayKey] : [];
    }

    if (!sequenceList || sequenceList.length === 0) {
      ElMessage.warning("未解析到有效的蔓延序列数据");
      return;
    }

    // 更新右侧态势指标
    spreadStats.total = sequenceList.length;
    spreadStats.affected = new Set(sequenceList.map((it) => it?.node)).size;

    let currentIndex = 0;
    const playSpeed = 60;

    spreadTimer = setInterval(() => {
      // 循环播放核心逻辑
      if (currentIndex >= sequenceList.length) {
        currentIndex = 0; // 重置索引
        spreadStats.step = 0;
        cesiumRef.value?.resetSpreadVisualization?.(); // 清理地图上的高亮红点
        return; // 直接 return，制造一帧的视觉停顿，然后进入下一次循环
      }

      const item = sequenceList[currentIndex];
      if (item && item.node !== undefined) {
        // Python 输出的 node 本身就是 0 起始，直接给 CesiumMap 染色
        cesiumRef.value?.highlightSpreadNode?.(item.node);
      }

      currentIndex++;
      spreadStats.step = currentIndex;
    }, playSpeed);

  } catch (error) {
    console.error("模型运行失败:", error);
    ElMessage.error(error.response?.data?.message || "后端模型运行失败");
  } finally {
    isSpreadLoading.value = false;
  }
}

// 新增：恢复初始状态函数
function resetSpread() {
  // 1. 清除定时器停止播放
  if (spreadTimer) {
    clearInterval(spreadTimer);
    spreadTimer = null;
  }
  // 2. 清理界面状态
  isSpreadLoading.value = false;
  spreadResult.value = null;
  spreadStats.step = 0;
  spreadStats.affected = 0;
  spreadStats.total = 0;
  // 3. 调用 CesiumMap 组件的重置方法，将节点恢复为默认的天蓝色
  cesiumRef.value?.resetSpreadVisualization?.();

  ElMessage.info("已停止播放并恢复初始状态");
}

/* --- 左侧所有一级菜单的折叠状态（true = 展开） --- */
const collapse = reactive({
  bridgeList: true,   // 📋 桥梁选择列表
  gnnOld: true,       // ⚡ 蔓延预测（Node版）
  gnnNew: true,       // 🚦 V-STGRN（新版）
});
function togglePanel(key) {
  collapse[key] = !collapse[key];
}

/* --- 桥梁选择下拉（可搜索+remote）→ 必须放在 watch(currentBridge) 之前（immediate: true 会立刻引用） --- */
const bridgePickerId = ref(null);
const bridgePickerLoading = ref(false);
const bridgePickerOptions = ref([]);

watch(bridges, (list) => {
  /* 默认把所有桥梁放进下拉选项里，不用 remote 也能点一下展开全部 */
  bridgePickerOptions.value = list;
}, { immediate: true });

/* 切换桥梁时：同步下拉选择器 */
watch(currentBridge, (b) => {
  if (!b) {
    bridgePickerId.value = null;
    return;
  }
  bridgePickerId.value = Number(b.id);
}, { immediate: true });

function bridgeRemoteSearch(q) {
  if (!q) { bridgePickerOptions.value = bridges.value; return; }
  bridgePickerLoading.value = true;
  try {
    const kw = String(q).trim().toLowerCase();
    if (!kw) { bridgePickerOptions.value = bridges.value; return; }
    bridgePickerOptions.value = bridges.value.filter((b) => {
      const seqNo = String(b._displayIdx || 0);
      return seqNo === kw || String(b.name || "").toLowerCase().includes(kw);
    });
  } finally {
    setTimeout(() => { bridgePickerLoading.value = false; }, 120);
  }
}

function onBridgePickerChange(newId) {
  if (newId == null) return;
  searchKeyword.value = "";
  searchResults.value = [];
  const b = bridges.value.find((x) => Number(x.id) === Number(newId));
  if (b) selectBridge(b);
}

onMounted(async () => {
  // 刷新页面后若有本地已有 token，自动拉取列表并加载路网连线
  if (auth.token) {
    await loadBridges();
  }
});

async function handleLogin() {
  try {
    await auth.login(loginForm.username, loginForm.password);
    ElMessage.success("登录成功");
    // 登录后 Vue 需要重新渲染挂载 CesiumMap（v-if/v-else 切换）
    await nextTick();
    await loadBridges();
    // 等待 CesiumMap 组件挂载完成且 Viewer 初始化
    for (let i = 0; i < 30 && !cesiumRef.value; i++) {
      await new Promise((r) => setTimeout(r, 200));
    }
  } catch (e) {
    ElMessage.error(e.response?.data?.message || "登录失败");
  }
}

async function loadBridges() {
  try {
    const { data } = await client.get("/bridges", { params: query });
    let records = data.records || [];
    console.log("Loaded bridges:", records.length);
    // 为每条记录预计算显示序号（保持后端 node_0base 原始排序）
    records.forEach((r, i) => { r._displayIdx = i + 1; });
    bridges.value = records;
    console.log(`Successfully loaded ${records.length} bridges from backend.`);
  } catch (e) {
    ElMessage.error(e.response?.data?.message || "查询失败");
  }
}

/* --- 搜索/查询逻辑 --- */
function handleSearch() {
  const kw = String(searchKeyword.value || "").trim().toLowerCase();
  searchResults.value = []; // 先清空之前的搜索结果

  if (!kw) {
    // 空输入时默认跳转到 296 号杨浦大桥
    const fallback =
      bridges.value.find((b) => b._displayIdx === 296) ||
      bridges.value.find((b) => String(b.name || "").includes("杨浦大桥"));
    if (!fallback) {
      ElMessage.warning("未找到默认桥梁（296号 杨浦大桥）");
      return;
    }
    selectBridge(fallback);
    return;
  }

  // 前端过滤：匹配序号（_displayIdx）或桥梁名称，收集所有匹配结果
  const matches = bridges.value.filter((b) => {
    const seqNo = String(b._displayIdx || 0);
    return seqNo === kw || String(b.name || "").toLowerCase().includes(kw);
  });

  if (matches.length === 0) {
    ElMessage.warning("未找到匹配的桥梁");
    return;
  }

  if (matches.length === 1) {
    // 单结果：直接跳转
    selectBridge(matches[0]);
    searchKeyword.value = ""; // 清空搜索框
  } else {
    // 多结果：展示结果面板供用户选择
    searchResults.value = matches;
  }
}

/* 搜索结果面板点击 */
function onSearchResultClick(bridge) {
  searchResults.value = []; // 收起面板
  searchKeyword.value = ""; // 清空搜索框
  selectBridge(bridge);
}

/* 选中桥梁 → 聚焦跳转 + 详情滚动 + 加载动画 */
async function selectBridge(row) {
  if (!row) {
    ElMessage.warning("未选中有效桥梁");
    return;
  }
  selectedBridge.value = row;
  currentBridge.value = row; // 触发 CesiumMap watcher → flyToBridge

  // 加载动画：标记跳转中，等待 Cesium 飞行完成
  flyingToBridge.value = true;
  await new Promise((resolve) => setTimeout(resolve, 1800)); // Cesium flyTo 约 1500ms
  flyingToBridge.value = false;
}

/* 右侧 HUD：聚焦当前选中节点 */
function focusCurrentBridge() {
  const row = currentBridge.value;
  if (!row) {
    ElMessage.warning("请先在列表中选择一座桥梁");
    return;
  }
  cesiumRef.value?.flyToBridge?.(row);
}

/* 单独按钮：查看当前选中桥梁的折线图弹窗（不触发定位/模型加载） */
function viewBridgeChart() {
  const row = currentBridge.value;
  if (!row) {
    ElMessage.warning("请先在列表中选择一座桥梁");
    return;
  }
  const arrayIndex = bridges.value.findIndex((b) => b.id === row.id);
  const node0Base =
    row && row.node_0base != null && !Number.isNaN(Number(row.node_0base))
      ? Number(row.node_0base)
      : arrayIndex >= 0
        ? Number(arrayIndex)
        : -1;
  try {
    trafficInfRef.value?.openBridgeChart?.({ bridge: row, arrayIndex, node0Base });
  } catch (e) {
    console.warn("[openBridgeChart] 调用失败:", e.message);
  }
}

/* 从 CesiumMap 点击节点 → 独立执行：飞到节点 + 加载模型 + 打开图表（不影响侧栏/下拉/搜索） */
async function handleBridgeClickWithIndex({ bridge, arrayIndex, node0Base }) {
  // 同步右侧详情面板
  currentBridge.value = bridge;
  try {
    const { data } = await client.get(`/models/${bridge.code}/tileset`);
    modelUrl.value = data.tilesetUrl;
  } catch (_e) { modelUrl.value = ""; }
  try {
    trafficInfRef.value?.openBridgeChart?.({
      bridge,
      arrayIndex,
      node0Base: Number.isFinite(node0Base) ? node0Base : undefined,
    });
  } catch (e) {
    console.warn("[openBridgeChart] 调用失败:", e.message);
  }
}
</script>

<style scoped>
/* ==========================================================================
   空间曜石 · 液态玻璃 —— 设计 Tokens
   ========================================================================== */
.page {
  --bg-void: #060B14;
  --bg-glass: rgba(10, 18, 34, 0.72);
  --bg-glass-strong: rgba(8, 15, 29, 0.86);
  --bg-input: rgba(6, 12, 24, 0.65);
  --border-hairline: rgba(56, 189, 248, 0.18);
  --border-hover: rgba(56, 189, 248, 0.42);
  --border-accent: rgba(56, 189, 248, 0.44);
  --accent-cyan: #38BDF8;
  --accent-blue: #3B82F6;
  --accent-indigo: #6366F1;
  --success: #10B981;
  --warning: #F59E0B;
  --danger: #F43F5E;
  --text-primary: #F8FAFC;
  --text-secondary: #94A3B8;
  --text-muted: #475569;
  --top-spec: inset 0 1px 0 rgba(255, 255, 255, 0.06);
  --shadow-spatial: 0 12px 36px rgba(0, 0, 0, 0.55), 0 0 28px rgba(56, 189, 248, 0.07);
  --ease-spring: cubic-bezier(0.22, 1, 0.36, 1);
  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 16px;
  --radius-pill: 9999px;
  --font-mono: "JetBrains Mono", ui-monospace, "SF Mono", Consolas, monospace;

  position: fixed;
  inset: 0;
  overflow: hidden;
  background-color: var(--bg-void);
  color: var(--text-primary);
  font-family: "Inter", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
  font-size: 13px;
  line-height: 1.5;
}

.tabular-nums {
  font-variant-numeric: tabular-nums;
  font-family: var(--font-mono);
}

/* 液态玻璃通用面板 */
.glass-panel {
  background: var(--bg-glass);
  backdrop-filter: blur(18px) saturate(150%);
  -webkit-backdrop-filter: blur(18px) saturate(150%);
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-spatial), var(--top-spec);
  transition: all 0.3s var(--ease-spring);
}
.glass-panel:hover {
  border-color: var(--border-hover);
}

/* ================================================================
   全屏地图舞台
   ================================================================ */
.map-stage {
  position: fixed;
  inset: 0;
  z-index: 1;
}
.map-stage.stage-inset {
  top: 80px;
}
.map-stage :deep(.map) {
  width: 100%;
  height: 100%;
}
.map-grid-overlay {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  background-image:
    linear-gradient(rgba(56, 189, 248, 0.045) 1px, transparent 1px),
    linear-gradient(90deg, rgba(56, 189, 248, 0.045) 1px, transparent 1px);
  background-size: 48px 48px;
  -webkit-mask-image: radial-gradient(ellipse at center, black 50%, transparent 95%);
  mask-image: radial-gradient(ellipse at center, black 50%, transparent 95%);
}

/* ================================================================
   顶部岛状导航栏
   ================================================================ */
.top-hud {
  position: fixed;
  top: 14px;
  left: 14px;
  right: 14px;
  height: 54px;
  padding: 0 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  z-index: 30;
  gap: 12px;
}
.brand-group {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.brand-logo {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: linear-gradient(135deg, #38bdf8 0%, #3b82f6 50%, #6366f1 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  font-size: 13px;
  letter-spacing: 0.5px;
  color: #fff;
  box-shadow: 0 4px 16px rgba(56, 189, 248, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.4);
  flex-shrink: 0;
}
.brand-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.brand-title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.brand-sub {
  font-family: var(--font-mono);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--text-muted);
}

/* 中央视图切换胶囊 */
.view-switcher {
  position: relative;
  display: flex;
  align-items: center;
  background: var(--bg-input);
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-pill);
  padding: 4px;
  flex-shrink: 0;
}
.switcher-indicator {
  position: absolute;
  top: 4px;
  left: 4px;
  width: calc(50% - 4px);
  height: calc(100% - 8px);
  background: linear-gradient(90deg, rgba(56, 189, 248, 0.28), rgba(59, 130, 246, 0.34));
  border: 1px solid rgba(56, 189, 248, 0.5);
  border-radius: var(--radius-pill);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.15), 0 0 18px rgba(56, 189, 248, 0.18);
  transition: transform 0.3s var(--ease-spring);
  pointer-events: none;
}
.view-switcher[data-mode="linkmap"] .switcher-indicator {
  transform: translateX(100%);
}
.switcher-btn {
  position: relative;
  z-index: 1;
  background: transparent;
  border: none;
  color: var(--text-secondary);
  font-size: 12.5px;
  font-weight: 500;
  padding: 6px 16px;
  border-radius: var(--radius-pill);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  transition: color 0.25s var(--ease-spring);
  white-space: nowrap;
}
.switcher-btn.active {
  color: #fff;
  font-weight: 600;
}

/* 右侧用户区 */
.hud-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}
.admin-pill {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 14px;
  border-radius: var(--radius-pill);
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--border-hairline);
  color: var(--text-secondary);
  font-size: 12.5px;
  font-weight: 500;
  cursor: default;
  transition: all 0.25s var(--ease-spring);
  flex-shrink: 0;
  white-space: nowrap;
}
.admin-pill:hover {
  border-color: rgba(56, 189, 248, 0.45);
  background: rgba(56, 189, 248, 0.12);
  color: #fff;
}
.admin-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--accent-cyan);
  box-shadow: 0 0 8px rgba(56, 189, 248, 0.85);
  animation: pulse-cyan 2s infinite;
  flex-shrink: 0;
}
@keyframes pulse-cyan {
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.35); opacity: 0.55; }
}
.logout-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 6px 14px;
  border-radius: var(--radius-pill);
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--border-hairline);
  color: var(--danger);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.25s var(--ease-spring);
}
.logout-btn:hover {
  background: rgba(244, 63, 94, 0.18);
  border-color: rgba(244, 63, 94, 0.45);
  color: #fff;
}

/* ================================================================
   左侧悬浮控制面板 (Dock)
   ================================================================ */
.left-sidebar-wrap {
  position: fixed;
  top: 80px;
  left: 14px;
  bottom: 16px;
  width: var(--dock-w, 340px);
  z-index: 25;
  display: flex;
  align-items: flex-start;
  pointer-events: none;
  transition: transform 0.3s var(--ease-spring);
}
.left-sidebar-wrap.collapsed {
  transform: translateX(calc(-1 * var(--dock-w, 340px) - 24px));
}
.left-sidebar {
  width: var(--dock-w, 340px);
  max-height: 100%;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-right: 4px;
  pointer-events: auto;
}

/* 侧边栏折叠手柄 */
.sidebar-toggle-btn {
  position: fixed;
  top: 94px;
  left: calc(var(--dock-w, 340px) + 18px);
  width: 22px;
  height: 44px;
  padding: 0;
  border-radius: 0 10px 10px 0;
  background: var(--bg-glass);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid var(--border-hairline);
  border-left: none;
  color: var(--accent-cyan);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 26;
  transition: left 0.3s var(--ease-spring), background 0.25s var(--ease-spring), border-color 0.25s var(--ease-spring);
}
.sidebar-toggle-btn:hover {
  border-color: rgba(56, 189, 248, 0.5);
  background: rgba(56, 189, 248, 0.15);
}
.sidebar-toggle-btn.collapsed {
  left: 0;
  border-left: 1px solid var(--border-hairline);
}
.sidebar-toggle-btn svg {
  transition: transform 0.3s var(--ease-spring);
}
.sidebar-toggle-btn.collapsed svg {
  transform: rotate(180deg);
}

/* 面板拖拽调宽手柄 */
.dock-resize-handle {
  position: absolute;
  top: 0;
  bottom: 0;
  right: -6px;
  width: 8px;
  cursor: col-resize;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: auto;
}
.hud-resize-handle {
  position: absolute;
  top: 10px;
  bottom: 10px;
  left: -7px;
  width: 8px;
  cursor: col-resize;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: center;
}
.dock-resize-handle::after,
.hud-resize-handle::after {
  content: "";
  width: 4px;
  height: 58px;
  border-radius: 4px;
  background: rgba(125, 211, 252, 0.42);
  opacity: 0.85;
  transition: background 0.2s, box-shadow 0.2s, height 0.2s;
}
.dock-resize-handle:hover::after,
.hud-resize-handle:hover::after {
  background: #38bdf8;
  height: 82px;
  box-shadow: 0 0 12px rgba(56, 189, 248, 0.8);
}

/* 卡片头部与内容 */
.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
}
.card-header.clickable {
  cursor: pointer;
  user-select: none;
}
.card-title-group {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 12.5px;
  font-weight: 600;
  color: #8FD0F4;
  min-width: 0;
}
.card-icon {
  color: var(--accent-cyan);
  display: flex;
  align-items: center;
  flex-shrink: 0;
  font-size: 13px;
}
.card-icon .el-icon,
.card-icon svg {
  width: 11px;
  height: 11px;
  font-size: 13px;
}
.card-header-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.micro-badge {
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: rgba(56, 189, 248, 0.12);
  border: 1px solid rgba(56, 189, 248, 0.28);
  color: #7dd3fc;
  white-space: nowrap;
}
.chevron-wrap {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 1px solid var(--border-hairline);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
}
.chevron-icon {
  transition: transform 0.3s var(--ease-spring), color 0.25s var(--ease-spring);
  transform: rotate(-90deg);
}
.chevron-icon.open {
  transform: rotate(90deg);
  color: var(--accent-cyan);
}
.card-body {
  border-top: 1px solid var(--border-hairline);
  padding: 10px 12px;
  animation: fadeInCollapse 0.22s ease;
}
@keyframes fadeInCollapse {
  from { opacity: 0; transform: translateY(-4px); }
  to   { opacity: 1; transform: translateY(0); }
}

/* 拓扑规模行（桥梁选择框上方：节点数 / 连线数） */
.net-stats-row {
  display: flex;
  align-items: center;
  padding-bottom: 8px;
  margin-bottom: 10px;
  border-bottom: 1px solid var(--border-hairline);
}
.net-stat {
  font-family: var(--font-mono);
  font-size: 11.5px;
  letter-spacing: 0.3px;
  color: var(--text-secondary);
}
.net-stat b {
  font-family: var(--font-mono);
  font-size: 11.5px;
  font-weight: 500;
  color: var(--text-primary);
  margin-left: 4px;
}
.net-stat + .net-stat {
  border-left: 1px solid var(--border-hairline);
  padding-left: 12px;
  margin-left: 12px;
}

/* 搜索行 */
.search-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 10px;
  position: relative;
}
.search-row .bridge-picker {
  flex: 1;
  min-width: 0;
}
.search-row .shimmer-btn {
  flex-shrink: 0;
  min-width: 64px;
}
.search-row .outline-mini-btn {
  flex-shrink: 0;
}
.search-input-wrap {
  position: relative;
  flex: 1;
  min-width: 0;
}
.search-input-icon {
  position: absolute;
  left: 10px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-muted);
  pointer-events: none;
  z-index: 2;
}
.glass-input {
  width: 100%;
  box-sizing: border-box;
  background: var(--bg-input);
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
  font-size: 12.5px;
  padding: 6px 10px;
  outline: none;
  transition: all 0.25s var(--ease-spring);
}
.glass-input.with-icon {
  padding-left: 32px;
}
.glass-input:focus {
  border-color: rgba(56, 189, 248, 0.55);
  box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.12);
}
.glass-input::placeholder {
  color: var(--text-muted);
}

/* ================================================================
   按钮体系：shimmer-btn（主） / outline-mini-btn（次）
   ================================================================ */
.shimmer-btn {
  position: relative;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 28px;
  padding: 0 14px;
  border-radius: var(--radius-sm);
  font-size: 12px;
  font-weight: 500;
  color: #fff;
  white-space: nowrap;
  cursor: pointer;
  background: linear-gradient(135deg, #0ea5e9 0%, #2563eb 100%);
  border: 1px solid rgba(56, 189, 248, 0.35);
  box-shadow: 0 3px 12px rgba(37, 99, 235, 0.25);
  transition: all 0.25s var(--ease-spring);
}
.shimmer-btn:hover:not(:disabled) {
  filter: brightness(1.1);
  transform: translateY(-1px);
  box-shadow: 0 5px 16px rgba(37, 99, 235, 0.35);
}
.shimmer-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.btn-full {
  width: 100%;
}

.outline-mini-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 28px;
  padding: 0 12px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  color: #7dd3fc;
  background: rgba(6, 10, 18, 0.5);
  border: 1px solid rgba(56, 189, 248, 0.28);
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.25s var(--ease-spring);
}
.outline-mini-btn:hover:not(:disabled) {
  background: rgba(56, 189, 248, 0.15);
  border-color: rgba(56, 189, 248, 0.5);
}
.outline-mini-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  color: var(--text-muted);
}
.sync-icon.spin {
  animation: spin360 0.8s linear infinite;
}
@keyframes spin360 {
  to { transform: rotate(360deg); }
}
.link-btn {
  background: none;
  border: none;
  color: var(--accent-cyan);
  font-size: 12.5px;
  cursor: pointer;
  padding: 0;
}
.link-btn:hover {
  color: #7dd3fc;
}

/* 开关网格：micro-chip */
.toggle-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 6px;
  margin-bottom: 10px;
}
.toggle-cell {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  background: rgba(6, 10, 18, 0.5);
  border: 1px solid var(--border-hairline);
  font-size: 12px;
  font-weight: 500;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.25s var(--ease-spring);
}
.toggle-cell:hover {
  border-color: rgba(56, 189, 248, 0.35);
  color: var(--text-primary);
}
.toggle-cell.active {
  background: rgba(56, 189, 248, 0.06);
  border-color: rgba(56, 189, 248, 0.28);
  color: #fff;
}
.toggle-cell.span-2 {
  grid-column: span 2;
}
.chip-led {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #334155;
  flex-shrink: 0;
  transition: all 0.25s var(--ease-spring);
}
.toggle-cell.active .chip-led {
  background: var(--accent-cyan);
  box-shadow: 0 0 6px var(--accent-cyan);
}

/* 表单 2 列网格 */
.form-grid-2 {
  display: grid;
  grid-template-columns: 1fr 1.35fr;
  gap: 8px;
  margin-bottom: 10px;
}
.field-label {
  display: block;
  font-size: 11.5px;
  color: var(--text-muted);
  letter-spacing: 0.5px;
  margin-bottom: 5px;
}
.btn-row-2 {
  display: grid;
  grid-template-columns: 1.35fr 1fr;
  gap: 6px;
}
.btn-row-2 .shimmer-btn,
.btn-row-2 .outline-mini-btn {
  width: 100%;
}

/* 蔓延实时态势指标区 */
.spread-metrics {
  margin-top: 10px;
  padding: 8px 10px;
  border-radius: 10px;
  background: rgba(6, 10, 18, 0.5);
  border: 1px solid var(--border-hairline);
  display: none;
}
.spread-metrics.visible {
  display: block;
  animation: fadeIn 0.25s ease;
}
@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
.spread-metrics-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  text-align: center;
}
.metric-val {
  font-family: var(--font-mono);
  font-size: 15px;
  font-weight: 600;
  color: #f8fafc;
}
.metric-label {
  font-family: var(--font-mono);
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--text-secondary);
  margin-top: 2px;
}

/* 桥梁下拉选项 */
.bridge-option {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 0;
}
.bridge-option .b-code {
  color: var(--accent-cyan);
  font-weight: 500;
  font-family: var(--font-mono);
  font-size: 12.5px;
  min-width: 44px;
  display: inline-block;
}
.bridge-option .b-name {
  color: var(--text-primary);
  font-size: 12px;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bridge-option .b-dist {
  color: var(--text-secondary);
  font-size: 12px;
}

/* 搜索结果面板 */
.search-results-panel {
  margin-bottom: 12px;
  max-height: 220px;
  overflow-y: auto;
  background: var(--bg-glass-strong);
  backdrop-filter: blur(20px) saturate(160%);
  -webkit-backdrop-filter: blur(20px) saturate(160%);
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-spatial);
  padding: 4px;
}
.search-results-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px;
  font-size: 12.5px;
  color: var(--text-muted);
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  margin-bottom: 4px;
}
.search-results-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  font-size: 12.5px;
  transition: background 0.15s ease;
}
.search-results-item:hover {
  background: rgba(56, 189, 248, 0.12);
}
.search-results-item.active {
  background: rgba(56, 189, 248, 0.16);
}
.search-results-item .b-code {
  color: var(--accent-cyan);
  font-family: var(--font-mono);
  font-size: 12.5px;
  min-width: 36px;
}
.search-results-item .b-name {
  color: var(--text-primary);
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.search-results-item .b-dist {
  color: var(--text-secondary);
  font-size: 11.5px;
}

/* slide-down 过渡动画 */
.slide-down-enter-active,
.slide-down-leave-active {
  transition: all 0.3s ease;
  max-height: 220px;
  overflow: hidden;
}
.slide-down-enter-from,
.slide-down-leave-to {
  opacity: 0;
  max-height: 0;
  padding-top: 0;
  padding-bottom: 0;
  margin-bottom: 0;
  border-width: 0;
}

/* ================================================================
   右侧遥测 HUD 面板
   ================================================================ */
.right-panel {
  position: fixed;
  top: 80px;
  right: 14px;
  width: var(--hud-w, 264px);
  z-index: 25;
  padding: 14px;
  transition: all 0.3s var(--ease-spring);
}
.right-panel.hidden {
  transform: translateX(calc(var(--hud-w, 264px) + 24px));
  opacity: 0;
  pointer-events: none;
}
.right-panel .card-header {
  padding: 0 0 12px;
  border-bottom: 1px solid var(--border-hairline);
}
.panel-hide-btn {
  width: 22px;
  height: 22px;
  padding: 0;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--border-hairline);
  color: var(--text-secondary);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.25s var(--ease-spring);
}
.panel-hide-btn:hover {
  color: #fff;
  background: rgba(56, 189, 248, 0.15);
  border-color: rgba(56, 189, 248, 0.5);
}
.right-panel-reopen {
  position: fixed;
  top: 80px;
  right: 14px;
  z-index: 25;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 9px 10px;
  border-radius: var(--radius-md);
  color: var(--accent-cyan);
  cursor: pointer;
  transition: all 0.25s var(--ease-spring);
}
.right-panel-reopen:hover {
  border-color: var(--border-accent);
  color: #fff;
}
.right-panel-reopen .reopen-chevron {
  color: var(--text-muted);
}
.panel-field {
  margin-bottom: 10px;
}

/* 底图模式胶囊按钮组 */
.basemap-capsule {
  display: flex;
  gap: 4px;
  background: var(--bg-glass);
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-sm);
  padding: 4px;
}
.basemap-btn {
  flex: 1;
  padding: 5px 10px;
  border-radius: 6px;
  background: transparent;
  border: 1px solid transparent;
  font-family: var(--font-mono);
  font-size: 10.5px;
  color: var(--text-secondary);
  text-align: center;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.25s var(--ease-spring);
}
.basemap-btn:hover {
  color: var(--text-primary);
}
.basemap-btn.active {
  background: linear-gradient(90deg, rgba(56, 189, 248, 0.25), rgba(59, 130, 246, 0.3));
  border: 1px solid rgba(56, 189, 248, 0.5);
  color: #fff;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.15);
}

.info-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  font-size: 12.5px;
}
.info-row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}
.info-key {
  color: var(--text-muted);
  font-size: 11.5px;
  flex-shrink: 0;
}
.info-val {
  font-family: var(--font-mono);
  color: var(--text-primary);
  font-weight: 500;
  font-size: 12px;
  text-align: right;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.code-val {
  color: #7dd3fc;
  font-size: 11.5px;
}
.model-status {
  display: flex;
  align-items: center;
  gap: 5px;
  color: var(--text-muted);
  font-size: 12px;
}
.model-status.on {
  color: #6ee7b7;
}
.pulse-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--success);
  box-shadow: 0 0 8px var(--success);
  animation: pulse-green 2s infinite;
  flex-shrink: 0;
}
@keyframes pulse-green {
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.45); opacity: 0.5; }
}
.model-status .pulse-dot {
  width: 6px;
  height: 6px;
}

/* 选中桥梁详情卡 */
.bridge-detail-box {
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(6, 10, 18, 0.5);
  border: 1px solid var(--border-hairline);
}
.bridge-detail-empty {
  text-align: center;
  color: var(--text-muted);
  font-size: 12.5px;
  padding: 8px 0;
}
.bridge-detail-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  gap: 8px;
}
.bridge-detail-name {
  font-size: 15px;
  font-weight: 600;
  color: #fff;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bridge-type-tag {
  font-size: 10.5px;
  padding: 2px 7px;
  border-radius: 6px;
  background: rgba(56, 189, 248, 0.12);
  border: 1px solid rgba(56, 189, 248, 0.28);
  color: var(--accent-cyan);
  white-space: nowrap;
  flex-shrink: 0;
}

/* 右面板底部动作行 */
.panel-actions {
  display: flex;
  gap: 6px;
  margin-top: 10px;
}
.panel-actions .shimmer-btn {
  flex: 1;
  height: 28px;
  font-size: 12px;
  padding: 0 8px;
}
.panel-actions .outline-mini-btn {
  flex: 1;
  height: 28px;
  font-size: 10.5px;
}

/* ================================================================
   右下角：图例胶囊 + 工具胶囊 + 水印
   ================================================================ */
.bottom-right-controls {
  position: fixed;
  right: 14px;
  bottom: 16px;
  z-index: 25;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
}
.brc-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.legend-pill {
  display: flex;
  align-items: center;
  gap: 12px;
  background: var(--bg-glass-strong);
  backdrop-filter: blur(20px) saturate(160%);
  -webkit-backdrop-filter: blur(20px) saturate(160%);
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-sm);
  padding: 8px 14px;
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.2px;
  color: var(--text-secondary);
  white-space: nowrap;
}
.legend-item {
  display: flex;
  align-items: center;
  gap: 5px;
  font-weight: 500;
}
.legend-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.legend-dot-ring {
  width: 7px;
  height: 7px;
  background: transparent;
  border: 2px solid var(--accent-cyan);
  box-shadow: 0 0 6px rgba(56, 189, 248, 0.8);
}
.tool-capsule {
  display: flex;
  align-items: center;
  gap: 4px;
  background: var(--bg-glass-strong);
  backdrop-filter: blur(20px) saturate(160%);
  -webkit-backdrop-filter: blur(20px) saturate(160%);
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-sm);
  padding: 4px;
}
.icon-btn {
  width: 30px;
  height: 30px;
  border-radius: 6px;
  background: transparent;
  border: 1px solid transparent;
  color: var(--text-secondary);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.25s var(--ease-spring);
}
.icon-btn:hover {
  background: rgba(56, 189, 248, 0.15);
  color: #7dd3fc;
}
.watermark {
  font-family: var(--font-mono);
  font-size: 9.5px;
  color: var(--text-muted);
  letter-spacing: 0.5px;
  text-align: right;
  padding-right: 2px;
}

/* ================================================================
   Element Plus 组件玻璃化覆写
   ================================================================ */
.left-sidebar :deep(.el-select__wrapper) {
  background: var(--bg-input) !important;
  border: 1px solid var(--border-hairline) !important;
  box-shadow: none !important;
  border-radius: var(--radius-sm) !important;
  min-height: 30px;
  padding: 2px 8px;
  transition: border-color 0.25s var(--ease-spring), box-shadow 0.25s var(--ease-spring);
}
.left-sidebar :deep(.el-select__wrapper:hover),
.left-sidebar :deep(.el-select__wrapper.is-focused) {
  border-color: rgba(56, 189, 248, 0.55) !important;
  box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.12) !important;
}
.left-sidebar :deep(.el-select__placeholder),
.left-sidebar :deep(.el-select__selected-item) {
  color: var(--text-primary) !important;
  font-size: 12.5px;
}
.left-sidebar :deep(.el-select__wrapper .el-icon) {
  color: var(--text-muted);
}

.left-sidebar :deep(.el-input-number .el-input__wrapper) {
  background: var(--bg-input) !important;
  border: 1px solid var(--border-hairline) !important;
  box-shadow: none !important;
  border-radius: var(--radius-sm) !important;
  min-height: 28px;
  height: 28px;
  /* 给右侧上下步进键留位，避免两个键压住输入内容 */
  padding-right: 24px;
}
.left-sidebar :deep(.el-input-number) {
  height: 28px;
  line-height: 28px;
}
.left-sidebar :deep(.el-input-number .el-input__wrapper:hover),
.left-sidebar :deep(.el-input-number .el-input__wrapper.is-focus) {
  border-color: rgba(56, 189, 248, 0.55) !important;
  box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.12) !important;
}
.left-sidebar :deep(.el-input-number .el-input__inner) {
  color: var(--text-primary) !important;
  font-family: var(--font-mono);
  font-size: 12.5px;
}
/* 右侧步进键：上下各占 13px，图标缩到 8px，不再叠在一起 */
.left-sidebar :deep(.el-input-number__decrease),
.left-sidebar :deep(.el-input-number__increase) {
  width: 22px;
  height: 13px;
  line-height: 13px;
  right: 1px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(56, 189, 248, 0.08) !important;
  color: var(--accent-cyan) !important;
  border-left: 1px solid var(--border-hairline) !important;
}
.left-sidebar :deep(.el-input-number__increase) {
  top: 1px;
  border-bottom: 1px solid var(--border-hairline) !important;
  border-radius: 0 var(--radius-sm) 0 0;
}
.left-sidebar :deep(.el-input-number__decrease) {
  bottom: 1px;
  border-bottom: none !important;
  border-radius: 0 0 var(--radius-sm) 0;
}
.left-sidebar :deep(.el-input-number__increase .el-icon),
.left-sidebar :deep(.el-input-number__decrease .el-icon) {
  font-size: 8px;
  height: auto;
}
.left-sidebar :deep(.el-input-number__increase .el-icon svg),
.left-sidebar :deep(.el-input-number__decrease .el-icon svg) {
  width: 8px;
  height: 8px;
}
.left-sidebar :deep(.el-input-number__decrease:hover),
.left-sidebar :deep(.el-input-number__increase:hover) {
  color: #fff !important;
  background: rgba(56, 189, 248, 0.22) !important;
}

/* ================================================================
   登录遮罩（液态玻璃卡片）
   ================================================================ */
.login-overlay {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  background:
    radial-gradient(900px 500px at 20% 10%, rgba(56, 189, 248, 0.1) 0%, rgba(56, 189, 248, 0) 60%),
    radial-gradient(900px 500px at 80% 90%, rgba(99, 102, 241, 0.1) 0%, rgba(99, 102, 241, 0) 60%),
    var(--bg-void);
}
.login-card {
  width: 400px;
  background: var(--bg-glass-strong);
  backdrop-filter: blur(18px) saturate(150%);
  -webkit-backdrop-filter: blur(18px) saturate(150%);
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-spatial), var(--top-spec);
  padding: 30px;
}
.login-header {
  display: flex;
  align-items: center;
  gap: 15px;
  margin-bottom: 30px;
}
.login-body :deep(.el-form-item__label) {
  color: var(--text-muted);
  font-weight: 500;
}
.login-body :deep(.el-input__wrapper) {
  background: var(--bg-input);
  box-shadow: none;
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-sm);
  transition: border-color 0.25s var(--ease-spring), box-shadow 0.25s var(--ease-spring);
}
.login-body :deep(.el-input__wrapper.is-focus) {
  border-color: rgba(56, 189, 248, 0.55);
  box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.12);
}
.login-body :deep(.el-input__inner) {
  color: var(--text-primary);
}
.login-btn {
  width: 100%;
  height: 42px;
  margin-top: 10px;
}

/* 响应式 */
@media (max-width: 768px) {
  .brand-sub, .logout-btn {
    display: none;
  }
  .right-panel {
    display: none;
  }
  .left-sidebar-wrap, .left-sidebar {
    width: 300px;
  }
  .sidebar-toggle-btn {
    left: 318px;
  }
  .left-sidebar-wrap.collapsed {
    transform: translateX(-320px);
  }
}

/* ======================================================================
   v20 · 三维场景同款科技风（深海藏蓝玻璃卡片 + 青色细边 + 扁平无渐变控件）
   对齐 DigitalTwinScene HUD 设计令牌：
     card rgba(7,16,30,.78) / border rgba(56,189,248,.22) / blur(12px) / radius 12px
     txt #e2ecf8 / dim #8aa4bf / accent #38bdf8 / 控件底 rgba(18,40,66,.55)
   ====================================================================== */
.page {
  --bg-void: #040b16;
  --bg-glass: rgba(7, 16, 30, 0.78);
  --bg-glass-strong: rgba(7, 16, 30, 0.9);
  --bg-input: rgba(8, 20, 36, 0.85);
  --border-hairline: rgba(56, 189, 248, 0.22);
  --border-hover: rgba(56, 189, 248, 0.5);
  --border-accent: rgba(56, 189, 248, 0.55);
  --accent-cyan: #38bdf8;
  --accent-blue: #38bdf8;
  --accent-indigo: #38bdf8;
  --text-primary: #e2ecf8;
  --text-secondary: #8aa4bf;
  --text-muted: #5f7d99;
  --top-spec: inset 0 1px 0 rgba(226, 236, 248, 0.05);
  --shadow-spatial: 0 8px 28px rgba(2, 10, 22, 0.32);
  --radius-sm: 7px;
  --radius-md: 10px;
  --radius-lg: 12px;
  background-color: var(--bg-void);
  background-image:
    radial-gradient(1100px 680px at 50% -10%, rgba(56, 189, 248, 0.06) 0%, rgba(56, 189, 248, 0) 62%),
    linear-gradient(180deg, #071426 0%, #050d1a 52%, #030911 100%);
}

/* ---------- 通用面板：与三维场景 HUD 卡片一致 ---------- */
.glass-panel {
  background: var(--bg-glass);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-lg);
  box-shadow: 0 8px 28px rgba(2, 10, 22, 0.28);
}
.glass-panel:hover {
  border-color: rgba(56, 189, 248, 0.32);
}

/* 顶栏用户胶囊 */
.admin-pill,
.logout-btn {
  background: rgba(18, 40, 66, 0.45);
  border: 1px solid rgba(56, 189, 248, 0.2);
}
.admin-pill { color: #c5d8ea; }
.admin-pill:hover {
  background: rgba(56, 189, 248, 0.16);
  border-color: rgba(56, 189, 248, 0.55);
  color: #fff;
}
.logout-btn { color: #f87171; }
.logout-btn:hover {
  background: rgba(244, 63, 94, 0.16);
  border-color: rgba(244, 63, 94, 0.5);
  color: #fecaca;
}

/* 视图切换：沿用三维场景 theme-btn 激活态 */
.view-switcher {
  background: rgba(8, 20, 36, 0.85);
  border: 1px solid rgba(56, 189, 248, 0.22);
}
.switcher-btn { color: #8aa4bf; }
.switcher-btn:hover { color: #fff; }
.switcher-btn.active { color: #fff; font-weight: 600; }
.switcher-indicator {
  background: linear-gradient(90deg, rgba(56, 189, 248, 0.34), rgba(59, 130, 246, 0.38));
  border: 1px solid rgba(56, 189, 248, 0.55);
  box-shadow: none;
}

/* 标题图标：深蓝玻璃瓦片 + 青色桥线稿 */
.brand-logo {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  background: rgba(18, 40, 66, 0.72);
  border: 1px solid rgba(56, 189, 248, 0.45);
  color: #38bdf8;
  box-shadow: 0 0 16px rgba(56, 189, 248, 0.16), inset 0 1px 0 rgba(125, 211, 252, 0.12);
}
.brand-logo svg { width: 22px; height: 22px; }
.brand-logo-lg {
  width: 48px;
  height: 48px;
  border-radius: 12px;
}
.brand-logo-lg svg { width: 30px; height: 30px; }

/* 卡片标题 */
.card-title-group { color: #e2ecf8; font-weight: 600; gap: 6px; }
.card-icon,
.card-icon.gold {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  color: #38bdf8;
  background: rgba(56, 189, 248, 0.12);
  border: 1px solid rgba(56, 189, 248, 0.28);
  box-shadow: none;
}
.card-icon svg { width: 13px; height: 13px; }
.micro-badge,
.micro-badge.gold {
  background: rgba(56, 189, 248, 0.12);
  border: 1px solid rgba(56, 189, 248, 0.38);
  color: #7dd3fc;
  font-family: var(--font-mono);
  font-size: 9.5px;
  font-weight: 600;
  letter-spacing: 0.4px;
  padding: 2px 8px;
  border-radius: 999px;
  white-space: nowrap;
}

/* 输入框 / 搜索框 */
.glass-input {
  background: rgba(8, 20, 36, 0.85);
  border: 1px solid rgba(56, 189, 248, 0.24);
  border-radius: var(--radius-sm);
  color: #e6f2ff;
}
.glass-input:focus {
  border-color: #38bdf8;
  box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.12);
}
.glass-input::placeholder { color: #5f7d99; }
.search-input-icon { color: #6f8eab; }
.field-label { color: #7c98b3; }
.net-stat { color: #8aa4bf; }
.net-stat b { color: #e2ecf8; }

/* 显示开关：扁平深蓝底，激活为青色描边 + 半透明青底（无渐变） */
.toggle-grid { gap: 5px; }
.toggle-cell {
  justify-content: flex-start;
  gap: 7px;
  padding: 7px 9px;
  border-radius: var(--radius-sm);
  background: rgba(18, 40, 66, 0.55);
  border: 1px solid rgba(56, 189, 248, 0.2);
  color: #c5d8ea;
  font-weight: 500;
  transition: border-color 0.15s ease, background 0.15s ease, color 0.15s ease;
}
.toggle-cell:hover {
  border-color: rgba(56, 189, 248, 0.65);
  background: rgba(28, 70, 108, 0.62);
  color: #fff;
}
.toggle-cell .tog-ico { color: #8aa4bf; transition: color 0.15s ease; }
.toggle-cell:hover .tog-ico { color: #7dd3fc; }
.toggle-cell .toggle-label { flex: 1; text-align: left; white-space: nowrap; }
.toggle-cell .chip-led {
  margin-left: auto;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #2b4057;
  box-shadow: none;
  transition: background 0.15s ease, box-shadow 0.15s ease;
}
.toggle-cell.active,
.toggle-cell.bridge-cell.active {
  background: rgba(56, 189, 248, 0.2);
  border-color: #38bdf8;
  color: #ffffff;
  font-weight: 600;
  box-shadow: inset 0 0 0 1px rgba(56, 189, 248, 0.25), 0 0 12px rgba(56, 189, 248, 0.16);
}
.toggle-cell.active .tog-ico { color: #7dd3fc; }
.toggle-cell.active .chip-led {
  background: #38bdf8;
  box-shadow: 0 0 8px #38bdf8;
}
.toggle-cell.bridge-cell {
  border-color: rgba(56, 189, 248, 0.2);
  background: rgba(18, 40, 66, 0.55);
  color: #c5d8ea;
}
.toggle-cell.bridge-cell:hover {
  border-color: rgba(56, 189, 248, 0.65);
  background: rgba(28, 70, 108, 0.62);
  color: #fff;
}
.toggle-cell.bridge-cell .tog-ico { color: #8aa4bf; }
.toggle-cell.bridge-cell.active {
  background: rgba(56, 189, 248, 0.2);
  border-color: #38bdf8;
  color: #ffffff;
  font-weight: 600;
}
.toggle-cell.bridge-cell.active .tog-ico { color: #7dd3fc; }

/* 主按钮：实心青蓝（无渐变，扁平科技感） */
.shimmer-btn {
  background: #38bdf8;
  color: #031524;
  font-weight: 600;
  border: 1px solid rgba(125, 211, 252, 0.9);
  border-radius: var(--radius-sm);
  box-shadow: 0 0 14px rgba(56, 189, 248, 0.2);
  transition: background 0.15s ease, box-shadow 0.15s ease, transform 0.15s ease;
}
.shimmer-btn:hover:not(:disabled) {
  background: #7dd3fc;
  filter: none;
  transform: translateY(-1px);
  box-shadow: 0 0 18px rgba(56, 189, 248, 0.32);
}
.shimmer-btn:disabled {
  opacity: 0.45;
}

/* 次按钮：场景 chip 风格 */
.outline-mini-btn {
  background: rgba(18, 40, 66, 0.55);
  border: 1px solid rgba(56, 189, 248, 0.2);
  color: #c5d8ea;
  border-radius: var(--radius-sm);
  transition: border-color 0.15s ease, background 0.15s ease, color 0.15s ease;
}
.outline-mini-btn:hover:not(:disabled) {
  background: rgba(28, 70, 108, 0.62);
  border-color: rgba(56, 189, 248, 0.65);
  color: #fff;
}

/* 地图模式胶囊 */
.basemap-capsule {
  background: rgba(8, 20, 36, 0.72);
  border: 1px solid rgba(56, 189, 248, 0.2);
  border-radius: var(--radius-sm);
}
.basemap-btn {
  color: #8aa4bf;
  border-radius: 5px;
}
.basemap-btn:hover { color: #e2ecf8; background: rgba(56, 189, 248, 0.1); }
.basemap-btn.active {
  background: rgba(56, 189, 248, 0.24);
  border: 1px solid #38bdf8;
  color: #fff;
  font-weight: 600;
  box-shadow: none;
}

/* 侧栏内部底块 */
.search-results-panel {
  background: rgba(7, 16, 30, 0.92);
  border: 1px solid rgba(56, 189, 248, 0.22);
  box-shadow: 0 12px 32px rgba(2, 10, 22, 0.4);
}
.search-results-header { color: #7c98b3; border-bottom-color: rgba(56, 189, 248, 0.12); }
.bridge-detail-box,
.spread-metrics {
  background: rgba(18, 40, 66, 0.4);
  border: 1px solid rgba(56, 189, 248, 0.18);
  border-radius: var(--radius-sm);
}
.bridge-type-tag {
  background: rgba(56, 189, 248, 0.12);
  border: 1px solid rgba(56, 189, 248, 0.38);
  color: #7dd3fc;
  border-radius: 5px;
}
.bridge-detail-name { color: #f3f9ff; }
.metric-val { color: #e2ecf8; }

/* 地图舞台：贴顶 + 极淡暗角 */
.map-stage.stage-inset { top: 0; }
.map-grid-overlay {
  background: radial-gradient(ellipse at 50% 48%, rgba(56, 189, 248, 0) 60%, rgba(2, 10, 22, 0.28) 100%);
}

/* 图例 / 工具栏胶囊：场景 legend-card 同款 */
.legend-pill,
.tool-capsule {
  background: rgba(7, 16, 30, 0.86);
  border: 1px solid rgba(56, 189, 248, 0.22);
  border-radius: var(--radius-sm);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}
.legend-pill { color: #8aa4bf; }
.icon-btn { color: #8aa4bf; }
.icon-btn:hover { background: rgba(56, 189, 248, 0.16); color: #7dd3fc; }
.watermark { color: #4d6a84; }

/* ======================================================================
   登录页：极简星空 + 流星雨 + 三维场景同款玻璃卡片
   ====================================================================== */
.login-overlay {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background:
    radial-gradient(900px 520px at 76% 8%, rgba(56, 189, 248, 0.12) 0%, rgba(56, 189, 248, 0) 62%),
    radial-gradient(800px 520px at 16% 96%, rgba(37, 99, 235, 0.12) 0%, rgba(37, 99, 235, 0) 60%),
    linear-gradient(180deg, #040b18 0%, #071731 52%, #030811 100%);
}
.login-sky {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  pointer-events: none;
}
.login-meteors {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}
.login-meteors i {
  position: absolute;
  width: 170px;
  height: 1.6px;
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(56, 189, 248, 0) 0%, rgba(125, 211, 252, 0.55) 55%, rgba(255, 255, 255, 0.95) 100%);
  opacity: 0;
  animation: meteorFall 6.4s linear infinite;
}
.login-meteors i:nth-child(1) { left: 66%; top: 4%; width: 190px; animation-duration: 5.6s; animation-delay: 0.4s; }
.login-meteors i:nth-child(2) { left: 88%; top: 14%; width: 140px; animation-duration: 7.2s; animation-delay: 2.6s; }
.login-meteors i:nth-child(3) { left: 48%; top: 0%; width: 160px; animation-duration: 6.6s; animation-delay: 4.4s; }
.login-meteors i:nth-child(4) { left: 96%; top: 32%; width: 120px; animation-duration: 8.2s; animation-delay: 5.8s; }
@keyframes meteorFall {
  0%   { transform: translate(0, 0) rotate(135deg); opacity: 0; }
  6%   { opacity: 0.95; }
  26%  { opacity: 0.85; }
  42%  { transform: translate(-420px, 420px) rotate(135deg); opacity: 0; }
  100% { transform: translate(-420px, 420px) rotate(135deg); opacity: 0; }
}
.login-card {
  position: relative;
  width: 404px;
  max-width: calc(100vw - 32px);
  padding: 30px 28px 20px;
  border-radius: 14px;
  background: rgba(7, 16, 30, 0.78);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border: 1px solid rgba(56, 189, 248, 0.26);
  box-shadow: 0 8px 28px rgba(2, 10, 22, 0.42), inset 0 1px 0 rgba(226, 236, 248, 0.06);
  overflow: hidden;
}
.login-card::before {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(56, 189, 248, 0.6) 30%, rgba(56, 189, 248, 0.6) 70%, transparent);
}
.login-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 22px;
}
.login-header .brand-title {
  font-size: 15.5px;
  font-weight: 600;
  letter-spacing: 0.3px;
  color: #f3f9ff;
}
.brand-sub-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 5px;
}
.brand-sub-row .brand-sub {
  color: #8aa4bf;
  font-size: 11.5px;
  letter-spacing: 0.3px;
}
.title-tag {
  font-family: var(--font-mono);
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.5px;
  padding: 2px 7px;
  border-radius: 999px;
  color: #38bdf8;
  border: 1px solid rgba(56, 189, 248, 0.45);
  background: rgba(56, 189, 248, 0.12);
}
.login-body :deep(.el-form-item__label) {
  color: #8aa4bf;
  font-size: 12px;
  font-weight: 500;
}
.login-body :deep(.el-input__wrapper) {
  background: rgba(8, 20, 36, 0.85);
  border: 1px solid rgba(56, 189, 248, 0.24);
  border-radius: var(--radius-sm);
  box-shadow: none;
  padding: 2px 12px;
  min-height: 38px;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.login-body :deep(.el-input__wrapper:hover) {
  border-color: rgba(56, 189, 248, 0.55);
}
.login-body :deep(.el-input__wrapper.is-focus) {
  border-color: #38bdf8;
  box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.14);
}
.login-body :deep(.el-input__inner) {
  color: #e6f2ff;
  font-size: 13px;
}
.login-body :deep(.el-input__inner::placeholder) {
  color: #5f7d99;
}
.login-body :deep(.el-input__prefix) {
  color: #6f8eab;
}
.login-btn {
  width: 100%;
  height: 42px;
  margin-top: 6px;
  border-radius: var(--radius-sm);
  font-size: 13.5px;
  font-weight: 600;
  letter-spacing: 0.5px;
  box-shadow: 0 0 18px rgba(56, 189, 248, 0.22);
}
.login-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 18px;
  padding-top: 13px;
  border-top: 1px solid rgba(56, 189, 248, 0.14);
  font-size: 10.5px;
  color: #7c98b3;
  letter-spacing: 0.3px;
}
.foot-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.foot-led {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #38bdf8;
  box-shadow: 0 0 8px rgba(56, 189, 248, 0.9);
  display: inline-block;
  animation: pulse-led 2.4s infinite;
}
.foot-code {
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.8px;
  color: #55738f;
}
@keyframes pulse-led {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
}
</style>

<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap');

/* =========================================================
   全局字体 + Element Plus 主题（空间曜石）
   ========================================================= */
:root {
  --el-color-primary: #38bdf8;
  --el-color-primary-light-3: #7dd3fc;
  --el-color-primary-light-5: #93c5fd;
  --el-color-primary-light-7: #bfdbfe;
  --el-color-primary-light-8: #dbeafe;
  --el-color-primary-light-9: #eff6ff;
  --el-color-primary-dark-2: #0ea5e9;
}
html, body, #app {
  font-family: "Inter", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", "Segoe UI", system-ui, -apple-system, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}
.mono, code, .el-input-number input {
  font-family: "JetBrains Mono", ui-monospace, "SF Mono", "Consolas", "Courier New", monospace;
}

/* 极细中性滚动条 */
::-webkit-scrollbar {
  width: 3px;
  height: 3px;
}
::-webkit-scrollbar-track {
  background: transparent;
}
::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.14);
  border-radius: 3px;
}
::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.26);
}

/* =========================================================
   下拉弹出面板：深色玻璃
   ========================================================= */
.bridge-picker-popper.el-select-dropdown,
.el-select__popper.el-popper {
  background: rgba(11, 16, 26, 0.92) !important;
  backdrop-filter: blur(24px) saturate(160%);
  border: 1px solid rgba(255, 255, 255, 0.08) !important;
  border-radius: 12px !important;
  box-shadow: 0 22px 54px rgba(0, 0, 0, 0.68), inset 0 1px 0 rgba(255, 255, 255, 0.13) !important;
  overflow: hidden;
}
.bridge-picker-popper .el-select-dropdown__item,
.el-select-dropdown__item {
  color: #f8fafc !important;
  font-size: 12px;
  height: 38px;
  line-height: 38px;
  transition: background 0.15s ease, color 0.15s ease;
}
.bridge-picker-popper .el-select-dropdown__item.is-hovering,
.el-select-dropdown__item.is-hovering,
.el-select-dropdown__item:hover {
  background: rgba(56, 189, 248, 0.12) !important;
  color: #7dd3fc !important;
}
.bridge-picker-popper .el-select-dropdown__item.is-selected,
.el-select-dropdown__item.is-selected {
  color: #38bdf8 !important;
  background: rgba(56, 189, 248, 0.1) !important;
  font-weight: 700;
}
.bridge-picker-popper .el-popper__arrow::before,
.el-popper__arrow::before {
  background: rgba(11, 16, 26, 0.92) !important;
  border-color: rgba(255, 255, 255, 0.1) !important;
}
.bridge-picker-popper .el-scrollbar__bar.is-vertical .el-scrollbar__thumb {
  background: rgba(255, 255, 255, 0.18);
  border-radius: 3px;
}
.bridge-picker-popper .bridge-option .b-code { color: #38bdf8; font-family: "JetBrains Mono", ui-monospace, monospace; }
.bridge-picker-popper .bridge-option .b-name { color: #f8fafc; }
.bridge-picker-popper .bridge-option .b-dist { color: #94a3b8; }

/* =========================================================
   全局轻提示 / 通知：与左右面板一致的暗色玻璃 HUD
   ========================================================= */
.el-message {
  min-width: 240px;
  padding: 10px 16px;
  background: rgba(10, 18, 34, 0.86) !important;
  backdrop-filter: blur(18px) saturate(160%);
  -webkit-backdrop-filter: blur(18px) saturate(160%);
  border: 1px solid rgba(56, 189, 248, 0.18) !important;
  border-radius: 10px !important;
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.06) !important;
}
.el-message .el-message__content {
  color: #e2e8f0 !important;
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.2px;
}
.el-message .el-message__icon {
  font-size: 14px;
}
.el-message--success { border-color: rgba(52, 211, 153, 0.28) !important; }
.el-message--success .el-message__icon,
.el-message--success .el-message__content { color: #6ee7b7 !important; }
.el-message--warning { border-color: rgba(251, 191, 36, 0.28) !important; }
.el-message--warning .el-message__icon,
.el-message--warning .el-message__content { color: #fcd34d !important; }
.el-message--error { border-color: rgba(251, 113, 133, 0.28) !important; }
.el-message--error .el-message__icon,
.el-message--error .el-message__content { color: #fda4af !important; }
.el-message--info { border-color: rgba(56, 189, 248, 0.28) !important; }
.el-message--info .el-message__icon,
.el-message--info .el-message__content { color: #7dd3fc !important; }
.el-message .el-message__closeBtn { color: rgba(226, 232, 240, 0.55); }
.el-message .el-message__closeBtn:hover { color: #f8fafc; }

.el-notification {
  width: 360px;
  padding: 14px 16px;
  background: rgba(10, 18, 34, 0.86) !important;
  backdrop-filter: blur(18px) saturate(160%);
  -webkit-backdrop-filter: blur(18px) saturate(160%);
  border: 1px solid rgba(56, 189, 248, 0.18) !important;
  border-radius: 12px !important;
  box-shadow: 0 22px 54px rgba(0, 0, 0, 0.66), inset 0 1px 0 rgba(255, 255, 255, 0.06) !important;
}
.el-notification .el-notification__title {
  color: #f8fafc !important;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.3px;
}
.el-notification .el-notification__content {
  color: #94a3b8 !important;
  font-size: 12px;
  line-height: 1.7;
  margin-top: 6px;
  text-align: left;
}
.el-notification .el-notification__icon {
  font-size: 17px;
}
.el-notification--success { border-color: rgba(52, 211, 153, 0.28) !important; }
.el-notification--success .el-notification__icon { color: #34d399; }
.el-notification--warning { border-color: rgba(251, 191, 36, 0.28) !important; }
.el-notification--warning .el-notification__icon { color: #fbbf24; }
.el-notification--error { border-color: rgba(251, 113, 133, 0.28) !important; }
.el-notification--error .el-notification__icon { color: #fb7185; }
.el-notification--info .el-notification__icon { color: #38bdf8; }
.el-notification .el-notification__closeBtn {
  color: rgba(226, 232, 240, 0.5);
  font-size: 13px;
}
.el-notification .el-notification__closeBtn:hover { color: #f8fafc; }
</style>
