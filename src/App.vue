<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, watchEffect } from "vue";
import { useRoute } from "vue-router";
import { mdiAlertOutline } from "@mdi/js";
import { useWorkspace } from "./stores/workspace";
import AppIcon from "./components/AppIcon.vue";
import AppNavigation from "./components/AppNavigation.vue";

const world = useWorkspace();
const route = useRoute();
const icpNumber = computed(() => world.t("site.icp", "").trim());
const showTermsLink = computed(() => route.path !== "/terms");
const showAboutLink = computed(() => route.path !== "/about");
watchEffect(() => {
  if (world.data) document.title = world.t("site.title");
});
let lease: ReturnType<typeof world.acquire> | undefined;
onMounted(() => {
  lease = world.acquire();
});
onBeforeUnmount(() => lease?.release());
</script>
<template>
  <div class="app-shell">
    <AppNavigation />
    <main class="app-main">
      <div class="app-container page-main">
        <div
          v-if="world.error"
          role="alert"
          class="md3e-alert md3e-alert--error section-alert"
        >
          <div class="md3e-alert-main">
            <span class="md3e-alert-icon">
              <AppIcon :path="mdiAlertOutline" :size="20" />
            </span>
            <div class="md3e-alert-body">
              页面暂时无法读取最新数据，请稍后重试。
            </div>
          </div>
          <div class="md3e-alert-actions">
            <button
              type="button"
              class="md3e-btn md3e-btn--text md3e-btn--tone-error"
              @click="world.load"
            >
              重新读取
            </button>
          </div>
        </div>
        <RouterView />
        <div v-if="!world.data && !world.error" class="loading-state">
          <div class="md3e-spinner" role="status" aria-label="加载中" />
          <p>正在读取本地工作区。</p>
        </div>
      </div>
    </main>
    <footer class="app-footer">
      <div class="app-container app-footer-inner">
        <div class="app-footer-meta">
          <span>{{ world.t("site.copyright") }}</span>
          <span class="app-footer-disclaimer">
            本站非 Minecraft 官方产品，未获 Mojang 或 Microsoft 批准，亦不与其关联。
          </span>
        </div>
        <nav
          v-if="icpNumber || showTermsLink || showAboutLink"
          aria-label="站点说明与备案"
          class="app-footer-links"
        >
          <RouterLink
            v-if="showTermsLink"
            to="/terms"
            class="app-footer-link"
          >
            服务与隐私说明
          </RouterLink>
          <RouterLink
            v-if="showAboutLink"
            to="/about"
            class="app-footer-link"
          >
            关于我们
          </RouterLink>
          <a
            v-if="icpNumber"
            href="https://beian.miit.gov.cn/"
            target="_blank"
            rel="noopener noreferrer"
            class="app-footer-link"
          >
            {{ icpNumber }}
          </a>
        </nav>
      </div>
    </footer>
  </div>
</template>
