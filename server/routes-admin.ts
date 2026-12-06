import type { IncomingMessage, ServerResponse } from "node:http";
import {
  API_ENDPOINTS,
  WEB_API_PROTOCOL_VERSION,
} from "../shared/api-manifest";
import type { AuthService } from "./auth";
import type { AppDatabase } from "./db";
import { HttpError } from "./errors";
import { body, reply } from "./http-io";
import type { ServerOpsProvider } from "./ops-provider";
import type { RuntimeSource } from "./runtime";

export interface AdminAndEcosystemRouteContext {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  method: string;
  write: boolean;
  auth: AuthService;
  database: AppDatabase;
  runtime: RuntimeSource;
  ops: ServerOpsProvider;
}

/**
 * 处理 `/api/describe`、`/api/runtime/history`、`/api/packs`（及 `/api/v1/packs.json`）、
 * `/api/admin/accounts*`、`/api/admin/audit` 与 `/api/admin/ops/*` 路由。
 */
export async function handleAdminAndEcosystemRoutes(
  ctx: AdminAndEcosystemRouteContext,
): Promise<boolean> {
  const { req, res, url, method, write, auth, database, runtime, ops } = ctx;

  // 1. 接口自描述清单
  if (url.pathname === "/api/describe" && !write) {
    reply(res, 200, {
      protocol: WEB_API_PROTOCOL_VERSION,
      endpoints: API_ENDPOINTS,
    });
    return true;
  }

  // 2. 24h 运行历史采样点
  if (url.pathname === "/api/runtime/history" && !write) {
    reply(res, 200, await runtime.history());
    return true;
  }

  // 3. 启动器与网页端整合包目录（支持 ETag / 304 协商缓存）
  if (
    (url.pathname === "/api/packs" || url.pathname === "/api/v1/packs.json") &&
    !write
  ) {
    const doc = await database.document("packs");
    const etag = `"${doc.revision}"`;
    if (req.headers["if-none-match"] === etag) {
      res.writeHead(304, {
        ETag: etag,
        "Cache-Control": "public, max-age=30, must-revalidate",
      });
      res.end();
      return true;
    }
    const payload = JSON.stringify(doc.value);
    res.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=30, must-revalidate",
      ETag: etag,
      "X-Content-Type-Options": "nosniff",
    });
    res.end(method === "HEAD" ? undefined : payload);
    return true;
  }

  if (url.pathname === "/api/packs" && method === "PUT") {
    const principal = await auth.require(req, "admin");
    const data = await body(req);
    reply(
      res,
      200,
      await database.update(
        "packs",
        data.value,
        String(data.revision || ""),
        principal.accountId,
      ),
    );
    return true;
  }

  // 4. 账号管理与审计日志
  if (url.pathname === "/api/admin/accounts" && !write) {
    await auth.require(req, "admin");
    reply(res, 200, { accounts: await database.listAccounts() });
    return true;
  }

  if (url.pathname === "/api/admin/accounts" && method === "POST") {
    const principal = await auth.require(req, "admin");
    const created = await database.createAccount(
      await body(req),
      principal.accountId,
    );
    reply(res, 201, { account: created });
    return true;
  }

  const accountResetMatch = /^\/api\/admin\/accounts\/([^/]+)\/reset-password$/.exec(
    url.pathname,
  );
  if (accountResetMatch && method === "POST") {
    const principal = await auth.require(req, "admin");
    const targetId = decodeURIComponent(accountResetMatch[1]);
    await database.resetAccountPassword(
      targetId,
      await body(req),
      principal.accountId,
    );
    reply(res, 200, { ok: true });
    return true;
  }

  const accountPatchMatch = /^\/api\/admin\/accounts\/([^/]+)$/.exec(
    url.pathname,
  );
  if (accountPatchMatch && method === "PATCH") {
    const principal = await auth.require(req, "admin");
    const targetId = decodeURIComponent(accountPatchMatch[1]);
    const updated = await database.updateAccount(
      targetId,
      await body(req),
      principal.accountId,
    );
    reply(res, 200, { account: updated });
    return true;
  }

  if (url.pathname === "/api/admin/audit" && !write) {
    await auth.require(req, "admin");
    const rawLimit = Number(url.searchParams.get("limit"));
    reply(res, 200, {
      entries: await database.listAudit(
        Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : undefined,
      ),
    });
    return true;
  }

  // 5. 游戏服受控运维代理（Mock 沙盒 / 云端内网控制通道）
  if (url.pathname === "/api/admin/ops/status" && !write) {
    await auth.require(req, "admin");
    reply(res, 200, await ops.getOverview());
    return true;
  }

  if (url.pathname === "/api/admin/ops/jobs" && method === "POST") {
    const principal = await auth.require(req, "admin");
    const payload = await body(req);
    const job = await ops.submitJob(payload);
    await database.audit(principal.accountId, "ops_job", {
      provider: ops.mode,
      jobId: job.id,
      operation: job.operation,
      target: job.target,
    });
    reply(res, 202, { job });
    return true;
  }

  if (url.pathname === "/api/admin/ops/whitelist" && !write) {
    await auth.require(req, "admin");
    reply(res, 200, await ops.getWhitelist());
    return true;
  }

  if (url.pathname === "/api/admin/ops/whitelist" && method === "POST") {
    const principal = await auth.require(req, "admin");
    const payload = await body(req);
    const players = await ops.addWhitelist(payload);
    await database.audit(principal.accountId, "ops_whitelist_add", {
      provider: ops.mode,
      player: String(payload.name || "").trim(),
    });
    reply(res, 200, { players });
    return true;
  }

  const wlDeleteMatch = /^\/api\/admin\/ops\/whitelist\/([^/]+)$/.exec(
    url.pathname,
  );
  if (wlDeleteMatch && method === "DELETE") {
    const principal = await auth.require(req, "admin");
    let player: string;
    try {
      player = decodeURIComponent(wlDeleteMatch[1]);
    } catch {
      throw new HttpError(400, "无效的玩家名编码");
    }
    const players = await ops.removeWhitelist(player);
    await database.audit(principal.accountId, "ops_whitelist_remove", {
      provider: ops.mode,
      player,
    });
    reply(res, 200, { players });
    return true;
  }

  if (url.pathname === "/api/admin/ops/backups" && !write) {
    await auth.require(req, "admin");
    reply(res, 200, await ops.getBackups());
    return true;
  }

  if (url.pathname === "/api/admin/ops/backups/pin" && method === "POST") {
    const principal = await auth.require(req, "admin");
    const payload = await body(req);
    const backup = await ops.pinBackup(payload);
    await database.audit(principal.accountId, "ops_backup_pin", {
      provider: ops.mode,
      filename: backup.filename,
      pinned: backup.pinned,
      label: backup.label,
    });
    reply(res, 200, { backup });
    return true;
  }

  return false;
}
