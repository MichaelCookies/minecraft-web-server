<script setup lang="ts">
import {
  mdiAlertOutline,
  mdiChevronDown,
  mdiInformationOutline,
} from "@mdi/js";
import { resolvePrimaryPackDownload } from "../../../shared/packs";
import AppIcon from "../AppIcon.vue";
import ServerCard, { type ServerExtraAction } from "../ServerCard.vue";
import { useWorkspace } from "../../stores/workspace";

const world = useWorkspace();

function extraActionsFor(serverId: "java" | "bedrock"): ServerExtraAction[] {
  if (serverId !== "java") return [];
  const primary = resolvePrimaryPackDownload(world.data?.packs.value);
  const launcherUrl = world.data?.packs.value.launcher.url.trim();
  if (!primary && !launcherUrl) return [];
  return [
    {
      id: "java-pack",
      label: "客户端下载",
      to: "/servers#downloads",
      tone: "tertiary",
    },
  ];
}

function resetClientTiming() {
  world.temporaryPoll = null;
  world.temporaryStale = null;
  world.schedule();
}
</script>

<template>
  <section id="servers">
    <div class="section-title announcement-title">
      <h2>{{ world.t("servers.heading") }}</h2>
      <div class="md3e-btn-group" role="group">
        <RouterLink
          to="/servers"
          class="md3e-group-btn md3e-group-btn--variant-tonal md3e-group-btn--tone-secondary"
        >
          <span class="md3e-group-btn-label">运行详情</span>
        </RouterLink>
      </div>
    </div>
    <div
      v-if="world.view.stale"
      role="alert"
      class="md3e-alert md3e-alert--warning section-alert"
    >
      <div class="md3e-alert-main">
        <span class="md3e-alert-icon">
          <AppIcon :path="mdiAlertOutline" :size="20" />
        </span>
        <div class="md3e-alert-body">
          实时状态没刷出来，直接复制下方地址进服即可。
        </div>
      </div>
    </div>
    <div
      v-else-if="world.view.preparing"
      role="alert"
      class="md3e-alert md3e-alert--info section-alert"
    >
      <div class="md3e-alert-main">
        <span class="md3e-alert-icon">
          <AppIcon :path="mdiInformationOutline" :size="20" />
        </span>
        <div class="md3e-alert-body">服务器正在准备，请稍候。</div>
      </div>
    </div>
    <div class="server-grid">
      <ServerCard
        v-for="server in world.servers"
        :key="server.id"
        :model="server"
        :extra-actions="extraActionsFor(server.id)"
      />
    </div>
    <details
      v-if="world.data?.settings.value.allowClientTiming"
      class="md3e-disclosure section-disclosure"
    >
      <summary class="md3e-disclosure-summary">
        <span class="md3e-disclosure-summary-title">临时调整刷新参数</span>
        <AppIcon
          :path="mdiChevronDown"
          :size="20"
          class="md3e-disclosure-chevron"
        />
      </summary>
      <div class="md3e-disclosure-body">
        <div class="form-grid">
          <label class="md3e-field">
            <span class="md3e-field-label">本次页面采样间隔（秒）</span>
            <input
              v-model.number="world.temporaryPoll"
              type="number"
              class="md3e-input"
              min="5"
              max="120"
              @change="world.schedule()"
            />
          </label>
          <label class="md3e-field">
            <span class="md3e-field-label">本次页面过期时长（秒）</span>
            <input
              v-model.number="world.temporaryStale"
              type="number"
              class="md3e-input"
              min="10"
              max="600"
            />
          </label>
        </div>
        <div class="action-row">
          <button
            type="button"
            class="md3e-btn md3e-btn--text"
            @click="resetClientTiming"
          >
            恢复后台设置
          </button>
        </div>
      </div>
    </details>
  </section>
</template>
