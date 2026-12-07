import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { api, toUserMessage } from "../lib/api";

type Principal = {
  accountId: string;
  username: string;
  role: "user" | "admin";
  mustChangePassword: boolean;
};
export const useAuth = defineStore("auth", () => {
  const principal = ref<Principal | null>(null);
  const loading = ref(false);
  const error = ref("");
  const loggedIn = computed(() => !!principal.value);
  const isAdmin = computed(() => principal.value?.role === "admin");
  /** 从服务端同步当前登录主体。 */
  async function load() {
    const result = await api<{ principal: Principal | null }>("/api/auth/me");
    principal.value = result.principal;
  }
  /**
   * 登录并记录登录主体。
   *
   * 失败时把错误信息写入 error 并重新抛出，loading 状态在结束时复位。
   */
  async function login(username: string, password: string) {
    loading.value = true;
    error.value = "";
    try {
      const result = await api<{ principal: Principal }>("/api/auth/login", {
        method: "POST",
        body: { username, password },
      });
      principal.value = result.principal;
    } catch (e) {
      error.value = toUserMessage(e, "登录未能完成，请稍后重试");
      throw e;
    } finally {
      loading.value = false;
    }
  }
  /** 注销当前会话并清除登录主体。 */
  async function logout() {
    await api("/api/auth/logout", { method: "POST" });
    principal.value = null;
  }

  /** 修改当前账号密码，成功后清除待改密标记。 */
  async function changePassword(password: string) {
    await api("/api/auth/password", { method: "POST", body: { password } });
    if (principal.value) principal.value.mustChangePassword = false;
  }
  return {
    principal,
    loading,
    error,
    loggedIn,
    isAdmin,
    load,
    login,
    logout,
    changePassword,
  };
});
