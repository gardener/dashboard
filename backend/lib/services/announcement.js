//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import httpErrors from 'http-errors'
import kubeClientModule from '@gardener-dashboard/kube-client'
import cache from '../cache/index.js'
import * as authorization from './authorization.js'
import { createConverter } from '../markdown.js'

const { dashboardClient } = kubeClientModule
const { BadRequest, Forbidden, Conflict } = httpErrors
const converter = createConverter()
const namespace = 'garden'
const name = 'dashboard-announcements'
const types = ['info', 'warning', 'error', 'success']
const fields = ['message', 'type', 'identifier']

function validate (body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new BadRequest('Announcement must be an object')
  }
  for (const [key, value] of Object.entries(body)) {
    const knownField = fields.includes(key) || key === 'resourceVersion'
    if (!knownField || typeof value !== 'string') {
      throw new BadRequest(`Invalid announcement field: ${key}`)
    }
    if (key !== 'message' && value.length > 256) {
      throw new BadRequest(`Announcement field too long: ${key}`)
    }
  }
  if (body.type !== undefined && !types.includes(body.type)) {
    throw new BadRequest('Severity must be info, warning, error, or success')
  }
}

function getAnnouncementContent (configMap) {
  const { message = '', type = 'info', identifier = '' } = configMap?.data ?? {}
  const result = { message, type, identifier }
  validate(result)
  return result
}

async function toAnnouncementResponse (configMap) {
  const { message, type, identifier } = getAnnouncementContent(configMap)
  return {
    message,
    type,
    identifier,
    messageHtml: await renderMessage(message),
    resourceVersion: configMap?.metadata?.resourceVersion,
  }
}

function renderMessage (message) {
  if (!message) {
    return ''
  }
  return converter.makeSanitizedHtml(message)
}

// Announcements are intentionally public to all authenticated dashboard users.
export function read () {
  return toAnnouncementResponse(cache.getAnnouncementConfigMap())
}

export async function preview (body) {
  validate(body)
  return { messageHtml: await renderMessage(body.message) }
}

export async function patch ({ user, body }) {
  validate(body)
  if (!await authorization.canPatchAnnouncement(user)) {
    throw new Forbidden('You are not allowed to manage dashboard announcements')
  }
  // Backend credentials own storage access; user credentials only authorize edits.
  const current = await dashboardClient.core.configmaps.get(namespace, name)
  const previous = getAnnouncementContent(current)
  const next = { ...previous }
  for (const field of fields) {
    if (Object.hasOwn(body, field)) {
      next[field] = body[field] // eslint-disable-line security/detect-object-injection -- fixed allowlist
    }
  }
  if (fields.every(field => next[field] === previous[field])) { // eslint-disable-line security/detect-object-injection -- fixed allowlist
    return toAnnouncementResponse(current)
  }
  if (body.resourceVersion !== undefined && body.resourceVersion !== current.metadata.resourceVersion) {
    throw new Conflict('The announcement changed. Reload it before saving again.')
  }
  const updated = await dashboardClient.core.configmaps.mergePatch(namespace, name, {
    metadata: { resourceVersion: current.metadata.resourceVersion },
    data: next,
  })
  return toAnnouncementResponse(updated)
}
