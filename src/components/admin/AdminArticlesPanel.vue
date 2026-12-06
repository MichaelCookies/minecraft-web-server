<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { mdiImagePlus, mdiPlus, mdiTrashCanOutline } from "@mdi/js";
import type { ArticleSummary } from "../../../shared/articles";
import AppDialog from "../AppDialog.vue";
import AppIcon from "../AppIcon.vue";
import {
  createArticle,
  deleteArticle,
  fetchArticleBySlug,
  fetchArticles,
  previewArticleMarkdown,
  updateArticle,
  uploadMediaImage,
} from "../../lib/articles";

const emit = defineEmits<{
  notify: [payload: { text: string; kind: "success" | "error" }];
}>();

const articleList = ref<ArticleSummary[]>([]);
const articlesLoading = ref(false);
const articleLoadingDetail = ref(false);
const articleSaving = ref(false);
const articleDeleting = ref(false);
const deleteDialogOpen = ref(false);

const selectedArticleId = ref<string | null>(null);
const articleRevision = ref(1);
const slugTouched = ref(false);

const articleForm = ref({
  title: "",
  slug: "",
  summary: "",
  tagsInput: "",
  bodyMd: "",
  published: false,
  pinned: false,
});

const editorMode = ref<"edit" | "preview" | "split">("edit");
const previewHtml = ref("");
const previewLoading = ref(false);
const uploadingImage = ref(false);

const editorTextareaRef = ref<HTMLTextAreaElement | null>(null);
const imageInputRef = ref<HTMLInputElement | null>(null);

let articleListController: AbortController | null = null;
let articleDetailController: AbortController | null = null;
let previewController: AbortController | null = null;
let previewTimer: ReturnType<typeof setTimeout> | null = null;

function suggestSlugFromTitle(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

function parseTagsInput(raw: string): string[] {
  const seen = new Set<string>();
  for (const part of raw.split(/[,，]/)) {
    const tag = part.trim();
    if (tag) seen.add(tag);
  }
  return Array.from(seen);
}

watch(
  () => articleForm.value.title,
  (title) => {
    if (!selectedArticleId.value && !slugTouched.value) {
      articleForm.value.slug = suggestSlugFromTitle(title);
    }
  },
);

function schedulePreview() {
  if (previewTimer) {
    clearTimeout(previewTimer);
    previewTimer = null;
  }
  previewController?.abort();

  if (editorMode.value === "edit") return;

  const source = articleForm.value.bodyMd;
  if (!source.trim()) {
    previewHtml.value = "";
    previewLoading.value = false;
    return;
  }

  previewTimer = setTimeout(() => {
    previewTimer = null;
    const controller = new AbortController();
    previewController = controller;
    previewLoading.value = true;
    void previewArticleMarkdown(source, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          previewHtml.value = result.html;
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          emit("notify", {
            text: error instanceof Error ? error.message : String(error),
            kind: "error",
          });
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          previewLoading.value = false;
        }
      });
  }, 400);
}

watch(
  () => articleForm.value.bodyMd,
  () => {
    if (editorMode.value !== "edit") {
      schedulePreview();
    }
  },
);

watch(editorMode, (mode) => {
  if (mode !== "edit") {
    schedulePreview();
  }
});

async function reload() {
  articleListController?.abort();
  const controller = new AbortController();
  articleListController = controller;
  articlesLoading.value = true;
  try {
    const data = await fetchArticles({
      includeDrafts: true,
      signal: controller.signal,
    });
    if (!controller.signal.aborted) {
      articleList.value = data.items;
    }
  } catch (error: unknown) {
    if (!controller.signal.aborted) {
      emit("notify", {
        text: error instanceof Error ? error.message : String(error),
        kind: "error",
      });
    }
  } finally {
    if (!controller.signal.aborted) {
      articlesLoading.value = false;
    }
  }
}

function startNewArticle() {
  articleDetailController?.abort();
  selectedArticleId.value = null;
  articleRevision.value = 1;
  slugTouched.value = false;
  articleForm.value = {
    title: "",
    slug: "",
    summary: "",
    tagsInput: "",
    bodyMd: "",
    published: false,
    pinned: false,
  };
  previewHtml.value = "";
}

async function selectArticle(summary: ArticleSummary) {
  articleDetailController?.abort();
  const controller = new AbortController();
  articleDetailController = controller;
  articleLoadingDetail.value = true;
  try {
    const detail = await fetchArticleBySlug(summary.slug, controller.signal);
    if (controller.signal.aborted) return;
    selectedArticleId.value = detail.id;
    articleRevision.value = detail.revision;
    slugTouched.value = true;
    articleForm.value = {
      title: detail.title,
      slug: detail.slug,
      summary: detail.summary,
      tagsInput: detail.tags.join(", "),
      bodyMd: detail.bodyMd,
      published: detail.published,
      pinned: detail.pinned,
    };
    previewHtml.value = detail.html;
  } catch (error: unknown) {
    if (!controller.signal.aborted) {
      emit("notify", {
        text: error instanceof Error ? error.message : String(error),
        kind: "error",
      });
    }
  } finally {
    if (!controller.signal.aborted) {
      articleLoadingDetail.value = false;
    }
  }
}

async function saveArticle() {
  if (articleSaving.value) return;
  articleSaving.value = true;
  try {
    const payload = {
      title: articleForm.value.title,
      slug: articleForm.value.slug,
      summary: articleForm.value.summary,
      bodyMd: articleForm.value.bodyMd,
      tags: parseTagsInput(articleForm.value.tagsInput),
      published: articleForm.value.published,
      pinned: articleForm.value.pinned,
    };
    const saved = selectedArticleId.value
      ? await updateArticle(selectedArticleId.value, {
          ...payload,
          revision: articleRevision.value,
        })
      : await createArticle(payload);

    selectedArticleId.value = saved.id;
    articleRevision.value = saved.revision;
    slugTouched.value = true;
    articleForm.value = {
      title: saved.title,
      slug: saved.slug,
      summary: saved.summary,
      tagsInput: saved.tags.join(", "),
      bodyMd: saved.bodyMd,
      published: saved.published,
      pinned: saved.pinned,
    };
    previewHtml.value = saved.html;
    await reload();
    emit("notify", { text: "文章已保存", kind: "success" });
  } catch (error: unknown) {
    emit("notify", {
      text: error instanceof Error ? error.message : String(error),
      kind: "error",
    });
  } finally {
    articleSaving.value = false;
  }
}

async function confirmDeleteArticle() {
  if (!selectedArticleId.value || articleDeleting.value) return;
  articleDeleting.value = true;
  try {
    await deleteArticle(selectedArticleId.value);
    deleteDialogOpen.value = false;
    startNewArticle();
    await reload();
    emit("notify", { text: "文章已删除", kind: "success" });
  } catch (error: unknown) {
    deleteDialogOpen.value = false;
    emit("notify", {
      text: error instanceof Error ? error.message : String(error),
      kind: "error",
    });
  } finally {
    articleDeleting.value = false;
  }
}

async function insertMarkdownAtCursor(snippet: string) {
  const textarea = editorTextareaRef.value;
  const current = articleForm.value.bodyMd;
  const start = textarea ? textarea.selectionStart : current.length;
  const end = textarea ? textarea.selectionEnd : current.length;
  articleForm.value.bodyMd =
    current.slice(0, start) + snippet + current.slice(end);
  await nextTick();
  if (textarea) {
    const nextPos = start + snippet.length;
    textarea.focus();
    textarea.setSelectionRange(nextPos, nextPos);
  }
}

async function uploadAndInsertImage(file: Blob | File) {
  if (uploadingImage.value) return;
  uploadingImage.value = true;
  try {
    const uploaded = await uploadMediaImage(file);
    await insertMarkdownAtCursor(`![](${uploaded.url})`);
  } catch (error: unknown) {
    emit("notify", {
      text: error instanceof Error ? error.message : String(error),
      kind: "error",
    });
  } finally {
    uploadingImage.value = false;
  }
}

function triggerImagePicker() {
  imageInputRef.value?.click();
}

function onFileSelected(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (file) {
    void uploadAndInsertImage(file);
  }
}

function onEditorPaste(event: ClipboardEvent) {
  const items = event.clipboardData?.items;
  if (!items) return;
  for (const item of Array.from(items)) {
    if (item.type.startsWith("image/")) {
      const file = item.getAsFile();
      if (file) {
        event.preventDefault();
        void uploadAndInsertImage(file);
      }
      return;
    }
  }
}

onMounted(() => {
  void reload();
});

onBeforeUnmount(() => {
  if (previewTimer) clearTimeout(previewTimer);
  articleListController?.abort();
  articleDetailController?.abort();
  previewController?.abort();
});

defineExpose({ reload });
</script>

<template>
  <div role="tabpanel">
    <div class="articles-workbench">
      <aside class="articles-sidebar">
        <button
          type="button"
          class="md3e-btn md3e-btn--tonal md3e-btn--block"
          @click="startNewArticle"
        >
          <AppIcon :path="mdiPlus" :size="18" />
          新建文章
        </button>

        <p
          v-if="articlesLoading && articleList.length === 0"
          class="empty-hint"
        >
          正在加载文章列表...
        </p>
        <p v-else-if="articleList.length === 0" class="empty-hint">
          暂无文章，可点击上方新建。
        </p>

        <div v-else class="articles-sidebar-list">
          <button
            v-for="item in articleList"
            :key="item.id"
            type="button"
            class="article-list-item"
            :class="{ 'is-selected': selectedArticleId === item.id }"
            @click="selectArticle(item)"
          >
            <span class="article-list-item-title">{{ item.title }}</span>
            <span class="article-list-item-meta">
              <time class="md3e-tabular" :datetime="item.updatedAt">
                {{ item.updatedAt.slice(0, 10) }}
              </time>
              <span
                class="md3e-badge md3e-badge--shape-soft"
                :class="
                  item.published
                    ? 'md3e-badge--tone-primary'
                    : 'md3e-badge--tone-neutral'
                "
              >
                {{ item.published ? "已发布" : "草稿" }}
              </span>
              <span
                v-if="item.pinned"
                class="md3e-badge md3e-badge--tone-tertiary md3e-badge--shape-soft"
              >
                置顶
              </span>
            </span>
          </button>
        </div>
      </aside>

      <div class="articles-editor-pane">
        <div class="form-grid">
          <label class="md3e-field">
            <span class="md3e-field-label">标题</span>
            <input
              v-model="articleForm.title"
              type="text"
              class="md3e-input"
              placeholder="请输入文章标题"
            />
          </label>
          <label class="md3e-field">
            <span class="md3e-field-label">链接标识（Slug）</span>
            <input
              v-model="articleForm.slug"
              type="text"
              class="md3e-input"
              placeholder="例如：paper-jvm-tuning"
              @input="slugTouched = true"
            />
          </label>
        </div>

        <div class="form-grid">
          <label class="md3e-field">
            <span class="md3e-field-label">摘要（留空由服务端自动截取）</span>
            <input
              v-model="articleForm.summary"
              type="text"
              class="md3e-input"
              placeholder="选填文章摘要"
            />
          </label>
          <label class="md3e-field">
            <span class="md3e-field-label">标签（逗号分隔）</span>
            <input
              v-model="articleForm.tagsInput"
              type="text"
              class="md3e-input"
              placeholder="例如：运维, JVM"
            />
          </label>
        </div>

        <div class="articles-meta-switches">
          <label class="md3e-switch">
            <input
              v-model="articleForm.published"
              type="checkbox"
              class="md3e-switch-input"
            />
            <span>公开发布</span>
          </label>
          <label class="md3e-switch">
            <input
              v-model="articleForm.pinned"
              type="checkbox"
              class="md3e-switch-input"
            />
            <span>列表置顶</span>
          </label>
        </div>

        <div class="articles-editor-toolbar">
          <div role="group" aria-label="编辑器视图模式" class="md3e-btn-group">
            <button
              type="button"
              class="md3e-group-btn md3e-group-btn--variant-surface md3e-group-btn--tone-neutral"
              :class="{ 'is-active': editorMode === 'edit' }"
              @click="editorMode = 'edit'"
            >
              编辑
            </button>
            <button
              type="button"
              class="md3e-group-btn md3e-group-btn--variant-surface md3e-group-btn--tone-neutral"
              :class="{ 'is-active': editorMode === 'preview' }"
              @click="editorMode = 'preview'"
            >
              预览
            </button>
            <button
              type="button"
              class="md3e-group-btn md3e-group-btn--variant-surface md3e-group-btn--tone-neutral articles-split-toggle"
              :class="{ 'is-active': editorMode === 'split' }"
              @click="editorMode = 'split'"
            >
              分栏
            </button>
          </div>

          <div class="articles-editor-tools">
            <input
              ref="imageInputRef"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              class="articles-file-input"
              @change="onFileSelected"
            />
            <button
              type="button"
              class="md3e-btn md3e-btn--outlined md3e-btn--sm"
              :disabled="uploadingImage"
              @click="triggerImagePicker"
            >
              <AppIcon :path="mdiImagePlus" :size="18" />
              {{ uploadingImage ? "正在上传..." : "插入图片" }}
            </button>
            <span v-if="previewLoading" class="articles-upload-status">
              正在渲染预览...
            </span>
            <span
              v-else-if="articleLoadingDetail"
              class="articles-upload-status"
            >
              正在读取文章...
            </span>
          </div>
        </div>

        <div
          class="articles-editor-workspace"
          :class="{
            'articles-editor-workspace--split': editorMode === 'split',
          }"
        >
          <label v-if="editorMode !== 'preview'" class="md3e-field">
            <span class="md3e-field-label"
              >Markdown 正文（支持粘贴截图直传）</span
            >
            <textarea
              ref="editorTextareaRef"
              v-model="articleForm.bodyMd"
              class="md3e-textarea articles-editor-textarea"
              rows="18"
              placeholder="# 标题&#10;&#10;在此编写 Markdown 内容，支持粘贴剪贴板图片直传..."
              @paste="onEditorPaste"
            />
          </label>

          <!-- 服务端 /api/articles/preview 已执行 sanitize-html 白名单清洗 -->
          <!-- eslint-disable-next-line vue/no-v-html -->
          <div
            v-if="editorMode !== 'edit'"
            class="articles-preview-pane article-prose"
            v-html="previewHtml"
          />
        </div>

        <div class="action-row">
          <button
            type="button"
            class="md3e-btn md3e-btn--filled"
            :disabled="articleSaving || articleLoadingDetail"
            @click="saveArticle"
          >
            {{
              articleSaving
                ? "保存中..."
                : selectedArticleId
                  ? "保存更新"
                  : "创建文章"
            }}
          </button>
          <span class="action-spacer" />
          <button
            v-if="selectedArticleId"
            type="button"
            class="md3e-btn md3e-btn--text md3e-btn--tone-error"
            :disabled="articleDeleting"
            @click="deleteDialogOpen = true"
          >
            <AppIcon :path="mdiTrashCanOutline" :size="18" />
            删除文章
          </button>
        </div>
      </div>
    </div>

    <AppDialog
      v-model="deleteDialogOpen"
      title="确认删除文章"
      max-width="440px"
    >
      <p>
        确定要删除文章「{{
          articleForm.title || "未命名文章"
        }}」吗？删除后不可恢复。
      </p>
      <template #actions>
        <button
          type="button"
          class="md3e-btn md3e-btn--text md3e-btn--tone-neutral"
          @click="deleteDialogOpen = false"
        >
          取消
        </button>
        <button
          type="button"
          class="md3e-btn md3e-btn--filled"
          :disabled="articleDeleting"
          @click="confirmDeleteArticle"
        >
          {{ articleDeleting ? "正在删除..." : "确认删除" }}
        </button>
      </template>
    </AppDialog>
  </div>
</template>
