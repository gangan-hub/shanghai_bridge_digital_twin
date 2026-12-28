import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { authRequired } from "../auth.js";

const router = express.Router();
const HERE = path.dirname(fileURLToPath(import.meta.url));

/* v34: 桥隧节点 → 独立 GLB 模型（与三维场景同一份 tiles/scene_nodes.json）。
   原实现固定返回 /models/<code>/tileset.json，但该路径并不存在：静态服务回退成 index.html，
   Cesium 解析 tileset JSON 报 "Unexpected token '<'" → 地图视图点节点聚焦后模型无法渲染。
   现在返回真实可用的 GLB：tiles/nodes/bridges_db/*.glb（290 座桥）或 tunnels_db/*.glb（42 座隧道）。 */
let nodeModelByCode = null;
function loadNodeModels() {
  if (nodeModelByCode) return nodeModelByCode;
  nodeModelByCode = new Map();
  const candidates = [
    process.env.TWIN_SCENE_NODES,
    path.resolve(HERE, "../../../frontend/public/tiles/scene_nodes.json"),
    path.resolve(HERE, "../../public/tiles/scene_nodes.json"),
    path.resolve(process.cwd(), "frontend/public/tiles/scene_nodes.json"),
    path.resolve(process.cwd(), "public/tiles/scene_nodes.json"),
  ].filter(Boolean);
  for (const p of candidates) {
    try {
      if (!fs.existsSync(p)) continue;
      const d = JSON.parse(fs.readFileSync(p, "utf8"));
      for (const n of d.nodes || []) {
        const m = n.model || (n.run && n.run.model) || "";
        if (n.code && m) nodeModelByCode.set(String(n.code), String(m).replace(/^\/+/, ""));
      }
      break;
    } catch (_e) {
      /* 尝试下一个候选路径 */
    }
  }
  return nodeModelByCode;
}

router.get("/:bridgeCode/tileset", authRequired, async (req, res) => {
  const { bridgeCode } = req.params;
  const model = loadNodeModels().get(String(bridgeCode)) || "";
  return res.json({
    bridgeCode,
    tilesetUrl: null,
    modelUrl: model ? "/" + model : null,
  });
});

export default router;
