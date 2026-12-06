import crypto from "node:crypto";
import fs from "node:fs/promises";
import {
  PROTECTED_WHITELIST_ADMIN,
  addWhitelistInputSchema,
  createOpsJobInputSchema,
  isProtectedWhitelistPlayer,
  pinBackupInputSchema,
  type BackupEntry,
  type CreateOpsJobInput,
  type OpsJob,
  type OpsOverview,
  type OpsTarget,
  type PinBackupInput,
  type WhitelistEntry,
} from "../shared/admin";
import { HttpError } from "./errors";

export function resolveOwnerWhitelistPlayer(): string {
  const custom = process.env.OPS_OWNER_PLAYER?.trim();
  return custom && /^[A-Za-z0-9_]{3,16}$/.test(custom)
    ? custom
    : PROTECTED_WHITELIST_ADMIN;
}

export interface ServerOpsProvider {
  readonly mode: "mock" | "cloud";
  getOverview(): Promise<OpsOverview>;
  submitJob(rawInput: unknown): Promise<OpsJob>;
  getWhitelist(): Promise<{
    enabled: boolean;
    players: WhitelistEntry[];
    ownerPlayer: string;
  }>;
  addWhitelist(rawInput: unknown): Promise<WhitelistEntry[]>;
  removeWhitelist(playerName: string): Promise<WhitelistEntry[]>;
  getBackups(): Promise<{ backups: BackupEntry[]; keepLatest: number }>;
  pinBackup(rawInput: unknown): Promise<BackupEntry>;
}

/**
 * 本地开发与集成测试默认使用的内存运维沙盒。
 *
 * 完整模拟切服阶段流转、白名单增删与存档标签固化，绝不持有任何云端凭据，也绝不发起外部写操作。
 */
export class MockServerOpsProvider implements ServerOpsProvider {
  readonly mode = "mock" as const;
  private selected: OpsTarget = "java";
  private phase: OpsOverview["phase"] = "idle";
  private step: string | null = null;
  private lastBackupAt: string | null = "2026-12-06T05:35:00.000Z";
  private jobs: OpsJob[] = [];
  private idempotencyMap = new Map<string, { payloadJson: string; job: OpsJob }>();
  private players: WhitelistEntry[] = [
    { name: resolveOwnerWhitelistPlayer() },
    { name: "Alex" },
  ];
  private backups: BackupEntry[] = [
    {
      filename: "java-20261206T053500Z-auto.tar.gz",
      world: "java",
      sizeBytes: 342_884_352,
      createdAt: "2026-12-06T05:35:00.000Z",
      pinned: false,
      label: "",
    },
    {
      filename: "java-20261205T053500Z-auto.tar.gz",
      world: "java",
      sizeBytes: 339_120_128,
      createdAt: "2026-12-05T05:35:00.000Z",
      pinned: false,
      label: "",
    },
    {
      filename: "java-20261003T025805Z-baseline.tar.gz",
      world: "java",
      sizeBytes: 289_406_976,
      createdAt: "2026-10-03T02:58:05.000Z",
      pinned: true,
      label: "初始开服基线",
    },
  ];

  async getOverview(): Promise<OpsOverview> {
    return {
      provider: "mock",
      selected: this.selected,
      phase: this.phase,
      step: this.step,
      lastBackupAt: this.lastBackupAt,
      jobs: this.jobs.slice(0, 20),
    };
  }

  async submitJob(rawInput: unknown): Promise<OpsJob> {
    const input: CreateOpsJobInput = createOpsJobInputSchema.parse(rawInput);
    const payloadJson = JSON.stringify({
      operation: input.operation,
      target: input.target ?? null,
    });

    if (input.idempotencyKey) {
      const existing = this.idempotencyMap.get(input.idempotencyKey);
      if (existing) {
        if (existing.payloadJson !== payloadJson) {
          throw new HttpError(409, "幂等键已关联不同的运维任务参数");
        }
        return existing.job;
      }
    }

    if (this.phase === "switching" && input.operation !== "refresh-status") {
      throw new HttpError(409, "当前已有正在执行的实例切换任务，请稍候");
    }

    const now = new Date().toISOString();
    const job: OpsJob = {
      id: `job-${crypto.randomUUID().slice(0, 8)}`,
      operation: input.operation,
      target: input.target ?? null,
      state: "accepted",
      step: input.operation === "refresh-status" ? "completed" : "checking",
      message:
        input.operation === "refresh-status"
          ? "已触发模拟状态刷新"
          : "本地沙盒已受理任务",
      createdAt: now,
      updatedAt: now,
    };

    this.jobs.unshift(job);
    if (this.jobs.length > 100) this.jobs.length = 100;
    if (input.idempotencyKey) {
      this.idempotencyMap.set(input.idempotencyKey, { payloadJson, job });
    }

    if (input.operation === "refresh-status") {
      job.state = "succeeded";
      return { ...job };
    }

    this.phase = "switching";
    this.step = "checking";
    this.simulateAsyncJob(job);
    return { ...job };
  }

  private simulateAsyncJob(job: OpsJob) {
    const steps =
      job.operation === "switch" && job.target === "off"
        ? ["stopping", "backup", "completed"]
        : ["stopping", "backup", "starting", "ready", "completed"];

    let idx = 0;
    const advance = () => {
      if (idx >= steps.length) return;
      const currentStep = steps[idx++];
      job.state = currentStep === "completed" ? "succeeded" : "running";
      job.step = currentStep;
      job.updatedAt = new Date().toISOString();

      if (currentStep === "backup") {
        this.lastBackupAt = job.updatedAt;
      }

      if (currentStep === "completed") {
        if (job.operation === "switch" && job.target) {
          this.selected = job.target;
        } else if (job.operation === "maintain") {
          this.selected = "off";
        }
        job.message = "本地沙盒任务执行完成";
        this.phase = "idle";
        this.step = null;
      } else {
        this.step = currentStep;
        const timer = setTimeout(advance, 250);
        timer.unref?.();
      }
    };

    const firstTimer = setTimeout(advance, 200);
    firstTimer.unref?.();
  }

  async getWhitelist() {
    return {
      enabled: true,
      players: [...this.players],
      ownerPlayer: resolveOwnerWhitelistPlayer(),
    };
  }

  async addWhitelist(rawInput: unknown): Promise<WhitelistEntry[]> {
    const { name } = addWhitelistInputSchema.parse(rawInput);
    const exists = this.players.some(
      (item) => item.name.toLowerCase() === name.toLowerCase(),
    );
    if (!exists) {
      this.players.push({ name });
    }
    return [...this.players];
  }

  async removeWhitelist(playerName: string): Promise<WhitelistEntry[]> {
    const clean = playerName.trim();
    if (!/^[A-Za-z0-9_]{3,16}$/.test(clean)) {
      throw new HttpError(400, "无效的 Minecraft 玩家名");
    }
    const owner = resolveOwnerWhitelistPlayer();
    if (isProtectedWhitelistPlayer(clean, owner)) {
      throw new HttpError(403, `管理员「${owner}」不可移出白名单`);
    }
    const before = this.players.length;
    this.players = this.players.filter(
      (item) => item.name.toLowerCase() !== clean.toLowerCase(),
    );
    if (this.players.length === before) {
      throw new HttpError(404, `白名单中不存在玩家「${clean}」`);
    }
    return [...this.players];
  }

  async getBackups() {
    return {
      backups: [...this.backups],
      keepLatest: 7,
    };
  }

  async pinBackup(rawInput: unknown): Promise<BackupEntry> {
    const input: PinBackupInput = pinBackupInputSchema.parse(rawInput);
    const target = this.backups.find((b) => b.filename === input.filename);
    if (!target) {
      throw new HttpError(404, "指定的备份归档不存在");
    }
    target.pinned = input.pinned;
    target.label = input.pinned ? input.label || "手动固化版本" : "";
    return { ...target };
  }
}

/**
 * 云端生产容器内网控制适配器（仅在 OPS_PROVIDER=cloud 时激活）。
 *
 * Bearer 令牌按需从容器只读挂载路径读取，绝不写入日志或响应体。
 */
export class CloudControlOpsProvider implements ServerOpsProvider {
  readonly mode = "cloud" as const;

  constructor(
    private readonly controlBaseUrl: string,
    private readonly tokenFilePath: string,
    private readonly helperBaseUrl?: string,
  ) {}

  private async readToken(): Promise<string> {
    try {
      const token = (await fs.readFile(this.tokenFilePath, "utf8")).trim();
      if (!token) throw new Error("empty token");
      return token;
    } catch {
      throw new HttpError(500, "云端控制令牌文件不可读");
    }
  }

  private async callControl(
    pathname: string,
    init: RequestInit = {},
  ): Promise<unknown> {
    const token = await this.readToken();
    const res = await fetch(`${this.controlBaseUrl}${pathname}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(init.headers || {}),
      },
      signal: AbortSignal.timeout(8000),
    });
    const data: unknown = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg =
        data &&
        typeof data === "object" &&
        typeof (data as { error?: unknown }).error === "string"
          ? (data as { error: string }).error
          : `控制服务返回 HTTP ${res.status}`;
      throw new HttpError(res.status, msg);
    }
    return data;
  }

  private async callHelper(
    pathname: string,
    init: RequestInit = {},
  ): Promise<unknown> {
    if (!this.helperBaseUrl) {
      throw new HttpError(
        501,
        "当前云端容器尚未挂载白名单与备份辅助内网通道",
      );
    }
    const token = await this.readToken();
    const res = await fetch(`${this.helperBaseUrl}${pathname}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
      signal: AbortSignal.timeout(8000),
    });
    const data: unknown = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg =
        data &&
        typeof data === "object" &&
        typeof (data as { error?: unknown }).error === "string"
          ? (data as { error: string }).error
          : `运维辅助通道返回 HTTP ${res.status}`;
      throw new HttpError(res.status, msg);
    }
    return data;
  }

  async getOverview(): Promise<OpsOverview> {
    const [statusRaw, jobsRaw] = await Promise.all([
      this.callControl("/v1/status") as Promise<Record<string, unknown>>,
      this.callControl("/v1/jobs") as Promise<
        { jobs?: OpsJob[] } | OpsJob[]
      >,
    ]);
    const jobs = Array.isArray(jobsRaw)
      ? jobsRaw
      : Array.isArray(jobsRaw?.jobs)
        ? jobsRaw.jobs
        : [];
    const selectedRaw = statusRaw.selected;
    const selected: OpsTarget =
      selectedRaw === "java" || selectedRaw === "bedrock" ? selectedRaw : "off";
    const phaseRaw = statusRaw.phase;
    const phase: OpsOverview["phase"] =
      phaseRaw === "switching" || phaseRaw === "attention" ? phaseRaw : "idle";
    return {
      provider: "cloud",
      selected,
      phase,
      step: typeof statusRaw.step === "string" ? statusRaw.step : null,
      lastBackupAt:
        typeof statusRaw.lastBackupAt === "string"
          ? statusRaw.lastBackupAt
          : null,
      jobs: jobs.slice(0, 20),
    };
  }

  async submitJob(rawInput: unknown): Promise<OpsJob> {
    const input = createOpsJobInputSchema.parse(rawInput);
    const key = input.idempotencyKey || `web-${crypto.randomUUID()}`;
    const bodyPayload =
      input.operation === "switch"
        ? { operation: input.operation, target: input.target }
        : { operation: input.operation };
    const result = (await this.callControl("/v1/jobs", {
      method: "POST",
      headers: { "Idempotency-Key": key },
      body: JSON.stringify(bodyPayload),
    })) as { job?: OpsJob } & Partial<OpsJob>;
    if (result.job) return result.job;
    return {
      id: String(result.id || key),
      operation: input.operation,
      target: input.target ?? null,
      state: result.state || "accepted",
      step: result.step ?? null,
      message: result.message ?? null,
      createdAt: result.createdAt || new Date().toISOString(),
      updatedAt: result.updatedAt || new Date().toISOString(),
    };
  }

  async getWhitelist() {
    const res = (await this.callHelper("/v1/whitelist")) as {
      enabled: boolean;
      players: WhitelistEntry[];
    };
    return {
      ...res,
      ownerPlayer: resolveOwnerWhitelistPlayer(),
    };
  }

  async addWhitelist(rawInput: unknown): Promise<WhitelistEntry[]> {
    const input = addWhitelistInputSchema.parse(rawInput);
    const res = (await this.callHelper("/v1/whitelist", {
      method: "POST",
      body: JSON.stringify(input),
    })) as { players: WhitelistEntry[] };
    return res.players;
  }

  async removeWhitelist(playerName: string): Promise<WhitelistEntry[]> {
    const clean = playerName.trim();
    if (!/^[A-Za-z0-9_]{3,16}$/.test(clean)) {
      throw new HttpError(400, "无效的 Minecraft 玩家名");
    }
    const owner = resolveOwnerWhitelistPlayer();
    if (isProtectedWhitelistPlayer(clean, owner)) {
      throw new HttpError(403, `管理员「${owner}」不可移出白名单`);
    }
    const res = (await this.callHelper(
      `/v1/whitelist/${encodeURIComponent(clean)}`,
      { method: "DELETE" },
    )) as { players: WhitelistEntry[] };
    return res.players;
  }

  async getBackups() {
    return (await this.callHelper("/v1/backups")) as {
      backups: BackupEntry[];
      keepLatest: number;
    };
  }

  async pinBackup(rawInput: unknown): Promise<BackupEntry> {
    const input = pinBackupInputSchema.parse(rawInput);
    const res = (await this.callHelper("/v1/backups/pin", {
      method: "POST",
      body: JSON.stringify(input),
    })) as { backup: BackupEntry };
    return res.backup;
  }
}

/** 按当前环境变量装配运维适配层（未显式启用 cloud 时一律返回零凭据的本地沙盒）。 */
export function createOpsProvider(): ServerOpsProvider {
  if (process.env.OPS_PROVIDER === "cloud") {
    const controlUrl = process.env.CLOUD_CONTROL_URL?.trim();
    const tokenFile = process.env.CLOUD_CONTROL_TOKEN_FILE?.trim();
    if (!controlUrl || !tokenFile) {
      throw new Error(
        "OPS_PROVIDER=cloud 需要同时配置 CLOUD_CONTROL_URL 与 CLOUD_CONTROL_TOKEN_FILE",
      );
    }
    return new CloudControlOpsProvider(
      controlUrl.replace(/\/+$/, ""),
      tokenFile,
      process.env.CLOUD_OPS_HELPER_URL?.trim()?.replace(/\/+$/, ""),
    );
  }
  return new MockServerOpsProvider();
}
