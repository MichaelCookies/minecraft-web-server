<script setup lang="ts">
import { useWorkspace } from "../stores/workspace";
import PageSection from "../components/PageSection.vue";
import SectionBoundary from "../components/SectionBoundary.vue";
const world = useWorkspace();
</script>
<template>
  <div class="page-sections">
    <template
      v-for="section in world.data?.layout.value.sections"
      :key="section.id"
      ><SectionBoundary v-if="section.visible" :id="section.id"
        ><PageSection :type="section.type" /></SectionBoundary
    ></template>
  </div>
</template>
