import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { resolvePkgBin, resolvePkgImport } from "./lib/bin.mjs";
import { ensureLocalMysql } from "./lib/local-mysql.mjs";

const root = process.cwd();

/** 同步执行 Node 脚本，非 0 退出时立即透传退出码中止流程。 */
function runNode(args, extraEnv = {}) {
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, ...extraEnv },
  });
  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

/** 收集目录下全部 .test.ts 文件，避免 Windows 不展开通配符。 */
function collectTests(relativeDir) {
  const dir = path.resolve(root, relativeDir);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".test.ts"))
    .sort()
    .map((name) => path.join(relativeDir, name));
}

function checkShared() {
  runNode([
    resolvePkgBin("typescript", "tsc"),
    "-p",
    "tsconfig.shared.json",
    "--noEmit",
  ]);
}

function checkServer() {
  runNode([
    resolvePkgBin("typescript", "tsc"),
    "-p",
    "tsconfig.server.json",
    "--noEmit",
  ]);
}

function checkClient() {
  runNode([resolvePkgBin("vue-tsc"), "-p", "tsconfig.client.json", "--noEmit"]);
}

function buildClient() {
  runNode([resolvePkgBin("vite"), "build"]);
}

function buildServer() {
  runNode([path.resolve(root, "scripts/build-server.mjs")]);
  runNode(["--check", path.resolve(root, "dist/server/index.mjs")]);
}

function testUnit() {
  const files = collectTests("tests/unit");
  if (files.length === 0) {
    console.error("tests/unit 下没有可运行的测试文件。");
    process.exit(1);
  }
  runNode(["--import", resolvePkgImport("tsx"), "--test", ...files]);
}

async function testIntegration() {
  const files = collectTests("tests/integration");
  if (files.length === 0) {
    console.error("tests/integration 下没有可运行的测试文件。");
    process.exit(1);
  }
  const dbEnv = process.env.API_BASE_URL?.trim()
    ? {}
    : {
        ...(await ensureLocalMysql(root)),
        MYSQL_DATABASE:
          process.env.MYSQL_TEST_DATABASE || "micky_game_world_test",
        ADMIN_INITIAL_PASSWORD:
          process.env.ADMIN_INITIAL_PASSWORD || "TestInitialPass123456!",
      };
  runNode(["--import", resolvePkgImport("tsx"), "--test", ...files], dbEnv);
}

async function adminReset() {
  const dbEnv = await ensureLocalMysql(root);
  runNode(
    [
      "--import",
      resolvePkgImport("tsx"),
      path.resolve(root, "scripts/reset-admin-password.mjs"),
      ...process.argv.slice(3),
    ],
    dbEnv,
  );
}

const commands = {
  "check:shared": checkShared,
  "check:server": checkServer,
  "check:client": checkClient,
  check() {
    checkShared();
    checkServer();
    checkClient();
  },
  "build:client": buildClient,
  "build:server": buildServer,
  build() {
    commands.check();
    buildClient();
    buildServer();
  },
  "test:unit": testUnit,
  "test:integration": testIntegration,
  "admin:reset": adminReset,
};

const task = process.argv[2];
if (!task || !(task in commands)) {
  console.error(
    `未知任务 "${task || ""}"。可用任务：${Object.keys(commands).join(", ")}`,
  );
  process.exit(1);
}

try {
  await commands[task]();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
