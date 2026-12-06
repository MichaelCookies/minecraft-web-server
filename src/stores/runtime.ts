import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { api } from "../lib/api";
import {
  snapshotSchema,
  fixture,
  type Settings,
  type Snapshot,
} from "../../shared/models";
import { useConfiguration } from "./configuration";
export const useRuntime = defineStore("runtime", () => {
  const config = useConfiguration();
  const runtime = ref<Snapshot | null>(null),
    runtimeSource = ref<"live" | "fixture">("live"),
    versions = ref<{ bedrock: string | null; observedBedrock: string | null }>({
      bedrock: null,
      observedBedrock: null,
    }),
    error = ref("");
  const temporaryPoll = ref<number | null>(null),
    temporaryStale = ref<number | null>(null);
  const isolatedScenario = ref<Settings["scenario"] | null>(null),
    scenarioTime = ref(Date.now()),
    now = ref(Date.now());
  const snapshot = computed(() =>
    isolatedScenario.value
      ? fixture(isolatedScenario.value, new Date(scenarioTime.value))
      : runtime.value,
  );
  const pollSeconds = computed(
    () =>
      (config.data?.settings.value.allowClientTiming && temporaryPoll.value) ||
      config.data?.settings.value.pollSeconds ||
      15,
  );
  const staleSeconds = computed(
    () =>
      (config.data?.settings.value.allowClientTiming && temporaryStale.value) ||
      config.data?.settings.value.staleSeconds ||
      60,
  );
  let sequence = 0;
  /**
   * 拉取运行时快照与版本信息。
   *
   * 过期或乱序的响应不会覆盖本地数据；allowClientTiming 开启时带上
   * 临时采样间隔供服务端参考。
   */
  async function fetchRuntime(signal?: AbortSignal) {
    const request = ++sequence;
    try {
      const interval = config.data?.settings.value.allowClientTiming
        ? temporaryPoll.value
        : null;
      const result = await api<{
        data: Snapshot | null;
        source: "live" | "fixture";
        versions?: { bedrock: string | null; observedBedrock: string | null };
      }>("/api/runtime" + (interval ? `?interval=${interval}` : ""), {
        signal,
      });
      const parsed = result.data ? snapshotSchema.parse(result.data) : null;
      if (signal?.aborted || request !== sequence) return;
      runtime.value = parsed;
      runtimeSource.value = result.source;
      versions.value = {
        bedrock: result.versions?.bedrock ?? null,
        observedBedrock: result.versions?.observedBedrock ?? null,
      };
      scenarioTime.value = Date.now();
      error.value = "";
    } catch (e) {
      if (!signal?.aborted && request === sequence)
        error.value = e instanceof Error ? e.message : String(e);
    }
  }
  return {
    runtime,
    runtimeSource,
    versions,
    error,
    temporaryPoll,
    temporaryStale,
    isolatedScenario,
    snapshot,
    pollSeconds,
    staleSeconds,
    now,
    fetchRuntime,
  };
});
