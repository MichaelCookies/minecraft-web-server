import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);

/**
 * 解析本地已安装包的 bin JS 入口路径，缺失时立即输出提示并非 0 退出。
 */
export function resolvePkgBin(pkgName, binName) {
  let pkgJsonPath;
  try {
    pkgJsonPath = require.resolve(`${pkgName}/package.json`);
  } catch {
    console.error(
      `缺少依赖包 "${pkgName}"，请先在项目根目录执行 pnpm install 后重试。`,
    );
    process.exit(1);
  }
  const pkgDir = path.dirname(pkgJsonPath);
  const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8"));
  const target =
    typeof pkg.bin === "string"
      ? pkg.bin
      : pkg.bin?.[binName || pkgName] || Object.values(pkg.bin || {})[0];
  if (!target) {
    console.error(
      `依赖包 "${pkgName}" 未声明可用可执行入口 "${binName || pkgName}"。`,
    );
    process.exit(1);
  }
  const resolved = path.resolve(pkgDir, target);
  if (!fs.existsSync(resolved)) {
    console.error(
      `依赖包 "${pkgName}" 入口文件不存在：${resolved}。请执行 pnpm install 修复。`,
    );
    process.exit(1);
  }
  return resolved;
}

/**
 * 解析本地已安装包的 ESM 导入 URL（供 `node --import` 使用），缺失时立即报错退出。
 */
export function resolvePkgImport(pkgName) {
  try {
    return pathToFileURL(require.resolve(pkgName)).href;
  } catch {
    console.error(
      `缺少依赖包 "${pkgName}"，请先在项目根目录执行 pnpm install 后重试。`,
    );
    process.exit(1);
  }
}
