<script setup lang="ts">
import { computed } from "vue";
import { mdiCheck } from "@mdi/js";
import AppIcon from "../components/AppIcon.vue";
import { useTheme, type ThemePreference } from "../theme/plugin";

const theme = useTheme();

const modeOptions: {
  value: ThemePreference;
  title: string;
  description: string;
}[] = [
  {
    value: "auto",
    title: "自动（跟随系统）",
    description: "跟随当前设备系统深浅色",
  },
  {
    value: "light",
    title: "浅色",
    description: "高明度浅色表面与深色文字",
  },
  {
    value: "dark",
    title: "深色",
    description: "暗色分层表面与柔和文字",
  },
];

const activePackLabel = computed(
  () =>
    theme.packs.find((pack) => pack.id === theme.activePackId.value)?.name ??
    "麦块像素",
);

const modeLabel = computed(() => {
  if (theme.personalPreference.value === "light") return "浅色";
  if (theme.personalPreference.value === "dark") return "深色";
  return "自动（跟随系统）";
});

const isDefaultAppearance = computed(
  () =>
    theme.personalPreference.value === "auto" &&
    theme.personalThemeId.value === null,
);
</script>

<template>
  <div>
    <div class="section-title">
      <div>
        <h1>我的外观设置</h1>
        <p>先选择主题包，再设置主题配色与色彩模式，点击后立即生效。</p>
      </div>
      <div class="nav-links">
        <span class="md3e-badge md3e-badge--tone-neutral">
          {{ activePackLabel }}
        </span>
        <span class="md3e-badge md3e-badge--tone-secondary">
          {{ theme.activeTheme.value.name }}
        </span>
        <span
          :class="
            theme.personalPreference.value === 'auto'
              ? 'md3e-badge md3e-badge--tone-neutral'
              : 'md3e-badge md3e-badge--tone-primary'
          "
        >
          {{ modeLabel }}
        </span>
      </div>
    </div>

    <div
      class="md3e-card md3e-card--elevation-base md3e-card--shape-xl workbench-body"
    >
      <div>
        <h2>主题包</h2>
        <p class="appearance-lead">
          在麦块像素与现代质感之间切换，自动保留对应色系偏好。
        </p>
        <div class="appearance-options">
          <button
            v-for="pack in theme.packs"
            :key="pack.id"
            type="button"
            class="md3e-card md3e-card--shape-xl md3e-card--interactive appearance-option"
            :class="
              theme.activePackId.value === pack.id
                ? 'md3e-card--selected'
                : 'md3e-card--elevation-low'
            "
            :aria-pressed="theme.activePackId.value === pack.id"
            @click="theme.setPack(pack.id)"
          >
            <div class="card-heading">
              <h3>{{ pack.name }}</h3>
              <AppIcon
                v-if="theme.activePackId.value === pack.id"
                :path="mdiCheck"
                :size="20"
              />
            </div>
            <p>{{ pack.description }}</p>
          </button>
        </div>
      </div>

      <div class="appearance-section-gap">
        <h2>主题配色</h2>
        <p class="appearance-lead">当前主题包内置的三套高对比配色方案。</p>
        <div class="appearance-grid-3">
          <button
            v-for="pkg in theme.packThemes.value"
            :key="pkg.id"
            type="button"
            class="md3e-card md3e-card--shape-xl md3e-card--interactive appearance-option"
            :class="
              theme.activeThemeId.value === pkg.id
                ? 'md3e-card--selected'
                : 'md3e-card--elevation-low'
            "
            :aria-pressed="theme.activeThemeId.value === pkg.id"
            @click="theme.setTheme(pkg.id)"
          >
            <div class="card-heading">
              <div class="theme-title-group">
                <span class="theme-swatch-group" aria-hidden="true">
                  <span
                    v-for="(swatch, idx) in pkg.preview[
                      theme.resolvedVariant.value
                    ]"
                    :key="idx"
                    class="theme-swatch-dot"
                    :class="{
                      'theme-swatch-dot--pixel':
                        pkg.craft.surfaceStyle === 'pixel',
                    }"
                    :style="{ backgroundColor: swatch }"
                  />
                </span>
                <h3>{{ pkg.name }}</h3>
              </div>
              <AppIcon
                v-if="theme.activeThemeId.value === pkg.id"
                :path="mdiCheck"
                :size="20"
              />
            </div>
            <p>{{ pkg.description }}</p>
          </button>
        </div>
      </div>

      <div class="appearance-section-gap">
        <h2>色彩模式</h2>
        <p class="appearance-lead">支持自动跟随系统、浅色或深色。</p>
        <div class="appearance-grid-3">
          <button
            v-for="item in modeOptions"
            :key="item.value"
            type="button"
            class="md3e-card md3e-card--shape-xl md3e-card--interactive appearance-option"
            :class="
              theme.personalPreference.value === item.value
                ? 'md3e-card--selected'
                : 'md3e-card--elevation-low'
            "
            :aria-pressed="theme.personalPreference.value === item.value"
            @click="theme.setPreference(item.value)"
          >
            <div class="card-heading">
              <h3>{{ item.title }}</h3>
              <AppIcon
                v-if="theme.personalPreference.value === item.value"
                :path="mdiCheck"
                :size="20"
              />
            </div>
            <p>{{ item.description }}</p>
          </button>
        </div>
      </div>

      <div class="action-row">
        <button
          type="button"
          class="md3e-btn md3e-btn--text"
          :disabled="isDefaultAppearance"
          @click="theme.resetPersonalAppearance()"
        >
          恢复默认外观
        </button>
      </div>
    </div>
  </div>
</template>
