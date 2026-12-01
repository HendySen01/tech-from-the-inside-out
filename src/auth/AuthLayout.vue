<script setup lang="ts">
import UiIcon from '../components/UiIcon.vue'
</script>

<template>
  <div class="auth-shell">
    <header class="auth-header">
      <a class="brand" href="/preview/overview">
        <span class="brand-mark"><UiIcon name="logo" /></span>
        <span>Inside Out<span class="brand-subtitle">DEVELOPER LAB</span></span>
      </a>
      <a class="auth-preview" href="/preview/overview"
        >访客预览 <UiIcon name="arrow"
      /></a>
    </header>
    <main class="auth-grid" aria-labelledby="auth-title">
      <section class="auth-brand-panel" aria-label="Tech from the Inside Out">
        <div class="auth-brand-graphic" aria-hidden="true">
          <span class="auth-orbit" />
          <span class="auth-orbit auth-orbit-inner" />
          <UiIcon name="logo" />
        </div>
        <div class="auth-brand-copy">
          <p lang="en">Tech from the<br /><em>Inside Out.</em></p>
          <span lang="en">Understand. Experiment. Build.</span>
        </div>
      </section>
      <section class="auth-card glass">
        <slot />
      </section>
    </main>
  </div>
</template>
