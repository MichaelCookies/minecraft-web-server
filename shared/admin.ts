import { z } from "zod";
import type { ServerId } from "./models";

// ============================================================
// 1. 24h 运行历史采样契约（供 `/api/runtime/history` 与 `/servers` SVG 趋势图使用）
// ============================================================

export interface RuntimeHistoryPoint {
  collectedAt: string;
  activeServer: ServerId | "off" | null;
  playersOnline: number;
  maxPlayers: number;
  cpuPercent: number | null;
  memoryUsedMiB: number | null;
  memoryLimitMiB: number | null;
}

// ============================================================
// 2. 账号管理与审计契约
// ============================================================

export interface AccountSummary {
  id: string;
  username: string;
  role: "user" | "admin";
  disabled: boolean;
  mustChangePassword: boolean;
  createdAt: string;
  updatedAt: string;
}

export const createAccountInputSchema = z
  .object({
    username: z
      .string()
      .trim()
      .regex(
        /^[A-Za-z0-9_.-]{3,32}$/,
        "用户名需为 3-32 位字母、数字、下划线、点或连字符",
      ),
    role: z.enum(["user", "admin"]),
    initialPassword: z
      .string()
      .min(12, "初始密码至少需要 12 个字符")
      .max(128, "密码长度超出上限"),
  })
  .strict();

export type CreateAccountInput = z.infer<typeof createAccountInputSchema>;

export const updateAccountInputSchema = z
  .object({
    role: z.enum(["user", "admin"]).optional(),
    disabled: z.boolean().optional(),
  })
  .strict()
  .refine((val) => val.role !== undefined || val.disabled !== undefined, {
    message: "至少需要提供一项要修改的属性",
  });

export type UpdateAccountInput = z.infer<typeof updateAccountInputSchema>;

export const resetPasswordInputSchema = z
  .object({
    initialPassword: z
      .string()
      .min(12, "重置密码至少需要 12 个字符")
      .max(128, "密码长度超出上限"),
  })
  .strict();

export type AuditActorRole = "admin" | "user" | "system";

export interface AuditEntry {
  id: number;
  accountId: string | null;
  username: string | null;
  actorRole: AuditActorRole;
  action: string;
  details: unknown;
  createdAt: string;
}

// ============================================================
// 3. 游戏服受控运维适配层契约（本地 Mock 沙盒 / 云端内网控制通道共用）
// ============================================================

export const opsOperationSchema = z.enum([
  "switch",
  "restart",
  "maintain",
  "refresh-status",
]);
export type OpsOperation = z.infer<typeof opsOperationSchema>;

export const opsTargetSchema = z.enum(["java", "bedrock", "off"]);
export type OpsTarget = z.infer<typeof opsTargetSchema>;

export const createOpsJobInputSchema = z
  .object({
    operation: opsOperationSchema,
    target: opsTargetSchema.optional(),
    idempotencyKey: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{8,128}$/, "幂等键需为 8-128 位字母、数字、横线或下划线")
      .optional(),
  })
  .strict()
  .refine(
    (val) => (val.operation === "switch" ? val.target !== undefined : val.target === undefined),
    {
      message: "switch 操作必须指定 target（java/bedrock/off），其余操作不得携带 target",
    },
  );

export type CreateOpsJobInput = z.infer<typeof createOpsJobInputSchema>;

export type OpsJobState =
  | "accepted"
  | "running"
  | "succeeded"
  | "failed"
  | "interrupted";

export interface OpsJob {
  id: string;
  operation: OpsOperation;
  target: OpsTarget | null;
  state: OpsJobState;
  step: string | null;
  message: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OpsOverview {
  provider: "mock" | "cloud";
  selected: OpsTarget;
  phase: "idle" | "switching" | "attention";
  step: string | null;
  lastBackupAt: string | null;
  jobs: OpsJob[];
}

export interface WhitelistEntry {
  name: string;
  uuid?: string;
}

/** 默认受保护的服主管理员白名单游戏名（可通过环境变量 OPS_OWNER_PLAYER 覆盖）。 */
export const PROTECTED_WHITELIST_ADMIN = "ServerOwner";

export function isProtectedWhitelistPlayer(
  name: string,
  ownerPlayer: string = PROTECTED_WHITELIST_ADMIN,
): boolean {
  const cleanOwner = ownerPlayer.trim();
  if (!cleanOwner) return false;
  return name.trim().toLowerCase() === cleanOwner.toLowerCase();
}

export const addWhitelistInputSchema = z
  .object({
    name: z
      .string()
      .trim()
      .regex(
        /^[A-Za-z0-9_]{3,16}$/,
        "Minecraft 玩家名需为 3-16 位字母、数字或下划线",
      ),
  })
  .strict();

export interface BackupEntry {
  filename: string;
  world: "java" | "bedrock";
  sizeBytes: number;
  createdAt: string;
  pinned: boolean;
  label: string;
}

export const pinBackupInputSchema = z
  .object({
    filename: z
      .string()
      .trim()
      .regex(
        /^[A-Za-z0-9._-]{4,160}\.(tar\.gz|tgz|zip)$/,
        "无效的备份归档文件名",
      ),
    pinned: z.boolean(),
    label: z.string().trim().max(80).default(""),
  })
  .strict();

export type PinBackupInput = z.infer<typeof pinBackupInputSchema>;
