// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0

import {
  afterEach,
  beforeEach,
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
let configMap, getConfigMap, userConfigMaps, user, canPatch

beforeEach(() => {
  config.frontend.alert = { message: '**Legacy** <script>unsafe()</script>', identifier: 'v1' }
  configMap = { metadata: { resourceVersion: '1' }, data: { message: '', type: 'info', identifier: '' } }
  vi.spyOn(cache, 'getAnnouncementConfigMap').mockReturnValue(undefined)
  vi.spyOn(cache, 'hasAnnouncementConfigMapSynced').mockReturnValue(true)
  getConfigMap = vi.spyOn(configmaps, 'get').mockResolvedValue(configMap)
  vi.spyOn(configmaps, 'create')
  vi.spyOn(configmaps, 'mergePatch')
  userConfigMaps = {
    get: vi.fn(),
    create: vi.fn(async (namespace, body) => ({ ...configMap, data: body.data })),
    mergePatch: vi.fn(async (namespace, name, body) => ({ ...configMap, data: { ...configMap.data, ...body.data } })),
  }
  user = { client: { core: { configmaps: userConfigMaps } } }
  canPatch = vi.spyOn(authorization, 'canPatchAnnouncement').mockResolvedValue(true)
})

afterEach(() => {
  expect(getConfigMap).not.toHaveBeenCalled()
  expect(configmaps.create).not.toHaveBeenCalled()
  expect(configmaps.mergePatch).not.toHaveBeenCalled()
  expect(userConfigMaps.get).not.toHaveBeenCalled()
  config.frontend.alert = originalAlert
  vi.restoreAllMocks()
})

it('reads the legacy fallback from the cache and synchronizes it without a Kubernetes read', async () => {
  const result = await announcement.read()
  expect(userConfigMaps.create).not.toHaveBeenCalled()
  expect(result.resourceVersion).toBeUndefined()
  expect(result.configMapExists).toBe(false)
  expect(result.messageHtml).toContain('<strong>Legacy</strong>')
  expect(result.messageHtml).not.toContain('<script>')
  expect(await dispatcher.synchronize({}, 'announcements', ['dashboard-announcements'])).toEqual([result])
  expect(getConfigMap).not.toHaveBeenCalled()
})

it('does not replace an existing empty announcement with the legacy alert', async () => {
  cache.getAnnouncementConfigMap.mockReturnValue(configMap)
  const result = await announcement.read()
  expect(result.message).toBe('')
  expect(result.configMapExists).toBe(true)
  expect(userConfigMaps.create).not.toHaveBeenCalled()
  expect(await dispatcher.synchronize({}, 'announcements', ['dashboard-announcements'])).toEqual([result])
  expect(getConfigMap).not.toHaveBeenCalled()
})

it('does not report a missing ConfigMap before the cache has synchronized', async () => {
  cache.hasAnnouncementConfigMapSynced.mockReturnValue(false)
  await expect(announcement.read()).rejects.toMatchObject({ statusCode: 503 })
  await expect(dispatcher.synchronize({}, 'announcements', ['dashboard-announcements'])).rejects.toMatchObject({ statusCode: 503 })
})

it('previews sanitized Markdown without accessing ConfigMaps', async () => {
  const result = await announcement.preview({ body: { message: config.frontend.alert.message } })
  expect(result.messageHtml).toContain('<strong>Legacy</strong>')
  expect(result.messageHtml).not.toContain('<script>')
  expect(getConfigMap).not.toHaveBeenCalled()
  expect(userConfigMaps.create).not.toHaveBeenCalled()
  expect(userConfigMaps.mergePatch).not.toHaveBeenCalled()
})

it('returns a conflict when another editor wins the create race', async () => {
  userConfigMaps.create.mockRejectedValueOnce({ statusCode: 409 })
  await expect(announcement.patch({ user, body: { message: 'New', resourceVersion: '' } })).rejects.toMatchObject({ statusCode: 409 })
  expect(userConfigMaps.mergePatch).not.toHaveBeenCalled()
})

it('creates with user credentials', async () => {
  const body = { message: 'x'.repeat(10000), resourceVersion: '' }
  expect((await announcement.patch({ user, body })).message).toBe(body.message)
  expect(userConfigMaps.create).toHaveBeenCalledWith('garden', {
    metadata: { namespace: 'garden', name: 'dashboard-announcements' },
    data: { message: body.message },
  })
  expect(userConfigMaps.mergePatch).not.toHaveBeenCalled()
  await expect(announcement.patch({ user, body: { message: 'New', resourceVersion: true } })).rejects.toMatchObject({ statusCode: 400 })
})

it('patches with user credentials and uses the editor version', async () => {
  const body = { message: 'Updated', resourceVersion: '1' }
  expect((await announcement.patch({ user, body })).message).toBe(body.message)
  expect(userConfigMaps.create).not.toHaveBeenCalled()
  expect(userConfigMaps.mergePatch).toHaveBeenCalledWith('garden', 'dashboard-announcements', {
    metadata: { resourceVersion: '1' }, data: { message: body.message },
  })
  await announcement.patch({ user, body: { message: 'Unconditional' } })
  expect(userConfigMaps.mergePatch).toHaveBeenLastCalledWith('garden', 'dashboard-announcements', {
    metadata: { resourceVersion: undefined }, data: { message: 'Unconditional' },
  })
  for (const statusCode of [409, 403]) {
    userConfigMaps.mergePatch.mockRejectedValueOnce({ statusCode })
    await expect(announcement.patch({ user, body })).rejects.toMatchObject({ statusCode })
  }
  userConfigMaps.mergePatch.mockRejectedValueOnce({ statusCode: 404 })
  await expect(announcement.patch({ user, body })).rejects.toMatchObject({ statusCode: 409 })
  expect(userConfigMaps.create).not.toHaveBeenCalled()
})

it('denies unauthorized writes before accessing storage', async () => {
  canPatch.mockResolvedValue(false)
  await expect(announcement.patch({ user, body: { message: 'No' } })).rejects.toMatchObject({ statusCode: 403 })
  expect(getConfigMap).not.toHaveBeenCalled()
  expect(userConfigMaps.create).not.toHaveBeenCalled()
  expect(userConfigMaps.mergePatch).not.toHaveBeenCalled()
})
