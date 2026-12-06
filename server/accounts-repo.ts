import crypto from "node:crypto";
import type { Pool, RowDataPacket } from "mysql2/promise";
import {
  createAccountInputSchema,
  resetPasswordInputSchema,
  updateAccountInputSchema,
  type AccountSummary,
  type AuditEntry,
} from "../shared/admin";
import type { Notice } from "../shared/models";
import { HttpError } from "./errors";
import { hashPassword } from "./password";

type AccountListRow = RowDataPacket & {
  id: string;
  username: string;
  role: "user" | "admin";
  disabled: number;
  must_change_password: number;
  created_at: string;
  updated_at: string;
};

type AuditJoinRow = RowDataPacket & {
  id: number;
  account_id: string | null;
  username: string | null;
  role: "user" | "admin" | null;
  action: string;
  details: unknown;
  created_at: string;
};

type RuntimeErrorAggRow = RowDataPacket & {
  cnt: number;
  first_at: string;
  last_at: string;
  latest_details: unknown;
};

type LastAckRow = RowDataPacket & {
  ack_ms: number | null;
};

function toAccountSummary(row: AccountListRow): AccountSummary {
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    disabled: Boolean(row.disabled),
    mustChangePassword: Boolean(row.must_change_password),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

/**
 * 账号与审计日志纯数据仓储。
 */
export class AccountsRepository {
  constructor(private readonly getPool: () => Pool) {}

  private get db(): Pool {
    return this.getPool();
  }

  /** 列出全部账号摘要（不含盐值与密码摘要）。 */
  async listAccounts(): Promise<AccountSummary[]> {
    const [rows] = await this.db.query<AccountListRow[]>(
      `SELECT id, username, role, disabled, must_change_password, created_at, updated_at
       FROM accounts
       ORDER BY created_at ASC`,
    );
    return rows.map(toAccountSummary);
  }

  /** 创建受邀用户或管理员账号（默认强制首次登录改密）。 */
  async createAccount(
    rawInput: unknown,
    actorAccountId: string,
  ): Promise<AccountSummary> {
    const input = createAccountInputSchema.parse(rawInput);
    const { salt, hash } = hashPassword(input.initialPassword);
    const id = crypto.randomUUID();

    const connection = await this.db.getConnection();
    try {
      await connection.beginTransaction();
      const [dup] = await connection.query<RowDataPacket[]>(
        "SELECT id FROM accounts WHERE LOWER(username) = LOWER(?) LIMIT 1 FOR UPDATE",
        [input.username],
      );
      if (dup.length > 0) {
        throw new HttpError(409, `用户名「${input.username}」已存在`);
      }

      await connection.query(
        `INSERT INTO accounts (id, username, role, salt, password_hash, disabled, must_change_password)
         VALUES (?, ?, ?, ?, ?, FALSE, TRUE)`,
        [id, input.username, input.role, salt, hash],
      );
      await connection.query(
        "INSERT INTO audit_log (account_id, action, details) VALUES (?, 'create_account', CAST(? AS JSON))",
        [
          actorAccountId,
          JSON.stringify({ targetId: id, username: input.username, role: input.role }),
        ],
      );
      const [createdRows] = await connection.query<AccountListRow[]>(
        `SELECT id, username, role, disabled, must_change_password, created_at, updated_at
         FROM accounts WHERE id = ? LIMIT 1`,
        [id],
      );
      await connection.commit();
      if (!createdRows[0]) throw new HttpError(500, "读取新建账号失败");
      return toAccountSummary(createdRows[0]);
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  /** 修改账号角色或启停状态，自动防止最后一个活跃管理员被锁定并即时失效停用会话。 */
  async updateAccount(
    targetId: string,
    rawPatch: unknown,
    actorAccountId: string,
  ): Promise<AccountSummary> {
    const patch = updateAccountInputSchema.parse(rawPatch);
    if (targetId === actorAccountId && patch.disabled === true) {
      throw new HttpError(400, "不能停用当前正在登录的管理员账号");
    }

    const connection = await this.db.getConnection();
    try {
      await connection.beginTransaction();
      const [rows] = await connection.query<AccountListRow[]>(
        `SELECT id, username, role, disabled, must_change_password, created_at, updated_at
         FROM accounts WHERE id = ? LIMIT 1 FOR UPDATE`,
        [targetId],
      );
      const current = rows[0];
      if (!current) throw new HttpError(404, "目标账号不存在");
      if (current.username.toLowerCase() === "admin") {
        throw new HttpError(400, "内置 admin 管理员账号不可降级或停用");
      }

      const nextRole = patch.role ?? current.role;
      const nextDisabled =
        patch.disabled !== undefined ? patch.disabled : Boolean(current.disabled);

      const wasActiveAdmin = current.role === "admin" && !current.disabled;
      const remainsActiveAdmin = nextRole === "admin" && !nextDisabled;

      if (wasActiveAdmin && !remainsActiveAdmin) {
        const [adminCountRows] = await connection.query<RowDataPacket[]>(
          "SELECT COUNT(*) AS count FROM accounts WHERE role = 'admin' AND disabled = FALSE FOR UPDATE",
        );
        if (Number(adminCountRows[0]?.count ?? 0) <= 1) {
          throw new HttpError(400, "不能停用或降级系统中最后一个活跃管理员账号");
        }
      }

      await connection.query(
        "UPDATE accounts SET role = ?, disabled = ? WHERE id = ?",
        [nextRole, nextDisabled, targetId],
      );
      if (nextDisabled) {
        await connection.query("DELETE FROM sessions WHERE account_id = ?", [
          targetId,
        ]);
      }
      await connection.query(
        "INSERT INTO audit_log (account_id, action, details) VALUES (?, 'update_account', CAST(? AS JSON))",
        [
          actorAccountId,
          JSON.stringify({
            targetId,
            username: current.username,
            role: nextRole,
            disabled: nextDisabled,
          }),
        ],
      );
      const [updatedRows] = await connection.query<AccountListRow[]>(
        `SELECT id, username, role, disabled, must_change_password, created_at, updated_at
         FROM accounts WHERE id = ? LIMIT 1`,
        [targetId],
      );
      await connection.commit();
      if (!updatedRows[0]) throw new HttpError(500, "读取更新后账号失败");
      return toAccountSummary(updatedRows[0]);
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  /** 为指定账号重置初始密码（置 must_change_password=true 并清退其所有活跃会话）。 */
  async resetPassword(
    targetId: string,
    rawInput: unknown,
    actorAccountId: string,
  ): Promise<void> {
    const input = resetPasswordInputSchema.parse(rawInput);
    const { salt, hash } = hashPassword(input.initialPassword);

    const connection = await this.db.getConnection();
    try {
      await connection.beginTransaction();
      const [rows] = await connection.query<RowDataPacket[]>(
        "SELECT id, username FROM accounts WHERE id = ? LIMIT 1 FOR UPDATE",
        [targetId],
      );
      if (!rows[0]) throw new HttpError(404, "目标账号不存在");

      await connection.query(
        "UPDATE accounts SET salt = ?, password_hash = ?, must_change_password = TRUE WHERE id = ?",
        [salt, hash, targetId],
      );
      await connection.query("DELETE FROM sessions WHERE account_id = ?", [
        targetId,
      ]);
      await connection.query(
        "INSERT INTO audit_log (account_id, action, details) VALUES (?, 'reset_account_password', CAST(? AS JSON))",
        [
          actorAccountId,
          JSON.stringify({ targetId, username: String(rows[0].username) }),
        ],
      );
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  /** 按时间倒序读取最近审计日志。 */
  async listAudit(rawLimit?: number): Promise<AuditEntry[]> {
    const limit =
      rawLimit && Number.isFinite(rawLimit)
        ? Math.max(1, Math.min(200, Math.trunc(rawLimit)))
        : 50;
    const [rows] = await this.db.query<AuditJoinRow[]>(
      `SELECT l.id, l.account_id, a.username, a.role, l.action, l.details, l.created_at
       FROM audit_log l
       LEFT JOIN accounts a ON a.id = l.account_id
       ORDER BY l.id DESC
       LIMIT ?`,
      [limit],
    );
    return rows.map((row) => ({
      id: Number(row.id),
      accountId: row.account_id,
      username: row.username ?? (row.account_id ? "已注销账号" : null),
      actorRole: !row.account_id
        ? "system"
        : row.role === "admin"
          ? "admin"
          : "user",
      action: row.action,
      details:
        typeof row.details === "string"
          ? (() => {
              try {
                return JSON.parse(row.details);
              } catch {
                return row.details;
              }
            })()
          : row.details ?? null,
      createdAt: String(row.created_at),
    }));
  }

  /**
   * 聚合当前仍处于活跃故障期的状态采集异常。
   *
   * 当实时状态源已经恢复成功（或切回模拟场景），不再将历史已恢复错误作为活跃告警弹出；
   * 历史异常仍保留在审计日志中供回溯。管理员也可手动确认已知晓以隐藏当前告警。
   */
  async listNotices(runtimeHealth?: {
    activeError: boolean;
    sinceMs: number;
    message: string | null;
  }): Promise<Notice[]> {
    if (runtimeHealth && !runtimeHealth.activeError) {
      return [];
    }

    const [ackRows] = await this.db.query<LastAckRow[]>(
      `SELECT FLOOR(UNIX_TIMESTAMP(MAX(created_at)) * 1000) AS ack_ms
       FROM audit_log
       WHERE action = 'acknowledge_notice'`,
    );
    const ackMs = Number(ackRows[0]?.ack_ms ?? 0);
    const windowStartMs = Math.max(
      Date.now() - 24 * 60 * 60 * 1000,
      runtimeHealth?.sinceMs ?? 0,
      ackMs,
    );

    const [rows] = await this.db.query<RuntimeErrorAggRow[]>(
      `SELECT
         COUNT(*) AS cnt,
         MIN(created_at) AS first_at,
         MAX(created_at) AS last_at,
         (
           SELECT details FROM audit_log
           WHERE action = 'runtime_source_error'
             AND UNIX_TIMESTAMP(created_at) * 1000 > ?
           ORDER BY id DESC LIMIT 1
         ) AS latest_details
       FROM audit_log
       WHERE action = 'runtime_source_error'
         AND UNIX_TIMESTAMP(created_at) * 1000 > ?`,
      [windowStartMs, windowStartMs],
    );
    const agg = rows[0];
    if (!agg || Number(agg.cnt) === 0) return [];
    let detailMsg = "状态源最近出现连接或响应超时";
    const parsed =
      typeof agg.latest_details === "string"
        ? (() => {
            try {
              return JSON.parse(agg.latest_details) as { message?: string };
            } catch {
              return null;
            }
          })()
        : (agg.latest_details as { message?: string } | null);
    const rawReason = runtimeHealth?.message || parsed?.message;
    if (rawReason) {
      detailMsg = `实时状态采集异常：${rawReason}`;
    }
    return [
      {
        id: "runtime-source-error-active",
        key: "runtime_source_error",
        message: detailMsg,
        source: "runtime",
        createdAt: String(agg.first_at),
        lastAt: String(agg.last_at),
        count: Number(agg.cnt),
        acknowledged: false,
        delivery: "recorded",
      },
    ];
  }

  /** 记录管理员已确认某条系统告警，隐藏确认时刻之前的同类告警提示。 */
  async acknowledgeNotice(key: string, actorAccountId: string): Promise<void> {
    await this.db.query(
      "INSERT INTO audit_log (account_id, action, details) VALUES (?, 'acknowledge_notice', CAST(? AS JSON))",
      [actorAccountId, JSON.stringify({ key })],
    );
  }
}
