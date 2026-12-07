import type { ThemeIconPackId } from "../../shared/theme";
import { modernIconPack } from "./modern";
import { pixelIconPack } from "./pixel";
import type { IconGlyph, IconName, IconPack } from "./types";

export { ICON_NAMES, type IconGlyph, type IconName, type IconPack } from "./types";
export { modernIconPack } from "./modern";
export { pixelIconPack } from "./pixel";

/** 已注册的双主题独立图标库映射表。 */
export const iconPacks: Record<ThemeIconPackId, IconPack> = {
  pixel: pixelIconPack,
  modern: modernIconPack,
};

const EMPTY_GLYPH: IconGlyph = { viewBox: "0 0 24 24", path: "" };

/** 按当前主题绑定的图标库解析语义图标路径（异常输入时返回安全空字形）。 */
export function resolveIconGlyph(
  name: IconName,
  packId: ThemeIconPackId,
): IconGlyph {
  const pack = iconPacks[packId] ?? iconPacks.pixel;
  return (name && pack[name]) || EMPTY_GLYPH;
}
