<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { mdiContentCopy, mdiDeleteOutline, mdiPlus } from "@mdi/js";
import {
  defaultPackCatalog,
  type PackCatalogDocument,
  type PackEntry,
  type PackVersion,
} from "../../../shared/packs";
import { useWorkspace } from "../../stores/workspace";
import AppIcon from "../AppIcon.vue";
import AppSelect, { type SelectOption } from "../AppSelect.vue";

const emit = defineEmits<{
  notify: [payload: { text: string; kind: "success" | "error" }];
}>();

const world = useWorkspace();
const draft = ref<PackCatalogDocument>(structuredClone(defaultPackCatalog));
const revision = ref("");
let baselineJson = "";

const distributionOptions: ReadonlyArray<SelectOption> = [
  {
    value: "netdisk",
    label: "网盘分享页（支持提取码）",
    description: "适用于百度网盘、夸克网盘、123云盘等分享链接",
  },
  {
    value: "direct",
    label: "HTTPS 文件直链",
    description: "可直接由启动器拉取导入的 .mrpack / .zip 直链",
  },
];

function cloneCatalog(source: PackCatalogDocument): PackCatalogDocument {
  return JSON.parse(JSON.stringify(source)) as PackCatalogDocument;
}

function reload() {
  const doc = world.data?.packs;
  if (!doc) return;
  draft.value = cloneCatalog(doc.value);
  baselineJson = JSON.stringify(draft.value);
  revision.value = doc.revision;
}

const isDirty = computed(() => JSON.stringify(draft.value) !== baselineJson);

function revertDraft() {
  if (!baselineJson) return;
  draft.value = JSON.parse(baselineJson) as PackCatalogDocument;
}

function addPack() {
  const nextIndex = draft.value.packs.length + 1;
  const entry: PackEntry = {
    id: `modpack-${nextIndex}`,
    title: `整合包 ${nextIndex}`,
    description: "",
    author: "Michael Cookies",
    versions: [
      {
        name: "1.20.1-r1",
        minecraft: "1.20.1",
        loader: "Fabric 0.19.5",
        location: "",
        distributionType: "netdisk",
        provider: "网盘分享",
        accessCode: "",
        fileName: "",
        sizeLabel: "",
        sha256: "",
        releasedAt: new Date().toISOString().slice(0, 10),
        changelog: "",
      },
    ],
  };
  draft.value.packs.push(entry);
}

function removePack(packIndex: number) {
  draft.value.packs.splice(packIndex, 1);
}

function addVersion(pack: PackEntry) {
  const version: PackVersion = {
    name: `v${pack.versions.length + 1}`,
    minecraft: "1.20.1",
    loader: "Fabric 0.19.5",
    location: "",
    distributionType: "netdisk",
    provider: "网盘分享",
    accessCode: "",
    fileName: "",
    sizeLabel: "",
    sha256: "",
    releasedAt: new Date().toISOString().slice(0, 10),
    changelog: "",
  };
  pack.versions.unshift(version);
}

function removeVersion(pack: PackEntry, versionIndex: number) {
  pack.versions.splice(versionIndex, 1);
}

function onLauncherDistChange(val: string) {
  if (val === "netdisk" || val === "direct") {
    draft.value.launcher.distributionType = val;
  }
}

function onVersionDistChange(ver: PackVersion, val: string) {
  if (val === "netdisk" || val === "direct") {
    ver.distributionType = val;
  }
}

async function copyEndpointUrl() {
  const url = `${window.location.origin}/api/v1/packs.json`;
  try {
    await navigator.clipboard.writeText(url);
    emit("notify", { text: `已复制目录接口地址：${url}`, kind: "success" });
  } catch {
    emit("notify", { text: url, kind: "success" });
  }
}

async function saveCatalog() {
  try {
    await world.update("packs", draft.value, revision.value);
    reload();
    emit("notify", { text: "整合包与启动器网盘目录已保存", kind: "success" });
  } catch (error: unknown) {
    emit("notify", {
      text: error instanceof Error ? error.message : String(error),
      kind: "error",
    });
  }
}

watch(() => world.data?.packs, reload, { immediate: true });

defineExpose({ reload });
</script>

<template>
  <div role="tabpanel" class="field-stack">
    <div class="admin-panel-toolbar">
      <p class="admin-panel-desc">
        维护整合包与
        <code>Micky Launcher</code>
        的网盘分享链接、提取码及文件校验值。保存后同时对网页端与
        <code>/api/v1/packs.json</code>
        生效。
      </p>
      <button
        type="button"
        class="md3e-btn md3e-btn--outlined md3e-btn--sm"
        @click="copyEndpointUrl"
      >
        <AppIcon :path="mdiContentCopy" :size="16" />
        复制启动器接口地址
      </button>
    </div>

    <!-- Micky Launcher 本体发布配置 -->
    <section
      class="md3e-card md3e-card--elevation-low md3e-card--shape-lg admin-subcard"
    >
      <div class="card-heading">
        <h3 class="admin-subcard-title">Micky Launcher 启动器下载信息</h3>
      </div>
      <div class="form-grid">
        <label class="md3e-field">
          <span class="md3e-field-label">当前版本号</span>
          <input
            v-model="draft.launcher.version"
            type="text"
            class="md3e-input"
            placeholder="例如 1.0.0"
          />
        </label>
        <AppSelect
          :model-value="draft.launcher.distributionType"
          label="分发方式"
          :options="distributionOptions"
          @update:model-value="onLauncherDistChange"
        />
        <label class="md3e-field">
          <span class="md3e-field-label">网盘平台名称</span>
          <input
            v-model="draft.launcher.provider"
            type="text"
            class="md3e-input"
            placeholder="例如 夸克网盘 / 百度网盘"
          />
        </label>
        <label class="md3e-field">
          <span class="md3e-field-label">提取码（无提取码则留空）</span>
          <input
            v-model="draft.launcher.accessCode"
            type="text"
            class="md3e-input"
            placeholder="例如 mcky"
          />
        </label>
        <label class="md3e-field">
          <span class="md3e-field-label">网盘分享或下载链接（留空则前台不展示按钮）</span>
          <input
            v-model="draft.launcher.url"
            type="url"
            class="md3e-input"
            placeholder="https://..."
          />
        </label>
        <label class="md3e-field">
          <span class="md3e-field-label">文件名称与大小说明</span>
          <div class="admin-inline-inputs">
            <input
              v-model="draft.launcher.fileName"
              type="text"
              class="md3e-input"
              placeholder="Micky-Launcher.zip"
            />
            <input
              v-model="draft.launcher.sizeLabel"
              type="text"
              class="md3e-input admin-size-input"
              placeholder="85 MB"
            />
          </div>
        </label>
      </div>
      <div class="form-grid">
        <label class="md3e-field">
          <span class="md3e-field-label">SHA-256 校验值（选填，64 位十六进制）</span>
          <input
            v-model="draft.launcher.sha256"
            type="text"
            class="md3e-input"
            placeholder="留空则不展示校验栏"
          />
        </label>
        <label class="md3e-field">
          <span class="md3e-field-label">启动器说明</span>
          <input
            v-model="draft.launcher.notes"
            type="text"
            class="md3e-input"
          />
        </label>
      </div>
    </section>

    <!-- 服务器整合包列表 -->
    <div class="card-heading">
      <h3 class="admin-subcard-title">服务器整合包目录</h3>
      <button
        type="button"
        class="md3e-btn md3e-btn--tonal md3e-btn--sm"
        @click="addPack"
      >
        <AppIcon :path="mdiPlus" :size="18" />
        新增整合包
      </button>
    </div>

    <section
      v-for="(pack, pIdx) in draft.packs"
      :key="pIdx"
      class="md3e-card md3e-card--elevation-low md3e-card--shape-lg admin-subcard"
    >
      <div class="card-heading">
        <strong>{{ pack.title || "未命名整合包" }}</strong>
        <div class="nav-links">
          <button
            type="button"
            class="md3e-btn md3e-btn--outlined md3e-btn--sm"
            @click="addVersion(pack)"
          >
            <AppIcon :path="mdiPlus" :size="16" />
            添加版本
          </button>
          <button
            type="button"
            class="md3e-btn md3e-btn--text md3e-btn--tone-error md3e-btn--sm"
            @click="removePack(pIdx)"
          >
            <AppIcon :path="mdiDeleteOutline" :size="16" />
            移除此包
          </button>
        </div>
      </div>

      <div class="form-grid">
        <label class="md3e-field">
          <span class="md3e-field-label">整合包标识 ID（英文小写与连字符）</span>
          <input v-model="pack.id" type="text" class="md3e-input" />
        </label>
        <label class="md3e-field">
          <span class="md3e-field-label">整合包名称</span>
          <input v-model="pack.title" type="text" class="md3e-input" />
        </label>
        <label class="md3e-field">
          <span class="md3e-field-label">维护者</span>
          <input v-model="pack.author" type="text" class="md3e-input" />
        </label>
        <label class="md3e-field">
          <span class="md3e-field-label">简短介绍</span>
          <input v-model="pack.description" type="text" class="md3e-input" />
        </label>
      </div>

      <div
        v-for="(ver, vIdx) in pack.versions"
        :key="vIdx"
        class="admin-version-box"
      >
        <div class="card-heading">
          <span class="md3e-badge md3e-badge--tone-secondary">
            版本 #{{ vIdx + 1 }}：{{ ver.name || "未命名" }}
          </span>
          <button
            v-if="pack.versions.length > 1"
            type="button"
            class="md3e-btn md3e-btn--text md3e-btn--tone-error md3e-btn--sm"
            @click="removeVersion(pack, vIdx)"
          >
            删除该版本
          </button>
        </div>

        <div class="form-grid">
          <label class="md3e-field">
            <span class="md3e-field-label">版本名称</span>
            <input v-model="ver.name" type="text" class="md3e-input" />
          </label>
          <div class="admin-inline-inputs">
            <label class="md3e-field">
              <span class="md3e-field-label">Minecraft 版本</span>
              <input v-model="ver.minecraft" type="text" class="md3e-input" />
            </label>
            <label class="md3e-field">
              <span class="md3e-field-label">加载器版本</span>
              <input v-model="ver.loader" type="text" class="md3e-input" />
            </label>
          </div>
          <AppSelect
            :model-value="ver.distributionType"
            label="分发方式"
            :options="distributionOptions"
            @update:model-value="onVersionDistChange(ver, $event)"
          />
          <div class="admin-inline-inputs">
            <label class="md3e-field">
              <span class="md3e-field-label">网盘平台名称</span>
              <input
                v-model="ver.provider"
                type="text"
                class="md3e-input"
                placeholder="夸克网盘 / 百度网盘"
              />
            </label>
            <label class="md3e-field">
              <span class="md3e-field-label">提取码（选填）</span>
              <input
                v-model="ver.accessCode"
                type="text"
                class="md3e-input"
                placeholder="无则留空"
              />
            </label>
          </div>
          <label class="md3e-field">
            <span class="md3e-field-label">网盘分享或直链地址</span>
            <input
              v-model="ver.location"
              type="url"
              class="md3e-input"
              placeholder="https://..."
            />
          </label>
          <div class="admin-inline-inputs">
            <label class="md3e-field">
              <span class="md3e-field-label">文件名</span>
              <input v-model="ver.fileName" type="text" class="md3e-input" />
            </label>
            <label class="md3e-field">
              <span class="md3e-field-label">体积说明</span>
              <input
                v-model="ver.sizeLabel"
                type="text"
                class="md3e-input"
                placeholder="320 MB"
              />
            </label>
          </div>
          <label class="md3e-field">
            <span class="md3e-field-label">发布日期</span>
            <input
              v-model="ver.releasedAt"
              type="date"
              class="md3e-input"
            />
          </label>
          <label class="md3e-field">
            <span class="md3e-field-label">SHA-256（选填）</span>
            <input v-model="ver.sha256" type="text" class="md3e-input" />
          </label>
        </div>

        <label class="md3e-field">
          <span class="md3e-field-label">更新说明</span>
          <textarea
            v-model="ver.changelog"
            rows="2"
            class="md3e-textarea"
          />
        </label>
      </div>
    </section>

    <div class="action-row">
      <button
        type="button"
        class="md3e-btn md3e-btn--filled"
        :disabled="!isDirty"
        @click="saveCatalog"
      >
        保存整合包与下载配置
      </button>
      <button
        v-if="isDirty"
        type="button"
        class="md3e-btn md3e-btn--text"
        @click="revertDraft"
      >
        还原更改
      </button>
    </div>
  </div>
</template>
