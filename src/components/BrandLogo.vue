<script setup lang="ts">
import { computed } from "vue";
import { useWorkspace } from "../stores/workspace";
import { useTheme } from "../theme/plugin";

/**
 * 站点品牌徽章：
 * 1. 若配置了合法图片地址 `site.brandLogoUrl`（如 `/api/media/...`），展示自定义图标；
 * 2. 若配置了单色矢量路径 `site.brandGlyph`（格式 `width height|M...`），以 `currentColor` 渲染主题自适应矢量标；
 * 3. 默认回退渲染：像素图标库下展示正交像素方块徽章，现代质感下展示等距方块几何图标。
 */
const world = useWorkspace();
const theme = useTheme();
const isPixelIconPack = computed(
  () => theme.activeTheme.value.craft.iconPack === "pixel",
);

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
      v-else-if="isPixelIconPack"
      viewBox="0 0 24 24"
      class="brand-logo-glyph"
      shape-rendering="crispEdges"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d="M3 3h18v5h-3v2h-3V8h-3v3H9V8H6v2H3V3z" fill="currentColor" />
      <path
        d="M3 12h3v-2h3v3h3v-3h3v2h3v-2h3v11H3V12zm3 3v2h2v-2H6zm8 2v2h2v-2h-2z"
        fill="currentColor"
        fill-opacity="0.74"
        fill-rule="evenodd"
      />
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
