// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { createApp, nextTick, type App } from 'vue'
import { javascript } from '../shared/javascript'

afterEach(() => {
  document.body.replaceChildren()
  window.history.replaceState(null, '', '/')
  localStorage.clear()
  vi.unstubAllGlobals()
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
    expect(root.querySelector('.execution-highlight')).not.toBeNull()

    const editor = root.querySelector<HTMLTextAreaElement>('#lab-editor')!
    editor.value = 'console.log("draft")'
    editor.dispatchEvent(new Event('input'))
    await nextTick()
    expect(control('运行模拟').disabled).toBe(true)
    expect(root.querySelector('.console-result')).toBeNull()
    expect(root.querySelector('.execution-highlight')).toBeNull()

    control('恢复预设').click()
    await nextTick()
    expect(control('运行模拟').disabled).toBe(false)
    expect(editor.value).toContain('const b = { ...a }')
  } finally {
    app.unmount()
  }
})

test('uses the same prerequisites for route edges, node details, and the classroom link', async () => {
  window.history.replaceState(null, '', '/preview/paths')
  const root = document.createElement('div')
  document.body.append(root)
  const { default: App } = await import('../src/App.vue')
  const app = createApp(App)
  app.mount(root)

  try {
    root.querySelector<HTMLButtonElement>('.graph-check')!.click()
    await nextTick()
    expect(
      root.querySelector('.graph-check')?.getAttribute('aria-pressed'),
    ).toBe('true')
    expect(root.querySelectorAll('.path-edges > .related-edge')).toHaveLength(1)
    expect(
      [...root.querySelectorAll('.node-relations button')].map((button) =>
        button.textContent?.trim(),
      ),
    ).toEqual(['深拷贝与不可变更新'])
    expect(root.querySelector('.path-detail a')?.getAttribute('href')).toBe(
      '/preview/classroom#check',
    )
    const outline = root.querySelector('#javascript-outline')!
    expect(outline.querySelectorAll('details')).toHaveLength(8)
    expect(outline.querySelectorAll('li')).toHaveLength(56)
    expect(outline.querySelectorAll('li a')).toHaveLength(10)
    expect(
      outline.querySelectorAll('li:has(> span):not(:has(a))'),
    ).toHaveLength(46)
    expect(
      outline.querySelector('a[href$="#scope"]')?.parentElement?.textContent,
    ).toContain('正课待开放')
  } finally {
    app.unmount()
  }
})

test('restores the two quiz answers and practice draft independently', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const choice = new URL(url, 'http://localhost').searchParams.get('choice')
      return Response.json({
        correct: choice === 'object-a' || choice === 'two-two',
      })
    }),
  )
  window.history.replaceState(null, '', '/preview/classroom#check')
  const root = document.createElement('div')
  document.body.append(root)
  const { default: App } = await import('../src/App.vue')

  const first = createApp(App)
  first.mount(root)
  try {
    root
      .querySelector<HTMLInputElement>('input[name="reference-understanding"]')!
      .click()
    root
      .querySelector<HTMLInputElement>(
        'input[name="nested-output"][value="2 2"]',
      )!
      .click()
    const draft = root.querySelector<HTMLTextAreaElement>('#practice-answer')!
    draft.value = 'const draft = { ...config, meta: { ...config.meta } }'
    draft.dispatchEvent(new Event('input'))
    await vi.waitFor(() =>
      expect(root.querySelectorAll('.quiz-feedback.correct')).toHaveLength(2),
    )
    root
      .querySelector<HTMLInputElement>('input[name="reference-understanding"]')!
      .closest('.lesson-question')!
      .querySelector('button')!
      .click()
    await nextTick()
    expect(root.querySelectorAll('.quiz-feedback.correct')).toHaveLength(1)
  } finally {
    first.unmount()
  }

  const reloaded = createApp(App)
  reloaded.mount(root)
  try {
    expect(
      root.querySelector('input[name="reference-understanding"]:checked'),
    ).toBeNull()
    expect(
      root.querySelector<HTMLInputElement>(
        'input[name="nested-output"]:checked',
      )?.value,
    ).toBe('2 2')
    expect(
      root.querySelector<HTMLTextAreaElement>('#practice-answer')?.value,
    ).toContain('...config.meta')
  } finally {
    reloaded.unmount()
  }
})

test('mounts the learning overview into the HTML app root', async () => {
  const root = document.createElement('div')
  root.id = 'app'
  document.body.append(root)

  vi.resetModules()
  await import('../src/main')

  try {
    const heading = root.querySelector('main h1')
    expect(heading?.textContent).toMatch(/Tech from the\s*Inside Out\./)
    expect(root.querySelector('main')?.getAttribute('aria-labelledby')).toBe(
      heading?.id,
    )
    expect(
      root.querySelector('a[aria-current="page"]')?.getAttribute('href'),
    ).toBe('/preview/overview')
    expect(
      root.querySelector('main a[href="/preview/classroom#value-types"]'),
    ).not.toBeNull()
  } finally {
    const mountedRoot = root as HTMLDivElement & { __vue_app__?: App }
    mountedRoot.__vue_app__?.unmount()
  }
})

test('renders validated catalogue data without changing local lesson progress or links', async () => {
  window.history.replaceState(null, '', '/preview/overview')
  localStorage.setItem('inside-out.preview.lessons.v1', '["values"]')
  const catalogue = {
    courses: [
      {
        slug: 'javascript',
        title: 'JavaScript',
        description: '',
        version: 1,
        modules: [
          {
            slug: 'values-and-objects',
            title: '值与对象',
            description: '',
            lessons: javascript.lessons.map(
              ({ id, durationMinutes, title }) => ({
                slug: id,
                title: id === 'values' ? '来自 API 的课程标题' : title,
                description: '',
                durationMinutes,
              }),
            ),
          },
        ],
      },
    ],
  }
  const fetchCatalogue = vi.fn(async () => Response.json(catalogue))
  vi.stubGlobal('fetch', fetchCatalogue)
  const root = document.createElement('div')
  document.body.append(root)
  const { default: App } = await import('../src/App.vue')
  const app = createApp(App)
  app.mount(root)

  try {
    await vi.waitFor(() => {
      expect(
        root.querySelector('[data-catalog-source="api"] .overview-lessons')
          ?.textContent,
      ).toContain('来自 API 的课程标题')
    })
    expect(fetchCatalogue).toHaveBeenCalledWith(
      '/api/courses',
      expect.any(Object),
    )
    expect(
      root.querySelector('.overview-lessons a')?.getAttribute('href'),
    ).toBe('/preview/classroom#value-types')
    expect(
      root.querySelector('.overview-lessons a[href$="#values"]')?.textContent,
    ).toContain('已完成')
    expect(
      root.querySelector('.catalog-entry.available')?.getAttribute('href'),
    ).toBe('/preview/classroom#value-types')
    expect(localStorage.getItem('inside-out.preview.lessons.v1')).toBe(
      '["values"]',
    )
  } finally {
    app.unmount()
  }
})

test('keeps confirmed identity and learning app across same-origin navigation', async () => {
  window.history.replaceState(null, '', '/preview/overview')
  let finishCheck!: (result: Response) => void
  const fetchSite = vi.fn((path: string) => {
    if (path === '/api/auth/me')
      return new Promise<Response>((resolve) => {
        finishCheck = resolve
      })
    if (path.startsWith('/api/learning'))
      return Promise.resolve(
        Response.json({
          owner: 'learner-a',
          scope: 'scope-a',
          records: [],
          history: {},
        }),
      )
    return Promise.resolve(new Response(null, { status: 503 }))
  })
  vi.stubGlobal('fetch', fetchSite)
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const root = document.createElement('div')
  document.body.append(root)
  const { default: App } = await import('../src/App.vue')
  const app = createApp(App)
  app.mount(root)

  const click = async (href: string) => {
    root.querySelector<HTMLAnchorElement>('a[href="' + href + '"]')!.click()
    await nextTick()
  }
  try {
    expect(root.querySelector('.auth-session-status')).toBeNull()
    finishCheck(Response.json({ id: 'learner-a', name: 'Learner A' }))
    await vi.waitFor(() =>
      expect(fetchSite).toHaveBeenCalledWith(
        '/api/auth/me',
        expect.any(Object),
      ),
    )
    await click('/workspace/overview')
    await vi.waitFor(() => {
      expect(root.querySelector('.account-name')?.textContent).toBe('Learner A')
    })
    const workspace = root.querySelector('.workspace')
    await click('/workspace/paths')
    expect(location.pathname).toBe('/workspace/paths')
    expect(root.querySelector('.workspace')).toBe(workspace)
    await click('/preview/overview')
    expect(root.querySelector('.account-name')).toBeNull()
    await click('/workspace/overview')
    expect(root.querySelector('.auth-session-status')).toBeNull()
    expect(root.querySelector('.account-name')?.textContent).toBe('Learner A')
    expect(
      fetchSite.mock.calls.filter(([path]) => path === '/api/auth/me'),
    ).toHaveLength(1)

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    })
    document.dispatchEvent(new Event('visibilitychange'))
    expect(root.querySelector('.account-name')?.textContent).toBe('Learner A')
    finishCheck(new Response(null, { status: 401 }))
    await vi.waitFor(() => expect(location.pathname).toBe('/login'))
    expect(root.querySelector('.account-name')).toBeNull()
  } finally {
    Reflect.deleteProperty(document, 'visibilityState')
    app.unmount()
    scroll.mockRestore()
  }
})
