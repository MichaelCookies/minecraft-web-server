<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { mdiAlertOutline } from "@mdi/js";
import type { ArticleSummary } from "../../shared/articles";
import AppIcon from "../components/AppIcon.vue";
import { fetchArticles } from "../lib/articles";
import { onArticlesChange } from "../lib/connection";
import { useAuth } from "../stores/auth";

const route = useRoute();
const router = useRouter();
const auth = useAuth();

const items = ref<ArticleSummary[]>([]);
const tags = ref<string[]>([]);
const loading = ref(true);
const error = ref("");
const includeDrafts = ref(false);

let activeController: AbortController | null = null;
let stopSseListener: (() => void) | null = null;

const selectedTag = computed(() => {
  const raw = route.query.tag;
  return typeof raw === "string" && raw.trim() ? raw.trim() : "";
});

function formatDate(iso: string): string {
  return iso ? iso.slice(0, 10) : "";
}

async function loadList(options: { silent?: boolean } = {}) {
  activeController?.abort();
  const controller = new AbortController();
  activeController = controller;

  if (!options.silent && items.value.length === 0) {
    loading.value = true;
  }
  error.value = "";

  try {
    const data = await fetchArticles({
      tag: selectedTag.value || undefined,
      includeDrafts: auth.isAdmin && includeDrafts.value,
      signal: controller.signal,
    });
    if (controller.signal.aborted) return;
    items.value = data.items;
    tags.value = data.tags;
  } catch (err: unknown) {
    if (controller.signal.aborted) return;
    error.value = err instanceof Error ? err.message : String(err);
  } finally {
    if (!controller.signal.aborted) {
      loading.value = false;
    }
  }
}

function selectTag(tag: string) {
  const nextQuery = { ...route.query };
  if (tag) nextQuery.tag = tag;
  else delete nextQuery.tag;
  void router.replace({ query: nextQuery });
}

watch([selectedTag, () => auth.isAdmin, includeDrafts], () => {
  void loadList();
});

onMounted(() => {
  void loadList();
  stopSseListener = onArticlesChange(() => {
    void loadList({ silent: true });
  });
});

onBeforeUnmount(() => {
  activeController?.abort();
  stopSseListener?.();
});
</script>

<template>
  <div>
    <div class="section-title announcement-title page-heading">
      <h1>文章</h1>
      <label v-if="auth.isAdmin" class="md3e-switch">
        <input
          v-model="includeDrafts"
          type="checkbox"
          role="switch"
          class="md3e-switch-input"
        />
        <span>包含草稿</span>
      </label>
    </div>

    <div
      v-if="tags.length > 0"
      role="group"
      aria-label="按标签筛选"
      class="article-filter-bar"
    >
      <button
        type="button"
        class="article-filter-chip"
        :class="{ 'is-active': !selectedTag }"
        :aria-pressed="!selectedTag"
        @click="selectTag('')"
      >
        全部
      </button>
      <button
        v-for="tag in tags"
        :key="tag"
        type="button"
        class="article-filter-chip"
        :class="{ 'is-active': selectedTag === tag }"
        :aria-pressed="selectedTag === tag"
        @click="selectTag(tag)"
      >
        {{ tag }}
      </button>
    </div>

    <div
      v-if="error"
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
          @click="loadList()"
        >
          重试
        </button>
      </div>
    </div>

    <div v-if="loading && items.length === 0" class="loading-state">
      <div class="md3e-spinner" role="status" aria-label="加载中" />
    </div>

    <div v-else-if="items.length > 0" class="post-grid">
      <RouterLink
        v-for="article in items"
        :key="article.id"
        :to="`/articles/${encodeURIComponent(article.slug)}`"
        class="md3e-card md3e-card--interactive md3e-card--shape-xl article-card"
      >
        <div class="article-card-meta">
          <time class="md3e-tabular" :datetime="article.updatedAt">
            {{ formatDate(article.updatedAt) }}
          </time>
          <div class="article-card-badges">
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
        </div>
        <h2 class="article-card-title">{{ article.title }}</h2>
        <p v-if="article.summary" class="article-card-summary">
          {{ article.summary }}
        </p>
        <div v-if="article.tags.length > 0" class="article-card-tags">
          <span
            v-for="tag in article.tags"
            :key="tag"
            class="md3e-badge md3e-badge--tone-secondary md3e-badge--shape-soft"
          >
            {{ tag }}
          </span>
        </div>
      </RouterLink>
    </div>

    <p v-else-if="!error" class="empty-hint">
      {{ selectedTag ? "当前标签下暂无文章。" : "暂无已发布文章。" }}
    </p>
  </div>
</template>
