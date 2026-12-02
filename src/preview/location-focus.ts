export function focusLocation(target: HTMLElement, initial = false) {
  // A new document can report :focus-visible even after a pointer activated its link.
  // Keep the anchor as the reading and Tab starting point without drawing that load-time ring.
  if (initial) {
    if (
      document.activeElement !== document.body &&
      document.activeElement !== target
    )
      return
    target.setAttribute('data-initial-anchor-focus', '')
    target.addEventListener(
      'blur',
      () => {
        target.removeAttribute('data-initial-anchor-focus')
      },
      { once: true },
    )
  } else {
    target.removeAttribute('data-initial-anchor-focus')
  }
  target.focus({ preventScroll: true })
}
