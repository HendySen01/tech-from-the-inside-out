// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'

afterEach(() => {
  document.body.replaceChildren()
})

test('mounts the project entry into the HTML app root', async () => {
  const root = document.createElement('div')
  root.id = 'app'
  document.body.append(root)

  vi.resetModules()
  await import('../src/main')

  const heading = root.querySelector('main h1')
  expect(heading?.textContent).toBe('Tech from the Inside Out')
  expect(root.querySelector('main')?.getAttribute('aria-labelledby')).toBe(
    heading?.id,
  )
  expect(root.querySelector('main p')?.textContent).toBe(
    'Understand. Experiment. Build.',
  )
})
