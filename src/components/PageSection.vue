<script setup lang="ts">
import AnnouncementsSection from "./home/AnnouncementsSection.vue";
import HeroSection from "./home/HeroSection.vue";
import MetricsSection from "./home/MetricsSection.vue";
import ServersSection from "./home/ServersSection.vue";

defineProps<{
  type: "hero" | "servers" | "metrics" | "announcements";
}>();
</script>

<template>
  <HeroSection v-if="type === 'hero'" />
  <ServersSection v-else-if="type === 'servers'" />
  <MetricsSection v-else-if="type === 'metrics'" />
  <AnnouncementsSection v-else-if="type === 'announcements'" />
</template>
