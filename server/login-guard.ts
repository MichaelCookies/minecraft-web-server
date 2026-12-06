import type { IncomingMessage } from "node:http";

/** 统计窗口长度：5 分钟。 */
const WINDOW_MS = 5 * 60 * 1000;

/** 窗口内允许的最大失败次数，超过即锁定。 */
const FAILURE_LIMIT = 5;

/** 锁定时长：10 分钟。 */
const LOCK_MS = 10 * 60 * 1000;

/** 内存状态表最大容量，防止恶意随机账号名或扫描撑爆内存。 */
const MAX_STATES = 4096;

/** 单个来源（IP + 用户名）的失败与锁定状态。 */
interface GuardState {
  failures: number[];
  lockedUntil: number;
  lastSeenAt: number;
}

/**
 * 登录限流器，按可信客户端 IP + 用户名统计失败次数。
 *
 * 同一来源在 5 分钟内连续失败 5 次后锁定 10 分钟；内部维护容量上限与惰性清扫，防止内存泄漏。
 */
export class LoginGuard {
  private states = new Map<string, GuardState>();

  constructor(private readonly maxEntries = MAX_STATES) {}

  get size(): number {
    return this.states.size;
  }

  /** 清扫已过期且未锁定的陈旧记录；若仍超出容量上限则淘汰最早访问的记录。 */
  private prune(now: number): void {
    if (this.states.size < this.maxEntries) return;

    for (const [key, state] of this.states) {
      const lockActive = state.lockedUntil > now;
      const hasRecentFailure = state.failures.some(
        (time) => now - time < WINDOW_MS,
      );
      if (!lockActive && !hasRecentFailure) {
        this.states.delete(key);
      }
    }

    while (this.states.size >= this.maxEntries) {
      const oldestKey = this.states.keys().next().value;
      if (oldestKey === undefined) break;
      this.states.delete(oldestKey);
    }
  }

  /** 返回该来源的剩余锁定秒数，大于 0 表示处于锁定状态。 */
  lockedSeconds(key: string, now = Date.now()): number {
    const state = this.states.get(key);
    if (!state || state.lockedUntil === 0) return 0;
    const remaining = state.lockedUntil - now;
    if (remaining <= 0) {
      if (state.failures.every((time) => now - time >= WINDOW_MS)) {
        this.states.delete(key);
      } else {
        state.lockedUntil = 0;
      }
      return 0;
    }
    return Math.ceil(remaining / 1000);
  }

  /** 记录一次登录失败；窗口内失败次数达到上限时触发锁定。 */
  recordFailure(key: string, now = Date.now()): void {
    if (!this.states.has(key)) {
      this.prune(now);
    }
    const existing = this.states.get(key);
    const failures = existing
      ? existing.failures.filter((time) => now - time < WINDOW_MS)
      : [];
    failures.push(now);

    let lockedUntil = existing?.lockedUntil ?? 0;
    let nextFailures = failures;
    if (failures.length >= FAILURE_LIMIT) {
      lockedUntil = now + LOCK_MS;
      nextFailures = [];
    }

    // 重新插入以维持 Map 的最近活跃顺序
    this.states.delete(key);
    this.states.set(key, {
      failures: nextFailures,
      lockedUntil,
      lastSeenAt: now,
    });
  }

  /** 登录成功后清除该来源的失败记录与锁定状态。 */
  clear(key: string): void {
    this.states.delete(key);
  }
}

/** 判断直连 Socket 地址是否来自受信任的本机回环或容器内网反代。 */
export function isTrustedProxyAddress(address: string | undefined): boolean {
  if (!address) return false;
  const normalized = address.startsWith("::ffff:")
    ? address.slice(7)
    : address;
  if (normalized === "127.0.0.1" || normalized === "::1") return true;
  if (normalized.startsWith("10.") || normalized.startsWith("192.168.")) {
    return true;
  }
  const match172 = /^172\.(\d{1,3})\./.exec(normalized);
  if (match172) {
    const second = Number(match172[1]);
    return second >= 16 && second <= 31;
  }
  return false;
}

/**
 * 安全提取真实客户端 IP：
 *
 * 1. 若请求并非来自受信任的本机/内网反代，完全忽略一切转发头，直接采用 TCP Socket 地址；
 * 2. 若来自受信任反代，优先读取反代覆写的 X-Real-IP；回退读取 X-Forwarded-For 时取链条末尾地址，
 *    防止外部客户端伪造前置 X-Forwarded-For 绕过限流。
 */
export function clientIp(
  req: Pick<IncomingMessage, "headers" | "socket">,
): string {
  const remote = req.socket?.remoteAddress || "";
  if (!isTrustedProxyAddress(remote)) {
    return remote;
  }

  const realIp = req.headers["x-real-ip"];
  if (typeof realIp === "string" && realIp.trim().length > 0) {
    return realIp.trim();
  }

  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim().length > 0) {
    const parts = forwarded
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      return parts[parts.length - 1];
    }
  }

  return remote;
}
