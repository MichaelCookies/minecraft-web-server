import { compareVersions } from "../shared/server-view";
import type { AppDatabase } from "./db";

type VersionEntry = {
  version_name?: unknown;
  beta?: unknown;
};

const VERSION_NAME = /^\d+\.\d+\.\d+(?:\.\d+)?$/;
const CACHE_MS = 6 * 60 * 60 * 1000;
const DEFAULT_URL =
  "https://raw.githubusercontent.com/minecraft-linux/mcpelauncher-versiondb/master/versions.json";

/** 从版本数据库条目中挑出最新的正式版（忽略 beta/预览版与异常命名）。 */
export function pickLatestStableVersion(data: unknown): string | null {
  if (!Array.isArray(data)) return null;
  let latest: string | null = null;
  for (const item of data as VersionEntry[]) {
    if (!item || item.beta === true) continue;
    const name = item.version_name;
    if (typeof name !== "string" || !VERSION_NAME.test(name)) continue;
    if (!latest || compareVersions(name, latest) > 0) latest = name;
  }
  return latest;
}

export class BedrockReleases {
  private cached: { version: string; at: number } | null = null;
  private pending: Promise<string | null> | null = null;
  constructor(
    private workspace: Pick<AppDatabase, "audit">,
    private url: string = process.env.BEDROCK_VERSIONS_URL || DEFAULT_URL,
  ) {}
  /** 返回查询到的最新基岩正式版本号。查询失败时回退到上一次缓存，无缓存时返回 null。 */
  async latest(): Promise<string | null> {
    if (this.cached && Date.now() - this.cached.at < CACHE_MS)
      return this.cached.version;
    if (!this.pending)
      this.pending = this.fetch().finally(() => {
        this.pending = null;
      });
    return this.pending;
  }
  private async fetch(): Promise<string | null> {
    try {
      const response = await fetch(this.url, {
        method: "GET",
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok)
        throw new Error("基岩版版本列表返回 " + response.status);
      const latest = pickLatestStableVersion(await response.json());
      if (!latest) throw new Error("基岩版版本列表没有可用条目");
      this.cached = { version: latest, at: Date.now() };
      return latest;
    } catch (error) {
      await this.workspace
        .audit(null, "bedrock_versions_error", {
          message: error instanceof Error ? error.message : String(error),
        })
        .catch(() => undefined);
      return this.cached?.version ?? null;
    }
  }
}
