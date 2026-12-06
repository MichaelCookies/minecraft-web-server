import readline from "node:readline/promises";
import { ensureLocalMysql } from "./lib/local-mysql.mjs";
import { AppDatabase } from "../server/db.ts";

/** 解析命令行中的 --password=... 或 --password <value> 参数。 */
function readPasswordArg(argv) {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--password=")) {
      return arg.slice("--password=".length);
    }
    if (arg === "--password") {
      if (i + 1 >= argv.length) {
        throw new Error("--password 参数缺少密码值");
      }
      return argv[i + 1];
    }
  }
  return null;
}

/** 交互式或通过参数获取并校验新管理员密码（至少 12 个字符）。 */
async function resolveNewPassword() {
  const fromArg = readPasswordArg(process.argv.slice(2));
  if (fromArg !== null) {
    if (fromArg.length < 12) {
      throw new Error("密码长度至少需要 12 个字符。");
    }
    return fromArg;
  }

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    const input = await rl.question(
      "请输入新的管理员密码（至少 12 个字符）：",
    );
    if (input.length < 12) {
      throw new Error("密码长度至少需要 12 个字符。");
    }
    return input;
  } finally {
    rl.close();
  }
}

async function main() {
  const dbEnv = await ensureLocalMysql(process.cwd());
  Object.assign(process.env, dbEnv);

  const newPassword = await resolveNewPassword();
  const targetUsername = process.env.ADMIN_USERNAME?.trim() || "admin";

  const database = new AppDatabase();
  await database.initialize();
  try {
    const account = await database.account(targetUsername);
    if (!account) {
      console.error(`未找到账号 "${targetUsername}"，无法重置密码。`);
      process.exitCode = 1;
      return;
    }
    if (account.disabled) {
      console.error(`账号 "${account.username}" 已被停用，无法重置密码。`);
      process.exitCode = 1;
      return;
    }
    await database.changePassword(account.id, newPassword);
    console.log(
      `已重置账号 "${account.username}" 的密码并清空全部历史会话。`,
    );
  } finally {
    await database.close();
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
