import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";

/** 解析单行 .env 文本为键值对，不合法或注释行返回 null。 */
function parseEnvLine(rawLine) {
  const line = rawLine.trim();
  if (!line || line.startsWith("#")) return null;
  const cleaned = line.startsWith("export ") ? line.slice(7).trim() : line;
  const separator = cleaned.indexOf("=");
  if (separator <= 0) return null;
  const key = cleaned.slice(0, separator).trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) return null;

  let value = cleaned.slice(separator + 1).trim();
  if (
    (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
    (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
  ) {
    const quote = value[0];
    value = value.slice(1, -1);
    if (quote === '"') {
      value = value.replace(/\\n/g, "\n").replace(/\\r/g, "\r");
    }
  } else {
    const commentIndex = value.search(/\s+#/);
    if (commentIndex !== -1) {
      value = value.slice(0, commentIndex).trimEnd();
    }
  }
  return [key, value];
}

/**
 * 读取根目录 .env 与 .env.local 的键值对（不修改文件，不覆盖显式环境变量）。
 */
export function readLocalEnvFiles(cwd = process.cwd()) {
  const merged = {};
  for (const filename of [".env", ".env.local"]) {
    const filePath = path.resolve(cwd, filename);
    if (!fs.existsSync(filePath)) continue;
    const content = fs.readFileSync(filePath, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
      const parsed = parseEnvLine(rawLine);
      if (!parsed) continue;
      const [key, value] = parsed;
      if (merged[key] === undefined) merged[key] = value;
    }
  }
  return merged;
}

/**
 * 将 .env / .env.local 中未在 process.env 定义的变量写入当前进程环境。
 */
export function applyLocalEnv(cwd = process.cwd()) {
  const fileEnv = readLocalEnvFiles(cwd);
  for (const [key, value] of Object.entries(fileEnv)) {
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
  return fileEnv;
}

/** 探测 TCP 端口是否正在监听。 */
export function testTcpPort(host, port, timeoutMs = 800) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
  });
}

function findMysqldExecutable() {
  const explicit = process.env.MYSQLD_PATH?.trim();
  if (explicit && fs.existsSync(explicit)) {
    return path.resolve(explicit);
  }

  const exeName = process.platform === "win32" ? "mysqld.exe" : "mysqld";
  const pathEntries = (process.env.PATH || "")
    .split(path.delimiter)
    .map((item) => item.trim())
    .filter(Boolean);
  for (const dir of pathEntries) {
    const candidate = path.join(dir, exeName);
    if (fs.existsSync(candidate)) return candidate;
  }

  const known =
    process.platform === "win32"
      ? [
          "C:\\Program Files\\MySQL\\MySQL Server 8.4\\bin\\mysqld.exe",
          "C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysqld.exe",
        ]
      : [
          "/usr/sbin/mysqld",
          "/usr/local/bin/mysqld",
          "/opt/homebrew/opt/mysql/bin/mysqld",
          "/opt/homebrew/bin/mysqld",
        ];
  for (const candidate of known) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function readLogTail(filePath, lines = 20) {
  if (!fs.existsSync(filePath)) return "";
  const content = fs.readFileSync(filePath, "utf8").trim();
  if (!content) return "";
  return content.split(/\r?\n/).slice(-lines).join("\n");
}

function isProcessAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error && error.code === "EPERM";
  }
}

/**
 * 确保开发或集成测试所需的 MySQL 可用，返回应注入子进程的数据库环境变量。
 */
export async function ensureLocalMysql(cwd = process.cwd()) {
  const fileEnv = readLocalEnvFiles(cwd);
  const effective = { ...fileEnv, ...process.env };
  const hasExplicitHost =
    effective.MYSQL_HOST !== undefined && effective.MYSQL_HOST !== "";
  const hasExplicitPort =
    effective.MYSQL_PORT !== undefined && effective.MYSQL_PORT !== "";

  if (hasExplicitHost || hasExplicitPort) {
    const host = effective.MYSQL_HOST || "127.0.0.1";
    const port = Number(effective.MYSQL_PORT || 3306);
    const reachable = await testTcpPort(host, port, 1500);
    if (!reachable) {
      throw new Error(
        `无法连接显式配置的 MySQL (${host}:${port})。请确认数据库服务已启动，或检查 .env / .env.local 中的 MYSQL_HOST 与 MYSQL_PORT。`,
      );
    }
    console.log(`[db] 使用外部 MySQL (${host}:${port})`);
    const externalEnv = {
      MYSQL_HOST: host,
      MYSQL_PORT: String(port),
    };
    if (effective.MYSQL_USER !== undefined)
      externalEnv.MYSQL_USER = effective.MYSQL_USER;
    if (effective.MYSQL_PASSWORD !== undefined)
      externalEnv.MYSQL_PASSWORD = effective.MYSQL_PASSWORD;
    if (effective.MYSQL_DATABASE !== undefined)
      externalEnv.MYSQL_DATABASE = effective.MYSQL_DATABASE;
    if (effective.MYSQL_AUTO_CREATE_DATABASE !== undefined)
      externalEnv.MYSQL_AUTO_CREATE_DATABASE =
        effective.MYSQL_AUTO_CREATE_DATABASE;
    return externalEnv;
  }

  const dbEnv = {
    MYSQL_HOST: "127.0.0.1",
    MYSQL_PORT: "3307",
    MYSQL_USER: effective.MYSQL_USER ?? "root",
    MYSQL_PASSWORD: effective.MYSQL_PASSWORD ?? "",
    MYSQL_AUTO_CREATE_DATABASE: effective.MYSQL_AUTO_CREATE_DATABASE ?? "1",
  };
  if (effective.MYSQL_DATABASE !== undefined) {
    dbEnv.MYSQL_DATABASE = effective.MYSQL_DATABASE;
  }

  const localDir = path.resolve(cwd, ".local");
  const dataDir = effective.MYSQL_DATA_DIR
    ? path.resolve(cwd, effective.MYSQL_DATA_DIR)
    : path.join(localDir, "mysql-data");
  const pidFile = path.join(dataDir, "dev-mysql.pid");
  const errLog = path.join(dataDir, "dev-mysql.err");
  const processFile = path.join(localDir, "mysql-process.json");

  if (await testTcpPort("127.0.0.1", 3307, 800)) {
    console.log("[db] 复用已运行的本地 MySQL (127.0.0.1:3307)");
    return dbEnv;
  }

  const mysqldPath = findMysqldExecutable();
  if (!mysqldPath) {
    throw new Error(
      "找不到 mysqld 可执行文件。请安装 MySQL 8，或设置环境变量 MYSQLD_PATH 指向 mysqld，或配置 .env.local 连接外部库，或运行 npm run db:docker:up。",
    );
  }

  fs.mkdirSync(localDir, { recursive: true });
  fs.mkdirSync(dataDir, { recursive: true });

  if (!fs.existsSync(path.join(dataDir, "mysql"))) {
    console.log(`[db] 初始化本地 MySQL 数据目录：${dataDir}`);
    const baseDir = path.dirname(path.dirname(mysqldPath));
    const init = spawnSync(
      mysqldPath,
      [
        "--initialize-insecure",
        `--basedir=${baseDir}`,
        `--datadir=${dataDir}`,
        "--console",
      ],
      { stdio: "inherit" },
    );
    if (init.error || init.status !== 0) {
      throw new Error(
        `本地 MySQL 数据目录初始化失败：${init.error?.message || `退出码 ${init.status}`}`,
      );
    }
  }

  const args = [
    `--datadir=${dataDir}`,
    "--port=3307",
    "--bind-address=127.0.0.1",
    "--skip-log-bin",
    "--max-allowed-packet=64M",
    `--log-error=${errLog}`,
    `--pid-file=${pidFile}`,
  ];
  const child = spawn(mysqldPath, args, {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  });
  child.unref();

  fs.writeFileSync(
    processFile,
    JSON.stringify({ pid: child.pid, dataDir, port: 3307 }, null, 2),
    "utf8",
  );

  const deadline = Date.now() + 30_000;
  let ready = await testTcpPort("127.0.0.1", 3307, 500);
  while (!ready && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    ready = await testTcpPort("127.0.0.1", 3307, 500);
  }
  if (!ready) {
    const tail = readLogTail(errLog);
    throw new Error(
      `本地 MySQL 启动超时 (127.0.0.1:3307)。${tail ? `\n错误日志末尾：\n${tail}` : `请检查 ${errLog}`}`,
    );
  }

  console.log("[db] 本地 MySQL 已就绪 (127.0.0.1:3307)");
  return dbEnv;
}

/**
 * 停止本地托管的 mysqld 实例并清理进程记录。
 */
export async function stopLocalMysql(cwd = process.cwd()) {
  const fileEnv = readLocalEnvFiles(cwd);
  const effective = { ...fileEnv, ...process.env };
  const localDir = path.resolve(cwd, ".local");
  const dataDir = effective.MYSQL_DATA_DIR
    ? path.resolve(cwd, effective.MYSQL_DATA_DIR)
    : path.join(localDir, "mysql-data");
  const pidFile = path.join(dataDir, "dev-mysql.pid");
  const processFile = path.join(localDir, "mysql-process.json");

  let pid = null;
  if (fs.existsSync(pidFile)) {
    const parsed = Number(fs.readFileSync(pidFile, "utf8").trim());
    if (Number.isInteger(parsed) && parsed > 0) pid = parsed;
  }
  if (!pid && fs.existsSync(processFile)) {
    try {
      const record = JSON.parse(fs.readFileSync(processFile, "utf8"));
      const parsed = Number(record?.pid);
      if (Number.isInteger(parsed) && parsed > 0) pid = parsed;
    } catch {
      // 忽略损坏的记录文件
    }
  }

  if (!pid) {
    console.log("[db] 未找到运行中的本地 MySQL PID 记录。");
    fs.rmSync(processFile, { force: true });
    return;
  }

  if (!isProcessAlive(pid)) {
    console.log(`[db] 本地 MySQL 进程 (${pid}) 已结束。`);
    fs.rmSync(processFile, { force: true });
    return;
  }

  try {
    process.kill(pid, "SIGTERM");
  } catch (error) {
    throw new Error(
      `停止本地 MySQL (${pid}) 失败：${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (!(await testTcpPort("127.0.0.1", 3307, 300))) break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }

  fs.rmSync(processFile, { force: true });
  console.log(`[db] 本地 MySQL 已停止 (PID ${pid})。`);
}
