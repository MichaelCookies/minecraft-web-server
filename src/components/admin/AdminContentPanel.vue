<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { mdiClose } from "@mdi/js";
import { defaultContent } from "../../../shared/defaults";
import AppIcon from "../AppIcon.vue";
import { useWorkspace } from "../../stores/workspace";

const emit = defineEmits<{
  notify: [payload: { text: string; kind: "success" | "error" }];
}>();

const world = useWorkspace();
const search = ref("");
const strings = ref<Record<string, string>>({});
const contentRevision = ref("");
let stringsBaseline: Record<string, string> = {};

/** 文案键的中文编辑标签，未登记时回退显示键名本身。 */
const labels: Record<string, string> = {
  "site.title": "站点标题",
  "site.welcome": "欢迎语",
  "site.intro": "首页介绍",
  "site.copyright": "页脚版权署名",
  "site.brandLogoUrl": "自定义品牌图片地址（可选，如 /api/media/...）",
  "site.brandGlyph": "自定义单色矢量徽章路径（格式 宽 高|SVG path，可选）",
  "site.about": "关于我们正文",
  "site.icp": "ICP 备案号（留空不显示）",
  "terms.updatedAt": "说明页更新日期",
  "terms.effectiveAt": "说明页生效日期",
  "servers.heading": "列表标题",
  "servers.description": "列表说明",
  "server.java.name": "服务器名称",
  "server.java.description": "服务器简介",
  "server.java.address": "服务器地址",
  "server.java.guide": "进服指南",
  "server.bedrock.name": "服务器名称",
  "server.bedrock.description": "服务器简介",
  "server.bedrock.address": "服务器地址",
  "server.bedrock.guide": "进服指南",
  "metrics.heading": "状态区块标题",
  "posts.heading": "公告区块标题",
};

/** 按页面区域分组的文案键。 */
const contentGroups: { title: string; keys: string[] }[] = [
  {
    title: "站点信息",
    keys: [
      "site.title",
      "site.welcome",
      "site.intro",
      "site.copyright",
      "site.brandLogoUrl",
      "site.brandGlyph",
      "site.about",
      "site.icp",
      "terms.updatedAt",
      "terms.effectiveAt",
    ],
  },
  {
    title: "服务器列表",
    keys: ["servers.heading", "servers.description"],
  },
  {
    title: "Java 服",
    keys: [
      "server.java.name",
      "server.java.description",
      "server.java.address",
      "server.java.guide",
    ],
  },
  {
    title: "基岩服",
    keys: [
      "server.bedrock.name",
      "server.bedrock.description",
      "server.bedrock.address",
      "server.bedrock.guide",
    ],
  },
  {
    title: "其他区块",
    keys: ["metrics.heading", "posts.heading"],
  },
];

const multilineKeys = new Set([
  "site.intro",
  "site.about",
  "server.java.description",
  "server.java.guide",
  "server.bedrock.description",
  "server.bedrock.guide",
]);

function contentLabel(key: string) {
  return labels[key] || key;
}

const visibleKeys = computed(() =>
  Object.keys(strings.value).filter(
    (key) =>
      key.includes(search.value) || strings.value[key].includes(search.value),
  ),
);

function visibleGroupKeys(group: { keys: string[] }) {
  return group.keys.filter((key) => visibleKeys.value.includes(key));
}

const isStringsDirty = computed(
  () => JSON.stringify(strings.value) !== JSON.stringify(stringsBaseline),
);

function reload() {
  if (!world.data) return;
  const merged = {
    ...defaultContent.strings,
    ...world.data.content.value.strings,
  };
  strings.value = { ...merged };
  stringsBaseline = { ...merged };
  contentRevision.value = world.data.content.revision;
}

function revertStrings() {
  strings.value = { ...stringsBaseline };
}

async function saveStrings() {
  try {
    await world.update(
      "site",
      { strings: strings.value },
      contentRevision.value,
    );
    reload();
    emit("notify", { text: "保存成功", kind: "success" });
  } catch (error: unknown) {
    emit("notify", {
      text: error instanceof Error ? error.message : String(error),
      kind: "error",
    });
  }
}

watch(() => world.data, reload, { immediate: true });

defineExpose({ reload });
</script>

<template>
  <div role="tabpanel">
    <label class="md3e-field">
      <span class="md3e-field-label">查找页面文字</span>
      <div class="md3e-field-control">
        <input
          v-model="search"
          type="text"
          class="md3e-input md3e-input--with-clear"
        />
        <button
          v-if="search"
          type="button"
          class="md3e-btn md3e-btn--icon md3e-btn--sm md3e-field-clear"
          aria-label="清除搜索"
          @click="search = ''"
        >
          <AppIcon :path="mdiClose" :size="18" />
        </button>
      </div>
    </label>

    <div
      v-for="group in contentGroups"
      v-show="visibleGroupKeys(group).length > 0"
      :key="group.title"
      class="content-group"
    >
      <h3 class="content-group-title">{{ group.title }}</h3>
      <div class="content-fields">
        <label
          v-for="key in visibleGroupKeys(group)"
          :key="key"
          class="md3e-field"
        >
          <span class="md3e-field-label">{{ contentLabel(key) }}</span>
          <textarea
            v-if="multilineKeys.has(key)"
            v-model="strings[key]"
            class="md3e-textarea"
            rows="3"
          />
          <input
            v-else
            v-model="strings[key]"
            type="text"
            class="md3e-input"
          />
        </label>
      </div>
    </div>

    <p v-if="search && visibleKeys.length === 0" class="empty-hint">
      搜索结果为空
    </p>

    <div class="action-row">
      <button
        type="button"
        class="md3e-btn md3e-btn--filled"
        :disabled="!isStringsDirty"
        @click="saveStrings"
      >
        保存页面文字
      </button>
      <button
        v-if="isStringsDirty"
        type="button"
        class="md3e-btn md3e-btn--text"
        @click="revertStrings"
      >
        还原
      </button>
    </div>
  </div>
</template>
