import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import * as csstree from "css-tree";

const stylesDir = path.resolve(process.cwd(), "src/styles");

test("all stylesheets in src/styles parse with zero css-tree errors", async () => {
  const entries = (await fs.readdir(stylesDir))
    .filter((name) => name.endsWith(".css"))
    .sort();
  assert.ok(entries.length > 0, "expected at least one stylesheet in src/styles");

  for (const filename of entries) {
    const content = await fs.readFile(path.join(stylesDir, filename), "utf8");
    const parseErrors: string[] = [];
    csstree.parse(content, {
      filename,
      onParseError(error) {
        parseErrors.push(`${filename}: ${error.message}`);
      },
    });
    assert.deepEqual(
      parseErrors,
      [],
      `CSS parse errors in ${filename}: ${parseErrors.join("; ")}`,
    );
  }
});
