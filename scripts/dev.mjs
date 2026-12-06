import { spawn } from "node:child_process";
import http from "node:http";
import { resolvePkgBin } from "./lib/bin.mjs";
import { applyLocalEnv, ensureLocalMysql } from "./lib/local-mysql.mjs";

const root = process.cwd();
applyLocalEnv(root);

const apiPort = Number(process.env.API_PORT) || 18081;
const webPort = Number(process.env.WEB_DEV_PORT) || 18080;

/** 探测后端 /healthz 接口是否返回 200。 */
function probeHealthz(port, hostHeader) {
  return new Promise((resolve) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port,
        path: "/healthz",
        method: "GET",
        headers: { Host: hostHeader },
        timeout: 800,
      },
      (res) => {
        res.resume();
        resolve(res.statusCode === 200);
      },
    );
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
    req.on("error", () => resolve(false));
    req.end();
  });
}

function terminateChild(child) {
  if (!child || child.exitCode !== null || child.killed) return;
  try {
    child.kill("SIGTERM");
  } catch {
    child.kill();
  }
}

// 阶段 1：确保本地或显式配置的 MySQL 就绪
let dbEnv;
try {
  dbEnv = await ensureLocalMysql(root);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

const tsxBin = resolvePkgBin("tsx");
const viteBin = resolvePkgBin("vite");
const childEnv = { ...process.env, ...dbEnv };

// 阶段 2：启动 API 并等待 /healthz 返回 200
const apiProc = spawn(process.execPath, [tsxBin, "watch", "server/index.ts"], {
  cwd: root,
  stdio: ["ignore", "inherit", "inherit"],
  env: {
    ...childEnv,
    SERVE_STATIC: "0",
    BIND_ADDRESS: "127.0.0.1",
    PORT: String(apiPort),
  },
});

const allowedFirstHost = (process.env.APP_ALLOWED_HOSTS || "")
  .split(",")
  .map((item) => item.trim())
  .find(Boolean);
const probeHostHeader = allowedFirstHost || `127.0.0.1:${webPort}`;

let apiExited = false;
let apiExitInfo = "";
const onEarlyApiExit = (code, signal) => {
  apiExited = true;
  apiExitInfo = signal ? `信号 ${signal}` : `退出码 ${code ?? 1}`;
};
apiProc.once("exit", onEarlyApiExit);

const healthDeadline = Date.now() + 15_000;
let healthy = false;
while (!apiExited && Date.now() < healthDeadline) {
  if (await probeHealthz(apiPort, probeHostHeader)) {
    healthy = true;
    break;
  }
  await new Promise((resolve) => setTimeout(resolve, 250));
}

apiProc.off("exit", onEarlyApiExit);

if (!healthy) {
  terminateChild(apiProc);
  console.error(
    apiExited
      ? `[dev] API 进程在就绪前意外退出（${apiExitInfo}），已中止启动 Vite。请检查数据库账号密码或 ADMIN_INITIAL_PASSWORD（首次初始化至少 12 个字符）。`
      : `[dev] 等待 API http://127.0.0.1:${apiPort}/healthz 超时（15s），已中止启动 Vite。`,
  );
  process.exit(1);
}

console.log(`[dev] API 已就绪 (http://127.0.0.1:${apiPort}/healthz)`);

// 阶段 3：API 健康后拉起 Vite 开发服务器（关闭子进程 stdin 防止后台非 TTY 模式下收到 EOF 自动退出）
const webProc = spawn(process.execPath, [viteBin], {
  cwd: root,
  stdio: ["ignore", "inherit", "inherit"],
  env: childEnv,
});

const children = [apiProc, webProc];
let shuttingDown = false;

/** 优雅清理 API 与 Vite 子进程（不触碰独立复用的 mysqld）。 */
function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    terminateChild(child);
  }
  setTimeout(() => process.exit(exitCode), 150);
}

for (const child of children) {
  child.on("exit", (code, signal) => {
    if (!shuttingDown) {
      shutdown(code ?? (signal ? 1 : 0));
    }
  });
}

process.once("SIGINT", () => shutdown(0));
process.once("SIGTERM", () => shutdown(0));
