import assert from "node:assert/strict";
import test from "node:test";
import { renderArticleMarkdown } from "../../server/markdown";

test("renders GFM tables, fenced code blocks with hljs classes, and no inline styles", () => {
  const md = [
    "## 环境要求",
    "",
    "| 组件 | 版本 |",
    "| --- | --- |",
    "| Java | 21 |",
    "",
    "```ts",
    'const serverName = "Java服";',
    "```",
  ].join("\n");

  const { html, toc, plainExcerpt } = renderArticleMarkdown(md);
  assert.match(html, /<table>/);
  assert.match(html, /<th>组件<\/th>/);
  assert.match(
    html,
    /<div class="md-code-block" data-lang="ts"><pre><code class="hljs language-ts">/,
  );
  assert.match(html, /class="hljs-/);
  assert.equal(/\bstyle\s*=/.test(html), false);
  assert.deepEqual(toc, [{ id: "环境要求", text: "环境要求", level: 2 }]);
  assert.ok(plainExcerpt.includes("环境要求"));
});

test("extracts unique anchor ids for mixed Chinese/English and duplicate h2/h3 headings", () => {
  const md = [
    "# 一级标题不进目录",
    "## Java 客户端安装",
    "### 安装步骤",
    "## Java 客户端安装",
    "### 安装步骤",
  ].join("\n");

  const { html, toc } = renderArticleMarkdown(md);
  assert.deepEqual(toc, [
    { id: "java-客户端安装", text: "Java 客户端安装", level: 2 },
    { id: "安装步骤", text: "安装步骤", level: 3 },
    { id: "java-客户端安装-2", text: "Java 客户端安装", level: 2 },
    { id: "安装步骤-2", text: "安装步骤", level: 3 },
  ]);
  assert.match(html, /<h2 id="java-客户端安装">/);
  assert.match(html, /<h2 id="java-客户端安装-2">/);
  assert.match(html, /<h3 id="安装步骤-2">/);
});

test("strips XSS payloads while preserving safe external links and local media images", () => {
  const md = [
    "<script>alert(1)</script>",
    "",
    '<img src="x" onerror="alert(1)" />',
    "",
    "<svg onload=\"alert(1)\"><circle /></svg>",
    "",
    "[bad](javascript:alert(1))",
    "",
    "[good](https://example.com/guide)",
    "",
    "![photo](/api/media/202611/12345678-1234-1234-1234-1234567890ab.png)",
  ].join("\n");

  const { html } = renderArticleMarkdown(md);
  assert.equal(/<script/i.test(html), false);
  assert.equal(/onerror/i.test(html), false);
  assert.equal(/onload/i.test(html), false);
  assert.equal(/<svg/i.test(html), false);
  assert.equal(/javascript:/i.test(html), false);
  assert.match(
    html,
    /<a [^>]*target="_blank"[^>]*rel="noopener noreferrer"[^>]*href="https:\/\/example\.com\/guide"[^>]*>good<\/a>|<a [^>]*href="https:\/\/example\.com\/guide"[^>]*target="_blank"[^>]*rel="noopener noreferrer"[^>]*>good<\/a>/,
  );
  assert.match(
    html,
    /<img src="\/api\/media\/202611\/12345678-1234-1234-1234-1234567890ab\.png"[^>]*loading="lazy"[^>]*decoding="async"/,
  );
});
