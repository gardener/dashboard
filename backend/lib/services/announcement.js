//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import httpErrors from 'http-errors'
import {
  load as yamlLoad,
  dump as yamlDump,
} from 'js-yaml'
import cache from '../cache/index.js'
import logger from '../logger/index.js'
import * as authorization from './authorization.js'
import { createConverter } from '../markdown.js'

const converter = createConverter()
const namespace = 'garden'
const name = 'dashboard-announcements'
const types = ['info', 'warning', 'error', 'success']
const fields = ['message', 'type', 'identifier']
const bodyFields = ['announcements', 'resourceVersion']

function validateAnnouncement (announcement) {
  if (!announcement || typeof announcement !== 'object' || Array.isArray(announcement)) {
    throw new httpErrors.BadRequest('Announcement must be an object')
  }
  for (const [key, value] of Object.entries(announcement)) {
    if (!fields.includes(key) || typeof value !== 'string') {
      throw new httpErrors.BadRequest(`Invalid announcement field: ${key}`)
    }
  }
  if (announcement.type !== undefined && announcement.type !== '' && !types.includes(announcement.type)) {
    throw new httpErrors.BadRequest('Severity must be info, warning, error, or success')
  }
}

function validate (body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new httpErrors.BadRequest('Request body must be an object')
  }
  for (const [key, value] of Object.entries(body)) {
    if (!bodyFields.includes(key) || (key === 'resourceVersion' && typeof value !== 'string')) {
      throw new httpErrors.BadRequest(`Invalid field: ${key}`)
    }
  }
  if (!Array.isArray(body.announcements)) {
    throw new httpErrors.BadRequest('Announcements must be an array')
  }
  body.announcements.forEach(validateAnnouncement)
}

function parseAnnouncements (configMap) {
  const source = configMap?.data?.announcements
  if (!source) {
    return []
  }
  try {
    const list = yamlLoad(source)
    if (!Array.isArray(list)) {
      throw new TypeError('announcements must be a list')
    }
    return list.map(item => ({
      message: String(item?.message ?? ''),
      type: item?.type || 'info',
      identifier: String(item?.identifier ?? ''),
    }))
  } catch (err) {
    logger.error('Failed to parse announcements of ConfigMap %s/%s: %s', namespace, name, err.message)
    return []
  }
}

let renderCache

function renderAnnouncements (announcements, configMap) {
  const render = () => Promise.all(announcements.map(async item => ({
    ...item,
    messageHtml: await converter.makeSanitizedHtml(item.message),
  })))
  const resourceVersion = configMap?.metadata.resourceVersion
  if (!resourceVersion) {
    return render()
  }
  if (renderCache?.resourceVersion !== resourceVersion) {
    const entry = { resourceVersion, promise: render() }
    renderCache = entry
    entry.promise.catch(() => {
      if (renderCache === entry) {
        renderCache = undefined
      }
    })
  }
  return renderCache.promise
}

async function createAnnouncementResponse (configMap) {
  return {
    announcements: await renderAnnouncements(parseAnnouncements(configMap), configMap),
    resourceVersion: configMap?.metadata.resourceVersion,
  }
}

// Announcements are intentionally public to all authenticated dashboard users.
export async function read () {
  if (!cache.hasAnnouncementConfigMapSynced()) {
    throw new httpErrors.ServiceUnavailable('Dashboard announcements are not synchronized yet')
  }
  return createAnnouncementSnapshot(cache.getAnnouncementConfigMap())
}

export function createAnnouncementSnapshot (configMap) {
  if (!configMap) {
    logger.warn('ConfigMap %s/%s not found (404)', namespace, name)
  }
  return createAnnouncementResponse(configMap)
}

export async function preview (options) {
  validateAnnouncement(options.body)
  if (!await authorization.canPatchAnnouncement(options.user)) {
    throw new httpErrors.Forbidden('You are not allowed to manage dashboard announcements')
  }
  return { messageHtml: await converter.makeSanitizedHtml(options.body.message ?? '') }
}

export async function patch (options) {
  const body = options.body
  validate(body)
  if (!await authorization.canPatchAnnouncement(options.user)) {
    throw new httpErrors.Forbidden('You are not allowed to manage dashboard announcements')
  }
  const configmaps = options.user.client.core.configmaps
  try {
    const updated = await configmaps.mergePatch(namespace, name, {
      metadata: { resourceVersion: body.resourceVersion },
      data: { announcements: yamlDump(body.announcements) },
    })
    return createAnnouncementResponse(updated)
  } catch (err) {
    if (err.statusCode === 404 && body.resourceVersion) {
      throw new httpErrors.Conflict('Announcement changed. Reload it before saving.')
    }
    throw err
  }
}
