import {
  defineMd3eTheme,
  type Md3eThemePackage,
  type MotionPreset,
  type MotionPresetName,
} from "./theme";

export type { Md3eThemePackage, MotionPreset, MotionPresetName };

/** 默认内置主题 ID。 */
export const DEFAULT_THEME_ID = "emerald";

/**
 * 1. 苔原翡翠（默认主题）：由种子色 #156934 推导并叠加经视觉校准的亮/暗表面覆盖。
 */
export const emeraldTheme = defineMd3eTheme({
  id: "emerald",
  name: "苔原翡翠",
  description: "生机森林绿与矿晶青，清晰高对比默认配色",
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
 * 2. 深板岩青：由青金石矿脉主色 #2A5C9A 经 HCT 感知均匀空间自动推导。
 */
export const deepslateTheme = defineMd3eTheme({
  id: "deepslate",
  name: "深板岩青",
  description: "深板岩与青金石矿脉的沉静冷蓝调",
  seed: "#2A5C9A",
  secondarySeed: "#44627B",
  tertiarySeed: "#7A5384",
});

/**
 * 3. 陶瓦暖珀：由恶地红砂主色 #9C4421 经 HCT 感知均匀空间自动推导。
 */
export const terracottaTheme = defineMd3eTheme({
  id: "terracotta",
  name: "陶瓦暖珀",
  description: "恶地陶瓦与铜灯辉映的温润暖调",
  seed: "#9C4421",
  secondarySeed: "#77574B",
  tertiarySeed: "#6D5E28",
});

/** 内置标准主题包有序清单。 */
export const builtinThemes: readonly Md3eThemePackage[] = [
  emeraldTheme,
  deepslateTheme,
  terracottaTheme,
];

/** 按主题 ID 索引的快速查找表。 */
export const builtinThemeMap: ReadonlyMap<string, Md3eThemePackage> = new Map(
  builtinThemes.map((item) => [item.id, item]),
);

/** 默认主题包引用。 */
export const defaultTheme: Md3eThemePackage = emeraldTheme;

/** 解析主题 ID，未知或空值时安全回退至默认主题包。 */
export function resolveThemePackage(
  themeId?: string | null,
): Md3eThemePackage {
  if (themeId && builtinThemeMap.has(themeId)) {
    return builtinThemeMap.get(themeId)!;
  }
  return defaultTheme;
}
