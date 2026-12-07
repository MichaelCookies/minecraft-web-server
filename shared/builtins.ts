import {
  defineMd3eTheme,
  definePixelTheme,
  type Md3eThemePackage,
  type MotionPreset,
  type MotionPresetName,
  type ThemeColorFamily,
  type ThemeSurfaceStyle,
} from "./theme";

export type {
  Md3eThemePackage,
  MotionPreset,
  MotionPresetName,
  ThemeColorFamily,
  ThemeSurfaceStyle,
};

/** 主题包分组元数据（像素硬边 vs MD3E 现代流体）。 */
export interface ThemePackMeta {
  id: ThemeSurfaceStyle;
  name: string;
  description: string;
  defaultThemeId: string;
}

/** 默认内置主题 ID（MC 像素硬边绿宝石）。 */
export const DEFAULT_THEME_ID = "ore-emerald";

/** 内置主题包清单。 */
export const builtinThemePacks: readonly ThemePackMeta[] = [
  {
    id: "pixel",
    name: "麦块像素",
    description: "方角硬框、立体按键与硬投影底座",
    defaultThemeId: "ore-emerald",
  },
  {
    id: "md3e",
    name: "现代质感",
    description: "感知均匀色阶、同心圆角与柔和流体过渡",
    defaultThemeId: "emerald",
  },
];

/**
 * 1. MC 像素硬边 - 矿脉绿宝石（默认主题）。
 */
export const oreEmeraldTheme = definePixelTheme({
  id: "ore-emerald",
  name: "矿脉绿宝石",
  description: "安山岩与深板岩衬底，经典绿宝石高对比矿脉主色",
  family: "emerald",
  seed: "#23863E",
  secondarySeed: "#3F664B",
  tertiarySeed: "#7A591F",
  primaryCraft: {
    primaryFace: "#23863E",
    primaryHi: "#4CE072",
    primaryLip: "#134E23",
    primaryOn: "#FFFFFF",
  },
  overrides: {
    light: {
      primary: "#1D7A36",
      "on-primary": "#FFFFFF",
      "primary-container": "#D2F7DC",
      "on-primary-container": "#082E12",
      secondary: "#2E6640",
      "on-secondary": "#FFFFFF",
      "secondary-container": "#D5E8DA",
      "on-secondary-container": "#0D3618",
    },
    dark: {
      primary: "#56E37A",
      "on-primary": "#003915",
      "primary-container": "#144622",
      "on-primary-container": "#9AFCA6",
      secondary: "#7CD494",
      "on-secondary": "#093818",
      "secondary-container": "#193622",
      "on-secondary-container": "#A6F2B9",
    },
  },
});

/**
 * 2. MC 像素硬边 - 青金石矿脉。
 */
export const oreLapisTheme = definePixelTheme({
  id: "ore-lapis",
  name: "青金石矿脉",
  description: "冷冽青金石蓝与板岩硬框，沉静耐看工程风",
  family: "lapis",
  seed: "#2564B3",
  secondarySeed: "#445E7D",
  tertiarySeed: "#7A5384",
  primaryCraft: {
    primaryFace: "#2564B3",
    primaryHi: "#64A8FF",
    primaryLip: "#14396B",
    primaryOn: "#FFFFFF",
  },
  overrides: {
    light: {
      primary: "#1F5AA6",
      "on-primary": "#FFFFFF",
      "primary-container": "#D6E6FF",
      "on-primary-container": "#092954",
      secondary: "#345985",
      "on-secondary": "#FFFFFF",
      "secondary-container": "#D6E4F7",
      "on-secondary-container": "#0B2B57",
    },
    dark: {
      primary: "#7CB6FF",
      "on-primary": "#002F65",
      "primary-container": "#153D73",
      "on-primary-container": "#D6E6FF",
      secondary: "#94BCEB",
      "on-secondary": "#0A2E57",
      "secondary-container": "#183254",
      "on-secondary-container": "#C7DFFF",
    },
  },
});

/**
 * 3. MC 像素硬边 - 红石铜灯。
 */
export const oreCopperTheme = definePixelTheme({
  id: "ore-copper",
  name: "红石铜灯",
  description: "氧化铜橙与红石暖调，复古机械工坊质感",
  family: "copper",
  seed: "#B85025",
  secondarySeed: "#755648",
  tertiarySeed: "#7F5600",
  primaryCraft: {
    primaryFace: "#B85025",
    primaryHi: "#F2885C",
    primaryLip: "#6E2B10",
    primaryOn: "#FFFFFF",
  },
  overrides: {
    light: {
      primary: "#A6441C",
      "on-primary": "#FFFFFF",
      "primary-container": "#FFDDD0",
      "on-primary-container": "#3B1100",
      secondary: "#804934",
      "on-secondary": "#FFFFFF",
      "secondary-container": "#F2DFD7",
      "on-secondary-container": "#471704",
    },
    dark: {
      primary: "#F79C74",
      "on-primary": "#521B03",
      "primary-container": "#6E2B10",
      "on-primary-container": "#FFDDD0",
      secondary: "#E8AE97",
      "on-secondary": "#4A1E0D",
      "secondary-container": "#422216",
      "on-secondary-container": "#FFD6C4",
    },
  },
});

/**
 * 4. MD3E 现代流体 - 苔原翡翠。
 */
export const emeraldTheme = defineMd3eTheme({
  id: "emerald",
  name: "苔原翡翠",
  description: "生机森林绿与矿晶青，清晰高对比流体配色",
  family: "emerald",
  seed: "#156934",
  secondarySeed: "#00657D",
  tertiarySeed: "#7F5600",
  overrides: {
    light: {
      primary: "#156934",
      "primary-container": "#A3F6AD",
      "on-primary-container": "#00210A",
      secondary: "#00657D",
      "secondary-container": "#BCEEFF",
      "on-secondary-container": "#001F27",
      tertiary: "#7F5600",
      "tertiary-container": "#FFDEA7",
      "on-tertiary-container": "#281800",
      background: "#EDF3EE",
      "on-background": "#141D17",
      surface: "#EDF3EE",
      "surface-dim": "#CFDCD3",
      "surface-bright": "#F6FAF7",
      "surface-container-lowest": "#FFFFFF",
      "surface-container-low": "#F6FAF7",
      "surface-container": "#E4ECE6",
      "surface-container-high": "#DAE4DD",
      "surface-container-highest": "#CFDCD3",
      "on-surface": "#141D17",
      "on-surface-variant": "#46544B",
      outline: "#6F7A72",
      "outline-variant": "#CFDAD2",
      "inverse-surface": "#2A322D",
      "inverse-on-surface": "#ECF2ED",
      "inverse-primary": "#7CE08A",
    },
    dark: {
      primary: "#7CE08A",
      "on-primary": "#003915",
      "primary-container": "#0E5225",
      "on-primary-container": "#9AFCA6",
      secondary: "#67D4F1",
      "on-secondary": "#003642",
      "secondary-container": "#004E5F",
      "on-secondary-container": "#B3ECFF",
      tertiary: "#F5C16C",
      "on-tertiary": "#442B00",
      "tertiary-container": "#624000",
      "on-tertiary-container": "#FFDDA6",
      background: "#0E1411",
      "on-background": "#E1E8E2",
      surface: "#0E1411",
      "surface-dim": "#0E1411",
      "surface-bright": "#333C36",
      "surface-container-lowest": "#0A0F0C",
      "surface-container-low": "#151C18",
      "surface-container": "#19221D",
      "surface-container-high": "#232C26",
      "surface-container-highest": "#2D3731",
      "on-surface": "#E1E8E2",
      "on-surface-variant": "#BFC9C1",
      outline: "#89938C",
      "outline-variant": "#3F4942",
      "inverse-surface": "#E1E8E2",
      "inverse-on-surface": "#2A322D",
      "inverse-primary": "#1B6D38",
    },
  },
});

/**
 * 5. MD3E 现代流体 - 深板岩青。
 */
export const deepslateTheme = defineMd3eTheme({
  id: "deepslate",
  name: "深板岩青",
  description: "深板岩与青金石矿脉的沉静冷蓝调",
  family: "lapis",
  seed: "#2A5C9A",
  secondarySeed: "#44627B",
  tertiarySeed: "#7A5384",
});

/**
 * 6. MD3E 现代流体 - 陶瓦暖珀。
 */
export const terracottaTheme = defineMd3eTheme({
  id: "terracotta",
  name: "陶瓦暖珀",
  description: "恶地陶瓦与铜灯辉映的温润暖调",
  family: "copper",
  seed: "#9C4421",
  secondarySeed: "#77574B",
  tertiarySeed: "#6D5E28",
});

/** 内置标准主题包有序清单（MC 像素硬边 3 套 + MD3E 现代流体 3 套）。 */
export const builtinThemes: readonly Md3eThemePackage[] = [
  oreEmeraldTheme,
  oreLapisTheme,
  oreCopperTheme,
  emeraldTheme,
  deepslateTheme,
  terracottaTheme,
];

/** 按主题 ID 索引的快速查找表。 */
export const builtinThemeMap: ReadonlyMap<string, Md3eThemePackage> = new Map(
  builtinThemes.map((item) => [item.id, item]),
);

/** 默认主题包引用。 */
export const defaultTheme: Md3eThemePackage = oreEmeraldTheme;

/** 解析主题 ID，未知或空值时安全回退至默认主题包。 */
export function resolveThemePackage(
  themeId?: string | null,
): Md3eThemePackage {
  if (themeId && builtinThemeMap.has(themeId)) {
    return builtinThemeMap.get(themeId)!;
  }
  return defaultTheme;
}

/** 列出指定主题包下的全部配色方案。 */
export function themesForPack(
  packId: ThemeSurfaceStyle,
): readonly Md3eThemePackage[] {
  return builtinThemes.filter((item) => item.craft.surfaceStyle === packId);
}

/** 在切换主题包时，按色系家族一一映射目标主题包中的对称主题 ID。 */
export function resolveCounterpartThemeId(
  currentThemeId: string,
  targetPackId: ThemeSurfaceStyle,
): string {
  const current = resolveThemePackage(currentThemeId);
  const counterpart = builtinThemes.find(
    (item) =>
      item.craft.surfaceStyle === targetPackId &&
      item.family === current.family,
  );
  if (counterpart) return counterpart.id;
  const packMeta = builtinThemePacks.find((item) => item.id === targetPackId);
  return packMeta?.defaultThemeId ?? DEFAULT_THEME_ID;
}
