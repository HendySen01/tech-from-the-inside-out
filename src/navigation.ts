import { nextTick, onMounted, onUnmounted, shallowRef } from 'vue'
import { focusLocation } from './preview/location-focus'

const clientPage =
  /^\/(?:login\/?|register\/?|studio\/?|(?:(?:preview|workspace)(?:\/(?:overview|paths|classroom|playground))?\/?)?)$/

export function useNavigation() {
  const route = shallowRef(new URL(location.href))

  function update() {
    route.value = new URL(location.href)
  }

  function go(target: string, replace = false) {
    const url = new URL(target, location.href)
    if (url.href === location.href) return
    if (replace) history.replaceState(null, '', url)
    else history.pushState(null, '', url)
    update()
    window.scrollTo?.(0, 0)
    void nextTick(() => {
      if (location.href !== url.href) return
      const anchor = document.getElementById(url.hash.slice(1))
      anchor?.scrollIntoView?.()
      const heading =
        anchor?.querySelector<HTMLElement>('h1, h2, summary') ??
        document.querySelector<HTMLElement>(
          '#project-title, #auth-title, #studio-lesson-title',
        )
      if (heading) {
        heading.tabIndex = -1
        focusLocation(heading)
      }
    })
  }

  function followLink(event: MouseEvent) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      !(event.target instanceof Element)
    )
      return
    const link = event.target.closest<HTMLAnchorElement>('a[href]')
    if (
      !link ||
      (link.target && link.target !== '_self') ||
      link.hasAttribute('download')
    )
      return
    const url = new URL(link.href)
    if (url.origin !== location.origin || !clientPage.test(url.pathname)) return
    // Let the browser handle fragment navigation within the same route.
    if (url.pathname === location.pathname && url.search === location.search)
      return
    event.preventDefault()
    go(url.href)
  }

  onMounted(() => {
    document.addEventListener('click', followLink)
    window.addEventListener('popstate', update)
  })
  onUnmounted(() => {
    document.removeEventListener('click', followLink)
    window.removeEventListener('popstate', update)
  })

  return { route, go }
}
