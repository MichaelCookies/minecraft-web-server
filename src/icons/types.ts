/** 全站语义化图标键名清单（像素与现代双库保持 1:1 同名对齐）。 */
export const ICON_NAMES = [
  "palette",
  "check",
  "close",
  "chevron-down",
  "copy",
  "book",
  "alert",
  "info",
  "refresh",
  "plus",
  "delete",
  "arrow-left",
  "arrow-up",
  "arrow-down",
  "list",
  "link",
  "external",
  "key",
  "image-plus",
  "pin",
  "pin-off",
] as const;

export type IconName = (typeof ICON_NAMES)[number];

export interface IconGlyph {
  viewBox: string;
  path: string;
}

export type IconPack = Record<IconName, IconGlyph>;
