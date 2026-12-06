<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { mdiClose } from "@mdi/js";
import AppIcon from "./AppIcon.vue";

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    title?: string;
    maxWidth?: string;
    closeOnBackdrop?: boolean;
  }>(),
  {
    title: undefined,
    maxWidth: undefined,
    closeOnBackdrop: true,
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
}>();

const dialogRef = ref<HTMLDialogElement | null>(null);
let previousFocus: HTMLElement | null = null;

function syncOpen(open: boolean) {
  const el = dialogRef.value;
  if (!el) return;
  if (open) {
    if (!el.open) {
      previousFocus =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      el.showModal();
    }
  } else if (el.open) {
    el.close();
  }
}

function requestClose() {
  if (!props.closeOnBackdrop) return;
  emit("update:modelValue", false);
}

function onCancel(event: Event) {
  event.preventDefault();
  requestClose();
}

function onBackdropClick(event: MouseEvent) {
  if (event.target === dialogRef.value) {
    requestClose();
  }
}

function onNativeClose() {
  if (props.modelValue) {
    emit("update:modelValue", false);
  }
  if (previousFocus && document.contains(previousFocus)) {
    previousFocus.focus();
  }
  previousFocus = null;
}

onMounted(() => syncOpen(props.modelValue));
watch(() => props.modelValue, syncOpen, { flush: "post" });
onBeforeUnmount(() => {
  if (dialogRef.value?.open) {
    dialogRef.value.close();
  }
});
</script>

<template>
  <dialog
    ref="dialogRef"
    class="md3e-dialog"
    :style="maxWidth ? { maxWidth } : undefined"
    @cancel="onCancel"
    @click="onBackdropClick"
    @close="onNativeClose"
  >
    <div class="md3e-dialog-surface">
      <header v-if="title || $slots.header" class="md3e-dialog-header">
        <slot name="header">
          <h2 class="md3e-dialog-title md3e-emphasis-display">{{ title }}</h2>
        </slot>
        <button
          v-if="closeOnBackdrop"
          type="button"
          class="md3e-btn md3e-btn--icon md3e-btn--sm"
          aria-label="关闭对话框"
          @click="requestClose"
        >
          <AppIcon :path="mdiClose" :size="20" />
        </button>
      </header>
      <div class="md3e-dialog-body">
        <slot />
      </div>
      <footer v-if="$slots.actions" class="md3e-dialog-actions">
        <slot name="actions" />
      </footer>
    </div>
  </dialog>
</template>
