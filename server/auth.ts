import type { IncomingMessage } from "node:http";
import type { AppDatabase, Principal } from "./db";
import { HttpError } from "./errors";
import { cookieValue } from "./http-io";
import { verifyPassword } from "./password";

export type Role = "user" | "admin";

export class AuthService {
  constructor(private readonly database: AppDatabase) {}

  /** 从请求头解析会话 Cookie 值。 */
  private cookie(req: Pick<IncomingMessage, "headers">) {
    return cookieValue(req as IncomingMessage, "mvp_session");
  }

  /** 返回请求对应的登录主体，未登录时返回 null。 */
  async principal(req: Pick<IncomingMessage, "headers">) {
    return this.database.principal(this.cookie(req));
  }

  /**
   * 校验请求满足指定角色要求，返回登录主体。
   *
   * 未登录、角色不足或存在待完成的首次密码设置时抛出对应 HttpError。
   */
  async require(
    req: Pick<IncomingMessage, "headers">,
    role: Role = "user",
    allowPasswordChange = false,
  ): Promise<Principal> {
    const principal = await this.principal(req);
    if (!principal) throw new HttpError(401, "登录状态已失效，请重新登录");
    if (role === "admin" && principal.role !== "admin")
      throw new HttpError(403, "当前账号没有管理员权限");
    if (principal.mustChangePassword && !allowPasswordChange)
      throw new HttpError(403, "请先完成首次密码设置");
    return principal;
  }

  /**
   * 校验账号密码并创建会话。
   *
   * 账号不存在、已停用或密码不匹配时抛出 401 HttpError；
   * 成功时返回会话令牌与登录主体。
   */
  async login(username: string, password: string) {
    const account = await this.database.account(username);
    if (
      !account ||
      account.disabled ||
      !verifyPassword(password, account.salt, account.password_hash)
    )
      throw new HttpError(401, "账号或密码不正确");
    const token = await this.database.createSession(account.id);
    await this.database.audit(account.id, "login");
    return {
      token,
      principal: {
        accountId: account.id,
        username: account.username,
        role: account.role,
        mustChangePassword: !!account.must_change_password,
      } satisfies Principal,
    };
  }

  /** 更新指定主体的密码，并使其当前会话之外的登录状态失效。 */
  async changePassword(
    req: Pick<IncomingMessage, "headers">,
    principal: Principal,
    password: string,
  ) {
    await this.database.changePassword(
      principal.accountId,
      password,
      this.cookie(req),
    );
  }

  /** 注销请求对应的会话，并记录退出登录审计事件。 */
  async logout(req: Pick<IncomingMessage, "headers">) {
    const token = this.cookie(req);
    const current = await this.database.principal(token);
    await this.database.deleteSession(token);
    if (current) {
      await this.database.audit(current.accountId, "logout");
    }
  }
}
