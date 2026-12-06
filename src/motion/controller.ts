import type { MotionPreset } from "../../shared/builtins";
import { getActiveThemePackage } from "../theme/plugin";

let linearEasingSupported: boolean | null = null;

/** 检测当前运行环境是否支持 CSS linear() 缓动曲线（结果缓存）。 */
export function supportsLinearEasing(): boolean {
  if (linearEasingSupported !== null) return linearEasingSupported;
  linearEasingSupported =
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("animation-timing-function", "linear(0, 1)");
  return linearEasingSupported;
}

export type MotionResult = {
  status: "finished" | "cancelled";
  target: "open" | "closed";
};

export class MotionController {
  state: "closed" | "opening" | "open" | "closing" = "closed";
  private sequence = 0;
  private settledState: "open" | "closed" = "closed";
  private active: {
    cancel: () => void;
    promise: Promise<MotionResult>;
    target: "open" | "closed";
  } | null = null;

  /**
   * 驱动元素在打开与关闭状态之间过渡，Standard 模式缩放比直接取自当前激活主题契约。
   */
  transition(
    element: HTMLElement,
    target: "open" | "closed",
    preset: MotionPreset,
    reduced = false,
  ): Promise<MotionResult> {
    if (this.active?.target === target) return this.active.promise;
    const current =
      this.active && typeof getComputedStyle === "function"
        ? getComputedStyle(element)
        : null;
    const start = current
      ? { opacity: current.opacity, transform: current.transform }
      : null;
    this.active?.cancel();
    const id = ++this.sequence;
    const inStandardScope =
      typeof element.closest === "function" &&
      element
        .closest("[data-md3e-scheme]")
        ?.getAttribute("data-md3e-scheme") === "standard";
    const activeTheme = getActiveThemePackage();
    const isSpatial = preset.track === "spatial";
    const standardScale = activeTheme.motion.standardDurationScale;
    const fallbackEasing =
      preset.standardEasing ?? "cubic-bezier(0.2, 0, 0, 1)";
    const duration =
      inStandardScope && isSpatial
        ? Math.round(preset.duration * standardScale)
        : preset.duration;
    const usesLinear = preset.easing.startsWith("linear(");
    const easing =
      (inStandardScope && isSpatial) || (usesLinear && !supportsLinearEasing())
        ? fallbackEasing
        : preset.easing;
    if (reduced || duration === 0 || !element.animate) {
      this.state = target;
      this.settledState = target;
      return Promise.resolve({ status: "finished", target });
    }
    this.state = target === "open" ? "opening" : "closing";
    const closedTransform = `translateY(${preset.distance}px) scale(${preset.scale})`;
    const openedTransform = "translateY(0px) scale(1)";
    const startTransform =
      start?.transform ?? (target === "open" ? closedTransform : openedTransform);
    const endTransform = target === "open" ? openedTransform : closedTransform;
    const startOpacity = start?.opacity ?? (target === "open" ? "0" : "1");
    const endOpacity = target === "open" ? "1" : "0";

    const effectPreset = activeTheme.motion.presets.effectDefault;
    const opacityDuration = isSpatial
      ? Math.min(duration, effectPreset.duration)
      : duration;
    const opacityEasing = isSpatial ? effectPreset.easing : easing;

    const transformAnimation = element.animate(
      [{ transform: startTransform }, { transform: endTransform }],
      { duration, easing, fill: "both" },
    );
    const opacityAnimation = element.animate(
      [{ opacity: startOpacity }, { opacity: endOpacity }],
      { duration: opacityDuration, easing: opacityEasing, fill: "both" },
    );

    let settle!: (result: MotionResult) => void;
    const promise = new Promise<MotionResult>((resolve) => {
      settle = resolve;
    });
    let settled = false;
    const finish = (cancelled: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      transformAnimation.cancel();
      opacityAnimation.cancel();
      if (id === this.sequence) {
        if (!cancelled) this.settledState = target;
        this.state = this.settledState;
        this.active = null;
      }
      settle({ status: cancelled ? "cancelled" : "finished", target });
    };
    const timer = setTimeout(
      () => finish(false),
      Math.max(duration, opacityDuration) + 150,
    );
    Promise.all([transformAnimation.finished, opacityAnimation.finished]).then(
      () => finish(false),
      () => finish(true),
    );
    this.active = { target, promise, cancel: () => finish(true) };
    return promise;
  }

  /** 取消当前动画并回到最近的稳定状态。 */
  cancel() {
    this.active?.cancel();
    this.active = null;
    this.sequence++;
  }
}
