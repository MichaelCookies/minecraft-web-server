<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { mdiKeyVariant, mdiPlus } from "@mdi/js";
import type {
  AccountSummary,
  AuditActorRole,
  AuditEntry,
} from "../../../shared/admin";
import { api } from "../../lib/api";
import { useAuth } from "../../stores/auth";
import AppDialog from "../AppDialog.vue";
import AppIcon from "../AppIcon.vue";
import AppSelect, { type SelectOption } from "../AppSelect.vue";

const emit = defineEmits<{
  notify: [payload: { text: string; kind: "success" | "error" }];
}>();

const auth = useAuth();
const accounts = ref<AccountSummary[]>([]);
const auditEntries = ref<AuditEntry[]>([]);
const loading = ref(false);
const actorFilter = ref<string>("all");

const createUsername = ref("");
const createRole = ref<"user" | "admin">("user");
const createPassword = ref("");
const creating = ref(false);

const resetDialogOpen = ref(false);
const resetTarget = ref<AccountSummary | null>(null);
const resetPassword = ref("");
const resetting = ref(false);

const roleOptions: ReadonlyArray<SelectOption> = [
  {
    value: "user",
    label: "受邀用户",
    description: "可登录保存个人偏好，不可修改全站配置",
  },
  {
    value: "admin",
    label: "管理员",
    description: "拥有管理控制台完整配置与运维权限",
  },
];

const actionLabels: Record<string, string> = {
  login: "账号登录",
  logout: "账号退出登录",
  change_password: "修改账号密码",
  create_account: "创建受邀账号",
  update_account: "变更账号权限或状态",
  reset_account_password: "重置账号密码",
  update_site: "更新站点文字",
  update_posts: "更新公告列表",
  update_settings: "更新外观或状态源设置",
  update_layout: "更新首页区块布局",
  update_packs: "更新整合包与启动器目录",
  "article.create": "新建技术文章",
  "article.update": "编辑技术文章",
  "article.delete": "删除技术文章",
  create_article: "新建技术文章",
  update_article: "编辑技术文章",
  delete_article: "删除技术文章",
  runtime_source_error: "实时状态源采集异常",
  bedrock_versions_error: "基岩版本信息同步异常",
  acknowledge_notice: "确认系统告警通知",
  ops_job: "提交游戏服运维任务",
  ops_whitelist_add: "添加白名单玩家",
  ops_whitelist_remove: "移除白名单玩家",
  ops_backup_pin: "变更存档备份固化标签",
};

const opsTargetLabels: Record<string, string> = {
  java: "Java服",
  bedrock: "基岩服",
  off: "停机待命",
};

function isImmutableAdmin(acc: AccountSummary): boolean {
  return (
    acc.username.toLowerCase() === "admin" ||
    acc.id === auth.principal?.accountId
  );
}

function actorKey(entry: AuditEntry): string {
  if (!entry.accountId) return "system";
  return `acc:${entry.accountId}`;
}

function actorDisplayName(entry: AuditEntry): string {
  if (entry.actorRole === "system" || !entry.accountId) return "系统";
  return entry.username || "已注销账号";
}

function actorBadgeToneClass(role: AuditActorRole): string {
  if (role === "admin") return "md3e-badge--tone-primary";
  if (role === "user") return "md3e-badge--tone-secondary";
  return "md3e-badge--tone-neutral";
}

const distinctActorOptions = computed(() => {
  const map = new Map<
    string,
    { key: string; label: string; role: AuditActorRole; count: number }
  >();
  for (const entry of auditEntries.value) {
    const key = actorKey(entry);
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(key, {
        key,
        label: actorDisplayName(entry),
        role: entry.actorRole,
        count: 1,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    const order: Record<AuditActorRole, number> = {
      admin: 0,
      user: 1,
      system: 2,
    };
    if (order[a.role] !== order[b.role]) return order[a.role] - order[b.role];
    return a.label.localeCompare(b.label);
  });
});

const humanActorCount = computed(
  () =>
    distinctActorOptions.value.filter((item) => item.role !== "system").length,
);

const hasSystemEntries = computed(() =>
  distinctActorOptions.value.some((item) => item.role === "system"),
);

const filteredAuditEntries = computed(() => {
  if (actorFilter.value === "all") return auditEntries.value;
  if (actorFilter.value === "human") {
    return auditEntries.value.filter((item) => item.actorRole !== "system");
  }
  return auditEntries.value.filter(
    (item) => actorKey(item) === actorFilter.value,
  );
});

function isActorSwitch(index: number): boolean {
  if (index <= 0) return false;
  const prev = filteredAuditEntries.value[index - 1];
  const curr = filteredAuditEntries.value[index];
  if (!prev || !curr) return false;
  return actorKey(prev) !== actorKey(curr);
}

function formatAction(action: string): string {
  return actionLabels[action] || action;
}

function formatDateTime(raw: string): string {
  return raw ? raw.replace("T", " ").slice(0, 19) : "";
}

function formatOpsSummary(obj: Record<string, unknown>): string {
  const op = String(obj.operation || "");
  const target = typeof obj.target === "string" ? obj.target : "";
  if (op === "switch") {
    if (target === "off") return "停机待命";
    return `切换至${opsTargetLabels[target] || target}`;
  }
  if (op === "restart") return "重启当前服";
  if (op === "maintain") return "进入停机维护";
  if (op === "refresh-status") return "刷新状态采样";
  return op;
}

function summarizeDetails(entry: AuditEntry): string {
  const details = entry.details;
  if (!details || typeof details !== "object") return "";
  const obj = details as Record<string, unknown>;
  const parts: string[] = [];

  if (typeof obj.username === "string") {
    parts.push(`目标账号 ${obj.username}`);
  }
  if (typeof obj.role === "string") {
    parts.push(obj.role === "admin" ? "角色 管理员" : "角色 受邀用户");
  }
  if (typeof obj.disabled === "boolean") {
    parts.push(obj.disabled ? "已停用" : "已启用");
  }
  if (typeof obj.operation === "string") {
    parts.push(formatOpsSummary(obj));
  }
  if (typeof obj.player === "string") {
    parts.push(`玩家 ${obj.player}`);
  }
  if (typeof obj.filename === "string") {
    if (typeof obj.pinned === "boolean") {
      parts.push(
        `${obj.pinned ? "固化" : "解除固化"} ${obj.filename}${
          typeof obj.label === "string" && obj.label ? `（${obj.label}）` : ""
        }`,
      );
    } else {
      parts.push(`归档 ${obj.filename}`);
    }
  }
  if (typeof obj.title === "string" && obj.title.trim()) {
    parts.push(
      typeof obj.slug === "string" && obj.slug
        ? `《${obj.title}》（${obj.slug}）`
        : `《${obj.title}》`,
    );
  } else if (typeof obj.slug === "string" && obj.slug) {
    parts.push(`文章 ${obj.slug}`);
  }
  if (typeof obj.message === "string") {
    parts.push(obj.message);
  }
  return parts.join(" / ");
}

async function reload() {
  loading.value = true;
  try {
    const [accRes, auditRes] = await Promise.all([
      api<{ accounts: AccountSummary[] }>("/api/admin/accounts"),
      api<{ entries: AuditEntry[] }>("/api/admin/audit?limit=80"),
    ]);
    accounts.value = accRes.accounts;
    auditEntries.value = auditRes.entries;
    if (
      actorFilter.value !== "all" &&
      actorFilter.value !== "human" &&
      !distinctActorOptions.value.some((item) => item.key === actorFilter.value)
    ) {
      actorFilter.value = "all";
    }
  } catch (error: unknown) {
    emit("notify", {
      text: error instanceof Error ? error.message : String(error),
      kind: "error",
    });
  } finally {
    loading.value = false;
  }
}

function onCreateRoleChange(val: string) {
  if (val === "user" || val === "admin") createRole.value = val;
}

async function handleCreateAccount() {
  creating.value = true;
  try {
    await api("/api/admin/accounts", {
      method: "POST",
      body: {
        username: createUsername.value.trim(),
        role: createRole.value,
        initialPassword: createPassword.value,
      },
    });
    const createdName = createUsername.value.trim();
    createUsername.value = "";
    createPassword.value = "";
    createRole.value = "user";
    await reload();
    emit("notify", {
      text: `账号「${createdName}」已创建（首次登录将提示修改密码）`,
      kind: "success",
    });
  } catch (error: unknown) {
    emit("notify", {
      text: error instanceof Error ? error.message : String(error),
      kind: "error",
    });
  } finally {
    creating.value = false;
  }
}

async function toggleDisabled(account: AccountSummary) {
  try {
    await api(`/api/admin/accounts/${encodeURIComponent(account.id)}`, {
      method: "PATCH",
      body: { disabled: !account.disabled },
    });
    await reload();
    emit("notify", {
      text: `账号「${account.username}」已${account.disabled ? "启用" : "停用"}`,
      kind: "success",
    });
  } catch (error: unknown) {
    emit("notify", {
      text: error instanceof Error ? error.message : String(error),
      kind: "error",
    });
  }
}

async function toggleRole(account: AccountSummary) {
  const nextRole = account.role === "admin" ? "user" : "admin";
  try {
    await api(`/api/admin/accounts/${encodeURIComponent(account.id)}`, {
      method: "PATCH",
      body: { role: nextRole },
    });
    await reload();
    emit("notify", {
      text: `已将「${account.username}」调整为${nextRole === "admin" ? "管理员" : "受邀用户"}`,
      kind: "success",
    });
  } catch (error: unknown) {
    emit("notify", {
      text: error instanceof Error ? error.message : String(error),
      kind: "error",
    });
  }
}

function openResetDialog(account: AccountSummary) {
  resetTarget.value = account;
  resetPassword.value = "";
  resetDialogOpen.value = true;
}

async function confirmResetPassword() {
  if (!resetTarget.value) return;
  resetting.value = true;
  try {
    await api(
      `/api/admin/accounts/${encodeURIComponent(resetTarget.value.id)}/reset-password`,
      {
        method: "POST",
        body: { initialPassword: resetPassword.value },
      },
    );
    const targetName = resetTarget.value.username;
    resetDialogOpen.value = false;
    resetPassword.value = "";
    await reload();
    emit("notify", {
      text: `已重置「${targetName}」的密码，旧会话已全部下线`,
      kind: "success",
    });
  } catch (error: unknown) {
    emit("notify", {
      text: error instanceof Error ? error.message : String(error),
      kind: "error",
    });
  } finally {
    resetting.value = false;
  }
}

watch(
  () => auth.principal?.accountId,
  (nextId, prevId) => {
    if (nextId && nextId !== prevId && auth.isAdmin) {
      void reload();
    }
  },
);

onMounted(() => {
  void reload();
});

defineExpose({ reload });
</script>

<template>
  <div role="tabpanel" class="field-stack">
    <!-- 新建受邀账号 -->
    <section
      class="md3e-card md3e-card--elevation-low md3e-card--shape-lg admin-subcard"
    >
      <div>
        <h3 class="admin-subcard-title">创建受邀账号</h3>
        <p class="admin-panel-desc">
          站点不开放公开注册。新建账号交付给朋友后，对方首次登录会自动要求设置个人新密码。
        </p>
      </div>

      <form class="form-grid" @submit.prevent="handleCreateAccount">
        <label class="md3e-field">
          <span class="md3e-field-label">用户名（3–32 位字母数字或下划线）</span>
          <input
            v-model="createUsername"
            type="text"
            autocomplete="off"
            class="md3e-input"
            required
          />
        </label>
        <AppSelect
          :model-value="createRole"
          label="账号角色"
          :options="roleOptions"
          @update:model-value="onCreateRoleChange"
        />
        <label class="md3e-field">
          <span class="md3e-field-label">一次性初始密码（至少 12 个字符）</span>
          <input
            v-model="createPassword"
            type="password"
            autocomplete="new-password"
            minlength="12"
            class="md3e-input"
            required
          />
        </label>
        <div class="admin-form-submit-cell">
          <button
            type="submit"
            class="md3e-btn md3e-btn--filled"
            :disabled="
              creating ||
              createUsername.trim().length < 3 ||
              createPassword.length < 12
            "
          >
            <AppIcon :path="mdiPlus" :size="18" />
            创建账号
          </button>
        </div>
      </form>
    </section>

    <!-- 现有账号列表 -->
    <section
      class="md3e-card md3e-card--elevation-low md3e-card--shape-lg admin-subcard"
    >
      <h3 class="admin-subcard-title">已登记账号（{{ accounts.length }}）</h3>

      <div class="admin-section-list">
        <div
          v-for="acc in accounts"
          :key="acc.id"
          class="admin-section-row"
        >
          <div class="admin-section-info">
            <strong>{{ acc.username }}</strong>
            <span
              class="md3e-badge md3e-badge--shape-soft"
              :class="
                acc.role === 'admin'
                  ? 'md3e-badge--tone-primary'
                  : 'md3e-badge--tone-secondary'
              "
            >
              {{ acc.role === "admin" ? "管理员" : "受邀用户" }}
            </span>
            <span
              v-if="acc.disabled"
              class="md3e-badge md3e-badge--tone-error md3e-badge--shape-soft"
            >
              已停用
            </span>
            <span
              v-else-if="acc.mustChangePassword"
              class="md3e-badge md3e-badge--tone-tertiary md3e-badge--shape-soft"
            >
              待首次改密
            </span>
          </div>

          <div class="admin-section-controls">
            <button
              v-if="!isImmutableAdmin(acc)"
              type="button"
              class="md3e-btn md3e-btn--text md3e-btn--sm"
              @click="toggleRole(acc)"
            >
              {{ acc.role === "admin" ? "改为用户" : "设为管理员" }}
            </button>
            <button
              type="button"
              class="md3e-btn md3e-btn--text md3e-btn--tone-neutral md3e-btn--sm"
              @click="openResetDialog(acc)"
            >
              <AppIcon :path="mdiKeyVariant" :size="15" />
              重置密码
            </button>
            <button
              v-if="!isImmutableAdmin(acc)"
              type="button"
              class="md3e-btn md3e-btn--text md3e-btn--sm"
              :class="{ 'md3e-btn--tone-error': !acc.disabled }"
              @click="toggleDisabled(acc)"
            >
              {{ acc.disabled ? "启用" : "停用" }}
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- 审计日志 -->
    <section
      class="md3e-card md3e-card--elevation-low md3e-card--shape-lg admin-subcard"
    >
      <div class="admin-audit-toolbar">
        <h3 class="admin-subcard-title">最近操作与安全审计记录</h3>

        <div
          v-if="distinctActorOptions.length > 1"
          role="group"
          aria-label="按操作主体筛选"
          class="admin-audit-filters"
        >
          <button
            type="button"
            class="admin-audit-filter-btn"
            :class="{ 'is-selected': actorFilter === 'all' }"
            @click="actorFilter = 'all'"
          >
            全部
          </button>
          <button
            v-if="humanActorCount >= 2 && hasSystemEntries"
            type="button"
            class="admin-audit-filter-btn"
            :class="{ 'is-selected': actorFilter === 'human' }"
            @click="actorFilter = 'human'"
          >
            全部账号
          </button>
          <button
            v-for="actor in distinctActorOptions"
            :key="actor.key"
            type="button"
            class="admin-audit-filter-btn"
            :class="{ 'is-selected': actorFilter === actor.key }"
            @click="actorFilter = actor.key"
          >
            {{ actor.label }}
          </button>
        </div>
      </div>

      <div v-if="filteredAuditEntries.length > 0" class="admin-audit-timeline">
        <div
          v-for="(entry, index) in filteredAuditEntries"
          :key="entry.id"
          class="admin-audit-item"
          :class="{ 'is-actor-switch': isActorSwitch(index) }"
        >
          <div class="admin-audit-actor">
            <span
              class="md3e-badge md3e-badge--shape-soft admin-audit-actor-badge"
              :class="actorBadgeToneClass(entry.actorRole)"
              :title="actorDisplayName(entry)"
            >
              {{ actorDisplayName(entry) }}
            </span>
            <span
              v-if="
                humanActorCount > 1 &&
                entry.accountId &&
                entry.accountId === auth.principal?.accountId
              "
              class="admin-audit-self-tag"
            >
              当前
            </span>
          </div>

          <div class="admin-audit-content">
            <strong>{{ formatAction(entry.action) }}</strong>
            <span v-if="summarizeDetails(entry)" class="admin-audit-detail">
              {{ summarizeDetails(entry) }}
            </span>
          </div>

          <time class="admin-audit-time md3e-tabular">
            {{ formatDateTime(entry.createdAt) }}
          </time>
        </div>
      </div>
      <p v-else-if="!loading" class="empty-hint">暂无匹配的审计记录。</p>
    </section>

    <AppDialog
      v-model="resetDialogOpen"
      :title="`重置密码：${resetTarget?.username || ''}`"
      max-width="460px"
    >
      <div class="field-stack">
        <p>
          重置后该账号的所有已登录会话将立即失效，下次使用此临时密码登录时必须设置新密码。
        </p>
        <label class="md3e-field">
          <span class="md3e-field-label">新一次性初始密码（至少 12 个字符）</span>
          <input
            v-model="resetPassword"
            type="password"
            autocomplete="new-password"
            minlength="12"
            class="md3e-input"
          />
        </label>
      </div>
      <template #actions>
        <button
          type="button"
          class="md3e-btn md3e-btn--text"
          @click="resetDialogOpen = false"
        >
          取消
        </button>
        <button
          type="button"
          class="md3e-btn md3e-btn--filled"
          :disabled="resetting || resetPassword.length < 12"
          @click="confirmResetPassword"
        >
          确认重置
        </button>
      </template>
    </AppDialog>
  </div>
</template>
