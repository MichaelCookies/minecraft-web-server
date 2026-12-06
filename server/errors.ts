/** 携带 HTTP 状态码的错误类型，由 API 层转换为对应响应。 */
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}
