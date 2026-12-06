import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { api } from "../lib/api";
import type { ConfigKind, Overview } from "../../shared/workspace";
import { defaultContent, MISSING_TEXT_FALLBACK } from "../../shared/defaults";
export const useConfiguration = defineStore("configuration", () => {
  const data = ref<Overview | null>(null),
    error = ref("");
  let sequence = 0;
  const strings = computed(() =>
    data.value
      ? { ...defaultContent.strings, ...data.value.content.value.strings }
      : defaultContent.strings,
  );
  /** 按文案键取出站点文字；字段缺失时返回可读回退文案，严禁向界面裸露内部键名。 */
  function t(id: string, fallback: string = MISSING_TEXT_FALLBACK) {
    const value = strings.value[id];
    return value !== undefined ? value : fallback;
  }
  let latest: Promise<void> = Promise.resolve();
  /**
   * 拉取工作台总览数据。
   *
   * 通过序号与 abort 信号丢弃过期响应；并发调用时等待最新一次请求完成，
   * 保证返回后 data 反映最后一次 load 的结果。
   */
  async function load(signal?: AbortSignal) {
    const request = ++sequence;
    const pending = (async () => {
      try {
        const result = await api<Overview>("/api/workspace", { signal });
        if (!signal?.aborted && request === sequence) {
          data.value = result;
          error.value = "";
        }
      } catch (e) {
        if (!signal?.aborted && request === sequence)
          error.value = e instanceof Error ? e.message : String(e);
      }
    })();
    latest = pending;
    await pending;
    while (!signal?.aborted && latest !== pending) {
      const current = latest;
      await current;
      if (current === latest) break;
    }
  }
  /** 以乐观锁保存指定类别配置，成功后刷新本地数据。 */
  async function update(kind: ConfigKind, value: unknown, revision: string) {
    await api(`/api/${kind}`, { method: "PUT", body: { value, revision } });
    await load();
  }
  return { data, error, strings, t, load, update };
});
