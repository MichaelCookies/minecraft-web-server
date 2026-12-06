<script setup lang="ts">
import { ref } from "vue";
import AnnouncementCard from "../AnnouncementCard.vue";
import { useViewportPresence } from "../../stores/viewport";
import { useWorkspace } from "../../stores/workspace";

const world = useWorkspace();
const sectionRef = ref<HTMLElement | null>(null);

useViewportPresence(sectionRef, "announcements", { requireScroll: true });
</script>

<template>
  <section ref="sectionRef">
    <div class="section-title announcement-title">
      <h2>{{ world.t("posts.heading") }}</h2>
      <div class="md3e-btn-group" role="group">
        <RouterLink
          to="/announcements"
          class="md3e-group-btn md3e-group-btn--variant-tonal md3e-group-btn--tone-secondary"
        >
          <span class="md3e-group-btn-label">查看全部</span>
        </RouterLink>
      </div>
    </div>
    <div class="post-grid">
      <AnnouncementCard
        v-for="post in world.posts"
        :key="post.id"
        :post="post"
        compact
      />
    </div>
  </section>
</template>
