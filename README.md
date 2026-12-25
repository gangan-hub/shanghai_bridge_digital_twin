# 上海市桥隧群数字孪生平台

![三维宇宙·地月系](./docs/images/cosmos-moon.jpg)

> 滚轮从城市一路缩小：地面光影 → 平流层 → 宇宙视角地月系（太阳发光照射地球、月球绕地、地球绕日，实时真实比例三维球体）→ 内太阳系 → 太阳系 → 银河系。

面向上海市约 332 座桥隧的数字孪生管理平台：Cesium 三维地图 + 路网拓扑连线 + GNN 交通流量推演 + 桥隧拥堵蔓延模型，支持 Excel 台账数据一键入库与同步。

## 三维场景效果（v11）

| 暗蓝科技风 · 纯色底图（无网格，闭合高程地面） | 暖白风格 · 同一机位 |
|---|---|
| ![科技全景](./docs/images/v11-tech-bird.jpg) | ![暖白全景](./docs/images/v11-light-bird.jpg) |
| **数据库节点标注（332 个桥隧节点：#序号 + 名称）** | **节点定位高亮 · #1 仙霞西路跨线桥（梁桥独立模型叠层）** |
| ![节点标注](./docs/images/v11-nodes-labels.jpg) | ![梁桥节点](./docs/images/v11-node-beam.jpg) |
| **节点定位高亮 · #247 南浦大桥（跨江大桥整体模型）** | **节点定位高亮 · #182 昌平路桥（拱桥独立模型）** |
| ![南浦大桥](./docs/images/v11-node-nanpu.jpg) | ![拱桥节点](./docs/images/v11-node-arch.jpg) |
| **隧道透视 · 龙耀路隧道过江下弯（关闭地面/植被/路灯，仅隧道层）** | **隧道透视 · 延安东路隧道盾构管体高亮** |
| ![龙耀路隧道](./docs/images/v11-tunnel-xray.jpg) | ![延安东路隧道](./docs/images/v11-tunnel-yandong.jpg) |
| **闭合高程地面 · 西侧市界侧壁封边** | **闭合高程地面 · 黄浦江两岸河床 / 岸坡 / 底板** |
| ![地面封边](./docs/images/v11-ground-wall.jpg) | ![河床闭合](./docs/images/v11-ground-river.jpg) |
| **油菜花花带 · 沿路侧成带种植** | **樱花行道树 · 替换 28% 行道树** |
| ![油菜花](./docs/images/v11-rapeseed.jpg) | ![樱花](./docs/images/v11-sakura.jpg) |
| **夜间 · 陆家嘴（纯色底图 ×0.16 + 窗灯 / 路灯光锥 + 节点标注）** | **夜间 · 暗蓝科技风全景** |
| ![夜景](./docs/images/v11-night.jpg) | ![夜景全景](./docs/images/v11-night-bird.jpg) |

- **隧道真实断面重建（非贴图）**：按 285 条隧道真实走向与断面类型（盾构圆环 / 箱涵）逐条扫掠成三维管体 + 洞门（`scripts/tunnellib.py`），管顶埋深 `Z_GROUND=2.08 → BED_Z=-1.6`，**过江段按河床标高再下弯**（最深管底 ≈ −17 m，地面底板 −18.6 m），地面道路 / 高程地面完整覆盖隧道，不高于陆地；隧道材质 `tn_*` 归入「隧道」图层（层 3），图例开关可整体显隐。
- **数据库节点桥隧独立成模 / 定位 / 高亮**：以搜索框数据库 `bridge_twin.bridges` 332 行（290 桥 + 42 隧道）为准，每个节点在 `tiles/scene_nodes.json` 标注 `idx / 名称 / 类型 / 区 / 所在道路 / 经纬度 / 模型文件 / 隧道断面参数`；桥梁按桥型（梁 / 拱 / 桁架 / 斜拉 / 立交）沿路网 3D 剖面单独浇筑，输出 **290 个独立 GLB**（`tiles/nodes/bridges_db/nb_*.glb` 285 座 + `br_*.glb` 5 座跨江大桥），再合成 `tiles/nodes_bridges.glb`（521,504 三角形 / 28.9 MB）；隧道每条 run 导出 `tiles/nodes/tunnels_db/tn_*.glb`（35 个）。搜索数据库条目或点击地图节点即 **定位并高亮**（独立模型叠层 + 橙色描边），右栏显示信息卡；「桥隧节点 · 序号 / 名称」开关可一键显隐全部标注与序号；隧道节点提供「隧道透视」（隐藏地面 / 植被 / 路灯，仅显示隧道层）与「恢复全部图层」。
- **纯色底图（默认，无网格）**：`SolidTileProvider` 只绘制纯色底 + 柔光晕，提供「暗海蓝（默认）」「暖白」两套 + 卫星影像第三选项；`NIGHT_FS` 按地面 `COLOR_0.g` 的地类编码（陆地 / 绿地 / 农田 / 水面 / 河床 / 海 / 岸坡 / 山体 / 侧壁 / 底板 10 类）重着色为两套日 / 夜审美配色，删除了旧版 500 m / 100 m 程序化网格。
- **闭合高程地面（OSM 上海边界裁剪）**：`scripts/build_ground.py` 以 OSM relation 913067（上海市界）切割 DEM 网格，删除边界外多余部分，边界一圈挤出 **侧壁**（4,128 三角形）+ 封底 **底板**（2,062 三角形，z = −18.6 m），河床 / 岸坡 / 江底同样闭合，形成完整立体层；`ground.glb` **142,210 三角形 / 5.5 MB**，`ground.json` 记录边界、底面与 10 种地类材质；陆地标高 `1.72–2.00 m`（DEM 归一化），道路 `2.08 m`，缝隙 ≤ 0.36 m，建筑 / 桥梁等全部模型以高程地面为 0 标高落位（不再悬空）。
- **樱花与油菜花绿化带**：新增 2 个花种（共 10 物种，39,774 株）—— 樱花 1,241 株替换 28% 行道树，油菜花 5,600 株按 **14–40 点连续成带**（约 34–96 m / 段）种在路侧绿化带；512² 程序化 RGBA 精灵（`tiles/veg/tex/{sakura,rapeseed}_sprite_*.png`）+ 十字面片套件；`tiles/veg` 41 个瓦片 **5.1 MB / 556,836 三角形**。
- **图例 / 图层开关全量校验**：图例 14 项（含「桥梁 · 跨江 / 节点桥」「隧道 · 盾构 / 地道」「高程地面」「桥隧节点」）在 Playwright 回归中逐项点击验证全部 `toggled`，控制台 `LOGS 0`；验证脚本 `v11shots2.js`、日志 `v11shots2.log`、23 张截图见 `_verify/v11/`（数据仓）。

## 三维场景效果（v10）

| 暗蓝科技风 · 陆家嘴滨江绿地（花草树木 LOD） | 白色风格 · 同一机位 |
|---|---|
| ![科技风](./docs/images/v10-tech-park.jpg) | ![白色风](./docs/images/v10-light-park.jpg) |
| **夜间 · 路灯光锥 LOD + 窗灯 + 树影** | **白色风格夜景 · 地表夜间压暗** |
| ![夜景](./docs/images/v10-night-lamps.jpg) | ![白夜](./docs/images/v10-light-night.jpg) |
| **隧道过江下弯 · 关闭「水系 / 驳岸」图层（可见河床上下的过江管体）** | **多岔路口融合补片（带沥青贴图，与路面自然过渡）** |
| ![隧道](./docs/images/v10-tunnel-section.jpg) | ![路口](./docs/images/v10-junction.jpg) |
| **暗蓝科技风 · 城市全景（默认底图）** | **白色风格 · 城市全景** |
| ![科技全景](./docs/images/v10-tech-bird.jpg) | ![白色全景](./docs/images/v10-light-bird.jpg) |

- **纯色瓦片底图（默认，离线可用）**：自建 `SolidTileProvider`（`requestImage()` 同步 canvas 绘制 256² 瓦片）提供「暗蓝科技风 / 白色风格」两套底图 + 保留「卫星影像」第三选项，默认科技风；不再请求任何外网瓦片（此前 Esri/OSM 影像被墙导致白屏 / `ERR_CONNECTION_RESET`）。科技风 = 深海军蓝底 `#07182c` + 径向蓝光 + 细分网格 + 主网格十字定位点 + 四角刻度；白色风格 = 纸面白 `#f2f4f8` + 冷灰蓝细网格。切换走 `setBasemapStyle()`（先建新 `ImageryLayer` 再删旧，不闪白），日夜调色见 `SOLID_LOOK`（白色夜景压暗到 0.21）。
- **地表风格统一着色**：`NIGHT_FS` 新增 `u_mapstyle`（0 白 / 1 科技 / 2 影像），对地面层 `ground.glb` 与 5 类用地斑块（`COLOR_0.a = 1.0`）按底图风格重着色：科技 = 深海军蓝底 + teal 绿地 + 500 m / 100 m 程序化发光青蓝网格（`fwidth` 抗锯齿，夜间 ×0.55）；白色 = 纸面白 + 浅灰蓝网格，夜间 ×0.070；影像 = 保持真实色。底图和地表颜色始终是一套。
- **花草树木 LOD（`tiles/veg/`，3D Tiles REPLACE，默认开启）**：34,334 株 8 个物种（海岛树 13,155 / 冷杉 10,703 / 灌木 3,673 / 花卉 3,567 / 草与蕨 3,236），全部来自 Poly Haven CC0 现成模型；模型在 Blender 里用 Cycles 正交渲染成 RGBA 精灵图（`models/vegetation/sprites/`），再做成十字面片植被套件（hi 3 片 6 三角形 / mid·lo 2 片 4 三角形、法线朝上、alphaMask）。瓦片按 `EXT_mesh_gpu_instancing` 每个物种只存一份网格 + 每株 40 字节实例缓冲（T/R/S），L1 4 / L2 4 / L3 33 共 41 个瓦片只有 **4.4 MB**、约 **48 万三角形**（首版用顶点聚类减面的网格树即使实例化也有 1444 万三角形 / 7 MB，而且 100 万面的扫描树聚成几百面后会塌成枯枝，所以改成渲染精灵 + 十字面片）。
- **路灯 LOD（`tiles/lamps/`，默认夜间开启）**：16,128 盏（道路 15,346 + 桥梁 782）光锥独立成 3D Tiles（L1 8 三角形 / L2 24 三角形），L1 8 + L2 19 瓦片共 16 MB；替代旧的一次性 `lamp_cones.glb`，白天自动隐藏、夜间开启，随「LOD 策略」一起细化。
- **GIS 高程地面层（`tiles/ground.glb`）**：真实 DEM 归一化到 1.05–2.00 m 起伏 + 按 OSM 用地着色（建成 / 绿地 / 农田）+ 河床下切到 −1.6 m + 岸坡过渡。标高关系严格满足 **河床 −1.6 < 水面 0.35 < 陆地 1.05–2.0 < 地面层 2.08 = 地面道路 2.08 < 高架（+7.5 m/层，最高 +30 m）< 桥面**（杨浦 52.35 / 南浦 50 / 卢浦 46 / 徐浦 50 / 闵浦 54 m）；隧道管轴 −8.5 m 低于地面，过江段再下弯 6.5 m（约 −15 m），地表走向标记在入水处潜入水面以下。
- **道路补全与真实模型**：补建 OSM 中此前被丢弃的 13,404 条次要道路（residential / unclassified / service / living_street / pedestrian / track / road），道路总数 **83,312 条**，全部为带路宽、标线贴图的三维带状网格（不是底图贴图）；28,221 个路口生成同色融合补片（`road_junction`）自然过渡；高架 / 桥梁按 OSM `layer` 每层抬升 7.5 m 上下错开；369 条隧道为真实下穿管体 + 明挖引道 + 洞门。
- **分层模型 / 模型库 / 资产库**：全部模型按 9 个图层导出为自包含 GLB（`models/layers/*.glb`，共 4.6M 三角形 / 354 MB，贴图内嵌、可直接迁移），工程数据仓库里同时建立 **模型库 `models/`**（Blender 原始工程 `blend/`、植物原始 `source/`、植被套件 `vegetation/`、地标 / 行星 / 车辆 + `catalog.json`）与 **资产库 `assets/`**（道路 / 立面 / 地标 / 植被 / 天空贴图、Poly Haven 原始素材、特效生成脚本），每次 Blender 重做模型都先存回对应目录再重跑导出脚本替换。
- **图层开关修复**：`NIGHT_FS` 的 `u_layers` 位掩码 discard 现在覆盖旧编码模型（`cls < 0.90` 的道路 / 桥梁 / 隧道 / 水系 / 高架 / 建筑），仅排除路灯光锥（`cls ≈ 0.90`），12 个图例开关全部生效。

## 三维场景效果（v9）

| 地月系 · 真三维宇宙 | 地月轨道 · 月球绕地 |
|---|---|
| ![地月系](./docs/images/cosmos-moon.jpg) | ![地月轨道](./docs/images/moon-orbit.jpg) |
| **日落过渡 · 太阳落向地平线** | **夜间 · 真实月面与冷色月晕** |
| ![日落](./docs/images/sunset.jpg) | ![月夜](./docs/images/night-moon.jpg) |
| **银河系尺度 · 太阳系绕银心** | **白天 · 实时阴影与调色** |
| ![银河系](./docs/images/galaxy.jpg) | ![白天](./docs/images/daylight.jpg) |

![平台界面](./界面.png)

- **三维宇宙（Three.js）**：1 单位 = 1000 km 日心黄道系，太阳/地球/月球/八大行星/土星环/银河系点云全部为真实比例三维球体与真实贴图（Solar System Scope CC BY 4.0），自研 GLSL 着色器实现太阳米粒组织与光晕、地球昼夜/云层/海洋高光/晨昏线、行星岩石表面；开普勒轨道让地球绕日、月球绕地（含 5.145° 轨道倾角与潮汐锁定），时间按真实速率推进。
- **地面天空**：2048² 六面程序化银河天空盒（银河带/银心/尘埃带/HII 星云/反射星云/M31/昴星团/色温星点/十字星芒），替代原来的低清贴图；太阳、月亮为 Cesium 内真实贴图 3D 球体（unlit），带地平线霞光过渡。
- **地面光影**：4096 阴影贴图 + 软阴影 + 环境光照 + 电影级调色后处理（对比/饱和/暗角/冷暗部暖高光），日照速度 0.07 小时/秒 可调（0.015–0.6），含日出/日落/黄金时刻过渡。

## 技术架构

- **前端**：Vue 3 + Vite + Pinia + CesiumJS + Element Plus + ECharts
- **后端**：Node.js (Express) + JWT 鉴权
- **数据库**：PostgreSQL (+ PostGIS 可选)
- **算法推演**：Python + PyTorch（V-STGRN 时空图网络）
- **部署**：Nginx + PM2 + 单机 PostgreSQL

## 目录结构

```
├── frontend/        # 三维展示与管理界面 (Vue 3 + Cesium)；public/tiles/ 为三维瓦片与模型产物
├── backend/         # REST API 与鉴权
├── sql/             # 数据库初始化脚本（含 PostGIS 降级方案）
├── ai_models_flow/  # V-STGRN 流量预测训练/推理
├── ai_models_jam/   # 桥隧拥堵蔓延模型
└── requirements.txt # Python 依赖清单
```

> **模型库与资产库**：配套的数据 / 建模工程仓库 `shanghai-digital-twin`（与 `tiles/`、`data/`、`scripts/` 同级）中新增
> `models/`（模型库：`layers/` 9 层独立模型、`blend/` Blender 总装工程、`source/` 植物原始模型、`vegetation/` 植被套件与精灵图、
> `landmarks/`、`planets/`、`vehicles/`、`catalog.json`）与 `assets/`（资产库：`textures/` 道路 / 立面 / 地标 / 植被 / 天空贴图、
> `raw/polyhaven/` 原始素材、`catalog.json`），两个目录各有一份 README 说明目录结构与「改模型 → 重跑脚本 → 替换」的更新流程。
> 建模脚本：`build_tiles.py`（城市瓦片）、`build_veg_lod.py`（植被 LOD）、`build_lamp_lod.py`（路灯 LOD）、`build_ground.py`（GIS 高程地面）、
> `export_layers.py`（分层导出）、`render_plant_sprites.py` + `build_sprite_kits.py`（植被精灵图与面片套件）、`build_library_index.py`（刷新模型库 / 资产库索引）。

---

# 环境安装指南（新机部署必读）

## 一、必备软件

| 软件 | 版本要求 | 下载地址 | 用途 |
|---|---|---|---|
| **Node.js** | ≥ 18 | https://nodejs.org/ | 前后端运行环境 |
| **Python** | 3.10 ~ 3.12 | https://www.python.org/downloads/ | 算法推演、数据导入 |
| **PostgreSQL** | ≥ 14 | https://www.postgresql.org/download/ | 业务数据库 |
| **Git** | 任意 | https://git-scm.com/ | 拉取代码 |

> Windows 安装 Python 时务必勾选 **"Add Python to PATH"**。
> PostgreSQL 安装时记住自己设置的密码，后面要填到 `.env` 里。PostGIS 为可选项，未安装也能跑通（初始化脚本会自动降级执行 `schema_nopostgis.sql`，之后补装 PostGIS 不影响继续开发）。

## 二、获取项目

```bash
git clone https://github.com/gangan-hub/shanghai_bridge_twin.git
cd shanghai_bridge_twin
```

> 国内网络访问 GitHub 缓慢时，可开启代理后执行：
> `git config --global http.proxy http://127.0.0.1:<代理端口>`

## 三、初始化数据库

1. 打开 pgAdmin 或 psql，创建数据库 `bridge_twin`（或使用下面的一键脚本自动创建）
2. 复制后端环境变量文件并按实际修改：

```bash
cd backend
copy .env.example .env    # Linux/Mac 使用 cp
```

编辑 `.env`：

```ini
PORT=3001                              # 需与前端 Vite 代理目标一致（见下文）
JWT_SECRET=replace_with_strong_secret  # 改成随机字符串
DB_HOST=127.0.0.1
DB_PORT=5432
DB_NAME=bridge_twin
DB_USER=postgres
DB_PASSWORD=你的postgres密码

# 坐标系来源（可选）： bd09（默认）/ gcj02 / wgs84
COORD_SOURCE=bd09
```

3. 一键建库 + 导入表结构：

```bash
cd backend
npm install
npm run db:init
```

### 坐标系说明（定位偏移纠正）

Cesium 定位使用 **WGS84（经纬度）**。如果你的桥梁坐标来自：
- 高德/腾讯：通常为 `GCJ-02`
- 百度：通常为 `BD-09`

在 `backend/.env` 配置（**默认 `BD-09`**）：

- `COORD_SOURCE=bd09`（默认，数据为百度 BD-09 时用，先转 GCJ-02 再转 WGS84）
-  `COORD_SOURCE=gcj02`（接口会把 GCJ-02 转为 WGS84）
- `COORD_SOURCE=wgs84`（数据已是 GPS/WGS84 时用，不做转换）

后端接口返回时会自动转换为 WGS84，用于 Cesium 定位；若记录中存在人工校准的 `wgs_lon` / `wgs_lat`，则优先使用校准值。

Excel 台账原始坐标为百度 BD-09，「同步」导入脚本会自动执行 BD-09 → GCJ-02 → WGS84 转换后入库，无需手动处理。

## 四、启动后端

```bash
cd backend
npm install
npm run dev          # 按 .env 的 PORT 监听（默认配置为 http://localhost:3001）
```

验证：浏览器打开 `http://localhost:3001/health`，看到 `bridgeCount` 大于 0 即正常。

### 启动时自动迁移

后端启动时会自动执行：

- 为 `bridges` 表补齐 `wgs_lon` / `wgs_lat`（若旧库未跑过迁移）
- 若 `bridges` 为空，自动补种 3 条示例桥梁（南浦/杨浦/卢浦）

若出现「桥梁列表 No Data」：

1. 打开 `/health` 查看 `bridgeCount` 与 `dbError`，定位连接或表结构问题
2. 执行修复脚本补种：`npm run db:repair`
3. 前端 token 过期返回 401 时重新登录即可

## 五、安装 Python 环境（算法推演用）

在项目根目录执行：

```bash
# 1. 创建虚拟环境（Windows）
python -m venv venv
venv\Scripts\activate

# Linux / Mac:
# python3 -m venv venv && source venv/bin/activate

# 2. 安装全部 Python 依赖
pip install -r requirements.txt
```

> **PyTorch 显卡加速（可选）**：requirements.txt 安装的是 CPU 版 torch，可直接运行。
> 有 NVIDIA 显卡建议访问 https://pytorch.org 按提示安装 CUDA 版，推演速度更快。

### HTTP 请求环境自检

项目内置了统一的 requests 封装（自动代理/超时/重试），可单独自检网络：

```bash
python ai_models_flow/http_client.py
```

需要代理时通过环境变量指定：

```bash
set TWIN_HTTP_PROXY=http://127.0.0.1:65532     # Windows
export TWIN_HTTP_PROXY=http://127.0.0.1:65532  # Linux/Mac
```

## 六、启动前端

```bash
cd frontend
npm install
npm run dev           # 启动后访问 http://localhost:5173
```

前端开发服务器已配置代理：`/api` 与 `/models` 均转发到 `http://localhost:3001`，请保证后端端口一致。

## 七、算法推演说明

- **流量预测训练**：`python ai_models_flow/main.py`（结果写入 `ai_models_flow/results/`）
- **GNN 推演**：无需单独启动服务，在前端「算法推演」面板操作即可，后端自动调用推理脚本
- **拥堵蔓延模型**：同样由后端接口自动运行 `ai_models_jam/spread_core_shanghai.py`，无需手动启动

## 八、快速启动清单（TL;DR）

```bash
# 终端 1 —— 数据库初始化 + 后端
cd backend
copy .env.example .env      # 修改 DB_PASSWORD 等
npm install
npm run db:init
npm run dev

# 终端 2 —— 前端
cd frontend
npm install
npm run dev

# （可选）终端 3 —— Python 环境
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python ai_models_flow/http_client.py   # 自检网络
```

---

## 默认账号

| 角色 | 账号 | 密码 |
|---|---|---|
| 管理员 | admin | admin123 |
| 游客 | visitor | visitor123 |

## 后端核心接口

- `POST /api/auth/login`：JWT 登录（admin / visitor）
- `GET /api/bridges`：桥梁分页与筛选
- `GET /api/bridges/:id`：单桥详情
- `POST /api/bridges/spatial/search`：空间范围查询（BBox）
- `GET /api/bridges/reload_from_xlsx`：从 Excel 台账全量同步数据库（含 BD-09→WGS84 坐标转换、孤儿数据清理）
- `GET /api/models/:bridgeCode/tileset`：模型地址
- `GET /api/gnn/topology`：路网拓扑连线（link_matrix CSV 解析）
- `POST /api/gnn/inference_real`：GNN 流量推演
- `POST /api/python/start-shanghai`：拥堵蔓延推演

## 常见问题（FAQ）

**Q: pip install 很慢？**
使用国内镜像：`pip install -r requirements.txt -i https://pypi.tuna.tsinghua.edu.cn/simple`

**Q: npm install 很慢？**
使用国内镜像：`npm config set registry https://registry.npmmirror.com`

**Q: git push 连不上 GitHub？**
配置代理：`git config --global http.proxy http://127.0.0.1:<代理端口>`（端口以本机代理软件为准）

## 后续扩展

- 实时监测：增加 WebSocket + TimescaleDB
- 告警中心：规则引擎 + 通知策略
- 视频融合：摄像头流接入与联动
