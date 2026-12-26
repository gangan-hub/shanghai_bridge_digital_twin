import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import cesium from "vite-plugin-cesium";

export default defineConfig({
  plugins: [vue(), cesium()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:3001",
      "/models": "http://localhost:3001",
    },
  },
  // v16: 本地预览生产构建（npm run build && npm run preview）；线上由 deploy/nginx.conf 承担同样的代理
  preview: {
    port: 4173,
    // 允许通过内网穿透 / 反向代理域名访问（Cloudflare 隧道、Nginx 等）
    allowedHosts: true,
    proxy: {
      "/api": "http://localhost:3001",
      "/models": "http://localhost:3001",
    },
  },
});