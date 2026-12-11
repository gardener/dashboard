//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import httpErrors from 'http-errors'
import cache from '../cache/index.js'
import config from '../config/index.js'
import * as authorization from './authorization.js'
import { createConverter } from '../markdown.js'

const converter = createConverter()
const namespace = 'garden'
const name = 'dashboard-announcements'
const types = ['info', 'warning', 'error', 'success']
const fields = ['message', 'type', 'identifier', 'resourceVersion']

function validate (body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new httpErrors.BadRequest('Announcement must be an object')
  }
  for (const [key, value] of Object.entries(body)) {
    if (!fields.includes(key) || typeof value !== 'string') {
      throw new httpErrors.BadRequest(`Invalid announcement field: ${key}`)
    }
  }
  if (body.type !== undefined && !types.includes(body.type)) {
    throw new httpErrors.BadRequest('Severity must be info, warning, error, or success')
  }
}

async function createAnnouncementResponse (data, configMap) {
  const message = data?.message ?? ''
  return {
    message,
    type: data?.type ?? 'info',
    identifier: data?.identifier ?? '',
    messageHtml: await converter.makeSanitizedHtml(message),
    resourceVersion: configMap?.metadata.resourceVersion,
    configMapExists: Boolean(configMap),
  }
}

function getLegacyAnnouncementDefaults () {
  const alert = config.frontend?.alert
  if (!alert?.message) {
    return
  }
  return {
    message: alert.message,
    type: alert.type ?? 'error',
    identifier: alert.identifier ?? '',
  }
}

// Announcements are intentionally public to all authenticated dashboard users.
export async function read () {
  if (!cache.hasAnnouncementConfigMapSynced()) {
    throw new httpErrors.ServiceUnavailable('Dashboard announcements are not synchronized yet')
  }
  return createAnnouncementSnapshot(cache.getAnnouncementConfigMap())
}

// Format an informer snapshot without accessing Kubernetes.
export function createAnnouncementSnapshot (configMap) {
  if (configMap) {
    return createAnnouncementResponse(configMap.data, configMap)
  }
  return createAnnouncementResponse(getLegacyAnnouncementDefaults(), configMap)
}

export async function preview (options) {
  validate(options.body)
  return { messageHtml: await converter.makeSanitizedHtml(options.body.message ?? '') }
}

export async function patch (options) {
  const body = options.body
  validate(body)
  if (!await authorization.canPatchAnnouncement(options.user)) {
    throw new httpErrors.Forbidden('You are not allowed to manage dashboard announcements')
  }
  const configmaps = options.user.client.core.configmaps
  const data = { ...body }
  delete data.resourceVersion
  if (body.resourceVersion === '') {
    const created = await configmaps.create(namespace, {
      metadata: { namespace, name },
      data,
    })
    return createAnnouncementResponse(created.data, created)
  }
  try {
    const updated = await configmaps.mergePatch(namespace, name, {
      metadata: { resourceVersion: body.resourceVersion },
      data,
    })
    return createAnnouncementResponse(updated.data, updated)
  } catch (err) {
    if (err.statusCode === 404) {
      throw new httpErrors.Conflict('Announcement changed. Reload it before saving.')
    }
    throw err
  }
}
