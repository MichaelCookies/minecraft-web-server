# 主站 HTTP API 速查表 · v1

本文件是 Minecraft Web Server 主站后端（`server/`）的规范性 HTTP 接口契约，与可执行清单 [api-manifest.ts](../../shared/api-manifest.ts) 及防漂移单元测试 `tests/unit/api-manifest.test.ts` 保持严格同步。云端宿主机底层容器协议另见 [CLOUD_CONTROL_API.md](./CLOUD_CONTROL_API.md)。

---

## 零、全局传输、鉴权与并发规则

1. **Host 与 Origin 白名单**：
   - 所有 `/api/*` 与 `/healthz` 请求均校验 `Host` 请求头（由 `APP_ALLOWED_HOSTS` 配置）；携带 `Origin` 头时同步校验来源主机，不匹配直接返回 `403`。
2. **四级权限模型（表中「权限」列）**：
   - `public`：匿名只读接口，仅接受 `GET` / `HEAD`。
   - `token`：匿名可调用的写接口（如登录、登出），必须携带当前进程签发的 `X-Workspace-Token` 请求头。
   - `user`：要求有效 `HttpOnly` 会话 Cookie（`mc_session`）；非 `GET/HEAD` 请求同时要求 `X-Workspace-Token`。允许处于 `mustChangePassword=true` 状态的账号调用改密接口。
   - `admin`：要求角色为 `admin` 且 `mustChangePassword=false`、`disabled=false` 的有效会话 Cookie；非 `GET/HEAD` 请求同时要求 `X-Workspace-Token`。
3. **写保护令牌透明续期**：
   - 后端进程重启后旧 `X-Workspace-Token` 失效并返回 `403`（`details.code = "INVALID_WORKSPACE_TOKEN"`）。前端请求管线 `src/lib/api.ts` 自动重拉 `GET /api/session` 并透明重放一次原请求。
4. **乐观锁并发控制（`revision`）**：
   - 配置文档（`site / posts / settings / layout / packs`）使用 UUID `revision`；技术文章使用递增整数 `revision`。版本不匹配统一返回 `409`，前端提示刷新合并，禁止静默覆盖。
5. **统一错误响应结构**：
   - 参数校验失败（`400`）：`{ "error": "提交内容没有通过校验", "issues": [{ "path": "...", "message": "..." }] }`
   - 业务或权限异常（`401 / 403 / 404 / 409 / 413 / 415 / 429`）：`{ "error": "中文可读说明", "details"?: ... }`
   - 未捕获内部错误（`500`）：`{ "error": "服务暂时无法完成这项操作" }`

---

## 一、探针与自描述

| 方法 | 路径 | 权限 | 入参 | 成功响应 | 说明与约束 |
|---|---|---|---|---|---|
| `GET` | `/healthz` | `public` | 无 | `{ ok: true, database: 'mysql' }` | 容器与本地开发启动就绪探针 |
| `GET` | `/api/describe` | `public` | 无 | `{ protocol: 1, endpoints: [...] }` | 程序可读的完整接口清单，与本表同源 |

## 二、会话与鉴权

| 方法 | 路径 | 权限 | 入参 | 成功响应 | 说明与约束 |
|---|---|---|---|---|---|
| `GET` | `/api/session` | `public` | 无 | `{ token: string, runtime: 'mysql-v1' }` | 签发 `X-Workspace-Token`，不返回任何账号敏感字段 |
| `GET` | `/api/auth/me` | `public` | 无 | `{ principal: Principal \| null }` | 返回 `{ accountId, username, role, mustChangePassword }` 或 `null` |
| `POST` | `/api/auth/login` | `token` | `{ username, password }` | `{ principal: Principal }` | 10 分钟内同一 `IP\|账号` 连续失败 5 次锁定 15 分钟（`429`）；成功写入 8h `HttpOnly` Cookie |
| `POST` | `/api/auth/logout` | `token` | 无 | `{ ok: true }` | 删除服务端 `sessions` 记录并清空浏览器 Cookie |
| `POST` | `/api/auth/password` | `user` | `{ password }` | `{ ok: true }` | 新密码至少 12 字符且不能与原密码相同；成功后清退该账号全部会话，需重新登录 |

## 三、工作台配置与实时推送

| 方法 | 路径 | 权限 | 入参 | 成功响应 | 说明与约束 |
|---|---|---|---|---|---|
| `GET` | `/api/workspace` | `public` | 无 | `Overview` | 含 `content`、`posts`（匿名仅返回已发布）、`settings`、`layout`、`packs` |
| `GET` | `/api/events` | `public` | 无 | `text/event-stream` | 首帧推 `ready`，20s 心跳；配置/公告/整合包变更推 `change`，文章变更推 `articles-change` |
| `PUT` | `/api/site` | `admin` | `{ value: SiteContent, revision }` | `Revisioned<SiteContent>` | 更新站点文案表，冲突返回 `409`，写入 `audit_log` |
| `PUT` | `/api/posts` | `admin` | `{ value: Post[], revision }` | `Revisioned<Post[]>` | 更新公告集合（含草稿与发布态），冲突返回 `409` |
| `PUT` | `/api/settings` | `admin` | `{ value: Settings, revision }` | `Revisioned<Settings>` | 校验 `staleSeconds >= pollSeconds * 2`，保存后触发运行态重采样 |
| `PUT` | `/api/layout` | `admin` | `{ value: Layout, revision }` | `Revisioned<Layout>` | 更新首页区块显隐与排序，区块 ID 不可重复 |

## 四、服务器运行态与 24h 历史

| 方法 | 路径 | 权限 | 入参 | 成功响应 | 说明与约束 |
|---|---|---|---|---|---|
| `GET` | `/api/runtime` | `public` | `?interval=秒`（可选） | `{ data: Snapshot \| null, source, versions }` | `live` 模式按采样间隔缓存上游快照并附带基岩最新正式版号；`fixture` 模式返回指定模拟场景 |
| `GET` | `/api/runtime/history` | `public` | 无 | `{ points: RuntimeHistoryPoint[], source }` | 返回最近 24 小时分钟级历史点（时间、活跃服、在线人数、CPU、内存），供 `/servers` 绘制趋势线 |

## 五、技术文章与媒体资源

| 方法 | 路径 | 权限 | 入参 | 成功响应 | 说明与约束 |
|---|---|---|---|---|---|
| `GET` | `/api/articles` | `public` | `?tag=&includeDrafts=0\|1` | `{ items, tags }` | `includeDrafts=1` 仅对管理员生效；按 `pinned DESC, updatedAt DESC` 排序 |
| `GET` | `/api/articles/:slug` | `public` | 路径 `slug` | `ArticleDetail` | 返回经 `sanitize-html` 净化的 HTML 与 `h2/h3` 目录数组（命中 64 条目 LRU 缓存） |
| `POST` | `/api/articles/preview` | `admin` | `{ bodyMd }` | `{ html, toc }` | 写作台实时渲染预览，不修改数据库 |
| `POST` | `/api/articles` | `admin` | `ArticleCreateInput` | `ArticleDetail`（`201`） | `slug` 唯一（冲突返回 `409`）；摘要留空时自动截取纯文本前 500 字 |
| `PUT` | `/api/articles/:id` | `admin` | `ArticleUpdateInput` | `ArticleDetail` | 要求整数 `revision` 匹配（冲突返回 `409`），更新后刷新渲染缓存 |
| `DELETE` | `/api/articles/:id` | `admin` | 路径 `id` | `{ ok: true }` | 删除文章并驱逐对应 LRU 缓存，广播 `articles-change` |
| `POST` | `/api/media` | `admin` | 原始图片二进制流 | `{ url, mime, size }`（`201`） | 仅接受 PNG/JPEG/GIF/WebP 魔数，单文件 `<= 5 MiB`，拒绝 SVG（`415`） |
| `GET` | `/api/media/:yyyyMm/:filename` | `public` | 路径 `yyyyMm`, `filename` | 图片二进制流 | 严格校验 `^\d{6}$` 与 UUID 文件名防目录穿越，返回 1 年 `immutable` 缓存头 |

## 六、启动器联动与整合包网盘分发

| 方法 | 路径 | 权限 | 入参 | 成功响应 | 说明与约束 |
|---|---|---|---|---|---|
| `GET` | `/api/packs` | `public` | `If-None-Match`（可选） | `PackCatalogDocument` | 顶层 `packs` 数组 100% 兼容 `Micky Launcher`，扩展网盘平台、提取码、SHA-256 与启动器下载信息；命中 `ETag` 返回 `304` |
| `GET` | `/api/v1/packs.json` | `public` | `If-None-Match`（可选） | `PackCatalogDocument` | `GET /api/packs` 的静态路径别名，便于启动器配置文件直接填写 `.json` 地址 |
| `PUT` | `/api/packs` | `admin` | `{ value: PackCatalogDocument, revision }` | `Revisioned<PackCatalogDocument>` | 乐观锁保存整合包版本目录与网盘提取码，广播 `change`（`kind: "packs"`） |

## 七、账号管理、通知与审计日志

| 方法 | 路径 | 权限 | 入参 | 成功响应 | 说明与约束 |
|---|---|---|---|---|---|
| `GET` | `/api/notices` | `admin` | 无 | `Notice[]` | 仅在实时状态源当前处于活跃故障且未确认时返回告警，恢复正常后自动消警 |
| `POST` | `/api/notices` | `admin` | `{ acknowledge?: string }` | `{ ok: true, acknowledged: true }` 或 `{ delivery: 'disabled-in-v1' }` | 传入 `acknowledge` 时记录管理员已读消警；不传时保留外部通知占位响应 |
| `GET` | `/api/admin/accounts` | `admin` | 无 | `{ accounts: AccountSummary[] }` | 返回 ID、用户名、角色、停用态、待改密标志与创建/更新时间，永不返回 `salt` / `password_hash` |
| `POST` | `/api/admin/accounts` | `admin` | `{ username, role, initialPassword }` | `{ account: AccountSummary }`（`201`） | 不开放公开注册，仅由管理员创建受邀账号；初始密码 `>= 12` 位且默认 `mustChangePassword=true` |
| `PATCH` | `/api/admin/accounts/:id` | `admin` | `{ role?, disabled? }` | `{ account: AccountSummary }` | 停用账号时立即删除其全部活跃 `sessions`；拒绝停用或降级系统中最后一个活跃管理员（`400`） |
| `POST` | `/api/admin/accounts/:id/reset-password` | `admin` | `{ initialPassword }` | `{ ok: true }` | 重置密码并强制下次登录改密，清退目标账号全部活跃会话 |
| `GET` | `/api/admin/audit` | `admin` | `?limit=1..200`（默认 `50`） | `{ entries: AuditEntry[] }` | 按时间倒序返回最近审计记录（含操作账号用户名、动作名、详情与时间戳） |

## 八、游戏服受控运维代理与服务收口

> 本地开发环境未配置云端控制通道时，`ops` 域接口自动运行于内存沙盒模式（`provider: "mock"`），可完整联调 UI 交互且不接触任何云端凭据或线上实例。

| 方法 | 路径 | 权限 | 入参 | 成功响应 | 说明与约束 |
|---|---|---|---|---|---|
| `GET` | `/api/admin/ops/status` | `admin` | 无 | `OpsOverview` | 返回 `provider`（`mock` \| `cloud`）、当前选中实例、阶段与最近任务记录 |
| `POST` | `/api/admin/ops/jobs` | `admin` | `{ operation, target?, idempotencyKey? }` | `{ job: OpsJob }`（`202`） | 支持 `switch`（`java/bedrock/off`）、`restart`、`maintain`、`refresh-status`；记录审计日志 |
| `GET` | `/api/admin/ops/whitelist` | `admin` | 无 | `{ enabled: boolean, players, ownerPlayer }` | 读取 Java服账号白名单列表及当前受保护服主游戏名 |
| `POST` | `/api/admin/ops/whitelist` | `admin` | `{ name }` | `{ players }` | 校验 `^[A-Za-z0-9_]{3,16}$`，幂等添加白名单玩家并记录审计 |
| `DELETE` | `/api/admin/ops/whitelist/:player` | `admin` | 路径 `player` | `{ players }` | 移除指定白名单玩家并记录审计；`OPS_OWNER_PLAYER`（默认 `ServerOwner`）受保护不可移除（`403`） |
| `GET` | `/api/admin/ops/backups` | `admin` | 无 | `{ backups, keepLatest }` | 列出自动归档与已固化（`pinned`）存档版本、体积与创建时间 |
| `POST` | `/api/admin/ops/backups/pin` | `admin` | `{ filename, pinned, label? }` | `{ backup }` | 固化特定版本（免于 7 日滚动清理）或解除固化，校验安全文件名防注入 |
| `POST` | `/api/shutdown` | `admin` | 无 | `{ stopping: true }` | 延迟 50ms 优雅关闭当前 Node 服务进程 |
