import http from "node:http";
import path from "node:path";
import { AppDatabase } from "./db";
import { createApi } from "./http";
import { createStaticHandler } from "./static";

export interface CreateAppOptions {
  host?: string;
  port?: number;
  serveStatic?: boolean;
  clientDistDir?: string;
}

export interface StartedApp {
  host: string;
  port: number;
  url: string;
}

export interface AppInstance {
  start(): Promise<StartedApp>;
  close(): Promise<void>;
}

/**
 * 创建统一的应用实例（可复用于生产入口、开发纯 API 模式与集成测试）。
 */
export function createApp(options: CreateAppOptions = {}): AppInstance {
  const host = options.host ?? (process.env.BIND_ADDRESS || "0.0.0.0");
  const port =
    options.port ??
    (process.env.PORT !== undefined && process.env.PORT !== ""
      ? Number(process.env.PORT)
      : 8080);
  const serveStatic = options.serveStatic ?? true;
  const clientDistDir =
    options.clientDistDir ?? path.resolve(process.cwd(), "dist/client");

  const database = new AppDatabase();
  const staticFile = serveStatic ? createStaticHandler(clientDistDir) : null;
  let apiHandler:
    | ((req: http.IncomingMessage, res: http.ServerResponse) => Promise<boolean>)
    | null = null;
  let server: http.Server | null = null;
  let pruneTimer: ReturnType<typeof setInterval> | null = null;
  let started: Promise<StartedApp> | null = null;
  let closing: Promise<void> | null = null;

  async function close(): Promise<void> {
    if (closing) return closing;
    closing = (async () => {
      if (pruneTimer) {
        clearInterval(pruneTimer);
        pruneTimer = null;
      }
      if (server) {
        const current = server;
        server = null;
        await new Promise<void>((resolve) => {
          current.close(() => resolve());
          current.closeAllConnections?.();
        });
      }
      await database.close();
    })();
    return closing;
  }

  async function start(): Promise<StartedApp> {
    if (started) return started;
    started = (async () => {
      await database.initialize();

      const httpServer = http.createServer(async (req, res) => {
        try {
          if (apiHandler && (await apiHandler(req, res))) return;
          if (staticFile) {
            await staticFile(req, res);
            return;
          }
          res.writeHead(404, {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
          });
          res.end(JSON.stringify({ error: "接口不存在" }));
        } catch (error) {
          console.error(error);
          if (!res.headersSent) {
            res.writeHead(500, {
              "Content-Type": "application/json; charset=utf-8",
              "Cache-Control": "no-store",
            });
          }
          res.end(JSON.stringify({ error: "服务暂时无法完成这项操作" }));
        }
      });

      server = httpServer;
      await new Promise<void>((resolve, reject) => {
        httpServer.once("error", reject);
        httpServer.listen(port, host, () => {
          httpServer.off("error", reject);
          resolve();
        });
      });

      const address = httpServer.address();
      const boundPort =
        typeof address === "object" && address ? address.port : port;
      const boundHost =
        typeof address === "object" && address ? address.address : host;
      const displayHost =
        boundHost === "0.0.0.0" || boundHost === "::" ? "127.0.0.1" : boundHost;
      const extraHosts =
        port === 0
          ? [`127.0.0.1:${boundPort}`, `localhost:${boundPort}`]
          : [];
      apiHandler = await createApi(
        database,
        () => {
          void close();
        },
        extraHosts,
      );

      pruneTimer = setInterval(
        () => {
          void database.pruneExpiredData().catch(() => undefined);
        },
        6 * 60 * 60 * 1000,
      );
      pruneTimer.unref?.();

      return {
        host: boundHost,
        port: boundPort,
        url: `http://${displayHost}:${boundPort}`,
      };
    })().catch(async (error) => {
      await close().catch(() => undefined);
      started = null;
      throw error;
    });

    return started;
  }

  return { start, close };
}
