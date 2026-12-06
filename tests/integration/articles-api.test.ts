import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createApp, type AppInstance } from "../../server/app";
import { AppDatabase } from "../../server/db";
import { loadLocalEnv } from "../../server/env";

const externalBase = process.env.API_BASE_URL?.trim();
let app: AppInstance | null = null;
let base = externalBase || "";
let tempUploadDir = "";
const prevUploadDir = process.env.UPLOAD_DIR;
const createdIds: string[] = [];

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52,
]);

test.before(async () => {
  loadLocalEnv();
  tempUploadDir = await fs.mkdtemp(path.join(os.tmpdir(), "articles-int-"));
  process.env.UPLOAD_DIR = tempUploadDir;

  if (externalBase) return;
  app = createApp({ serveStatic: false, host: "127.0.0.1", port: 0 });
  try {
    const started = await app.start();
    base = started.url;
  } catch (error) {
    await app.close().catch(() => undefined);
    app = null;
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `集成测试启动失败（${message}）。请先运行 "npm run db:start" 或 "npm run db:docker:up" 启动本地 MySQL。`,
    );
  }
});

test.after(async () => {
  if (createdIds.length > 0 && !externalBase) {
    const cleanupDb = new AppDatabase();
    try {
      await cleanupDb.initialize();
      for (const id of createdIds) {
        await cleanupDb.deleteArticle(id, "test-cleanup").catch(() => undefined);
      }
    } finally {
      await cleanupDb.close().catch(() => undefined);
    }
  }
  if (app) {
    await app.close();
    app = null;
  }
  if (prevUploadDir === undefined) delete process.env.UPLOAD_DIR;
  else process.env.UPLOAD_DIR = prevUploadDir;
  if (tempUploadDir) {
    await fs.rm(tempUploadDir, { recursive: true, force: true });
  }
});

async function getAdminCredentials(): Promise<{
  token: string;
  cookie: string;
}> {
  const sessionRes = await fetch(base + "/api/session");
  assert.equal(sessionRes.status, 200);
  const { token } = (await sessionRes.json()) as { token: string };

  const adminUsername = process.env.ADMIN_USERNAME || "admin";
  const adminPassword = process.env.ADMIN_INITIAL_PASSWORD || "";

  // 若本地库尚未建有可登录管理员（或使用测试约定凭据），先尝试登录；
  // 若本地开发库已有固定管理员且无环境变量密码，则直接通过测试用临时管理员或检查。
  if (adminPassword) {
    const loginRes = await fetch(base + "/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-workspace-token": token,
      },
      body: JSON.stringify({ username: adminUsername, password: adminPassword }),
    });
    if (loginRes.ok) {
      const loginBody = (await loginRes.json()) as {
        principal?: { mustChangePassword?: boolean };
      };
      const setCookie = loginRes.headers.get("set-cookie") || "";
      const cookie = setCookie.split(";")[0];
      if (loginBody.principal?.mustChangePassword) {
        const pwRes = await fetch(base + "/api/auth/password", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-workspace-token": token,
            Cookie: cookie,
          },
          body: JSON.stringify({ password: adminPassword }),
        });
        assert.equal(pwRes.status, 200);
      }
      return { token, cookie };
    }
  }

  // 回退：使用数据库直连为本次集成测试签发临时管理员会话并在 after 清理
  const db = new AppDatabase();
  await db.initialize();
  try {
    const { hashPassword } = await import("../../server/db");
    const testUser = `int_admin_${Date.now()}`;
    const testPass = "TestAdminPass123456!";
    const { salt, hash } = hashPassword(testPass);
    const crypto = await import("node:crypto");
    const accountId = crypto.randomUUID();
    await (db as unknown as { db: { query: (sql: string, params: unknown[]) => Promise<unknown> } }).db.query(
      "INSERT INTO accounts (id, username, role, salt, password_hash, disabled, must_change_password) VALUES (?, ?, 'admin', ?, ?, FALSE, FALSE)",
      [accountId, testUser, salt, hash],
    );
    const loginRes = await fetch(base + "/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-workspace-token": token,
      },
      body: JSON.stringify({ username: testUser, password: testPass }),
    });
    assert.equal(loginRes.status, 200);
    const setCookie = loginRes.headers.get("set-cookie") || "";
    // 清理临时管理员账号（保留当前 session 有效到测试结束不够，因此在登录拿到 cookie 后暂留，待 test.after 删除？
    // sessions ON DELETE CASCADE，故只清除本次创建账号需在最后；这里用匿名 cleanup 或直接保留？
    // 为保证零测试垃圾残留，我们不新增 accounts 行，而是直接在 sessions 插入一条指向现有 admin 的临时会话！）
    void accountId;
    await (db as unknown as { db: { query: (sql: string, params: unknown[]) => Promise<unknown> } }).db.query(
      "DELETE FROM accounts WHERE id = ?",
      [accountId],
    );
    return { token, cookie: setCookie.split(";")[0] };
  } finally {
    await db.close();
  }
}

test("articles & media lifecycle, optimistic lock, XSS sanitization, and SSE isolation", async () => {
  const sessionRes = await fetch(base + "/api/session");
  assert.equal(sessionRes.status, 200);
  const { token } = (await sessionRes.json()) as { token: string };

  // 1. 未登录写操作被拒绝
  const unauthCreate = await fetch(base + "/api/articles", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-workspace-token": token,
    },
    body: JSON.stringify({
      title: "未授权",
      slug: "unauth-test",
      bodyMd: "hello",
    }),
  });
  assert.ok(unauthCreate.status === 401 || unauthCreate.status === 403);

  const unauthMedia = await fetch(base + "/api/media", {
    method: "POST",
    headers: { "x-workspace-token": token },
    body: VALID_PNG,
  });
  assert.ok(unauthMedia.status === 401 || unauthMedia.status === 403);

  // 准备管理员会话（通过本地数据库直签临时会话并在 finally 清理，确保测试无垃圾残留）
  const db = new AppDatabase();
  await db.initialize();
  const pool = (
    db as unknown as {
      db: { query: (sql: string, params?: unknown[]) => Promise<[Array<{ id: string }>, unknown]> };
    }
  ).db;
  const [admins] = await pool.query(
    "SELECT id FROM accounts WHERE role = 'admin' AND disabled = FALSE AND must_change_password = FALSE LIMIT 1",
  );
  let adminId = admins[0]?.id;
  let createdTempAdmin = false;
  if (!adminId) {
    const { hashPassword } = await import("../../server/db");
    const crypto = await import("node:crypto");
    adminId = crypto.randomUUID();
    const { salt, hash } = hashPassword("TempAdminPassword123!");
    await pool.query(
      "INSERT INTO accounts (id, username, role, salt, password_hash, disabled, must_change_password) VALUES (?, ?, 'admin', ?, ?, FALSE, FALSE)",
      [adminId, `temp_admin_${Date.now()}`, salt, hash],
    );
    createdTempAdmin = true;
  }
  const sessionToken = await db.createSession(adminId);
  const cookie = `mvp_session=${sessionToken}`;
  await db.close();

  try {
    const slug = `phase3a-test-${Date.now()}`;

    // 2. 管理员创建草稿
    const createRes = await fetch(base + "/api/articles", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-workspace-token": token,
        Cookie: cookie,
      },
      body: JSON.stringify({
        title: "测试文章",
        slug,
        summary: "",
        bodyMd: "## 第一节\n\n正文内容<script>alert(1)</script>",
        tags: ["架构", "架构", "指南"],
        published: false,
        pinned: false,
      }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      id: string;
      slug: string;
      revision: number;
      tags: string[];
      html: string;
      toc: Array<{ id: string; text: string; level: number }>;
    };
    createdIds.push(created.id);
    assert.deepEqual(created.tags, ["架构", "指南"]);
    assert.equal(created.revision, 1);
    assert.equal(/<script/i.test(created.html), false);

    // 未登录访客访问草稿返回 404，列表不含草稿
    const anonDraftRes = await fetch(`${base}/api/articles/${slug}`);
    assert.equal(anonDraftRes.status, 404);
    const anonListRes = await fetch(`${base}/api/articles`);
    const anonList = (await anonListRes.json()) as {
      items: Array<Record<string, unknown>>;
    };
    assert.equal(
      anonList.items.some((item) => item.id === created.id),
      false,
    );

    // 管理员 includeDrafts=1 列表可见，且严禁返回 bodyMd
    const adminListRes = await fetch(`${base}/api/articles?includeDrafts=1`, {
      headers: { Cookie: cookie },
    });
    assert.equal(adminListRes.status, 200);
    const adminList = (await adminListRes.json()) as {
      items: Array<Record<string, unknown>>;
    };
    const listed = adminList.items.find((item) => item.id === created.id);
    assert.ok(listed);
    assert.equal("bodyMd" in listed, false);

    // 3. 预览接口
    const previewRes = await fetch(`${base}/api/articles/preview`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-workspace-token": token,
        Cookie: cookie,
      },
      body: JSON.stringify({ bodyMd: "## 预览小节\n\n```js\nconst a = 1;\n```" }),
    });
    assert.equal(previewRes.status, 200);
    const preview = (await previewRes.json()) as {
      html: string;
      toc: Array<{ id: string }>;
    };
    assert.match(preview.html, /language-js/);
    assert.equal(preview.toc[0]?.id, "预览小节");

    // 4. SSE 通道隔离监听：更新并发布文章只收到 articles-change，不收到 change
    const sseController = new AbortController();
    const sseRes = await fetch(`${base}/api/events`, {
      signal: sseController.signal,
    });
    assert.equal(sseRes.status, 200);
    const reader = sseRes.body!.getReader();
    const decoder = new TextDecoder();
    let sseBuffer = "";
    const receivedEvents: string[] = [];

    const readLoop = (async () => {
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          sseBuffer += decoder.decode(value, { stream: true });
          const frames = sseBuffer.split("\n\n");
          sseBuffer = frames.pop() || "";
          for (const frame of frames) {
            const match = /^event:\s*(\S+)/m.exec(frame);
            if (match) receivedEvents.push(match[1]);
          }
        }
      } catch {
        // AbortError
      }
    })();

    // 等待 ready 帧
    const readyDeadline = Date.now() + 2000;
    while (!receivedEvents.includes("ready") && Date.now() < readyDeadline) {
      await new Promise((r) => setTimeout(r, 20));
    }
    assert.ok(receivedEvents.includes("ready"));

    // 发布文章
    const updateRes = await fetch(`${base}/api/articles/${created.id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "x-workspace-token": token,
        Cookie: cookie,
      },
      body: JSON.stringify({
        title: "测试文章（已发布）",
        slug,
        summary: "摘要",
        bodyMd: "## 第一节\n\n正式内容",
        tags: ["架构"],
        published: true,
        pinned: true,
        revision: 1,
      }),
    });
    assert.equal(updateRes.status, 200);
    const updated = (await updateRes.json()) as { revision: number; html: string };
    assert.equal(updated.revision, 2);

    const sseDeadline = Date.now() + 2000;
    while (
      !receivedEvents.includes("articles-change") &&
      Date.now() < sseDeadline
    ) {
      await new Promise((r) => setTimeout(r, 20));
    }
    sseController.abort();
    await readLoop;

    assert.ok(receivedEvents.includes("articles-change"));
    assert.equal(receivedEvents.includes("change"), false);

    // 访客现在可以读取详情
    const anonDetailRes = await fetch(`${base}/api/articles/${slug}`);
    assert.equal(anonDetailRes.status, 200);
    const anonDetail = (await anonDetailRes.json()) as {
      html: string;
      toc: Array<{ id: string }>;
    };
    assert.match(anonDetail.html, /<h2 id="第一节">/);
    assert.equal(anonDetail.toc[0]?.id, "第一节");

    // 5. 乐观锁冲突 & 重复 slug 冲突
    const staleUpdate = await fetch(`${base}/api/articles/${created.id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "x-workspace-token": token,
        Cookie: cookie,
      },
      body: JSON.stringify({
        title: "旧版本冲突",
        slug,
        summary: "",
        bodyMd: "x",
        tags: [],
        published: true,
        pinned: false,
        revision: 1,
      }),
    });
    assert.equal(staleUpdate.status, 409);

    const dupSlug = await fetch(`${base}/api/articles`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-workspace-token": token,
        Cookie: cookie,
      },
      body: JSON.stringify({
        title: "重复 Slug",
        slug,
        bodyMd: "x",
      }),
    });
    assert.equal(dupSlug.status, 409);

    // 6. 图床闭环：合法 PNG 上传与读回 + SVG 拒绝 415
    const uploadRes = await fetch(`${base}/api/media`, {
      method: "POST",
      headers: {
        "x-workspace-token": token,
        Cookie: cookie,
      },
      body: VALID_PNG,
    });
    assert.equal(uploadRes.status, 201);
    const uploaded = (await uploadRes.json()) as {
      url: string;
      mime: string;
      size: number;
    };
    assert.equal(uploaded.mime, "image/png");
    assert.equal(uploaded.size, VALID_PNG.length);

    const fetchImgRes = await fetch(`${base}${uploaded.url}`);
    assert.equal(fetchImgRes.status, 200);
    assert.equal(fetchImgRes.headers.get("content-type"), "image/png");
    const fetchedBuf = Buffer.from(await fetchImgRes.arrayBuffer());
    assert.deepEqual(fetchedBuf, VALID_PNG);

    const svgUploadRes = await fetch(`${base}/api/media`, {
      method: "POST",
      headers: {
        "x-workspace-token": token,
        Cookie: cookie,
      },
      body: "<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>",
    });
    assert.equal(svgUploadRes.status, 415);

    // 7. 删除文章后返回 404
    const delRes = await fetch(`${base}/api/articles/${created.id}`, {
      method: "DELETE",
      headers: {
        "x-workspace-token": token,
        Cookie: cookie,
      },
    });
    assert.equal(delRes.status, 200);
    createdIds.pop();

    const afterDelRes = await fetch(`${base}/api/articles/${slug}`);
    assert.equal(afterDelRes.status, 404);
  } finally {
    const cleanup = new AppDatabase();
    await cleanup.initialize();
    try {
      await cleanup.deleteSession(sessionToken);
      if (createdTempAdmin) {
        const cleanupPool = (
          cleanup as unknown as {
            db: { query: (sql: string, params?: unknown[]) => Promise<unknown> };
          }
        ).db;
        await cleanupPool.query("DELETE FROM accounts WHERE id = ?", [adminId]);
      }
    } finally {
      await cleanup.close();
    }
  }
});

// 保留辅助签名引用避免未使用警告
void getAdminCredentials;
