/**
 * 主站 HTTP API 规范性元数据清单（供 `GET /api/describe` 与文档防漂移单测共用）。
 *
 * 任何新增、重命名或调整权限等级的路由必须同步更新本文件与 `docs/reference/WEB_API.md`。
 */

export type ApiAuthLevel = "public" | "token" | "user" | "admin";

export type ApiDomain =
  | "probe"
  | "auth"
  | "workspace"
  | "runtime"
  | "articles"
  | "packs"
  | "accounts"
  | "ops";

export interface ApiEndpointDescriptor {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  domain: ApiDomain;
  /**
   * 权限要求：
   * - `public`: 匿名可读（仍校验 Host 白名单）
   * - `token`: 匿名可调用写接口，要求 `X-Workspace-Token`
   * - `user`: 要求已登录会话 Cookie +（写操作）`X-Workspace-Token`
   * - `admin`: 要求未挂起改密的管理员会话 Cookie +（写操作）`X-Workspace-Token`
   */
  auth: ApiAuthLevel;
  summary: string;
  requestType: string;
  responseType: string;
}

export const WEB_API_PROTOCOL_VERSION = 1;

export const API_ENDPOINTS: readonly ApiEndpointDescriptor[] = [
  // 1. 探针与自描述
  {
    method: "GET",
    path: "/healthz",
    domain: "probe",
    auth: "public",
    summary: "服务与 MySQL 连通性健康检查",
    requestType: "none",
    responseType: "{ ok: true, database: 'mysql' }",
  },
  {
    method: "GET",
    path: "/api/describe",
    domain: "probe",
    auth: "public",
    summary: "返回当前协议版本与全量已注册 HTTP 接口清单",
    requestType: "none",
    responseType: "{ protocol: number, endpoints: ApiEndpointDescriptor[] }",
  },

  // 2. 会话与鉴权
  {
    method: "GET",
    path: "/api/session",
    domain: "auth",
    auth: "public",
    summary: "获取当前进程写保护令牌 X-Workspace-Token",
    requestType: "none",
    responseType: "{ token: string, runtime: 'mysql-v1' }",
  },
  {
    method: "GET",
    path: "/api/auth/me",
    domain: "auth",
    auth: "public",
    summary: "读取当前会话登录主体，未登录返回 null",
    requestType: "none",
    responseType: "{ principal: Principal | null }",
  },
  {
    method: "POST",
    path: "/api/auth/login",
    domain: "auth",
    auth: "token",
    summary: "账号密码登录（含 IP+账号滑动窗口防爆破限流）",
    requestType: "{ username: string, password: string }",
    responseType: "{ principal: Principal }",
  },
  {
    method: "POST",
    path: "/api/auth/logout",
    domain: "auth",
    auth: "token",
    summary: "注销当前会话并清除 HttpOnly Cookie",
    requestType: "none",
    responseType: "{ ok: true }",
  },
  {
    method: "POST",
    path: "/api/auth/password",
    domain: "auth",
    auth: "user",
    summary: "修改当前登录账号密码（完成后需重新登录）",
    requestType: "{ password: string }",
    responseType: "{ ok: true }",
  },

  // 3. 工作台配置与实时流
  {
    method: "GET",
    path: "/api/workspace",
    domain: "workspace",
    auth: "public",
    summary: "一次性获取站点文案、公告、设置、首页布局与整合包目录总览",
    requestType: "none",
    responseType: "Overview",
  },
  {
    method: "GET",
    path: "/api/events",
    domain: "workspace",
    auth: "public",
    summary: "订阅配置、公告、整合包与文章变更的 SSE 实时事件流",
    requestType: "none",
    responseType: "SSE (ready | change | articles-change)",
  },
  {
    method: "PUT",
    path: "/api/site",
    domain: "workspace",
    auth: "admin",
    summary: "以乐观锁更新站点文案键值对",
    requestType: "{ value: SiteContent, revision: string }",
    responseType: "Revisioned<SiteContent>",
  },
  {
    method: "PUT",
    path: "/api/posts",
    domain: "workspace",
    auth: "admin",
    summary: "以乐观锁更新全量公告列表（含草稿与发布态）",
    requestType: "{ value: Post[], revision: string }",
    responseType: "Revisioned<Post[]>",
  },
  {
    method: "PUT",
    path: "/api/settings",
    domain: "workspace",
    auth: "admin",
    summary: "以乐观锁更新默认主题外观、数据源模式与采样周期参数",
    requestType: "{ value: Settings, revision: string }",
    responseType: "Revisioned<Settings>",
  },
  {
    method: "PUT",
    path: "/api/layout",
    domain: "workspace",
    auth: "admin",
    summary: "以乐观锁更新首页区块显隐与排列顺序",
    requestType: "{ value: Layout, revision: string }",
    responseType: "Revisioned<Layout>",
  },

  // 4. 运行状态与 24h 历史采样
  {
    method: "GET",
    path: "/api/runtime",
    domain: "runtime",
    auth: "public",
    summary: "获取当前服务器运行快照、数据来源与基岩最新正式版号",
    requestType: "query: { interval?: number }",
    responseType: "{ data: Snapshot | null, source: 'live' | 'fixture', versions: VersionInfo }",
  },
  {
    method: "GET",
    path: "/api/runtime/history",
    domain: "runtime",
    auth: "public",
    summary: "获取最近 24 小时运行历史采样点（用于趋势图与在线时段条）",
    requestType: "none",
    responseType: "{ points: RuntimeHistoryPoint[], source: 'live' | 'fixture' }",
  },

  // 5. 技术文章与媒体资源
  {
    method: "GET",
    path: "/api/articles",
    domain: "articles",
    auth: "public",
    summary: "获取文章摘要列表与全站聚合标签（管理员可指定 includeDrafts=1）",
    requestType: "query: { tag?: string, includeDrafts?: '0' | '1' }",
    responseType: "ArticleListResponse",
  },
  {
    method: "GET",
    path: "/api/articles/:slug",
    domain: "articles",
    auth: "public",
    summary: "按 slug 获取单篇文章安全 HTML 正文与 H2/H3 目录树",
    requestType: "param: slug",
    responseType: "ArticleDetail",
  },
  {
    method: "POST",
    path: "/api/articles/preview",
    domain: "articles",
    auth: "admin",
    summary: "服务端实时渲染 Markdown 预览与目录，不落库",
    requestType: "{ bodyMd: string }",
    responseType: "{ html: string, toc: ArticleTocItem[] }",
  },
  {
    method: "POST",
    path: "/api/articles",
    domain: "articles",
    auth: "admin",
    summary: "新建技术文章或草稿",
    requestType: "ArticleCreateInput",
    responseType: "ArticleDetail",
  },
  {
    method: "PUT",
    path: "/api/articles/:id",
    domain: "articles",
    auth: "admin",
    summary: "以整数 revision 乐观锁更新指定文章",
    requestType: "ArticleUpdateInput",
    responseType: "ArticleDetail",
  },
  {
    method: "DELETE",
    path: "/api/articles/:id",
    domain: "articles",
    auth: "admin",
    summary: "删除指定文章并驱逐渲染缓存",
    requestType: "param: id",
    responseType: "{ ok: true }",
  },
  {
    method: "POST",
    path: "/api/media",
    domain: "articles",
    auth: "admin",
    summary: "上传图片二进制流（PNG/JPEG/GIF/WebP 魔数校验，上限 5 MiB，禁 SVG）",
    requestType: "binary body (<= 5 MiB)",
    responseType: "{ url: string, mime: string, size: number }",
  },
  {
    method: "GET",
    path: "/api/media/:yyyyMm/:filename",
    domain: "articles",
    auth: "public",
    summary: "按年月与 UUID 文件名读取已上传图片（强不可变缓存与 nosniff）",
    requestType: "params: yyyyMm, filename",
    responseType: "image/* binary",
  },

  // 6. 启动器联动与整合包目录
  {
    method: "GET",
    path: "/api/packs",
    domain: "packs",
    auth: "public",
    summary: "获取兼容 Micky Launcher 的整合包与启动器网盘分发目录（支持 ETag）",
    requestType: "header: If-None-Match?",
    responseType: "PackCatalogDocument",
  },
  {
    method: "GET",
    path: "/api/v1/packs.json",
    domain: "packs",
    auth: "public",
    summary: "启动器静态风格别名路径，响应与 GET /api/packs 完全一致",
    requestType: "header: If-None-Match?",
    responseType: "PackCatalogDocument",
  },
  {
    method: "PUT",
    path: "/api/packs",
    domain: "packs",
    auth: "admin",
    summary: "以乐观锁更新整合包版本列表、网盘链接/提取码与启动器下载元数据",
    requestType: "{ value: PackCatalogDocument, revision: string }",
    responseType: "Revisioned<PackCatalogDocument>",
  },

  // 7. 账号管理、通知与审计日志
  {
    method: "GET",
    path: "/api/notices",
    domain: "accounts",
    auth: "admin",
    summary: "读取当前未确认的活跃运行采集故障告警（状态源恢复后自动消警）",
    requestType: "none",
    responseType: "Notice[]",
  },
  {
    method: "POST",
    path: "/api/notices",
    domain: "accounts",
    auth: "admin",
    summary: "确认已知晓系统告警（传入 acknowledge）或外部通知占位回执",
    requestType: "{ acknowledge?: string }",
    responseType: "{ ok: true, acknowledged: true } | { delivery: 'disabled-in-v1' }",
  },
  {
    method: "GET",
    path: "/api/admin/accounts",
    domain: "accounts",
    auth: "admin",
    summary: "列出全站受邀用户与管理员账号元数据（不含盐值与密码哈希）",
    requestType: "none",
    responseType: "{ accounts: AccountSummary[] }",
  },
  {
    method: "POST",
    path: "/api/admin/accounts",
    domain: "accounts",
    auth: "admin",
    summary: "创建受邀账号并设置初始密码（默认强制首次登录改密）",
    requestType: "{ username: string, role: 'user' | 'admin', initialPassword: string }",
    responseType: "{ account: AccountSummary }",
  },
  {
    method: "PATCH",
    path: "/api/admin/accounts/:id",
    domain: "accounts",
    auth: "admin",
    summary: "启用/停用账号或变更角色（停用即时清空会话，保护最后一个活跃管理员）",
    requestType: "{ role?: 'user' | 'admin', disabled?: boolean }",
    responseType: "{ account: AccountSummary }",
  },
  {
    method: "POST",
    path: "/api/admin/accounts/:id/reset-password",
    domain: "accounts",
    auth: "admin",
    summary: "重置指定账号密码并置 mustChangePassword=true、清退旧会话",
    requestType: "{ initialPassword: string }",
    responseType: "{ ok: true }",
  },
  {
    method: "GET",
    path: "/api/admin/audit",
    domain: "accounts",
    auth: "admin",
    summary: "分页/限量查看最近管理操作与登录安全审计记录",
    requestType: "query: { limit?: number }",
    responseType: "{ entries: AuditEntry[] }",
  },

  // 8. 游戏服受控运维代理与进程收口
  {
    method: "GET",
    path: "/api/admin/ops/status",
    domain: "ops",
    auth: "admin",
    summary: "获取运维适配层模式（mock/cloud）、控制器状态与最近任务列表",
    requestType: "none",
    responseType: "OpsOverview",
  },
  {
    method: "POST",
    path: "/api/admin/ops/jobs",
    domain: "ops",
    auth: "admin",
    summary: "提交切服（java/bedrock/off）、重启、维护或状态刷新异步任务",
    requestType: "{ operation: 'switch' | 'restart' | 'maintain' | 'refresh-status', target?: 'java' | 'bedrock' | 'off', idempotencyKey?: string }",
    responseType: "{ job: OpsJob }",
  },
  {
    method: "GET",
    path: "/api/admin/ops/whitelist",
    domain: "ops",
    auth: "admin",
    summary: "读取 Java服白名单成员列表及当前受保护服主标识",
    requestType: "none",
    responseType: "{ enabled: boolean, players: WhitelistEntry[], ownerPlayer: string }",
  },
  {
    method: "POST",
    path: "/api/admin/ops/whitelist",
    domain: "ops",
    auth: "admin",
    summary: "向 Java服白名单添加玩家游戏名（3-16 位合法 MC ID）",
    requestType: "{ name: string }",
    responseType: "{ players: WhitelistEntry[] }",
  },
  {
    method: "DELETE",
    path: "/api/admin/ops/whitelist/:player",
    domain: "ops",
    auth: "admin",
    summary: "从 Java服白名单移除指定玩家",
    requestType: "param: player",
    responseType: "{ players: WhitelistEntry[] }",
  },
  {
    method: "GET",
    path: "/api/admin/ops/backups",
    domain: "ops",
    auth: "admin",
    summary: "读取最近自动存档备份与已固化（pinned）标签版本清单",
    requestType: "none",
    responseType: "{ backups: BackupEntry[], keepLatest: number }",
  },
  {
    method: "POST",
    path: "/api/admin/ops/backups/pin",
    domain: "ops",
    auth: "admin",
    summary: "为指定备份包设置或取消标签固化（固化版本免于每日自动清理）",
    requestType: "{ filename: string, pinned: boolean, label?: string }",
    responseType: "{ backup: BackupEntry }",
  },
  {
    method: "POST",
    path: "/api/shutdown",
    domain: "ops",
    auth: "admin",
    summary: "受保护停止当前 Node 服务进程",
    requestType: "none",
    responseType: "{ stopping: true }",
  },
] as const;
