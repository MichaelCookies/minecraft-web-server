<script setup lang="ts">
import { watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import LoginDialog from "../components/LoginDialog.vue";
import { useAuth } from "../stores/auth";
const router = useRouter();
const route = useRoute();
const auth = useAuth();
watch(
  () => auth.principal?.mustChangePassword,
  (mustChange) => {
    if (auth.loggedIn && !mustChange)
      router.replace(String(route.query.redirect || "/"));
  },
);
</script>

<template>
  <div class="login-page" data-md3e-scheme="standard">
    <LoginDialog :model-value="true" @update:model-value="router.push('/')" />
  </div>
</template>
