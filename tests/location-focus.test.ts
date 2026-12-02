// @vitest-environment jsdom

import { afterEach, expect, test } from 'vitest'
import { focusLocation } from '../src/preview/location-focus'

afterEach(() => {
  document.body.replaceChildren()
})

test('keeps the anchor focused without suppressing a later keyboard focus', () => {
  const heading = document.createElement('h1')
  heading.tabIndex = -1
  const button = document.createElement('button')
  document.body.append(heading, button)

  focusLocation(heading, true)
  expect(document.activeElement).toBe(heading)
  expect(heading.hasAttribute('data-initial-anchor-focus')).toBe(true)

  button.focus()
  expect(heading.hasAttribute('data-initial-anchor-focus')).toBe(false)
  focusLocation(heading)
  expect(document.activeElement).toBe(heading)
  expect(heading.hasAttribute('data-initial-anchor-focus')).toBe(false)
})

test('a delayed initial anchor leaves a control the learner has focused active', () => {
  const heading = document.createElement('h1')
  heading.tabIndex = -1
  const input = document.createElement('input')
  document.body.append(heading, input)
  input.focus()

  focusLocation(heading, true)

  expect(document.activeElement).toBe(input)
  expect(heading.hasAttribute('data-initial-anchor-focus')).toBe(false)
})
