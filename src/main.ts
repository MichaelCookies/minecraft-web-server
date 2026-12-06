import "./styles/app.css";
import { createMd3eTheme } from "./theme/plugin";
import { createApp } from "vue";
import { createPinia } from "pinia";
import { createRouter, createWebHistory } from "vue-router";
import App from "./App.vue";
import HomePage from "./pages/HomePage.vue";
import AnnouncementsPage from "./pages/AnnouncementsPage.vue";
import AdminPage from "./pages/AdminPage.vue";
import AppearancePage from "./pages/AppearancePage.vue";
import LoginPage from "./pages/LoginPage.vue";
import NotFoundPage from "./pages/NotFoundPage.vue";
import { useAuth } from "./stores/auth";

const md3eTheme = createMd3eTheme();
const pinia = createPinia();
const router = createRouter({
  history: createWebHistory(),
  scrollBehavior(to, _from, savedPosition) {
    if (savedPosition) return savedPosition;
    if (to.hash) return { el: to.hash };
    return { top: 0 };
  },
  routes: [
    { path: "/", component: HomePage },
    { path: "/servers", component: () => import("./pages/ServersPage.vue") },
    { path: "/announcements", component: AnnouncementsPage },
    { path: "/articles", component: () => import("./pages/ArticlesPage.vue") },
    {
      path: "/articles/:slug",
      component: () => import("./pages/ArticleDetailPage.vue"),
    },
    { path: "/terms", component: () => import("./pages/TermsPage.vue") },
    { path: "/about", component: () => import("./pages/AboutPage.vue") },
    { path: "/admin", component: AdminPage },
    { path: "/settings", component: AppearancePage },
    { path: "/login", component: LoginPage },
    { path: "/:pathMatch(.*)*", component: NotFoundPage },
  ],
});

/** 后台路由守卫：未登录、待改密或非管理员统一重定向到登录页。 */
router.beforeEach(async (to) => {
  if (!to.path.startsWith("/admin")) return true;
  const auth = useAuth(pinia);
  try {
    await auth.load();
  } catch {
    return { path: "/login", query: { redirect: to.fullPath } };
  }
  if (auth.principal?.mustChangePassword)
    return { path: "/login", query: { redirect: to.fullPath } };
  return auth.isAdmin
    ? true
    : { path: "/login", query: { redirect: to.fullPath } };
});

/** 全局会话失效守卫：清空当前主体，位于管理路由时自动跳转登录页。 */
window.addEventListener("auth-expired", () => {
  const auth = useAuth(pinia);
  auth.principal = null;
  if (router.currentRoute.value.path.startsWith("/admin")) {
    void router.push({
      path: "/login",
      query: { redirect: router.currentRoute.value.fullPath },
    });
  }
});

const app = createApp(App).use(pinia).use(md3eTheme).use(router);
app.config.errorHandler = (error: unknown, _instance, info) => {
  console.error(error);
  void info;
};
app.mount("#app");
