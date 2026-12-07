<script setup lang="ts">
import { ref } from "vue";
import { toUserMessage } from "../lib/api";
import { useAuth } from "../stores/auth";
import { useWorkspace } from "../stores/workspace";
import AppDialog from "./AppDialog.vue";

const open = defineModel<boolean>({ default: false });
const auth = useAuth();
const world = useWorkspace();
const username = ref("");
const password = ref("");
const newPassword = ref("");
const confirmPassword = ref("");
const changingPassword = ref(false);

/** 提交登录请求，非首次登录场景下成功后关闭对话框。 */
async function login() {
  try {
    await auth.login(username.value, password.value);
    if (!auth.principal?.mustChangePassword) open.value = false;
  } catch {}
}

/** 校验两次输入一致后提交新密码，失败时把错误信息写入 auth store。 */
async function changePassword() {
  if (newPassword.value !== confirmPassword.value) {
    auth.error = "两次输入的密码不一致";
    return;
  }
  changingPassword.value = true;
  try {
    await auth.changePassword(newPassword.value);
    open.value = false;
  } catch (error) {
    auth.error = toUserMessage(error, "修改密码失败，请稍后重试");
  } finally {
    changingPassword.value = false;
  }
}

function submit() {
  if (auth.principal?.mustChangePassword) {
    void changePassword();
  } else {
    void login();
  }
}
</script>

<template>
  <AppDialog
    v-model="open"
    :title="
      auth.principal?.mustChangePassword
        ? '设置新密码'
        : `登录${world.t('site.title')}`
    "
    max-width="520px"
    :close-on-backdrop="!auth.principal?.mustChangePassword"
  >
    <form id="login-dialog-form" class="field-stack" @submit.prevent="submit">
      <template v-if="!auth.principal?.mustChangePassword">
        <label class="md3e-field">
          <span class="md3e-field-label">账号</span>
          <input
            v-model="username"
            type="text"
            class="md3e-input"
            autocomplete="username"
          />
        </label>
        <label class="md3e-field">
          <span class="md3e-field-label">密码</span>
          <input
            v-model="password"
            type="password"
            class="md3e-input"
            autocomplete="current-password"
          />
        </label>
      </template>
      <template v-else>
        <p>首次登录请设置新密码。</p>
        <label class="md3e-field">
          <span class="md3e-field-label">新密码</span>
          <input
            v-model="newPassword"
            type="password"
            class="md3e-input"
            autocomplete="new-password"
            minlength="12"
          />
        </label>
        <label class="md3e-field">
          <span class="md3e-field-label">再次输入新密码</span>
          <input
            v-model="confirmPassword"
            type="password"
            class="md3e-input"
            autocomplete="new-password"
            minlength="12"
          />
        </label>
      </template>
      <div v-if="auth.error" role="alert" class="md3e-alert md3e-alert--error">
        <div class="md3e-alert-main">
          <div class="md3e-alert-body">{{ auth.error }}</div>
        </div>
      </div>
    </form>

    <template #actions>
      <button
        type="button"
        class="md3e-btn md3e-btn--text"
        :disabled="!!auth.principal?.mustChangePassword"
        @click="open = false"
      >
        取消
      </button>
      <button
        type="submit"
        form="login-dialog-form"
        class="md3e-btn md3e-btn--filled"
        :disabled="auth.loading || changingPassword"
      >
        {{ auth.principal?.mustChangePassword ? "保存新密码" : "登录" }}
      </button>
    </template>
  </AppDialog>
</template>
