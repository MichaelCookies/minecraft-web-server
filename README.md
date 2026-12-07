# Minecraft Web Server

面向 Minecraft 私人与社群联机服的轻量全栈站点与管理控制台。基于 **Vue 3 + 原生语义 HTML + 双主题包引擎（麦块像素 / 现代质感）+ Node.js HTTP API + MySQL** 构建，零重型 UI 框架依赖，开箱支持双服（Java服 / 基岩服）状态展示、24 小时在线趋势图、网盘整合包与启动器目录协议、Markdown 技术文章以及多角色管理后台。

## 核心特性

- **开箱即用双模式状态源**：未配置远端采集地址时自动启用内置本地模拟场景（`fixture`），拉取代码后无需外部 Minecraft 服务器即可完整运行、预览与二次开发；配置 `PUBLIC_STATUS_URL` 后无缝切换实时状态采集与 24 小时环形采样趋势。
- **服务器详情与整合包分发（`/servers` & `/api/v1/packs.json`）**：支持地址与端口拆分复制、原生 SVG 24 小时在线曲线、网盘分享链接 + 提取码一键复制，同时兼容 `Micky Launcher` 整合包目录协议与 `ETag` `304` 协商缓存。
- **双主题包与独立语义图标库**：首帧同步注入 `@layer tokens`，内置「麦块像素」（正交硬边、立体浅键程、像素拼接剪影与 24×24 纯正交像素图标库）与「现代质感」（HCT 感知均匀色阶、同心圆角与 MDI 矢量图标库）两组 3+3 对称主题包，支持自动/浅色/深色无缝切换。
- **技术文章与图片管理（`/articles`）**：支持 GFM 表格、服务端 `highlight.js` 双主题代码高亮、`sanitize-html` XSS 净化与 PNG/JPEG/GIF/WebP 文件头魔数校验上传。
- **8 栏管理控制台（`/admin`）**：涵盖站点文案、公告、文章写作台、整合包网盘配置、外观、首页区块排序与采样周期、受邀账号与多主体审计时间线、受保护游戏服运维面板（默认运行于零凭据内存沙盒）。

---

## 快速开始（克隆后本地运行与构建）

### 环境要求

- **Node.js** `>= 22`（含 `npm`）
- **MySQL 8.x**（Windows 环境若已在 `.local/mysql` 放置便携版则由脚本在 `3307` 端口自动拉起；也可通过 `npm run db:docker:up` 使用 Docker 启动本地开发库）

### 1. 安装依赖与配置本地环境变量

```bash
npm ci
cp .env.local.example .env.local
```

按需编辑 `.env.local`（已被 `.gitignore` 忽略，不会进入版本库）：

| 变量名 | 默认模板值 | 用途与修改说明 |
|---|---|---|
| `ADMIN_USERNAME` | `admin` | 首次建库时创建的初始管理员用户名 |
| `ADMIN_INITIAL_PASSWORD` | `dev-admin-password-change-me` | 首次建库管理员初始密码（至少 12 位，首次登录会提示修改） |
| `PUBLIC_STATUS_URL` | `http://mc.example.com/api/runtime` | 远端公开状态接口；保持 `example.com` 或留空时自动使用本地 `fixture` 模拟数据 |
| `OPS_OWNER_PLAYER` | `ServerOwner` | 白名单面板中受保护不可移除的服主 Minecraft 游戏名 |
| `APP_ALLOWED_HOSTS` | `localhost:18080,127.0.0.1:18080,...` | 允许访问 API 的 `Host` / `Origin` 白名单 |

### 2. 启动开发服务、检查与生产构建

```bash
npm run dev               # 启动本地 MySQL + API (18081) + Vite 热更新 (18080)
npm run check             # 全栈 TypeScript / Vue 静态类型检查
npm test                  # 运行全部单元测试（含架构边界、CSS 语法与 API 清单同步门禁）
npm run test:integration  # 运行隔离库（micky_game_world_test）集成测试
npm run build             # 生产环境前后端打包（输出至 dist/client 与 dist/server）
npm start                 # 运行打包后的生产 Node 服务
```

启动后访问：
- 公开首页：<http://127.0.0.1:18080/>
- 服务器运行详情与客户端下载：<http://127.0.0.1:18080/servers>
- 管理后台：<http://127.0.0.1:18080/admin>（登录后可在「页面文字」「整合包下载」「布局与状态源」中直接在线修改站点标题、联机地址 `mc.example.com`、备案号与网盘链接，无需改代码重新编译）

---

## 生产容器部署（Docker Compose）

`deploy/compose.yaml` 编排三层隔离容器：`web`（Nginx 反向代理与安全响应头）、`app`（Node.js 生产服务与静态资源）、`mysql`（内网数据库）。

### 首次部署

```bash
cp deploy/.env.example deploy/.env
# 编辑 deploy/.env：替换数据库密码、ADMIN_INITIAL_PASSWORD、APP_ALLOWED_HOSTS（实际域名或公网 IP）与 PUBLIC_STATUS_URL
docker compose --env-file deploy/.env -f deploy/compose.yaml up -d --build
```

### 日常滚动更新与备份

```bash
# 1. 备份生产数据库（默认保留最近 14 份压缩归档于 backups/）
cd deploy && ./backup-db.sh

# 2. 拉取或通过裸仓库钩子检出最新代码后，重建应用容器并重载 Nginx
docker compose --env-file deploy/.env -f deploy/compose.yaml up -d --build
docker compose --env-file deploy/.env -f deploy/compose.yaml restart web
```

---

## 目录与文档索引

| 路径 | 说明 |
|---|---|
| `shared/` | 前后端共享 Zod 数据契约、HCT 主题编译器与 API 自描述清单 |
| `server/` | Node.js HTTP 路由、MySQL 数据仓储、Markdown 净化管线与受控运维适配层 |
| `src/` | Vue 3 页面、原生语义组件、双主题独立图标库（`src/icons/`）与分层样式表（`src/styles/`） |
| `deploy/` | `Dockerfile`、`compose.yaml`、`nginx.conf` 与数据库备份脚本 |
| `docs/reference/WEB_API.md` | 网站全量 41 个 HTTP 接口速查表（与 `GET /api/describe` 1:1 同步校验） |
| `docs/reference/CLOUD_CONTROL_API.md` | 可选云端游戏实例采集与内网控制通道协议说明 |

---

## 开源许可

本项目源代码基于 [MIT License](./LICENSE) 开放许可。第三方开源依赖声明见站内 `/terms?tab=licenses` 页面。
