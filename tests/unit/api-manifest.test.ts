import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import {
  API_ENDPOINTS,
  WEB_API_PROTOCOL_VERSION,
  type ApiAuthLevel,
} from "../../shared/api-manifest";

const root = process.cwd();
const validAuthLevels = new Set<ApiAuthLevel>([
  "public",
  "token",
  "user",
  "admin",
]);

test("API_ENDPOINTS manifest has unique method+path entries and valid metadata", () => {
  assert.equal(WEB_API_PROTOCOL_VERSION, 1);
  assert.ok(API_ENDPOINTS.length >= 35, "expected complete endpoint manifest");

  const seen = new Set<string>();
  for (const ep of API_ENDPOINTS) {
    const key = `${ep.method} ${ep.path}`;
    assert.equal(seen.has(key), false, `duplicate endpoint in manifest: ${key}`);
    seen.add(key);
    assert.ok(
      ep.path === "/healthz" || ep.path.startsWith("/api/"),
      `unexpected endpoint path prefix: ${ep.path}`,
    );
    assert.ok(
      validAuthLevels.has(ep.auth),
      `invalid auth level "${ep.auth}" on ${key}`,
    );
    assert.ok(ep.summary.trim().length > 0, `empty summary on ${key}`);
  }
});

test("docs/reference/WEB_API.md stays 1:1 synchronized with shared/api-manifest.ts", async () => {
  const docPath = path.join(root, "docs/reference/WEB_API.md");
  const markdown = await fs.readFile(docPath, "utf8");
  const rowRegex =
    /^\|\s*`(GET|POST|PUT|PATCH|DELETE)`\s*\|\s*`([^`]+)`\s*\|\s*`(public|token|user|admin)`\s*\|/gm;

  const documented = new Map<string, ApiAuthLevel>();
  let match: RegExpExecArray | null;
  while ((match = rowRegex.exec(markdown)) !== null) {
    const key = `${match[1]} ${match[2]}`;
    assert.equal(
      documented.has(key),
      false,
      `duplicate endpoint row in WEB_API.md: ${key}`,
    );
    documented.set(key, match[3] as ApiAuthLevel);
  }

  const manifestMap = new Map<string, ApiAuthLevel>(
    API_ENDPOINTS.map((ep) => [`${ep.method} ${ep.path}`, ep.auth]),
  );

  const missingInDoc = [...manifestMap.keys()].filter(
    (key) => !documented.has(key),
  );
  const extraInDoc = [...documented.keys()].filter(
    (key) => !manifestMap.has(key),
  );
  const authMismatch: string[] = [];

  for (const [key, manifestAuth] of manifestMap) {
    const docAuth = documented.get(key);
    if (docAuth && docAuth !== manifestAuth) {
      authMismatch.push(
        `${key}: manifest auth="${manifestAuth}" vs WEB_API.md auth="${docAuth}"`,
      );
    }
  }

  assert.deepEqual(
    missingInDoc,
    [],
    `Endpoints in shared/api-manifest.ts missing from WEB_API.md:\n${missingInDoc.join("\n")}`,
  );
  assert.deepEqual(
    extraInDoc,
    [],
    `Endpoints in WEB_API.md missing from shared/api-manifest.ts:\n${extraInDoc.join("\n")}`,
  );
  assert.deepEqual(
    authMismatch,
    [],
    `Auth level mismatches between manifest and WEB_API.md:\n${authMismatch.join("\n")}`,
  );
});
