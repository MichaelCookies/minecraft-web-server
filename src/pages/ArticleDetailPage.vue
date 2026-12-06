<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { useRoute } from "vue-router";
import {
  mdiAlertOutline,
  mdiArrowLeft,
  mdiArrowUp,
  mdiCheck,
  mdiFormatListBulleted,
  mdiLinkVariant,
} from "@mdi/js";
import type { ArticleDetail } from "../../shared/articles";
import AppIcon from "../components/AppIcon.vue";
import MotionTransition from "../motion/MotionTransition.vue";
import { ApiError } from "../lib/api";
import { fetchArticleBySlug } from "../lib/articles";
import { onArticlesChange } from "../lib/connection";
import { useWorkspace } from "../stores/workspace";

const route = useRoute();
const world = useWorkspace();

const article = ref<ArticleDetail | null>(null);
const loading = ref(true);
const notFound = ref(false);
const error = ref("");
const tocOpen = ref(false);
const activeTocId = ref("");
const linkCopied = ref(false);

const proseRef = ref<HTMLElement | null>(null);
const floatingRef = ref<HTMLElement | null>(null);

let activeController: AbortController | null = null;
let stopSseListener: (() => void) | null = null;
let headingObserver: IntersectionObserver | null = null;
let linkCopiedTimer: ReturnType<typeof setTimeout> | null = null;
const codeCopyTimers = new Set<ReturnType<typeof setTimeout>>();

const currentSlug = computed(() =>
  typeof route.params.slug === "string" ? route.params.slug : "",
);

function formatDate(iso: string): string {
  return iso ? iso.slice(0, 10) : "";
}

async function writeClipboard(text: string) {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  document.body.removeChild(textarea);
}

/** 为服务端渲染的代码块注入工具栏（语言标签 + 复制按钮）。 */
function enhanceCodeBlocks() {
  const root = proseRef.value;
  if (!root) return;
  const blocks = root.querySelectorAll<HTMLElement>(".md-code-block");
  for (const block of blocks) {
    if (block.querySelector(".md-code-toolbar")) continue;
    const pre = block.querySelector("pre");
    const code = pre?.querySelector("code");
    if (!pre || !code) continue;

    const lang = block.getAttribute("data-lang") || "text";
    const toolbar = document.createElement("div");
    toolbar.className = "md-code-toolbar";

    const langLabel = document.createElement("span");
    langLabel.className = "md-code-lang";
    langLabel.textContent = lang;

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "md-code-copy";
    copyBtn.textContent = "复制";
    copyBtn.setAttribute("aria-label", `复制 ${lang} 代码`);

    let resetTimer: ReturnType<typeof setTimeout> | null = null;
    copyBtn.addEventListener("click", () => {
      void writeClipboard(code.textContent || "").then(() => {
        copyBtn.textContent = "已复制";
        copyBtn.classList.add("is-copied");
        if (resetTimer) {
          clearTimeout(resetTimer);
          codeCopyTimers.delete(resetTimer);
        }
        resetTimer = setTimeout(() => {
          copyBtn.textContent = "复制";
          copyBtn.classList.remove("is-copied");
          if (resetTimer) codeCopyTimers.delete(resetTimer);
          resetTimer = null;
        }, 2000);
        codeCopyTimers.add(resetTimer);
      });
    });

    toolbar.append(langLabel, copyBtn);
    block.insertBefore(toolbar, pre);
  }
}

function observeHeadings() {
  headingObserver?.disconnect();
  headingObserver = null;

  const root = proseRef.value;
  const toc = article.value?.toc || [];
  if (!root || toc.length === 0 || typeof IntersectionObserver === "undefined") {
    activeTocId.value = toc[0]?.id || "";
    return;
  }

  activeTocId.value = toc[0].id;
  const visible = new Set<string>();
  headingObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const id = entry.target.id;
        if (!id) continue;
        if (entry.isIntersecting) visible.add(id);
        else visible.delete(id);
      }
      const firstVisible = toc.find((item) => visible.has(item.id));
      if (firstVisible) {
        activeTocId.value = firstVisible.id;
      }
    },
    { rootMargin: "-84px 0px -65% 0px", threshold: 0 },
  );

  for (const item of toc) {
    const heading = root.querySelector<HTMLElement>(`#${CSS.escape(item.id)}`);
    if (heading) headingObserver.observe(heading);
  }
}

async function loadArticle(options: { silent?: boolean } = {}) {
  const slug = currentSlug.value;
  if (!slug) {
    article.value = null;
    notFound.value = true;
    loading.value = false;
    return;
  }

  activeController?.abort();
  const controller = new AbortController();
  activeController = controller;

  if (!options.silent && !article.value) {
    loading.value = true;
  }
  notFound.value = false;
  error.value = "";

  try {
    const detail = await fetchArticleBySlug(slug, controller.signal);
    if (controller.signal.aborted) return;
    article.value = detail;
    document.title = `${detail.title} - ${world.t("site.title")}`;
  } catch (err: unknown) {
    if (controller.signal.aborted) return;
    if (err instanceof ApiError && err.status === 404) {
      article.value = null;
      notFound.value = true;
    } else {
      error.value = err instanceof Error ? err.message : String(err);
    }
  } finally {
    if (!controller.signal.aborted) {
      loading.value = false;
    }
  }
}

function scrollToHeading(id: string) {
  const target = proseRef.value?.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
  if (target) {
    target.scrollIntoView({ behavior: "smooth", block: "start" });
    activeTocId.value = id;
  }
  tocOpen.value = false;
}

function copyArticleLink() {
  if (typeof window === "undefined") return;
  void writeClipboard(window.location.href).then(() => {
    linkCopied.value = true;
    if (linkCopiedTimer) clearTimeout(linkCopiedTimer);
    linkCopiedTimer = setTimeout(() => {
      linkCopied.value = false;
      linkCopiedTimer = null;
    }, 2000);
  });
}

function scrollToTop() {
  tocOpen.value = false;
  if (typeof window !== "undefined") {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

function onDocumentPointerDown(event: PointerEvent) {
  if (!tocOpen.value) return;
  const target = event.target as Node | null;
  if (floatingRef.value && target && !floatingRef.value.contains(target)) {
    tocOpen.value = false;
  }
}

function onDocumentKeyDown(event: KeyboardEvent) {
  if (event.key === "Escape" && tocOpen.value) {
    tocOpen.value = false;
  }
}

watch(
  () => article.value?.html,
  async () => {
    await nextTick();
    enhanceCodeBlocks();
    observeHeadings();
  },
  { immediate: true },
);

watch(currentSlug, () => {
  tocOpen.value = false;
  article.value = null;
  void loadArticle();
});

onMounted(() => {
  void loadArticle();
  stopSseListener = onArticlesChange(() => {
    void loadArticle({ silent: true });
  });
  document.addEventListener("pointerdown", onDocumentPointerDown);
  document.addEventListener("keydown", onDocumentKeyDown);
});

onBeforeUnmount(() => {
  activeController?.abort();
  stopSseListener?.();
  headingObserver?.disconnect();
  if (linkCopiedTimer) clearTimeout(linkCopiedTimer);
  for (const timer of codeCopyTimers) clearTimeout(timer);
  codeCopyTimers.clear();
  document.removeEventListener("pointerdown", onDocumentPointerDown);
  document.removeEventListener("keydown", onDocumentKeyDown);
  if (world.data) {
    document.title = world.t("site.title");
  }
});
</script>

<template>
  <div data-md3e-scheme="standard" class="article-reader">
    <div v-if="loading && !article" class="loading-state">
      <div class="md3e-spinner" role="status" aria-label="加载中" />
    </div>

    <div
      v-else-if="notFound"
      class="md3e-card md3e-card--elevation-low md3e-card--shape-xl"
    >
      <div class="md3e-card-body">
        <h1>文章不存在或未发布</h1>
        <p class="empty-hint">该文章可能已下线或链接有误。</p>
        <div class="action-row">
          <RouterLink to="/articles" class="md3e-btn md3e-btn--tonal">
            <AppIcon :path="mdiArrowLeft" :size="18" />
            返回文章列表
          </RouterLink>
        </div>
      </div>
    </div>

    <div
      v-else-if="error && !article"
      role="alert"
      class="md3e-alert md3e-alert--error section-alert"
    >
      <div class="md3e-alert-main">
        <span class="md3e-alert-icon">
          <AppIcon :path="mdiAlertOutline" :size="20" />
        </span>
        <div class="md3e-alert-body">{{ error }}</div>
      </div>
      <div class="md3e-alert-actions">
        <button
          type="button"
          class="md3e-btn md3e-btn--text md3e-btn--tone-error"
          @click="loadArticle()"
        >
          重试
        </button>
        <RouterLink to="/articles" class="md3e-btn md3e-btn--text">
          返回列表
        </RouterLink>
      </div>
    </div>

    <article v-else-if="article">
      <header class="article-reader-header">
        <RouterLink
          to="/articles"
          class="md3e-btn md3e-btn--text md3e-btn--sm article-reader-back"
        >
          <AppIcon :path="mdiArrowLeft" :size="18" />
          返回文章
        </RouterLink>
        <h1 class="article-reader-title">{{ article.title }}</h1>
        <div class="article-reader-meta">
          <time class="md3e-tabular" :datetime="article.updatedAt">
            更新于 {{ formatDate(article.updatedAt) }}
          </time>
          <span
            v-if="article.pinned"
            class="md3e-badge md3e-badge--tone-tertiary md3e-badge--shape-soft"
          >
            置顶
          </span>
          <span
            v-if="!article.published"
            class="md3e-badge md3e-badge--tone-neutral md3e-badge--shape-soft"
          >
            草稿
          </span>
        </div>
        <div v-if="article.tags.length > 0" class="article-reader-tags">
          <RouterLink
            v-for="tag in article.tags"
            :key="tag"
            :to="{ path: '/articles', query: { tag } }"
            class="md3e-badge md3e-badge--tone-secondary md3e-badge--shape-soft article-tag-link"
          >
            {{ tag }}
          </RouterLink>
        </div>
      </header>

      <!-- 服务端 sanitize-html 已做严格白名单清洗 -->
      <!-- eslint-disable-next-line vue/no-v-html -->
      <div ref="proseRef" class="article-prose" v-html="article.html" />

      <div ref="floatingRef" class="article-floating-wrap">
        <MotionTransition preset="menu">
          <nav
            v-if="tocOpen && article.toc.length > 0"
            aria-label="文章目录"
            class="article-toc-popover"
          >
            <ul class="article-toc-list">
              <li v-for="item in article.toc" :key="item.id">
                <button
                  type="button"
                  class="article-toc-link"
                  :class="{
                    'article-toc-link--h3': item.level === 3,
                    'is-active': activeTocId === item.id,
                  }"
                  @click="scrollToHeading(item.id)"
                >
                  {{ item.text }}
                </button>
              </li>
            </ul>
          </nav>
        </MotionTransition>

        <div
          role="toolbar"
          aria-label="阅读工具栏"
          class="article-floating-toolbar"
        >
          <button
            type="button"
            class="md3e-btn md3e-btn--text md3e-btn--tone-neutral md3e-btn--sm"
            :disabled="article.toc.length === 0"
            aria-haspopup="true"
            :aria-expanded="tocOpen"
            @click="tocOpen = !tocOpen"
          >
            <AppIcon :path="mdiFormatListBulleted" :size="18" />
            目录
          </button>
          <button
            type="button"
            class="md3e-btn md3e-btn--text md3e-btn--tone-neutral md3e-btn--sm"
            @click="copyArticleLink"
          >
            <AppIcon
              :path="linkCopied ? mdiCheck : mdiLinkVariant"
              :size="18"
            />
            {{ linkCopied ? "已复制" : "复制链接" }}
          </button>
          <button
            type="button"
            class="md3e-btn md3e-btn--text md3e-btn--tone-neutral md3e-btn--sm"
            aria-label="回到顶部"
            @click="scrollToTop"
          >
            <AppIcon :path="mdiArrowUp" :size="18" />
            顶部
          </button>
        </div>
      </div>
    </article>
  </div>
</template>
