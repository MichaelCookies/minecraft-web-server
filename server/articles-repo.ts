import crypto from "node:crypto";
import type { Pool, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import {
  ArticleCreateInputSchema,
  ArticleUpdateInputSchema,
  type ArticleCreateInput,
  type ArticleListResponse,
  type ArticleSummary,
  type ArticleUpdateInput,
} from "../shared/articles";
import { HttpError } from "./errors";

export type ArticleRecord = ArticleSummary & { bodyMd: string };

type ArticleSummaryRow = RowDataPacket & {
  id: string;
  slug: string;
  title: string;
  summary: string;
  tags_json: string[] | string;
  published: number;
  pinned: number;
  revision: number;
  created_at: string | Date;
  updated_at: string | Date;
};

type ArticleDetailRow = ArticleSummaryRow & {
  body_md: string;
};

function parseTagsJson(raw: string[] | string): string[] {
  if (Array.isArray(raw)) return raw.map((tag) => String(tag));
  try {
    const parsed = JSON.parse(String(raw || "[]"));
    return Array.isArray(parsed) ? parsed.map((tag) => String(tag)) : [];
  } catch {
    return [];
  }
}

function toIsoTimestamp(raw: string | Date): string {
  if (raw instanceof Date) return raw.toISOString();
  const str = String(raw);
  const normalized = str.includes("T") ? str : str.replace(" ", "T");
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? str : parsed.toISOString();
}

function mapArticleSummary(row: ArticleSummaryRow): ArticleSummary {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary || "",
    tags: parseTagsJson(row.tags_json),
    published: Boolean(row.published),
    pinned: Boolean(row.pinned),
    revision: Number(row.revision),
    createdAt: toIsoTimestamp(row.created_at),
    updatedAt: toIsoTimestamp(row.updated_at),
  };
}

function mapArticleRecord(row: ArticleDetailRow): ArticleRecord {
  return {
    ...mapArticleSummary(row),
    bodyMd: row.body_md,
  };
}

function isDuplicateEntryError(error: unknown): boolean {
  return (error as { code?: string })?.code === "ER_DUP_ENTRY";
}

/** 仅用于直接仓储调用且未传入摘要时的纯文本裁剪兜底（零富文本渲染器依赖）。 */
function fallbackSummary(bodyMd: string, maxLength = 160): string {
  const plain = bodyMd
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/!\[[^\]]*]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)]\([^)]*\)/g, "$1")
    .replace(/[#>*_~|-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length <= maxLength ? plain : plain.slice(0, maxLength).trimEnd();
}

/**
 * 技术文章纯数据访问仓储（零 Markdown 渲染依赖）。
 */
export class ArticlesRepository {
  constructor(
    private getPool: () => Pool,
    private emit: (kind: string) => void,
  ) {}

  /** 列出文章摘要与可用标签（严禁查询 body_md）。 */
  async list(options: {
    includeDrafts: boolean;
    tag?: string;
  }): Promise<ArticleListResponse> {
    const whereClause = options.includeDrafts ? "" : "WHERE published = 1";
    const [rows] = await this.getPool().query<ArticleSummaryRow[]>(
      `SELECT id, slug, title, summary, tags_json, published, pinned, revision, created_at, updated_at
       FROM articles
       ${whereClause}
       ORDER BY pinned DESC, updated_at DESC, id ASC`,
    );
    const allItems = rows.map(mapArticleSummary);
    const tagSet = new Set<string>();
    for (const item of allItems) {
      for (const tag of item.tags) {
        tagSet.add(tag);
      }
    }
    const tags = Array.from(tagSet).sort((a, b) => a.localeCompare(b, "zh-CN"));
    const filterTag = options.tag?.trim();
    const items = filterTag
      ? allItems.filter((item) => item.tags.includes(filterTag))
      : allItems;
    return { items, tags };
  }

  /** 按 slug 读取文章完整记录，未发布文章仅管理员可见。 */
  async getBySlug(
    slug: string,
    options: { includeDrafts: boolean },
  ): Promise<ArticleRecord | null> {
    const whereClause = options.includeDrafts
      ? "WHERE slug = ?"
      : "WHERE slug = ? AND published = 1";
    const [rows] = await this.getPool().query<ArticleDetailRow[]>(
      `SELECT id, slug, title, summary, body_md, tags_json, published, pinned, revision, created_at, updated_at
       FROM articles
       ${whereClause}
       LIMIT 1`,
      [slug],
    );
    return rows[0] ? mapArticleRecord(rows[0]) : null;
  }

  /** 按 ID 读取文章完整记录。 */
  async getById(id: string): Promise<ArticleRecord | null> {
    const [rows] = await this.getPool().query<ArticleDetailRow[]>(
      `SELECT id, slug, title, summary, body_md, tags_json, published, pinned, revision, created_at, updated_at
       FROM articles
       WHERE id = ?
       LIMIT 1`,
      [id],
    );
    return rows[0] ? mapArticleRecord(rows[0]) : null;
  }

  /** 新建文章并写入审计日志，提交后广播 articles 事件。 */
  async create(
    rawInput: ArticleCreateInput,
    accountId: string,
  ): Promise<ArticleRecord> {
    const input = ArticleCreateInputSchema.parse(rawInput);
    const id = crypto.randomUUID();
    const summary = input.summary.trim() || fallbackSummary(input.bodyMd);

    const connection = await this.getPool().getConnection();
    try {
      await connection.beginTransaction();
      await connection.query(
        `INSERT INTO articles (id, slug, title, summary, body_md, tags_json, published, pinned, revision)
         VALUES (?, ?, ?, ?, ?, CAST(? AS JSON), ?, ?, 1)`,
        [
          id,
          input.slug,
          input.title,
          summary,
          input.bodyMd,
          JSON.stringify(input.tags),
          input.published ? 1 : 0,
          input.pinned ? 1 : 0,
        ],
      );
      await connection.query(
        "INSERT INTO audit_log (account_id, action, details) VALUES (?, 'article.create', CAST(? AS JSON))",
        [
          accountId,
          JSON.stringify({ id, slug: input.slug, title: input.title }),
        ],
      );
      const [rows] = await connection.query<ArticleDetailRow[]>(
        `SELECT id, slug, title, summary, body_md, tags_json, published, pinned, revision, created_at, updated_at
         FROM articles WHERE id = ? LIMIT 1`,
        [id],
      );
      await connection.commit();
      this.emit("articles");
      if (!rows[0]) throw new HttpError(500, "创建文章后读取失败");
      return mapArticleRecord(rows[0]);
    } catch (error) {
      await connection.rollback();
      if (isDuplicateEntryError(error)) {
        throw new HttpError(409, "文章链接（slug）已存在");
      }
      throw error;
    } finally {
      connection.release();
    }
  }

  /** 以行锁与乐观锁更新文章，冲突抛出 409，成功后广播 articles 事件。 */
  async update(
    id: string,
    rawInput: ArticleUpdateInput,
    accountId: string,
  ): Promise<ArticleRecord> {
    const input = ArticleUpdateInputSchema.parse(rawInput);
    const summary = input.summary.trim() || fallbackSummary(input.bodyMd);

    const connection = await this.getPool().getConnection();
    try {
      await connection.beginTransaction();
      const [existing] = await connection.query<
        (RowDataPacket & { revision: number })[]
      >("SELECT revision FROM articles WHERE id = ? FOR UPDATE", [id]);
      if (!existing[0]) {
        throw new HttpError(404, "文章不存在");
      }
      if (Number(existing[0].revision) !== input.revision) {
        throw new HttpError(409, "文章已被其他窗口修改，请刷新后重试");
      }
      await connection.query(
        `UPDATE articles
         SET slug = ?, title = ?, summary = ?, body_md = ?, tags_json = CAST(? AS JSON),
             published = ?, pinned = ?, revision = revision + 1, updated_at = CURRENT_TIMESTAMP(3)
         WHERE id = ?`,
        [
          input.slug,
          input.title,
          summary,
          input.bodyMd,
          JSON.stringify(input.tags),
          input.published ? 1 : 0,
          input.pinned ? 1 : 0,
          id,
        ],
      );
      await connection.query(
        "INSERT INTO audit_log (account_id, action, details) VALUES (?, 'article.update', CAST(? AS JSON))",
        [
          accountId,
          JSON.stringify({
            id,
            slug: input.slug,
            title: input.title,
            revision: input.revision + 1,
          }),
        ],
      );
      const [rows] = await connection.query<ArticleDetailRow[]>(
        `SELECT id, slug, title, summary, body_md, tags_json, published, pinned, revision, created_at, updated_at
         FROM articles WHERE id = ? LIMIT 1`,
        [id],
      );
      await connection.commit();
      this.emit("articles");
      if (!rows[0]) throw new HttpError(404, "文章不存在");
      return mapArticleRecord(rows[0]);
    } catch (error) {
      await connection.rollback();
      if (isDuplicateEntryError(error)) {
        throw new HttpError(409, "文章链接（slug）已存在");
      }
      throw error;
    } finally {
      connection.release();
    }
  }

  /** 删除指定文章并写审计日志，成功后广播 articles 事件。 */
  async delete(id: string, accountId: string): Promise<void> {
    const connection = await this.getPool().getConnection();
    try {
      await connection.beginTransaction();
      const [targetRows] = await connection.query<
        (RowDataPacket & { slug: string; title: string })[]
      >("SELECT slug, title FROM articles WHERE id = ? LIMIT 1 FOR UPDATE", [
        id,
      ]);
      if (!targetRows[0]) {
        throw new HttpError(404, "文章不存在");
      }
      await connection.query<ResultSetHeader>(
        "DELETE FROM articles WHERE id = ?",
        [id],
      );
      await connection.query(
        "INSERT INTO audit_log (account_id, action, details) VALUES (?, 'article.delete', CAST(? AS JSON))",
        [
          accountId,
          JSON.stringify({
            id,
            slug: targetRows[0].slug,
            title: targetRows[0].title,
          }),
        ],
      );
      await connection.commit();
      this.emit("articles");
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }
}
