<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import type { Post } from "../../shared/models";
import { useWorkspace } from "../stores/workspace";
import AnnouncementCard from "../components/AnnouncementCard.vue";

const world = useWorkspace();
const singleColumn = ref(false);
let mediaQuery: MediaQueryList | null = null;

function syncColumns(event?: MediaQueryListEvent | MediaQueryList) {
  const target = event ?? mediaQuery;
  singleColumn.value = Boolean(target?.matches);
}

onMounted(() => {
  if (typeof window === "undefined" || !("matchMedia" in window)) return;
  mediaQuery = window.matchMedia("(max-width: 820px)");
  syncColumns(mediaQuery);
  mediaQuery.addEventListener("change", syncColumns);
});

onBeforeUnmount(() => {
  mediaQuery?.removeEventListener("change", syncColumns);
  mediaQuery = null;
});

/** 按估算卡片高度将公告依次分配至较短列，窄屏退化为单列保持时间顺序。 */
const masonryColumns = computed<Post[][]>(() => {
  const list = world.posts;
  if (singleColumn.value) return [list];
  const cols: [Post[], Post[]] = [[], []];
  const heights: [number, number] = [0, 0];
  for (const post of list) {
    const targetCol = heights[0] <= heights[1] ? 0 : 1;
    cols[targetCol].push(post);
    const paragraphBreaks = (post.body.match(/\n{2,}/g) || []).length;
    heights[targetCol] +=
      128 + post.title.length * 1.4 + post.body.length + paragraphBreaks * 16;
  }
  return cols;
});
</script>
<template>
  <div>
    <div class="section-title announcement-title page-heading">
      <h1>公告</h1>
    </div>
    <div v-if="world.posts.length > 0" class="post-masonry">
      <div
        v-for="(col, colIndex) in masonryColumns"
        :key="colIndex"
        class="post-masonry-col"
      >
        <AnnouncementCard
          v-for="post in col"
          :key="post.id"
          :post="post"
        />
      </div>
    </div>
    <p v-else class="empty-hint">暂无公告。</p>
  </div>
</template>
