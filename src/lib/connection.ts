export type ConnectionContext = { signal: AbortSignal; active: () => boolean };
const articleChangeListeners = new Set<() => void>();

/**
 * 订阅文章变更事件（SSE `articles-change`）。
 *
 * 返回注销函数，仅推荐在文章列表或文章详情页挂载期间持有订阅。
 */
export function onArticlesChange(listener: () => void): () => void {
  articleChangeListeners.add(listener);
  return () => {
    articleChangeListeners.delete(listener);
  };
}
type Options = {
  initialize: (context: ConnectionContext) => Promise<void>;
  poll: (context: ConnectionContext) => Promise<void>;
  changed: (kind: string, context: ConnectionContext) => Promise<void>;
  interval: () => number;
  error: (error: unknown) => void;
  tick: () => void;
};
export class WorkspaceConnection {
  private controller: AbortController | null = null;
  private source: EventSource | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private clock: ReturnType<typeof setInterval> | null = null;
  private starting: Promise<void> | null = null;
  private generation = 0;
  constructor(private options: Options) {}
  /**
   * 返回当前连接的执行上下文。
   *
   * 上下文中的 active() 同时校验控制器与代次，旧连接上的回调由此失效。
   */
  private context(): ConnectionContext | null {
    const controller = this.controller,
      generation = this.generation;
    return controller
      ? {
          signal: controller.signal,
          active: () =>
            this.controller === controller &&
            this.generation === generation &&
            !controller.signal.aborted,
        }
      : null;
  }
  /** 打开事件流并启动初始化，重复调用时复用进行中的启动过程。 */
  start() {
    if (this.controller) return this.starting || Promise.resolve();
    this.controller = new AbortController();
    this.generation++;
    const context = this.context()!;
    this.starting = (async () => {
      // Open the event stream for the active connection.
      this.source = new EventSource("/api/events");
      this.source.addEventListener("change", (event) => {
        if (!context.active()) return;
        void (async () => {
          try {
            const { kind } = JSON.parse((event as MessageEvent).data);
            await this.options.changed(kind, context);
          } catch (error) {
            if (context.active()) this.options.error(error);
          }
        })();
      });
      this.source.addEventListener("articles-change", () => {
        if (!context.active()) return;
        for (const listener of articleChangeListeners) {
          try {
            listener();
          } catch {
            // Isolate individual page refresh callbacks from the SSE stream.
          }
        }
      });
      this.clock = setInterval(() => {
        if (context.active()) this.options.tick();
      }, 1000);
      try {
        await this.options.initialize(context);
      } catch (error) {
        if (context.active()) this.options.error(error);
      }
      if (context.active()) this.schedule();
    })().finally(() => {
      if (context.active()) this.starting = null;
    });
    return this.starting;
  }
  /** 安排下一次轮询，连接已停止时不执行任何操作。 */
  schedule() {
    if (this.timer) clearTimeout(this.timer);
    const context = this.context();
    if (!context?.active()) return;
    this.timer = setTimeout(async () => {
      this.timer = null;
      try {
        if (context.active()) await this.options.poll(context);
      } catch (error) {
        if (context.active()) this.options.error(error);
      }
      if (context.active()) this.schedule();
    }, this.options.interval());
  }
  /** 中断当前连接并清理事件流、定时器与轮询状态。 */
  stop() {
    this.generation++;
    this.controller?.abort();
    this.controller = null;
    this.source?.close();
    this.source = null;
    if (this.timer) clearTimeout(this.timer);
    if (this.clock) clearInterval(this.clock);
    this.timer = null;
    this.clock = null;
    this.starting = null;
  }
}
