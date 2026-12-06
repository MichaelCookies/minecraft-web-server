import type { SiteContent, ServerId, Snapshot, Post } from "./models";
export type ServerDefinition = {
  id: ServerId;
  name: string;
  description: string;
  address: string;
  guide: string;
};
export type ServerViewModel = ServerDefinition & {
  state: "ready" | "standby" | "starting" | "unavailable" | "unknown";
  statusLabel: string;
  versionLabel: string;
  playersLabel: string | null;
};
export type VersionInfo = {
  /** 查询到的最新基岩正式版 */
  bedrock: string | null;
  /** 服务器运行记录里出现过的最新基岩版 */
  observedBedrock: string | null;
};
const emptyVersions: VersionInfo = { bedrock: null, observedBedrock: null };
/** 按段比较两个点分版本号，返回负数、零或正数。 */
export function compareVersions(a: string, b: string) {
  const left = a.split(".").map((part) => parseInt(part, 10) || 0),
    right = b.split(".").map((part) => parseInt(part, 10) || 0);
  for (let index = 0; index < Math.max(left.length, right.length); index++) {
    const diff = (left[index] || 0) - (right[index] || 0);
    if (diff) return diff;
  }
  return 0;
}
/** 从站点文案中取出指定服务器的名称、描述、地址与攻略。 */
export function serverDefinition(
  id: ServerId,
  content: SiteContent,
): ServerDefinition {
  const get = (key: string) => content.strings[`server.${id}.${key}`] || "";
  return {
    id,
    name: get("name"),
    description: get("description"),
    address: get("address"),
    guide: get("guide"),
  };
}
/**
 * 由采样快照推导运行时状态。
 *
 * 快照缺失或超过过期时长时视为过期；过期时 running 为 null。
 */
export function deriveRuntime(
  snapshot: Snapshot | null,
  now: number,
  staleSeconds: number,
) {
  const age = snapshot ? now - Date.parse(snapshot.collectedAt) : Infinity;
  const stale = !snapshot || !Number.isFinite(age) || age > staleSeconds * 1000;
  return {
    stale,
    preparing: !stale && snapshot?.phase === "switching",
    running: stale
      ? null
      : Object.values(snapshot!.games).find(
          (game) => game.availability === "ready",
        ) || null,
  };
}
/**
 * 由服务器定义与运行时快照推导视图模型。
 *
 * 状态与人数来自实时快照；基岩服版本缺省时回退到已查询到的最新正式版。
 */
export function deriveServer(
  definition: ServerDefinition,
  snapshot: Snapshot | null,
  now: number,
  staleSeconds: number,
  versions: VersionInfo = emptyVersions,
): ServerViewModel {
  const runtime = deriveRuntime(snapshot, now, staleSeconds),
    game = snapshot?.games[definition.id];
  const state = runtime.stale ? "unknown" : game?.availability || "unknown";
  const labels = {
    ready: "在线",
    standby: "待机",
    starting: "准备中",
    unavailable: "暂时不可用",
    unknown: "状态未知",
  };
  const version = !runtime.stale ? game?.version : null;
  const latestBedrock =
    (version && definition.id === "bedrock" ? version : null) ||
    versions.bedrock ||
    versions.observedBedrock;
  return {
    ...definition,
    state,
    statusLabel: labels[state],
    versionLabel: version
      ? definition.id === "bedrock"
        ? `正式版 ${version}`
        : `Fabric ${version}`
      : definition.id === "bedrock"
        ? latestBedrock
          ? `正式版 ${latestBedrock}`
          : // 基岩版版本查询不到时保持空白，不输出占位文案
            ""
        : "Fabric 1.20.1",
    playersLabel:
      state === "ready" && game?.playersOnline != null
        ? `${game.playersOnline}${game.maxPlayers != null ? `/${game.maxPlayers}` : ""} 人`
        : null,
  };
}
/** 筛出已发布公告，保持原有顺序。 */
export function publishedPosts(posts: Post[]) {
  return posts.filter((post) => post.published);
}
