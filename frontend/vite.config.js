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
    proxy: {
      "/api": "http://localhost:3001",
      "/models": "http://localhost:3001",
    },
  },
});