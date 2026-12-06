<script setup lang="ts">
import { ref, watch } from "vue";
import { mdiChevronDown, mdiPlus } from "@mdi/js";
import type { Post } from "../../../shared/models";
import AppIcon from "../AppIcon.vue";
import { useWorkspace } from "../../stores/workspace";

const emit = defineEmits<{
  notify: [payload: { text: string; kind: "success" | "error" }];
}>();

const world = useWorkspace();
const posts = ref<Post[]>([]);
const postsRevision = ref("");
let postsBaseline: Post[] = [];

function formatPostDate(value: Date): string {
  if (Number.isNaN(value.getTime())) return "";
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function reload() {
  if (!world.data) return;
  posts.value = JSON.parse(JSON.stringify(world.data.posts.value));
  postsBaseline = JSON.parse(JSON.stringify(world.data.posts.value));
  postsRevision.value = world.data.posts.revision;
}

function addPost() {
  posts.value.push({
    id: `post-${Date.now()}`,
    title: "新公告",
    body: "",
    date: formatPostDate(new Date()),
    published: false,
  });
}

function isPostDirty(post: Post) {
  const baseline = postsBaseline.find((item) => item.id === post.id);
  return !baseline || JSON.stringify(baseline) !== JSON.stringify(post);
}

function revertPost(post: Post, index: number) {
  const baseline = postsBaseline.find((item) => item.id === post.id);
  if (!baseline) posts.value.splice(index, 1);
  else Object.assign(post, JSON.parse(JSON.stringify(baseline)));
}

async function savePosts() {
  try {
    await world.update("posts", posts.value, postsRevision.value);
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
    <div class="action-row action-row--top">
      <button type="button" class="md3e-btn md3e-btn--tonal" @click="addPost">
        <AppIcon :path="mdiPlus" :size="18" />
        新增公告
      </button>
    </div>

    <div class="md3e-disclosure-list">
      <details
        v-for="(post, index) in posts"
        :key="post.id"
        class="md3e-disclosure"
      >
        <summary class="md3e-disclosure-summary">
          <span class="md3e-disclosure-summary-title">
            <strong>公告{{ index + 1 }}</strong>
            <span>{{ post.title }}</span>
          </span>
          <AppIcon
            :path="mdiChevronDown"
            :size="20"
            class="md3e-disclosure-chevron"
          />
        </summary>
        <div class="md3e-disclosure-body">
          <div class="form-grid">
            <label class="md3e-field">
              <span class="md3e-field-label">标题</span>
              <input v-model="post.title" type="text" class="md3e-input" />
            </label>
            <label class="md3e-field">
              <span class="md3e-field-label">日期</span>
              <input v-model="post.date" type="date" class="md3e-input" />
            </label>
          </div>
          <label class="md3e-field">
            <span class="md3e-field-label">正文</span>
            <textarea v-model="post.body" class="md3e-textarea" rows="5" />
          </label>
          <div class="action-row">
            <label class="md3e-switch">
              <input
                v-model="post.published"
                type="checkbox"
                class="md3e-switch-input"
              />
              <span>发布到公开网站</span>
            </label>
            <button
              type="button"
              class="md3e-btn md3e-btn--text"
              :disabled="!isPostDirty(post)"
              @click="savePosts"
            >
              保存此公告
            </button>
            <button
              v-if="isPostDirty(post)"
              type="button"
              class="md3e-btn md3e-btn--text md3e-btn--tone-neutral"
              @click="revertPost(post, index)"
            >
              还原
            </button>
            <span class="action-spacer" />
            <button
              type="button"
              class="md3e-btn md3e-btn--text md3e-btn--tone-error"
              @click="posts.splice(index, 1)"
            >
              删除公告
            </button>
          </div>
        </div>
      </details>
    </div>
  </div>
</template>
