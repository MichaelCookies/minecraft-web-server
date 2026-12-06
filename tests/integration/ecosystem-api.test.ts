import assert from "node:assert/strict";
import test from "node:test";
import { API_ENDPOINTS, WEB_API_PROTOCOL_VERSION } from "../../shared/api-manifest";
import { createApp, type AppInstance } from "../../server/app";
import { loadLocalEnv } from "../../server/env";

let app: AppInstance | null = null;
let base = "";

test.before(async () => {
  loadLocalEnv();
  app = createApp({ serveStatic: false, host: "127.0.0.1", port: 0 });
  const started = await app.start();
  base = started.url;
});

test.after(async () => {
  if (app) {
    await app.close();
    app = null;
  }
});

test("GET /api/describe returns protocol v1 and full 41-endpoint manifest", async () => {
  const res = await fetch(`${base}/api/describe`);
  assert.equal(res.status, 200);
  const body = (await res.json()) as {
    protocol: number;
    endpoints: unknown[];
  };
  assert.equal(body.protocol, WEB_API_PROTOCOL_VERSION);
  assert.equal(body.endpoints.length, API_ENDPOINTS.length);
});

test("GET /api/packs and /api/v1/packs.json support ETag 304 and Micky Launcher schema", async () => {
  const res1 = await fetch(`${base}/api/packs`);
  assert.equal(res1.status, 200);
  const etag = res1.headers.get("etag");
  assert.ok(etag && etag.startsWith('"'));
  const data = (await res1.json()) as { packs: unknown[]; launcher: unknown };
  assert.equal(Array.isArray(data.packs), true);
  assert.equal(typeof data.launcher, "object");

  const res304 = await fetch(`${base}/api/v1/packs.json`, {
    headers: { "If-None-Match": etag },
  });
  assert.equal(res304.status, 304);
});

test("GET /api/runtime/history returns valid points array and admin endpoints block anonymous callers", async () => {
  const histRes = await fetch(`${base}/api/runtime/history`);
  assert.equal(histRes.status, 200);
  const histBody = (await histRes.json()) as {
    points: unknown[];
    source: string;
  };
  assert.equal(Array.isArray(histBody.points), true);

  const sessionRes = await fetch(`${base}/api/session`);
  const { token } = (await sessionRes.json()) as { token: string };

  for (const protectedPath of [
    "/api/admin/accounts",
    "/api/admin/audit",
    "/api/admin/ops/status",
    "/api/admin/ops/whitelist",
    "/api/admin/ops/backups",
  ]) {
    const r = await fetch(`${base}${protectedPath}`);
    assert.equal(
      r.status,
      401,
      `expected 401 on anonymous GET ${protectedPath}, got ${r.status}`,
    );
  }

  const unauthPutPacks = await fetch(`${base}/api/packs`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      "X-Workspace-Token": token,
    },
    body: JSON.stringify({ value: { packs: [] }, revision: "none" }),
  });
  assert.equal(unauthPutPacks.status, 401);
});

test("multi-user switching records actorRole/username in audit and protects built-in admin", async () => {
  const sessionRes = await fetch(`${base}/api/session`);
  const { token } = (await sessionRes.json()) as { token: string };

  const adminUser = process.env.ADMIN_USERNAME || "admin";
  const adminPass =
    process.env.ADMIN_INITIAL_PASSWORD || "TestInitialPass123456!";

  const adminLoginRes = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Workspace-Token": token,
    },
    body: JSON.stringify({ username: adminUser, password: adminPass }),
  });
  assert.equal(adminLoginRes.status, 200);
  const adminLoginBody = (await adminLoginRes.json()) as {
    principal: { accountId: string; mustChangePassword: boolean };
  };
  const adminCookie = (adminLoginRes.headers.get("set-cookie") || "").split(
    ";",
  )[0];

  if (adminLoginBody.principal.mustChangePassword) {
    const pwRes = await fetch(`${base}/api/auth/password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Workspace-Token": token,
        Cookie: adminCookie,
      },
      body: JSON.stringify({ password: adminPass }),
    });
    assert.equal(pwRes.status, 200);
  }

  // 内置 admin 不可降级或停用
  const demoteAdminRes = await fetch(
    `${base}/api/admin/accounts/${encodeURIComponent(adminLoginBody.principal.accountId)}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "X-Workspace-Token": token,
        Cookie: adminCookie,
      },
      body: JSON.stringify({ role: "user" }),
    },
  );
  assert.equal(demoteAdminRes.status, 400);

  // 创建受邀用户并模拟用户切换登录 + 退出
  const friendName = `friend_${Date.now().toString(36)}`;
  const friendInitPass = "InvitedFriendPass123!";
  const createFriendRes = await fetch(`${base}/api/admin/accounts`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Workspace-Token": token,
      Cookie: adminCookie,
    },
    body: JSON.stringify({
      username: friendName,
      role: "user",
      initialPassword: friendInitPass,
    }),
  });
  assert.equal(createFriendRes.status, 201);

  const friendLoginRes = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Workspace-Token": token,
    },
    body: JSON.stringify({ username: friendName, password: friendInitPass }),
  });
  assert.equal(friendLoginRes.status, 200);
  const friendCookie = (friendLoginRes.headers.get("set-cookie") || "").split(
    ";",
  )[0];

  const friendLogoutRes = await fetch(`${base}/api/auth/logout`, {
    method: "POST",
    headers: {
      "X-Workspace-Token": token,
      Cookie: friendCookie,
    },
  });
  assert.equal(friendLogoutRes.status, 200);

  // 管理员查看审计记录：同时包含 admin(admin) 与受邀用户(user) 的登录/登出轨迹
  const auditRes = await fetch(`${base}/api/admin/audit?limit=30`, {
    headers: { Cookie: adminCookie },
  });
  assert.equal(auditRes.status, 200);
  const { entries } = (await auditRes.json()) as {
    entries: Array<{
      username: string | null;
      actorRole: string;
      action: string;
    }>;
  };
  assert.equal(
    entries.some(
      (e) =>
        e.username === friendName &&
        e.actorRole === "user" &&
        e.action === "login",
    ),
    true,
  );
  assert.equal(
    entries.some(
      (e) =>
        e.username === friendName &&
        e.actorRole === "user" &&
        e.action === "logout",
    ),
    true,
  );
  assert.equal(
    entries.some(
      (e) => e.actorRole === "admin" && e.action === "create_account",
    ),
    true,
  );
});
