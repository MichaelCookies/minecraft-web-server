import {
  Hct,
  TonalPalette,
  argbFromHex,
  hexFromArgb,
} from "@material/material-color-utilities";

/** 动效预设名。 */
export type MotionPresetName =
  | "spatialFast"
  | "spatialDefault"
  | "spatialSlow"
  | "effectFast"
  | "effectDefault"
  | "effectSlow"
  | "menu"
  | "panel"
  | "feedback";

/** 主题表面工艺风格（现代流体 MD3E 或 MC 像素硬边）。 */
export type ThemeSurfaceStyle = "md3e" | "pixel";

/** 主题关联的独立图标库标识。 */
export type ThemeIconPackId = "pixel" | "modern";

/** 跨主题包一一对应的色彩家族键。 */
export type ThemeColorFamily = "emerald" | "lapis" | "copper";

/** 单个明暗模态下的表面工艺扩展色板（全部使用 6 位 HEX）。 */
export interface ThemeCraftModeColors {
  frame: string;
  cardBorder: string;
  cardShadow: string;
  slotBorder: string;
  primaryFace: string;
  primaryHi: string;
  primaryLip: string;
  primaryOn: string;
  secondaryFace: string;
  secondaryHi: string;
  secondaryLip: string;
  secondaryOn: string;
}

/** 主题表面工艺尺度与双模态工艺配色契约。 */
export interface ThemeCraftTokens {
  surfaceStyle: ThemeSurfaceStyle;
  iconPack: ThemeIconPackId;
  borderWidth: string;
  buttonLip: string;
  cardLip: string;
  bevelSize: string;
  gridSize: string;
  light: ThemeCraftModeColors;
  dark: ThemeCraftModeColors;
}

/** 主题工艺色的键名清单（用于构造与合规校验）。 */
export const THEME_CRAFT_COLOR_KEYS = [
  "frame",
  "cardBorder",
  "cardShadow",
  "slotBorder",
  "primaryFace",
  "primaryHi",
  "primaryLip",
  "primaryOn",
  "secondaryFace",
  "secondaryHi",
  "secondaryLip",
  "secondaryOn",
] as const;

export type ThemeCraftColorKey = (typeof THEME_CRAFT_COLOR_KEYS)[number];

/** 可局部覆写的主题工艺规约。 */
export interface ThemeCraftSpec {
  surfaceStyle?: ThemeSurfaceStyle;
  iconPack?: ThemeIconPackId;
  borderWidth?: string;
  buttonLip?: string;
  cardLip?: string;
  bevelSize?: string;
  gridSize?: string;
  light?: Partial<ThemeCraftModeColors>;
  dark?: Partial<ThemeCraftModeColors>;
}

/** 动效预设：时长、缓动、位移、缩放与双轨元数据。 */
export interface MotionPreset {
  duration: number;
  easing: string;
  distance: number;
  scale: number;
  track?: "spatial" | "effect";
  standardEasing?: string;
}

/** 标准 MD3 全量 45 个颜色语义角色键名列表。 */
export const MD3_COLOR_ROLE_KEYS = [
  "primary",
  "on-primary",
  "primary-container",
  "on-primary-container",
  "primary-fixed",
  "primary-fixed-dim",
  "on-primary-fixed",
  "on-primary-fixed-variant",
  "secondary",
  "on-secondary",
  "secondary-container",
  "on-secondary-container",
  "secondary-fixed",
  "secondary-fixed-dim",
  "on-secondary-fixed",
  "on-secondary-fixed-variant",
  "tertiary",
  "on-tertiary",
  "tertiary-container",
  "on-tertiary-container",
  "tertiary-fixed",
  "tertiary-fixed-dim",
  "on-tertiary-fixed",
  "on-tertiary-fixed-variant",
  "background",
  "on-background",
  "surface",
  "surface-dim",
  "surface-bright",
  "surface-container-lowest",
  "surface-container-low",
  "surface-container",
  "surface-container-high",
  "surface-container-highest",
  "on-surface",
  "on-surface-variant",
  "outline",
  "outline-variant",
  "inverse-surface",
  "inverse-on-surface",
  "inverse-primary",
  "scrim",
  "error",
  "on-error",
  "error-container",
  "on-error-container",
  "warning",
  "success",
  "info",
] as const;

export type Md3ColorRoleKey = (typeof MD3_COLOR_ROLE_KEYS)[number];
export type Md3ColorRoles = Record<Md3ColorRoleKey, string>;

/** MD3E 同心圆角与交互形变阶梯契约。 */
export interface Md3ShapeScale {
  xs: string;
  sm: string;
  md: string;
  lg: string;
  xl: string;
  /** 参与空间弹簧过渡的有界胶囊圆角（严禁设为 9999px）。 */
  pillBtn: string;
  pressed: string;
  selected: string;
  /** 仅限无圆角动画的静态徽章与指示圆点。 */
  full: string;
}

/** 状态层不透明度契约。 */
export interface Md3StateTokens {
  hoverOpacity: number;
  focusOpacity: number;
  pressedOpacity: number;
  disabledOpacity: number;
}

/** 抬升阴影与暗色氛围光契约。 */
export interface Md3ElevationTokens {
  cardLight: string;
  menu: string;
  dialog: string;
  /** 暗色模式下背景微光混合比例（0-100），0 表示关闭。 */
  darkAtmospherePercent: number;
}

/** 字体与字重排版契约。 */
export interface Md3TypographyTokens {
  sans: string;
  display: string;
  mono: string;
  bodySizePx: number;
  headingWeight: number;
  displayWeight: number;
  labelWeight: number;
}

/** 8px 空间网格基准契约。 */
export interface Md3LayoutTokens {
  contentWidthPx: number;
  sectionGapPx: number;
  gridGapPx: number;
  panelRadiusPx: number;
}

/** MD3E 双轨物理动效与 Standard 模式收敛契约。 */
export interface Md3MotionSystem {
  /** Standard 模式相对 Expressive 空间轨时长的缩放系数（如 0.8）。 */
  standardDurationScale: number;
  presets: Record<MotionPresetName, MotionPreset>;
}

/** 定义单个 MD3E 主题包的输入规约（HCT 种子色 + 可选局部覆盖）。 */
export interface Md3eThemeSeedSpec {
  id: string;
  name: string;
  description: string;
  /** 跨主题包对应的色系家族（默认 emerald）。 */
  family?: ThemeColorFamily;
  /** 主种子色（HEX）。 */
  seed: string;
  /** 可选辅色种子（不传则由主色色相自动推导低彩度辅色板）。 */
  secondarySeed?: string;
  /** 可选第三色种子（不传则按色相偏移 +60° 自动推导）。 */
  tertiarySeed?: string;
  /** 主色板彩度放大系数，默认 1。 */
  chromaBoost?: number;
  overrides?: {
    light?: Partial<Md3ColorRoles>;
    dark?: Partial<Md3ColorRoles>;
  };
  shape?: Partial<Md3ShapeScale>;
  state?: Partial<Md3StateTokens>;
  elevation?: Partial<Md3ElevationTokens>;
  typography?: Partial<Md3TypographyTokens>;
  layout?: Partial<Md3LayoutTokens>;
  motion?: Partial<Md3MotionSystem>;
  craft?: ThemeCraftSpec;
}

/** 编译就绪的标准 MD3E 主题包实例。 */
export interface Md3eThemePackage {
  id: string;
  name: string;
  description: string;
  family: ThemeColorFamily;
  seed: string;
  palette: {
    light: Md3ColorRoles;
    dark: Md3ColorRoles;
  };
  preview: {
    light: readonly [string, string, string];
    dark: readonly [string, string, string];
  };
  shape: Md3ShapeScale;
  state: Md3StateTokens;
  elevation: Md3ElevationTokens;
  typography: Md3TypographyTokens;
  layout: Md3LayoutTokens;
  motion: Md3MotionSystem;
  craft: ThemeCraftTokens;
}

const spatialFastPreset: MotionPreset = {
  duration: 320,
  easing:
    "linear(0, 0.012 1%, 0.165 6%, 0.48 14%, 0.775 23%, 0.962 33%, 1.031 44%, 1.033 52%, 1.015 65%, 1.003 80%, 1)",
  standardEasing: "cubic-bezier(0.2, 0, 0, 1)",
  distance: 8,
  scale: 0.98,
  track: "spatial",
};

const spatialDefaultPreset: MotionPreset = {
  duration: 460,
  easing:
    "linear(0, 0.009 1%, 0.125 6%, 0.39 14%, 0.695 23%, 0.92 33%, 1.028 44%, 1.045 53%, 1.024 66%, 1.005 81%, 0.999 92%, 1)",
  standardEasing: "cubic-bezier(0.2, 0, 0, 1)",
  distance: 12,
  scale: 1,
  track: "spatial",
};

const spatialSlowPreset: MotionPreset = {
  duration: 580,
  easing:
    "linear(0, 0.006 1%, 0.095 6%, 0.32 15%, 0.62 26%, 0.865 38%, 0.99 50%, 1.022 61%, 1.014 74%, 1.003 88%, 1)",
  standardEasing: "cubic-bezier(0.2, 0, 0, 1)",
  distance: 16,
  scale: 0.98,
  track: "spatial",
};

const effectFastPreset: MotionPreset = {
  duration: 150,
  easing: "cubic-bezier(0.2, 0, 0, 1)",
  distance: 0,
  scale: 0.98,
  track: "effect",
};

const effectDefaultPreset: MotionPreset = {
  duration: 220,
  easing: "cubic-bezier(0.2, 0, 0, 1)",
  distance: 0,
  scale: 0.98,
  track: "effect",
};

const effectSlowPreset: MotionPreset = {
  duration: 300,
  easing: "cubic-bezier(0.2, 0, 0, 1)",
  distance: 0,
  scale: 1,
  track: "effect",
};

export const DEFAULT_SHAPE_SCALE: Md3ShapeScale = {
  xs: "4px",
  sm: "8px",
  md: "12px",
  lg: "20px",
  xl: "24px",
  pillBtn: "24px",
  pressed: "10px",
  selected: "12px",
  full: "9999px",
};

export const DEFAULT_STATE_TOKENS: Md3StateTokens = {
  hoverOpacity: 0.08,
  focusOpacity: 0.1,
  pressedOpacity: 0.12,
  disabledOpacity: 0.38,
};

export const DEFAULT_ELEVATION_TOKENS: Md3ElevationTokens = {
  cardLight: "0 1px 2px color-mix(in srgb, var(--m3-scrim) 4%, transparent)",
  menu: "0 8px 24px color-mix(in srgb, var(--m3-scrim) 22%, transparent)",
  dialog: "0 16px 40px color-mix(in srgb, var(--m3-scrim) 28%, transparent)",
  darkAtmospherePercent: 22,
};

export const DEFAULT_TYPOGRAPHY_TOKENS: Md3TypographyTokens = {
  sans: '"Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "HarmonyOS Sans SC", "HarmonyOS Sans", system-ui, -apple-system, sans-serif',
  display:
    '"Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "HarmonyOS Sans SC", "HarmonyOS Sans", system-ui, -apple-system, sans-serif',
  mono: '"JetBrains Mono", "Cascadia Code", ui-monospace, SFMono-Regular, Menlo, Consolas, "Microsoft YaHei UI", "PingFang SC", "HarmonyOS Sans SC", monospace',
  bodySizePx: 16,
  headingWeight: 600,
  displayWeight: 750,
  labelWeight: 600,
};

export const DEFAULT_LAYOUT_TOKENS: Md3LayoutTokens = {
  contentWidthPx: 1080,
  sectionGapPx: 40,
  gridGapPx: 24,
  panelRadiusPx: 12,
};

export const DEFAULT_MOTION_SYSTEM: Md3MotionSystem = {
  standardDurationScale: 0.8,
  presets: {
    spatialFast: spatialFastPreset,
    spatialDefault: spatialDefaultPreset,
    spatialSlow: spatialSlowPreset,
    effectFast: effectFastPreset,
    effectDefault: effectDefaultPreset,
    effectSlow: effectSlowPreset,
    menu: { ...spatialFastPreset, distance: 8, scale: 0.98 },
    panel: { ...spatialDefaultPreset, distance: 12, scale: 1 },
    feedback: { ...effectDefaultPreset, distance: 0, scale: 0.98 },
  },
};

export const PIXEL_SHAPE_SCALE: Md3ShapeScale = {
  xs: "0px",
  sm: "0px",
  md: "0px",
  lg: "0px",
  xl: "0px",
  pillBtn: "0px",
  pressed: "0px",
  selected: "0px",
  full: "0px",
};

const pixelSpatialFastPreset: MotionPreset = {
  duration: 75,
  easing: "linear",
  standardEasing: "linear",
  distance: 4,
  scale: 1,
  track: "spatial",
};

const pixelSpatialDefaultPreset: MotionPreset = {
  duration: 110,
  easing: "linear",
  standardEasing: "linear",
  distance: 6,
  scale: 1,
  track: "spatial",
};

const pixelSpatialSlowPreset: MotionPreset = {
  duration: 140,
  easing: "linear",
  standardEasing: "linear",
  distance: 8,
  scale: 1,
  track: "spatial",
};

const pixelEffectFastPreset: MotionPreset = {
  duration: 75,
  easing: "linear",
  distance: 0,
  scale: 1,
  track: "effect",
};

const pixelEffectDefaultPreset: MotionPreset = {
  duration: 100,
  easing: "linear",
  distance: 0,
  scale: 1,
  track: "effect",
};

const pixelEffectSlowPreset: MotionPreset = {
  duration: 130,
  easing: "linear",
  distance: 0,
  scale: 1,
  track: "effect",
};

export const PIXEL_MOTION_SYSTEM: Md3MotionSystem = {
  standardDurationScale: 1,
  presets: {
    spatialFast: pixelSpatialFastPreset,
    spatialDefault: pixelSpatialDefaultPreset,
    spatialSlow: pixelSpatialSlowPreset,
    effectFast: pixelEffectFastPreset,
    effectDefault: pixelEffectDefaultPreset,
    effectSlow: pixelEffectSlowPreset,
    menu: { ...pixelSpatialFastPreset },
    panel: { ...pixelSpatialDefaultPreset },
    feedback: { ...pixelEffectDefaultPreset },
  },
};

export const PIXEL_SURFACE_LIGHT_OVERRIDES: Partial<Md3ColorRoles> = {
  background: "#E4E7EA",
  "on-background": "#181C20",
  surface: "#E4E7EA",
  "surface-dim": "#C5CCD3",
  "surface-bright": "#FAFBFB",
  "surface-container-lowest": "#F7F8F9",
  "surface-container-low": "#EEF0F2",
  "surface-container": "#DFE3E7",
  "surface-container-high": "#D5DADE",
  "surface-container-highest": "#CFD5DB",
  "on-surface": "#181C20",
  "on-surface-variant": "#525C65",
  outline: "#6E7781",
  "outline-variant": "#9AA2AA",
  "inverse-surface": "#23282D",
  "inverse-on-surface": "#F2F4F6",
  scrim: "#000000",
};

export const PIXEL_SURFACE_DARK_OVERRIDES: Partial<Md3ColorRoles> = {
  background: "#131517",
  "on-background": "#ECEFF2",
  surface: "#131517",
  "surface-dim": "#0E1012",
  "surface-bright": "#32383E",
  "surface-container-lowest": "#15181B",
  "surface-container-low": "#1A1D20",
  "surface-container": "#202428",
  "surface-container-high": "#32383E",
  "surface-container-highest": "#3B424A",
  "on-surface": "#ECEFF2",
  "on-surface-variant": "#9AA3AD",
  outline: "#636C76",
  "outline-variant": "#383F47",
  "inverse-surface": "#ECEFF2",
  "inverse-on-surface": "#181C20",
  scrim: "#000000",
};

export const PIXEL_CRAFT_BASE = {
  surfaceStyle: "pixel" as const,
  iconPack: "pixel" as const,
  borderWidth: "2px",
  buttonLip: "2px",
  cardLip: "3px",
  bevelSize: "2px",
  gridSize: "16px",
};

export const PIXEL_CRAFT_LIGHT_DEFAULTS = {
  frame: "#23282D",
  cardBorder: "#9AA2AA",
  cardShadow: "#B8C0C8",
  slotBorder: "#B8C0C8",
  secondaryFace: "#D5DADE",
  secondaryHi: "#F2F4F6",
  secondaryLip: "#9EA6AE",
  secondaryOn: "#1B2024",
};

export const PIXEL_CRAFT_DARK_DEFAULTS = {
  frame: "#090A0B",
  cardBorder: "#383F47",
  cardShadow: "#0B0D0E",
  slotBorder: "#2C3238",
  secondaryFace: "#32383E",
  secondaryHi: "#4B535C",
  secondaryLip: "#1B1F23",
  secondaryOn: "#EBEFF2",
};

function toneHex(palette: TonalPalette, tone: number): string {
  return hexFromArgb(palette.tone(tone)).toUpperCase();
}

/** 计算指定 HEX 颜色在感知均匀 HCT 空间中的明度值（0-100）。 */
export function hctToneOfHex(hex: string): number {
  return Hct.fromInt(argbFromHex(hex)).tone;
}

/**
 * 基于 Google HCT 色彩空间由种子色推导完整浅/深双色板（内置高对比表面色阶防发灰）。
 */
export function generateHctPalettes(spec: {
  seed: string;
  secondarySeed?: string;
  tertiarySeed?: string;
  chromaBoost?: number;
}): { light: Md3ColorRoles; dark: Md3ColorRoles } {
  const seedHct = Hct.fromInt(argbFromHex(spec.seed));
  const boost = spec.chromaBoost ?? 1;

  const primary = TonalPalette.fromHueAndChroma(
    seedHct.hue,
    Math.max(36, seedHct.chroma * boost),
  );
  const secondary = spec.secondarySeed
    ? (() => {
        const s = Hct.fromInt(argbFromHex(spec.secondarySeed));
        return TonalPalette.fromHueAndChroma(s.hue, Math.max(18, s.chroma));
      })()
    : TonalPalette.fromHueAndChroma(seedHct.hue, 18);

  const tertiary = spec.tertiarySeed
    ? (() => {
        const t = Hct.fromInt(argbFromHex(spec.tertiarySeed));
        return TonalPalette.fromHueAndChroma(t.hue, Math.max(26, t.chroma));
      })()
    : TonalPalette.fromHueAndChroma((seedHct.hue + 60) % 360, 28);

  const neutral = TonalPalette.fromHueAndChroma(seedHct.hue, 5);
  const neutralVariant = TonalPalette.fromHueAndChroma(seedHct.hue, 9);
  const error = TonalPalette.fromHueAndChroma(25, 84);

  const light: Md3ColorRoles = {
    primary: toneHex(primary, 40),
    "on-primary": toneHex(primary, 100),
    "primary-container": toneHex(primary, 90),
    "on-primary-container": toneHex(primary, 10),
    "primary-fixed": toneHex(primary, 90),
    "primary-fixed-dim": toneHex(primary, 80),
    "on-primary-fixed": toneHex(primary, 10),
    "on-primary-fixed-variant": toneHex(primary, 30),
    secondary: toneHex(secondary, 40),
    "on-secondary": toneHex(secondary, 100),
    "secondary-container": toneHex(secondary, 90),
    "on-secondary-container": toneHex(secondary, 10),
    "secondary-fixed": toneHex(secondary, 90),
    "secondary-fixed-dim": toneHex(secondary, 80),
    "on-secondary-fixed": toneHex(secondary, 10),
    "on-secondary-fixed-variant": toneHex(secondary, 30),
    tertiary: toneHex(tertiary, 40),
    "on-tertiary": toneHex(tertiary, 100),
    "tertiary-container": toneHex(tertiary, 90),
    "on-tertiary-container": toneHex(tertiary, 10),
    "tertiary-fixed": toneHex(tertiary, 90),
    "tertiary-fixed-dim": toneHex(tertiary, 80),
    "on-tertiary-fixed": toneHex(tertiary, 10),
    "on-tertiary-fixed-variant": toneHex(tertiary, 30),
    background: toneHex(neutral, 96),
    "on-background": toneHex(neutral, 10),
    surface: toneHex(neutral, 96),
    "surface-dim": toneHex(neutral, 87),
    "surface-bright": toneHex(neutral, 98),
    "surface-container-lowest": "#FFFFFF",
    "surface-container-low": toneHex(neutral, 98),
    "surface-container": toneHex(neutral, 93),
    "surface-container-high": toneHex(neutral, 90),
    "surface-container-highest": toneHex(neutral, 86),
    "on-surface": toneHex(neutral, 10),
    "on-surface-variant": toneHex(neutralVariant, 30),
    outline: toneHex(neutralVariant, 48),
    "outline-variant": toneHex(neutralVariant, 83),
    "inverse-surface": toneHex(neutral, 20),
    "inverse-on-surface": toneHex(neutral, 95),
    "inverse-primary": toneHex(primary, 80),
    scrim: "#000000",
    error: toneHex(error, 40),
    "on-error": toneHex(error, 100),
    "error-container": toneHex(error, 90),
    "on-error-container": toneHex(error, 10),
    warning: toneHex(tertiary, 40),
    success: toneHex(primary, 40),
    info: toneHex(secondary, 40),
  };

  const dark: Md3ColorRoles = {
    primary: toneHex(primary, 80),
    "on-primary": toneHex(primary, 20),
    "primary-container": toneHex(primary, 30),
    "on-primary-container": toneHex(primary, 90),
    "primary-fixed": toneHex(primary, 90),
    "primary-fixed-dim": toneHex(primary, 80),
    "on-primary-fixed": toneHex(primary, 10),
    "on-primary-fixed-variant": toneHex(primary, 30),
    secondary: toneHex(secondary, 80),
    "on-secondary": toneHex(secondary, 20),
    "secondary-container": toneHex(secondary, 30),
    "on-secondary-container": toneHex(secondary, 90),
    "secondary-fixed": toneHex(secondary, 90),
    "secondary-fixed-dim": toneHex(secondary, 80),
    "on-secondary-fixed": toneHex(secondary, 10),
    "on-secondary-fixed-variant": toneHex(secondary, 30),
    tertiary: toneHex(tertiary, 80),
    "on-tertiary": toneHex(tertiary, 20),
    "tertiary-container": toneHex(tertiary, 30),
    "on-tertiary-container": toneHex(tertiary, 90),
    "tertiary-fixed": toneHex(tertiary, 90),
    "tertiary-fixed-dim": toneHex(tertiary, 80),
    "on-tertiary-fixed": toneHex(tertiary, 10),
    "on-tertiary-fixed-variant": toneHex(tertiary, 30),
    background: toneHex(neutral, 6),
    "on-background": toneHex(neutral, 90),
    surface: toneHex(neutral, 6),
    "surface-dim": toneHex(neutral, 6),
    "surface-bright": toneHex(neutral, 24),
    "surface-container-lowest": toneHex(neutral, 4),
    "surface-container-low": toneHex(neutral, 10),
    "surface-container": toneHex(neutral, 12),
    "surface-container-high": toneHex(neutral, 17),
    "surface-container-highest": toneHex(neutral, 22),
    "on-surface": toneHex(neutral, 90),
    "on-surface-variant": toneHex(neutralVariant, 80),
    outline: toneHex(neutralVariant, 60),
    "outline-variant": toneHex(neutralVariant, 30),
    "inverse-surface": toneHex(neutral, 90),
    "inverse-on-surface": toneHex(neutral, 20),
    "inverse-primary": toneHex(primary, 40),
    scrim: "#000000",
    error: toneHex(error, 80),
    "on-error": toneHex(error, 20),
    "error-container": toneHex(error, 30),
    "on-error-container": toneHex(error, 90),
    warning: toneHex(tertiary, 80),
    success: toneHex(primary, 80),
    info: toneHex(secondary, 80),
  };

  return { light, dark };
}

function deriveCraftModeColors(
  roles: Md3ColorRoles,
  overrides?: Partial<ThemeCraftModeColors>,
): ThemeCraftModeColors {
  return {
    frame: roles.outline,
    cardBorder: roles["outline-variant"],
    cardShadow: roles.scrim,
    slotBorder: roles["outline-variant"],
    primaryFace: roles.primary,
    primaryHi: roles["primary-fixed"],
    primaryLip: roles["on-primary-fixed"],
    primaryOn: roles["on-primary"],
    secondaryFace: roles["secondary-container"],
    secondaryHi: roles["secondary-fixed"],
    secondaryLip: roles["on-secondary-fixed"],
    secondaryOn: roles["on-secondary-container"],
    ...overrides,
  };
}

/**
 * 定义并构建一个强类型 MD3E 主题包。
 */
export function defineMd3eTheme(spec: Md3eThemeSeedSpec): Md3eThemePackage {
  const generated = generateHctPalettes(spec);
  const light: Md3ColorRoles = {
    ...generated.light,
    ...spec.overrides?.light,
  };
  const dark: Md3ColorRoles = {
    ...generated.dark,
    ...spec.overrides?.dark,
  };

  const shape: Md3ShapeScale = {
    ...DEFAULT_SHAPE_SCALE,
    ...spec.shape,
  };
  const state: Md3StateTokens = {
    ...DEFAULT_STATE_TOKENS,
    ...spec.state,
  };
  const elevation: Md3ElevationTokens = {
    ...DEFAULT_ELEVATION_TOKENS,
    ...spec.elevation,
  };
  const typography: Md3TypographyTokens = {
    ...DEFAULT_TYPOGRAPHY_TOKENS,
    ...spec.typography,
  };
  const layout: Md3LayoutTokens = {
    ...DEFAULT_LAYOUT_TOKENS,
    ...spec.layout,
  };
  const motion: Md3MotionSystem = {
    standardDurationScale:
      spec.motion?.standardDurationScale ??
      DEFAULT_MOTION_SYSTEM.standardDurationScale,
    presets: {
      ...DEFAULT_MOTION_SYSTEM.presets,
      ...spec.motion?.presets,
    },
  };
  const craft: ThemeCraftTokens = {
    surfaceStyle: spec.craft?.surfaceStyle ?? "md3e",
    iconPack: spec.craft?.iconPack ?? "modern",
    borderWidth: spec.craft?.borderWidth ?? "1px",
    buttonLip: spec.craft?.buttonLip ?? "0px",
    cardLip: spec.craft?.cardLip ?? "0px",
    bevelSize: spec.craft?.bevelSize ?? "0px",
    gridSize: spec.craft?.gridSize ?? "0px",
    light: deriveCraftModeColors(light, spec.craft?.light),
    dark: deriveCraftModeColors(dark, spec.craft?.dark),
  };

  return {
    id: spec.id,
    name: spec.name,
    description: spec.description,
    family: spec.family ?? "emerald",
    seed: spec.seed.toUpperCase(),
    palette: { light, dark },
    preview: {
      light: [light.primary, light.secondary, light.tertiary],
      dark: [dark.primary, dark.secondary, dark.tertiary],
    },
    shape,
    state,
    elevation,
    typography,
    layout,
    motion,
    craft,
  };
}

/**
 * 定义并构建一个 MC Ore UI 像素硬边主题包（自动注入 2px/2px/3px 硬边工艺标尺与双态中性表面）。
 */
export function definePixelTheme(
  spec: Md3eThemeSeedSpec & {
    primaryCraft: {
      primaryFace: string;
      primaryHi: string;
      primaryLip: string;
      primaryOn: string;
    };
  },
): Md3eThemePackage {
  const pkg = defineMd3eTheme({
    ...spec,
    overrides: {
      light: {
        ...PIXEL_SURFACE_LIGHT_OVERRIDES,
        ...spec.overrides?.light,
      },
      dark: {
        ...PIXEL_SURFACE_DARK_OVERRIDES,
        ...spec.overrides?.dark,
      },
    },
    shape: {
      ...PIXEL_SHAPE_SCALE,
      ...spec.shape,
    },
    elevation: {
      cardLight: "none",
      menu: "none",
      dialog: "none",
      darkAtmospherePercent: 0,
      ...spec.elevation,
    },
    layout: {
      panelRadiusPx: 0,
      ...spec.layout,
    },
    motion: {
      standardDurationScale: PIXEL_MOTION_SYSTEM.standardDurationScale,
      presets: {
        ...PIXEL_MOTION_SYSTEM.presets,
        ...spec.motion?.presets,
      },
    },
    craft: {
      ...PIXEL_CRAFT_BASE,
      ...spec.craft,
      light: {
        ...PIXEL_CRAFT_LIGHT_DEFAULTS,
        ...spec.primaryCraft,
        ...spec.craft?.light,
      },
      dark: {
        ...PIXEL_CRAFT_DARK_DEFAULTS,
        ...spec.primaryCraft,
        ...spec.craft?.dark,
      },
    },
  });

  return {
    ...pkg,
    preview: {
      light: [pkg.craft.light.primaryFace, pkg.craft.light.primaryHi, pkg.craft.light.cardBorder],
      dark: [pkg.craft.dark.primaryFace, pkg.craft.dark.primaryHi, pkg.craft.dark.cardBorder],
    },
  };
}

function serializeColorVars(roles: Md3ColorRoles): string {
  return MD3_COLOR_ROLE_KEYS.map((key) => `--m3-${key}:${roles[key]};`).join(
    "",
  );
}

function serializeCraftColorVars(craft: ThemeCraftModeColors): string {
  return (
    `--m3-pixel-frame:${craft.frame};` +
    `--m3-card-border:${craft.cardBorder};` +
    `--m3-card-shadow-color:${craft.cardShadow};` +
    `--m3-slot-border:${craft.slotBorder};` +
    `--m3-btn-primary-bg:${craft.primaryFace};` +
    `--m3-btn-primary-fg:${craft.primaryOn};` +
    `--m3-btn-primary-hi:${craft.primaryHi};` +
    `--m3-btn-primary-lip:${craft.primaryLip};` +
    `--m3-btn-secondary-bg:${craft.secondaryFace};` +
    `--m3-btn-secondary-fg:${craft.secondaryOn};` +
    `--m3-btn-secondary-hi:${craft.secondaryHi};` +
    `--m3-btn-secondary-lip:${craft.secondaryLip};`
  );
}

/**
 * 将主题包编译为包裹在 `@layer tokens` 内的完整 CSS 文本。
 *
 * 同时输出浅色（默认）与深色选择器块，首帧只需切换 `<html data-theme-variant>` 即可原生零闪烁生效。
 */
export function compileThemeCss(theme: Md3eThemePackage): string {
  const { shape, state, elevation, typography, layout, motion, craft } = theme;
  const presets = motion.presets;
  const scale = motion.standardDurationScale;

  const sharedVars =
    `--app-font:${typography.sans};` +
    `--app-body-size:${typography.bodySizePx}px;` +
    `--app-width:${layout.contentWidthPx}px;` +
    `--app-section-gap:${layout.sectionGapPx}px;` +
    `--app-grid-gap:${layout.gridGapPx}px;` +
    `--app-panel-radius:${layout.panelRadiusPx}px;` +
    `--app-heading-weight:${typography.headingWeight};` +
    `--m3-font-display:${typography.display};` +
    `--m3-font-mono:${typography.mono};` +
    `--m3-weight-display:${typography.displayWeight};` +
    `--m3-weight-label:${typography.labelWeight};` +
    `--m3-border-width:${craft.borderWidth};` +
    `--m3-btn-lip:${craft.buttonLip};` +
    `--m3-card-lip:${craft.cardLip};` +
    `--m3-bevel-size:${craft.bevelSize};` +
    `--m3-grid-size:${craft.gridSize};` +
    `--m3-shape-xs:${shape.xs};` +
    `--m3-shape-sm:${shape.sm};` +
    `--m3-shape-md:${shape.md};` +
    `--m3-shape-lg:${shape.lg};` +
    `--m3-shape-xl:${shape.xl};` +
    `--m3-shape-pill-btn:${shape.pillBtn};` +
    `--m3-shape-full:${shape.full};` +
    `--m3-shape-pressed:${shape.pressed};` +
    `--m3-shape-selected:${shape.selected};` +
    `--m3-state-hover-opacity:${state.hoverOpacity};` +
    `--m3-state-focus-opacity:${state.focusOpacity};` +
    `--m3-state-pressed-opacity:${state.pressedOpacity};` +
    `--m3-state-disabled-opacity:${state.disabledOpacity};` +
    `--m3-shadow-card-light:${elevation.cardLight};` +
    `--m3-shadow-menu:${elevation.menu};` +
    `--m3-shadow-dialog:${elevation.dialog};` +
    `--m3-motion-spatial-fast:${presets.spatialFast.easing};` +
    `--m3-motion-spatial-fast-duration:${presets.spatialFast.duration}ms;` +
    `--m3-motion-spatial-default:${presets.spatialDefault.easing};` +
    `--m3-motion-spatial-default-duration:${presets.spatialDefault.duration}ms;` +
    `--m3-motion-spatial-slow:${presets.spatialSlow.easing};` +
    `--m3-motion-spatial-slow-duration:${presets.spatialSlow.duration}ms;` +
    `--m3-motion-effect-fast:${presets.effectFast.easing};` +
    `--m3-motion-effect-fast-duration:${presets.effectFast.duration}ms;` +
    `--m3-motion-effect-default:${presets.effectDefault.easing};` +
    `--m3-motion-effect-default-duration:${presets.effectDefault.duration}ms;` +
    `--m3-motion-effect-slow:${presets.effectSlow.easing};` +
    `--m3-motion-effect-slow-duration:${presets.effectSlow.duration}ms;`;

  const pixelGridBg =
    `linear-gradient(to right, color-mix(in srgb, var(--m3-on-background) 4%, transparent) 1px, transparent 1px),` +
    `linear-gradient(to bottom, color-mix(in srgb, var(--m3-on-background) 4%, transparent) 1px, transparent 1px)`;

  const lightAtmosphere =
    craft.surfaceStyle === "pixel" ? pixelGridBg : "none";

  const darkAtmosphere =
    craft.surfaceStyle === "pixel"
      ? pixelGridBg
      : elevation.darkAtmospherePercent > 0
        ? `radial-gradient(ellipse 70% 45% at 62% 44%, color-mix(in srgb, var(--m3-primary) ${elevation.darkAtmospherePercent}%, transparent), transparent 72%)`
        : "none";

  const rootAndLightBlock =
    `:root,[data-theme-variant="light"]{` +
    `${sharedVars}` +
    `${serializeColorVars(theme.palette.light)}` +
    `${serializeCraftColorVars(craft.light)}` +
    `--m3-atmosphere-bg:${lightAtmosphere};` +
    `font-family:var(--app-font);` +
    `font-size:var(--app-body-size);` +
    `}`;

  const darkBlock =
    `[data-theme-variant="dark"]{` +
    `${serializeColorVars(theme.palette.dark)}` +
    `${serializeCraftColorVars(craft.dark)}` +
    `--m3-atmosphere-bg:${darkAtmosphere};` +
    `}`;

  const standardBlock =
    `[data-md3e-scheme="standard"]{` +
    `--m3-motion-spatial-fast:${presets.spatialFast.standardEasing ?? "cubic-bezier(0.2, 0, 0, 1)"};` +
    `--m3-motion-spatial-fast-duration:${Math.round(presets.spatialFast.duration * scale)}ms;` +
    `--m3-motion-spatial-default:${presets.spatialDefault.standardEasing ?? "cubic-bezier(0.2, 0, 0, 1)"};` +
    `--m3-motion-spatial-default-duration:${Math.round(presets.spatialDefault.duration * scale)}ms;` +
    `--m3-motion-spatial-slow:${presets.spatialSlow.standardEasing ?? "cubic-bezier(0.2, 0, 0, 1)"};` +
    `--m3-motion-spatial-slow-duration:${Math.round(presets.spatialSlow.duration * scale)}ms;` +
    `--m3-shape-pressed:var(--m3-shape-md);` +
    `}`;

  const fallbackBlock =
    `@supports not (animation-timing-function: linear(0, 1)){` +
    `:root{` +
    `--m3-motion-spatial-fast:${presets.spatialFast.standardEasing ?? "cubic-bezier(0.2, 0, 0, 1)"};` +
    `--m3-motion-spatial-default:${presets.spatialDefault.standardEasing ?? "cubic-bezier(0.2, 0, 0, 1)"};` +
    `--m3-motion-spatial-slow:${presets.spatialSlow.standardEasing ?? "cubic-bezier(0.2, 0, 0, 1)"};` +
    `}}`;

  return `@layer tokens{\n${rootAndLightBlock}\n${darkBlock}\n${standardBlock}\n${fallbackBlock}\n}`;
}

/** 主题框架正式声明的全部合法 CSS 自定义属性名集合（供 AST 静态门禁校验）。 */
export const ALL_DECLARED_CSS_VARS: ReadonlySet<string> = new Set([
  "--app-font",
  "--app-body-size",
  "--app-width",
  "--app-section-gap",
  "--app-grid-gap",
  "--app-panel-radius",
  "--app-heading-weight",
  "--m3-font-display",
  "--m3-font-mono",
  "--m3-weight-display",
  "--m3-weight-label",
  "--m3-border-width",
  "--m3-btn-lip",
  "--m3-card-lip",
  "--m3-bevel-size",
  "--m3-grid-size",
  "--m3-pixel-frame",
  "--m3-card-border",
  "--m3-card-shadow-color",
  "--m3-slot-border",
  "--m3-btn-primary-bg",
  "--m3-btn-primary-fg",
  "--m3-btn-primary-hi",
  "--m3-btn-primary-lip",
  "--m3-btn-secondary-bg",
  "--m3-btn-secondary-fg",
  "--m3-btn-secondary-hi",
  "--m3-btn-secondary-lip",
  "--m3-shape-xs",
  "--m3-shape-sm",
  "--m3-shape-md",
  "--m3-shape-lg",
  "--m3-shape-xl",
  "--m3-shape-pill-btn",
  "--m3-shape-full",
  "--m3-shape-pressed",
  "--m3-shape-selected",
  "--m3-state-hover-opacity",
  "--m3-state-focus-opacity",
  "--m3-state-pressed-opacity",
  "--m3-state-disabled-opacity",
  "--m3-shadow-card-light",
  "--m3-shadow-menu",
  "--m3-shadow-dialog",
  "--m3-atmosphere-bg",
  "--m3-motion-spatial-fast",
  "--m3-motion-spatial-fast-duration",
  "--m3-motion-spatial-default",
  "--m3-motion-spatial-default-duration",
  "--m3-motion-spatial-slow",
  "--m3-motion-spatial-slow-duration",
  "--m3-motion-effect-fast",
  "--m3-motion-effect-fast-duration",
  "--m3-motion-effect-default",
  "--m3-motion-effect-default-duration",
  "--m3-motion-effect-slow",
  "--m3-motion-effect-slow-duration",
  ...MD3_COLOR_ROLE_KEYS.map((key) => `--m3-${key}`),
]);
