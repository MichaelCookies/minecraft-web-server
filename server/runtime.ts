import type { RuntimeHistoryPoint } from "../shared/admin";
import {
  snapshotSchema,
  fixture,
  type Settings,
  type Snapshot,
} from "../shared/models";
import { compareVersions } from "../shared/server-view";
import type { AppDatabase } from "./db";

/** 连续采集故障时写入审计表的最小间隔（10 分钟），防止上游维护期间刷爆日志表。 */
const ERROR_AUDIT_THROTTLE_MS = 10 * 60 * 1000;
const MAX_HISTORY_POINTS = 1440;
const MIN_HISTORY_SAMPLE_GAP_MS = 55 * 1000;
const UPSTREAM_HISTORY_TTL_MS = 60 * 1000;

function resolveConfiguredStatusUrl(): string | null {
  const raw = process.env.PUBLIC_STATUS_URL?.trim();
  if (!raw) return null;
  if (/^https?:\/\/([a-z0-9-]+\.)?example\.com([:/]|$)/i.test(raw)) {
    return null;
  }
  return raw;
}

/** 从单帧 Snapshot 提取紧凑的趋势采样点。 */
export function snapshotToHistoryPoint(snapshot: Snapshot): RuntimeHistoryPoint {
  const javaReady = snapshot.games.java.availability === "ready";
  const bedrockReady = snapshot.games.bedrock.availability === "ready";
  const activeGame = javaReady
    ? snapshot.games.java
    : bedrockReady
      ? snapshot.games.bedrock
      : null;
  const activeServer = javaReady
    ? "java"
    : bedrockReady
      ? "bedrock"
      : snapshot.selected ?? "off";

  return {
    collectedAt: snapshot.collectedAt,
    activeServer,
    playersOnline: activeGame?.playersOnline ?? 0,
    maxPlayers:
      activeGame?.maxPlayers ??
      snapshot.games.java.maxPlayers ??
      snapshot.games.bedrock.maxPlayers ??
      5,
    cpuPercent: activeGame?.cpuPercent ?? null,
    memoryUsedMiB: activeGame?.memoryUsedMiB ?? null,
    memoryLimitMiB: activeGame?.memoryLimitMiB ?? null,
  };
}

/** 构造模拟模式下的 24 小时历史序列（每 30 分钟一点，共 48 点）。 */
function buildFixtureHistory(
  scenario: Settings["scenario"],
  now = Date.now(),
): RuntimeHistoryPoint[] {
  if (scenario === "error") return [];
  const points: RuntimeHistoryPoint[] = [];
  const activeServer =
    scenario === "bedrock"
      ? "bedrock"
      : scenario === "switching"
        ? "java"
        : "java";
  const memLimit = activeServer === "bedrock" ? 2048 : 5376;
  const memBase = activeServer === "bedrock" ? 340 : 2050;

  for (let i = 47; i >= 0; i--) {
    const ts = now - i * 30 * 60 * 1000;
    const wave = Math.sin((47 - i) / 5.5);
    const players =
      scenario === "stale" ? 0 : Math.max(0, Math.min(5, Math.round(1.6 + wave * 1.8)));
    const cpu = Number((4.5 + Math.abs(wave) * 11.2 + players * 2.4).toFixed(1));
    const mem = Math.round(memBase + players * 115 + Math.abs(wave) * 140);
    points.push({
      collectedAt: new Date(ts).toISOString(),
      activeServer:
        scenario === "switching" && i === 0 ? "off" : activeServer,
      playersOnline: players,
      maxPlayers: 5,
      cpuPercent: cpu,
      memoryUsedMiB: Math.min(memLimit, mem),
      memoryLimitMiB: memLimit,
    });
  }
  return points;
}

export interface RuntimeSourceHealth {
  activeError: boolean;
  sinceMs: number;
  message: string | null;
}

export class RuntimeSource {
  private cached: Snapshot | null = null;
  private fetchedAt = 0;
  private pending: Promise<Snapshot | null> | null = null;
  private latestObserved = { bedrock: null as string | null };
  private lastErrorAuditAt = 0;
  private lastSuccessAt = 0;
  private lastErrorAt = 0;
  private lastErrorMessage: string | null = null;
  private historyRing: RuntimeHistoryPoint[] = [];
  private upstreamHistoryCache: RuntimeHistoryPoint[] | null = null;
  private upstreamHistoryFetchedAt = 0;

  constructor(private workspace: Pick<AppDatabase, "settings" | "audit">) {}

  /** 返回本地记录中出现过的最新基岩版本号。 */
  observedBedrock() {
    return this.latestObserved.bedrock;
  }

  /** 返回运行时快照及数据来源。 */
  async get(requestedInterval?: number) {
    const { value: settings } = await this.workspace.settings();
    const statusUrl = resolveConfiguredStatusUrl();
    if (settings.source === "fixture" || !statusUrl)
      return { data: fixture(settings.scenario), source: "fixture" as const };
    const interval =
      settings.allowClientTiming &&
      requestedInterval &&
      Number.isFinite(requestedInterval)
        ? Math.max(5, Math.min(120, requestedInterval))
        : settings.pollSeconds;
    if (Date.now() - this.fetchedAt >= interval * 1000) {
      if (!this.pending)
        this.pending = this.fetch(statusUrl).finally(() => {
          this.pending = null;
        });
      await this.pending;
    }
    return { data: this.cached, source: "live" as const };
  }

  /** 返回当前实时采集健康态；若已恢复正常、未配置上游或处于模拟模式则不报活跃故障。 */
  async health(): Promise<RuntimeSourceHealth> {
    const { value: settings } = await this.workspace.settings();
    if (settings.source === "fixture" || !resolveConfiguredStatusUrl()) {
      return { activeError: false, sinceMs: 0, message: null };
    }
    if (this.fetchedAt === 0) {
      await this.get().catch(() => undefined);
    }
    if (this.lastErrorAt > this.lastSuccessAt) {
      return {
        activeError: true,
        sinceMs: this.lastSuccessAt,
        message: this.lastErrorMessage,
      };
    }
    return { activeError: false, sinceMs: this.lastSuccessAt, message: null };
  }

  /** 返回最近 24 小时的运行历史趋势点。 */
  async history(): Promise<{
    points: RuntimeHistoryPoint[];
    source: "live" | "fixture";
  }> {
    const { value: settings } = await this.workspace.settings();
    if (settings.source === "fixture" || !resolveConfiguredStatusUrl()) {
      return {
        points: buildFixtureHistory(settings.scenario),
        source: "fixture",
      };
    }

    // 确保至少尝试拉取过一次当前快照
    if (!this.cached && Date.now() - this.fetchedAt >= 5000) {
      await this.get().catch(() => undefined);
    }

    const upstreamUrl = process.env.PUBLIC_HISTORY_URL?.trim();
    if (upstreamUrl) {
      const upstream = await this.fetchUpstreamHistory(upstreamUrl);
      if (upstream.length > 0) {
        return { points: upstream, source: "live" };
      }
    }

    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    const points = this.historyRing.filter(
      (pt) => Date.parse(pt.collectedAt) >= cutoff,
    );
    return { points, source: "live" };
  }

  /** 从云端内网采集器 `/api/v1/history` 拉取 24h 历史记录（配置 PUBLIC_HISTORY_URL 时启用）。 */
  private async fetchUpstreamHistory(
    url: string,
  ): Promise<RuntimeHistoryPoint[]> {
    if (
      this.upstreamHistoryCache &&
      Date.now() - this.upstreamHistoryFetchedAt < UPSTREAM_HISTORY_TTL_MS
    ) {
      return this.upstreamHistoryCache;
    }
    this.upstreamHistoryFetchedAt = Date.now();
    try {
      const res = await fetch(url, {
        method: "GET",
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) return this.upstreamHistoryCache ?? [];
      const raw: unknown = await res.json();
      const list = Array.isArray(raw)
        ? raw
        : raw &&
            typeof raw === "object" &&
            Array.isArray((raw as { points?: unknown }).points)
          ? (raw as { points: unknown[] }).points
          : raw &&
              typeof raw === "object" &&
              Array.isArray((raw as { items?: unknown }).items)
            ? (raw as { items: unknown[] }).items
            : [];

      const parsedPoints: RuntimeHistoryPoint[] = [];
      for (const item of list) {
        const snap = snapshotSchema.safeParse(item);
        if (snap.success) {
          parsedPoints.push(snapshotToHistoryPoint(snap.data));
        }
      }
      if (parsedPoints.length > 0) {
        this.upstreamHistoryCache = parsedPoints.slice(-MAX_HISTORY_POINTS);
        return this.upstreamHistoryCache;
      }
    } catch {
      // 上游历史接口不可达时静默回退进程内滚动环
    }
    return this.upstreamHistoryCache ?? [];
  }

  /**
   * 从公开状态接口拉取最新快照，兼容内网采集器裸快照与公网 `/api/runtime` 包装结构，
   * 连续失败时按 10 分钟节流记录审计。
   */
  private async fetch(statusUrl: string) {
    this.fetchedAt = Date.now();
    try {
      const response = await fetch(statusUrl, {
        method: "GET",
        signal: AbortSignal.timeout(7000),
      });
      if (!response.ok) throw new Error("公开状态接口返回 " + response.status);
      const raw: unknown = await response.json();
      const payload =
        raw !== null && typeof raw === "object" && "data" in raw
          ? (raw as { data: unknown }).data
          : raw;
      if (payload === null || payload === undefined) {
        throw new Error("公开状态接口尚未返回有效快照");
      }
      this.cached = snapshotSchema.parse(payload);
      this.lastSuccessAt = Date.now();
      this.lastErrorMessage = null;
      this.lastErrorAuditAt = 0;
      this.recordObserved(this.cached);
      this.recordHistorySample(this.cached);
    } catch (error: unknown) {
      const now = Date.now();
      const message = error instanceof Error ? error.message : String(error);
      this.lastErrorAt = now;
      this.lastErrorMessage = message;
      if (now - this.lastErrorAuditAt >= ERROR_AUDIT_THROTTLE_MS) {
        this.lastErrorAuditAt = now;
        await this.workspace
          .audit(null, "runtime_source_error", {
            message,
          })
          .catch(() => undefined);
      }
    }
    return this.cached;
  }

  private recordHistorySample(snapshot: Snapshot) {
    const point = snapshotToHistoryPoint(snapshot);
    const pointTime = Date.parse(point.collectedAt);
    if (!Number.isFinite(pointTime)) return;
    const last = this.historyRing[this.historyRing.length - 1];
    if (last) {
      const lastTime = Date.parse(last.collectedAt);
      if (Math.abs(pointTime - lastTime) < MIN_HISTORY_SAMPLE_GAP_MS) {
        this.historyRing[this.historyRing.length - 1] = point;
        return;
      }
    }
    this.historyRing.push(point);
    if (this.historyRing.length > MAX_HISTORY_POINTS) {
      this.historyRing.splice(0, this.historyRing.length - MAX_HISTORY_POINTS);
    }
  }

  /** 记录服务器上出现过的最新基岩版，供待机时的版本文案使用。 */
  private recordObserved(snapshot: Snapshot) {
    const version = snapshot.games.bedrock?.version;
    if (
      version &&
      (!this.latestObserved.bedrock ||
        compareVersions(version, this.latestObserved.bedrock) > 0)
    )
      this.latestObserved.bedrock = version;
  }
}
