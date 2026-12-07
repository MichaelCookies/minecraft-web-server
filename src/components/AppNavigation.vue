<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import { mdiPaletteOutline } from "@mdi/js";
import { useWorkspace } from "../stores/workspace";
import { useViewport } from "../stores/viewport";
import { useAuth } from "../stores/auth";
import { useTheme } from "../theme/plugin";
import MotionTransition from "../motion/MotionTransition.vue";
import AppIcon from "./AppIcon.vue";
import LoginDialog from "./LoginDialog.vue";
import BrandLogo from "./BrandLogo.vue";

const world = useWorkspace(),
  viewport = useViewport(),
  auth = useAuth(),
  theme = useTheme();
const route = useRoute();
const headerRef = ref<HTMLElement | null>(null);
const loginOpen = ref(false);
const openMenu = ref<"account" | "appearance" | null>(null);
const accountMenuRef = ref<HTMLElement | null>(null);
const appearanceMenuRef = ref<HTMLElement | null>(null);
let headerResizeObserver: ResizeObserver | null = null;

const navItems = [
  { label: "首页", to: "/" },
  { label: "公告", to: "/announcements" },
  { label: "文章", to: "/articles" },
];

/** 判断导航项是否命中当前路由，用于激活胶囊指示器。 */
function isNavActive(to: string) {
  return to === "/"
    ? route.path === "/"
    : route.path === to || route.path.startsWith(`${to}/`);
}

/**
 * 当正文中的主标题处于顶栏下方可视区域内（或首页首包尚未加载完成）时收起顶栏站点名；
 * 下滑将主标题遮入顶栏下方、进入子页面或隐藏欢迎区块时自动浮现。
 */
const brandTitleCollapsed = computed(
  () =>
    viewport.heroTitleInView ||
    (route.path === "/" && !world.data && !world.error),
);

/** 当正文中的公告区块处于可视区域内时，平滑收起顶栏中的「公告」胶囊。 */
function isPillCollapsed(to: string) {
  return to === "/announcements" && viewport.announcementsInView;
}

const appearanceOptions = [
  { value: "auto", title: "自动（跟随系统）" },
  { value: "light", title: "浅色" },
  { value: "dark", title: "深色" },
] as const;

function toggleMenu(target: "account" | "appearance") {
  openMenu.value = openMenu.value === target ? null : target;
}

function closeMenus() {
  openMenu.value = null;
}

function onDocumentPointerDown(event: PointerEvent) {
  if (!openMenu.value) return;
  const target = event.target as Node | null;
  const activeRoot =
    openMenu.value === "account" ? accountMenuRef.value : appearanceMenuRef.value;
  if (activeRoot && target && !activeRoot.contains(target)) {
    openMenu.value = null;
  }
}

function onDocumentKeyDown(event: KeyboardEvent) {
  if (event.key === "Escape" && openMenu.value) {
    openMenu.value = null;
  }
}

onMounted(() => {
  void auth.load().catch(() => undefined);
  document.addEventListener("pointerdown", onDocumentPointerDown);
  document.addEventListener("keydown", onDocumentKeyDown);
  if (headerRef.value) {
    viewport.setHeaderHeight(headerRef.value.getBoundingClientRect().height);
    if (typeof ResizeObserver !== "undefined") {
      headerResizeObserver = new ResizeObserver(() => {
        if (headerRef.value) {
          viewport.setHeaderHeight(
            headerRef.value.getBoundingClientRect().height,
          );
        }
      });
      headerResizeObserver.observe(headerRef.value);
    }
  }
});
onBeforeUnmount(() => {
  headerResizeObserver?.disconnect();
  headerResizeObserver = null;
  document.removeEventListener("pointerdown", onDocumentPointerDown);
  document.removeEventListener("keydown", onDocumentKeyDown);
});
</script>
<template>
  <header ref="headerRef" class="app-header">
    <div class="app-container app-header-inner">
      <RouterLink to="/" class="brand" :aria-label="world.t('site.title')">
        <BrandLogo />
        <span
          class="brand-title-slot"
          :class="{ 'is-collapsed': brandTitleCollapsed }"
          :aria-hidden="brandTitleCollapsed ? 'true' : undefined"
        >
          <span class="brand-title-clip">
            <span class="brand-title-text">{{ world.t("site.title") }}</span>
          </span>
        </span>
      </RouterLink>
      <nav aria-label="主导航" class="app-nav-pills">
        <span
          v-for="item in navItems"
          :key="item.to"
          class="app-nav-slot"
          :class="{ 'is-collapsed': isPillCollapsed(item.to) }"
        >
          <span class="app-nav-clip">
            <RouterLink
              :to="item.to"
              class="app-nav-pill"
              :class="{ 'is-active': isNavActive(item.to) }"
              :aria-current="isNavActive(item.to) ? 'page' : undefined"
              :aria-hidden="isPillCollapsed(item.to) ? 'true' : undefined"
              :tabindex="isPillCollapsed(item.to) ? -1 : undefined"
            >
              {{ item.label }}
            </RouterLink>
          </span>
        </span>
      </nav>
      <div aria-label="账户与外观工具" class="nav-links">
        <button
          v-if="!auth.loggedIn"
          type="button"
          class="md3e-btn md3e-btn--outlined md3e-btn--sm"
          @click="loginOpen = true"
        >
          登录
        </button>
        <RouterLink
          v-else-if="auth.principal?.mustChangePassword"
          to="/login"
          class="md3e-btn md3e-btn--outlined md3e-btn--sm"
        >
          设置密码
        </RouterLink>
        <div v-else ref="accountMenuRef" class="md3e-menu-anchor">
          <button
            type="button"
            class="md3e-btn md3e-btn--text md3e-btn--tone-neutral md3e-btn--sm"
            aria-haspopup="menu"
            :aria-expanded="openMenu === 'account'"
            @click="toggleMenu('account')"
          >
            你好，{{
              auth.principal?.username || (auth.isAdmin ? "管理员" : "用户")
            }}
          </button>
          <MotionTransition preset="menu">
            <div
              v-if="openMenu === 'account'"
              role="menu"
              class="md3e-menu"
            >
              <RouterLink
                v-if="auth.isAdmin"
                to="/admin"
                role="menuitem"
                class="md3e-menu-item"
                @click="closeMenus"
              >
                <span class="md3e-menu-item-title">管理控制台</span>
              </RouterLink>
              <button
                type="button"
                role="menuitem"
                class="md3e-menu-item"
                @click="
                  closeMenus();
                  auth.logout();
                "
              >
                <span class="md3e-menu-item-title">退出登录</span>
              </button>
            </div>
          </MotionTransition>
        </div>

        <div ref="appearanceMenuRef" class="md3e-menu-anchor">
          <button
            type="button"
            class="md3e-btn md3e-btn--icon"
            aria-label="外观"
            title="外观"
            aria-haspopup="menu"
            :aria-expanded="openMenu === 'appearance'"
            @click="toggleMenu('appearance')"
          >
            <AppIcon :path="mdiPaletteOutline" :size="20" />
          </button>
          <MotionTransition preset="menu">
            <div
              v-if="openMenu === 'appearance'"
              role="menu"
              class="md3e-menu md3e-menu--wide"
            >
              <div class="md3e-menu-header">主题包</div>
              <button
                v-for="pack in theme.packs"
                :key="pack.id"
                type="button"
                role="menuitemradio"
                :aria-checked="theme.activePackId.value === pack.id"
                class="md3e-menu-item"
                :class="{
                  'is-active': theme.activePackId.value === pack.id,
                }"
                @click="theme.setPack(pack.id)"
              >
                <span class="md3e-menu-item-title">{{ pack.name }}</span>
              </button>

              <hr class="md3e-divider" />
              <div class="md3e-menu-header">主题配色</div>
              <button
                v-for="pkg in theme.packThemes.value"
                :key="pkg.id"
                type="button"
                role="menuitemradio"
                :aria-checked="theme.activeThemeId.value === pkg.id"
                class="md3e-menu-item md3e-menu-item--row"
                :class="{
                  'is-active': theme.activeThemeId.value === pkg.id,
                }"
                @click="
                  theme.setTheme(pkg.id);
                  closeMenus();
                "
              >
                <span
                  class="theme-swatch-dot"
                  :class="{
                    'theme-swatch-dot--pixel':
                      pkg.craft.surfaceStyle === 'pixel',
                  }"
                  aria-hidden="true"
                  :style="{
                    backgroundColor:
                      pkg.preview[theme.resolvedVariant.value][0],
                  }"
                />
                <span class="md3e-menu-item-title">{{ pkg.name }}</span>
              </button>

              <hr class="md3e-divider" />
              <div class="md3e-menu-header">色彩模式</div>
              <button
                v-for="option in appearanceOptions"
                :key="option.value"
                type="button"
                role="menuitemradio"
                :aria-checked="theme.personalPreference.value === option.value"
                class="md3e-menu-item"
                :class="{
                  'is-active': theme.personalPreference.value === option.value,
                }"
                @click="
                  theme.setPreference(option.value);
                  closeMenus();
                "
              >
                <span class="md3e-menu-item-title">{{ option.title }}</span>
              </button>

              <hr class="md3e-divider" />
              <RouterLink
                to="/settings"
                role="menuitem"
                class="md3e-menu-item"
                @click="closeMenus"
              >
                <span class="md3e-menu-item-title">更多外观设置</span>
              </RouterLink>
              <template v-if="auth.isAdmin">
                <RouterLink
                  to="/admin?tab=appearance"
                  role="menuitem"
                  class="md3e-menu-item md3e-menu-item--accent"
                  @click="closeMenus"
                >
                  <span class="md3e-menu-item-title">网站默认外观</span>
                </RouterLink>
              </template>
            </div>
          </MotionTransition>
        </div>
      </div>
    </div>
  </header>
  <LoginDialog v-model="loginOpen" />
</template>
