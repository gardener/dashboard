//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from 'vitest'
import kubeClientModule from '@gardener-dashboard/kube-client'
import cache from '../lib/cache/index.js'
import * as authorization from '../lib/services/authorization.js'
import * as announcement from '../lib/services/announcement.js'

const { dashboardClient } = kubeClientModule

describe('services/announcement', () => {
  let current
  let get
  let allowed
  let user
  let mergePatch

  beforeEach(() => {
    current = {
      metadata: { namespace: 'garden', name: 'dashboard-announcements', resourceVersion: '1' },
      data: { message: 'Old message', type: 'warning', identifier: 'notice-v1', unrelated: 'preserve' },
    }
    get = vi.spyOn(dashboardClient.core.configmaps, 'get').mockImplementation(async () => structuredClone(current))
    vi.spyOn(cache, 'getAnnouncementConfigMap').mockImplementation(() => current)
    allowed = vi.spyOn(authorization, 'canPatchAnnouncement').mockResolvedValue(true)
    mergePatch = vi.spyOn(dashboardClient.core.configmaps, 'mergePatch').mockImplementation(async (namespace, name, body) => {
      current = {
        ...current,
        metadata: { ...current.metadata, resourceVersion: '2' },
        data: { ...current.data, ...body.data },
      }
      return current
    })
    user = { client: { core: { configmaps: { mergePatch: vi.fn() } } } }
  })

  it('reads only the cache and returns raw Markdown plus sanitized HTML', async () => {
    current.data.message = '[Tickets](https://example.org) <script>alert(1)</script>'
    const result = await announcement.read()
    expect(result.message).toBe(current.data.message)
    expect(result.messageHtml).toContain('href="https://example.org"')
    expect(result.messageHtml).not.toContain('<script>')
    expect(result).not.toHaveProperty('unrelated')
    expect(get).not.toHaveBeenCalled()
    expect(allowed).not.toHaveBeenCalled()
  })

  it('previews Markdown without reading, authorizing a write, or mutating the ConfigMap', async () => {
    const result = await announcement.preview({ message: '[Tickets](https://example.org) <script>alert(1)</script>' })
    expect(result.messageHtml).toContain('href="https://example.org"')
    expect(result.messageHtml).not.toContain('<script>')
    expect(get).not.toHaveBeenCalled()
    expect(allowed).not.toHaveBeenCalled()
    expect(mergePatch).not.toHaveBeenCalled()
    expect(current.data.message).toBe('Old message')
  })

  it('validates preview payloads', async () => {
    await expect(announcement.preview({ message: null })).rejects.toMatchObject({ statusCode: 400 })
  })

  it('returns a disabled announcement when the ConfigMap is absent', async () => {
    current = undefined
    await expect(announcement.read()).resolves.toMatchObject({ message: '', messageHtml: '', type: 'info', identifier: '' })
  })

  it('patches with backend credentials, preserves omitted fields and unrelated data', async () => {
    const result = await announcement.patch({ user, body: { message: 'New message' } })
    expect(allowed).toHaveBeenCalledWith(user)
    expect(get).toHaveBeenCalledWith('garden', 'dashboard-announcements')
    expect(mergePatch).toHaveBeenCalledWith('garden', 'dashboard-announcements', {
      metadata: { resourceVersion: '1' },
      data: { message: 'New message', type: 'warning', identifier: 'notice-v1' },
    })
    expect(result).toMatchObject({ message: 'New message', type: 'warning', identifier: 'notice-v1', resourceVersion: '2' })
    expect(current.data.unrelated).toBe('preserve')
    expect(user.client.core.configmaps.mergePatch).not.toHaveBeenCalled()
  })

  it('does not write identical content, including a repeated POST with the old version', async () => {
    const body = { message: 'New message', resourceVersion: '1' }
    await announcement.patch({ user, body })
    mergePatch.mockClear()
    await expect(announcement.patch({ user, body })).resolves.toMatchObject({ resourceVersion: '2' })
    expect(mergePatch).not.toHaveBeenCalled()
    expect(allowed).toHaveBeenCalledTimes(2)
  })

  it('authorizes even identical content', async () => {
    allowed.mockResolvedValue(false)
    await expect(announcement.patch({ user, body: { message: 'Old message' } })).rejects.toMatchObject({ statusCode: 403 })
    expect(get).not.toHaveBeenCalled()
    expect(mergePatch).not.toHaveBeenCalled()
  })

  it('checks patch permission on the named garden ConfigMap with user credentials', async () => {
    allowed.mockRestore()
    const create = vi.fn().mockResolvedValue({ status: { allowed: true } })
    const user = { client: { 'authorization.k8s.io': { selfsubjectaccessreviews: { create } } } }
    await expect(authorization.canPatchAnnouncement(user)).resolves.toBe(true)
    expect(create).toHaveBeenCalledWith({
      apiVersion: 'authorization.k8s.io/v1',
      kind: 'SelfSubjectAccessReview',
      spec: {
        nonResourceAttributes: undefined,
        resourceAttributes: {
          group: '', resource: 'configmaps', verb: 'patch', namespace: 'garden', name: 'dashboard-announcements',
        },
      },
    })
  })

  it('denies missing users and missing authorization decisions', async () => {
    allowed.mockRestore()
    await expect(authorization.canPatchAnnouncement(undefined)).resolves.toBe(false)
    const create = vi.fn().mockResolvedValue({ status: {} })
    await expect(authorization.canPatchAnnouncement({ client: { 'authorization.k8s.io': { selfsubjectaccessreviews: { create } } } })).resolves.toBe(false)
  })

  it('preserves the identifier when clearing only the message', async () => {
    await expect(announcement.patch({ user, body: { message: '' } })).resolves.toMatchObject({ message: '', messageHtml: '', identifier: 'notice-v1', type: 'warning' })
    expect(current.data.identifier).toBe('notice-v1')
  })

  it('clears message and identifier without deleting the ConfigMap', async () => {
    await expect(announcement.patch({ user, body: { message: '', identifier: '' } })).resolves.toMatchObject({ message: '', messageHtml: '', identifier: '' })
    expect(current.metadata.name).toBe('dashboard-announcements')
  })

  it.each([null, [], 'text', { message: null }, { type: 'critical' }, { seeds: ['seed-a'] }, { identifier: 'x'.repeat(257) }, { resourceVersion: 1 }])('rejects invalid payload %j', async body => {
    await expect(announcement.patch({ user, body })).rejects.toMatchObject({ statusCode: 400 })
    expect(mergePatch).not.toHaveBeenCalled()
  })

  it('rejects a stale editor version without overwriting another edit', async () => {
    await expect(announcement.patch({ user, body: { message: 'Changed', resourceVersion: '0' } })).rejects.toMatchObject({ statusCode: 409 })
    expect(mergePatch).not.toHaveBeenCalled()
  })

  it('propagates Kubernetes write authorization and conflict errors', async () => {
    for (const statusCode of [403, 409]) {
      mergePatch.mockRejectedValueOnce(Object.assign(new Error('Rejected'), { statusCode }))
      await expect(announcement.patch({ user, body: { message: 'Changed' } })).rejects.toMatchObject({ statusCode })
    }
  })

  it('does not create a missing ConfigMap', async () => {
    get.mockRejectedValue(Object.assign(new Error('Not found'), { statusCode: 404 }))
    await expect(announcement.patch({ user, body: { message: 'New' } })).rejects.toMatchObject({ statusCode: 404 })
    expect(mergePatch).not.toHaveBeenCalled()
  })
})
