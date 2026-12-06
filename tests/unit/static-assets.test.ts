import assert from "node:assert/strict";
import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createStaticHandler } from "../../server/static";

/** 在临时 dist 目录上启动静态服务，返回服务地址与清理函数。 */
async function startStaticServer(files: Record<string, string>) {
  const dist = await fs.mkdtemp(path.join(os.tmpdir(), "static-test-"));
  for (const [name, body] of Object.entries(files)) {
    const target = path.join(dist, name);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, body);
  }
  const server = http.createServer(
    async (req, res) => await createStaticHandler(dist)(req, res),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const base = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
  return {
    base,
    async close() {
      server.close();
      await fs.rm(dist, { recursive: true, force: true });
    },
  };
}

test("index.html is served as text/html", async () => {
  const server = await startStaticServer({ "index.html": "<!doctype html>" });
  try {
    const response = await fetch(server.base + "/");
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") || "", /text\/html/);
  } finally {
    await server.close();
  }
});

test("javascript assets keep their script content type", async () => {
  const server = await startStaticServer({
    "index.html": "<!doctype html>",
    "assets/index.js": "console.log(1)",
  });
  try {
    const response = await fetch(server.base + "/assets/index.js");
    assert.equal(response.status, 200);
    assert.match(
      response.headers.get("content-type") || "",
      /text\/javascript/,
    );
  } finally {
    await server.close();
  }
});

test("unknown client routes fall back to the SPA entrypoint", async () => {
  const server = await startStaticServer({ "index.html": "<!doctype html>" });
  try {
    const response = await fetch(server.base + "/admin/posts");
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") || "", /text\/html/);
  } finally {
    await server.close();
  }
});

test("paths escaping dist fall back to the SPA entrypoint", async () => {
  const server = await startStaticServer({ "index.html": "<!doctype html>" });
  try {
    const response = await fetch(server.base + "/../server/db.ts");
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") || "", /text\/html/);
  } finally {
    await server.close();
  }
});
