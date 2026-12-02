//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import httpErrors from 'http-errors'
import kubeClientModule from '@gardener-dashboard/kube-client'
import cache from '../cache/index.js'
import config from '../config/index.js'
import * as authorization from './authorization.js'
import { createConverter } from '../markdown.js'

const { dashboardClient } = kubeClientModule
const { BadRequest, Forbidden } = httpErrors
const converter = createConverter()
const namespace = 'garden'
const name = 'dashboard-announcements'
const types = ['info', 'warning', 'error', 'success']
const fields = ['message', 'type', 'identifier', 'resourceVersion']

function validate (body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new BadRequest('Announcement must be an object')
  }
  for (const [key, value] of Object.entries(body)) {
    if (!fields.includes(key) || typeof value !== 'string') {
      throw new BadRequest(`Invalid announcement field: ${key}`)
    }
  }
  if (body.type !== undefined && !types.includes(body.type)) {
    throw new BadRequest('Severity must be info, warning, error, or success')
  }
}

async function toAnnouncementResponse (configMap) {
  const { message = '', type = 'info', identifier = '' } = configMap.data ?? {}
  return {
    message,
    type,
    identifier,
    messageHtml: await converter.makeSanitizedHtml(message),
    resourceVersion: configMap.metadata.resourceVersion,
  }
}

async function getOrCreateConfigMap () {
  const configmaps = dashboardClient.core.configmaps
  try {
    return await configmaps.get(namespace, name)
  } catch (err) {
    if (err.statusCode !== 404) {
      throw err
    }
  }
  // Seed only on creation; existing data (including an empty message) wins.
  const { message = '', type = message ? 'error' : 'info', identifier = '' } = config.frontend?.alert ?? {}
  try {
    return await configmaps.create(namespace, { metadata: { namespace, name }, data: { message, type, identifier } })
  } catch (err) {
    if (err.statusCode !== 409) {
      throw err
    }
    // Another replica may have initialized it while we were reading.
    return configmaps.get(namespace, name)
  }
}

// Announcements are intentionally public to all authenticated dashboard users.
export async function read () {
  return toAnnouncementResponse(cache.getAnnouncementConfigMap() ?? await getOrCreateConfigMap())
}

export async function patch ({ user, body }) {
  validate(body)
  if (!await authorization.canPatchAnnouncement(user)) {
    throw new Forbidden('You are not allowed to manage dashboard announcements')
  }
  // Backend credentials own storage access; user credentials only authorize edits.
  const current = await getOrCreateConfigMap()
  const { resourceVersion = current.metadata.resourceVersion, ...data } = body
  const updated = await dashboardClient.core.configmaps.mergePatch(namespace, name, {
    metadata: { resourceVersion },
    data,
  })
  return toAnnouncementResponse(updated)
}
