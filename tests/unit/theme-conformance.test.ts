import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import * as csstree from "css-tree";
import {
  DEFAULT_THEME_ID,
  builtinThemePacks,
  builtinThemes,
  resolveCounterpartThemeId,
  themesForPack,
} from "../../shared/builtins";
import {
  ALL_DECLARED_CSS_VARS,
  MD3_COLOR_ROLE_KEYS,
  THEME_CRAFT_COLOR_KEYS,
  compileThemeCss,
  hctToneOfHex,
} from "../../shared/theme";

const stylesDir = path.resolve(process.cwd(), "src/styles");
const hexPattern = /^#[0-9A-F]{6}$/i;
const forbiddenColorFunctions = new Set([
  "rgb",
  "rgba",
  "hsl",
  "hsla",
  "hwb",
  "lab",
  "lch",
  "oklab",
  "oklch",
]);

async function loadStylesheets(): Promise<
  Array<{ filename: string; content: string; ast: csstree.CssNode }>
> {
  const entries = (await fs.readdir(stylesDir))
    .filter((name) => name.endsWith(".css"))
    .sort();
  const list: Array<{
    filename: string;
    content: string;
    ast: csstree.CssNode;
  }> = [];
  for (const filename of entries) {
    const content = await fs.readFile(path.join(stylesDir, filename), "utf8");
    const ast = csstree.parse(content, { filename, positions: true });
    list.push({ filename, content, ast });
  }
  return list;
}

test("every built-in theme package fulfills the 45-role MD3 contract and HCT contrast floor", () => {
  assert.ok(
    builtinThemes.length >= 3,
    "expected at least 3 built-in theme packages",
  );

  for (const pkg of builtinThemes) {
    for (const mode of ["light", "dark"] as const) {
      const palette = pkg.palette[mode];
      for (const key of MD3_COLOR_ROLE_KEYS) {
        assert.match(
          palette[key],
          hexPattern,
          `${pkg.id}.${mode}.${key} must be a 6-digit hex color, got "${palette[key]}"`,
        );
      }

      const surfaceContrast = Math.abs(
        hctToneOfHex(palette["on-surface"]) - hctToneOfHex(palette.surface),
      );
      assert.ok(
        surfaceContrast >= 60,
        `${pkg.id}.${mode} surface/on-surface HCT tone delta (${surfaceContrast.toFixed(1)}) must be >= 60`,
      );

      const bgContrast = Math.abs(
        hctToneOfHex(palette["on-background"]) -
          hctToneOfHex(palette.background),
      );
      assert.ok(
        bgContrast >= 60,
        `${pkg.id}.${mode} background/on-background HCT tone delta (${bgContrast.toFixed(1)}) must be >= 60`,
      );

      for (const craftKey of THEME_CRAFT_COLOR_KEYS) {
        assert.match(
          pkg.craft[mode][craftKey],
          hexPattern,
          `${pkg.id}.craft.${mode}.${craftKey} must be a 6-digit hex color, got "${pkg.craft[mode][craftKey]}"`,
        );
      }
    }
  }
});

test("pixel and md3e theme packs form symmetric 3+3 pairs with MC pixel default", () => {
  assert.equal(DEFAULT_THEME_ID, "ore-emerald");
  assert.deepEqual(
    builtinThemePacks.map((pack) => pack.id),
    ["pixel", "md3e"],
  );
  assert.deepEqual(
    builtinThemePacks.map((pack) => pack.name),
    ["麦块像素", "现代质感"],
  );

  const pixelThemes = themesForPack("pixel");
  const md3eThemes = themesForPack("md3e");
  assert.equal(pixelThemes.length, 3);
  assert.equal(md3eThemes.length, 3);

  for (const pkg of pixelThemes) {
    assert.equal(pkg.craft.borderWidth, "2px");
    assert.equal(pkg.craft.buttonLip, "2px");
    assert.equal(pkg.craft.cardLip, "3px");
  }

  for (const pixelTheme of pixelThemes) {
    const md3eCounterpart = resolveCounterpartThemeId(pixelTheme.id, "md3e");
    const backToPixel = resolveCounterpartThemeId(md3eCounterpart, "pixel");
    assert.equal(
      backToPixel,
      pixelTheme.id,
      `Symmetric pack mapping failed for ${pixelTheme.id} -> ${md3eCounterpart} -> ${backToPixel}`,
    );
  }

  const oreEmerald = pixelThemes.find((item) => item.id === "ore-emerald");
  assert.ok(oreEmerald, "expected ore-emerald theme package");
  for (const mode of ["light", "dark"] as const) {
    const hex = oreEmerald.palette[mode]["secondary-container"];
    const green = Number.parseInt(hex.slice(3, 5), 16);
    const blue = Number.parseInt(hex.slice(5, 7), 16);
    assert.ok(
      green > blue,
      `ore-emerald.${mode}.secondary-container (${hex}) must lean green rather than blue`,
    );
  }
});

test("compileThemeCss emits valid @layer tokens CSS and static tokens.css is removed", async () => {
  let staticTokensExists = false;
  try {
    await fs.access(path.join(stylesDir, "tokens.css"));
    staticTokensExists = true;
  } catch {
    staticTokensExists = false;
  }
  assert.equal(
    staticTokensExists,
    false,
    "src/styles/tokens.css must not exist when runtime head injection is the single source of truth",
  );

  for (const pkg of builtinThemes) {
    const css = compileThemeCss(pkg);
    assert.ok(
      css.startsWith("@layer tokens{"),
      `${pkg.id} compiled CSS must wrap rules in @layer tokens`,
    );
    const errors: string[] = [];
    csstree.parse(css, {
      filename: `${pkg.id}.generated.css`,
      onParseError(err) {
        errors.push(err.message);
      },
    });
    assert.deepEqual(
      errors,
      [],
      `${pkg.id} compiled CSS has syntax errors: ${errors.join("; ")}`,
    );
  }
});

test("every var(--m3-*) and var(--app-*) in src/styles is declared in the theme contract", async () => {
  const sheets = await loadStylesheets();
  const unknownVars: string[] = [];

  for (const { filename, ast } of sheets) {
    csstree.walk(ast, {
      visit: "Function",
      enter(node) {
        if (node.name !== "var") return;
        const first = node.children.first;
        if (!first || first.type !== "Identifier") return;
        const name = first.name;
        if (
          (name.startsWith("--m3-") || name.startsWith("--app-")) &&
          !ALL_DECLARED_CSS_VARS.has(name)
        ) {
          const line = node.loc?.start.line ?? 0;
          unknownVars.push(`${filename}:${line} references undeclared "${name}"`);
        }
      },
    });
  }

  assert.deepEqual(
    unknownVars,
    [],
    `Undeclared theme CSS variables found:\n${unknownVars.join("\n")}`,
  );
});

test("stylesheets in src/styles contain zero hardcoded hex or rgb/hsl color literals", async () => {
  const sheets = await loadStylesheets();
  const violations: string[] = [];

  for (const { filename, ast } of sheets) {
    csstree.walk(ast, {
      visit: "Declaration",
      enter(decl) {
        csstree.walk(decl.value, (node) => {
          if (node.type === "Hash") {
            const line = node.loc?.start.line ?? decl.loc?.start.line ?? 0;
            violations.push(
              `${filename}:${line} property "${decl.property}" uses raw hex #${node.value}`,
            );
          } else if (
            node.type === "Function" &&
            forbiddenColorFunctions.has(node.name.toLowerCase())
          ) {
            const line = node.loc?.start.line ?? decl.loc?.start.line ?? 0;
            violations.push(
              `${filename}:${line} property "${decl.property}" uses raw ${node.name}()`,
            );
          }
        });
      },
    });
  }

  assert.deepEqual(
    violations,
    [],
    `Hardcoded color literals bypass the theme system:\n${violations.join("\n")}`,
  );
});

test("rules transitioning border-radius never use unbounded 9999px or --m3-shape-full", async () => {
  const sheets = await loadStylesheets();
  const violations: string[] = [];

  for (const { filename, ast } of sheets) {
    csstree.walk(ast, {
      visit: "Rule",
      enter(rule) {
        let transitionsRadius = false;
        const radiusDecls: Array<{ line: number; text: string }> = [];

        rule.block.children.forEach((child) => {
          if (child.type !== "Declaration") return;
          const prop = child.property.toLowerCase();
          const valText = csstree.generate(child.value);
          if (
            (prop === "transition" || prop === "transition-property") &&
            /\b(border-radius|all)\b/.test(valText)
          ) {
            transitionsRadius = true;
          }
          if (prop.startsWith("border") && prop.endsWith("radius")) {
            radiusDecls.push({
              line: child.loc?.start.line ?? rule.loc?.start.line ?? 0,
              text: `${prop}: ${valText}`,
            });
          }
        });

        if (transitionsRadius) {
          for (const decl of radiusDecls) {
            if (
              decl.text.includes("9999px") ||
              decl.text.includes("--m3-shape-full")
            ) {
              violations.push(
                `${filename}:${decl.line} transitions border-radius with unbounded radius (${decl.text})`,
              );
            }
          }
        }
      },
    });
  }

  assert.deepEqual(
    violations,
    [],
    `Spring underflow hazard detected on border-radius transition:\n${violations.join("\n")}`,
  );
});

function splitTopLevelCommas(input: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === "(") depth++;
    else if (ch === ")" && depth > 0) depth--;
    else if (ch === "," && depth === 0) {
      parts.push(input.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = input.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

function isSpatialProperty(prop: string): boolean {
  return (
    prop === "transform" ||
    prop === "width" ||
    prop === "max-width" ||
    prop === "min-width" ||
    prop === "height" ||
    prop === "max-height" ||
    prop === "min-height" ||
    prop.startsWith("padding") ||
    prop.startsWith("margin") ||
    prop.startsWith("flex") ||
    prop.startsWith("grid-template") ||
    (prop.startsWith("border") && prop.endsWith("radius"))
  );
}

function isEffectProperty(prop: string): boolean {
  return (
    prop === "opacity" ||
    prop === "color" ||
    prop.endsWith("-color") ||
    prop === "box-shadow" ||
    prop === "fill" ||
    prop === "stroke"
  );
}

test("CSS transitions strictly separate spatial track and effect track tokens", async () => {
  const sheets = await loadStylesheets();
  const violations: string[] = [];

  for (const { filename, ast } of sheets) {
    csstree.walk(ast, {
      visit: "Declaration",
      enter(decl) {
        if (decl.property.toLowerCase() !== "transition") return;
        const valText = csstree.generate(decl.value).trim();
        if (valText === "none") return;
        const line = decl.loc?.start.line ?? 0;

        for (const segment of splitTopLevelCommas(valText)) {
          const propMatch = /^([a-z-]+)\b/i.exec(segment);
          if (!propMatch) continue;
          const targetProp = propMatch[1].toLowerCase();
          if (targetProp === "all") {
            violations.push(
              `${filename}:${line} uses forbidden "transition: all" (${segment})`,
            );
            continue;
          }
          if (isSpatialProperty(targetProp)) {
            if (
              segment.includes("--m3-motion-effect") ||
              !segment.includes("--m3-motion-spatial")
            ) {
              violations.push(
                `${filename}:${line} spatial property "${targetProp}" must use --m3-motion-spatial-* (${segment})`,
              );
            }
          } else if (isEffectProperty(targetProp)) {
            if (
              segment.includes("--m3-motion-spatial") ||
              !segment.includes("--m3-motion-effect")
            ) {
              violations.push(
                `${filename}:${line} effect property "${targetProp}" must use --m3-motion-effect-* (${segment})`,
              );
            }
          }
        }
      },
    });
  }

  assert.deepEqual(
    violations,
    [],
    `MD3E dual-track motion violations detected:\n${violations.join("\n")}`,
  );
});
