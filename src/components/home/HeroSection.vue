<script setup lang="ts">
import { computed, ref } from "vue";
import { useViewportPresence } from "../../stores/viewport";
import { useWorkspace } from "../../stores/workspace";
import { useTheme } from "../../theme/plugin";

const world = useWorkspace();
const theme = useTheme();
const titleRef = ref<HTMLElement | null>(null);
const intro = computed(() => world.t("site.intro", "").trim());
const isPixel = computed(() => theme.activePackId.value === "pixel");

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
      v-if="isPixel"
      class="hero-artwork hero-artwork--pixel"
      viewBox="0 0 360 168"
      shape-rendering="crispEdges"
      aria-hidden="true"
    >
      <!-- 远景像素云与远景叠影山脊 -->
      <rect x="160" y="32" width="40" height="8" class="hero-px-sil-3" />
      <rect x="168" y="24" width="24" height="8" class="hero-px-sil-3" />
      <rect x="232" y="40" width="32" height="8" class="hero-px-sil-3" />
      <rect x="240" y="32" width="16" height="8" class="hero-px-sil-3" />
      <rect x="160" y="136" width="24" height="32" class="hero-px-sil-3" />
      <rect x="184" y="112" width="32" height="56" class="hero-px-sil-3" />
      <rect x="216" y="96" width="40" height="72" class="hero-px-sil-3" />
      <rect x="256" y="112" width="24" height="56" class="hero-px-sil-3" />

      <!-- 近景阶梯山体底色 -->
      <rect x="136" y="152" width="32" height="16" class="hero-px-sil-1" />
      <rect x="168" y="144" width="24" height="24" class="hero-px-sil-1" />
      <rect x="192" y="136" width="32" height="32" class="hero-px-sil-1" />
      <rect x="224" y="120" width="32" height="48" class="hero-px-sil-1" />
      <rect x="256" y="104" width="32" height="64" class="hero-px-sil-1" />
      <rect x="288" y="96" width="48" height="72" class="hero-px-sil-1" />
      <rect x="336" y="104" width="24" height="64" class="hero-px-sil-1" />

      <!-- 岩石内部阶层明暗拼接块 -->
      <rect x="192" y="152" width="32" height="16" class="hero-px-sil-2" />
      <rect x="232" y="144" width="24" height="24" class="hero-px-sil-2" />
      <rect x="264" y="128" width="32" height="24" class="hero-px-sil-2" />
      <rect x="312" y="120" width="32" height="32" class="hero-px-sil-2" />
      <rect x="328" y="152" width="32" height="16" class="hero-px-sil-2" />

      <!-- 8px 草皮/矿脉顶冠与 4px 亮边 -->
      <rect x="136" y="152" width="32" height="8" class="hero-px-cap" />
      <rect x="168" y="144" width="24" height="8" class="hero-px-cap" />
      <rect x="192" y="136" width="32" height="8" class="hero-px-cap" />
      <rect x="224" y="120" width="32" height="8" class="hero-px-cap" />
      <rect x="256" y="104" width="32" height="8" class="hero-px-cap" />
      <rect x="288" y="96" width="48" height="8" class="hero-px-cap" />
      <rect x="336" y="104" width="24" height="8" class="hero-px-cap" />
      <rect x="288" y="96" width="48" height="4" class="hero-px-cap-hi" />

      <!-- 岩层镶嵌发光矿石晶格 -->
      <rect x="228" y="132" width="8" height="8" class="hero-px-ore" />
      <rect x="236" y="140" width="8" height="8" class="hero-px-ore-hi" />
      <rect x="272" y="128" width="8" height="8" class="hero-px-ore-hi" />
      <rect x="280" y="136" width="8" height="8" class="hero-px-ore" />
      <rect x="272" y="144" width="8" height="8" class="hero-px-ore" />
      <rect x="320" y="132" width="8" height="8" class="hero-px-ore" />
      <rect x="328" y="124" width="8" height="8" class="hero-px-ore-hi" />
      <rect x="328" y="140" width="8" height="8" class="hero-px-ore-hi" />

      <!-- 山顶像素橡树剪影 -->
      <rect x="308" y="64" width="8" height="32" class="hero-px-sil-1" />
      <rect x="292" y="48" width="40" height="16" class="hero-px-sil-2" />
      <rect x="300" y="32" width="24" height="16" class="hero-px-leaf-top" />
      <rect x="284" y="40" width="56" height="16" class="hero-px-leaf-mid" />
      <rect x="292" y="32" width="40" height="8" class="hero-px-leaf-hi" />
      <rect x="308" y="48" width="8" height="8" class="hero-px-leaf-hi" />
    </svg>

    <svg
      v-else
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
