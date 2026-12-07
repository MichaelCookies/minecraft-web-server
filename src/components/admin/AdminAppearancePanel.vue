<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  builtinThemePacks,
  resolveCounterpartThemeId,
  resolveThemePackage,
  themesForPack,
  type ThemeSurfaceStyle,
} from "../../../shared/builtins";
import type { Settings } from "../../../shared/models";
import { toUserMessage } from "../../lib/api";
import { useWorkspace } from "../../stores/workspace";
import AppSelect, { type SelectOption } from "../AppSelect.vue";

const emit = defineEmits<{
  notify: [payload: { text: string; kind: "success" | "error" }];
}>();

const world = useWorkspace();
const settings = ref<Settings | null>(null);
const settingsRevision = ref("");

const selectedPackId = computed<ThemeSurfaceStyle>(() =>
  resolveThemePackage(settings.value?.activeTheme).craft.surfaceStyle,
);

const packOptions: ReadonlyArray<SelectOption> = builtinThemePacks.map(
  (pack) => ({
    value: pack.id,
    label: pack.name,
    description: pack.description,
  }),
);

const themeOptions = computed<SelectOption[]>(() => {
  const variant = settings.value?.activeVariant ?? "light";
  return themesForPack(selectedPackId.value).map((pkg) => ({
    value: pkg.id,
    label: pkg.name,
    description: pkg.description,
    swatches: pkg.preview[variant],
    swatchSquare: pkg.craft.surfaceStyle === "pixel",
  }));
});

const variantOptions: ReadonlyArray<SelectOption> = [
  {
    value: "light",
    label: "浅色外观",
    description: "明亮表面与高对比深色文字",
  },
  {
    value: "dark",
    label: "深色外观",
    description: "暗色分层表面与沉静文字",
  },
];

function onPackChange(value: string) {
  if (!settings.value) return;
  if (value === "pixel" || value === "md3e") {
    settings.value.activeTheme = resolveCounterpartThemeId(
      settings.value.activeTheme,
      value,
    );
  }
}

function onVariantChange(value: string) {
  if (!settings.value) return;
  if (value === "light" || value === "dark") {
    settings.value.activeVariant = value;
  }
}

function reload() {
  if (!world.data) return;
  settings.value = { ...world.data.settings.value };
  settingsRevision.value = world.data.settings.revision;
}

async function saveSettings() {
  if (!settings.value) return;
  try {
    await world.update("settings", settings.value, settingsRevision.value);
    reload();
    emit("notify", { text: "网站默认外观已保存", kind: "success" });
  } catch (error: unknown) {
    emit("notify", {
      text: toUserMessage(error, "保存网站默认外观失败，请稍后重试"),
      kind: "error",
    });
  }
}

watch(() => world.data, reload, { immediate: true });

defineExpose({ reload });
</script>

<template>
  <div v-if="settings" role="tabpanel" class="field-stack">
    <p>未单独设置个人偏好的访客将默认使用以下主题包、配色与深浅外观。</p>
    <div class="appearance-grid-3">
      <AppSelect
        :model-value="selectedPackId"
        label="网站默认主题包"
        :options="packOptions"
        @update:model-value="onPackChange"
      />
      <AppSelect
        v-model="settings.activeTheme"
        label="网站默认主题配色"
        :options="themeOptions"
      />
      <AppSelect
        :model-value="settings.activeVariant"
        label="网站默认深浅外观"
        :options="variantOptions"
        @update:model-value="onVariantChange"
      />
    </div>
    <div class="action-row">
      <button
        type="button"
        class="md3e-btn md3e-btn--filled"
        @click="saveSettings"
      >
        保存网站默认外观
      </button>
    </div>
  </div>
</template>
