import assert from "node:assert/strict";
import test from "node:test";
import { createApp, type AppInstance } from "../../server/app";
import { loadLocalEnv } from "../../server/env";

const externalBase = process.env.API_BASE_URL?.trim();
let app: AppInstance | null = null;
let base = externalBase || "";

test.before(async () => {
  if (externalBase) return;
  loadLocalEnv();
  app = createApp({ serveStatic: false, host: "127.0.0.1", port: 0 });
  try {
    const started = await app.start();
    base = started.url;
  } catch (error) {
    await app.close().catch(() => undefined);
    app = null;
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `集成测试启动失败（${message}）。请先运行 "npm run db:start" 或 "npm run db:docker:up" 启动本地 MySQL，或配置 .env.local 中的 MYSQL_* 与 ADMIN_INITIAL_PASSWORD（至少 12 个字符），或设置 API_BASE_URL 指向已运行的服务。`,
    );
  }
});

test.after(async () => {
  if (app) {
    await app.close();
    app = null;
  }
});

async function json(path: string, init?: RequestInit) {
  const response = await fetch(base + path, init);
  const data = (await response.json()) as Record<string, unknown>;
  return { response, data };
}

test("health endpoint keeps its response contract", async () => {
  const { response, data } = await json("/healthz");
  assert.equal(response.status, 200);
  assert.equal(data.ok, true);
  assert.equal(data.database, "mysql");
});

test("session bootstrap returns a write token without exposing account data", async () => {
  const { response, data } = await json("/api/session");
  assert.equal(response.status, 200);
  assert.equal(typeof data.token, "string");
  assert.equal(data.runtime, "mysql-v1");
  assert.equal("password" in data, false);
});

test("anonymous principal remains null", async () => {
  const { response, data } = await json("/api/auth/me");
  assert.equal(response.status, 200);
  assert.equal(data.principal, null);
});
