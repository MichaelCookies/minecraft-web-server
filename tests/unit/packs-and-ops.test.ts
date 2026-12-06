import assert from "node:assert/strict";
import test from "node:test";
import {
  defaultPackCatalog,
  packCatalogSchema,
  resolvePrimaryPackDownload,
} from "../../shared/packs";
import { MockServerOpsProvider } from "../../server/ops-provider";

test("packCatalogSchema supports Micky Launcher fields, netdisk accessCode, and blocks XSS URLs", () => {
  const valid = packCatalogSchema.parse({
    packs: [
      {
        id: "fabric-create-mtr",
        title: "Java服基础整合包",
        description: "机械动力与铁路",
        author: "Server Team",
        versions: [
          {
            name: "1.20.1-r1",
            minecraft: "1.20.1",
            loader: "Fabric 0.19.5",
            location: "https://pan.quark.cn/s/example123",
            distributionType: "netdisk",
            provider: "夸克网盘",
            accessCode: "mcky",
            fileName: "Fabric-Create-MTR-1.20.1.zip",
            sizeLabel: "312 MB",
            sha256: "a".repeat(64),
            releasedAt: "2026-12-06",
            changelog: "首版发布",
          },
        ],
      },
    ],
    launcher: defaultPackCatalog.launcher,
  });

  const primary = resolvePrimaryPackDownload(valid);
  assert.ok(primary);
  assert.equal(primary.version.accessCode, "mcky");
  assert.equal(primary.version.provider, "夸克网盘");

  assert.throws(
    () =>
      packCatalogSchema.parse({
        packs: [
          {
            id: "bad-pack",
            title: "恶意链接测试",
            description: "",
            author: "tester",
            versions: [
              {
                name: "v1",
                minecraft: "1.20.1",
                loader: "Fabric",
                location: "javascript:alert(1)",
              },
            ],
          },
        ],
      }),
    /http\/https/,
  );
});

test("MockServerOpsProvider enforces idempotency keys, whitelist rules, and backup pinning", async () => {
  const ops = new MockServerOpsProvider();
  const initial = await ops.getOverview();
  assert.equal(initial.provider, "mock");
  assert.equal(initial.selected, "java");

  const job1 = await ops.submitJob({
    operation: "refresh-status",
    idempotencyKey: "req-refresh-0001",
  });
  const job1Replay = await ops.submitJob({
    operation: "refresh-status",
    idempotencyKey: "req-refresh-0001",
  });
  assert.equal(job1.id, job1Replay.id);

  await assert.rejects(
    () =>
      ops.submitJob({
        operation: "restart",
        idempotencyKey: "req-refresh-0001",
      }),
    /幂等键/,
  );

  const afterAdd = await ops.addWhitelist({ name: "CookieFriend" });
  assert.equal(
    afterAdd.some((p) => p.name === "CookieFriend"),
    true,
  );
  const afterRemove = await ops.removeWhitelist("CookieFriend");
  assert.equal(
    afterRemove.some((p) => p.name === "CookieFriend"),
    false,
  );

  await assert.rejects(
    () => ops.removeWhitelist("ServerOwner"),
    /不可移出白名单/,
  );
  await assert.rejects(
    () => ops.removeWhitelist("serverowner"),
    /不可移出白名单/,
  );

  const bkList = await ops.getBackups();
  const autoArchive = bkList.backups.find((b) => !b.pinned);
  assert.ok(autoArchive);
  const pinned = await ops.pinBackup({
    filename: autoArchive.filename,
    pinned: true,
    label: "铁路通车纪念",
  });
  assert.equal(pinned.pinned, true);
  assert.equal(pinned.label, "铁路通车纪念");
});
