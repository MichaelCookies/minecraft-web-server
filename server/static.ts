import type { IncomingMessage, ServerResponse } from "node:http";
import fs from "node:fs/promises";
import path from "node:path";

/** 静态资源扩展名到 Content-Type 的映射。 */
const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

/** 返回静态文件对应的 Content-Type，未知类型按二进制流处理。 */
export function contentType(file: string): string {
  return (
    MIME_TYPES[path.extname(file).toLowerCase()] || "application/octet-stream"
  );
}

/**
 * 构造 dist 目录的静态资源处理器。
 *
 * 命中现有文件时按扩展名返回对应 Content-Type；未命中时回退到
 * index.html，作为单页应用客户端路由的服务端入口。
 */
export function createStaticHandler(dist: string) {
  return async function staticFile(
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<void> {
    const requestPath = decodeURIComponent(
      new URL(req.url || "/", "http://localhost").pathname,
    );
    const relative = requestPath === "/" ? "index.html" : requestPath.slice(1);
    const candidate = path.resolve(dist, relative);
    const insideDist =
      candidate === dist || candidate.startsWith(dist + path.sep);
    const file = insideDist ? candidate : path.join(dist, "index.html");
    try {
      const stat = await fs.stat(file);
      if (stat.isFile()) {
        res.writeHead(200, {
          "Content-Type": contentType(file),
          "Cache-Control": file.endsWith("index.html")
            ? "no-cache"
            : "public, max-age=31536000, immutable",
          "X-Content-Type-Options": "nosniff",
        });
        res.end(await fs.readFile(file));
        return;
      }
    } catch {
      // 文件不存在时回退到单页入口。
    }
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-cache",
    });
    res.end(await fs.readFile(path.join(dist, "index.html")));
  };
}
