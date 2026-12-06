import type { IncomingMessage, ServerResponse } from "node:http";
import { HttpError } from "./errors";

/** 以 JSON 形式写入响应，并附带安全相关的响应头。 */
export function reply(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
  });
  res.end(JSON.stringify(data));
}

/** 构造会话 Cookie 字符串，COOKIE_SECURE=1 时附加 Secure 标记。 */
export function sessionCookie(value: string, maxAge: number) {
  const secure = process.env.COOKIE_SECURE === "1" ? "; Secure" : "";
  return `mvp_session=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

/**
 * 读取并解析请求体 JSON。
 *
 * 请求体超过 1MB 抛出 413，JSON 无法解析抛出 400。
 */
export async function body(req: IncomingMessage): Promise<any> {
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 1024 * 1024) throw new HttpError(413, "请求体过大");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "请求 JSON 无效");
  }
}

/** 读取原始二进制请求体，超过 maxBytes 立即抛出 413 HttpError。 */
export async function rawBody(
  req: IncomingMessage,
  maxBytes: number,
): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > maxBytes) {
      throw new HttpError(413, "图片大小不能超过 5 MB");
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** 返回允许访问的主机头集合，来自 APP_ALLOWED_HOSTS 环境变量与额外绑定入口。 */
export function allowedHosts(extraHosts: string[] = []) {
  return new Set([
    ...(process.env.APP_ALLOWED_HOSTS || "localhost:18080,127.0.0.1:18080")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
    ...extraHosts,
  ]);
}

/** 从请求 Cookie 头中取出指定名称的值。 */
export function cookieValue(req: IncomingMessage, name: string) {
  return (req.headers.cookie || "")
    .split(";")
    .map((part) => part.trim().split("="))
    .find(([key]) => key === name)?.[1];
}
