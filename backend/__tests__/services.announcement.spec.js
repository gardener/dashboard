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

const { configmaps } = kubeClientModule.dashboardClient.core
const originalAlert = config.frontend.alert
let current, get, create, patch, allowed

beforeEach(() => {
  config.frontend.alert = { message: '**Legacy** <script>unsafe()</script>', identifier: 'v1' }
  current = { metadata: { resourceVersion: '1' }, data: { message: '', type: 'info', identifier: '' } }
  vi.spyOn(cache, 'getAnnouncementConfigMap').mockReturnValue(undefined)
  get = vi.spyOn(configmaps, 'get').mockImplementation(async () => current)
  create = vi.spyOn(configmaps, 'create').mockImplementation(async (namespace, body) => (current = { ...current, data: body.data }))
  patch = vi.spyOn(configmaps, 'mergePatch').mockImplementation(async (namespace, name, body) => ({ ...current, data: { ...current.data, ...body.data } }))
  allowed = vi.spyOn(authorization, 'canPatchAnnouncement').mockResolvedValue(true)
})
afterEach(() => {
  config.frontend.alert = originalAlert
  vi.restoreAllMocks()
})

it('creates from the legacy alert and sanitizes the displayed message', async () => {
  get.mockRejectedValueOnce({ statusCode: 404 })
  const result = await announcement.read()
  expect(create).toHaveBeenCalledWith('garden', {
    metadata: { namespace: 'garden', name: 'dashboard-announcements' },
    data: { ...config.frontend.alert, type: 'error' },
  })
  expect(result.messageHtml).toContain('<strong>Legacy</strong>')
  expect(result.messageHtml).not.toContain('<script>')
})

it('keeps an existing empty announcement instead of restoring the legacy alert', async () => {
  expect((await announcement.read()).message).toBe('')
  expect(create).not.toHaveBeenCalled()
})

it('reuses the ConfigMap when another replica wins the create race', async () => {
  get.mockRejectedValueOnce({ statusCode: 404 })
  create.mockRejectedValueOnce({ statusCode: 409 })
  expect((await announcement.read()).message).toBe('')
})

it('creates on publish, writes long messages and uses the editor version', async () => {
  config.frontend.alert = undefined
  get.mockRejectedValueOnce({ statusCode: 404 })
  const body = { message: 'x'.repeat(10000), resourceVersion: '1' }
  expect((await announcement.patch({ user: {}, body })).message).toBe(body.message)
  expect(create).toHaveBeenCalled()
  expect(patch).toHaveBeenCalledWith('garden', 'dashboard-announcements', {
    metadata: { resourceVersion: '1' }, data: { message: body.message },
  })
  patch.mockRejectedValueOnce({ statusCode: 409 })
  await expect(announcement.patch({ user: {}, body })).rejects.toMatchObject({ statusCode: 409 })
})

it('denies unauthorized writes before accessing storage', async () => {
  allowed.mockResolvedValue(false)
  await expect(announcement.patch({ user: {}, body: { message: 'No' } })).rejects.toMatchObject({ statusCode: 403 })
  expect(get).not.toHaveBeenCalled()
  expect(create).not.toHaveBeenCalled()
  expect(patch).not.toHaveBeenCalled()
})
