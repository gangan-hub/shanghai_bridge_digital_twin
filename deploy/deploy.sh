#!/usr/bin/env bash
# 上海桥隧群数字孪生平台 · 线上一键更新脚本（v16）
#
# 用法：bash deploy/deploy.sh
# 做的事：拉代码 → 安装后端依赖 → 安装前端依赖并构建 dist → PM2 重启后端。
# 首次部署前先完成 README「线上部署（Linux 单机）」里的数据库 / .env / Python venv / nginx 步骤。
# Nginx 直接指向 frontend/dist，前端重建后无需 reload nginx。
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$APP_DIR"

echo "==> 1/4 拉取最新代码"
git pull --ff-only

echo "==> 2/4 安装后端依赖"
(cd backend && npm ci --omit=dev)

echo "==> 3/4 安装前端依赖并构建 dist/"
(cd frontend && npm ci && npm run build)

echo "==> 4/4 重启后端（PM2）"
mkdir -p logs
pm2 startOrReload deploy/ecosystem.config.cjs --update-env

echo "完成：frontend/dist 已更新，后端已重启。可执行 curl -s http://127.0.0.1:3001/health 自检。"
