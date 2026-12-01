<script setup lang="ts">
import { ref } from 'vue'
import { passwordLimits } from '../../shared/auth'
import UiIcon from '../components/UiIcon.vue'
import AuthLayout from './AuthLayout.vue'
import { authPage, submitAuth } from './session'

const props = defineProps<{ register: boolean; returnTo: string }>()
const emit = defineEmits<{ authenticated: [] }>()
const name = ref('')
const email = ref('')
const password = ref('')
const showPassword = ref(false)
const busy = ref(false)
const error = ref('')

async function submit() {
  if (busy.value) return
  if (props.register && !name.value.trim()) {
    error.value = '请输入显示名称。'
    return
  }
  busy.value = true
  error.value = ''
  const credentials = { email: email.value.trim(), password: password.value }
  const result = await (props.register
    ? submitAuth('sign-up/email', { ...credentials, name: name.value.trim() })
    : submitAuth('sign-in/email', credentials))
  if (!result) {
    emit('authenticated')
    return
  }
  error.value = result
  busy.value = false
}
</script>

<template>
  <AuthLayout>
    <h1 id="auth-title">{{ register ? '创建账户' : '登录' }}</h1>
    <p>
      {{ register ? '创建你的个人学习工作区。' : '回到你的个人学习工作区。' }}
    </p>
    <form class="auth-form" :aria-busy="busy" @submit.prevent="submit">
      <div v-if="register" class="auth-field">
        <label for="auth-name">显示名称</label>
        <input
          id="auth-name"
          v-model="name"
          name="name"
          autocomplete="nickname"
          maxlength="60"
          required
        />
      </div>
      <div class="auth-field">
        <label for="auth-email">邮箱</label>
        <input
          id="auth-email"
          v-model="email"
          name="email"
          type="email"
          autocomplete="username"
          maxlength="254"
          required
        />
      </div>
      <div class="auth-field">
        <label for="auth-password">密码</label>
        <div class="auth-password">
          <input
            id="auth-password"
            v-model="password"
            name="password"
            :type="showPassword ? 'text' : 'password'"
            :autocomplete="register ? 'new-password' : 'current-password'"
            :minlength="register ? passwordLimits.min : undefined"
            :maxlength="passwordLimits.max"
            :aria-describedby="register ? 'password-length' : undefined"
            required
          />
          <button
            type="button"
            class="auth-password-toggle"
            aria-controls="auth-password"
            :aria-label="showPassword ? '隐藏密码' : '显示密码'"
            @click="showPassword = !showPassword"
          >
            <UiIcon :name="showPassword ? 'eyeOff' : 'eye'" />
          </button>
        </div>
        <small v-if="register" id="password-length"
          >使用 {{ passwordLimits.min }}–{{
            passwordLimits.max
          }}
          个字符。</small
        >
      </div>
      <p v-if="error" class="auth-error" role="alert">{{ error }}</p>
      <button class="button primary auth-submit" type="submit" :disabled="busy">
        <span v-if="busy" class="auth-spinner" aria-hidden="true" />
        {{
          busy
            ? register
              ? '正在注册…'
              : '正在登录…'
            : register
              ? '创建账户'
              : '登录'
        }}
        <UiIcon v-if="!busy" name="arrow" />
      </button>
    </form>
    <p class="auth-switch">
      {{ register ? '已有账户？' : '还没有账户？' }}
      <a :href="authPage(register ? 'login' : 'register', returnTo)">{{
        register ? '登录' : '创建账户'
      }}</a>
    </p>
  </AuthLayout>
</template>
