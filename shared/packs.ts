import { z } from "zod";

/**
 * 仅允许空字符串或 http/https 绝对地址，阻断 `javascript:` / `data:` 协议注入。
 */
export const safeHttpUrlOrEmptySchema = z
  .string()
  .max(1000)
  .transform((val) => val.trim())
  .refine(
    (val) => val === "" || /^https?:\/\/[^\s/$.?#][^\s]*$/i.test(val),
    { message: "下载或网盘分享地址必须为有效的 http/https 链接，或留空" },
  );

export const distributionTypeSchema = z.enum(["netdisk", "direct"]);
export type DistributionType = z.infer<typeof distributionTypeSchema>;

/**
 * 单个整合包版本契约。
 *
 * 基础字段 `name / minecraft / loader / location` 与 `Micky Launcher` 的
 * `server-packs.json` 严格一致；其余网盘提取码与校验信息均为可选扩展字段。
 */
export const packVersionSchema = z
  .object({
    name: z.string().trim().min(1, "请填写版本名称").max(80),
    minecraft: z.string().trim().min(1, "请填写 Minecraft 版本").max(40),
    loader: z.string().trim().min(1, "请填写加载器版本").max(60),
    location: safeHttpUrlOrEmptySchema,
    distributionType: distributionTypeSchema.default("netdisk"),
    provider: z.string().trim().max(40).default(""),
    accessCode: z.string().trim().max(32).default(""),
    fileName: z.string().trim().max(160).default(""),
    sizeLabel: z.string().trim().max(40).default(""),
    sha256: z
      .string()
      .trim()
      .regex(/^([a-fA-F0-9]{64})?$/, "SHA-256 必须为 64 位十六进制字符或留空")
      .default(""),
    releasedAt: z.string().trim().max(32).default(""),
    changelog: z.string().max(2000).default(""),
  })
  .strict();

export type PackVersion = z.infer<typeof packVersionSchema>;

export const packEntrySchema = z
  .object({
    id: z
      .string()
      .trim()
      .regex(
        /^[a-z0-9][a-z0-9-]{0,63}$/,
        "整合包 ID 仅允许小写字母、数字和连字符",
      ),
    title: z.string().trim().min(1, "请填写整合包标题").max(120),
    description: z.string().max(1000).default(""),
    author: z.string().trim().min(1, "请填写维护者名称").max(80),
    versions: z.array(packVersionSchema).max(50),
  })
  .strict();

export type PackEntry = z.infer<typeof packEntrySchema>;

export const launcherReleaseSchema = z
  .object({
    version: z.string().trim().max(40).default(""),
    url: safeHttpUrlOrEmptySchema.default(""),
    distributionType: distributionTypeSchema.default("netdisk"),
    provider: z.string().trim().max(40).default(""),
    accessCode: z.string().trim().max(32).default(""),
    fileName: z.string().trim().max(160).default(""),
    sizeLabel: z.string().trim().max(40).default(""),
    sha256: z
      .string()
      .trim()
      .regex(/^([a-fA-F0-9]{64})?$/, "SHA-256 必须为 64 位十六进制字符或留空")
      .default(""),
    notes: z.string().max(1000).default(""),
  })
  .strict();

export type LauncherRelease = z.infer<typeof launcherReleaseSchema>;

export const packCatalogSchema = z
  .object({
    packs: z.array(packEntrySchema).max(20),
    launcher: launcherReleaseSchema.default({
      version: "",
      url: "",
      distributionType: "netdisk",
      provider: "",
      accessCode: "",
      fileName: "",
      sizeLabel: "",
      sha256: "",
      notes: "",
    }),
  })
  .strict()
  .refine(
    (doc) => new Set(doc.packs.map((item) => item.id)).size === doc.packs.length,
    { path: ["packs"], message: "整合包 ID 不能重复" },
  );

export type PackCatalogDocument = z.infer<typeof packCatalogSchema>;

export const defaultPackCatalog: PackCatalogDocument = {
  packs: [
    {
      id: "java-main-pack",
      title: "Java服客户端整合包",
      description: "对应 Java服当前运行的模组客户端整合包。",
      author: "Server Team",
      versions: [
        {
          name: "1.20.1 基础包",
          minecraft: "1.20.1",
          loader: "Fabric 0.19.5",
          location: "",
          distributionType: "netdisk",
          provider: "网盘分享",
          accessCode: "",
          fileName: "Server-Modpack-1.20.1.zip",
          sizeLabel: "",
          sha256: "",
          releasedAt: "2026-12-06",
          changelog: "客户端联机基础模组包示例。",
        },
      ],
    },
  ],
  launcher: {
    version: "1.0.0",
    url: "",
    distributionType: "netdisk",
    provider: "网盘分享",
    accessCode: "",
    fileName: "Launcher-Windows-x64.zip",
    sizeLabel: "",
    sha256: "",
    notes: "支持一键导入整合包与本地实例管理。",
  },
};

/** 取出当前首个配置了有效下载/分享地址的主整合包及最新版本。 */
export function resolvePrimaryPackDownload(
  catalog: PackCatalogDocument | null | undefined,
): { pack: PackEntry; version: PackVersion } | null {
  if (!catalog) return null;
  for (const pack of catalog.packs) {
    for (const version of pack.versions) {
      if (version.location.trim()) {
        return { pack, version };
      }
    }
  }
  return null;
}
