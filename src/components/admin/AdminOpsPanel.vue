<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import {
  mdiInformationOutline,
  mdiPin,
  mdiPinOffOutline,
  mdiPlus,
  mdiRefresh,
} from "@mdi/js";
import {
  PROTECTED_WHITELIST_ADMIN,
  isProtectedWhitelistPlayer,
  type BackupEntry,
  type OpsJob,
  type OpsOperation,
  type OpsOverview,
  type OpsTarget,
  type WhitelistEntry,
} from "../../../shared/admin";
import { api } from "../../lib/api";
import AppDialog from "../AppDialog.vue";
import AppIcon from "../AppIcon.vue";

const emit = defineEmits<{
  notify: [payload: { text: string; kind: "success" | "error" }];
}>();

const overview = ref<OpsOverview | null>(null);
const whitelist = ref<WhitelistEntry[]>([]);
const ownerPlayer = ref(PROTECTED_WHITELIST_ADMIN);
const backups = ref<BackupEntry[]>([]);
const keepLatest = ref(7);
const helperError = ref("");

const newPlayerName = ref("");
const addingPlayer = ref(false);
const submittingJob = ref(false);

const pinDialogOpen = ref(false);
const pinTarget = ref<BackupEntry | null>(null);
const pinLabel = ref("");
const pinning = ref(false);

const removeDialogOpen = ref(false);
const removeTargetName = ref("");
const removingPlayer = ref(false);

let pollTimer: ReturnType<typeof setTimeout> | null = null;

const stepLabels: Record<string, string> = {
  checking: "检查在线状态",
  stopping: "安全保存并停止当前服",
  backup: "归档世界存档",
  "backup-complete": "归档完成",
  starting: "拉起目标实例",
  ready: "协议探针就绪",
  recovery: "失败回滚恢复",
  completed: "已完成",
};

const targetLabels: Record<OpsTarget, string> = {
  java: "Java服",
  bedrock: "基岩服",
  off: "停机待命",
};

function formatStep(step: string | null): string {
  if (!step) return "空闲";
  return stepLabels[step] || step;
}

function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  const mb = bytes / (1024 * 1024);
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GiB` : `${mb.toFixed(1)} MiB`;
}

function formatDateTime(raw: string | null): string {
  return raw ? raw.replace("T", " ").slice(0, 19) : "—";
}

function formatJobTitle(job: OpsJob): string {
  if (job.operation === "switch") {
    return `切换至 ${job.target ? targetLabels[job.target] : "目标服"}`;
  }
  if (job.operation === "restart") return "重启当前游戏服";
  if (job.operation === "maintain") return "进入停机维护";
  return "立即刷新公开状态采样";
}

const isBusy = computed(
  () => overview.value?.phase === "switching" || submittingJob.value,
);

function schedulePollIfActive() {
  if (pollTimer) {
    clearTimeout(pollTimer);
    pollTimer = null;
  }
  const hasRunning =
    overview.value?.phase === "switching" ||
    overview.value?.jobs.some(
      (j) => j.state === "accepted" || j.state === "running",
    );
  if (hasRunning) {
    pollTimer = setTimeout(() => {
      void loadStatusOnly();
    }, 500);
  }
}

async function loadStatusOnly() {
  try {
    overview.value = await api<OpsOverview>("/api/admin/ops/status");
    schedulePollIfActive();
  } catch {
    // 忽略后台轮询瞬断
  }
}

async function reload() {
  helperError.value = "";
  try {
    overview.value = await api<OpsOverview>("/api/admin/ops/status");
    schedulePollIfActive();
  } catch (error: unknown) {
    emit("notify", {
      text: error instanceof Error ? error.message : String(error),
      kind: "error",
    });
    return;
  }

  try {
    const [wlRes, bkRes] = await Promise.all([
      api<{
        enabled: boolean;
        players: WhitelistEntry[];
        ownerPlayer?: string;
      }>("/api/admin/ops/whitelist"),
      api<{ backups: BackupEntry[]; keepLatest: number }>(
        "/api/admin/ops/backups",
      ),
    ]);
    whitelist.value = wlRes.players;
    if (wlRes.ownerPlayer) ownerPlayer.value = wlRes.ownerPlayer;
    backups.value = bkRes.backups;
    keepLatest.value = bkRes.keepLatest;
  } catch (error: unknown) {
    helperError.value = error instanceof Error ? error.message : String(error);
  }
}

async function runOperation(operation: OpsOperation, target?: OpsTarget) {
  submittingJob.value = true;
  try {
    const bodyPayload: Record<string, unknown> = { operation };
    if (target) bodyPayload.target = target;
    await api<{ job: OpsJob }>("/api/admin/ops/jobs", {
      method: "POST",
      body: bodyPayload,
    });
    await loadStatusOnly();
    emit("notify", { text: "运维指令已受理", kind: "success" });
  } catch (error: unknown) {
    emit("notify", {
      text: error instanceof Error ? error.message : String(error),
      kind: "error",
    });
  } finally {
    submittingJob.value = false;
  }
}

async function handleAddPlayer() {
  const clean = newPlayerName.value.trim();
  if (!clean) return;
  addingPlayer.value = true;
  try {
    const res = await api<{ players: WhitelistEntry[] }>(
      "/api/admin/ops/whitelist",
      {
        method: "POST",
        body: { name: clean },
      },
    );
    whitelist.value = res.players;
    newPlayerName.value = "";
    emit("notify", { text: `已将「${clean}」加入白名单`, kind: "success" });
  } catch (error: unknown) {
    emit("notify", {
      text: error instanceof Error ? error.message : String(error),
      kind: "error",
    });
  } finally {
    addingPlayer.value = false;
  }
}

function openRemovePlayerDialog(name: string) {
  if (isProtectedWhitelistPlayer(name, ownerPlayer.value)) return;
  removeTargetName.value = name;
  removeDialogOpen.value = true;
}

async function confirmRemovePlayer() {
  const name = removeTargetName.value;
  if (!name) return;
  removingPlayer.value = true;
  try {
    const res = await api<{ players: WhitelistEntry[] }>(
      `/api/admin/ops/whitelist/${encodeURIComponent(name)}`,
      { method: "DELETE" },
    );
    whitelist.value = res.players;
    removeDialogOpen.value = false;
    removeTargetName.value = "";
    emit("notify", { text: `已将「${name}」移出白名单`, kind: "success" });
  } catch (error: unknown) {
    emit("notify", {
      text: error instanceof Error ? error.message : String(error),
      kind: "error",
    });
  } finally {
    removingPlayer.value = false;
  }
}

function openPinDialog(backup: BackupEntry) {
  pinTarget.value = backup;
  pinLabel.value = backup.label || "重要存档节点";
  pinDialogOpen.value = true;
}

async function confirmPin() {
  if (!pinTarget.value) return;
  pinning.value = true;
  try {
    const res = await api<{ backup: BackupEntry }>(
      "/api/admin/ops/backups/pin",
      {
        method: "POST",
        body: {
          filename: pinTarget.value.filename,
          pinned: true,
          label: pinLabel.value.trim(),
        },
      },
    );
    backups.value = backups.value.map((b) =>
      b.filename === res.backup.filename ? res.backup : b,
    );
    pinDialogOpen.value = false;
    emit("notify", { text: "存档版本已固化保护", kind: "success" });
  } catch (error: unknown) {
    emit("notify", {
      text: error instanceof Error ? error.message : String(error),
      kind: "error",
    });
  } finally {
    pinning.value = false;
  }
}

async function handleUnpin(backup: BackupEntry) {
  try {
    const res = await api<{ backup: BackupEntry }>(
      "/api/admin/ops/backups/pin",
      {
        method: "POST",
        body: {
          filename: backup.filename,
          pinned: false,
          label: "",
        },
      },
    );
    backups.value = backups.value.map((b) =>
      b.filename === res.backup.filename ? res.backup : b,
    );
    emit("notify", { text: "已解除该备份的固化标签", kind: "success" });
  } catch (error: unknown) {
    emit("notify", {
      text: error instanceof Error ? error.message : String(error),
      kind: "error",
    });
  }
}

onMounted(() => {
  void reload();
});

onBeforeUnmount(() => {
  if (pollTimer) clearTimeout(pollTimer);
});

defineExpose({ reload });
</script>

<template>
  <div role="tabpanel" class="field-stack">
    <!-- 安全模式提示条 -->
    <div
      v-if="overview?.provider === 'mock'"
      role="status"
      class="md3e-alert md3e-alert--info"
    >
      <div class="md3e-alert-main">
        <span class="md3e-alert-icon">
          <AppIcon :path="mdiInformationOutline" :size="20" />
        </span>
        <div class="md3e-alert-body">
          当前处于<strong>本地内存模拟沙盒</strong>：所有切服、白名单与备份固化操作均在进程内存中演练，不持有云端密钥，也不会影响线上运行中的游戏服。
        </div>
      </div>
    </div>

    <!-- 1. 互斥实例切换与生命周期 -->
    <section
      v-if="overview"
      class="md3e-card md3e-card--elevation-low md3e-card--shape-lg admin-subcard"
    >
      <div class="card-heading">
        <div>
          <h3 class="admin-subcard-title">游戏服切换与生命周期</h3>
          <p class="admin-panel-desc">
            同一时刻仅开启一个游戏实例，切换前自动归档保存当前进度。
          </p>
        </div>
        <div class="hero-badges">
          <span class="md3e-badge md3e-badge--tone-primary">
            当前目标：{{ targetLabels[overview.selected] }}
          </span>
          <span
            v-if="overview.phase === 'switching'"
            class="md3e-badge md3e-badge--tone-tertiary"
          >
            阶段：{{ formatStep(overview.step) }}
          </span>
        </div>
      </div>

      <div class="admin-ops-actions">
        <button
          v-if="overview.selected === 'java'"
          type="button"
          class="md3e-btn md3e-btn--filled"
          :disabled="isBusy"
          @click="runOperation('switch', 'bedrock')"
        >
          切换至基岩服
        </button>
        <button
          v-else-if="overview.selected === 'bedrock'"
          type="button"
          class="md3e-btn md3e-btn--filled"
          :disabled="isBusy"
          @click="runOperation('switch', 'java')"
        >
          切换至 Java服
        </button>
        <template v-else>
          <button
            type="button"
            class="md3e-btn md3e-btn--filled"
            :disabled="isBusy"
            @click="runOperation('switch', 'java')"
          >
            启动 Java服
          </button>
          <button
            type="button"
            class="md3e-btn md3e-btn--tonal"
            :disabled="isBusy"
            @click="runOperation('switch', 'bedrock')"
          >
            启动基岩服
          </button>
        </template>

        <template v-if="overview.selected !== 'off'">
          <button
            type="button"
            class="md3e-btn md3e-btn--text md3e-btn--tone-neutral"
            :disabled="isBusy"
            @click="runOperation('restart')"
          >
            重启当前服
          </button>
          <button
            type="button"
            class="md3e-btn md3e-btn--text md3e-btn--tone-neutral"
            :disabled="isBusy"
            @click="runOperation('switch', 'off')"
          >
            停机待命
          </button>
        </template>

        <button
          type="button"
          class="md3e-btn md3e-btn--text"
          @click="runOperation('refresh-status')"
        >
          <AppIcon :path="mdiRefresh" :size="18" />
          刷新采样
        </button>
      </div>

      <div v-if="overview.jobs.length > 0" class="admin-audit-list">
        <div
          v-for="job in overview.jobs.slice(0, 6)"
          :key="job.id"
          class="admin-audit-row"
        >
          <div class="admin-audit-main">
            <strong>{{ formatJobTitle(job) }}</strong>
            <span class="admin-audit-detail">
              状态：{{ job.state }} / 阶段：{{ formatStep(job.step) }}
            </span>
          </div>
          <div class="admin-audit-meta md3e-tabular">
            <code>{{ job.id }}</code>
            <span>{{ formatDateTime(job.updatedAt) }}</span>
          </div>
        </div>
      </div>
    </section>

    <p v-if="helperError" class="empty-hint">{{ helperError }}</p>

    <!-- 2. Java服白名单管理 -->
    <section
      v-if="!helperError"
      class="md3e-card md3e-card--elevation-low md3e-card--shape-lg admin-subcard"
    >
      <div>
        <h3 class="admin-subcard-title">
          Java服账号白名单（{{ whitelist.length }} 人）
        </h3>
        <p class="admin-panel-desc">
          仅登记在白名单内的游戏名允许连接 Java服，配合游戏内 EasyAuth 口令防止盗号冒名。
        </p>
      </div>

      <form class="admin-inline-form" @submit.prevent="handleAddPlayer">
        <input
          v-model="newPlayerName"
          type="text"
          class="md3e-input"
          placeholder="输入朋友的 Minecraft 游戏 ID（3–16 位字母数字下划线）"
        />
        <button
          type="submit"
          class="md3e-btn md3e-btn--tonal"
          :disabled="addingPlayer || newPlayerName.trim().length < 3"
        >
          <AppIcon :path="mdiPlus" :size="18" />
          添加白名单
        </button>
      </form>

      <div class="admin-chip-grid">
        <div
          v-for="player in whitelist"
          :key="player.name"
          class="admin-whitelist-item"
        >
          <code class="md3e-tabular">{{ player.name }}</code>
          <span
            v-if="isProtectedWhitelistPlayer(player.name, ownerPlayer)"
            class="md3e-badge md3e-badge--tone-primary md3e-badge--shape-soft"
          >
            管理员
          </span>
          <button
            v-else
            type="button"
            class="md3e-btn md3e-btn--text md3e-btn--tone-error md3e-btn--sm"
            @click="openRemovePlayerDialog(player.name)"
          >
            移除
          </button>
        </div>
      </div>
    </section>

    <!-- 3. 存档备份与标签固化治理 -->
    <section
      v-if="!helperError"
      class="md3e-card md3e-card--elevation-low md3e-card--shape-lg admin-subcard"
    >
      <div>
        <h3 class="admin-subcard-title">世界存档备份与标签固化</h3>
        <p class="admin-panel-desc">
          每日自动保留最近 {{ keepLatest }} 份滚动备份；打上标签固化的节点不受自动清理影响。
        </p>
      </div>

      <div class="admin-section-list">
        <div
          v-for="bk in backups"
          :key="bk.filename"
          class="admin-section-row"
        >
          <div class="admin-section-info">
            <code>{{ bk.filename }}</code>
            <span class="md3e-badge md3e-badge--tone-neutral md3e-badge--mono">
              {{ formatSize(bk.sizeBytes) }}
            </span>
            <span
              v-if="bk.pinned"
              class="md3e-badge md3e-badge--tone-primary md3e-badge--shape-soft"
            >
              已固化：{{ bk.label }}
            </span>
          </div>

          <div class="admin-section-controls">
            <span class="admin-backup-time md3e-tabular">
              {{ formatDateTime(bk.createdAt) }}
            </span>
            <button
              v-if="bk.pinned"
              type="button"
              class="md3e-btn md3e-btn--text md3e-btn--sm"
              @click="handleUnpin(bk)"
            >
              <AppIcon :path="mdiPinOffOutline" :size="16" />
              解除固化
            </button>
            <button
              v-else
              type="button"
              class="md3e-btn md3e-btn--outlined md3e-btn--sm"
              @click="openPinDialog(bk)"
            >
              <AppIcon :path="mdiPin" :size="16" />
              固化版本
            </button>
          </div>
        </div>
      </div>
    </section>

    <AppDialog
      v-model="pinDialogOpen"
      title="固化存档基线版本"
      max-width="460px"
    >
      <div class="field-stack">
        <p>
          固化后的归档包（<code>{{ pinTarget?.filename }}</code>）将永久保留，不会被每日滚动清理任务删除。
        </p>
        <label class="md3e-field">
          <span class="md3e-field-label">版本备注标签</span>
          <input
            v-model="pinLabel"
            type="text"
            maxlength="80"
            class="md3e-input"
            placeholder="例如 铁路一期竣工节点"
          />
        </label>
      </div>
      <template #actions>
        <button
          type="button"
          class="md3e-btn md3e-btn--text"
          @click="pinDialogOpen = false"
        >
          取消
        </button>
        <button
          type="button"
          class="md3e-btn md3e-btn--filled"
          :disabled="pinning || !pinLabel.trim()"
          @click="confirmPin"
        >
          确认固化
        </button>
      </template>
    </AppDialog>

    <AppDialog
      v-model="removeDialogOpen"
      title="移出白名单"
      max-width="440px"
    >
      <p>
        确认将「<code>{{ removeTargetName }}</code>」从 Java服白名单中移出吗？移出后该账号将无法连接 Java服，后续可随时重新添加。
      </p>
      <template #actions>
        <button
          type="button"
          class="md3e-btn md3e-btn--text"
          @click="removeDialogOpen = false"
        >
          取消
        </button>
        <button
          type="button"
          class="md3e-btn md3e-btn--filled"
          :disabled="removingPlayer"
          @click="confirmRemovePlayer"
        >
          确认移出
        </button>
      </template>
    </AppDialog>
  </div>
</template>
