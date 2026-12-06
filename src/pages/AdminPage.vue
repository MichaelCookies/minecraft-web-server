<script setup lang="ts">
import { ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { mdiClose, mdiRefresh } from "@mdi/js";
import AdminGate from "../components/AdminGate.vue";
import AppIcon from "../components/AppIcon.vue";
import AdminAccountsPanel from "../components/admin/AdminAccountsPanel.vue";
import AdminAppearancePanel from "../components/admin/AdminAppearancePanel.vue";
import AdminArticlesPanel from "../components/admin/AdminArticlesPanel.vue";
import AdminContentPanel from "../components/admin/AdminContentPanel.vue";
import AdminOpsPanel from "../components/admin/AdminOpsPanel.vue";
import AdminPacksPanel from "../components/admin/AdminPacksPanel.vue";
import AdminPostsPanel from "../components/admin/AdminPostsPanel.vue";
import AdminSystemPanel from "../components/admin/AdminSystemPanel.vue";
import { useWorkspace } from "../stores/workspace";

type AdminTab =
  | "content"
  | "posts"
  | "articles"
  | "packs"
  | "appearance"
  | "system"
  | "accounts"
  | "ops";

type PanelExpose = { reload: () => void | Promise<void> };

function resolveTab(raw: unknown): AdminTab {
  const value = String(raw || "content");
  if (value === "posts") return "posts";
  if (value === "articles") return "articles";
  if (value === "packs") return "packs";
  if (value === "theme" || value === "appearance") return "appearance";
  if (value === "settings" || value === "layout" || value === "system")
    return "system";
  if (value === "accounts" || value === "audit") return "accounts";
  if (value === "ops") return "ops";
  return "content";
}

const tabs: ReadonlyArray<{ id: AdminTab; label: string }> = [
  { id: "content", label: "页面文字" },
  { id: "posts", label: "公告" },
  { id: "articles", label: "文章" },
  { id: "packs", label: "整合包下载" },
  { id: "appearance", label: "外观" },
  { id: "system", label: "布局与状态源" },
  { id: "accounts", label: "账号与审计" },
  { id: "ops", label: "游戏服运维" },
];

const world = useWorkspace();
const route = useRoute();
const router = useRouter();
const tab = ref<AdminTab>(resolveTab(route.query.tab));

watch(
  () => route.query.tab,
  (next) => {
    if (next !== undefined) tab.value = resolveTab(next);
  },
);

function selectTab(next: AdminTab) {
  tab.value = next;
  void router.replace({
    path: "/admin",
    query: next === "content" ? {} : { tab: next },
  });
}

const notice = ref<{
  tab: AdminTab;
  text: string;
  kind: "success" | "error";
} | null>(null);

const activePanelRef = ref<PanelExpose | null>(null);

function showNotice(
  sourceTab: AdminTab,
  payload: { text: string; kind: "success" | "error" },
) {
  notice.value = { tab: sourceTab, ...payload };
}

async function reloadActiveTab() {
  if (
    tab.value === "content" ||
    tab.value === "posts" ||
    tab.value === "packs" ||
    tab.value === "appearance" ||
    tab.value === "system"
  ) {
    await world.load();
  }
  await activePanelRef.value?.reload();
}
</script>

<template>
  <div data-md3e-scheme="standard">
    <AdminGate>
      <div>
        <div class="section-title">
          <div>
            <h1>后台管理</h1>
            <p>
              管理网站文字、公告、技术文章、整合包分发、首页结构、受邀账号与游戏服运维。
            </p>
          </div>
          <button
            type="button"
            class="md3e-btn md3e-btn--outlined"
            @click="reloadActiveTab"
          >
            <AppIcon :path="mdiRefresh" :size="18" />
            重新加载
          </button>
        </div>

        <div role="tablist" aria-label="后台管理" class="md3e-tabs">
          <button
            v-for="item in tabs"
            :key="item.id"
            type="button"
            role="tab"
            :aria-selected="tab === item.id"
            class="md3e-tab"
            :class="{ 'is-selected': tab === item.id }"
            @click="selectTab(item.id)"
          >
            {{ item.label }}
          </button>
        </div>

        <div
          v-if="notice && notice.tab === tab"
          role="alert"
          class="md3e-alert section-alert"
          :class="
            notice.kind === 'success'
              ? 'md3e-alert--success'
              : 'md3e-alert--error'
          "
        >
          <div class="md3e-alert-main">
            <div class="md3e-alert-body">{{ notice.text }}</div>
          </div>
          <div class="md3e-alert-actions">
            <button
              type="button"
              class="md3e-btn md3e-btn--icon md3e-btn--sm"
              aria-label="关闭提示"
              @click="notice = null"
            >
              <AppIcon :path="mdiClose" :size="18" />
            </button>
          </div>
        </div>

        <div
          class="md3e-card md3e-card--elevation-base md3e-card--shape-xl workbench-body"
        >
          <AdminContentPanel
            v-if="tab === 'content'"
            ref="activePanelRef"
            @notify="showNotice('content', $event)"
          />
          <AdminPostsPanel
            v-else-if="tab === 'posts'"
            ref="activePanelRef"
            @notify="showNotice('posts', $event)"
          />
          <AdminArticlesPanel
            v-else-if="tab === 'articles'"
            ref="activePanelRef"
            @notify="showNotice('articles', $event)"
          />
          <AdminPacksPanel
            v-else-if="tab === 'packs'"
            ref="activePanelRef"
            @notify="showNotice('packs', $event)"
          />
          <AdminAppearancePanel
            v-else-if="tab === 'appearance'"
            ref="activePanelRef"
            @notify="showNotice('appearance', $event)"
          />
          <AdminSystemPanel
            v-else-if="tab === 'system'"
            ref="activePanelRef"
            @notify="showNotice('system', $event)"
          />
          <AdminAccountsPanel
            v-else-if="tab === 'accounts'"
            ref="activePanelRef"
            @notify="showNotice('accounts', $event)"
          />
          <AdminOpsPanel
            v-else-if="tab === 'ops'"
            ref="activePanelRef"
            @notify="showNotice('ops', $event)"
          />
        </div>
      </div>
    </AdminGate>
  </div>
</template>
