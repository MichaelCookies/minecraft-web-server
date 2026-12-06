<script setup lang="ts">
import { computed } from "vue";
import { useWorkspace } from "../../stores/workspace";

const world = useWorkspace();

const cpuPercent = computed(() => {
  const raw = world.view.running?.cpuPercent ?? null;
  if (raw == null || !Number.isFinite(raw)) return null;
  return Math.min(100, Math.max(0, raw));
});

const cpuTone = computed(() => {
  if (cpuPercent.value != null) {
    if (cpuPercent.value >= 90) return "error";
    if (cpuPercent.value >= 75) return "tertiary";
  }
  return "secondary";
});

const memoryUsedMiB = computed(
  () => world.view.running?.memoryUsedMiB ?? null,
);

const memoryLimitMiB = computed(
  () => world.view.running?.memoryLimitMiB ?? null,
);

const memoryPercent = computed(() => {
  if (
    memoryUsedMiB.value == null ||
    memoryLimitMiB.value == null ||
    memoryLimitMiB.value <= 0
  )
    return null;
  return Math.min(
    100,
    Math.max(0, (memoryUsedMiB.value / memoryLimitMiB.value) * 100),
  );
});

const memoryTone = computed(() => {
  if (memoryPercent.value != null) {
    if (memoryPercent.value >= 90) return "error";
    if (memoryPercent.value >= 75) return "tertiary";
  }
  return "primary";
});
</script>

<template>
  <section>
    <div class="section-title">
      <h2>{{ world.t("metrics.heading") }}</h2>
    </div>
    <div class="metric-grid">
      <article
        class="md3e-card md3e-card--elevation-base md3e-card--shape-xl metric-bento-card"
      >
        <div class="md3e-card-body">
          <div class="metric-head">
            <p class="metric-label">处理器占用</p>
          </div>
          <div class="metric-value-row">
            <div class="metric-number md3e-emphasis-display md3e-tabular">
              {{ cpuPercent != null ? cpuPercent.toFixed(1) : "—"
              }}<span v-if="cpuPercent != null">%</span>
            </div>
          </div>
          <div
            class="md3e-progress"
            :class="`md3e-progress--tone-${cpuTone}`"
            role="progressbar"
            aria-label="处理器占用百分比"
            :aria-valuenow="
              cpuPercent != null ? Math.round(cpuPercent) : undefined
            "
            aria-valuemin="0"
            aria-valuemax="100"
          >
            <div
              v-if="cpuPercent != null && cpuPercent > 0"
              class="md3e-progress-fill"
              :style="{ flexBasis: `${cpuPercent}%` }"
            />
            <div
              v-if="cpuPercent == null || cpuPercent < 100"
              class="md3e-progress-track"
            >
              <span
                v-if="cpuPercent != null"
                class="md3e-progress-stop"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>
      </article>

      <article
        class="md3e-card md3e-card--elevation-base md3e-card--shape-xl metric-bento-card"
      >
        <div class="md3e-card-body">
          <div class="metric-head">
            <p class="metric-label">游戏内存</p>
          </div>
          <div class="metric-value-row">
            <div class="metric-number md3e-emphasis-display md3e-tabular">
              {{
                memoryUsedMiB != null ? (memoryUsedMiB / 1024).toFixed(2) : "—"
              }}<span v-if="memoryUsedMiB != null">GiB</span>
            </div>
            <span
              v-if="memoryUsedMiB != null && memoryLimitMiB != null"
              class="md3e-badge md3e-badge--tone-neutral md3e-badge--shape-soft md3e-badge--mono"
            >
              / {{ (memoryLimitMiB / 1024).toFixed(2) }} GiB
            </span>
          </div>
          <div
            class="md3e-progress"
            :class="`md3e-progress--tone-${memoryTone}`"
            role="progressbar"
            aria-label="游戏内存占用百分比"
            :aria-valuenow="
              memoryPercent != null ? Math.round(memoryPercent) : undefined
            "
            aria-valuemin="0"
            aria-valuemax="100"
          >
            <div
              v-if="memoryPercent != null && memoryPercent > 0"
              class="md3e-progress-fill"
              :style="{ flexBasis: `${memoryPercent}%` }"
            />
            <div
              v-if="memoryPercent == null || memoryPercent < 100"
              class="md3e-progress-track"
            >
              <span
                v-if="memoryPercent != null"
                class="md3e-progress-stop"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>
      </article>
    </div>
  </section>
</template>
