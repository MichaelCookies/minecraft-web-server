import type { IncomingMessage, ServerResponse } from "node:http";
import {
  ArticleCreateInputSchema,
  ArticlePreviewInputSchema,
  ArticleSlugSchema,
  ArticleUpdateInputSchema,
  type ArticleDetail,
} from "../shared/articles";
import type { AuthService } from "./auth";
import type { AppDatabase } from "./db";
import type { ArticleRecord } from "./articles-repo";
import { HttpError } from "./errors";
import { body, rawBody, reply } from "./http-io";
import { renderArticleMarkdown } from "./markdown";
import {
  MAX_MEDIA_BYTES,
  readUploadedImage,
  saveUploadedImage,
} from "./media";

export interface ArticlesRouteContext {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  method: string;
  write: boolean;
  auth: AuthService;
  database: AppDatabase;
}

const MAX_RENDER_CACHE = 64;
const renderedArticleCache = new Map<
  string,
  { html: string; toc: ArticleDetail["toc"] }
>();

function cacheRenderedArticle(
  id: string,
  revision: number,
  rendered: { html: string; toc: ArticleDetail["toc"] },
) {
  // 先清理同一文章旧修订缓存
  for (const key of renderedArticleCache.keys()) {
    if (key.startsWith(`${id}:`)) {
      renderedArticleCache.delete(key);
    }
  }
  while (renderedArticleCache.size >= MAX_RENDER_CACHE) {
    const oldest = renderedArticleCache.keys().next().value;
    if (oldest === undefined) break;
    renderedArticleCache.delete(oldest);
  }
  renderedArticleCache.set(`${id}:${revision}`, {
    html: rendered.html,
    toc: rendered.toc,
  });
}

function evictArticleCache(id: string) {
  for (const key of renderedArticleCache.keys()) {
    if (key.startsWith(`${id}:`)) {
      renderedArticleCache.delete(key);
    }
  }
}

/** 将持久化的文章记录转换为详情响应（自动命中按 id:revision 索引的 LRU 缓存）。 */
function toArticleDetail(
  record: ArticleRecord,
  preRendered?: { html: string; toc: ArticleDetail["toc"] },
): ArticleDetail {
  const cacheKey = `${record.id}:${record.revision}`;
  if (preRendered) {
    cacheRenderedArticle(record.id, record.revision, preRendered);
    return {
      ...record,
      html: preRendered.html,
      toc: preRendered.toc,
    };
  }

  const cached = renderedArticleCache.get(cacheKey);
  if (cached) {
    // 刷新 LRU 位置
    renderedArticleCache.delete(cacheKey);
    renderedArticleCache.set(cacheKey, cached);
    return {
      ...record,
      html: cached.html,
      toc: cached.toc,
    };
  }

  const rendered = renderArticleMarkdown(record.bodyMd);
  cacheRenderedArticle(record.id, record.revision, rendered);
  return {
    ...record,
    html: rendered.html,
    toc: rendered.toc,
  };
}

/**
 * 处理 /api/articles* 与 /api/media* 路由。
 *
 * 命中时完成响应并返回 true，未命中返回 false。
 */
export async function handleArticlesAndMediaRoutes(
  ctx: ArticlesRouteContext,
): Promise<boolean> {
  const { req, res, url, method, write, auth, database } = ctx;

  if (url.pathname === "/api/articles" && !write) {
    const principal = await auth.principal(req);
    const isAdmin =
      !!principal &&
      principal.role === "admin" &&
      !principal.mustChangePassword;
    const includeDrafts =
      isAdmin && url.searchParams.get("includeDrafts") === "1";
    const tag = url.searchParams.get("tag") || undefined;
    reply(res, 200, await database.listArticles({ includeDrafts, tag }));
    return true;
  }

  if (url.pathname === "/api/articles/preview" && method === "POST") {
    await auth.require(req, "admin");
    const parsed = ArticlePreviewInputSchema.parse(await body(req));
    const rendered = renderArticleMarkdown(parsed.bodyMd);
    reply(res, 200, { html: rendered.html, toc: rendered.toc });
    return true;
  }

  if (url.pathname === "/api/articles" && method === "POST") {
    const principal = await auth.require(req, "admin");
    const parsed = ArticleCreateInputSchema.parse(await body(req));
    const rendered = renderArticleMarkdown(parsed.bodyMd);
    const summary =
      parsed.summary.trim() || rendered.plainExcerpt.slice(0, 500);
    const created = await database.createArticle(
      { ...parsed, summary },
      principal.accountId,
    );
    reply(res, 201, toArticleDetail(created, rendered));
    return true;
  }

  const articleParamMatch = /^\/api\/articles\/([^/]+)$/.exec(url.pathname);
  if (articleParamMatch && !write) {
    let slug: string;
    try {
      slug = decodeURIComponent(articleParamMatch[1]);
    } catch {
      throw new HttpError(404, "文章不存在");
    }
    const slugCheck = ArticleSlugSchema.safeParse(slug);
    if (!slugCheck.success) throw new HttpError(404, "文章不存在");
    const principal = await auth.principal(req);
    const includeDrafts =
      !!principal &&
      principal.role === "admin" &&
      !principal.mustChangePassword;
    const article = await database.getArticleBySlug(slugCheck.data, {
      includeDrafts,
    });
    if (!article) throw new HttpError(404, "文章不存在");
    reply(res, 200, toArticleDetail(article));
    return true;
  }

  if (articleParamMatch && method === "PUT") {
    const principal = await auth.require(req, "admin");
    let id: string;
    try {
      id = decodeURIComponent(articleParamMatch[1]);
    } catch {
      throw new HttpError(400, "无效的文章标识");
    }
    const parsed = ArticleUpdateInputSchema.parse(await body(req));
    const rendered = renderArticleMarkdown(parsed.bodyMd);
    const summary =
      parsed.summary.trim() || rendered.plainExcerpt.slice(0, 500);
    const updated = await database.updateArticle(
      id,
      { ...parsed, summary },
      principal.accountId,
    );
    reply(res, 200, toArticleDetail(updated, rendered));
    return true;
  }

  if (articleParamMatch && method === "DELETE") {
    const principal = await auth.require(req, "admin");
    let id: string;
    try {
      id = decodeURIComponent(articleParamMatch[1]);
    } catch {
      throw new HttpError(400, "无效的文章标识");
    }
    await database.deleteArticle(id, principal.accountId);
    evictArticleCache(id);
    reply(res, 200, { ok: true });
    return true;
  }

  if (url.pathname === "/api/media" && method === "POST") {
    await auth.require(req, "admin");
    const buf = await rawBody(req, MAX_MEDIA_BYTES);
    reply(res, 201, await saveUploadedImage(buf));
    return true;
  }

  const mediaMatch = /^\/api\/media\/([^/]+)\/([^/]+)$/.exec(url.pathname);
  if (mediaMatch && !write) {
    const image = await readUploadedImage(mediaMatch[1], mediaMatch[2]);
    if (!image) throw new HttpError(404, "图片不存在");
    res.writeHead(200, {
      "Content-Type": image.mime,
      "Content-Length": image.buffer.length,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(method === "HEAD" ? undefined : image.buffer);
    return true;
  }

  return false;
}
