import type {
  ArticleCreateInput,
  ArticleDetail,
  ArticleListResponse,
  ArticlePreviewResponse,
  ArticleUpdateInput,
  MediaUploadResponse,
} from "../../shared/articles";
import { api, request } from "./api";

/** 拉取文章摘要列表与全部已用标签（不包含正文 Markdown）。 */
export async function fetchArticles(options?: {
  tag?: string;
  includeDrafts?: boolean;
  signal?: AbortSignal;
}): Promise<ArticleListResponse> {
  const params = new URLSearchParams();
  if (options?.tag) params.set("tag", options.tag);
  if (options?.includeDrafts) params.set("includeDrafts", "1");
  const query = params.toString();
  return api<ArticleListResponse>(
    query ? `/api/articles?${query}` : "/api/articles",
    { signal: options?.signal },
  );
}

/** 按 slug 获取文章完整详情（含正文 Markdown、渲染 HTML 与 TOC）。 */
export async function fetchArticleBySlug(
  slug: string,
  signal?: AbortSignal,
): Promise<ArticleDetail> {
  return api<ArticleDetail>(`/api/articles/${encodeURIComponent(slug)}`, {
    signal,
  });
}

/** 服务端实时预览文章 Markdown 渲染结果与目录。 */
export async function previewArticleMarkdown(
  bodyMd: string,
  signal?: AbortSignal,
): Promise<ArticlePreviewResponse> {
  return api<ArticlePreviewResponse>("/api/articles/preview", {
    method: "POST",
    body: { bodyMd },
    signal,
  });
}

/** 创建新文章。 */
export async function createArticle(
  input: ArticleCreateInput,
): Promise<ArticleDetail> {
  return api<ArticleDetail>("/api/articles", {
    method: "POST",
    body: input,
  });
}

/** 更新既有文章（受服务端 revision 乐观锁保护）。 */
export async function updateArticle(
  id: string,
  input: ArticleUpdateInput,
): Promise<ArticleDetail> {
  return api<ArticleDetail>(`/api/articles/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: input,
  });
}

/** 删除指定文章。 */
export async function deleteArticle(id: string): Promise<void> {
  await api<void>(`/api/articles/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

/** 直传原始二进制图片到内置图床（/api/media），复用统一底层传输管道。 */
export async function uploadMediaImage(
  file: Blob | File,
  signal?: AbortSignal,
): Promise<MediaUploadResponse> {
  return request<MediaUploadResponse>("/api/media", {
    method: "POST",
    credentials: "same-origin",
    signal,
    headers: {
      "Content-Type": file.type || "application/octet-stream",
    },
    rawBody: file,
    statusMessages: {
      401: "请先使用管理员账号登录后再上传图片",
      413: "图片体积超过 5 MiB 上限",
      415: "仅支持上传 PNG、JPEG、GIF 或 WebP 图片",
    },
    parseErrorMessage: "图床返回了无法读取的内容",
  });
}
