import { z } from "zod";
export const serverIdSchema = z.enum(["java", "bedrock"]);
export const gameSchema = z.object({
  availability: z.enum(["ready", "standby", "starting", "unavailable"]),
  playersOnline: z.number().nullable(),
  maxPlayers: z.number().nullable(),
  version: z.string().nullable(),
  cpuPercent: z.number().nullable(),
  memoryUsedMiB: z.number().nullable(),
  memoryLimitMiB: z.number().nullable(),
});
export const snapshotSchema = z.object({
  schemaVersion: z.literal(1),
  collectedAt: z.string().datetime(),
  selected: z.enum(["java", "bedrock", "off"]).nullable(),
  target: z.enum(["java", "bedrock", "off"]).nullable(),
  phase: z.enum(["idle", "switching", "attention"]),
  step: z.string().nullable(),
  observation: z.literal("server"),
  games: z.object({ java: gameSchema, bedrock: gameSchema }),
});
export type Snapshot = z.infer<typeof snapshotSchema>;
export type ServerId = z.infer<typeof serverIdSchema>;
export const settingsSchema = z
  .object({
    activeTheme: z.string().min(1).max(40).default("ore-emerald"),
    activeVariant: z.enum(["dark", "light"]),
    source: z.enum(["live", "fixture"]),
    scenario: z.enum(["java", "bedrock", "switching", "stale", "error"]),
    pollSeconds: z.number().int().min(5).max(120),
    staleSeconds: z.number().int().min(10).max(600),
    allowClientTiming: z.boolean(),
  })
  .strict()
  .refine((value) => value.staleSeconds >= value.pollSeconds * 2, {
    path: ["staleSeconds"],
    message: "过期时长至少为采样间隔的两倍",
  });
export type Settings = z.infer<typeof settingsSchema>;
export const contentSchema = z
  .object({
    strings: z.record(z.string().regex(/^[a-z][\w.-]*$/), z.string().max(4000)),
  })
  .strict();
export type SiteContent = z.infer<typeof contentSchema>;
export const postSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9-]*$/),
    title: z.string().min(1).max(150),
    body: z.string().min(1).max(20000),
    date: z.string(),
    published: z.boolean(),
  })
  .strict();
export type Post = z.infer<typeof postSchema>;
export const layoutSchema = z
  .object({
    sections: z
      .array(
        z
          .object({
            id: z.string(),
            type: z.enum(["hero", "servers", "metrics", "announcements"]),
            visible: z.boolean(),
          })
          .strict(),
      )
      .max(12),
  })
  .strict()
  .refine(
    (value) =>
      new Set(value.sections.map((section) => section.id)).size ===
      value.sections.length,
    "组件实例 ID 不能重复",
  );
export type Layout = z.infer<typeof layoutSchema>;
export type Revisioned<T> = { revision: string; value: T };
export type Notice = {
  id: string;
  key: string;
  message: string;
  source: string;
  createdAt: string;
  lastAt: string;
  count: number;
  acknowledged: boolean;
  delivery: "recorded";
};

/** 构造指定场景的演示快照，供无真实服务器数据时使用。 */
export function fixture(
  scenario: Settings["scenario"],
  now = new Date(),
): Snapshot {
  const idle = {
    availability: "standby" as const,
    playersOnline: null,
    maxPlayers: 5,
    version: null,
    cpuPercent: null,
    memoryUsedMiB: null,
    memoryLimitMiB: null,
  };
  const active = {
    availability: "ready" as const,
    playersOnline: 2,
    maxPlayers: 5,
    version: "1.20.1",
    cpuPercent: 6.2,
    memoryUsedMiB: 2180,
    memoryLimitMiB: 5376,
  };
  const data: Snapshot = {
    schemaVersion: 1,
    collectedAt: now.toISOString(),
    selected: "java",
    target: null,
    phase: "idle",
    step: null,
    observation: "server",
    games: { java: active, bedrock: { ...idle } },
  };
  if (scenario === "bedrock") {
    data.selected = "bedrock";
    data.games = {
      java: { ...idle },
      bedrock: {
        ...active,
        version: "1.26.52",
        memoryLimitMiB: 2048,
        memoryUsedMiB: 360,
      },
    };
  }
  if (scenario === "switching") {
    data.phase = "switching";
    data.target = "bedrock";
    data.step = "starting";
    data.games.java = { ...idle };
    data.games.bedrock = { ...idle, availability: "starting" };
  }
  if (scenario === "stale")
    data.collectedAt = new Date(now.getTime() - 86400000).toISOString();
  if (scenario === "error") {
    data.phase = "attention";
    data.games.java = { ...idle, availability: "unavailable" };
  }
  return data;
}
