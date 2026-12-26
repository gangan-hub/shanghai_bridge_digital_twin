import express from "express";
import fs from "fs";
import path from "path";
import { execFile } from "child_process";
import { fileURLToPath } from "url";
import { authRequired } from "../auth.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, "..", "..", "..");

/* 上海路网明细表（含 WKT 折线几何）
   ai_models_flow/shanghai_data/generate_acc_shanghai/shanghai_edges_table.csv */
const EDGES_CSV = path.join(
  PROJECT_ROOT,
  "ai_models_flow",
  "shanghai_data",
  "generate_acc_shanghai",
  "shanghai_edges_table.csv"
);

/* 简易 CSV 行解析：支持双引号包裹与转义引号 */
function splitCsvLine(line) {
  const out = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

/* WKT LINESTRING → 扁平坐标数组 [lon, lat, lon, lat, ...] */
function parseWktLineString(wkt) {
  if (!wkt) return [];
  const m = /LINESTRING\s*\(([\s\S]*)\)/i.exec(wkt);
  if (!m) return [];
  const flat = [];
  m[1].split(",").forEach((pair) => {
    const parts = pair.trim().split(/\s+/);
    const lon = Number(parts[0]);
    const lat = Number(parts[1]);
    if (Number.isFinite(lon) && Number.isFinite(lat)) {
      flat.push(Number(lon.toFixed(6)), Number(lat.toFixed(6)));
    }
  });
  return flat;
}

let cache = null;
let cacheMtime = 0;

function loadEdges() {
  if (!fs.existsSync(EDGES_CSV)) {
    throw new Error(`路网文件不存在: ${EDGES_CSV}`);
  }
  const stat = fs.statSync(EDGES_CSV);
  if (cache && stat.mtimeMs === cacheMtime) return cache;

  const raw = fs.readFileSync(EDGES_CSV, "utf8").replace(/^\uFEFF/, "");
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    cache = { count: 0, edges: [] };
    cacheMtime = stat.mtimeMs;
    return cache;
  }

  const header = splitCsvLine(lines[0]).map((h) => h.trim());
  const col = (name) => header.indexOf(name);
  const iSource = col("Source_Node");
  const iTarget = col("Target_Node");
  const iDir = col("Direction_Type");
  const iDist = col("Physical_Distance_m");
  const iLevel = col("Road_Level");
  const iLanes = col("Lanes");
  const iColor = col("Color");
  const iWkt = col("WKT");

  const edges = [];
  for (let i = 1; i < lines.length; i++) {
    const c = splitCsvLine(lines[i]);
    const p = parseWktLineString(c[iWkt]);
    if (p.length < 4) continue;
    edges.push({
      s: Number(c[iSource]),
      t: Number(c[iTarget]),
      dir: c[iDir] || "",
      d: Number(c[iDist]) || 0,
      lv: c[iLevel] || "普通道路",
      lanes: Number(c[iLanes]) || 0,
      c: c[iColor] || "#A855F7",
      p,
    });
  }

  cache = { count: edges.length, edges };
  cacheMtime = stat.mtimeMs;
  return cache;
}

const router = express.Router();

/* ================= 桥隧实体线段（x_1,y_1 → x_2,y_2） =================
   数据源同上目录的 shanghaidata_x.xlsx，坐标为 BD09，统一转 WGS84 后返回 */
const SHANGHAI_XLSX = path.join(
  PROJECT_ROOT,
  "ai_models_flow",
  "shanghai_data",
  "shanghaidata_x.xlsx"
);

function resolvePythonBin() {
  const candidates = [
    // Linux / macOS venv（线上部署：python3 -m venv venv）
    path.join(PROJECT_ROOT, "venv", "bin", "python"),
    path.join(PROJECT_ROOT, ".venv", "bin", "python"),
    "/usr/bin/python3",
    "/usr/local/bin/python3",
    path.join(PROJECT_ROOT, "venv", "Scripts", "python.exe"),
    path.join(PROJECT_ROOT, ".venv", "Scripts", "python.exe"),
    "C:\\Program Files\\Python312\\python.exe",
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return process.platform === "win32" ? "python" : "python3";
}

let lineCache = null;
let lineCacheMtime = 0;

async function loadBridgeLines() {
  if (!fs.existsSync(SHANGHAI_XLSX)) {
    throw new Error(`桥隧台账文件不存在: ${SHANGHAI_XLSX}`);
  }
  const stat = fs.statSync(SHANGHAI_XLSX);
  if (lineCache && stat.mtimeMs === lineCacheMtime) return lineCache;

  const pySrc = `
import sys, json, math, pandas as pd
x_pi = 3.14159265358979324 * 3000.0 / 180.0
pi   = 3.1415926535897932384626
a    = 6378245.0
ee   = 0.00669342162296594323
def tl(x,y):
    r=-100+2*x+3*y+0.2*y*y+0.1*x*y+0.2*math.sqrt(abs(x))
    r+=(20*math.sin(6*x*pi)+20*math.sin(2*x*pi))*2/3
    r+=(20*math.sin(y*pi)+40*math.sin(y/3*pi))*2/3
    r+=(160*math.sin(y/12*pi)+320*math.sin(y*pi/30))*2/3
    return r
def tn(x,y):
    r=300+x+2*y+0.1*x*x+0.1*x*y+0.1*math.sqrt(abs(x))
    r+=(20*math.sin(6*x*pi)+20*math.sin(2*x*pi))*2/3
    r+=(20*math.sin(x*pi)+40*math.sin(x/3*pi))*2/3
    r+=(150*math.sin(x/12*pi)+300*math.sin(x/30*pi))*2/3
    return r
def bd_gcj(blon,blat):
    x,y = blon-0.0065, blat-0.006
    z=math.sqrt(x*x+y*y)-0.00002*math.sin(y*x_pi)
    th=math.atan2(y,x)-0.000003*math.cos(x*x_pi)
    return z*math.cos(th), z*math.sin(th)
def gcj_wgs(ln,lt):
    dlat,dlon=tl(ln-105,lt-35),tn(ln-105,lt-35)
    rl=lt/180*pi; mg=math.sin(rl); mg=1-ee*mg*mg; sg=math.sqrt(mg)
    dlat=(dlat*180)/(((a*(1-ee))/(mg*sg))*pi)
    dlon=(dlon*180)/((a/sg*math.cos(rl))*pi)
    return ln*2-(ln+dlon), lt*2-(lt+dlat)
def bd_wgs(blon,blat):
    g0,g1 = bd_gcj(blon,blat); return gcj_wgs(g0,g1)

df = pd.read_excel(r"${SHANGHAI_XLSX.replace(/\\/g, "\\\\")}")
rows = []
for i, r in df.iterrows():
    def num(c):
        try:
            v = r[c]
            if pd.isna(v): return None
            return float(v)
        except Exception:
            return None
    x1, y1, x2, y2 = num('x_1'), num('y_1'), num('x_2'), num('y_2')
    if x1 is None or y1 is None or x2 is None or y2 is None:
        continue
    lon1, lat1 = bd_wgs(x1, y1)
    lon2, lat2 = bd_wgs(x2, y2)
    try:
        node = int(float(r['node'])) if 'node' in df.columns and pd.notna(r.get('node')) else i
    except Exception:
        node = i
    nm = r['name'] if 'name' in df.columns and pd.notna(r.get('name')) else ''
    rows.append({
        'n': node,
        'name': str(nm),
        'p': [round(lon1, 6), round(lat1, 6), round(lon2, 6), round(lat2, 6)],
    })
sys.stdout.reconfigure(encoding='utf-8')
print(json.dumps(rows, ensure_ascii=False, allow_nan=False))
`;

  const rows = await new Promise((resolve, reject) => {
    const bufs = [];
    const errs = [];
    const child = execFile(resolvePythonBin(), ["-c", pySrc], {
      timeout: 120_000,
      maxBuffer: 80 * 1024 * 1024,
      env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" },
    });
    child.stdout.on("data", (d) => bufs.push(d));
    child.stderr.on("data", (d) => errs.push(d));
    const toText = (chunks) => {
      if (!chunks.length) return "";
      if (Buffer.isBuffer(chunks[0])) return Buffer.concat(chunks).toString("utf-8");
      return chunks.join("");
    };
    child.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(`python exit ${code}: ${toText(errs).slice(0, 600)}`));
        return;
      }
      try {
        resolve(JSON.parse(toText(bufs)));
      } catch (e) {
        reject(new Error("桥隧线段 xlsx 解析失败: " + e.message));
      }
    });
    child.on("error", reject);
  });

  lineCache = { count: rows.length, lines: rows };
  lineCacheMtime = stat.mtimeMs;
  return lineCache;
}

/* GET /api/network/bridge-lines —— 桥隧实体线段（首尾坐标已转 WGS84） */
router.get("/bridge-lines", authRequired, async (_req, res) => {
  try {
    res.json(await loadBridgeLines());
  } catch (e) {
    res.status(500).json({ message: `桥隧线段读取失败: ${e.message}` });
  }
});

/* GET /api/network/edges —— 返回路网全部边（含折线坐标） */
router.get("/edges", authRequired, (_req, res) => {
  try {
    const data = loadEdges();
    res.json(data);
  } catch (e) {
    res.status(500).json({ message: `路网数据读取失败: ${e.message}` });
  }
});

export default router;
