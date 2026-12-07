import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { builtinModules } from "node:module";
import path from "node:path";
import test from "node:test";

const root = process.cwd();
const nodeBuiltinSet = new Set([
  ...builtinModules,
  ...builtinModules.map((name) => `node:${name}`),
]);

async function collectFiles(
  dir: string,
  extensions: string[],
): Promise<string[]> {
  const results: string[] = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await collectFiles(full, extensions)));
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results.sort();
}

function extractImports(source: string): Array<{ line: number; specifier: string }> {
  const matches: Array<{ line: number; specifier: string }> = [];
  const lines = source.split(/\r?\n/);
  const importRegex =
    /(?:import\s+(?:[\s\S]*?\s+from\s+)?|export\s+[\s\S]*?\s+from\s+|import\s*\(|require\s*\()\s*["']([^"']+)["']/g;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let match: RegExpExecArray | null;
    importRegex.lastIndex = 0;
    while ((match = importRegex.exec(line)) !== null) {
      matches.push({ line: i + 1, specifier: match[1] });
    }
  }
  return matches;
}

function rel(file: string): string {
  return path.relative(root, file).replace(/\\/g, "/");
}

function resolveRelativeTarget(fromFile: string, specifier: string): string | null {
  if (!specifier.startsWith(".")) return null;
  const resolved = path.resolve(path.dirname(fromFile), specifier);
  return path.relative(root, resolved).replace(/\\/g, "/");
}

test("zero Vuetify imports or template tags exist across codebase", async () => {
  const files = [
    ...(await collectFiles(path.join(root, "src"), [".ts", ".vue"])),
    ...(await collectFiles(path.join(root, "shared"), [".ts"])),
    ...(await collectFiles(path.join(root, "server"), [".ts"])),
    path.join(root, "vite.config.ts"),
  ];
  const violations: string[] = [];

  for (const file of files) {
    const content = await fs.readFile(file, "utf8");
    for (const imp of extractImports(content)) {
      if (
        imp.specifier === "vuetify" ||
        imp.specifier.startsWith("vuetify/") ||
        imp.specifier === "vite-plugin-vuetify"
      ) {
        violations.push(`${rel(file)}:${imp.line} imports "${imp.specifier}"`);
      }
    }
    if (file.endsWith(".vue")) {
      const lines = content.split(/\r?\n/);
      lines.forEach((line, index) => {
        if (/<V[A-Z]|<v-/.test(line)) {
          violations.push(`${rel(file)}:${index + 1} uses Vuetify tag: ${line.trim()}`);
        }
      });
    }
  }

  assert.deepEqual(violations, [], `Vuetify leakage detected:\n${violations.join("\n")}`);
});

test("zero SFC <style> blocks exist in src/**/*.vue", async () => {
  const vueFiles = await collectFiles(path.join(root, "src"), [".vue"]);
  const violations: string[] = [];

  for (const file of vueFiles) {
    const content = await fs.readFile(file, "utf8");
    const lines = content.split(/\r?\n/);
    lines.forEach((line, index) => {
      if (/<style[\s>]/i.test(line)) {
        violations.push(`${rel(file)}:${index + 1} contains <style> block`);
      }
    });
  }

  assert.deepEqual(violations, [], `SFC <style> blocks forbidden:\n${violations.join("\n")}`);
});

test("shared/ never imports src/, server/, or Node built-in modules", async () => {
  const sharedFiles = await collectFiles(path.join(root, "shared"), [".ts"]);
  const violations: string[] = [];

  for (const file of sharedFiles) {
    const content = await fs.readFile(file, "utf8");
    for (const imp of extractImports(content)) {
      if (nodeBuiltinSet.has(imp.specifier)) {
        violations.push(`${rel(file)}:${imp.line} imports Node builtin "${imp.specifier}"`);
        continue;
      }
      const target = resolveRelativeTarget(file, imp.specifier);
      if (target && (target.startsWith("src/") || target === "src" || target.startsWith("server/") || target === "server")) {
        violations.push(`${rel(file)}:${imp.line} imports forbidden layer "${imp.specifier}" -> ${target}`);
      }
    }
  }

  assert.deepEqual(violations, [], `shared/ boundary violations:\n${violations.join("\n")}`);
});

test("src/ never imports server/ or Node built-in modules", async () => {
  const srcFiles = await collectFiles(path.join(root, "src"), [".ts", ".vue"]);
  const violations: string[] = [];

  for (const file of srcFiles) {
    const content = await fs.readFile(file, "utf8");
    for (const imp of extractImports(content)) {
      if (nodeBuiltinSet.has(imp.specifier)) {
        violations.push(`${rel(file)}:${imp.line} imports Node builtin "${imp.specifier}"`);
        continue;
      }
      const target = resolveRelativeTarget(file, imp.specifier);
      if (target && (target.startsWith("server/") || target === "server")) {
        violations.push(`${rel(file)}:${imp.line} imports server layer "${imp.specifier}" -> ${target}`);
      }
    }
  }

  assert.deepEqual(violations, [], `src/ boundary violations:\n${violations.join("\n")}`);
});

test("server/ never imports src/", async () => {
  const serverFiles = await collectFiles(path.join(root, "server"), [".ts"]);
  const violations: string[] = [];

  for (const file of serverFiles) {
    const content = await fs.readFile(file, "utf8");
    for (const imp of extractImports(content)) {
      const target = resolveRelativeTarget(file, imp.specifier);
      if (target && (target.startsWith("src/") || target === "src")) {
        violations.push(`${rel(file)}:${imp.line} imports src layer "${imp.specifier}" -> ${target}`);
      }
    }
  }

  assert.deepEqual(violations, [], `server/ boundary violations:\n${violations.join("\n")}`);
});

test("legacy Vuetify and thin-wrapper shell files are completely removed", async () => {
  const removed = [
    "src/plugins/vuetify.ts",
    "src/styles/vuetify-bridge.css",
    "src/motion/PanelTransition.vue",
    "src/motion/FeedbackTransition.vue",
  ];
  const existing: string[] = [];
  for (const relativePath of removed) {
    try {
      await fs.access(path.join(root, relativePath));
      existing.push(relativePath);
    } catch {
      // 文件已移除，符合预期
    }
  }
  assert.deepEqual(existing, [], `Legacy shell files still exist: ${existing.join(", ")}`);
});

test("server persistence layer never imports markdown rendering pipeline", async () => {
  const persistenceFiles = [
    path.join(root, "server/db.ts"),
    path.join(root, "server/articles-repo.ts"),
    path.join(root, "server/accounts-repo.ts"),
  ];
  const forbiddenPackages = new Set([
    "marked",
    "highlight.js",
    "highlight.js/lib/common",
    "sanitize-html",
  ]);
  const violations: string[] = [];

  for (const file of persistenceFiles) {
    const content = await fs.readFile(file, "utf8");
    for (const imp of extractImports(content)) {
      if (forbiddenPackages.has(imp.specifier)) {
        violations.push(`${rel(file)}:${imp.line} imports "${imp.specifier}"`);
        continue;
      }
      const target = resolveRelativeTarget(file, imp.specifier);
      if (target === "server/markdown" || target === "server/markdown.ts") {
        violations.push(
          `${rel(file)}:${imp.line} imports rendering layer "${imp.specifier}"`,
        );
      }
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Persistence-to-renderer coupling detected:\n${violations.join("\n")}`,
  );
});

test("only src/icons/modern.ts imports @mdi/js across the entire codebase", async () => {
  const files = [
    ...(await collectFiles(path.join(root, "src"), [".ts", ".vue"])),
    ...(await collectFiles(path.join(root, "shared"), [".ts"])),
    ...(await collectFiles(path.join(root, "server"), [".ts"])),
  ];
  const violations: string[] = [];

  for (const file of files) {
    const relative = rel(file);
    if (relative === "src/icons/modern.ts") continue;
    const content = await fs.readFile(file, "utf8");
    for (const imp of extractImports(content)) {
      if (imp.specifier === "@mdi/js" || imp.specifier.startsWith("@mdi/")) {
        violations.push(`${relative}:${imp.line} directly imports "${imp.specifier}"`);
      }
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Components must consume AppIcon semantic names instead of @mdi/js:\n${violations.join("\n")}`,
  );
});
