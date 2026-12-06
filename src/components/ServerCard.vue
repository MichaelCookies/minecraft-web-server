<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import { mdiBookOpenOutline, mdiCheck, mdiContentCopy } from "@mdi/js";
import type { ServerViewModel } from "../../shared/server-view";
import AppDialog from "./AppDialog.vue";
import AppIcon from "./AppIcon.vue";

export interface ServerExtraAction {
  id: string;
  label: string;
  href?: string;
  to?: string;
  tone?: "primary" | "secondary" | "tertiary" | "neutral";
}

const props = defineProps<{
  model: ServerViewModel;
  extraActions?: ServerExtraAction[];
}>();

const guide = ref(false);
const copied = ref(false);
let copyTimer: ReturnType<typeof setTimeout> | undefined;
let mounted = true;

onBeforeUnmount(() => {
  mounted = false;
  clearTimeout(copyTimer);
});

const statusTone = computed<"primary" | "neutral" | "tertiary" | "error">(() => {
  if (props.model.state === "ready") return "primary";
  if (props.model.state === "standby") return "neutral";
  if (props.model.state === "starting") return "tertiary";
  return "error";
});

/** 复制服务器地址到剪贴板，成功时 1.8s 内展示已复制反馈，失败时打开手动复制指引。 */
async function copy() {
  try {
    await navigator.clipboard.writeText(props.model.address);
    if (!mounted) return;
    copied.value = true;
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      copied.value = false;
    }, 1800);
  } catch {
    if (mounted) guide.value = true;
  }
}
</script>
<template>
  <article
    class="md3e-card md3e-card--shape-xl server-card"
    :class="{ 'is-ready': model.state === 'ready' }"
    :data-server="model.id"
  >
    <header class="md3e-card-header">
      <div class="card-heading">
        <h3 class="server-card-title md3e-emphasis-display">
          {{ model.name }}
        </h3>
        <div class="server-status-inline">
          <span
            class="server-status-text"
            :class="`server-status-text--${statusTone}`"
          >
            {{ model.statusLabel }}
          </span>
          <span
            v-if="model.playersLabel"
            class="server-players-text md3e-tabular"
          >
            {{ model.playersLabel }}
          </span>
        </div>
      </div>
    </header>

    <div class="md3e-card-body">
      <p class="description">{{ model.description }}</p>

      <div v-if="model.versionLabel" class="server-meta-strip">
        <span
          class="md3e-badge md3e-badge--tone-secondary md3e-badge--shape-soft md3e-badge--mono"
        >
          {{ model.versionLabel }}
        </span>
      </div>

      <div
        class="address-slot"
        role="button"
        tabindex="0"
        aria-label="点击复制服务器地址"
        @click="copy"
        @keydown.enter.prevent="copy"
        @keydown.space.prevent="copy"
      >
        <code class="md3e-tabular">{{ model.address }}</code>
      </div>
    </div>

    <footer class="md3e-card-footer">
      <div
        class="md3e-btn-group md3e-btn-group--full"
        role="group"
        :aria-label="`${model.name} 操作`"
      >
        <button
          type="button"
          class="md3e-group-btn md3e-group-btn--variant-filled md3e-group-btn--tone-primary"
          :class="{ 'is-active': copied }"
          :aria-pressed="copied ? 'true' : undefined"
          @click="copy"
        >
          <AppIcon :path="copied ? mdiCheck : mdiContentCopy" :size="18" />
          <span class="md3e-group-btn-label">{{
            copied ? "已复制" : "复制地址"
          }}</span>
        </button>
        <button
          type="button"
          class="md3e-group-btn md3e-group-btn--variant-tonal md3e-group-btn--tone-secondary"
          @click="guide = true"
        >
          <AppIcon :path="mdiBookOpenOutline" :size="18" />
          <span class="md3e-group-btn-label">连接说明</span>
        </button>
        <template v-for="action in extraActions" :key="action.id">
          <RouterLink
            v-if="action.to"
            :to="action.to"
            class="md3e-group-btn md3e-group-btn--variant-surface"
            :class="`md3e-group-btn--tone-${action.tone || 'neutral'}`"
          >
            <span class="md3e-group-btn-label">{{ action.label }}</span>
          </RouterLink>
          <a
            v-else-if="action.href"
            :href="action.href"
            target="_blank"
            rel="noopener noreferrer"
            class="md3e-group-btn md3e-group-btn--variant-surface"
            :class="`md3e-group-btn--tone-${action.tone || 'neutral'}`"
          >
            <span class="md3e-group-btn-label">{{ action.label }}</span>
          </a>
        </template>
        <slot name="actions" :model="model" />
      </div>
    </footer>
  </article>

  <AppDialog v-model="guide" :title="model.name">
    <p>{{ model.guide }}</p>
    <p class="dialog-address">
      <code>{{ model.address }}</code>
    </p>
    <template #actions>
      <button
        type="button"
        class="md3e-btn md3e-btn--text"
        @click="guide = false"
      >
        关闭
      </button>
    </template>
  </AppDialog>
</template>
