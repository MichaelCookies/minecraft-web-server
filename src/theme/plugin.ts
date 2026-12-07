import {
  computed,
  inject,
  readonly,
  ref,
  watch,
  type App,
  type ComputedRef,
  type InjectionKey,
  type Ref,
} from "vue";
import {
  DEFAULT_THEME_ID,
  builtinThemeMap,
  builtinThemePacks,
  builtinThemes,
  defaultTheme,
  resolveCounterpartThemeId,
  resolveThemePackage,
  themesForPack,
  type Md3eThemePackage,
  type ThemePackMeta,
  type ThemeSurfaceStyle,
} from "../../shared/builtins";
import { compileThemeCss } from "../../shared/theme";

export type ThemePreference = "auto" | "light" | "dark";
export type ThemeVariant = "light" | "dark";

export const PERSONAL_VARIANT_KEY = "micky-game-world.personal-variant";
export const PERSONAL_THEME_KEY = "micky-game-world.personal-theme";
export const SITE_THEME_CACHE_KEY = "micky-game-world.site-theme";
const STYLE_ELEMENT_ID = "md3e-theme-tokens";

export interface Md3eThemeRuntime {
  readonly packs: readonly ThemePackMeta[];
  readonly themes: readonly Md3eThemePackage[];
  readonly activePackId: ComputedRef<ThemeSurfaceStyle>;
  readonly packThemes: ComputedRef<readonly Md3eThemePackage[]>;
  readonly personalPreference: Readonly<Ref<ThemePreference>>;
  readonly personalThemeId: Readonly<Ref<string | null>>;
  readonly siteThemeId: Readonly<Ref<string>>;
  readonly activeThemeId: ComputedRef<string>;
  readonly activeTheme: ComputedRef<Md3eThemePackage>;
  readonly resolvedVariant: ComputedRef<ThemeVariant>;
  setPreference(preference: ThemePreference): void;
  setPack(packId: ThemeSurfaceStyle): void;
  setTheme(themeId: string | null): void;
  syncSiteDefaults(defaults: {
    activeTheme?: string;
    activeVariant?: ThemeVariant;
  }): void;
  resetPersonalAppearance(): void;
  dispose(): void;
  install(app: App): void;
}

const THEME_KEY: InjectionKey<Md3eThemeRuntime> = Symbol("md3e-theme");
let singletonRuntime: Md3eThemeRuntime | null = null;

function resolveSystemVariant(): ThemeVariant {
  if (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  ) {
    return "dark";
  }
  return "light";
}

function readSavedPreference(): ThemePreference {
  if (typeof localStorage === "undefined") return "auto";
  const raw = localStorage.getItem(PERSONAL_VARIANT_KEY);
  return raw === "light" || raw === "dark" || raw === "auto" ? raw : "auto";
}

function readSavedThemeId(): string | null {
  if (typeof localStorage === "undefined") return null;
  const raw = localStorage.getItem(PERSONAL_THEME_KEY);
  return raw && builtinThemeMap.has(raw) ? raw : null;
}

function readCachedSiteThemeId(): string {
  if (typeof localStorage === "undefined") return DEFAULT_THEME_ID;
  const raw = localStorage.getItem(SITE_THEME_CACHE_KEY);
  return raw && builtinThemeMap.has(raw) ? raw : DEFAULT_THEME_ID;
}

function ensureStyleElement(): HTMLStyleElement | null {
  if (typeof document === "undefined") return null;
  let el = document.getElementById(STYLE_ELEMENT_ID) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement("style");
    el.id = STYLE_ELEMENT_ID;
    document.head.prepend(el);
  }
  return el;
}

/**
 * 创建 MD3E 运行时主题插件：在挂载前同步注入 `@layer tokens`，统一接管主题包与深浅模式。
 */
export function createMd3eTheme(): Md3eThemeRuntime {
  const personalPreference = ref<ThemePreference>(readSavedPreference());
  const personalThemeId = ref<string | null>(readSavedThemeId());
  const siteThemeId = ref<string>(readCachedSiteThemeId());
  const systemVariant = ref<ThemeVariant>(resolveSystemVariant());

  const activeTheme = computed<Md3eThemePackage>(() =>
    resolveThemePackage(personalThemeId.value || siteThemeId.value),
  );
  const activeThemeId = computed(() => activeTheme.value.id);
  const activePackId = computed<ThemeSurfaceStyle>(
    () => activeTheme.value.craft.surfaceStyle,
  );
  const packThemes = computed<readonly Md3eThemePackage[]>(() =>
    themesForPack(activePackId.value),
  );

  const resolvedVariant = computed<ThemeVariant>(() =>
    personalPreference.value === "light" || personalPreference.value === "dark"
      ? personalPreference.value
      : systemVariant.value,
  );

  let lastCompiledId = "";

  function applyDomSync() {
    if (typeof document === "undefined") return;
    const theme = activeTheme.value;
    const variant = resolvedVariant.value;
    const styleEl = ensureStyleElement();
    if (styleEl && lastCompiledId !== theme.id) {
      styleEl.dataset.md3eTheme = theme.id;
      styleEl.textContent = compileThemeCss(theme);
      lastCompiledId = theme.id;
    }
    const root = document.documentElement;
    root.dataset.themeId = theme.id;
    root.dataset.themeVariant = variant;
    root.dataset.surfaceStyle = theme.craft.surfaceStyle;
    if (!root.dataset.md3eScheme) {
      root.dataset.md3eScheme = "expressive";
    }
    root.style.colorScheme = variant;
  }

  // 首帧同步写入 DOM 与 <head>，彻底消除白屏或默认配色闪烁
  applyDomSync();

  const stopWatch = watch([activeTheme, resolvedVariant], applyDomSync, {
    flush: "sync",
  });

  let mediaQuery: MediaQueryList | null = null;
  const onSystemChange = (event: MediaQueryListEvent) => {
    systemVariant.value = event.matches ? "dark" : "light";
  };
  if (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function"
  ) {
    mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    mediaQuery.addEventListener("change", onSystemChange);
  }

  function setPreference(preference: ThemePreference) {
    if (
      preference !== "auto" &&
      preference !== "light" &&
      preference !== "dark"
    ) {
      return;
    }
    personalPreference.value = preference;
    if (typeof localStorage !== "undefined") {
      if (preference === "auto") localStorage.removeItem(PERSONAL_VARIANT_KEY);
      else localStorage.setItem(PERSONAL_VARIANT_KEY, preference);
    }
  }

  function setPack(packId: ThemeSurfaceStyle) {
    if (packId !== "md3e" && packId !== "pixel") return;
    setTheme(resolveCounterpartThemeId(activeThemeId.value, packId));
  }

  function setTheme(themeId: string | null) {
    if (themeId !== null && !builtinThemeMap.has(themeId)) return;
    personalThemeId.value = themeId;
    if (typeof localStorage !== "undefined") {
      if (themeId === null) localStorage.removeItem(PERSONAL_THEME_KEY);
      else localStorage.setItem(PERSONAL_THEME_KEY, themeId);
    }
  }

  function syncSiteDefaults(defaults: {
    activeTheme?: string;
    activeVariant?: ThemeVariant;
  }) {
    if (defaults.activeTheme && builtinThemeMap.has(defaults.activeTheme)) {
      siteThemeId.value = defaults.activeTheme;
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(SITE_THEME_CACHE_KEY, defaults.activeTheme);
      }
    }
  }

  function resetPersonalAppearance() {
    personalPreference.value = "auto";
    personalThemeId.value = null;
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(PERSONAL_VARIANT_KEY);
      localStorage.removeItem(PERSONAL_THEME_KEY);
    }
  }

  function dispose() {
    stopWatch();
    mediaQuery?.removeEventListener("change", onSystemChange);
  }

  const runtime: Md3eThemeRuntime = {
    packs: builtinThemePacks,
    themes: builtinThemes,
    activePackId,
    packThemes,
    personalPreference: readonly(personalPreference),
    personalThemeId: readonly(personalThemeId),
    siteThemeId: readonly(siteThemeId),
    activeThemeId,
    activeTheme,
    resolvedVariant,
    setPreference,
    setPack,
    setTheme,
    syncSiteDefaults,
    resetPersonalAppearance,
    dispose,
    install(app: App) {
      app.provide(THEME_KEY, runtime);
    },
  };

  singletonRuntime = runtime;
  return runtime;
}

/** 在组件中获取响应式主题控制器。 */
export function useTheme(): Md3eThemeRuntime {
  const injected = inject(THEME_KEY, singletonRuntime);
  if (!injected) {
    return createMd3eTheme();
  }
  return injected;
}

/** 供非组件工具模块（如 MotionController）读取当前生效的主题包。 */
export function getActiveThemePackage(): Md3eThemePackage {
  return singletonRuntime?.activeTheme.value ?? defaultTheme;
}
