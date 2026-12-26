# 上海市桥隧群数字孪生平台

![三维宇宙·地月系](./docs/images/cosmos-moon.jpg)

> 滚轮从城市一路缩小：地面光影 → 平流层 → 宇宙视角地月系（太阳发光照射地球、月球绕地、地球绕日，实时真实比例三维球体）→ 内太阳系 → 太阳系 → 银河系。

面向上海市约 332 座桥隧的数字孪生管理平台：Cesium 三维地图 + 路网拓扑连线 + GNN 交通流量推演 + 桥隧拥堵蔓延模型，支持 Excel 台账数据一键入库与同步。

## 三维场景效果（v15）

| 外白渡桥斜视 · 不等高曲弦钢桁架 + 木铺装人行道 + 栏杆 / 灯柱 | 桥面车道 · 11.2 m 三车道标线、4% 纵坡、两侧人行道 |
|---|---|
| ![外白渡桥斜视](./docs/images/v15-waibaidu-oblique.jpg) | ![桥面车道](./docs/images/v15-waibaidu-deck.jpg) |
| **南端引道 · 桥面 5.2 m 沿 4% 坡降至桥台 3.11 m，27 m 引道坡接到地面 2.08 m，车行道 11.2 → 6.5 m 渐变** | **轴测俯视 · 两跨 2 × 52.18 m、主桁中心距 12.192 m、11 节间 × 4.744 m、跨中桁高 9.144 m** |
| ![南端引道](./docs/images/v15-waibaidu-ramp.jpg) | ![轴测俯视](./docs/images/v15-waibaidu-axis.jpg) |
| **俯视平面 · 桁架 + 两侧 3.6 m 木铺装人行道 + 中央空心薄板墩** | **河中央混凝土空心薄板墩 · 圆头墩身 + 墩帽托住跨中节点** |
| ![俯视平面](./docs/images/v15-waibaidu-plan.jpg) | ![中心桥墩](./docs/images/v15-waibaidu-pier.jpg) |
| **苏州河 / 黄浦江交汇处俯视 · 水面连续，原先横切江面的直线驳岸已消失** | **建筑底标高 · 红砖楼底面落在所在高程板块顶（1.72–2.05 m 逐块取值）** |
| ![水系俯视](./docs/images/v15-water-top.jpg) | ![建筑底贴板块](./docs/images/v15-building-base.jpg) |
| **顶视 95 m · 三车道 + 两侧木铺装人行道 + 上平联 X 撑，车辆在标线车道内行驶** | **夜景 · 16 根桥灯柱（每跨节点 4 处 × 两侧）暖光 + 光锥** |
| ![顶视](./docs/images/v15-waibaidu-top.jpg) | ![夜景](./docs/images/v15-night.jpg) |

- **外白渡桥按真实资料重做**（`scripts/bridges.py` `_build_truss` / `deck_profile`、`scripts/build_model.py`）：全长 104.24 m → **两等跨 52.18 m × 2**，下承式简支铆接**不等高曲弦钢桁架**（端柱 4.4 m → 跨中 9.144 m 按 `sin(πt)` 起伏）；**主桁中心距 12.192 m**、**每跨 11 节间 × 4.744 m**；车行道 **11.2 m 三车道**（新贴图 `road_waibaidu.png`：两道白色虚线 + 两侧实线），两侧 **3.6 m 木铺装人行道**（`waibaidu_wood.png`，位于主桁外侧托架上，总宽 18.4 m），人行道外侧 1.06 m 栏杆（每 2.37 m 立柱 + 上下扶手）；两跨共 **16 根装饰灯柱**（节点 1/4/7/10 × 两侧 × 两跨，写入 `lamps.json` / `lamp_cones.glb`）。原 v14 的圆拱桁架、18 m 整宽车道、桥头两个大白方块桥台全部删除。
- **连接处坡度过渡 + 宽度渐变**：桥面跨中 5.20 m，沿 **4% 纵坡**降至桥台 3.11 m，两端各 **27 m 引道坡**用 smoothstep 降到地面 2.08 m（与中山东一路 / 大名路同高）；引道为带 0.75 m 厚板 + 两侧混凝土防撞护栏（0.80 m 渐降到 0.22 m）+ 挡土墙（埋至 0.55 m）的实体坡道；**车行道宽度在引道后 35% 起由 11.2 m 渐变到衔接道路名义宽度 6.5 m**（南 中山东一路 tertiary、北 大名路 tertiary）。`build_model.py` 新增 `extend_chain_ground()`：从原 108.3 m 桥链沿相连地面道路两端各外延 46 m（共 4 条 way）→ 桥链 **200.3 m**、`s0 = 101.0 m`、`corridor_half = 103 m`、`end_z = [2.08, 2.08]`、`end_w = [6.5, 6.5]`；`scene_bridges.json` 的 `path` 按真实坡面输出 31 个采样点（2.08 → 5.20 → 2.08），桥上车辆沿坡行驶。
- **桥墩 / 桥台合理**：河中央 **1 座混凝土空心薄板墩**（沿水流方向 2.5 m 厚的圆头墩身，顶 −2.9 m 至墩帽底，墩帽 3.1 m × 19.4 m 托住两跨跨中端节点）；两岸桥台为 `1.35 m × 引道宽` 的混凝土实体，顶随桥台标高（3.11 m），人行道端柱墩支托木铺装端头。
- **横切江面的直线去除（根因 + 修复）**：该线来自 `root.glb` 的 `citylib.add_quays(root_geo, m)` —— 按 `model.json["water"][i]["ring"]`（v12 版逐 relation 外环）沿每条 relation 边画石墙，多 relation 河段在江面上留下直边。v15 在 `citylib` 新增 `load_water_v14()` / `add_water_union()` / `add_quays_union()`：`build_tiles.py` 的 root 改用 v14 合并水体（`W` 331.4 km² 河湖 + `sea` 8,781.7 km² 海域）画**整片水面**、**root 不再画任何驳岸**（岸墙由 `ground.glb` 的 `g_bank` 沿并集边界表现）；隧道过江下弯的 `water_prep` 同样改用 `W ∪ sea`；分层导出 `export_layers.py` 的 water 层改为 `add_water_union + add_quays_union`（仅并集边界）。重建后 `root.glb` 材质表只剩 `water / water_lake / road_* / viaduct_side / lamp_*`，**无 `quay`**。
- **建筑 / 道路 / 隧道底标高与高程板块重合**：新增 `scripts/slabz.py`（读 `data/ground_blocks_v14.pkl`，`STRtree` 查板块，`z_at` / `z_ring` / `zs_points`）；`citylib.add_building()` 底面改用 `zb = slabz.z_ring(ring)`（建筑占位所触及板块的最高顶 1.72–2.05 m），墙身从 `zb − 0.45 m` 起砌（跨两块不同标高板块时下侧也不露缝）、屋顶 `zb + h`（51,593 栋全部按所在板块落底）；`add_road()` 地面车行道改用 `ribbon_tex(..., skirt=0.45)`，两侧各加 0.45 m 沥青裙边（底 1.63 m < 最低板块 1.72 m），道路底面埋入板块无悬空；隧道洞门端墙 / 引道挡墙顶 2.05–2.06 m、侧墙向下延伸穿过板块，隧道本体仍按纵断面埋于地下。
- **前端三车道支持（`DigitalTwinScene.vue` `buildTraffic`）**：旧逻辑 `lanes % 2 → 强制 2` 会让 11.2 m 三车道桥的车辆压在虚线上；v15 对**奇数车道**改为对称布置（`lanes = 3`、`laneW = min(3.8, width/lanes) = 3.733 m`，车辆横向偏移 `(j − 1) × laneW` → **0 / ±3.73 m**，右侧车道向 `dir=+1`、左侧 `dir=−1`、中间车道交替方向），偶数车道逻辑保持原样。实测 `__twinTraffic`：外白渡桥 3 辆车的 `lat = 3.73 / 0 / 3.73`。
- **产物**：`data/model.json` 31.6 MB（70,016 条道路 / 51,593 栋建筑 / 外白渡桥新参数）；`tiles/root.glb` 38.5 MB（528,950 tri）；`tiles/L1` 13 块 998,936 tri / 80.0 MB；`tiles/L2` 41 块 4,112,979 tri / 300.0 MB；合计 **5,640,865 tri / 416.7 MB**；`tiles/scene_bridges.json`、`tiles/lamps.json`（16,210 盏 = 街灯 15,342 + 桥灯 868，含外白渡 16）、`tiles/lamp_cones.glb` 10.1 MB、`tiles/nodes/bridges_db/br_waibaidu.glb` 594.8 KB（285 座节点桥 + 5 座经典桥重导）；`models/layers/*.glb` 9 层 7,047,728 tri / 518.4 MB（`models/catalog.json` 更新）。全部已同步 `frontend/public/tiles/`。验证脚本 `D:/APPdata/tools/pw/v15probe1~4.js`（截图 `_verify/v15/`，压缩图 `docs/images/v15-*.jpg`），控制台 error 0。

## 三维场景效果（v14）

| 全景鸟瞰 · 河道 / 湖泊 / 海域全部按 OSM 原边界重写（黄浦江自然弯道无楔形水面） | 俯视选中板块 #2783 · 按道路 / 河道边界切出的整块独立板块暖橙高亮 |
|---|---|
| ![全景](./docs/images/v14-overview.jpg) | ![选中板块](./docs/images/v14-selected.jpg) |
| **板块面板 · 编号 / 实测海拔 / 板顶标高 / 单块开关（7,162 块分 120 页）** | **编号直达 #6892 · 相机按板块尺度拉远，整块高亮（板块面积 539 km²）** |
| ![板块面板](./docs/images/v14-panel.jpg) | ![编号直达](./docs/images/v14-jump.jpg) |
| **单块隐藏前 · 板块顶 2.05 m 与路面齐平、独立成板** | **单块隐藏后 · 该块整块消失，露出下方 −18.6 m 底板（约 20 m 深坑）** |
| ![隐藏前](./docs/images/v14-hide-before.jpg) | ![隐藏后](./docs/images/v14-hide-after.jpg) |
| **黄浦江岸俯视 · 岸线沿 OSM 水岸原边界，板块顶直抵水岸、垂直驳岸下到河床** | **夜景 · 选中板块带暖橙自发光（关掉道路层后高亮仍保留）** |
| ![黄浦江岸](./docs/images/v14-bank.jpg) | ![夜景](./docs/images/v14-night.jpg) |
| **崇明岛 / 长江口海岸线 · 按 Overpass 完整 coastline 右手投票判海** | **全隐 7,162 块 · 陆地整层剥离，只剩压暗后的 −18.6 m 底板与悬于其上的路网 / 楼宇** |
| ![崇明](./docs/images/v14-chongming.jpg) | ![全隐](./docs/images/v14-hide-all.jpg) |

- **河道 / 湖泊 / 海域边界按 OSM 原始几何重写**（`scripts/build_ground.py` v14）：v13 把 `model.json["water"][i]["pts"]`（earcut 的外环 + 洞环拼接数组）当成单个 `Polygon` → 带岛 / 内环的水体自相交，填出跨过陆地的直边楔形。v14 改从 `data/osm_extract.json` 重建：`water_ways` 5,414 条闭合环 + `water_rels` 287 个 relation（4 个失败）按 role 拼线 → `polygonize` → 外环减内环保留岛 → **水系 331.4 km² / 3,710 个面 / 215,608 顶点**。海域改用 Overpass 重新抓取的完整 `natural=coastline`（新增 `scripts/fetch_coastline.py`，bbox `30.50,120.80,32.05,122.45`，**380 ways / 27,691 节点**，写 `data/coastline.json`）与水体轮廓、市界 noded → `polygonize` 得 4,706 个候选面，按 OSM「陆左水右」约定取右法线，在 8 / 16 / 28 m 三带偏移处做落面投票（`votes ≥ 0.5 × 3 × nb` 且含海岸线段）→ **海域 8,781.7 km²**（3 片），与 v13 DEM 阈值海域 IoU = 0.941；**陆域 = 市界 − 水系 − 海域 = 7,093.4 km²**。
- **7,162 个独立高程板块、逐块实测海拔映射成「楼层板」高度**：切割线 = 全部地面道路中心线（`z ≤ 2.68`，50,982 way，高架 / 隧道不切）+ 陆域边界 → `polygonize` → **7,162 块**（余块 0），每块像独立楼层板；按面积自适应网格（`step = max(90 m, √(area/260))`）采样 500 m DEM 求平均实测海拔 `h`（min 0 · p5 2.52 · p25 4.04 · p50 5.11 · p75 7.03 · p95 11.70 · max 34.16 m 陆家嘴；面积加权均 **4.29 m**），映射 `z = 1.72 + 0.33·clamp((h − 2.4)/(5.2 − 2.4), 0, 1)`（保留 3 位小数 → 1.72–2.05 m，始终低于道路基准 2.08 m；2.05 顶格 3,467 块、1.72 最低 336 块）。区域表格（面积加权 h）：中心城区 9.58 m（1,266 块 · 最高 34.16）· 闵行 6.65 · 金山 4.98 · 宝山 4.96 · 浦东 4.90 · 奉贤 4.79 · 松江 4.75 · 嘉定 4.61 · 青浦 4.57 · 临港 4.35 · 崇明 3.28 · 长兴 / 横沙 2.98 —— 完整表格写进 `tiles/ground.json.blocks`（7,162 行 `[id, x, y, area, z, h]`）与指南 §17.2。
- **板块编号写进顶点色 `COLOR_0.b`**：`g_land` 顶点色 = `(0.97, 1.0, (k+1)/65536, 0)`，float32 无损编码编号 1..7162；河 / 海 / 驳岸 / 外壁 / 底板沿用 `COLOR_0.g = kind`（1.00 / 0.85 / 0.70 / 0.60 / 0.30 / 0.15）。不改 GLB 属性（Cesium 对缺失的自定义属性会禁用整个自定义着色器）。`ground.glb`：`g_land` 291,583 tri（7,162 块，earcut 失败 0）+ 驳岸 442,894 + 外壁 8,474 + 河床 205,280 + 海床 10,957 = **961,250 tri / 1,423,081 verts / 65.3 MB**。
- **前端块表纹理 + 单块开关 / 选中高亮 / 编号定位**（`DigitalTwinScene.vue`）：`buildNightShader()` 新增 `u_blockMap`（`TextureUniform` 2048×4 RGBA8，32 KB，NEAREST + CLAMP：`R` 可见、`G` 选中、`B` 海拔归一化）；着色器在 `cls ∈ (0.96, 0.98)` 内地表解码 `bid = floor(c0.b·65536 + 0.5)`，陆地 `R < 0.5` → `discard`（单块隐藏），`G ≥ 0.5` → 暖橙高亮（`mix(c, vec3(1.0, 0.56, 0.18), 0.78)`，夜间加 0.22 自发光）；陆地统一 `urban` 色（删除 v13 的 `gv = c0.b` 绿度插值）；六套底图 `bottom` 底板色压暗（暖白 `0.200,0.230,0.300`），隐藏后洞口与陆地反差分明（正常陆地像素 (171,169,167) → 洞口底板 (88,89,98)）。左侧新增「高程板块 · 编号 / 海拔」面板：已显示 / 总数、编号搜索直达（回车聚焦并高亮，被隐藏的自动恢复）、全显 / 全隐、已选提示（实测海拔 + 板顶）、60 块 / 页共 120 页列表（`#编号` 点击定位、单块开关）；`window.__twinUi` 暴露 `groundBlocks, hiddenBlocks, activeBlockId, blockPageIdx, toggleBlock, setBlockVisible, toggleAllBlocks, selectBlock, focusBlock, jumpBlock`，`window.__twinFx().blocks = {total, hidden, selected, texSyncs}`。
- **产物**：`tiles/ground.glb` 65.3 MB、`tiles/ground.json` 292 KB（v14 meta：`blocks 7162`、`land_km2 7093.4`、`water_km2 331.4`、`sea_km2 8781.7`、`h_stats_m`、`slab_z_low 1.72`、`slab_z_top 2.05`），已同步 `frontend/public/tiles/`；数据脚本 `scripts/fetch_coastline.py`、`scripts/extract_coastline.py`、`scripts/build_ground.py`；平台侧只改 `frontend/src/components/DigitalTwinScene.vue`。验证脚本 `D:/APPdata/tools/pw/v14smoke.js`、`v14probe1.js`、`v14probe2.js`、`v14probe3.js`（截图 `_verify/v14/`），控制台 error 0。

## 三维场景效果（v13）

| 全景鸟瞰 · 路网 / 江河边界分块高程地面 + 统一陆地色 | 俯视 430 m · 地面道路交叉处按标高叠合「合并重合」、高架落地、桥墩齐地 |
|---|---|
| ![全景](./docs/images/v13-bird.jpg) | ![俯视](./docs/images/v13-top.jpg) |
| **俯视 125 m · 多幅并行的单行路 / 匝道不再互相闪烁** | **黄浦江岸 · 地面顶面抬到陆域边界顶部，垂直驳岸直接下到河床** |
| ![俯视近景](./docs/images/v13-top-close.jpg) | ![江岸](./docs/images/v13-riverbank.jpg) |
| **江岸近景 · 无台阶、无 500 m 锯齿岸线（岸线即水面边界）** | **闵浦大桥侧面 · 双层桥面，下层桥面下沉 0.7 m 让开塔柱横梁** |
| ![江岸近景](./docs/images/v13-riverbank-close.jpg) | ![闵浦侧面](./docs/images/v13-minpu-side.jpg) |
| **闵浦大桥引道 · 桥面沿 smoothstep 连续下坡，落地后与地面道路同宽顺接** | **杨浦大桥引道接驳 · 30.4 m 引道末端收窄到地面高架路宽 8.25 m** |
| ![闵浦引道](./docs/images/v13-minpu-ramp.jpg) | ![杨浦接驳](./docs/images/v13-yangpu-join.jpg) |
| **节点桥 #257 · 道路沥青 + 标线贯通桥面，桥板只比路面每侧宽 0.55 m** | **高架 / 立交图层全开 · 高架桥面 + 侧板 + 桥墩整体在层 5** |
| ![节点桥](./docs/images/v13-nodebridge.jpg) | ![高架全开](./docs/images/v13-viaduct.jpg) |
| **关闭「道路路面」层 · 地面道路消失，高架桥面 / 桥墩完整保留** | **杭州湾岸线 2.6 km 高空 · 海床 −3.0 m、陆域顶 2.0–2.04 m、驳岸闭合** |
| ![关道路层](./docs/images/v13-viaduct-road-off.jpg) | ![海岸](./docs/images/v13-coast.jpg) |

- **高程地面按路网 + 江河边界矢量分块、逐块独立标高**（`scripts/build_ground.py` v13 重写）：`陆域 = OSM 上海市界 − (OSM 河湖 ∪ DEM 海域)`，切割线 = 市界 + 全部水岸 + 全部地面道路中心线（高架 / 隧道不切），`polygonize` 得到 **6,452 个闭合地块**（路网围合 6,452 + 乡村余块 0；陆域 6,703.1 km²、河湖 235.2 km²、海域 9,268.2 km²）。每块是**独立平面多边形**，标高取该块实测 DEM 归一值 `z_b = 2.08 − 0.04 − 0.04·(1 − n_dem)` → **2.00–2.04 m 共 5 档**（2.00：390 块 · 2.01：3,939 块 · 2.02：1,580 块 · 2.03：403 块 · 2.04：140 块），始终低于路面基准 `Z_GROUND = 2.08 m` 4–8 cm，路面平贴其上、地块间彼此独立；切割线全部落在道路中心线下方（路面宽 ≥ 3.2 m），所以块间 4 cm 高差缝不外露。
- **沿江河地面抬高到陆域边界顶部 + 垂直驳岸**：取消 v12 的岸坡台阶，地块顶面一直铺到 OSM 水岸线，边界处从 `z_b` 直接拉**垂直驳岸**下到河床 `−1.6 m` / 海床 `−3.0 m`（`g_bank` 116,546 三角形），市界外圈 `g_wall` 下到 `−18.6 m` 封底（8,684 三角形 + 底板 2,064 顶点）；河床 / 海床独立 `g_water`（河道 −1.6 m、海域 −3.0 m）。`ground.glb` 由 142,210 三角形 / 5.2 MB 增至 **308,348 三角形 / 20.5 MB**（443,908 顶点），审计：`g_land z∈[2.00, 2.04]`、`g_bank z∈[−3.00, 2.04]`、`g_wall z∈[−18.60, 2.02]`、`g_water z∈[−3.00, −1.60]`、`g_bottom = −18.60`。
- **高程地面统一颜色、与道路完美贴合**：所有陆地地块共用一种颜色（`COLOR_0 = (0.97, 1.00, 0, 0)`，greenness 归 0），删除 v12 的 125 m 绿度栅格 → 陆地是一整片同色（不再有一块一块色斑 / 深浅拼布），由着色器按当前底图风格统一取「城市底色」；水面 / 海 / 岸坡 / 侧壁 / 底板各自独立色。地面顶 `2.00–2.04 m` 紧贴路面 `2.08 m + 路面抬升 0.006–0.032 m`，无悬空、无穿插。
- **高架桥和桥墩还原**（`scripts/meshlib.py` `LAYER_OF_MAT`）：v12 把高架桥面 / 侧板 / 桥墩写成 `1+5` 双层「与」码，导致关掉「道路路面」时高架整体消失；v13 全部改回**单层**：地面道路（`road_mw / road_main / road_minor / road_bridge / nb_asphalt`）= **层 1**，高架桥面（`road_*_elev`）+ 高架侧板（`viaduct_side`）+ **高架桥墩（`viaduct_pier`，由 `concrete` 第 2 层迁入）**= **层 5**。着色器保留对旧双层码的兼容分支但模型不再写出。图例改为「道路路面 · 桥面铺装 / 标线」「高架 / 立交 · 桥墩」。验证：`W13` 全开 → `W14` 关层 1（高架桥面 + 桥墩仍在，地面路消失）→ `W15` 关层 1+5（高架整体消失）。
- **俯视相交道路合并重合部分**（`scripts/citylib.py`）：删除 v12 的 28,198 个路口融合圆片（不再有「圆饼补丁」叠在路口），改为**同类按等级确定性抬升**：`ROAD_Z_LIFT = motorway 32 mm / motorway_link 26 / trunk 28 / trunk_link 22 / primary 20 / primary_link 16 / secondary 14 / secondary_link 10 / tertiary 8 / tertiary_link 6 mm`，同级重叠再按 way 序号哈希加 0–4 mm 微差（`road_z_lift()`），重要等级压住次要等级绘制 —— 交叉 / 并行重叠处只看到一条完整沥青与一套标线，俯视像一条合并后的路，没有 z-fighting 双标线；立交桥本身仍按 `_profile()` 的 smoothstep 坡道完成高低过渡。
- **桥面「下落」与坡度修正**（`scripts/bridges.py`、`scripts/build_model.py`）：① 闵浦大桥下层桥面原在 `54.0 − 12.0 = 42.0 m`，正好被塔柱下横梁（`43.5 m` 梁高 3.6 m → 梁底 `41.7 m`）穿过 —— 这就是截图里「桥路面不对」；现 `lower_drop` 提到 **12.7 m**（下层桥面 `41.3 m`，离梁底 ≥ 0.4 m），上下层间设竖杆 + 斜腹杆桁架（`zt_bot = 41.45 → zt_top = 51.85`）。② 7 座跨江大桥端头标高 `end_z` 取 30 m 内同向相邻高架的桥面标高（无则地面 `2.08`）：`杨浦 [9.58, 17.08]`、`南浦 [9.58, 24.58]`、`卢浦 [17.08, 32.08]`、`徐浦 [24.58, 24.58]`、`闵浦 [9.58, 9.58]`、`长江 [9.58, 9.58]`、`外白渡 [2.08, 2.08]`，引道在 `ramp`（470 / 550 / 1100 m）内 smoothstep 连续降到端头标高，优先接通相邻高架、否则落地 —— 闵浦东引道落地后与地面道路同宽平接（`W10`）。
- **所有模型宽度同源、末端收窄对齐**：① 跨江大桥引道新增宽度锥化 `w_end`（`_deck(..., w_end)` / `build_reuse_ramps`）：`_deck` 在引道前 40% 保持全宽，后 60% smoothstep 收到 `end_w`；`end_w` 取端头所接 OSM 车行道的绘制宽度 `drawn_width()`（含单行 0.55 半幅），7 座桥为：`杨浦 [8.25, 8.25]`、`南浦 [8.25, 4.4]`、`卢浦 [8.25, 8.25]`、`徐浦 [8.8, 8.8]`、`闵浦 [6.33, 6.33]`、`长江 [8.8, 8.8]`、`外白渡 [6.5, 6.5]`；护栏 / 路灯跟锥化后的边缘走，接缝处不再出现「宽桥头怼窄路」。② 节点桥不再删除 / 跳过 OSM 车行道（`build_node_bridges.py` 撤掉 `skip_ri`，`node_road_skip.json` 变为 `{"skip": []}`，v12 曾跳过 241 条）：桥面沥青由 OSM 路带**原样贯通**（标线不断），桥面板 `DECK_TOP = −0.02 m` 贴在沥青下方、宽 `W + 1.10 m`（每侧只露 0.55 m 边梁），护栏在 `W/2 + 0.44 m`（大跨 0.56 m），宽度直接取 `citylib.WIDTH` × 单行 0.55 —— 桥、路、引道三者同源，接口无宽窄台阶、无断头。
- **产物**：`root.glb` 374,819 tri · `L1` 13 瓦片 744,712 tri · `L2` 41 瓦片 3,618,307 tri（合计 **4,737,838 tri / 342.1 MB**，较 v12 少 263k 三角形：删掉路口圆片 + 撤回节点桥重复路面）；`nodes_bridges.glb` 486,658 tri / 26.2 MB（285 座节点桥重建 + 5 座跨江大桥复用）；分层模型 9 类 **5,058,804 tri / 361.3 MB**（`ground` 308,348 · `roads_ground` 404,410 · `roads_elevated` 1,290,924 · `bridges_iconic` 92,556 · `tunnels` 1,088,284 · `buildings` 1,291,215 · `landmarks_lujiazui` 8,884 · `street_lamps` 460,260 · `water` 113,923）；隧道独立模型 35 个；路灯 LOD L1 8 / L2 20 瓦片 323,960 tri（地面灯 15,342 + 桥灯 856）。验证脚本 `v13probe1~4.js`、`v13diag.js`（`D:/APPdata/tools/pw/`，截图 `_verify/v13/`，控制台 error 0）。

## 三维场景效果（v12）

| 柔和暖白底图 · 全景鸟瞰（连续渐变着色高程地面） | 柔和暖白 · 城市近景（深色沥青路面，不再发光发白） |
|---|---|
| ![鸟瞰](./docs/images/v12-bird-light.jpg) | ![城市](./docs/images/v12-city-light.jpg) |
| **高架 / 桥面 / 节点桥沥青统一归「道路路面」层 · 关闭后路面全部隐藏** | **关闭「高架 / 立交」层 · 高架桥面 + 侧板 + 桥墩整体隐藏** |
| ![关路面](./docs/images/v12-road-off.jpg) | ![关高架](./docs/images/v12-viaduct-off.jpg) |
| **纯浅色底图 · 浅蓝** | **纯浅色底图 · 浅黄** |
| ![浅蓝](./docs/images/v12-sky.jpg) | ![浅黄](./docs/images/v12-sand.jpg) |
| **纯浅色底图 · 浅紫** | **普通地图瓦片 · 高德中文街道图（关闭高程地面后可见）** |
| ![浅紫](./docs/images/v12-lilac.jpg) | ![普通地图](./docs/images/v12-map-basemap.jpg) |
| **隧道透视 · 龙耀路隧道双管盾构洞口（端墙 + 敞口引道）** | **隧道透视 · 金沙江路地道箱涵洞口与引道** |
| ![盾构洞口](./docs/images/v12-tunnel-xray.jpg) | ![箱涵洞口](./docs/images/v12-tunnel-box.jpg) |
| **洞口与道路衔接（端墙 / 挡墙顶与地面齐平 · 不穿出地面）** | **地面高程平滑着色特写（无 500 m 拼布色块）** |
| ![洞口衔接](./docs/images/v12-tunnel-portal.jpg) | ![地面特写](./docs/images/v12-ground-zoom.jpg) |
| **夜间 · 杨浦大桥主桥面路灯全部点亮（新增 74 盏主桥灯）** | **夜间 · 陆家嘴（标线发光 / 路灯光锥）** |
| ![杨浦夜景](./docs/images/v12-yangpu-night.jpg) | ![夜景](./docs/images/v12-night-lujiazui.jpg) |

- **路面图层显隐彻底修复**：① 根因一 —— `road_mw / road_main / road_minor / road_bridge` 材质自带 `emissive=0.85`，GLB 写入 `emissiveFactor=0.85 + emissiveTexture`，白天整条路发光成灰白带（关闭总效果时更明显）；v12 去掉全部静态 emissive，夜间路面/标线改由着色器 `u_night` 驱动（白 / 黄标线自然亮、沥青底色保持深色）。② 根因二 —— 「沥青道路」图层只含地面 `road_*`，高架桥面 `viaduct_side`、高架墩、桥梁铺装 `road_bridge`、节点桥沥青 `nb_asphalt` 分散在层 2 / 5，关掉道路层后仍残留成片「路面」；v12 把**所有铺装面**统一归层 1（含桥面 `road_bridge`、节点桥 `nb_asphalt`），并为高架桥面新增 `road_mw_elev / road_main_elev / road_minor_elev` + `viaduct_side` + `viaduct_pier` 使用 **双层「与」图层编码**（`COLOR_0.a = (10·A+B)/100`，如 `0.15` = 层 1 且 层 5），着色器按「两层同时打开才显示」判定 —— 关「道路路面」或关「高架 / 立交」任一开关，高架桥面、侧板、桥墩整体消失，不再残留灰色路带。
- **路网重建：连通、干净、合理高程**（`scripts/build_model.py`、`scripts/citylib.py`）：以 83,312 条 OSM way 为输入，30 m 网格索引 + 并查集做端点连通分量过滤（端点 4.5 m 内视为相接），仅保留 `≥3 条路 或 总长 ≥1200 m` 的连通网络 → **保留 70,016 条 / 删除 13,296 条孤立碎段（489 km）**，残存 247 个连通分量；端点落在其它道路上的路段沿切线**延伸半幅宽 + 0.4 m（≤9 m）**填满路口（28,198 个路口融合补片）；单行双幅路（`oneway` 的 motorway / trunk / primary / secondary 及其 `_link`，共 42,335 条）按 **0.55 倍半幅宽**绘制不再重叠成双倍宽；高架 / 匝道按 3D 剖面 `_profile()` 生成，**高位置与地面道路之间用 smoothstep 坡道过渡**（`ez0/ez1` 取 22 m 内相邻高架标高，坡长 `tp = 150 m / 0.4L / 0.35L`）；节点桥模型覆盖的 241 条 OSM 路带写入 `tiles/node_road_skip.json`，城市瓦片与分层模型**跳过重复几何**（消除「一座桥两层路带」交叉）。
- **隧道整体埋入地下 + 真实洞口与引道衔接**（`scripts/tunnellib.py`）：取消旧洞门环框（曾高出地面约 +1.7 m），封闭段管顶在洞口处为 `Z_GROUND − 0.42`（陆地内部 −1.3、过江段河床下 −1.2，最深管底 −17.30 m），洞口前 30 m 内高程用 smoothstep 由洞口标高缓入陆地标高、过江下弯在离洞口 26 m 内渐弱到 0；两端新增**洞门端墙**（`tn_portal`，顶面 `Z_GROUND − 0.03`，盾构为圆洞 + 0.45 m 外凸洞门环、箱涵为矩形洞门）与**敞口引道**（U 形槽：`road_bridge` 铺装面由洞内车道板标高 smoothstep 抬升至地表 `Z_GROUND` 与道路平接 + 两侧挡土墙顶 `Z_GROUND − 0.02`）。数值审计 `models/layers/tunnels.glb` 全部 9 种材质 **max Z = 2.08 m = Z_GROUND（洞门环 v12.1 由 2.35 修正到 ≤2.02），无任何部分穿出地面**；285 条隧道（71 盾构 / 214 箱涵，265.3 km）全部重建。
- **高程地面平滑着色（消除 500 m 一块一块色斑）**（`scripts/build_ground.py` v12）：删除按 500 m 单元硬分类的 urban / green / farm / hill 四种材质，陆地顶面合并为单一材质 `g_land`，顶点色 `COLOR_0 = (0.97, kind, greenness, 0)`：`greenness` 由 5,363 个 OSM 用地多边形按权重（park/forest 1.0 · grass 0.9 · garden 0.85 · wetland 0.82 · farmland 0.62 · sand 0.18）在 **125 m 细网格**栅格化 → **σ=1.6 格（≈200 m）高斯模糊** → 在 DEM 节点双线性采样，三角形内连续插值；辅以 15 km 外乡村基线绿度 + DEM>15 m 山体绿度。河流 / 海 / 岸坡 / 外边界侧壁 / 底板保持独立顶点组（`g_water / g_bank / g_wall / g_bottom`），河道边界清晰不糊。`ground.glb` 142,210 三角形 / 5.2 MB，`ground.json` 新增 `kinds` 与 `greenness`（min 0 / mean 0.39 / max 1.0）元数据。
- **底图九选一 + 白色底图不再刺眼**（`DigitalTwinScene.vue`）：`BASEMAPS` 扩为 **暖白（默认）/ 浅蓝 / 浅黄 / 浅紫 / 暗海蓝（5 套离线自建纯色瓦片）+ 普通地图（高德中文街道瓦片 `webrd0{s}.is.autonavi.com ... style=8`）+ 卫星影像（Esri）**；暖白纯色瓦片底色由 `#f3f5f9` 压柔到 `#e6ebf2`，并修正「白得发白」的真正根因 —— 场景日光强度 3.0 + IBL 把 0.8+ 的浅色反照率推到过曝纯白：着色器把浅色系色板按 **0.42 反照率系数**折算到线性 PBR 受光范围，渲出恰好是柔和浅色；`u_mapstyle` 扩展为 `0 暖白 / 1 暗海蓝 / 2 卫星 / 3 浅蓝 / 4 浅黄 / 5 浅紫 / 6 普通地图`，各自一套 城市底色↔绿地色（由 `greenness` 平滑混合）/ 河湖 / 海 / 岸坡 / 侧壁 / 底板 配色；地球底色随底图风格变化（浅色底图加载前不再闪深蓝）。
- **杨浦大桥路灯点亮**（`scripts/bridges.py`）：主桥面此前只有引道段 11 盏灯，桥面灯塔缺失；v12 在主桥面双侧每 34 m 补一盏（`_pole_lamp` 同时生成灯杆 + 灯头几何并写入 `lamps.json`），桥梁灯由 782 盏增至 **856 盏**，`build_lamp_lod.py` 重建光锥 LOD（8+20 瓦片 / 322,360 三角形），夜景主桥两侧光锥连成暖色灯带。
- **产物**：root.glb 371,941 tri · L1 13 瓦片 740,650 tri · L2 41 瓦片 3,888,701 tri（合计 5,001,292 tri / 358.6 MB）；节点桥 285 座重建 + 5 座跨江大桥复用（合并 517,696 tri / 28.7 MB）；隧道独立模型 35 个；分层模型 9 类 5,158,260 tri。验证脚本 `v12probe3~7.js`（`D:/APPdata/tools/pw/`，截图 `_verify/v12/`，控制台 error 0）。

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

## 线上部署（Linux 单机：Nginx + PM2 + PostgreSQL，v16）

本平台是「Vue 3 前端 + Express 后端 + PostgreSQL + Python 推演脚本」的组合，需要常驻数据库和 Python 进程，**不走 WorkBuddy 内置一键发布**（该通道只支持单端口服务、不提供数据库），线上部署采用 README 既定的 **Nginx + PM2 + 单机 PostgreSQL** 方案。仓库已内置 `deploy/` 目录：

| 文件 | 作用 |
|---|---|
| `deploy/nginx.conf` | Nginx 站点配置：静态托管 `frontend/dist`、`/api` 与 `/models` 反代到 `127.0.0.1:3001`、瓦片长缓存、SPA 回退 |
| `deploy/ecosystem.config.cjs` | PM2 进程配置：后端 `bridge-twin-api`，`cwd=backend`，`PORT=3001`，日志写 `logs/` |
| `deploy/deploy.sh` | 后续一键更新：拉代码 → 装后端依赖 → 前端 `npm ci && npm run build` → `pm2 startOrReload` |

> 配置下限：2 核 4 GB 内存、40 GB 磁盘（`frontend/dist` 约 635 MB，其中 `tiles/` 606 MB；Python `torch` 依赖约 2 GB）。带宽 3 Mbps 起，首次打开三维场景需下载约 600 MB 瓦片。

### 1. 服务器准备

- 云服务器：Ubuntu 22.04 / 24.04，2 核 4 GB 起；安全组放行 **22 / 80 / 443**（3001 端口不对外）
- 域名（可选）：A 记录指向服务器公网 IP；没有域名时用 `http://服务器IP` 也能访问

### 2. 安装运行环境

```bash
sudo apt update
sudo apt install -y nginx git postgresql postgresql-contrib python3 python3-venv python3-pip

# Node.js 20 LTS + PM2
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
sudo npm i -g pm2

# PostgreSQL：设置 postgres 密码并启动
sudo -u postgres psql -c "ALTER USER postgres PASSWORD '改成你的强密码';"
sudo systemctl enable --now postgresql
```

### 3. 拉取代码

```bash
sudo mkdir -p /opt/bridge-twin && sudo chown "$USER":"$USER" /opt/bridge-twin
# 仓库为私有：用带 token 的地址，或先在服务器配置好 GitHub Deploy Key 后用 SSH 地址
git clone --depth 1 https://<你的GitHub用户名>:<Token>@github.com/gangan-hub/shanghai_bridge_digital_twin.git /opt/bridge-twin
cd /opt/bridge-twin
```

### 4. 初始化数据库 + 后端

```bash
cd /opt/bridge-twin/backend
cp .env.example .env
# 编辑 .env：DB_PASSWORD 与第 2 步一致；JWT_SECRET 换成随机长串；PORT=3001；COORD_SOURCE=bd09
npm ci --omit=dev
npm run db:init          # 自动建库 bridge_twin + 建表 + 种子数据（无 PostGIS 自动走 nopostgis 脚本）
```

### 5. Python 推演环境

```bash
cd /opt/bridge-twin
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt -i https://pypi.tuna.tsinghua.edu.cn/simple
```

后端 `routes/*.js` 的 `resolvePythonBin()` 在 Linux 下按顺序查找：`venv/bin/python` → `.venv/bin/python` → `/usr/bin/python3` → `/usr/local/bin/python3`；GNN 推演与拥堵蔓延接口会调用它。

### 6. 构建前端

```bash
cd /opt/bridge-twin/frontend
npm ci
npm run build            # 生成 dist/（634 MB，含 tiles 与 cesium）；本地可用 npm run preview（4173 端口，已配 /api 代理）
```

### 7. 启动后端（PM2）

```bash
cd /opt/bridge-twin && mkdir -p logs
pm2 start deploy/ecosystem.config.cjs
pm2 save && pm2 startup  # 按终端提示复制执行那一行 sudo 命令，实现开机自启
curl -s http://127.0.0.1:3001/health   # 期望：{"ok":true,"bridgeCount":332}
```

### 8. 配置 Nginx

```bash
sudo cp /opt/bridge-twin/deploy/nginx.conf /etc/nginx/sites-available/bridge-twin
sudo vim /etc/nginx/sites-available/bridge-twin   # 把 server_name 改成你的域名或服务器 IP
sudo ln -sf /etc/nginx/sites-available/bridge-twin /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

Nginx 进程（`www-data`）需要能读到 `dist/`，否则 403：

```bash
sudo chmod o+rx /opt/bridge-twin /opt/bridge-twin/frontend /opt/bridge-twin/frontend/dist
sudo chmod -R o+rX /opt/bridge-twin/frontend/dist
```

### 9. 开启 HTTPS（有域名时）

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d your.domain.com     # 自动改 nginx 配置并续期
```

### 10. 验收

1. 浏览器打开 `http://你的域名或IP/`，用 `admin / admin123` 登录 → 「三维场景」能加载 root/L1/L2 瓦片
2. `curl -s http://127.0.0.1:3001/health` 返回 `bridgeCount: 332`
3. 登录后开 DevTools Network：`/api/auth/login` 200、`/tiles/root.glb` 200、无 404/502

### 11. 后续更新

```bash
cd /opt/bridge-twin && bash deploy/deploy.sh
```

脚本依次执行 `git pull --ff-only` → `backend npm ci --omit=dev` → `frontend npm ci && npm run build` → `pm2 startOrReload deploy/ecosystem.config.cjs --update-env`。Nginx 直接指向 `dist/`，前端重建后无需 reload。

### 12. 常见问题

- **页面 502**：后端未起或端口不一致。`pm2 logs bridge-twin-api --lines 50` 看日志；`deploy/nginx.conf` 的 `proxy_pass` 与 `.env` 的 `PORT` 必须同为 3001。
- **`/health` 返回 `dbError`**：PostgreSQL 未启动或 `.env` 密码不对；`sudo systemctl status postgresql`，改完 `.env` 后 `pm2 restart bridge-twin-api`。
- **首次打开三维场景很慢**：`tiles/L2` 有 305 MB、`tiles` 合计 606 MB，属正常；生产由 Nginx 直出且 `/tiles/` 设了 7 天缓存，二次访问不再下载。
- **更新代码后页面还是旧版**：`index.html` 已设 `no-cache`，业务 JS 带 hash；强制刷新即可。若改了 `public/tiles/` 下同名文件，需清一次浏览器缓存。
- **算法推演接口 503**：`venv` 未建好或缺少依赖；`source venv/bin/activate && pip install -r requirements.txt`，并确认 `venv/bin/python` 存在。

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
