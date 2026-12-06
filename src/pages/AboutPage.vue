<script setup lang="ts">
import { computed } from "vue";
import { useWorkspace } from "../stores/workspace";

const world = useWorkspace();

const paragraphs = computed(() =>
  world
    .t("site.about", "")
    .split(/\n{2,}/)
    .map((segment) => segment.trim())
    .filter(Boolean),
);
</script>

<template>
  <article class="article-reader terms-reader">
    <header class="article-reader-header terms-header">
      <h1 class="article-reader-title md3e-emphasis-display">关于我们</h1>
      <div class="article-reader-meta">
        <span>{{ world.t("site.title") }}</span>
      </div>
    </header>

    <div
      class="md3e-card md3e-card--elevation-base md3e-card--shape-xl terms-panel"
    >
      <div v-if="paragraphs.length > 0" class="article-prose">
        <p v-for="(para, idx) in paragraphs" :key="idx">
          {{ para }}
        </p>
      </div>
      <p v-else class="empty-hint about-empty-hint">内容整理中。</p>
    </div>
  </article>
</template>
