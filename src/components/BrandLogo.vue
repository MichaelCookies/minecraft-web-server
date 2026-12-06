<script setup lang="ts">
import { computed } from "vue";
import { useWorkspace } from "../stores/workspace";

/**
 * 站点品牌徽章：
 * 1. 若配置了合法图片地址 `site.brandLogoUrl`（如 `/api/media/...`），展示自定义图标；
 * 2. 若配置了单色矢量路径 `site.brandGlyph`（格式 `width height|M...`），以 `currentColor` 渲染主题自适应矢量标；
 * 3. 默认回退渲染通用的等距方块几何图标。
 */
const world = useWorkspace();

const safeLogoUrl = computed(() => {
  const raw = world.t("site.brandLogoUrl", "").trim();
  if (!raw) return "";
  if (
    raw.startsWith("/api/media/") ||
    /^https?:\/\/[^\s"'<>]+$/i.test(raw)
  ) {
    return raw;
  }
  return "";
});

const customGlyph = computed(() => {
  const raw = world.t("site.brandGlyph", "").trim();
  if (!raw) return null;
  const match = /^(\d+\s+\d+)\|([MmLlHhVvZz0-9.,\s-]+)$/.exec(raw);
  if (!match) return null;
  return {
    viewBox: `0 0 ${match[1]}`,
    d: match[2],
  };
});
</script>

<template>
  <span class="brand-badge" aria-hidden="true">
    <img
      v-if="safeLogoUrl"
      :src="safeLogoUrl"
      alt=""
      class="brand-logo-img"
    />
    <svg
      v-else-if="customGlyph"
      :viewBox="customGlyph.viewBox"
      class="brand-logo-glyph"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path :d="customGlyph.d" fill="currentColor" />
    </svg>
    <svg
      v-else
      viewBox="0 0 24 24"
      class="brand-logo-glyph"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M12 2.5 20.5 7.4 12 12.3 3.5 7.4Z"
        fill="currentColor"
      />
      <path
        d="M3.5 9.1 11.2 13.5v8L3.5 17.1Z"
        fill="currentColor"
        fill-opacity="0.82"
      />
      <path
        d="M20.5 9.1 12.8 13.5v8l7.7-4.4Z"
        fill="currentColor"
        fill-opacity="0.62"
      />
    </svg>
  </span>
</template>
