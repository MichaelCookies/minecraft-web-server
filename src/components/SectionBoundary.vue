<script setup lang="ts">
import { onErrorCaptured, ref, watch } from "vue";

const props = defineProps<{ id: string }>();
const failure = ref("");

// 捕获子树渲染错误并以区域级提示替代出错内容，避免单个区块异常白屏全页。
onErrorCaptured((error) => {
  failure.value = error.message;
  console.error(`[SectionBoundary:${props.id}]`, error);
  return false;
});

watch(
  () => props.id,
  () => {
    failure.value = "";
  },
);
</script>

<template>
  <div v-if="failure" role="alert" class="md3e-alert md3e-alert--error">
    <div class="md3e-alert-main">
      <div class="md3e-alert-body">
        <p class="md3e-alert-title">这个区域暂时无法显示</p>
        <p>{{ failure }}</p>
      </div>
    </div>
    <div class="md3e-alert-actions">
      <button
        type="button"
        class="md3e-btn md3e-btn--text md3e-btn--tone-error"
        @click="failure = ''"
      >
        重试此区域
      </button>
    </div>
  </div>
  <slot v-else />
</template>
