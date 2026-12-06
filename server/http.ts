import type { IncomingMessage, ServerResponse } from "node:http";
import crypto from "node:crypto";
import { ZodError } from "zod";
import type { Notice } from "../shared/models";
import { AuthService } from "./auth";
import type { AppDatabase } from "./db";
import { HttpError } from "./errors";
import { allowedHosts, body, reply, sessionCookie } from "./http-io";
import { LoginGuard, clientIp } from "./login-guard";
import { createOpsProvider } from "./ops-provider";
import { handleAdminAndEcosystemRoutes } from "./routes-admin";
import { handleArticlesAndMediaRoutes } from "./routes-articles";
import { RuntimeSource } from "./runtime";
import { BedrockReleases } from "./versions";

/**
 * 初始化 API 依赖并返回请求处理器。
 *
 * 处理器只接管 /api/ 与 /healthz 请求，其余返回 false 交给静态资源层；
 * 写操作要求携带与会话令牌一起下发的 X-Workspace-Token。
 */
export async function createApi(
  database: AppDatabase,
  stop: () => void,
  extraHosts: string[] = [],
) {
  await database.initialize();
  const auth = new AuthService(database);
  const runtime = new RuntimeSource(database);
  const releases = new BedrockReleases(database);
  const ops = createOpsProvider();
  const csrf = crypto.randomBytes(32).toString("base64url");
  const hosts = allowedHosts(extraHosts);
  const loginGuard = new LoginGuard();

  return async (
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<boolean> => {
    const url = new URL(req.url || "/", "http://localhost");
    if (!url.pathname.startsWith("/api/") && url.pathname !== "/healthz")
      return false;
    try {
      if (!hosts.has(req.headers.host || ""))
        throw new HttpError(403, "当前入口不受允许");
      if (req.headers.origin && !hosts.has(new URL(req.headers.origin).host))
        throw new HttpError(403, "来源不受允许");
      const method = req.method || "GET";
      const write = !["GET", "HEAD"].includes(method);
      if (write && req.headers["x-workspace-token"] !== csrf)
        throw new HttpError(403, "需要当前页面授权", {
          code: "INVALID_WORKSPACE_TOKEN",
        });

      if (url.pathname === "/healthz" && !write) {
        reply(res, 200, { ok: true, database: "mysql" });
        return true;
      }
      if (url.pathname === "/api/session" && !write) {
        reply(res, 200, { token: csrf, runtime: "mysql-v1" });
        return true;
      }
      if (url.pathname === "/api/auth/me" && !write) {
        reply(res, 200, { principal: await auth.principal(req) });
        return true;
      }
      if (url.pathname === "/api/auth/login" && method === "POST") {
        const data = await body(req);
        const username = String(data.username || "");
        const guardKey = `${clientIp(req)}|${username.toLowerCase()}`;
        const locked = loginGuard.lockedSeconds(guardKey);
        if (locked > 0) {
          throw new HttpError(
            429,
            `尝试次数过多，请 ${Math.ceil(locked / 60)} 分钟后再试`,
          );
        }
        let result;
        try {
          result = await auth.login(username, String(data.password || ""));
        } catch (error) {
          if (error instanceof HttpError && error.status === 401) {
            loginGuard.recordFailure(guardKey);
          }
          throw error;
        }
        loginGuard.clear(guardKey);
        res.setHeader("Set-Cookie", sessionCookie(result.token, 8 * 60 * 60));
        reply(res, 200, { principal: result.principal });
        return true;
      }
      if (url.pathname === "/api/auth/logout" && method === "POST") {
        await auth.logout(req);
        res.setHeader("Set-Cookie", sessionCookie("", 0));
        reply(res, 200, { ok: true });
        return true;
      }
      if (url.pathname === "/api/auth/password" && method === "POST") {
        const principal = await auth.require(req, "user", true);
        const data = await body(req);
        await auth.changePassword(req, principal, String(data.password || ""));
        reply(res, 200, { ok: true });
        return true;
      }

      if (url.pathname === "/api/events" && !write) {
        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        });
        res.write("event: ready\ndata: {}\n\n");
        const listener = (kind: string) => {
          const eventName = kind === "articles" ? "articles-change" : "change";
          res.write(
            `event: ${eventName}\ndata: ${JSON.stringify({ kind })}\n\n`,
          );
        };
        database.listeners.add(listener);
        const timer = setInterval(() => res.write(": heartbeat\n\n"), 20000);
        req.on("close", () => {
          clearInterval(timer);
          database.listeners.delete(listener);
        });
        return true;
      }
      if (url.pathname === "/api/workspace" && !write) {
        const overview = await database.overview();
        const principal = await auth.principal(req);
        if (!principal)
          overview.posts.value = overview.posts.value.filter(
            (post) => post.published,
          );
        reply(res, 200, overview);
        return true;
      }
      if (url.pathname === "/api/runtime" && !write) {
        const [result, bedrock] = await Promise.all([
          runtime.get(Number(url.searchParams.get("interval")) || undefined),
          releases.latest(),
        ]);
        reply(res, 200, {
          ...result,
          versions: { bedrock, observedBedrock: runtime.observedBedrock() },
        });
        return true;
      }
      if (url.pathname === "/api/notices" && !write) {
        await auth.require(req, "admin");
        const runtimeHealth = await runtime.health();
        reply(
          res,
          200,
          (await database.notices(runtimeHealth)) satisfies Notice[],
        );
        return true;
      }

      const adminRoute = /^\/api\/(site|posts|settings|layout)$/.test(
        url.pathname,
      );
      if (adminRoute && method === "PUT") {
        const principal = await auth.require(req, "admin");
        const data = await body(req);
        const kind = url.pathname.slice(5) as
          | "site"
          | "posts"
          | "settings"
          | "layout";
        reply(
          res,
          200,
          await database.update(
            kind,
            data.value,
            String(data.revision || ""),
            principal.accountId,
          ),
        );
        return true;
      }
      if (url.pathname === "/api/notices" && method === "POST") {
        const principal = await auth.require(req, "admin");
        const payload = await body(req);
        if (typeof payload.acknowledge === "string" && payload.acknowledge.trim()) {
          await database.acknowledgeNotice(
            payload.acknowledge.trim().slice(0, 64),
            principal.accountId,
          );
          reply(res, 200, { ok: true, acknowledged: true });
          return true;
        }
        reply(res, 201, { delivery: "disabled-in-v1" });
        return true;
      }

      if (
        await handleAdminAndEcosystemRoutes({
          req,
          res,
          url,
          method,
          write,
          auth,
          database,
          runtime,
          ops,
        })
      ) {
        return true;
      }

      if (
        await handleArticlesAndMediaRoutes({
          req,
          res,
          url,
          method,
          write,
          auth,
          database,
        })
      ) {
        return true;
      }

      if (url.pathname === "/api/shutdown" && method === "POST") {
        await auth.require(req, "admin");
        reply(res, 200, { stopping: true });
        setTimeout(stop, 50);
        return true;
      }
      throw new HttpError(404, "接口不存在");
    } catch (error: any) {
      if (error instanceof ZodError)
        reply(res, 400, {
          error: "提交内容没有通过校验",
          issues: error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        });
      else if (error instanceof HttpError)
        reply(res, error.status, {
          error: error.message,
          details: error.details,
        });
      else {
        console.error(error);
        reply(res, 500, { error: "服务暂时无法完成这项操作" });
      }
    }
    return true;
  };
}
