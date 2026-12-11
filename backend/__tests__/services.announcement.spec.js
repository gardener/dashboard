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
import config from '../lib/config/index.js'
import * as authorization from '../lib/services/authorization.js'
import * as announcement from '../lib/services/announcement.js'
import dispatcher from '../lib/io/dispatcher.js'

const configmaps = kubeClientModule.dashboardClient.core.configmaps
const originalAlert = config.frontend.alert

describe('announcement service', () => {
  let configMap, userConfigMaps, user, canPatch

  beforeEach(() => {
    config.frontend.alert = { message: '**Legacy** <script>unsafe()</script>', identifier: 'v1' }
    configMap = { metadata: { resourceVersion: '1' }, data: { message: '', type: 'info', identifier: '' } }
    vi.spyOn(cache, 'getAnnouncementConfigMap').mockReturnValue(undefined)
    vi.spyOn(cache, 'hasAnnouncementConfigMapSynced').mockReturnValue(true)
    vi.spyOn(configmaps, 'get')
    vi.spyOn(configmaps, 'create')
    vi.spyOn(configmaps, 'mergePatch')
    userConfigMaps = {
      create: vi.fn(async (_namespace, body) => ({ ...configMap, data: body.data })),
      mergePatch: vi.fn(async (_namespace, _name, body) => ({ ...configMap, data: { ...configMap.data, ...body.data } })),
    }
    user = { client: { core: { configmaps: userConfigMaps } } }
    canPatch = vi.spyOn(authorization, 'canPatchAnnouncement').mockResolvedValue(true)
  })

  afterEach(() => {
    expect(configmaps.get).not.toHaveBeenCalled()
    expect(configmaps.create).not.toHaveBeenCalled()
    expect(configmaps.mergePatch).not.toHaveBeenCalled()
    config.frontend.alert = originalAlert
    vi.restoreAllMocks()
  })

  it('should fall back to the legacy alert when no ConfigMap exists', async () => {
    const result = await announcement.read()
    expect(result.resourceVersion).toBeUndefined()
    expect(result.configMapExists).toBe(false)
    expect(result.messageHtml).toContain('<strong>Legacy</strong>')
    expect(result.messageHtml).not.toContain('<script>')
    expect(await dispatcher.synchronize({}, 'announcements', ['dashboard-announcements'])).toEqual([result])
  })

  it('should return an empty announcement when neither a ConfigMap nor a legacy alert exists', async () => {
    config.frontend.alert = undefined
    expect(await announcement.read()).toEqual({
      message: '',
      type: 'info',
      identifier: '',
      messageHtml: '',
      resourceVersion: undefined,
      configMapExists: false,
    })
  })

  it('should not fall back to the legacy alert when the ConfigMap is empty', async () => {
    cache.getAnnouncementConfigMap.mockReturnValue(configMap)
    const result = await announcement.read()
    expect(result.message).toBe('')
    expect(result.configMapExists).toBe(true)
    expect(await dispatcher.synchronize({}, 'announcements', ['dashboard-announcements'])).toEqual([result])
  })

  it('should reject reads until the cache has synchronized', async () => {
    cache.hasAnnouncementConfigMapSynced.mockReturnValue(false)
    await expect(announcement.read()).rejects.toMatchObject({ statusCode: 503 })
    await expect(dispatcher.synchronize({}, 'announcements', ['dashboard-announcements'])).rejects.toMatchObject({ statusCode: 503 })
  })

  it('should render a sanitized preview', async () => {
    const result = await announcement.preview({ body: { message: config.frontend.alert.message } })
    expect(result.messageHtml).toContain('<strong>Legacy</strong>')
    expect(result.messageHtml).not.toContain('<script>')
  })

  it('should create the ConfigMap with user credentials', async () => {
    const body = { message: 'New', resourceVersion: '' }
    expect((await announcement.patch({ user, body })).message).toBe(body.message)
    expect(userConfigMaps.create).toHaveBeenCalledWith('garden', {
      metadata: { namespace: 'garden', name: 'dashboard-announcements' },
      data: { message: body.message },
    })
    expect(userConfigMaps.mergePatch).not.toHaveBeenCalled()
  })

  it('should patch the ConfigMap with the editor version', async () => {
    const body = { message: 'Updated', resourceVersion: '1' }
    expect((await announcement.patch({ user, body })).message).toBe(body.message)
    expect(userConfigMaps.mergePatch).toHaveBeenCalledWith('garden', 'dashboard-announcements', {
      metadata: { resourceVersion: '1' }, data: { message: body.message },
    })
    expect(userConfigMaps.create).not.toHaveBeenCalled()
  })

  it('should return a conflict when the ConfigMap was deleted', async () => {
    userConfigMaps.mergePatch.mockRejectedValueOnce({ statusCode: 404 })
    await expect(announcement.patch({ user, body: { message: 'Updated', resourceVersion: '1' } })).rejects.toMatchObject({ statusCode: 409 })
    expect(userConfigMaps.create).not.toHaveBeenCalled()
  })

  it('should reject invalid fields', async () => {
    await expect(announcement.patch({ user, body: { message: 'New', resourceVersion: true } })).rejects.toMatchObject({ statusCode: 400 })
  })

  it('should reject writing without permission', async () => {
    canPatch.mockResolvedValue(false)
    await expect(announcement.patch({ user, body: { message: 'No' } })).rejects.toMatchObject({ statusCode: 403 })
    expect(userConfigMaps.create).not.toHaveBeenCalled()
    expect(userConfigMaps.mergePatch).not.toHaveBeenCalled()
  })
})
