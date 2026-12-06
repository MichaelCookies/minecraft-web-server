import { Marked, Renderer, TextRenderer, type Tokens } from "marked";
import hljs from "highlight.js/lib/common";
import sanitizeHtml from "sanitize-html";
import type { ArticleTocItem } from "../shared/articles";

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_match, dec) =>
      String.fromCodePoint(Number.parseInt(dec, 10)),
    );
}

function slugifyHeading(text: string): string {
  const normalized = text
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^\u3400-\u9fffa-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return normalized || "section";
}

function extractPlainExcerpt(html: string, maxLength = 160): string {
  const stripped = decodeHtmlEntities(
    html
      .replace(/<div class="md-code-block"[^>]*>[\s\S]*?<\/div>/g, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
  if (stripped.length <= maxLength) return stripped;
  return stripped.slice(0, maxLength).trimEnd();
}

const ALLOWED_TAGS = [
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "p",
  "br",
  "hr",
  "blockquote",
  "pre",
  "code",
  "div",
  "span",
  "ul",
  "ol",
  "li",
  "dl",
  "dt",
  "dd",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "a",
  "strong",
  "em",
  "del",
  "ins",
  "mark",
  "sup",
  "sub",
  "img",
  "details",
  "summary",
];

/**
 * 服务端渲染文章 Markdown：生成带锚点与 TOC 的安全 HTML，并提取纯文本摘要。
 */
export function renderArticleMarkdown(bodyMd: string): {
  html: string;
  toc: ArticleTocItem[];
  plainExcerpt: string;
} {
  const toc: ArticleTocItem[] = [];
  const usedIds = new Map<string, number>();
  const textRenderer = new TextRenderer();
  const baseRenderer = new Renderer();

  const marked = new Marked({
    gfm: true,
    breaks: false,
  });

  marked.use({
    renderer: {
      heading(this: Renderer, token: Tokens.Heading): string {
        const innerHtml = this.parser.parseInline(token.tokens);
        const rawText = decodeHtmlEntities(
          this.parser.parseInline(token.tokens, textRenderer),
        )
          .replace(/<[^>]+>/g, "")
          .trim();

        if (token.depth === 2 || token.depth === 3) {
          const baseId = slugifyHeading(rawText);
          let count = usedIds.get(baseId) ?? 0;
          let candidate = count === 0 ? baseId : `${baseId}-${count + 1}`;
          while (usedIds.has(candidate) && count > 0) {
            count++;
            candidate = `${baseId}-${count + 1}`;
          }
          usedIds.set(baseId, count + 1);
          usedIds.set(candidate, 1);

          toc.push({
            id: candidate,
            text: rawText,
            level: token.depth,
          });
          return `<h${token.depth} id="${escapeHtml(candidate)}">${innerHtml}</h${token.depth}>\n`;
        }

        return `<h${token.depth}>${innerHtml}</h${token.depth}>\n`;
      },

      code(token: Tokens.Code): string {
        const rawLang = (token.lang || "").trim().split(/\s+/)[0] || "";
        const normalizedLang = rawLang.toLowerCase().replace(/[^a-z0-9_+-]/g, "");
        const language =
          normalizedLang && hljs.getLanguage(normalizedLang)
            ? normalizedLang
            : null;
        const safeLang = language || "text";
        const highlighted = language
          ? hljs.highlight(token.text, { language, ignoreIllegals: true }).value
          : escapeHtml(token.text);
        return `<div class="md-code-block" data-lang="${escapeHtml(safeLang)}"><pre><code class="hljs language-${escapeHtml(safeLang)}">${highlighted}</code></pre></div>\n`;
      },

      link(this: Renderer, token: Tokens.Link): string {
        const rendered = baseRenderer.link.call(this, token);
        const href = (token.href || "").trim();
        if (/^https?:\/\//i.test(href)) {
          return rendered.replace(
            /^<a /,
            '<a target="_blank" rel="noopener noreferrer" ',
          );
        }
        return rendered;
      },
    },
  });

  const rawHtml = marked.parse(bodyMd || "", { async: false });
  const html = sanitizeHtml(rawHtml, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      h2: ["id"],
      h3: ["id"],
      div: ["class", "data-lang"],
      code: ["class"],
      span: ["class"],
      a: ["href", "title", "target", "rel"],
      img: ["src", "alt", "title", "loading", "decoding"],
      th: ["align"],
      td: ["align"],
    },
    allowedClasses: {
      div: ["md-code-block"],
      code: ["hljs", /^language-[a-z0-9_+-]+$/i],
      span: [/^(hljs-[a-z0-9_-]+|[a-z0-9-]+_)$/i],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: {
      a: ["http", "https", "mailto"],
      img: ["http", "https"],
    },
    allowProtocolRelative: false,
    transformTags: {
      img(tagName, attribs) {
        const src = (attribs.src || "").trim();
        const nextAttribs: sanitizeHtml.Attributes = {
          ...attribs,
          loading: "lazy",
          decoding: "async",
        };
        if (!/^(https?:\/\/|\/api\/media\/)/i.test(src)) {
          delete nextAttribs.src;
        } else {
          nextAttribs.src = src;
        }
        return { tagName, attribs: nextAttribs };
      },
      a(tagName, attribs) {
        const href = (attribs.href || "").trim();
        if (/^https?:\/\//i.test(href)) {
          return {
            tagName,
            attribs: {
              ...attribs,
              target: "_blank",
              rel: "noopener noreferrer",
            },
          };
        }
        return { tagName, attribs };
      },
    },
  });

  return {
    html,
    toc,
    plainExcerpt: extractPlainExcerpt(html),
  };
}
