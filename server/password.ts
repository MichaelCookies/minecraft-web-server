import crypto from "node:crypto";

/** 使用 scrypt 计算密码摘要，输出 base64url 文本。 */
function passwordHash(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 32).toString("base64url");
}

/** 生成随机盐并返回新密码的盐与摘要。 */
export function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString("base64url");
  return { salt, hash: passwordHash(password, salt) };
}

/** 以恒定时间比较密码摘要，避免时序侧信道。 */
export function verifyPassword(
  password: string,
  salt: string,
  expected: string,
): boolean {
  const actual = Buffer.from(passwordHash(password, salt));
  const target = Buffer.from(expected);
  return (
    actual.length === target.length && crypto.timingSafeEqual(actual, target)
  );
}
