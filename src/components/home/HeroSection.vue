<script setup lang="ts">
import { computed, ref } from "vue";
import { useViewportPresence } from "../../stores/viewport";
import { useWorkspace } from "../../stores/workspace";

const world = useWorkspace();
const titleRef = ref<HTMLElement | null>(null);
const intro = computed(() => world.t("site.intro", "").trim());

useViewportPresence(titleRef, "heroTitle");
</script>

<template>
  <section
    class="md3e-card md3e-card--elevation-low md3e-card--shape-xl page-hero"
  >
    <div class="hero-copy">
      <h1
        ref="titleRef"
        class="hero-display-title md3e-emphasis-display"
        data-content-key="site.title"
      >
        {{ world.t("site.title") }}
      </h1>
      <p v-if="intro" class="hero-intro" data-content-key="site.intro">
        {{ world.t("site.intro") }}
      </p>
    </div>

    <svg
      class="hero-artwork"
      viewBox="0 0 360 168"
      fill="none"
      aria-hidden="true"
    >
      <!-- 等轴轨道环与铁路网格线 -->
      <ellipse
        cx="236"
        cy="92"
        rx="112"
        ry="54"
        class="hero-art-orbit"
      />
      <ellipse
        cx="236"
        cy="92"
        rx="76"
        ry="36"
        class="hero-art-orbit hero-art-orbit--dashed"
      />
      <path
        d="M116 132 L236 63 L334 119 M164 46 L296 122"
        class="hero-art-rail"
      />

      <!-- 左侧次级体素方块 (cx=170, cy=104, r=18) -->
      <g>
        <polygon
          points="170,86 185.6,95 170,104 154.4,95"
          class="hero-art-voxel-top"
        />
        <polygon
          points="154.4,95 170,104 170,122 154.4,113"
          class="hero-art-voxel-left"
        />
        <polygon
          points="185.6,95 170,104 170,122 185.6,113"
          class="hero-art-voxel-right"
        />
      </g>

      <!-- 中央主体素方块 (cx=236, cy=74, r=30) -->
      <g>
        <polygon
          points="236,44 262,59 236,74 210,59"
          class="hero-art-voxel-top hero-art-voxel-top--primary"
        />
        <polygon
          points="210,59 236,74 236,104 210,89"
          class="hero-art-voxel-left hero-art-voxel-left--primary"
        />
        <polygon
          points="262,59 236,74 236,104 262,89"
          class="hero-art-voxel-right hero-art-voxel-right--primary"
        />
      </g>

      <!-- 右侧点缀体素方块 (cx=294, cy=106, r=16) -->
      <g>
        <polygon
          points="294,90 307.9,98 294,106 280.1,98"
          class="hero-art-voxel-top hero-art-voxel-top--accent"
        />
        <polygon
          points="280.1,98 294,106 294,122 280.1,114"
          class="hero-art-voxel-left hero-art-voxel-left--accent"
        />
        <polygon
          points="307.9,98 294,106 294,122 307.9,114"
          class="hero-art-voxel-right hero-art-voxel-right--accent"
        />
      </g>

      <!-- 轨道站点节点 -->
      <circle cx="132" cy="123" r="3.5" class="hero-art-node" />
      <circle cx="322" cy="112" r="3.5" class="hero-art-node" />
    </svg>
  </section>
</template>
