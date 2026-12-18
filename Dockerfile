# syntax=docker/dockerfile:1
#
# WorkGo 工单系统 —— 多阶段镜像
#   阶段 1 builder：node:20-alpine 构建 React + Vite 前端，产物在 /build/web/dist
#   阶段 2 runtime：node:20-alpine 只装 server 生产依赖，挂载前端产物并以 node 用户运行
#
# 说明：
#   - 仓库里没有 package-lock.json（前端/后端只有 pnpm-lock.yaml），所以统一用
#     npm install 而不是 npm ci，避免因缺少 lock 文件导致构建失败。
#   - node_modules 等由 .dockerignore 排除，不会进入构建上下文。
#   - 前端构建产物复制到 /app/public，运行时由 PUBLIC_DIR 指向该目录（Express 托管静态文件）。

############################
# 阶段 1：构建前端
############################
FROM node:20-alpine AS builder

WORKDIR /build

# 先只复制依赖清单，命中 Docker 层缓存（package.json 未变时不会重复下载依赖）
COPY web/package.json ./web/package.json
RUN cd web && npm install --no-audit --no-fund

# 复制前端源码（web/dist、web/node_modules 已被 .dockerignore 排除）
COPY web/ ./web/
RUN cd web && npm run build

############################
# 阶段 2：运行时
############################
FROM node:20-alpine AS runtime

ENV NODE_ENV=production

WORKDIR /app

# 先装后端生产依赖（同样利用缓存层）
COPY server/package.json ./package.json
RUN npm install --omit=dev --no-audit --no-fund

# 复制后端代码：server/ 的内容落在 /app 下，所以入口是 /app/src/index.js
COPY server/ ./

# 前端构建产物 -> Express 静态资源目录 /app/public
COPY --from=builder /build/web/dist /app/public

# 上传目录在镜像里先建好并 chown 给 node；
# compose 里的命名卷 workgo_uploads 首次挂载到这个目录时会继承属主，节点进程即可写入。
RUN mkdir -p /app/data/uploads \
 && touch /app/data/uploads/.keep \
 && chown -R node:node /app

ENV PORT=4000 \
    PUBLIC_DIR=/app/public \
    UPLOAD_DIR=/app/data/uploads

EXPOSE 4000

# 非 root 用户运行
USER node

# 健康检查：打内置 /api/health（busybox wget，node:20-alpine 自带）
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:4000/api/health || exit 1

CMD ["node", "src/index.js"]
