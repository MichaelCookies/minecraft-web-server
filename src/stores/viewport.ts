import { defineStore } from "pinia";
import { onBeforeUnmount, onMounted, ref, watch, type Ref } from "vue";

export type ViewportTargetKey = "heroTitle" | "announcements";

export interface ObserveViewportOptions {
  /** 是否要求页面已发生向下滚动才标记为命中（用于避免大屏首屏误收起导航项）。 */
  requireScroll?: boolean;
  /** 触发最小滚动阈值（px），默认 16。 */
  minScrollY?: number;
}

/**
 * 纯前端视口可见性状态仓库。
 *
 * 与业务数据仓库（useWorkspace）严格隔离：仅记录当前页面已挂载区块标题是否处于
 * Sticky 顶栏下方的未遮挡可视区域内，供顶栏执行同名信息去重与平滑显隐，不假定任何
 * 特定区块必然存在或固定排序。
 */
export const useViewport = defineStore("viewport", () => {
  const headerHeight = ref(64);
  const heroTitleInView = ref(false);
  const announcementsInView = ref(false);

  function setHeaderHeight(height: number) {
    const rounded = Math.max(0, Math.round(height));
    if (rounded > 0 && rounded !== headerHeight.value) {
      headerHeight.value = rounded;
    }
  }

  function setTargetInView(key: ViewportTargetKey, visible: boolean) {
    if (key === "heroTitle") {
      heroTitleInView.value = visible;
    } else {
      announcementsInView.value = visible;
    }
  }

  return {
    headerHeight,
    heroTitleInView,
    announcementsInView,
    setHeaderHeight,
    setTargetInView,
  };
});

/**
 * 监听目标元素是否处于 Sticky 顶栏下方的可视区域内，并在卸载时自动归位。
 */
export function useViewportPresence(
  elementRef: Ref<HTMLElement | null>,
  key: ViewportTargetKey,
  options: ObserveViewportOptions = {},
): void {
  const viewport = useViewport();
  const minScrollY = options.minScrollY ?? 16;

  let observer: IntersectionObserver | null = null;
  let intersecting = false;

  function measureRectVisible(el: HTMLElement): boolean {
    const rect = el.getBoundingClientRect();
    return (
      rect.bottom > viewport.headerHeight && rect.top < window.innerHeight
    );
  }

  function syncState() {
    if (typeof window === "undefined") return;
    const scrolledEnough = !options.requireScroll || window.scrollY > minScrollY;
    viewport.setTargetInView(key, intersecting && scrolledEnough);
  }

  function rebuildObserver() {
    observer?.disconnect();
    observer = null;
    if (typeof window === "undefined" || !elementRef.value) return;

    intersecting = measureRectVisible(elementRef.value);
    syncState();

    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          intersecting = entry.isIntersecting;
          syncState();
        },
        {
          rootMargin: `-${viewport.headerHeight}px 0px 0px 0px`,
          threshold: 0,
        },
      );
      observer.observe(elementRef.value);
    }
  }

  onMounted(() => {
    if (typeof window === "undefined") return;
    rebuildObserver();
    if (options.requireScroll) {
      window.addEventListener("scroll", syncState, { passive: true });
    }
  });

  watch(() => viewport.headerHeight, rebuildObserver);

  onBeforeUnmount(() => {
    observer?.disconnect();
    observer = null;
    if (typeof window !== "undefined" && options.requireScroll) {
      window.removeEventListener("scroll", syncState);
    }
    viewport.setTargetInView(key, false);
  });
}
