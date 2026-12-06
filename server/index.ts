import { loadLocalEnv } from "./env";
import { createApp } from "./app";

loadLocalEnv();

const port =
  process.env.PORT !== undefined && process.env.PORT !== ""
    ? Number(process.env.PORT)
    : 8080;
const host = process.env.BIND_ADDRESS || "0.0.0.0";
const serveStatic = !["0", "false"].includes(
  (process.env.SERVE_STATIC || "").trim().toLowerCase(),
);

const app = createApp({ host, port, serveStatic });

let exiting = false;
/** 优雅退出：幂等关闭 HTTP 服务与数据库连接池。 */
async function shutdown() {
  if (exiting) return;
  exiting = true;
  try {
    await app.close();
  } finally {
    process.exit(0);
  }
}

process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());

const address = await app.start();
console.log(`[web-server] listening on ${address.url}`);
