import assert from "node:assert/strict";
import test from "node:test";
import { builtinThemes } from "../../shared/builtins";
import {
  ICON_NAMES,
  modernIconPack,
  pixelIconPack,
  resolveIconGlyph,
  type IconName,
} from "../../src/icons";
import { ApiError, toUserMessage } from "../../src/lib/api";

const orthogonalPathPattern = /^[MmHhVvZz0-9.\s,-]+$/;

test("pixel and modern icon packs cover every semantic icon with distinct paths", () => {
  assert.equal(ICON_NAMES.length, 21);
  assert.deepEqual(Object.keys(pixelIconPack).sort(), [...ICON_NAMES].sort());
  assert.deepEqual(Object.keys(modernIconPack).sort(), [...ICON_NAMES].sort());

  for (const name of ICON_NAMES) {
    const pixelGlyph = resolveIconGlyph(name, "pixel");
    const modernGlyph = resolveIconGlyph(name, "modern");

    assert.equal(pixelGlyph.viewBox, "0 0 24 24");
    assert.equal(modernGlyph.viewBox, "0 0 24 24");
    assert.ok(pixelGlyph.path.length > 0, `pixel icon "${name}" path must be non-empty`);
    assert.ok(modernGlyph.path.length > 0, `modern icon "${name}" path must be non-empty`);
    assert.notEqual(
      pixelGlyph.path,
      modernGlyph.path,
      `icon "${name}" must have independent glyphs between pixel and modern packs`,
    );
    assert.match(
      pixelGlyph.path,
      orthogonalPathPattern,
      `pixel icon "${name}" must use only orthogonal path commands (M/H/V/Z), got "${pixelGlyph.path}"`,
    );
  }
});

test("built-in themes bind matching independent iconPack tokens", () => {
  for (const pkg of builtinThemes) {
    const expected = pkg.craft.surfaceStyle === "pixel" ? "pixel" : "modern";
    assert.equal(
      pkg.craft.iconPack,
      expected,
      `${pkg.id} craft.iconPack must be "${expected}"`,
    );
  }
});

test("resolveIconGlyph returns safe empty glyph on unknown key and toUserMessage hides internal JS errors", () => {
  const safeGlyph = resolveIconGlyph(
    undefined as unknown as IconName,
    "pixel",
  );
  assert.deepEqual(safeGlyph, { viewBox: "0 0 24 24", path: "" });

  assert.equal(
    toUserMessage(new ApiError("账号或密码不正确", 401)),
    "账号或密码不正确",
  );
  const masked = toUserMessage(
    new TypeError("Cannot read properties of undefined (reading 'viewBox')"),
    "加载失败，请稍后重试",
  );
  assert.equal(masked, "加载失败，请稍后重试");
  assert.doesNotMatch(masked, /viewBox|TypeError|undefined/);
});
