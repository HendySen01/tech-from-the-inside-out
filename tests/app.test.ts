// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { createApp, nextTick } from 'vue'

afterEach(() => {
  document.body.replaceChildren()
  window.history.replaceState(null, '', '/')
})

test('steps the selected preset and disables playback after a draft edit', async () => {
  window.history.replaceState(null, '', '/preview/playground')
  const root = document.createElement('div')
  document.body.append(root)
  const { default: App } = await import('../src/App.vue')
  const app = createApp(App)
  app.mount(root)

  try {
    expect(root.querySelector('main h1')?.textContent).toBe('代码实验室')
    const preset = root.querySelector<HTMLSelectElement>('#lab-preset')!
    preset.value = 'copy'
    preset.dispatchEvent(new Event('change'))
    await nextTick()

    const control = (name: string) =>
      [...root.querySelectorAll('button')].find(
        (button) => button.textContent?.trim() === name,
      )!

    for (let step = 0; step < 4; step += 1) {
      control('单步').click()
      await nextTick()
    }
    expect(root.querySelector('.console-result')?.textContent).toContain('1 2')

    const editor = root.querySelector<HTMLTextAreaElement>('#lab-editor')!
    editor.value = 'console.log("draft")'
    editor.dispatchEvent(new Event('input'))
    await nextTick()
    expect(control('运行模拟').disabled).toBe(true)
    expect(root.querySelector('.console-result')).toBeNull()

    control('恢复预设').click()
    await nextTick()
    expect(control('运行模拟').disabled).toBe(false)
    expect(editor.value).toContain('const b = { ...a }')
  } finally {
    app.unmount()
  }
})

test('mounts the learning overview into the HTML app root', async () => {
  const root = document.createElement('div')
  root.id = 'app'
  document.body.append(root)

  vi.resetModules()
  await import('../src/main')

  const heading = root.querySelector('main h1')
  expect(heading?.textContent).toMatch(/Tech from the\s*Inside Out\./)
  expect(root.querySelector('main')?.getAttribute('aria-labelledby')).toBe(
    heading?.id,
  )
  expect(
    root.querySelector('a[aria-current="page"]')?.getAttribute('href'),
  ).toBe('/preview/overview')
  expect(
    root.querySelector('main a[href="/preview/classroom#values"]'),
  ).not.toBeNull()
})
