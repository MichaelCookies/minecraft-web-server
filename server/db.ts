import crypto from "node:crypto";
import mysql, { type Pool, type RowDataPacket } from "mysql2/promise";
import {
  defaultContent,
  defaultLayout,
  defaultSettings,
} from "../shared/defaults";
import {
  contentSchema,
  layoutSchema,
  postSchema,
  settingsSchema,
  type Layout,
  type Post,
  type Settings,
  type SiteContent,
} from "../shared/models";
import type {
  ArticleCreateInput,
  ArticleListResponse,
  ArticleUpdateInput,
} from "../shared/articles";
import {
  defaultPackCatalog,
  packCatalogSchema,
  type PackCatalogDocument,
} from "../shared/packs";
import type { AccountSummary, AuditEntry } from "../shared/admin";
import { AccountsRepository } from "./accounts-repo";
import { ArticlesRepository, type ArticleRecord } from "./articles-repo";
import { HttpError } from "./errors";
import { hashPassword, verifyPassword } from "./password";

export { hashPassword, verifyPassword };
export type { ArticleRecord };

type DocumentKind = "site" | "posts" | "settings" | "layout" | "packs";
type DocumentValue =
  | SiteContent
  | Post[]
  | Settings
  | Layout
  | PackCatalogDocument;
type AccountRow = RowDataPacket & {
  id: string;
  username: string;
  role: "user" | "admin";
  salt: string;
  password_hash: string;
  disabled: number;
  must_change_password: number;
};
type SessionRow = RowDataPacket & {
  account_id: string;
  username: string;
  role: "user" | "admin";
  must_change_password: number;
  expires_at: Date;
  disabled: number;
};
type DocumentRow = RowDataPacket & {
  data: DocumentValue;
  revision: string;
};

const validators = {
  site: contentSchema,
  posts: postSchema.array(),
  settings: settingsSchema,
  layout: layoutSchema,
  packs: packCatalogSchema,
};

/** 读取并校验 MYSQL_DATABASE 环境变量，返回可用作标识符的库名。 */
function databaseName() {
  const value = process.env.MYSQL_DATABASE || "micky_game_world";
  if (!/^[a-zA-Z0-9_]+$/.test(value)) throw new Error("MYSQL_DATABASE 无效");
  return value;
}

/** 将 MySQL 连接错误转换为带排查提示的 Error。 */
function mysqlConnectionError(
  config: {
    host: string;
    port: number;
    user: string;
  },
  error: unknown,
) {
  const code = (error as { code?: string })?.code;
  if (code === "ER_ACCESS_DENIED_ERROR")
    return new Error(
      `MySQL 登录失败：${config.user}@${config.host}:${config.port} 被拒绝。请设置 MYSQL_PASSWORD 为该账号的实际密码。`,
    );
  if (code === "ECONNREFUSED")
    return new Error(
      `无法连接 MySQL ${config.host}:${config.port}。请先启动 MySQL 服务，或检查 MYSQL_HOST 和 MYSQL_PORT。`,
    );
  return new Error(
    `MySQL 连接失败：${error instanceof Error ? error.message : String(error)}`,
  );
}

/** 首次初始化时写入的默认公告列表。 */
function initialPosts(): Post[] {
  return [
    {
      id: "choose-world",
      date: "2026-10-03",
      title: "两个世界，各有自己的节奏",
      body: "Java服用于模组机械与铁路的长期建设，基岩服用于原版联机生存。\n\n两个世界分别保存进度，同一时间只开启一个游戏服。切换不会重置存档。",
      published: true,
    },
    {
      id: "before-joining",
      date: "2026-10-03",
      title: "加入之前，准备好客户端",
      body: "Java 玩家需要使用服务器对应的 Fabric 1.20.1 整合包。基岩玩家使用国际版最新正式版，并登录微软或 Xbox 账号。\n\n页面可以查看当前运行的游戏服和在线人数。请按对应游戏服的连接说明加入。",
      published: true,
    },
  ];
}

export type Principal = {
  accountId: string;
  username: string;
  role: "user" | "admin";
  mustChangePassword: boolean;
};

export class AppDatabase {
  private pool: Pool | null = null;
  private initialized = false;
  readonly listeners = new Set<(kind: string) => void>();
  private readonly articlesRepo = new ArticlesRepository(
    () => this.db,
    (kind) => this.emit(kind),
  );
  private readonly accountsRepo = new AccountsRepository(() => this.db);

  /** 汇总 MySQL 连接配置，缺省值来自环境变量。 */
  private config() {
    return {
      host: process.env.MYSQL_HOST || "127.0.0.1",
      port: Number(process.env.MYSQL_PORT || 3306),
      user: process.env.MYSQL_USER || "root",
      password: process.env.MYSQL_PASSWORD || "",
      database: databaseName(),
    };
  }

  /**
   * 初始化数据库连接池。
   *
   * 依次完成建库（可通过 MYSQL_AUTO_CREATE_DATABASE=0 关闭）、建表与初始数据
   * 写入；重复调用时直接返回。
   */
  async initialize() {
    if (this.initialized) return;
    const config = this.config();
    if (process.env.MYSQL_AUTO_CREATE_DATABASE !== "0") {
      let bootstrap;
      try {
        bootstrap = await mysql.createConnection({
          host: config.host,
          port: config.port,
          user: config.user,
          password: config.password,
        });
      } catch (error) {
        throw mysqlConnectionError(config, error);
      }
      await bootstrap.query(
        `CREATE DATABASE IF NOT EXISTS \`${config.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`,
      );
      await bootstrap.end();
    }
    try {
      this.pool = mysql.createPool({
        ...config,
        waitForConnections: true,
        connectionLimit: Number(process.env.MYSQL_POOL_SIZE || 5),
        namedPlaceholders: true,
        dateStrings: true,
      });
      await this.pool.query("SELECT 1");
    } catch (error) {
      await this.pool?.end().catch(() => undefined);
      this.pool = null;
      throw mysqlConnectionError(config, error);
    }
    await this.migrate();
    await this.seed();
    this.initialized = true;
    await this.pruneExpiredData().catch(() => undefined);
  }

  private get db() {
    if (!this.pool) throw new Error("数据库尚未初始化");
    return this.pool;
  }

  /** 幂等创建应用所需的全部数据表。 */
  private async migrate() {
    const statements = [
      `CREATE TABLE IF NOT EXISTS site_documents (
        kind VARCHAR(16) PRIMARY KEY,
        data JSON NOT NULL,
        revision CHAR(36) NOT NULL,
        updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)
      )`,
      `CREATE TABLE IF NOT EXISTS accounts (
        id CHAR(36) PRIMARY KEY,
        username VARCHAR(64) NOT NULL UNIQUE,
        role ENUM('user','admin') NOT NULL,
        salt VARCHAR(64) NOT NULL,
        password_hash VARCHAR(128) NOT NULL,
        disabled BOOLEAN NOT NULL DEFAULT FALSE,
        must_change_password BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)
      )`,
      `CREATE TABLE IF NOT EXISTS sessions (
        token_hash CHAR(64) PRIMARY KEY,
        account_id CHAR(36) NOT NULL,
        expires_at DATETIME(6) NOT NULL,
        created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        CONSTRAINT sessions_account_fk FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE,
        INDEX sessions_expiry_idx (expires_at),
        INDEX sessions_account_idx (account_id)
      )`,
      `CREATE TABLE IF NOT EXISTS audit_log (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        account_id CHAR(36) NULL,
        action VARCHAR(80) NOT NULL,
        details JSON NULL,
        created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        CONSTRAINT audit_account_fk FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE SET NULL,
        INDEX audit_created_idx (created_at)
      )`,
      `CREATE TABLE IF NOT EXISTS articles (
        id VARCHAR(36) PRIMARY KEY,
        slug VARCHAR(120) NOT NULL,
        title VARCHAR(200) NOT NULL,
        summary VARCHAR(500) NOT NULL DEFAULT '',
        body_md MEDIUMTEXT NOT NULL,
        tags_json JSON NOT NULL,
        published TINYINT(1) NOT NULL DEFAULT 0,
        pinned TINYINT(1) NOT NULL DEFAULT 0,
        revision INT NOT NULL DEFAULT 1,
        created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        UNIQUE KEY uq_articles_slug (slug),
        KEY idx_articles_listing (published, pinned, updated_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`,
    ];
    for (const statement of statements) await this.db.query(statement);
  }

  /**
   * 写入初始配置文档与首个管理员账号。
   */
  private async seed() {
    const documents: [DocumentKind, DocumentValue][] = [
      ["site", defaultContent],
      ["posts", initialPosts()],
      ["settings", defaultSettings],
      ["layout", defaultLayout],
      ["packs", defaultPackCatalog],
    ];
    for (const [kind, value] of documents)
      await this.db.query(
        "INSERT IGNORE INTO site_documents (kind, data, revision) VALUES (?, CAST(? AS JSON), ?)",
        [kind, JSON.stringify(value), crypto.randomUUID()],
      );
    const [rows] = await this.db.query<RowDataPacket[]>(
      "SELECT COUNT(*) AS count FROM accounts",
    );
    if (Number(rows[0].count) > 0) return;
    const password = process.env.ADMIN_INITIAL_PASSWORD;
    if (!password || password.length < 12)
      throw new Error(
        "首次初始化必须设置 ADMIN_INITIAL_PASSWORD，且至少 12 个字符",
      );
    const { salt, hash } = hashPassword(password);
    await this.db.query(
      "INSERT IGNORE INTO accounts (id, username, role, salt, password_hash, disabled, must_change_password) VALUES (?, ?, 'admin', ?, ?, FALSE, TRUE)",
      [crypto.randomUUID(), process.env.ADMIN_USERNAME || "admin", salt, hash],
    );
  }

  /** 关闭连接池并允许重新初始化。 */
  async close() {
    await this.pool?.end();
    this.pool = null;
    this.initialized = false;
  }

  /** 向订阅者广播配置变更，单个监听器异常不影响其余监听器。 */
  private emit(kind: string) {
    for (const listener of this.listeners) {
      try {
        listener(kind);
      } catch (error) {
        console.error("数据库事件发送失败", error);
      }
    }
  }

  /** 读取指定类别的配置文档及其修订号。 */
  async document<K extends DocumentKind>(kind: K) {
    const [rows] = await this.db.query<DocumentRow[]>(
      "SELECT data, revision FROM site_documents WHERE kind = ?",
      [kind],
    );
    const row = rows[0];
    if (!row) throw new HttpError(500, "网站配置尚未初始化");
    const value = validators[kind].parse(row.data) as DocumentValue;
    if (kind === "site") {
      const site = value as SiteContent;
      site.strings = { ...defaultContent.strings, ...site.strings };
    }
    return { revision: row.revision, value } as {
      revision: string;
      value: K extends "site"
        ? SiteContent
        : K extends "posts"
          ? Post[]
          : K extends "settings"
            ? Settings
            : K extends "packs"
              ? PackCatalogDocument
              : Layout;
    };
  }

  /** 以乐观锁更新配置文档并记录审计日志。 */
  async update(
    kind: DocumentKind,
    value: unknown,
    revision: string,
    accountId: string | null,
  ) {
    const parsed = validators[kind].parse(value);
    const connection = await this.db.getConnection();
    try {
      await connection.beginTransaction();
      const [rows] = await connection.query<DocumentRow[]>(
        "SELECT data, revision FROM site_documents WHERE kind = ? FOR UPDATE",
        [kind],
      );
      if (!rows[0]) throw new HttpError(500, "网站配置尚未初始化");
      if (rows[0].revision !== revision)
        throw new HttpError(
          409,
          "其他窗口已经保存过更新，请重新读取后再保存",
          rows[0],
        );
      const nextRevision = crypto.randomUUID();
      await connection.query(
        "UPDATE site_documents SET data = CAST(? AS JSON), revision = ? WHERE kind = ?",
        [JSON.stringify(parsed), nextRevision, kind],
      );
      await connection.query(
        "INSERT INTO audit_log (account_id, action, details) VALUES (?, ?, CAST(? AS JSON))",
        [
          accountId,
          `update_${kind}`,
          JSON.stringify({ revision: nextRevision }),
        ],
      );
      await connection.commit();
      this.emit(kind);
      return { revision: nextRevision, value: parsed };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  /** 按用户名查询账号，含密码校验所需的盐与摘要。 */
  async account(username: string) {
    const [rows] = await this.db.query<AccountRow[]>(
      "SELECT id, username, role, salt, password_hash, disabled, must_change_password FROM accounts WHERE username = ? LIMIT 1",
      [username],
    );
    return rows[0] || null;
  }

  /** 由会话令牌解析登录主体。 */
  async principal(token: string | undefined): Promise<Principal | null> {
    if (!token) return null;
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const [rows] = await this.db.query<SessionRow[]>(
      `SELECT s.account_id, a.username, a.role, a.must_change_password, a.disabled, s.expires_at
       FROM sessions s JOIN accounts a ON a.id = s.account_id
       WHERE s.token_hash = ? LIMIT 1`,
      [tokenHash],
    );
    const row = rows[0];
    if (
      !row ||
      row.disabled ||
      new Date(row.expires_at).getTime() <= Date.now()
    ) {
      if (row)
        await this.db.query("DELETE FROM sessions WHERE token_hash = ?", [
          tokenHash,
        ]);
      return null;
    }
    return {
      accountId: row.account_id,
      username: row.username,
      role: row.role,
      mustChangePassword: !!row.must_change_password,
    };
  }

  /** 为账号创建 8 小时有效期的会话，返回明文令牌（数据库只存散列）。 */
  async createSession(accountId: string) {
    const token = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    await this.db.query(
      "INSERT INTO sessions (token_hash, account_id, expires_at) VALUES (?, ?, DATE_ADD(NOW(6), INTERVAL 8 HOUR))",
      [tokenHash, accountId],
    );
    return token;
  }

  /** 删除指定会话，令牌为空时不执行任何操作。 */
  async deleteSession(token: string | undefined) {
    if (!token) return;
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    await this.db.query("DELETE FROM sessions WHERE token_hash = ?", [
      tokenHash,
    ]);
  }

  /** 更新账号密码并注销该账号的全部会话。 */
  async changePassword(
    accountId: string,
    password: string,
    currentToken?: string,
  ) {
    if (password.length < 12)
      throw new HttpError(400, "密码至少需要 12 个字符");
    const { salt, hash } = hashPassword(password);
    const connection = await this.db.getConnection();
    try {
      await connection.beginTransaction();
      await connection.query(
        "UPDATE accounts SET salt = ?, password_hash = ?, must_change_password = FALSE WHERE id = ? AND disabled = FALSE",
        [salt, hash, accountId],
      );
      await connection.query("DELETE FROM sessions WHERE account_id = ?", [
        accountId,
      ]);
      if (currentToken) {
        const tokenHash = crypto
          .createHash("sha256")
          .update(currentToken)
          .digest("hex");
        await connection.query(
          "INSERT INTO sessions (token_hash, account_id, expires_at) VALUES (?, ?, DATE_ADD(NOW(6), INTERVAL 8 HOUR))",
          [tokenHash, accountId],
        );
      }
      await connection.query(
        "INSERT INTO audit_log (account_id, action) VALUES (?, 'change_password')",
        [accountId],
      );
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  /** 返回聚合后的活跃系统通知列表（若实时采集已恢复则自动消警）。 */
  async notices(runtimeHealth?: {
    activeError: boolean;
    sinceMs: number;
    message: string | null;
  }) {
    return this.accountsRepo.listNotices(runtimeHealth);
  }

  /** 记录管理员已知晓系统通知。 */
  async acknowledgeNotice(key: string, actorAccountId: string) {
    return this.accountsRepo.acknowledgeNotice(key, actorAccountId);
  }

  /** 账号管理与审计查询委托。 */
  listAccounts(): Promise<AccountSummary[]> {
    return this.accountsRepo.listAccounts();
  }
  createAccount(
    rawInput: unknown,
    actorAccountId: string,
  ): Promise<AccountSummary> {
    return this.accountsRepo.createAccount(rawInput, actorAccountId);
  }
  updateAccount(
    targetId: string,
    rawPatch: unknown,
    actorAccountId: string,
  ): Promise<AccountSummary> {
    return this.accountsRepo.updateAccount(targetId, rawPatch, actorAccountId);
  }
  resetAccountPassword(
    targetId: string,
    rawInput: unknown,
    actorAccountId: string,
  ): Promise<void> {
    return this.accountsRepo.resetPassword(targetId, rawInput, actorAccountId);
  }
  listAudit(limit?: number): Promise<AuditEntry[]> {
    return this.accountsRepo.listAudit(limit);
  }

  /** 读取站点设置文档。 */
  async settings() {
    return this.document("settings");
  }

  /** 清理已过期的登录会话与超过 90 天的历史审计日志，防止表无限膨胀。 */
  async pruneExpiredData(): Promise<void> {
    await this.db.query("DELETE FROM sessions WHERE expires_at <= NOW(6)");
    await this.db.query(
      "DELETE FROM audit_log WHERE created_at < DATE_SUB(NOW(6), INTERVAL 90 DAY)",
    );
  }

  /** 写入一条审计日志，details 会序列化为 JSON。 */
  async audit(accountId: string | null, action: string, details?: unknown) {
    await this.db.query(
      "INSERT INTO audit_log (account_id, action, details) VALUES (?, ?, ?)",
      [
        accountId,
        action,
        details === undefined ? null : JSON.stringify(details),
      ],
    );
  }

  /** 汇总后台与首页所需的全部配置文档。 */
  async overview() {
    const [site, posts, settings, layout, packs] = await Promise.all([
      this.document("site"),
      this.document("posts"),
      this.document("settings"),
      this.document("layout"),
      this.document("packs"),
    ]);
    return {
      settings,
      content: site,
      posts,
      layout,
      packs,
    };
  }

  /** 列出文章摘要与可用标签（委托给纯数据仓储）。 */
  listArticles(options: {
    includeDrafts: boolean;
    tag?: string;
  }): Promise<ArticleListResponse> {
    return this.articlesRepo.list(options);
  }

  /** 按 slug 读取文章完整记录。 */
  getArticleBySlug(
    slug: string,
    options: { includeDrafts: boolean },
  ): Promise<ArticleRecord | null> {
    return this.articlesRepo.getBySlug(slug, options);
  }

  /** 按 ID 读取文章完整记录。 */
  getArticleById(id: string): Promise<ArticleRecord | null> {
    return this.articlesRepo.getById(id);
  }

  /** 新建文章。 */
  createArticle(
    rawInput: ArticleCreateInput,
    accountId: string,
  ): Promise<ArticleRecord> {
    return this.articlesRepo.create(rawInput, accountId);
  }

  /** 更新文章。 */
  updateArticle(
    id: string,
    rawInput: ArticleUpdateInput,
    accountId: string,
  ): Promise<ArticleRecord> {
    return this.articlesRepo.update(id, rawInput, accountId);
  }

  /** 删除文章。 */
  deleteArticle(id: string, accountId: string): Promise<void> {
    return this.articlesRepo.delete(id, accountId);
  }
}
