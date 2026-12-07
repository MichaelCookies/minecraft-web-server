let token: string | null = null;

/** 携带 HTTP 状态码的 API 错误，details 存放服务端返回的问题明细。 */
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public details?: unknown,
  ) {
    super(message);
  }
}

/**
 * 提取面向终端用户的安全提示语：仅透传明确的 ApiError 业务文案，
 * 拦截 TypeError 等运行时内部异常防止向前端页面外泄。
 */
export function toUserMessage(
  error: unknown,
  fallback = "操作未能完成，请稍后重试",
): string {
  if (error instanceof ApiError && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

/** 获取（并按需向 /api/session 申请）写操作令牌。 */
export async function getWorkspaceToken(
  signal?: AbortSignal,
  forceRefresh = false,
): Promise<string> {
  if (forceRefresh) {
    token = null;
  }
  if (!token) {
    token = (await api<{ token: string }>("/api/session", { signal })).token;
  }
  return token;
}

export interface RawRequestOptions {
  method?: string;
  rawBody?: BodyInit;
  headers?: Record<string, string>;
  credentials?: RequestCredentials;
  signal?: AbortSignal;
  statusMessages?: Partial<Record<number, string>>;
  parseErrorMessage?: string;
}

function isInvalidWorkspaceToken(
  status: number,
  details: unknown,
): boolean {
  return (
    status === 403 &&
    typeof details === "object" &&
    details !== null &&
    (details as { code?: string }).code === "INVALID_WORKSPACE_TOKEN"
  );
}

/**
 * 统一底层 HTTP 请求管道（复用于 JSON API 与原始二进制流上传）。
 *
 * - 非 GET 请求自动附带 x-workspace-token；
 * - 后端重启导致写令牌失效（403 INVALID_WORKSPACE_TOKEN）时自动重签并透明重试一次；
 * - 401 响应统一派发 auth-expired 事件。
 */
export async function request<T>(
  path: string,
  options: RawRequestOptions = {},
  retried = false,
): Promise<T> {
  const method = options.method || "GET";
  const writeToken =
    method !== "GET"
      ? await getWorkspaceToken(options.signal, retried)
      : null;

  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: options.credentials ?? "include",
      signal: options.signal,
      headers: {
        ...options.headers,
        ...(writeToken ? { "x-workspace-token": writeToken } : {}),
      },
      body: options.rawBody,
    });
  } catch (error: unknown) {
    if (
      (error instanceof DOMException && error.name === "AbortError") ||
      (typeof error === "object" &&
        error !== null &&
        (error as { name?: string }).name === "AbortError")
    ) {
      throw error;
    }
    throw new ApiError("网络连接异常，请稍后重试", 0);
  }

  const text = await response.text();
  let data: { error?: string; issues?: unknown; details?: unknown } | null =
    null;
  let parsedOk = true;
  if (text) {
    try {
      data = JSON.parse(text) as {
        error?: string;
        issues?: unknown;
        details?: unknown;
      };
    } catch {
      parsedOk = false;
    }
  }

  if (
    method !== "GET" &&
    !retried &&
    isInvalidWorkspaceToken(response.status, data?.details)
  ) {
    return request<T>(path, options, true);
  }

  if (response.status === 401 && typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("auth-expired"));
  }

  if (!response.ok) {
    const message =
      data?.error ||
      options.statusMessages?.[response.status] ||
      (parsedOk ? "请求失败" : options.parseErrorMessage || "请求失败");
    throw new ApiError(
      message,
      response.status,
      data?.issues || data?.details,
    );
  }

  if (!parsedOk) {
    throw new ApiError(
      options.parseErrorMessage || "服务返回了无法读取的内容",
      response.status,
    );
  }

  return (data ?? {}) as T;
}

/** 发起 JSON API 请求并返回解析后的数据。 */
export async function api<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    headers?: Record<string, string>;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  return request<T>(path, {
    method: options.method,
    signal: options.signal,
    headers: {
      ...options.headers,
      ...(options.body !== undefined
        ? { "Content-Type": "application/json" }
        : {}),
    },
    rawBody:
      options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

/** 触发浏览器下载，将数据保存为指定名称与类型的文件。 */
export function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
