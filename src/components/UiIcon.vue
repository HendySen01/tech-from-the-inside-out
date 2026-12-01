<script setup lang="ts">
const paths = {
  logo: 'm12 2 9 5v10l-9 5-9-5V7l9-5Zm0 0v10m-9 5 9-5 9 5M3 7l9 5 9-5m-9 5v10',
  overview: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  paths:
    'M6 7v10m2-5h4a4 4 0 0 0 4-4V7M6 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm0 14a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM16 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',
  classroom:
    'M3 5h6a3 3 0 0 1 3 3v12a3 3 0 0 0-3-3H3zm18 0h-6a3 3 0 0 0-3 3v12a3 3 0 0 1 3-3h6z',
  playground: 'M3 4h18v16H3zM7 9l3 3-3 3m6 0h4',
  arrow: 'M4 12h15m-6-6 6 6-6 6',
  diagonal: 'M6 18 18 6M8 6h10v10',
  chevron: 'm9 18 6-6-6-6',
  play: 'm8 5 12 7-12 7V5Z',
  pause: 'M9 5v14m6-14v14',
  step: 'm5 5 11 7-11 7V5Zm14 0v14',
  reset: 'M4 4v6h6m-6 0a8 8 0 1 1 1 7',
  check: 'm5 12 4 4L19 6',
  layers: 'm12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 4 9 5 9-5',
  code: 'm8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18',
  eye: 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Zm10-2a2 2 0 1 0 0 4 2 2 0 1 0 0-4Z',
  eyeOff:
    'm3 3 18 18M10 6a11.6 11.6 0 0 1 2-.2c6.5 0 10 6.2 10 6.2a14 14 0 0 1-2.7 3.1M6 7.6A15.2 15.2 0 0 0 2 12s3.5 6 10 6a10 10 0 0 0 4.3-.9',
} as const

defineProps<{ name: keyof typeof paths }>()
</script>

<template>
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.6"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    class="icon"
  >
    <path :d="paths[name]" />
  </svg>
</template>
