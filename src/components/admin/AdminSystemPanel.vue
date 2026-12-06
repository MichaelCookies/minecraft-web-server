<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { mdiAlertOutline, mdiArrowDown, mdiArrowUp } from "@mdi/js";
import type { Layout, Notice, Settings } from "../../../shared/models";
import { api } from "../../lib/api";
import { useWorkspace } from "../../stores/workspace";
import AppIcon from "../AppIcon.vue";
import AppSelect, { type SelectOption } from "../AppSelect.vue";

const emit = defineEmits<{
  notify: [payload: { text: string; kind: "success" | "error" }];
}>();

const world = useWorkspace();

const layoutDraft = ref<Layout>({ sections: [] });
const layoutRevision = ref("");
let layoutBaseline = "";

const settingsDraft = ref<Settings | null>(null);
const settingsRevision = ref("");
let settingsBaseline = "";
const notices = ref<Notice[]>([]);

function formatDateTime(raw: string): string {
  return raw ? raw.replace("T", " ").slice(0, 19) : "";
}

const sectionTitles: Record<Layout["sections"][number]["type"], string> = {
  hero: "主视觉欢迎区",
  servers: "全部服务器列表",
  metrics: "当前服务器资源指标",
  announcements: "最新公告预览",
};

const sourceOptions: ReadonlyArray<SelectOption> = [
  {
    value: "live",
    label: "云端实时采集",
    description: "定时读取公开状态接口并记录历史趋势",
  },
  {
    value: "fixture",
    label: "本地模拟场景",
    description: "不请求云端，用于本地预览不同运行态界面表现",
  },
];

const scenarioOptions: ReadonlyArray<SelectOption> = [
  { value: "java", label: "Java服 在线（2/5 人）" },
  { value: "bedrock", label: "基岩服 在线（2/5 人）" },
  { value: "switching", label: "正在切换至基岩服" },
  { value: "stale", label: "采样超时过期（离线降级提示）" },
  { value: "error", label: "实例异常不可用" },
];

async function loadNotices() {
  try {
    notices.value = await api<Notice[]>("/api/notices");
  } catch {
    // 忽略瞬时通知读取失败
  }
}

async function dismissNotice(key: string) {
  try {
    await api("/api/notices", {
      method: "POST",
      body: { acknowledge: key },
    });
    notices.value = notices.value.filter((item) => item.key !== key);
  } catch (error: unknown) {
    emit("notify", {
      text: error instanceof Error ? error.message : String(error),
      kind: "error",
    });
  }
}

function reload() {
  void loadNotices();
  if (!world.data) return;
  layoutDraft.value = JSON.parse(
    JSON.stringify(world.data.layout.value),
  ) as Layout;
  layoutBaseline = JSON.stringify(layoutDraft.value);
  layoutRevision.value = world.data.layout.revision;

  settingsDraft.value = { ...world.data.settings.value };
  settingsBaseline = JSON.stringify(settingsDraft.value);
  settingsRevision.value = world.data.settings.revision;
}

const isLayoutDirty = computed(
  () => JSON.stringify(layoutDraft.value) !== layoutBaseline,
);
const isSettingsDirty = computed(
  () =>
    settingsDraft.value !== null &&
    JSON.stringify(settingsDraft.value) !== settingsBaseline,
);

function moveSection(index: number, delta: -1 | 1) {
  const next = index + delta;
  const list = layoutDraft.value.sections;
  if (next < 0 || next >= list.length) return;
  const [item] = list.splice(index, 1);
  list.splice(next, 0, item);
}

function revertLayout() {
  if (!layoutBaseline) return;
  layoutDraft.value = JSON.parse(layoutBaseline) as Layout;
}

function revertSettings() {
  if (!settingsBaseline) return;
  settingsDraft.value = JSON.parse(settingsBaseline) as Settings;
}

function onSourceChange(val: string) {
  if (!settingsDraft.value) return;
  if (val === "live" || val === "fixture") {
    settingsDraft.value.source = val;
  }
}

function onScenarioChange(val: string) {
  if (!settingsDraft.value) return;
  if (
    val === "java" ||
    val === "bedrock" ||
    val === "switching" ||
    val === "stale" ||
    val === "error"
  ) {
    settingsDraft.value.scenario = val;
  }
}

async function saveLayout() {
  try {
    await world.update("layout", layoutDraft.value, layoutRevision.value);
    reload();
    emit("notify", { text: "首页区块排列与显隐已保存", kind: "success" });
  } catch (error: unknown) {
    emit("notify", {
      text: error instanceof Error ? error.message : String(error),
      kind: "error",
    });
  }
}

async function saveRuntimeSettings() {
  if (!settingsDraft.value) return;
  try {
    await world.update("settings", settingsDraft.value, settingsRevision.value);
    reload();
    emit("notify", { text: "运行状态源与采样设置已保存", kind: "success" });
  } catch (error: unknown) {
    emit("notify", {
      text: error instanceof Error ? error.message : String(error),
      kind: "error",
    });
  }
}

watch(() => world.data, reload, { immediate: true });

onMounted(() => {
  void loadNotices();
});

defineExpose({ reload });
</script>

<template>
  <div role="tabpanel" class="field-stack">
    <!-- 1. 首页区块结构与排序 -->
    <section
      class="md3e-card md3e-card--elevation-low md3e-card--shape-lg admin-subcard"
    >
      <div>
        <h3 class="admin-subcard-title">首页区块显隐与排序</h3>
        <p class="admin-panel-desc">
          控制首页展示哪些区域及其先后顺序；隐藏某个区块后，顶栏会自动保留对应导航项。
        </p>
      </div>

      <div class="admin-section-list">
        <div
          v-for="(sec, index) in layoutDraft.sections"
          :key="sec.id"
          class="admin-section-row"
        >
          <div class="admin-section-info">
            <span class="md3e-badge md3e-badge--tone-neutral md3e-badge--mono">
              #{{ index + 1 }}
            </span>
            <strong>{{ sectionTitles[sec.type] || sec.type }}</strong>
            <code>{{ sec.id }}</code>
          </div>

          <div class="admin-section-controls">
            <label class="md3e-switch">
              <input
                v-model="sec.visible"
                type="checkbox"
                role="switch"
                class="md3e-switch-input"
              />
              <span>{{ sec.visible ? "显示" : "隐藏" }}</span>
            </label>
            <button
              type="button"
              class="md3e-btn md3e-btn--icon md3e-btn--sm"
              aria-label="上移区块"
              :disabled="index === 0"
              @click="moveSection(index, -1)"
            >
              <AppIcon :path="mdiArrowUp" :size="18" />
            </button>
            <button
              type="button"
              class="md3e-btn md3e-btn--icon md3e-btn--sm"
              aria-label="下移区块"
              :disabled="index === layoutDraft.sections.length - 1"
              @click="moveSection(index, 1)"
            >
              <AppIcon :path="mdiArrowDown" :size="18" />
            </button>
          </div>
        </div>
      </div>

      <div class="action-row">
        <button
          type="button"
          class="md3e-btn md3e-btn--filled"
          :disabled="!isLayoutDirty"
          @click="saveLayout"
        >
          保存首页区块结构
        </button>
        <button
          v-if="isLayoutDirty"
          type="button"
          class="md3e-btn md3e-btn--text"
          @click="revertLayout"
        >
          还原
        </button>
      </div>
    </section>

    <!-- 2. 状态数据源与轮询策略 -->
    <div
      v-for="item in notices"
      :key="item.id"
      role="alert"
      class="md3e-alert md3e-alert--warning"
    >
      <div class="md3e-alert-main">
        <span class="md3e-alert-icon">
          <AppIcon :path="mdiAlertOutline" :size="20" />
        </span>
        <div class="md3e-alert-body">
          {{ item.message }}（本轮连续记录 {{ item.count }} 次，最近一次：{{
            formatDateTime(item.lastAt)
          }}）
        </div>
      </div>
      <div class="md3e-alert-actions">
        <button
          type="button"
          class="md3e-btn md3e-btn--text md3e-btn--sm"
          @click="dismissNotice(item.key)"
        >
          已知晓
        </button>
      </div>
    </div>

    <section
      v-if="settingsDraft"
      class="md3e-card md3e-card--elevation-low md3e-card--shape-lg admin-subcard"
    >
      <div>
        <h3 class="admin-subcard-title">状态数据源与采样周期</h3>
        <p class="admin-panel-desc">
          日常正式运行保持「云端实时采集」；本地调试界面时可切到「本地模拟场景」验收各种运行状态。
        </p>
      </div>

      <div class="form-grid">
        <AppSelect
          :model-value="settingsDraft.source"
          label="状态数据来源"
          :options="sourceOptions"
          @update:model-value="onSourceChange"
        />
        <AppSelect
          v-if="settingsDraft.source === 'fixture'"
          :model-value="settingsDraft.scenario"
          label="模拟运行场景"
          :options="scenarioOptions"
          @update:model-value="onScenarioChange"
        />
        <label class="md3e-field">
          <span class="md3e-field-label">后台默认采样间隔（秒，5–120）</span>
          <input
            v-model.number="settingsDraft.pollSeconds"
            type="number"
            min="5"
            max="120"
            class="md3e-input"
          />
        </label>
        <label class="md3e-field">
          <span class="md3e-field-label">
            数据过期阈值（秒，至少为采样间隔的 2 倍）
          </span>
          <input
            v-model.number="settingsDraft.staleSeconds"
            type="number"
            min="10"
            max="600"
            class="md3e-input"
          />
        </label>
      </div>

      <label class="md3e-switch">
        <input
          v-model="settingsDraft.allowClientTiming"
          type="checkbox"
          role="switch"
          class="md3e-switch-input"
        />
        <span>允许访客在首页展开折叠面板临时修改当前标签页刷新频率</span>
      </label>

      <div class="action-row">
        <button
          type="button"
          class="md3e-btn md3e-btn--filled"
          :disabled="!isSettingsDirty"
          @click="saveRuntimeSettings"
        >
          保存数据源与采样设置
        </button>
        <button
          v-if="isSettingsDirty"
          type="button"
          class="md3e-btn md3e-btn--text"
          @click="revertSettings"
        >
          还原
        </button>
      </div>
    </section>
  </div>
</template>
