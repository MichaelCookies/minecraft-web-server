<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useAuth } from "../stores/auth";

const auth = useAuth();
const username = ref("admin");
const password = ref("");
const attempted = ref(false);
onMounted(() => auth.load().catch(() => undefined));

/** 提交管理员登录表单，结果与错误信息通过 auth store 反馈到界面。 */
async function login() {
  attempted.value = true;
  try {
    await auth.login(username.value, password.value);
  } catch {
    // 错误信息通过 auth store 展示在表单提示区域
  }
}
</script>

<template>
  <slot v-if="auth.isAdmin && !auth.principal?.mustChangePassword" />
  <div
    v-else-if="auth.loggedIn && auth.principal?.mustChangePassword"
    role="alert"
    class="md3e-alert md3e-alert--info"
  >
    <div class="md3e-alert-main">
      <div class="md3e-alert-body">请先完成首次密码设置。</div>
    </div>
  </div>
  <article
    v-else-if="!auth.loggedIn"
    class="md3e-card md3e-card--elevation-base md3e-card--shape-xl auth-card"
  >
    <div class="workbench-body">
      <h1>管理员登录</h1>
      <p class="auth-lead">请输入管理员账号。</p>
      <form class="field-stack" @submit.prevent="login">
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
        <div
          v-if="attempted && auth.error"
          role="alert"
          class="md3e-alert md3e-alert--error"
        >
          <div class="md3e-alert-main">
            <div class="md3e-alert-body">{{ auth.error }}</div>
          </div>
        </div>
        <div class="action-row">
          <button
            type="submit"
            class="md3e-btn md3e-btn--filled"
            :disabled="auth.loading"
          >
            登录管理员账号
          </button>
        </div>
      </form>
    </div>
  </article>
  <div v-else role="alert" class="md3e-alert md3e-alert--error">
    <div class="md3e-alert-main">
      <div class="md3e-alert-body">
        当前账号没有管理员权限。请退出后使用管理员账号登录。
      </div>
    </div>
    <div class="md3e-alert-actions">
      <button
        type="button"
        class="md3e-btn md3e-btn--text md3e-btn--tone-error"
        @click="auth.logout"
      >
        退出登录
      </button>
    </div>
  </div>
</template>
