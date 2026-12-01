<template>
  <main class="entry" aria-labelledby="project-title">
    <div class="entry__panel">
      <h1 id="project-title" lang="en">Tech from the Inside Out</h1>
      <p lang="en">Understand. Experiment. Build.</p>
    </div>
  </main>
</template>

<style scoped>
.entry {
  display: grid;
  min-block-size: 100vh;
  min-block-size: 100svh;
  place-items: center;
  padding: var(--space-4);
}

.entry__panel {
  inline-size: min(100%, 40rem);
  padding: clamp(var(--space-5), 6vw, var(--space-8));
  border: 1px solid var(--color-border);
  border-radius: var(--radius-panel);
  background-color: var(--color-surface);
}

h1 {
  margin: 0;
  font-size: clamp(1.75rem, 5vw, 2.5rem);
  line-height: 1.2;
  letter-spacing: -0.03em;
}

p {
  margin: var(--space-3) 0 0;
  color: var(--color-text-muted);
}
</style>
