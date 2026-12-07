<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { mdiCheck, mdiChevronDown } from "@mdi/js";
import MotionTransition from "../motion/MotionTransition.vue";
import AppIcon from "./AppIcon.vue";

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
  swatches?: readonly string[];
  swatchSquare?: boolean;
}

const props = withDefaults(
  defineProps<{
    modelValue: string;
    options: ReadonlyArray<SelectOption>;
    label?: string;
    disabled?: boolean;
  }>(),
  {
    label: undefined,
    disabled: false,
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: string];
}>();

const rootRef = ref<HTMLElement | null>(null);
const triggerRef = ref<HTMLButtonElement | null>(null);
const open = ref(false);
const activeIndex = ref(-1);

const selectedOption = computed(
  () =>
    props.options.find((item) => item.value === props.modelValue) ??
    props.options[0] ??
    null,
);

function openListbox() {
  if (props.disabled || props.options.length === 0) return;
  open.value = true;
  const idx = props.options.findIndex(
    (item) => item.value === props.modelValue,
  );
  activeIndex.value = idx >= 0 ? idx : 0;
}

function closeListbox(restoreFocus = false) {
  if (!open.value) return;
  open.value = false;
  if (restoreFocus) {
    triggerRef.value?.focus();
  }
}

function toggleListbox() {
  if (open.value) {
    closeListbox(false);
  } else {
    openListbox();
  }
}

function selectValue(value: string) {
  emit("update:modelValue", value);
  closeListbox(true);
}

function onTriggerKeyDown(event: KeyboardEvent) {
  if (props.disabled || props.options.length === 0) return;
  if (event.key === "ArrowDown") {
    event.preventDefault();
    if (!open.value) {
      openListbox();
    } else {
      activeIndex.value = (activeIndex.value + 1) % props.options.length;
    }
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    if (!open.value) {
      openListbox();
    } else {
      activeIndex.value =
        (activeIndex.value - 1 + props.options.length) % props.options.length;
    }
  } else if (event.key === "Enter" || event.key === " ") {
    if (open.value && activeIndex.value >= 0) {
      event.preventDefault();
      const target = props.options[activeIndex.value];
      if (target) selectValue(target.value);
    }
  } else if (event.key === "Escape" && open.value) {
    event.preventDefault();
    event.stopPropagation();
    closeListbox(true);
  }
}

function onDocumentPointerDown(event: PointerEvent) {
  if (!open.value) return;
  const target = event.target as Node | null;
  if (rootRef.value && target && !rootRef.value.contains(target)) {
    closeListbox(false);
  }
}

onMounted(() => {
  document.addEventListener("pointerdown", onDocumentPointerDown);
});

onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", onDocumentPointerDown);
});
</script>

<template>
  <div ref="rootRef" class="md3e-field md3e-select-field">
    <span v-if="label" class="md3e-field-label" @click="triggerRef?.focus()">
      {{ label }}
    </span>
    <div class="md3e-select-anchor">
      <button
        ref="triggerRef"
        type="button"
        class="md3e-select-trigger"
        :class="{ 'is-open': open }"
        :disabled="disabled"
        aria-haspopup="listbox"
        :aria-expanded="open"
        :aria-label="label"
        @click="toggleListbox"
        @keydown="onTriggerKeyDown"
      >
        <span class="md3e-select-value">
          <span
            v-if="selectedOption?.swatches?.length"
            class="theme-swatch-group"
            aria-hidden="true"
          >
            <span
              v-for="(swatch, idx) in selectedOption.swatches"
              :key="idx"
              class="theme-swatch-dot"
              :class="{ 'theme-swatch-dot--pixel': selectedOption.swatchSquare }"
              :style="{ backgroundColor: swatch }"
            />
          </span>
          <span class="md3e-select-value-text">
            {{ selectedOption?.label ?? modelValue }}
          </span>
        </span>
        <AppIcon
          :path="mdiChevronDown"
          :size="20"
          class="md3e-select-chevron"
          :class="{ 'is-open': open }"
        />
      </button>

      <MotionTransition preset="menu">
        <div
          v-if="open"
          role="listbox"
          :aria-label="label"
          class="md3e-menu md3e-select-menu"
        >
          <button
            v-for="(option, index) in options"
            :key="option.value"
            type="button"
            role="option"
            :aria-selected="option.value === modelValue"
            class="md3e-menu-item md3e-select-option"
            :class="{
              'is-active': option.value === modelValue,
              'is-highlighted':
                index === activeIndex && option.value !== modelValue,
            }"
            @mouseenter="activeIndex = index"
            @click="selectValue(option.value)"
          >
            <div class="md3e-select-option-main">
              <div class="md3e-select-option-head">
                <span
                  v-if="option.swatches?.length"
                  class="theme-swatch-group"
                  aria-hidden="true"
                >
                  <span
                    v-for="(swatch, idx) in option.swatches"
                    :key="idx"
                    class="theme-swatch-dot"
                    :class="{ 'theme-swatch-dot--pixel': option.swatchSquare }"
                    :style="{ backgroundColor: swatch }"
                  />
                </span>
                <span class="md3e-menu-item-title">{{ option.label }}</span>
              </div>
              <span v-if="option.description" class="md3e-menu-item-subtitle">
                {{ option.description }}
              </span>
            </div>
            <AppIcon
              v-if="option.value === modelValue"
              :path="mdiCheck"
              :size="18"
              class="md3e-select-check"
            />
          </button>
        </div>
      </MotionTransition>
    </div>
  </div>
</template>