import { defineStore, storeToRefs } from "pinia";
import { computed, ref, onScopeDispose, watch } from "vue";
import { useConfiguration } from "./configuration";
import { useRuntime } from "./runtime";
import { WorkspaceConnection } from "../lib/connection";
import { useTheme } from "../theme/plugin";
import {
  deriveRuntime,
  deriveServer,
  serverDefinition,
  publishedPosts,
} from "../../shared/server-view";
import { defaultContent } from "../../shared/defaults";
import type { ConfigKind } from "../../shared/workspace";

export const useWorkspace = defineStore("workspace", () => {
  const config = useConfiguration(),
    runtime = useRuntime(),
    theme = useTheme();
  const connectionError = ref("");

  const error = computed(() =>
    [config.error, runtime.error, connectionError.value]
      .filter(Boolean)
      .join("\n"),
  );
  const connection = new WorkspaceConnection({
    initialize: async ({ signal, active }) => {
      await config.load(signal);
      if (active()) await Promise.all([runtime.fetchRuntime(signal)]);
    },
    poll: ({ signal }) => runtime.fetchRuntime(signal),
    changed: async (kind, { signal, active }) => {
      if (kind === "notices") return;
      if (kind !== "drafts") await config.load(signal);
      if (!active()) return;
      if (active() && kind === "settings") {
        await runtime.fetchRuntime(signal);
        if (active()) connection.schedule();
      }
    },
    interval: () => runtime.pollSeconds * 1000,
    error: (e) => {
      connectionError.value = e instanceof Error ? e.message : String(e);
    },
    tick: () => {
      runtime.now = Date.now();
    },
  });
  const owners = new Set<symbol>();

  function acquire() {
    const owner = Symbol();
    owners.add(owner);
    const ready = connection.start();
    return {
      ready,
      release: () => {
        if (owners.delete(owner) && owners.size === 0) connection.stop();
      },
    };
  }
  onScopeDispose(() => connection.stop());

  // 当服务端设置加载或变更时，将站点默认主题同步给主题运行时
  watch(
    () => config.data?.settings.value,
    (settings) => {
      if (settings) {
        theme.syncSiteDefaults({
          activeTheme: settings.activeTheme,
          activeVariant: settings.activeVariant,
        });
      }
    },
    { immediate: true },
  );

  async function update(kind: ConfigKind, value: unknown, revision: string) {
    await config.update(kind, value, revision);
  }
  const view = computed(() =>
    deriveRuntime(runtime.snapshot, runtime.now, runtime.staleSeconds),
  );
  const servers = computed(() =>
    (["java", "bedrock"] as const).map((id) =>
      deriveServer(
        serverDefinition(id, config.data?.content.value || defaultContent),
        runtime.snapshot,
        runtime.now,
        runtime.staleSeconds,
        runtime.versions,
      ),
    ),
  );
  const posts = computed(() => publishedPosts(config.data?.posts.value || []));

  return {
    ...storeToRefs(config),
    ...storeToRefs(runtime),
    error,
    view,
    servers,
    posts,
    t: config.t,
    load: () => config.load(),
    update,
    acquire,
    connect: () => connection.start(),
    disconnect: () => connection.stop(),
    schedule: () => connection.schedule(),
    fetchRuntime: () => runtime.fetchRuntime(),
  };
});
