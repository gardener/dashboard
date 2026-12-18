// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import kubeClientModule from '@gardener-dashboard/kube-client'
import cache from '../lib/cache/index.js'
import * as authorization from '../lib/services/authorization.js'
import * as announcement from '../lib/services/announcement.js'
import dispatcher from '../lib/io/dispatcher.js'

const configmaps = kubeClientModule.dashboardClient.core.configmaps

describe('announcement service', () => {
  let configMap, userConfigMaps, user, canPatch

  beforeEach(() => {
    configMap = { metadata: { resourceVersion: '1' }, data: { announcements: '- message: ""\n  type: ""\n  identifier: ""\n' } }
    vi.spyOn(cache, 'getAnnouncementConfigMap').mockReturnValue(undefined)
    vi.spyOn(cache, 'hasAnnouncementConfigMapSynced').mockReturnValue(true)
    vi.spyOn(configmaps, 'get')
    vi.spyOn(configmaps, 'mergePatch')
    userConfigMaps = {
      mergePatch: vi.fn(async (_namespace, _name, body) => ({ metadata: { resourceVersion: '2' }, data: { ...configMap.data, ...body.data } })),
    }
    user = { client: { core: { configmaps: userConfigMaps } } }
    canPatch = vi.spyOn(authorization, 'canPatchAnnouncement').mockResolvedValue(true)
  })

  afterEach(() => {
    expect(configmaps.get).not.toHaveBeenCalled()
    expect(configmaps.mergePatch).not.toHaveBeenCalled()
    vi.restoreAllMocks()
  })

  it('should return an empty announcement when no ConfigMap exists', async () => {
    expect(await announcement.read()).toEqual({
      announcements: [],
      resourceVersion: undefined,
    })
  })

  it('should read the ConfigMap', async () => {
    cache.getAnnouncementConfigMap.mockReturnValue(configMap)
    const result = await announcement.read()
    expect(result.announcements).toEqual([{ message: '', type: 'info', identifier: '', messageHtml: '' }])
    expect(result.resourceVersion).toBe('1')
    expect(await dispatcher.synchronize({}, 'announcements', ['dashboard-announcements'])).toEqual([result])
  })

  it('should reject reads until the cache has synchronized', async () => {
    cache.hasAnnouncementConfigMapSynced.mockReturnValue(false)
    await expect(announcement.read()).rejects.toMatchObject({ statusCode: 503 })
    await expect(dispatcher.synchronize({}, 'announcements', ['dashboard-announcements'])).rejects.toMatchObject({ statusCode: 503 })
  })

  it('should render a sanitized preview', async () => {
    const result = await announcement.preview({ user, body: { message: '**Bold** <script>unsafe()</script>' } })
    expect(result.messageHtml).toContain('<strong>Bold</strong>')
    expect(result.messageHtml).not.toContain('<script>')
  })

  it('should reject a preview without permission', async () => {
    canPatch.mockResolvedValue(false)
    await expect(announcement.preview({ user, body: { message: 'No' } })).rejects.toMatchObject({ statusCode: 403 })
  })

  it('should patch the ConfigMap with the editor version', async () => {
    const body = { announcements: [{ message: 'Updated', type: 'warning', identifier: 'a' }], resourceVersion: '1' }
    const result = await announcement.patch({ user, body })
    expect(result.announcements[0].message).toBe('Updated')
    expect(userConfigMaps.mergePatch).toHaveBeenCalledWith('garden', 'dashboard-announcements', {
      metadata: { resourceVersion: '1' },
      data: { announcements: '- message: Updated\n  type: warning\n  identifier: a\n' },
    })
  })

  it('should return a conflict when the ConfigMap was deleted', async () => {
    userConfigMaps.mergePatch.mockRejectedValueOnce({ statusCode: 404 })
    await expect(announcement.patch({ user, body: { announcements: [], resourceVersion: '1' } })).rejects.toMatchObject({ statusCode: 409 })
  })

  it('should reject invalid fields', async () => {
    await expect(announcement.patch({ user, body: { announcements: [{ message: 'New' }], resourceVersion: true } })).rejects.toMatchObject({ statusCode: 400 })
    await expect(announcement.patch({ user, body: { announcements: [{ message: 'New', messageHtml: '' }] } })).rejects.toMatchObject({ statusCode: 400 })
  })

  it('should reject writing without permission', async () => {
    canPatch.mockResolvedValue(false)
    await expect(announcement.patch({ user, body: { announcements: [] } })).rejects.toMatchObject({ statusCode: 403 })
    expect(userConfigMaps.mergePatch).not.toHaveBeenCalled()
  })
})
