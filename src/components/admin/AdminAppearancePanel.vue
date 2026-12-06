<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { builtinThemes } from "../../../shared/builtins";
import type { Settings } from "../../../shared/models";
import { useWorkspace } from "../../stores/workspace";
import AppSelect, { type SelectOption } from "../AppSelect.vue";

const emit = defineEmits<{
  notify: [payload: { text: string; kind: "success" | "error" }];
}>();

const world = useWorkspace();
const settings = ref<Settings | null>(null);
const settingsRevision = ref("");

const themeOptions = computed<SelectOption[]>(() => {
  const variant = settings.value?.activeVariant ?? "dark";
  return builtinThemes.map((pkg) => ({
    value: pkg.id,
    label: pkg.name,
    description: pkg.description,
    swatches: pkg.preview[variant],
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
    description: "暗色分层表面与柔和氛围微光",
  },
];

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
      text: error instanceof Error ? error.message : String(error),
      kind: "error",
    });
  }
}

watch(() => world.data, reload, { immediate: true });

defineExpose({ reload });
</script>

<template>
  <div v-if="settings" role="tabpanel" class="field-stack">
    <p>未单独设置个人偏好的访客将默认使用以下主题风格与深浅外观。</p>
    <div class="form-grid">
      <AppSelect
        v-model="settings.activeTheme"
        label="网站默认主题风格"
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
