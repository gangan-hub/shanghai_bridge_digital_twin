// 上海桥隧群数字孪生平台 · PM2 进程配置（v16 线上部署）
//
// 首次：cd /opt/bridge-twin && mkdir -p logs && pm2 start deploy/ecosystem.config.cjs && pm2 save && pm2 startup
// 更新：bash deploy/deploy.sh（内部执行 pm2 startOrReload deploy/ecosystem.config.cjs --update-env）
//
// 说明：
//   - cwd 固定为 backend/：dotenv 从 backend/.env 读取配置，express.static("models") 也相对此目录
//   - PORT 必须与 deploy/nginx.conf 里 proxy_pass 的端口一致（默认 3001）
//   - Python 解释器由 routes/*.js 的 resolvePythonBin() 自动解析（Linux 优先项目根 venv/bin/python）

module.exports = {
  apps: [
    {
      name: "bridge-twin-api",
      cwd: __dirname + "/../backend",
      script: "src/server.js",
      instances: 1,
      exec_mode: "fork",
      max_memory_restart: "1G",
      env: {
        NODE_ENV: "production",
        PORT: 3001,
      },
      out_file: __dirname + "/../logs/api-out.log",
      error_file: __dirname + "/../logs/api-err.log",
      merge_logs: true,
      time: true,
    },
  ],
};
