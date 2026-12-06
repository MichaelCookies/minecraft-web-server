<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { MISSING_TEXT_FALLBACK } from "../../shared/defaults";
import { useWorkspace } from "../stores/workspace";

type TermsTabId = "trademark" | "conduct" | "privacy" | "licenses";

interface OpenSourceCredit {
  name: string;
  purpose: string;
  license: string;
  url: string;
}

const tabs: ReadonlyArray<{ id: TermsTabId; label: string }> = [
  { id: "trademark", label: "商标与非官方声明" },
  { id: "conduct", label: "联机游玩约定" },
  { id: "privacy", label: "数据与隐私说明" },
  { id: "licenses", label: "开源代码许可" },
];

const openSourceCredits: ReadonlyArray<OpenSourceCredit> = [
  {
    name: "Vue 3 / Vue Router / Pinia",
    purpose: "前端响应式视图、客户端路由与状态管理",
    license: "MIT",
    url: "https://vuejs.org/",
  },
  {
    name: "@material/material-color-utilities",
    purpose: "MD3 HCT 感知色彩空间与动态调色板计算",
    license: "Apache-2.0",
    url: "https://github.com/material-foundation/material-color-utilities",
  },
  {
    name: "@mdi/js",
    purpose: "Material Design 矢量图标路径库",
    license: "Apache-2.0",
    url: "https://github.com/Templarian/MaterialDesign-JS",
  },
  {
    name: "marked",
    purpose: "技术文章 Markdown 语法解析",
    license: "MIT",
    url: "https://marked.js.org/",
  },
  {
    name: "highlight.js",
    purpose: "代码块服务端语法高亮",
    license: "BSD-3-Clause",
    url: "https://highlightjs.org/",
  },
  {
    name: "sanitize-html",
    purpose: "富文本 HTML 安全净化与 XSS 过滤",
    license: "MIT",
    url: "https://github.com/apostrophecms/sanitize-html",
  },
  {
    name: "zod",
    purpose: "前后端共享数据结构与运行时契约校验",
    license: "MIT",
    url: "https://zod.dev/",
  },
  {
    name: "mysql2",
    purpose: "Node.js MySQL 协议连接池驱动",
    license: "MIT",
    url: "https://github.com/sidorares/node-mysql2",
  },
  {
    name: "Vite / esbuild / TypeScript",
    purpose: "前端工程化构建、服务端打包与静态类型检查",
    license: "MIT / Apache-2.0",
    url: "https://vite.dev/",
  },
];

function resolveTab(raw: unknown): TermsTabId {
  if (raw === "conduct" || raw === "privacy" || raw === "licenses") return raw;
  return "trademark";
}

const world = useWorkspace();
const route = useRoute();
const router = useRouter();
const activeTab = ref<TermsTabId>(resolveTab(route.query.tab));

watch(
  () => route.query.tab,
  (next) => {
    activeTab.value = resolveTab(next);
  },
);

function selectTab(id: TermsTabId) {
  activeTab.value = id;
  void router.replace({
    path: "/terms",
    query: id === "trademark" ? {} : { tab: id },
  });
}

function onTabKeyDown(event: KeyboardEvent, index: number) {
  if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
  event.preventDefault();
  const delta = event.key === "ArrowRight" ? 1 : -1;
  const nextIndex = (index + delta + tabs.length) % tabs.length;
  selectTab(tabs[nextIndex].id);
}

const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;

const updatedAt = computed(() => {
  const val = world.t("terms.updatedAt", "").trim();
  return val || MISSING_TEXT_FALLBACK;
});

const effectiveAt = computed(() => {
  const val = world.t("terms.effectiveAt", "").trim();
  return val || MISSING_TEXT_FALLBACK;
});
</script>

<template>
  <article class="article-reader terms-reader">
    <header class="article-reader-header terms-header">
      <h1 class="article-reader-title md3e-emphasis-display">
        服务与隐私说明
      </h1>
      <div class="article-reader-meta terms-meta">
        <span>适用范围：{{ world.t("site.title") }}网页端与联机游戏服</span>
        <time
          class="md3e-tabular"
          :datetime="isoDatePattern.test(updatedAt) ? updatedAt : undefined"
        >
          更新日期：{{ updatedAt }}
        </time>
        <time
          class="md3e-tabular"
          :datetime="isoDatePattern.test(effectiveAt) ? effectiveAt : undefined"
        >
          生效日期：{{ effectiveAt }}
        </time>
      </div>
    </header>

    <div role="tablist" aria-label="说明章节" class="md3e-tabs">
      <button
        v-for="(item, index) in tabs"
        :key="item.id"
        :id="`terms-tab-${item.id}`"
        type="button"
        role="tab"
        :aria-selected="activeTab === item.id"
        :aria-controls="`terms-panel-${item.id}`"
        :tabindex="activeTab === item.id ? 0 : -1"
        class="md3e-tab"
        :class="{ 'is-selected': activeTab === item.id }"
        @click="selectTab(item.id)"
        @keydown="onTabKeyDown($event, index)"
      >
        {{ item.label }}
      </button>
    </div>

    <div
      :id="`terms-panel-${activeTab}`"
      role="tabpanel"
      :aria-labelledby="`terms-tab-${activeTab}`"
      class="md3e-card md3e-card--elevation-base md3e-card--shape-xl terms-panel"
    >
      <div v-if="activeTab === 'trademark'" class="article-prose">
        <h3>商标归属与站点性质</h3>
        <p>
          本站非 Minecraft 官方产品，未获 Mojang 或 Microsoft 批准，亦不与其关联（Not an
          official Minecraft product. Not approved by or associated with Mojang
          or Microsoft）。
        </p>
        <p>
          Minecraft 名称、商业标识及相关游戏资源归 Mojang Synergies AB 与 Microsoft
          Corporation 所有。本站为个人非商业联机站点，用于展示服务器运行状态、联机说明与建造记录，不分发游戏客户端本体，也不包含任何付费充值或商业售卖服务。
        </p>
      </div>

      <div v-else-if="activeTab === 'conduct'" class="article-prose">
        <h3>准入机制与联机秩序</h3>
        <ul>
          <li>
            <strong>准入方式</strong>：Java服与基岩服面向受邀玩家开放，Java服启用账号白名单与游戏内独立口令登录校验。
          </li>
          <li>
            <strong>游玩秩序</strong>：请共同维护公共建筑、铁路线路与机械设施，禁止恶意破坏存档、使用作弊客户端或向服务器发起异常请求。违反约定的账号将被移出白名单。
          </li>
        </ul>
      </div>

      <div v-else-if="activeTab === 'privacy'" class="article-prose">
        <h3>网页存储与运行日志</h3>
        <ul>
          <li>
            <strong>本地外观偏好</strong>：访客浏览公开页面无需注册。你在页面中切换的色彩模式与主题风格仅保存在当前浏览器的
            <code>localStorage</code> 中。
          </li>
          <li>
            <strong>会话 Cookie</strong>：本站仅在登录管理后台时写入维持登录状态所必需的
            <code>HttpOnly</code> 会话 Cookie，未接入任何第三方广告或跨站追踪脚本。
          </li>
          <li>
            <strong>服务器运行日志</strong>：游戏服与管理端记录角色进出、登录失败次数及必要的审计日志，用于故障排查、存档维护与防爆破保护，相关记录仅保存在服务器内，不向第三方共享。
          </li>
        </ul>
      </div>

      <div v-else class="article-prose">
        <h3>站点源码许可</h3>
        <p>
          本站程序源码（<a
            href="https://github.com/MichaelCookies/minecraft-web-server"
            target="_blank"
            rel="noopener noreferrer"
          >MichaelCookies/minecraft-web-server</a>）基于
          <strong>MIT License</strong>（© 2026 Michael
          Cookies）开放许可，完整许可文本见仓库根目录
          <code>LICENSE</code>
          文件。站内发布的原创文章、建造截图及世界存档除另有注明外，著作权归对应创作者所有。
        </p>

        <h3>第三方开源软件致谢</h3>
        <p>本站的构建与运行使用了以下开源项目，特此致谢并遵循其各自的开源许可证条款：</p>

        <div class="terms-table-wrap">
          <table class="terms-license-table">
            <thead>
              <tr>
                <th>开源项目</th>
                <th>在本站中的用途</th>
                <th>许可证</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="pkg in openSourceCredits" :key="pkg.name">
                <td>
                  <a
                    :href="pkg.url"
                    target="_blank"
                    rel="noopener noreferrer"
                  >{{ pkg.name }}</a>
                </td>
                <td>{{ pkg.purpose }}</td>
                <td>
                  <span
                    class="md3e-badge md3e-badge--tone-neutral md3e-badge--shape-soft md3e-badge--mono"
                  >
                    {{ pkg.license }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </article>
</template>
