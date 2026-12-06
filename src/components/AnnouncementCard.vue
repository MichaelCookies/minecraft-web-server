<script setup lang="ts">
import { computed } from "vue";
import type { Post } from "../../shared/models";

const props = defineProps<{
  post: Post;
  compact?: boolean;
}>();

const paragraphs = computed(() =>
  props.post.body
    .split(/\n{2,}/)
    .map((segment) => segment.trim())
    .filter(Boolean),
);

const compactBody = computed(() => paragraphs.value.join("\n"));
</script>
<template>
  <article
    class="md3e-card md3e-card--shape-xl md3e-card--interactive announcement-card"
  >
    <header class="md3e-card-header">
      <span
        class="md3e-badge md3e-badge--tone-neutral md3e-badge--shape-soft md3e-badge--mono"
      >
        {{ post.date }}
      </span>
    </header>
    <div class="md3e-card-body">
      <h3 class="announcement-card-title md3e-emphasis-display">
        {{ post.title }}
      </h3>
      <p v-if="compact" class="post-body post-body--compact">
        {{ compactBody }}
      </p>
      <div v-else class="post-body-stack">
        <p
          v-for="(para, index) in paragraphs"
          :key="index"
          class="post-body-para"
        >
          {{ para }}
        </p>
      </div>
    </div>
  </article>
</template>
