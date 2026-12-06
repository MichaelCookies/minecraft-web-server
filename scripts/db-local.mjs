import { ensureLocalMysql, stopLocalMysql } from "./lib/local-mysql.mjs";

const action = process.argv[2];

try {
  if (action === "start") {
    await ensureLocalMysql();
  } else if (action === "stop") {
    await stopLocalMysql();
  } else {
    console.error("用法：node scripts/db-local.mjs <start|stop>");
    process.exit(1);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
