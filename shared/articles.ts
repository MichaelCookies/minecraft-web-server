import { z } from "zod";

export const ArticleSlugSchema = z
  .string()
  .trim()
  .min(2, "文章链接标识至少需要 2 个字符")
  .max(120, "文章链接标识不能超过 120 个字符")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "文章链接标识仅支持小写字母、数字与短横线");

export const ArticleTagSchema = z
  .string()
  .trim()
  .min(1, "标签不能为空")
  .max(24, "单个标签不能超过 24 个字符");

export const ArticleTagsSchema = z
  .array(ArticleTagSchema)
  .transform((tags) => Array.from(new Set(tags)))
  .pipe(z.array(ArticleTagSchema).max(8, "单篇文章最多 8 个标签"));

export const ArticleTocItemSchema = z.object({
  id: z.string(),
  text: z.string(),
  level: z.union([z.literal(2), z.literal(3)]),
});

export type ArticleTocItem = z.infer<typeof ArticleTocItemSchema>;

export const ArticleSummarySchema = z.object({
  id: z.string(),
  slug: ArticleSlugSchema,
  title: z.string().min(1).max(200),
  summary: z.string().max(500),
  tags: z.array(ArticleTagSchema).max(8),
  published: z.boolean(),
  pinned: z.boolean(),
  revision: z.number().int().positive(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type ArticleSummary = z.infer<typeof ArticleSummarySchema>;

export const ArticleDetailSchema = ArticleSummarySchema.extend({
  bodyMd: z.string().max(200000),
  html: z.string(),
  toc: z.array(ArticleTocItemSchema),
});

export type ArticleDetail = z.infer<typeof ArticleDetailSchema>;

export const ArticleListResponseSchema = z.object({
  items: z.array(ArticleSummarySchema),
  tags: z.array(ArticleTagSchema),
});

export type ArticleListResponse = z.infer<typeof ArticleListResponseSchema>;

export const ArticleCreateInputSchema = z
  .object({
    title: z.string().trim().min(1, "文章标题不能为空").max(200, "标题不能超过 200 个字符"),
    slug: ArticleSlugSchema,
    summary: z.string().trim().max(500, "摘要不能超过 500 个字符").default(""),
    bodyMd: z.string().max(200000, "正文不能超过 200000 个字符"),
    tags: ArticleTagsSchema.default([]),
    published: z.boolean().default(false),
    pinned: z.boolean().default(false),
  })
  .strict();

export type ArticleCreateInput = z.infer<typeof ArticleCreateInputSchema>;

export const ArticleUpdateInputSchema = ArticleCreateInputSchema.extend({
  revision: z.number().int().positive("无效的修订版本号"),
}).strict();

export type ArticleUpdateInput = z.infer<typeof ArticleUpdateInputSchema>;

export const ArticlePreviewInputSchema = z
  .object({
    bodyMd: z.string().max(200000, "正文不能超过 200000 个字符"),
  })
  .strict();

export type ArticlePreviewInput = z.infer<typeof ArticlePreviewInputSchema>;

export const ArticlePreviewResponseSchema = z.object({
  html: z.string(),
  toc: z.array(ArticleTocItemSchema),
});

export type ArticlePreviewResponse = z.infer<typeof ArticlePreviewResponseSchema>;

export const MediaUploadResponseSchema = z.object({
  url: z.string(),
  mime: z.string(),
  size: z.number().int().positive(),
});

export type MediaUploadResponse = z.infer<typeof MediaUploadResponseSchema>;
