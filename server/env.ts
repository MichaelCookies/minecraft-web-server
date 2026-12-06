import fs from "node:fs";
import path from "node:path";

/** 解析单行 .env 文本为键值对，不合法或注释行返回 null。 */
function parseEnvLine(rawLine: string): [string, string] | null {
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
 * 依次读取本地 .env 与 .env.local，并仅填充 process.env 中尚未定义的变量。
 *
 * 保证 Docker / CI / Shell 显式传入的环境变量始终拥有最高优先级。
 */
export function loadLocalEnv(cwd: string = process.cwd()): void {
  for (const filename of [".env", ".env.local"]) {
    const filePath = path.resolve(cwd, filename);
    if (!fs.existsSync(filePath)) continue;
    const content = fs.readFileSync(filePath, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
      const parsed = parseEnvLine(rawLine);
      if (!parsed) continue;
      const [key, value] = parsed;
      if (process.env[key] === undefined) {
        process.env[key] = value;
      }
    }
  }
}
