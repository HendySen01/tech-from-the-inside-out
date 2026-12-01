import { describe, expect, test } from 'vitest'
import { createCoursesEndpoint } from '../server/courses'
import { assertDevelopment } from '../server/db/identity'

describe('course endpoint', () => {
  const handle = createCoursesEndpoint({})

  test('fails safely if server configuration is unavailable', async () => {
    const response = await handle('GET')
    expect(response.status).toBe(503)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(await response.json()).toEqual({
      error: 'course_catalog_unavailable',
    })
  })

  test('rejects writes before trying a database connection', async () => {
    const response = await handle('POST')
    expect(response.status).toBe(405)
    expect(response.headers.get('Allow')).toBe('GET')
    expect(await response.json()).toEqual({ error: 'method_not_allowed' })
  })
})

test('development writes require the matching Neon branch and compute in read-write mode', () => {
  const url = 'postgresql://ep-example.c-9.us-east-2.aws.neon.tech/neondb'
  const identity = {
    branch_id: 'br-development-example',
    endpoint_id: 'ep-example',
    read_only: 'off',
  }
  expect(() =>
    assertDevelopment(identity, identity.branch_id, url, true),
  ).not.toThrow()
  expect(() =>
    assertDevelopment(identity, 'br-other-example', url, true),
  ).toThrow()
  expect(() =>
    assertDevelopment(
      { ...identity, endpoint_id: 'ep-other' },
      identity.branch_id,
      url,
      true,
    ),
  ).toThrow()
  expect(() =>
    assertDevelopment(
      { ...identity, read_only: 'on' },
      identity.branch_id,
      url,
      true,
    ),
  ).toThrow()
  expect(() =>
    assertDevelopment(undefined, identity.branch_id, url, true),
  ).toThrow()
})
