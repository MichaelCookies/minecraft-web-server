<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import {
  mdiCheck,
  mdiChevronDown,
  mdiContentCopy,
  mdiOpenInNew,
} from "@mdi/js";
import type { RuntimeHistoryPoint } from "../../shared/admin";
import type { PackEntry, PackVersion } from "../../shared/packs";
import type { ServerViewModel } from "../../shared/server-view";
import AppIcon from "../components/AppIcon.vue";
import { api } from "../lib/api";
import { useWorkspace } from "../stores/workspace";

const world = useWorkspace();
const historyPoints = ref<RuntimeHistoryPoint[]>([]);
const historyLoading = ref(true);
const copiedKey = ref("");
let copyTimer: ReturnType<typeof setTimeout> | null = null;
let refreshTimer: ReturnType<typeof setInterval> | null = null;

function splitAddress(address: string): { host: string; port: string } {
  const idx = address.lastIndexOf(":");
  if (idx <= 0) return { host: address, port: "" };
  return { host: address.slice(0, idx), port: address.slice(idx + 1) };
}

function statusTone(server: ServerViewModel) {
  if (server.state === "ready") return "primary";
  if (server.state === "starting") return "tertiary";
  if (server.state === "unavailable") return "error";
  return "neutral";
}

async function copyText(key: string, text: string) {
  try {
    await navigator.clipboard.writeText(text);
    copiedKey.value = key;
    if (copyTimer) clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      if (copiedKey.value === key) copiedKey.value = "";
    }, 2000);
  } catch {
    // 忽略无剪贴板权限环境
  }
}

async function openDownloadWithCode(
  key: string,
  url: string,
  accessCode: string,
) {
  if (!url) return;
  if (accessCode) {
    await copyText(key, accessCode);
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

async function loadHistory() {
  try {
    const res = await api<{
      points: RuntimeHistoryPoint[];
      source: "live" | "fixture";
    }>("/api/runtime/history");
    historyPoints.value = res.points;
  } catch {
    // 历史采样暂不可用时保留已有数据
  } finally {
    historyLoading.value = false;
  }
}

onMounted(() => {
  void loadHistory();
  refreshTimer = setInterval(() => {
    void loadHistory();
  }, 60_000);
});

onBeforeUnmount(() => {
  if (copyTimer) clearTimeout(copyTimer);
  if (refreshTimer) clearInterval(refreshTimer);
});

const catalog = computed(() => world.data?.packs.value ?? null);
const launcher = computed(() => catalog.value?.launcher ?? null);
const packs = computed<PackEntry[]>(() => catalog.value?.packs ?? []);

function latestVersion(pack: PackEntry): PackVersion | null {
  return pack.versions[0] ?? null;
}

// ============================================================
// 原生 SVG 趋势图坐标与统计计算（720 x 160 画布）
// ============================================================
const CHART_W = 720;
const CHART_H = 150;
const PAD_X = 16;
const PAD_Y = 16;

const peakPlayers = computed(() =>
  historyPoints.value.reduce((max, pt) => Math.max(max, pt.playersOnline), 0),
);

const peakCpu = computed(() => {
  let max: number | null = null;
  for (const pt of historyPoints.value) {
    if (pt.cpuPercent != null) {
      max = max === null ? pt.cpuPercent : Math.max(max, pt.cpuPercent);
    }
  }
  return max;
});

const peakMemoryGiB = computed(() => {
  let maxMiB: number | null = null;
  for (const pt of historyPoints.value) {
    if (pt.memoryUsedMiB != null) {
      maxMiB =
        maxMiB === null ? pt.memoryUsedMiB : Math.max(maxMiB, pt.memoryUsedMiB);
    }
  }
  return maxMiB !== null ? (maxMiB / 1024).toFixed(2) : null;
});

const chartMaxPlayers = computed(() => {
  const fromPoints = historyPoints.value.reduce(
    (max, pt) => Math.max(max, pt.maxPlayers, pt.playersOnline),
    5,
  );
  return Math.max(5, fromPoints);
});

const playerCoords = computed(() => {
  const pts = historyPoints.value;
  if (pts.length === 0) return [];
  const innerW = CHART_W - PAD_X * 2;
  const innerH = CHART_H - PAD_Y * 2;
  const maxY = chartMaxPlayers.value;
  return pts.map((pt, idx) => {
    const ratioX = pts.length === 1 ? 0.5 : idx / (pts.length - 1);
    const ratioY = Math.min(1, Math.max(0, pt.playersOnline / maxY));
    return {
      x: Number((PAD_X + ratioX * innerW).toFixed(1)),
      y: Number((PAD_Y + (1 - ratioY) * innerH).toFixed(1)),
      point: pt,
    };
  });
});

const playerPolyline = computed(() =>
  playerCoords.value.map((c) => `${c.x},${c.y}`).join(" "),
);

const playerAreaPath = computed(() => {
  const coords = playerCoords.value;
  if (coords.length < 2) return "";
  const bottomY = CHART_H - PAD_Y;
  const first = coords[0];
  const last = coords[coords.length - 1];
  const line = coords.map((c) => `L ${c.x} ${c.y}`).join(" ");
  return `M ${first.x} ${bottomY} ${line} L ${last.x} ${bottomY} Z`;
});

const memoryPolyline = computed(() => {
  const pts = historyPoints.value;
  if (pts.length < 2) return "";
  const innerW = CHART_W - PAD_X * 2;
  const innerH = CHART_H - PAD_Y * 2;
  const coords: string[] = [];
  pts.forEach((pt, idx) => {
    if (pt.memoryUsedMiB == null || !pt.memoryLimitMiB) return;
    const ratioX = idx / (pts.length - 1);
    const ratioY = Math.min(
      1,
      Math.max(0, pt.memoryUsedMiB / pt.memoryLimitMiB),
    );
    const x = (PAD_X + ratioX * innerW).toFixed(1);
    const y = (PAD_Y + (1 - ratioY) * innerH).toFixed(1);
    coords.push(`${x},${y}`);
  });
  return coords.length >= 2 ? coords.join(" ") : "";
});

function formatTimeLabel(iso: string | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}
</script>

<template>
  <div class="page-sections">
    <section>
      <div class="section-title announcement-title page-heading">
        <h1>服务器与客户端详情</h1>
      </div>

      <!-- 双服完整档案卡 -->
      <div class="server-grid">
        <article
          v-for="server in world.servers"
          :key="server.id"
          class="md3e-card md3e-card--shape-xl server-card"
          :class="{ 'is-ready': server.state === 'ready' }"
        >
          <header class="md3e-card-header">
            <div class="card-heading">
              <h2 class="server-card-title md3e-emphasis-display">
                {{ server.name }}
              </h2>
              <div class="server-status-inline">
                <span
                  class="server-status-text"
                  :class="`server-status-text--${statusTone(server)}`"
                >
                  {{ server.statusLabel }}
                </span>
                <span
                  v-if="server.playersLabel"
                  class="server-players-text md3e-tabular"
                >
                  {{ server.playersLabel }}
                </span>
              </div>
            </div>
          </header>

          <div class="md3e-card-body">
            <p class="description">{{ server.description }}</p>

            <div v-if="server.versionLabel" class="server-meta-strip">
              <span
                class="md3e-badge md3e-badge--tone-secondary md3e-badge--shape-soft md3e-badge--mono"
              >
                {{ server.versionLabel }}
              </span>
            </div>

            <div class="server-endpoint-grid">
              <button
                type="button"
                class="address-slot server-endpoint-item"
                @click="
                  copyText(
                    `${server.id}-host`,
                    splitAddress(server.address).host,
                  )
                "
              >
                <span class="server-endpoint-label">服务器地址</span>
                <code class="md3e-tabular">{{
                  splitAddress(server.address).host
                }}</code>
                <AppIcon
                  :path="
                    copiedKey === `${server.id}-host`
                      ? mdiCheck
                      : mdiContentCopy
                  "
                  :size="16"
                />
              </button>
              <button
                v-if="splitAddress(server.address).port"
                type="button"
                class="address-slot server-endpoint-item server-endpoint-item--port"
                @click="
                  copyText(
                    `${server.id}-port`,
                    splitAddress(server.address).port,
                  )
                "
              >
                <span class="server-endpoint-label">端口</span>
                <code class="md3e-tabular">{{
                  splitAddress(server.address).port
                }}</code>
                <AppIcon
                  :path="
                    copiedKey === `${server.id}-port`
                      ? mdiCheck
                      : mdiContentCopy
                  "
                  :size="16"
                />
              </button>
            </div>

            <div class="server-guide-box">
              <h3 class="server-guide-heading">联机准备说明</h3>
              <p class="server-guide-text">{{ server.guide }}</p>
            </div>
          </div>
        </article>
      </div>
    </section>

    <!-- 24 小时运行状态趋势 -->
    <section>
      <div class="section-title">
        <h2>运行趋势记录</h2>
      </div>
      <div
        class="md3e-card md3e-card--elevation-base md3e-card--shape-xl server-history-card"
      >
        <div class="server-history-stats">
          <div class="server-stat-cell">
            <span class="server-stat-label">记录样本数</span>
            <strong class="server-stat-value md3e-tabular">
              {{ historyPoints.length }}
            </strong>
          </div>
          <div class="server-stat-cell">
            <span class="server-stat-label">峰值在线</span>
            <strong class="server-stat-value md3e-tabular">
              {{ peakPlayers }} 人
            </strong>
          </div>
          <div class="server-stat-cell">
            <span class="server-stat-label">峰值处理器占用</span>
            <strong class="server-stat-value md3e-tabular">
              {{ peakCpu != null ? `${peakCpu.toFixed(1)}%` : "—" }}
            </strong>
          </div>
          <div class="server-stat-cell">
            <span class="server-stat-label">峰值游戏内存</span>
            <strong class="server-stat-value md3e-tabular">
              {{ peakMemoryGiB != null ? `${peakMemoryGiB} GiB` : "—" }}
            </strong>
          </div>
        </div>

        <div v-if="historyPoints.length > 0" class="server-chart-wrap">
          <div class="server-chart-legend">
            <span class="server-legend-item">
              <span class="server-legend-swatch server-legend-swatch--players" />
              在线人数
            </span>
            <span v-if="memoryPolyline" class="server-legend-item">
              <span class="server-legend-swatch server-legend-swatch--memory" />
              内存占用比
            </span>
          </div>

          <svg
            class="server-chart-svg"
            :viewBox="`0 0 ${CHART_W} ${CHART_H}`"
            role="img"
            aria-label="运行历史趋势折线图"
          >
            <line
              :x1="PAD_X"
              :y1="PAD_Y"
              :x2="CHART_W - PAD_X"
              :y2="PAD_Y"
              class="server-chart-gridline"
            />
            <line
              :x1="PAD_X"
              :y1="CHART_H / 2"
              :x2="CHART_W - PAD_X"
              :y2="CHART_H / 2"
              class="server-chart-gridline"
            />
            <line
              :x1="PAD_X"
              :y1="CHART_H - PAD_Y"
              :x2="CHART_W - PAD_X"
              :y2="CHART_H - PAD_Y"
              class="server-chart-baseline"
            />

            <path
              v-if="playerAreaPath"
              :d="playerAreaPath"
              class="server-chart-area"
            />
            <polyline
              v-if="memoryPolyline"
              :points="memoryPolyline"
              fill="none"
              class="server-chart-line server-chart-line--memory"
            />
            <polyline
              v-if="historyPoints.length >= 2"
              :points="playerPolyline"
              fill="none"
              class="server-chart-line server-chart-line--players"
            />
            <circle
              v-for="(coord, idx) in playerCoords"
              v-show="historyPoints.length <= 12 || idx === playerCoords.length - 1"
              :key="idx"
              :cx="coord.x"
              :cy="coord.y"
              r="4"
              class="server-chart-dot"
            />
          </svg>

          <div class="server-chart-axis">
            <span class="md3e-tabular">{{
              formatTimeLabel(historyPoints[0]?.collectedAt)
            }}</span>
            <span>{{
              historyPoints.length < 4
                ? "当前展示本次服务启动以来的实时采样点"
                : `上限刻度：${chartMaxPlayers} 人`
            }}</span>
            <span class="md3e-tabular">{{
              formatTimeLabel(
                historyPoints[historyPoints.length - 1]?.collectedAt,
              )
            }}</span>
          </div>
        </div>
        <p v-else-if="!historyLoading" class="empty-hint">
          暂无可用历史采样点。
        </p>
      </div>
    </section>

    <!-- 客户端整合包与启动器网盘下载区 -->
    <section id="downloads">
      <div class="section-title">
        <h2>启动器与整合包下载</h2>
      </div>

      <div class="pack-catalog-stack">
        <!-- Micky Launcher 卡片 -->
        <article
          v-if="launcher && (launcher.version || launcher.url)"
          class="md3e-card md3e-card--elevation-base md3e-card--shape-xl pack-card"
        >
          <div class="card-heading">
            <div class="pack-title-block">
              <h3 class="server-card-title md3e-emphasis-display">
                Micky Launcher
              </h3>
              <div class="hero-badges">
                <span
                  v-if="launcher.version"
                  class="md3e-badge md3e-badge--tone-primary md3e-badge--mono"
                >
                  v{{ launcher.version }}
                </span>
                <span
                  v-if="launcher.provider"
                  class="md3e-badge md3e-badge--tone-secondary md3e-badge--shape-soft"
                >
                  {{ launcher.provider }}
                </span>
                <span
                  v-if="launcher.sizeLabel"
                  class="md3e-badge md3e-badge--tone-neutral md3e-badge--shape-soft"
                >
                  {{ launcher.sizeLabel }}
                </span>
              </div>
            </div>

            <div class="pack-actions">
              <span
                v-if="launcher.accessCode"
                class="md3e-badge md3e-badge--tone-tertiary md3e-badge--shape-soft md3e-badge--mono"
              >
                提取码 {{ launcher.accessCode }}
              </span>
              <button
                v-if="launcher.url"
                type="button"
                class="md3e-btn md3e-btn--filled md3e-btn--sm"
                @click="
                  openDownloadWithCode(
                    'launcher-code',
                    launcher.url,
                    launcher.accessCode,
                  )
                "
              >
                <AppIcon :path="mdiOpenInNew" :size="16" />
                {{
                  copiedKey === "launcher-code"
                    ? `已复制提取码 ${launcher.accessCode}`
                    : launcher.accessCode
                      ? "复制提取码并打开网盘"
                      : "前往下载"
                }}
              </button>
              <span v-else class="pack-pending-text">下载链接待配置</span>
            </div>
          </div>
          <p v-if="launcher.notes" class="pack-desc">{{ launcher.notes }}</p>
        </article>

        <!-- 整合包条目 -->
        <article
          v-for="pack in packs"
          :key="pack.id"
          class="md3e-card md3e-card--elevation-base md3e-card--shape-xl pack-card"
        >
          <div class="card-heading">
            <div class="pack-title-block">
              <h3 class="server-card-title md3e-emphasis-display">
                {{ pack.title }}
              </h3>
              <div v-if="latestVersion(pack)" class="hero-badges">
                <span
                  class="md3e-badge md3e-badge--tone-primary md3e-badge--shape-soft md3e-badge--mono"
                >
                  {{ latestVersion(pack)!.name }}
                </span>
                <span
                  class="md3e-badge md3e-badge--tone-secondary md3e-badge--shape-soft md3e-badge--mono"
                >
                  MC {{ latestVersion(pack)!.minecraft }}
                </span>
                <span
                  class="md3e-badge md3e-badge--tone-secondary md3e-badge--shape-soft md3e-badge--mono"
                >
                  {{ latestVersion(pack)!.loader }}
                </span>
                <span
                  v-if="latestVersion(pack)!.provider"
                  class="md3e-badge md3e-badge--tone-neutral md3e-badge--shape-soft"
                >
                  {{ latestVersion(pack)!.provider }}
                </span>
                <span
                  v-if="latestVersion(pack)!.sizeLabel"
                  class="md3e-badge md3e-badge--tone-neutral md3e-badge--shape-soft"
                >
                  {{ latestVersion(pack)!.sizeLabel }}
                </span>
              </div>
            </div>

            <div v-if="latestVersion(pack)" class="pack-actions">
              <span
                v-if="latestVersion(pack)!.accessCode"
                class="md3e-badge md3e-badge--tone-tertiary md3e-badge--shape-soft md3e-badge--mono"
              >
                提取码 {{ latestVersion(pack)!.accessCode }}
              </span>
              <button
                v-if="latestVersion(pack)!.location"
                type="button"
                class="md3e-btn md3e-btn--filled md3e-btn--sm"
                @click="
                  openDownloadWithCode(
                    `pack-${pack.id}`,
                    latestVersion(pack)!.location,
                    latestVersion(pack)!.accessCode,
                  )
                "
              >
                <AppIcon :path="mdiOpenInNew" :size="16" />
                {{
                  copiedKey === `pack-${pack.id}`
                    ? `已复制提取码 ${latestVersion(pack)!.accessCode}`
                    : latestVersion(pack)!.accessCode
                      ? "复制提取码并打开网盘"
                      : "前往下载"
                }}
              </button>
              <span v-else class="pack-pending-text">网盘链接待配置</span>
            </div>
          </div>

          <p v-if="pack.description" class="pack-desc">
            {{ pack.description }}
          </p>

          <details
            v-if="pack.versions.length > 0"
            class="md3e-disclosure pack-disclosure"
          >
            <summary class="md3e-disclosure-summary">
              <span class="md3e-disclosure-summary-title">
                版本历史与文件校验信息（共 {{ pack.versions.length }} 个版本）
              </span>
              <AppIcon
                :path="mdiChevronDown"
                :size="20"
                class="md3e-disclosure-chevron"
              />
            </summary>
            <div class="md3e-disclosure-body pack-version-list">
              <div
                v-for="(ver, vIdx) in pack.versions"
                :key="vIdx"
                class="pack-version-item"
              >
                <div class="card-heading">
                  <strong>{{ ver.name }}</strong>
                  <span v-if="ver.releasedAt" class="md3e-tabular pack-date">
                    {{ ver.releasedAt }}
                  </span>
                </div>
                <p v-if="ver.fileName" class="pack-meta-line">
                  文件名：<code>{{ ver.fileName }}</code>
                </p>
                <div v-if="ver.sha256" class="pack-sha-row">
                  <span>SHA-256：<code>{{ ver.sha256 }}</code></span>
                  <button
                    type="button"
                    class="md3e-btn md3e-btn--text md3e-btn--sm"
                    @click="copyText(`sha-${pack.id}-${vIdx}`, ver.sha256)"
                  >
                    {{
                      copiedKey === `sha-${pack.id}-${vIdx}`
                        ? "已复制"
                        : "复制校验值"
                    }}
                  </button>
                </div>
                <p v-if="ver.changelog" class="pack-changelog">
                  {{ ver.changelog }}
                </p>
              </div>
            </div>
          </details>
        </article>
      </div>
    </section>
  </div>
</template>
