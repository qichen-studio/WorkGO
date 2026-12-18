# WorkGo 工单系统

一个面向内部 IT 服务的轻量工单系统：提交问题 → 受理/处理 → 解决/关闭，全程留痕（回复、内部备注、附件、状态变更事件）。

界面采用 **Nothing 黑白点阵设计语言**：纯黑底 `#050505`、等宽点阵数字字体（Doto）、1px 细线分割、单一红色强调色，无圆角与多余装饰，信息密度优先。

---

## 目录

- [技术栈](#技术栈)
- [目录结构](#目录结构)
- [环境变量](#环境变量)
- [本地开发](#本地开发)
- [Docker 独立部署（自带 MySQL，推荐 192.0.2.100）](#docker-独立部署自带-mysql推荐-192002100)
- [Docker 部署（192.0.2.200，复用 1Panel MySQL）](#docker-部署192002200)
- [首次初始化](#首次初始化数据库未初始化时)
- [演示账号](#演示账号seed_demo--true)
- [数据库表结构](#数据库表结构)
- [API 一览](#api-一览)
- [角色与权限](#角色与权限)
- [数据备份与恢复](#数据备份与恢复)
- [排障](#排障)
- [许可证](#许可证)

---

## 技术栈

| 层 | 选型 |
| --- | --- |
| 前端 | React 18 + React Router 6 + Vite 5，纯手写 CSS（Nothing 黑白点阵风格），`/api` 由 dev server 代理到后端 |
| 后端 | Node.js 20 + Express 4，`mysql2` 连接池，`jsonwebtoken` + httpOnly Cookie 鉴权，`bcryptjs` 密码哈希，`multer` 附件上传 |
| 数据库 | MySQL 8（utf8mb4），服务启动时按 `server/src/schema.sql` 自动建表（`CREATE TABLE IF NOT EXISTS`） |
| 部署 | 多阶段 Dockerfile + Docker Compose；静态资源与 API 由同一个 Node 进程提供 |

运行时鉴权：登录成功后签发 JWT，写入 httpOnly Cookie `wg_session`（有效期 7 天）；`COOKIE_SECURE=true` 时只允许 HTTPS 携带。

---

## 目录结构

```text
WorkGo-web/
├── package.json                 # 根脚本：dev / dev:server / dev:web / install:all / build
├── Dockerfile                   # 多阶段构建（builder 构建前端 → runtime 只带生产依赖）
├── docker-compose.yml           # 单服务编排：workgo-app，18090:4000，命名卷，外部网络
├── .env.example                 # 环境变量模板（复制为 .env 后填 JWT_SECRET）
├── .dockerignore                # 排除 node_modules / web/dist / data / .env 等
├── README.md                    # 本文档
├── deploy/
│   └── nginx-workgo.conf.example# 可选：Nginx 反代示例（→ 127.0.0.1:18090）
├── server/                      # Express 后端
│   ├── package.json
│   └── src/
│       ├── index.js             # 入口：挂载 /api 路由 + 托管 PUBLIC_DIR 静态文件
│       ├── config.js            # 读取环境变量（端口、MySQL、JWT、目录、上传上限）
│       ├── db.js                # 连接池、启动等待数据库、自动建表
│       ├── schema.sql           # users / tickets / comments / attachments / ticket_events
│       ├── seed.js              # 演示账号与示例工单（仅 SEED_DEMO=true 且空库时执行）
│       ├── auth.js              # JWT 签发/校验、角色校验
│       ├── notify.js            # 通知分发（Bark / SMTP 邮件）
│       └── routes/              # setup / auth / admin / settings / tickets / attachments / meta 路由
├── web/                         # React 前端
│   ├── package.json
│   ├── vite.config.js           # dev server 5173，/api 代理到 127.0.0.1:4000
│   ├── public/                  # 字体、图标等静态资源
│   └── src/
│       ├── main.jsx / App.jsx   # 路由与页面骨架（/setup、/login、/tickets、/tickets/:id、/stats、/users）
│       ├── api.js               # 统一封装 /api 请求
│       ├── auth.jsx             # 登录态、初始化状态与用户信息
│       ├── styles.css           # Nothing 黑白点阵样式
│       └── pages/               # Login / Setup / Tickets / TicketDetail / NewTicket / Stats / Settings(用户/系统)
└── data/uploads/                # 本地开发时的附件目录（容器内对应 /app/data/uploads）
```

---

## 环境变量

所有配置都通过环境变量注入：

- Docker/Compose 部署：由 `docker-compose.yml` 的 `env_file: .env`（项目根目录）读取，`environment` 再固定端口与目录；
- 本地开发：由 `server/src/config.js` 的 `dotenv` 读取 **`server/.env`**（`npm run dev:server` 的工作目录是 `server/`）。若希望直接用根目录 `.env`，可在项目根执行 `node server/src/index.js`（此时 cwd 为项目根）。

完整清单见 [`.env.example`](.env.example)。

| 变量 | 默认/示例 | 说明 |
| --- | --- | --- |
| `PORT` | `4000` | 应用监听端口（容器内固定 4000） |
| `MYSQL_HOST` | `mysql` | 容器部署填 1Panel 网络内的 DNS 名 `mysql`；本地开发填 `127.0.0.1` |
| `MYSQL_PORT` | `3306` | MySQL 端口 |
| `MYSQL_USER` | `workgo` | 数据库账号 |
| `MYSQL_PASSWORD` | `change-me-db-password` | 数据库口令（内网环境，见 `.env.example`） |
| `MYSQL_DATABASE` | `workgo` | 数据库名（库需已存在，表由服务自动创建） |
| `JWT_SECRET` | 空 | **必须替换**：`openssl rand -hex 32` 生成 |
| `PUBLIC_DIR` | `/app/public` | 前端静态资源目录（容器内） |
| `UPLOAD_DIR` | `/app/data/uploads` | 附件落盘目录（容器内，映射命名卷） |
| `SEED_DEMO` | `false` | 演示开关：为 `true` 且 `users` 表为空时，跳过初始化向导、直接写入[演示账号](#演示账号seed_demo--true)与示例工单。正式环境保持 `false`，走首次初始化 |
| `MAX_UPLOAD_MB` | `10` | 单附件大小上限（MB） |
| `COOKIE_SECURE` | `false` | 仅 HTTPS 下发 Cookie；内网 HTTP 访问必须为 `false` |

> 本地开发小提示：`PUBLIC_DIR` / `UPLOAD_DIR` 若保留容器内绝对路径，本地会不适用，建议在 `server/.env` 中注释掉这两行，使用 `server/src/config.js` 的默认值（`web/dist`、`data/uploads`）。

---

## 本地开发

前置条件：Node.js 20（≥18 即可）、npm、本机可连通的 MySQL 8（`workgo` 库已创建）。

```bash
# 1. 安装依赖（根目录、server、web 三处；根目录只有 concurrently）
npm run install:all

# 2. 准备环境变量
#    Docker/Compose 用根目录 .env（env_file 读取）
#    本地 npm run dev:server 用 server/.env（dotenv 以 server/ 为 cwd）
cp .env.example server/.env
#   编辑 server/.env：
#   - MYSQL_HOST 改为 127.0.0.1（本地 MySQL）
#   - JWT_SECRET 填 openssl rand -hex 32 的输出
#   - 注释掉 PUBLIC_DIR / UPLOAD_DIR（交给 config.js 默认值：web/dist、data/uploads）

# 3. 启动后端（终端 A，默认 http://127.0.0.1:4000）
npm run dev:server

# 4. 启动前端（终端 B，默认 http://127.0.0.1:5173，/api 自动代理到 4000）
npm run dev:web
```

浏览器打开 <http://127.0.0.1:5173>。首次启动时后端会自动建表：空库会先进入 `/setup` 创建管理员；只有 `SEED_DEMO=true` 且 `users` 表为空时才会跳过向导，直接写入 [演示账号](#演示账号seed_demo--true) 与示例工单。

也可以一个命令同时起两个进程（`concurrently`）：

```bash
npm run dev
```

其它脚本：`npm run build`（构建前端到 `web/dist`）、`npm start`（以生产模式启动后端，需先 build）。

---

## Docker 独立部署（自带 MySQL，推荐 192.0.2.100）

适用场景：专用服务器 / NAS（本仓库默认部署目标为 `192.0.2.100`），**应用与 MySQL 都在 Docker 里**，不依赖宿主机已有的数据库。首次启动是空库，打开页面会进入 `/setup` 初始化向导。

```bash
# 1. 放到服务器
cd ~/apps/workgo        # 把项目解压到这里

# 2. 生成环境变量（含随机数据库密码与 JWT 密钥）
cp .env.standalone.example .env
sed -i "s|^JWT_SECRET=.*|JWT_SECRET=$(openssl rand -hex 32)|" .env
sed -i "s|^MYSQL_ROOT_PASSWORD=.*|MYSQL_ROOT_PASSWORD=$(openssl rand -hex 20)|" .env
sed -i "s|^MYSQL_PASSWORD=.*|MYSQL_PASSWORD=$(openssl rand -hex 20)|" .env

# 3. 构建并启动（应用 + MySQL 两个容器）
docker compose -f docker-compose.standalone.yml up -d --build

# 4. 验证
docker compose -f docker-compose.standalone.yml ps
curl -s http://127.0.0.1:18090/api/health
curl -s http://127.0.0.1:18090/api/setup/status   # {"initialized":false,...} = 等待初始化
```

访问 **http://192.0.2.100:18090** → 自动进入 `/setup`，创建第一个管理员即可（之后系统初始化完成，接口关闭）。

| 组成 | 说明 |
| --- | --- |
| `workgo-app` | 应用容器，端口 `18090 -> 4000`，非 root 运行 |
| `workgo-mysql` | MySQL 8.4 容器，仅内网可见（不映射宿主机端口），`utf8mb4` |
| 卷 `workgo_mysql` | 数据库数据（删掉 = 清空数据库重新初始化） |
| 卷 `workgo_uploads` | 附件文件 |
| 网络 `workgo-net` | 仅这两个容器使用 |

常用运维：

```bash
cd ~/apps/workgo
docker compose -f docker-compose.standalone.yml ps
docker compose -f docker-compose.standalone.yml logs -f --tail=100 app
docker compose -f docker-compose.standalone.yml restart app
docker compose -f docker-compose.standalone.yml up -d --build      # 升级（保留数据卷）
docker compose -f docker-compose.standalone.yml down               # 停止（保留卷）
docker compose -f docker-compose.standalone.yml down -v            # ⚠️ 连 MySQL 数据一起删，回到空库
```

> 清空数据库重来：`docker compose -f docker-compose.standalone.yml down -v`，再 `up -d --build`，刷新页面就会回到初始化向导。

---

## Docker 部署（192.0.2.200，复用 1Panel MySQL）

> 旧部署方式，保留作多机参考；项目现已迁移到 [192.0.2.100 的独立 compose](#docker-独立部署自带-mysql推荐-192002100)。

适用场景：1Panel 宿主机，复用机器上已有的 MySQL 容器（不自带数据库）。

### 架构

```text
浏览器 ──> [可选 Nginx:80/443] ──> workgo-app:18090 ──> 1panel-network ──> mysql:3306（1Panel 现有容器，库 workgo）
                                  └─ 静态资源 /app/public（前端构建产物）
                                  └─ 命名卷 workgo_uploads:/app/data/uploads（附件）
```

应用容器**不自带 MySQL**：数据库复用服务器上 1Panel 的 mysql 容器，应用通过外部网络 `1panel-network` 内的 DNS 名 `mysql` 连接。

### 首次部署

```bash
# 0. 把项目放到服务器（示例 /opt/workgo）
cd /opt/workgo

# 1. 准备环境变量
cp .env.example .env
#   必改：
#     JWT_SECRET=$(openssl rand -hex 32)  填进 .env
#     MYSQL_HOST=mysql、MYSQL_PORT=3306、MYSQL_USER=workgo、
#     MYSQL_PASSWORD=change-me-db-password、MYSQL_DATABASE=workgo
#   其余保持默认（PUBLIC_DIR=/app/public、UPLOAD_DIR=/app/data/uploads 由 compose 固定）

# 2. 确认外部网络与 MySQL 容器（1Panel 已创建，缺一不可）
sudo docker network ls | grep 1panel-network
sudo docker network inspect 1panel-network --format '{{range .Containers}}{{.Name}} {{end}}'
#   正常应能在列表里看到 1Panel 的 mysql 容器

# 3. 构建并启动（需要 sudo）
sudo docker compose up -d --build

# 4. 查看日志与健康状态
sudo docker compose logs -f --tail=100 workgo
sudo docker compose ps
sudo docker inspect --format '{{.State.Health.Status}}' workgo-app   # healthy
```

首次启动时应用会自动重试等待数据库（最多约 60 秒）并按 `schema.sql` 建表。**数据库为空时会进入 `/setup` 初始化向导**（见[首次初始化](#首次初始化数据库未初始化时)）；只有 `SEED_DEMO=true` 时才会跳过向导写入演示数据。

### 访问

- 应用地址：<http://192.0.2.200:18090>
- 健康检查：`curl -s http://192.0.2.200:18090/api/health` → `{"ok":true,"service":"workgo",...}`

### 日常运维

```bash
sudo docker compose logs -f --tail=100 workgo   # 跟踪日志
sudo docker logs workgo-app                     # 等价：容器名固定为 workgo-app
sudo docker compose restart workgo              # 重启（保留卷）
sudo docker compose up -d --build               # 改代码后重建升级（保留卷）
sudo docker compose down                        # 停止并删除容器（保留命名卷 workgo_uploads）
sudo docker compose down -v                     # ⚠️ 连命名卷一起删除，附件会丢，慎用
```

容器特性（由 `Dockerfile` / `docker-compose.yml` 提供）：

- 多阶段构建：前端在 builder 阶段 `npm install && npm run build`，运行镜像不含前端源码与 devDependencies；
- 运行时以非 root 用户 `node` 运行，仅暴露 4000，宿主机映射 18090；
- `restart: always`，健康检查复用镜像内 `HEALTHCHECK`（`wget` 打 `/api/health`）；
- 日志按 json-file 轮转（单文件 10MB，保留 3 个）；
- 附件持久化在命名卷 `workgo_uploads`（固定卷名，便于备份）。

### 可选：Nginx 反向代理

如需域名/HTTPS，可使用 [`deploy/nginx-workgo.conf.example`](deploy/nginx-workgo.conf.example)：反代到 `127.0.0.1:18090`，`client_max_body_size 100m`，并透传 `Host` / `X-Real-IP` / `X-Forwarded-For` / `X-Forwarded-Proto`。1Panel 用户可直接在「网站 → 反向代理」里粘贴对应配置。

---

## 首次初始化（数据库未初始化时）

**空库首次访问不会直接进入登录页**：应用启动时自动建表后检测 `users` 表是否为空，为空则所有受保护页面自动跳转到 `/setup` 初始化向导。

向导只允许执行一次，创建**第一个管理员账号**：

| 字段 | 规则 |
| --- | --- |
| 管理员账号 | 2–32 位字母/数字/下划线/连字符，唯一 |
| 显示名称 | 必填，页面与工单署名的名字 |
| 邮箱 | 可选，仅展示 |
| 密码 / 确认密码 | 至少 8 位，两次一致 |

提交成功后直接签发登录 Cookie 并以管理员身份进入工单队列，同时 `/api/setup` 永久关闭（再次调用返回 `409 系统已经初始化`）。

```
浏览器首次打开任意页面
   │  后端 users 表为空 → initialized=false
   ▼
/setup 初始化向导 ──创建管理员──> 自动登录 ──> /tickets
   │
   └─ users 表已有数据 → 自动跳到 /login
```

初始化完成后，管理员可在「设置 → 系统设置」的「用户管理」里继续创建**普通用户**或其他管理员，并支持改角色、停用/启用、重置密码、删除账号；系统会阻止「停用/删除最后一名启用管理员」和「操作当前登录账号」。

> 首次初始化要求数据库**已存在**（1Panel 里建好库），但**不需要手动建表**：`CREATE TABLE IF NOT EXISTS` 由服务启动时执行。

---

## 演示账号（SEED_DEMO=true）

> 仅当 `SEED_DEMO=true` 且 `users` 表为空时自动创建（仅本地开发/演示用）。正式部署保持 `SEED_DEMO=false`，在 `/setup` 创建自己的管理员账号。当前线上实例（http://192.0.2.100:18090）是空库，**没有**写入这些演示账号，登录页也不再展示演示账号。

首次启动（`users` 表为空且 `SEED_DEMO=true`）自动创建：

| 用户名 | 密码 | 角色 | 显示名 | 说明 |
| --- | --- | --- | --- | --- |
| `admin` | `Admin@2026` | `admin` 管理员 | 秦墨 | 全量工单管理 |
| `li` | `Agent@2026` | `user` 用户 | 李工 | 提交工单 / 处理指派给自己的工单 |
| `wang` | `Agent@2026` | `user` 用户 | 王工 | 提交工单 / 处理指派给自己的工单 |
| `zhang` | `User@2026` | `user` 用户 | 张小明 | 提交工单 / 处理指派给自己的工单 |
| `chen` | `User@2026` | `user` 用户 | 陈静 | 提交工单 / 处理指派给自己的工单 |

> 安全提示：以上为演示账号，正式使用请登录后通过数据库修改密码哈希（`bcryptjs`）或删库重新 `seed`，并务必替换 `.env` 中的 `JWT_SECRET`。`SEED_DEMO=false` 时不会写入演示数据。

---

## 设置与通知

侧栏「设置」下分两个页面：**用户设置**（所有人）与**系统设置**（仅管理员，直接输入 `/settings/system` 会被重定向回工单页）。

### 用户设置 `/settings/profile`

- **账号资料**：用户名（登录用，2–32 位，可改，唯一）、昵称（工单署名）、邮箱（邮件通知收件地址）
- **修改密码**：填写当前密码 + 新密码两次确认（≥8 位）
- **通知渠道**：
  - **Bark**：填设备 Key 或自建服务的完整地址（`https://api.day.app/<key>`），可点「发送测试」立即验证
  - **Email**：发送到上面的邮箱；SMTP 服务器由管理员在系统设置里配置，未配置时页面会提示通道不可用

通知触发规则（只推给相关人，**内部备注不推送**）：

| 事件 | 推送给 |
| --- | --- |
| 新工单提交 | 系统设置里指定的**默认处理人**（工单会自动指派给他；未设置则不自动指派也不推送；处理人就是提交人本人时也会推「已创建」） |
| 工单被指派 | 被指派的用户 |
| 工单状态变更 | 提交人 + 处理人（操作者本人除外） |
| 工单有新回复 | 对方（提交人 ↔ 处理人） |

推送失败只写服务端日志，不影响业务接口返回；两个渠道各自独立开关。

### 系统设置 `/settings/system`（仅管理员）

- **用户管理**：新建账号（角色 `admin` / `user`）、改角色、停用/启用、重置密码、删除账号
  - 已产生工单/回复/附件/事件记录的账号**不能物理删除**（返回 `409`，请改用「停用」）
  - 不能停用或删除当前登录账号；不能动最后一名启用的管理员
- **工单路由**：设置「新工单默认处理人」——新提交的工单会自动指派给他，并按他的 Bark / Email 渠道推送提醒；留空则不自动指派（也不推送）
- **SMTP 服务器**：地址、端口、加密方式（STARTTLS / SSL / 不加密）、登录账号、密码（保存后不明文回显，可勾选清除）、发件人名称、发件邮箱、启用开关；保存后可填收件邮箱**发送测试邮件**
- **服务器信息**（只读）：应用版本、Node 版本、连续运行时长、数据库地址与库名、账号 / 工单 / 回复数量

常见服务商填法：QQ 邮箱 `smtp.qq.com` + `587` + STARTTLS（密码用授权码）；163 邮箱 `smtp.163.com` + `465` + SSL；企业邮箱按服务商文档。

---

## 数据库表结构

全部由 `server/src/schema.sql` 在启动时自动创建（库本身需要先存在），六张表：

| 表 | 作用 | 主要字段 |
| --- | --- | --- |
| `users` | 用户与角色 | `id`、`username`（唯一）、`password_hash`（bcrypt）、`display_name`、`role`（`admin`/`user`）、`email`、`active`、`bark_key`、`bark_enabled`、`email_notify`、`created_at` |
| `tickets` | 工单主表 | `id`、`ticket_no`（`WO-000123`）、`title`、`description`、`category`（网络/硬件/软件/账号权限/其他）、`priority`（`low`/`normal`/`high`/`urgent`）、`status`（`new`/`accepted`/`processing`/`resolved`/`closed`）、`reporter_id`、`assignee_id`、`created_at`、`updated_at`、`resolved_at`、`closed_at` |
| `comments` | 回复与内部备注 | `id`、`ticket_id`、`user_id`、`body`、`is_internal`（1 = 仅处理人可见的内部备注）、`created_at` |
| `attachments` | 附件元数据 | `id`、`ticket_id`、`comment_id`、`original_name`（原始文件名）、`stored_name`（落盘文件名）、`mime`、`size`、`uploaded_by`、`created_at` |
| `ticket_events` | 工单时间线 | `id`、`ticket_id`、`actor_id`、`type`（`created`/`assigned`/`status`/`priority`/`comment`/`attachment`）、`detail`、`created_at` |
| `app_settings` | 系统设置键值 | `setting_key`（主键，如 `smtp_host`、`smtp_pass`）、`setting_value`、`updated_at` |

附件文件本身不存数据库：落盘到 `UPLOAD_DIR`（容器内 `/app/data/uploads`，命名卷 `workgo_uploads`），`attachments.stored_name` 记录实际文件名。

状态流转（管理员或该工单的处理人可操作，由后端 `STATUS_FLOW` 校验；提交人只能关闭自己的工单）：

| 当前状态 | 可流转到 |
| --- | --- |
| `new` 新建 | `accepted`、`processing`、`closed` |
| `accepted` 已受理 | `new`、`processing`、`resolved`、`closed` |
| `processing` 处理中 | `accepted`、`resolved`、`closed` |
| `resolved` 已解决 | `closed`、`processing` |
| `closed` 已关闭 | `new`（重新打开） |

流转到 `resolved` 会写入 `resolved_at`，流转到 `closed` 会写入 `closed_at`；退回其它状态时两者清空。

---

## API 一览

统一前缀 `/api`，除 `/api/health` 外均需登录（Cookie `wg_session`）。返回 JSON；分页参数 `page`、`pageSize`（默认 20，上限 100）。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/setup/status` | **无鉴权**：`{initialized, userCount}`，SPA 据此决定进初始化向导还是登录页 |
| `POST` | `/api/setup` | **仅空库可用**：创建第一个管理员（`{username, display_name, password, password_confirm, email}`）并直接登录；已初始化返回 `409` |
| `POST` | `/api/auth/login` | 登录（`{username, password}`），成功后写入 httpOnly Cookie |
| `POST` | `/api/auth/logout` | 退出登录，清除 Cookie |
| `GET` | `/api/auth/me` | 当前登录用户 + 当前视角的待受理/处理中/已完成计数 |
| `GET` | `/api/tickets` | 工单列表；支持 `status`、`priority`、`category`、`q`、`assignee`（`me`/`none`/用户 id）、`scope`（`mine`/`open`）、`page`、`pageSize` |
| `POST` | `/api/tickets` | 新建工单（`{title, description, category, priority}`），自动生成 `WO-xxxxxx` 编号 |
| `GET` | `/api/tickets/:id` | 工单详情：主信息 + 回复 + 附件 + 事件时间线 + 当前用户权限 |
| `PATCH` | `/api/tickets/:id` | 更新工单：`status`（按状态机）、`priority`、`assignee_id`、`title`、`description`、`category` |
| `DELETE` | `/api/tickets/:id` | 管理员：删除工单（回复、附件、动态一并删除，附件文件同步清理） |
| `POST` | `/api/tickets/:id/comments` | 添加回复（`{body, is_internal}`；`is_internal` 仅管理员/该工单处理人生效） |
| `POST` | `/api/tickets/:id/attachments` | 上传附件（multipart，字段名 `file`；上限 `MAX_UPLOAD_MB`） |
| `GET` | `/api/tickets/:id/attachments/:attachmentId` | 下载附件（`Content-Disposition: attachment`） |
| `GET` | `/api/users` | 在职用户列表（只看不改） |
| `GET` | `/api/admin/users` | 管理员：账号列表（含工单数/在办数） |
| `POST` | `/api/admin/users` | 管理员：创建账号（`{username, password, display_name, role, email}`） |
| `PATCH` | `/api/admin/users/:id` | 管理员：修改显示名/角色/停用启用/重置密码；保护最后一名启用管理员 |
| `DELETE` | `/api/admin/users/:id` | 管理员：删除账号（已产生工单/记录时返回 409，需改用停用） |
| `GET` | `/api/settings/profile` | 个人资料 + 通知渠道 + SMTP 是否可用 |
| `PATCH` | `/api/settings/profile` | 改用户名/昵称/邮箱/密码/Bark key/两个通知开关 |
| `POST` | `/api/settings/profile/test-bark` | 发送一条 Bark 测试推送 |
| `GET` | `/api/settings/system` | 管理员：SMTP 配置（密码不回显）+ 用户列表 + 服务器信息 |
| `PATCH` | `/api/settings/system` | 管理员：保存 SMTP 配置（`smtp` 对象，密码留空则不改）与 `default_assignee_id`（新工单默认处理人，`null` 取消） |
| `POST` | `/api/settings/system/test-email` | 管理员：发送 SMTP 测试邮件 |
| `GET` | `/api/stats` | 数据看板：状态/优先级/分类分布、14 天新建与解决曲线、平均解决时长、用户负载 |
| `GET` | `/api/meta` | 元数据：分类、状态、优先级选项与当前用户 |
| `GET` | `/api/health` | 健康检查（无鉴权），供 Docker `HEALTHCHECK` 使用 |

错误响应统一为 `{"error": "中文提示"}`：`400` 参数错误、`401` 未登录/失效、`403` 无权限、`404` 不存在、`413` 附件超限、`500` 服务端异常。

---

## 角色与权限

角色只有两种：**`admin` 管理员** 与 **`user` 用户**。

| 角色 | 可见范围 | 可做操作 |
| --- | --- | --- |
| `user` 用户 | 自己提交的 + 指派给自己的工单 | 新建工单、回复、上传/下载附件；作为**处理人**时可变更状态（按状态机）、调整优先级、改标题/描述/分类、写内部备注；可关闭自己提交的工单 |
| `admin` 管理员 | 全部工单 + 设置 | 与用户相同，另可**指派工单**、**删除工单**、管理账号（增删/改角色/重置密码，`/api/admin/*`）与 SMTP 配置（`/api/settings/system`） |

要点：

- 指派工单**只有管理员**能做；普通用户不能给自己或别人改指派；
- 普通用户只能看到「自己提交的」和「指派给自己的」工单，其它工单详情返回 404；
- 工单关闭后普通用户不能再回复，只有管理员可以重新打开（`closed → new`）；
- 内部备注（`comments.is_internal=1`）只有管理员和该工单处理人可见，提交人看不到；
- 附件下载同样受可见范围限制（非本人、非处理人且非管理员返回 404）；
- 历史数据迁移：旧的 `agent` / `reporter` 角色在升级时自动映射为 `user`（服务启动时执行一次）。
- 认证 Cookie 为 httpOnly（前端 JS 不可读），7 天有效；`COOKIE_SECURE=false` 用于内网 HTTP。

---

## 数据备份与恢复

### 1. 数据库（1Panel MySQL 容器）

先确认 MySQL 容器名（1Panel 的容器名通常带 `mysql` 字样）：

```bash
sudo docker ps --format '{{.Names}}' | grep -i mysql
```

备份（在服务器上执行，导出到当前目录）：

```bash
sudo docker exec <mysql容器名> sh -c \
  'mysqldump -uworkgo -pchange-me-db-password --single-transaction \
   --default-character-set=utf8mb4 --routines --triggers workgo' \
  > workgo-$(date +%F).sql
```

恢复：

```bash
sudo docker exec -i <mysql容器名> sh -c \
  'mysql -uworkgo -pchange-me-db-password --default-character-set=utf8mb4 workgo' \
  < workgo-2026-01-01.sql
```

### 2. 附件（命名卷）

```bash
# 备份（卷名固定为 workgo_uploads）
sudo docker run --rm -v workgo_uploads:/data -v "$PWD":/backup alpine \
  tar czf /backup/workgo-uploads-$(date +%F).tar.gz -C /data .

# 恢复
sudo docker run --rm -v workgo_uploads:/data -v "$PWD":/backup alpine \
  tar xzf /backup/workgo-uploads-2026-01-01.tar.gz -C /data
```

建议把 `.sql` 与 `.tar.gz` 一起定期拉回本地/对象存储；数据库与附件必须成对备份（附件记录在 `attachments` 表里）。

---

## 排障

**1. 容器起不来 / 一直重启，日志里反复 `failed to start` 或 MySQL 连接错误**

```bash
sudo docker compose logs --tail=200 workgo
sudo docker network inspect 1panel-network --format '{{range .Containers}}{{.Name}} {{end}}'
```

- 确认 1Panel 的 mysql 容器确实在 `1panel-network` 里（不在网络里则 DNS 名 `mysql` 解析不到）；
- 确认 `.env` 的 `MYSQL_HOST=mysql`、端口 3306、账号/密码/库名与 1Panel 中一致；
- 密码里不要带引号，`env_file` 不做 shell 展开；
- 应用启动会等待数据库最多约 60 秒，`start-period=60s`，`docker compose ps` 里短暂显示 `starting` 属正常。

**2. 页面 404 / 打开是 JSON 而不是界面**

```bash
sudo docker exec workgo-app ls -la /app/public        # 应看到 index.html、assets/
sudo docker compose exec workgo env | grep PUBLIC_DIR # 应为 /app/public
```

镜像里 `/app/public` 来自 builder 阶段的 `web/dist`；本地构建失败（如前端依赖装不上）会导致目录为空，重新 `sudo docker compose build --no-cache workgo` 看构建日志。

**3. 端口被占用 / 访问不通**

```bash
sudo ss -lntp | grep 18090     # 确认 18090 空闲
curl -s http://127.0.0.1:18090/api/health
```

若 Docker 宿主机防火墙/安全组限制，放行 18090（或只放行 Nginx 的 80/443，应用端口仅本机监听）。

**4. 附件上传报 413 / 上传失败**

- 应用侧上限 `MAX_UPLOAD_MB`（默认 10MB）；
- 前面套了 Nginx 时，`client_max_body_size` 必须 ≥ 该值（示例 100m）；
- 反代链路超时：上传大文件时加大 `proxy_read_timeout`。

**5. 附件上传报 500，日志出现 `EACCES: permission denied, open '/app/data/uploads/...'`**

命名卷首次挂载时若属主为 root（个别 Docker 版本不会继承镜像内目录属主），非 root 的 `node` 进程无法写入。一次性修复（数据不会变，只是改属主，之后重建容器不再出现）：

```bash
sudo docker run --rm -v workgo_uploads:/data alpine chown -R 1000:1000 /data
sudo docker compose restart workgo
```

镜像内已预建 `/app/data/uploads` 并 `chown node`（附 `.keep` 占位文件，便于命名卷首次挂载时继承属主）；若首次部署后上传即报 EACCES，按上面命令修一次即可。

**6. 登录后立刻退出 / 提示登录已失效**

- `JWT_SECRET` 为空或重建容器时被更换（修改 `.env` 后需 `sudo docker compose up -d` 让容器重建，之后旧 Cookie 全部失效，重新登录即可）；
- 通过 HTTPS 反向代理访问时，若设置了 `COOKIE_SECURE=true`，必须保证外部确实是 HTTPS。

**7. 时间/时区不对**

数据库时间来自 MySQL 的 `NOW()`，以 MySQL 容器时区为准；应用容器默认 UTC。若展示时间相差数小时，统一 1Panel MySQL 容器与应用容器的时区（例如给 compose 增加 `TZ: Asia/Shanghai` 环境变量并重建容器）。

**8. 常用诊断命令**

```bash
sudo docker compose ps
sudo docker inspect --format '{{.State.Health.Status}}' workgo-app
sudo docker inspect --format '{{json .NetworkSettings.Networks}}' workgo-app
sudo docker compose logs --tail=200 workgo
sudo docker exec -it workgo-app sh            # 进容器排查（node 用户）
```

---

## 界面预览

| 首次初始化（空库） | 登录 |
| --- | --- |
| ![首次初始化](docs/screenshots/06-setup.png) | ![登录](docs/screenshots/01-login.png) |

| 工单队列 | 工单详情 |
| --- | --- |
| ![工单队列](docs/screenshots/02-queue.png) | ![工单详情](docs/screenshots/03-detail.png) |

| 用户设置 | 系统设置（管理员） |
| --- | --- |
| ![用户设置](docs/screenshots/08-profile.png) | ![系统设置](docs/screenshots/09-system.png) |

| 数据看板 | 移动端（<= 900px） |
| --- | --- |
| ![数据看板](docs/screenshots/04-dashboard.png) | ![移动端](docs/screenshots/05-mobile.png) |

移动端（<= 900px）自动切换为顶部图标导航与两行式工单卡片：

![移动端](docs/screenshots/05-mobile.png)

> 截图为演示数据视图；当前线上实例为 **http://192.0.2.100:18090**（空库启动，首次访问进入 /setup 初始化向导）。

---

## 许可证

本项目采用 [Apache License 2.0](LICENSE) 许可，版权归 **qichen-studio** 所有（Copyright 2026 qichen-studio）。

- 完整条款见 [`LICENSE`](LICENSE)
- 版权与归属声明见 [`NOTICE`](NOTICE)

你也可以在遵守许可证的前提下自由使用、修改和再分发本项目；再分发时请保留 `LICENSE` 与 `NOTICE` 文件，并在修改过的文件中注明更改。
