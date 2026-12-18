//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//
import { useAppStore } from '@/store/app'

import { fetchWrapper } from './fetch'

async function request (method, url, data) {
  const response = await fetchWrapper(url, { method, body: data })
  const { headers } = response
  if (headers.warning) {
    const appStore = useAppStore()
    appStore.setHeaderWarning(headers.warning)
  }
  return response
}

function getResource (url) {
  return request('GET', url)
}

function withQuery (url, query = {}) {
  const filteredQueryEntries = Object.entries(query)
    .filter(([, value]) => typeof value !== 'undefined' && value !== null)

  const search = new URLSearchParams(filteredQueryEntries).toString()

  return search
    ? `${url}?${search}`
    : url
}

function deleteResource (url) {
  return request('DELETE', url)
}

function createResource (url, data) {
  return callResourceMethod(url, data)
}

async function updateResource (url, data) {
  return request('PUT', url, data)
}

async function patchResource (url, data) {
  return request('PATCH', url, data)
}

async function callResourceMethod (url, data) {
  return request('POST', url, data)
}

/* Configuration */

export function getConfiguration () {
  return getResource('/api/config')
}

export function getAnnouncement () {
  return getResource('/api/announcement')
}

export function patchAnnouncement (body) {
  return callResourceMethod('/api/announcement', body)
}

export function previewAnnouncement (body) {
  return callResourceMethod('/api/announcement/preview', body)
}

/* Credentials */
export function invokeCloudProviderCredentialMethod (method, params) {
  return callResourceMethod('/api/cloudprovidercredentials', {
    method,
    params,
  })
}

export function getCloudProviderCredentials (namespace) {
  return invokeCloudProviderCredentialMethod('list', { namespace })
}

export function createDnsProviderCredential (params) {
  return invokeCloudProviderCredentialMethod('createDns', params)
}

export function createInfraProviderCredential (params) {
  return invokeCloudProviderCredentialMethod('createInfra', params)
}

export function updateDnsProviderCredential (params) {
  return invokeCloudProviderCredentialMethod('patchDns', params)
}

export function updateInfraProviderCredential (params) {
  return invokeCloudProviderCredentialMethod('patchInfra', params)
}

export function deleteDnsProviderCredential (params) {
  return invokeCloudProviderCredentialMethod('removeDns', params)
}

export function deleteInfraProviderCredential (params) {
  return invokeCloudProviderCredentialMethod('removeInfra', params)
}

/* Tickets */

export function getIssues ({ namespace }) {
  namespace = encodeURIComponent(namespace)
  return getResource(`/api/namespaces/${namespace}/tickets`)
}

export function getIssuesAndComments ({ namespace, name }) {
  namespace = encodeURIComponent(namespace)
  name = encodeURIComponent(name)
  return getResource(`/api/namespaces/${namespace}/tickets/${name}`)
}

/* Shoot Clusters */

export function getShoots ({ namespace, labelSelector }) {
  namespace = encodeURIComponent(namespace)
  return getResource(withQuery(`/api/namespaces/${namespace}/shoots`, { labelSelector }))
}

export function getShoot ({ namespace, name }) {
  namespace = encodeURIComponent(namespace)
  name = encodeURIComponent(name)
  return getResource(`/api/namespaces/${namespace}/shoots/${name}`)
}

export function createShoot ({ namespace, data }) {
  namespace = encodeURIComponent(namespace)
  return createResource(`/api/namespaces/${namespace}/shoots`, data)
}

export function deleteShoot ({ namespace, name }) {
  namespace = encodeURIComponent(namespace)
  name = encodeURIComponent(name)
  return deleteResource(`/api/namespaces/${namespace}/shoots/${name}`)
}

export function replaceShoot ({ namespace, name, data }) {
  namespace = encodeURIComponent(namespace)
  name = encodeURIComponent(name)
  return updateResource(`/api/namespaces/${namespace}/shoots/${name}`, data)
}

export function patchShoot ({ namespace, name, data }) {
  namespace = encodeURIComponent(namespace)
  name = encodeURIComponent(name)
  return patchResource(`/api/namespaces/${namespace}/shoots/${name}`, data)
}

export function addShootAnnotation ({ namespace, name, data }) {
  namespace = encodeURIComponent(namespace)
  name = encodeURIComponent(name)
  return patchResource(`/api/namespaces/${namespace}/shoots/${name}/metadata/annotations`, data)
}

export function getShootInfo ({ namespace, name }) {
  namespace = encodeURIComponent(namespace)
  name = encodeURIComponent(name)
  return getResource(`/api/namespaces/${namespace}/shoots/${name}/info`)
}

export function updateShootVersion ({ namespace, name, data }) {
  namespace = encodeURIComponent(namespace)
  name = encodeURIComponent(name)
  return updateResource(`/api/namespaces/${namespace}/shoots/${name}/spec/kubernetes/version`, data)
}

export function updateShootMaintenance ({ namespace, name, data }) {
  namespace = encodeURIComponent(namespace)
  name = encodeURIComponent(name)
  return updateResource(`/api/namespaces/${namespace}/shoots/${name}/spec/maintenance`, data)
}

export function updateShootHibernationSchedules ({ namespace, name, data }) {
  namespace = encodeURIComponent(namespace)
  name = encodeURIComponent(name)
  return updateResource(`/api/namespaces/${namespace}/shoots/${name}/spec/hibernation/schedules`, data)
}

export function updateShootHibernation ({ namespace, name, data }) {
  namespace = encodeURIComponent(namespace)
  name = encodeURIComponent(name)
  return updateResource(`/api/namespaces/${namespace}/shoots/${name}/spec/hibernation/enabled`, data)
}

export function patchShootProvider ({ namespace, name, data }) {
  namespace = encodeURIComponent(namespace)
  name = encodeURIComponent(name)
  return patchResource(`/api/namespaces/${namespace}/shoots/${name}/spec/provider`, data)
}

export function updateShootAddons ({ namespace, name, data }) {
  namespace = encodeURIComponent(namespace)
  name = encodeURIComponent(name)
  return updateResource(`/api/namespaces/${namespace}/shoots/${name}/spec/addons`, data)
}

export function updateShootControlPlaneHighAvailability ({ namespace, name, data }) {
  namespace = encodeURIComponent(namespace)
  name = encodeURIComponent(name)
  return updateResource(`/api/namespaces/${namespace}/shoots/${name}/spec/controlPlane/high-availability`, data)
}

export function updateShootDns ({ namespace, name, data }) {
  namespace = encodeURIComponent(namespace)
  name = encodeURIComponent(name)
  const { dns, extensions, resources } = data.spec
  return patchResource(`/api/namespaces/${namespace}/shoots/${name}`, {
    spec: { dns, extensions, resources },
  })
}

export async function getShootSchemaDefinition () {
  const { data = {} } = await getResource('/api/openapi')
  return data['com.github.gardener.gardener.pkg.apis.core.v1beta1.Shoot']
}

export async function getSeedSchemaDefinition () {
  const { data = {} } = await getResource('/api/openapi')
  return data['com.github.gardener.gardener.pkg.apis.core.v1beta1.Seed']
}

export function updateShootPurpose ({ namespace, name, data }) {
  namespace = encodeURIComponent(namespace)
  name = encodeURIComponent(name)
  return updateResource(`/api/namespaces/${namespace}/shoots/${name}/spec/purpose`, data)
}

export function updateShootSeedName ({ namespace, name, data }) {
  namespace = encodeURIComponent(namespace)
  name = encodeURIComponent(name)
  return updateResource(`/api/namespaces/${namespace}/shoots/${name}/spec/seed-name`, data)
}

export function updateShootCredentialName ({ namespace, name, data }) {
  namespace = encodeURIComponent(namespace)
  name = encodeURIComponent(name)
  return updateResource(`/api/namespaces/${namespace}/shoots/${name}/spec/credentials-binding-name`, data)
}

export function createShootAdminKubeconfig ({ namespace, name, data }) {
  namespace = encodeURIComponent(namespace)
  name = encodeURIComponent(name)
  return createResource(`/api/namespaces/${namespace}/shoots/${name}/admin-kubeconfig`, data)
}

/* Cloud Profiles */

export function getCloudProfiles () {
  return getResource('/api/cloudprofiles')
}

/* Seeds */

export function getSeeds () {
  return getResource('/api/seeds')
}

export function getSeedStats ({ unhealthyFilterMask } = {}) {
  return getResource(withQuery('/api/seedstats', {
    unhealthyFilterMask,
  }))
}

export function getSeedStat ({ name, unhealthyFilterMask } = {}) {
  if (!name) {
    throw new TypeError('getSeedStat requires a name parameter')
  }
  name = encodeURIComponent(name)
  return getResource(withQuery(`/api/seedstats/${name}`, {
    unhealthyFilterMask,
  }))
}

/* Managed Seeds */

export function getManagedSeedsForGardenNamespace () {
  return getResource('/api/namespaces/garden/managedseeds')
}

/* Managed Seed Shoots */

export function getManagedSeedShootsForGardenNamespace () {
  return getResource('/api/namespaces/garden/managedseed-shoots')
}

/* Projects */

export function getProjects () {
  return getResource('/api/projects')
}

export function createProject ({ data }) {
  return createResource('/api/projects', data)
}

export function patchProject ({ name, data }) {
  name = encodeURIComponent(name)
  return patchResource(`/api/projects/${name}`, data)
}

export function updateProject ({ name, data }) {
  name = encodeURIComponent(name)
  return updateResource(`/api/projects/${name}`, data)
}

export function deleteProject ({ name }) {
  name = encodeURIComponent(name)
  return deleteResource(`/api/projects/${name}`)
}

/* Members */

export function getMembers ({ namespace }) {
  namespace = encodeURIComponent(namespace)
  return getResource(`/api/namespaces/${namespace}/members`)
}

export function addMember ({ namespace, data }) {
  namespace = encodeURIComponent(namespace)
  return createResource(`/api/namespaces/${namespace}/members`, data)
}

export function updateMember ({ namespace, name, data }) {
  namespace = encodeURIComponent(namespace)
  name = encodeURIComponent(name)
  return updateResource(`/api/namespaces/${namespace}/members/${name}`, data)
}

export function getMember ({ namespace, name }) {
  namespace = encodeURIComponent(namespace)
  name = encodeURIComponent(name)
  return getResource(`/api/namespaces/${namespace}/members/${name}`)
}

export function deleteMember ({ namespace, name }) {
  namespace = encodeURIComponent(namespace)
  name = encodeURIComponent(name)
  return deleteResource(`/api/namespaces/${namespace}/members/${name}`)
}

export function resetServiceAccount ({ namespace, name }) {
  namespace = encodeURIComponent(namespace)
  name = encodeURIComponent(name)
  return callResourceMethod(`/api/namespaces/${namespace}/members/${name}`, {
    method: 'resetServiceAccount',
  })
}

/* User */
export function createTokenReview (data) {
  return createResource('/auth', data)
}

export function getSubjectRules (options) {
  const namespace = options?.namespace ?? 'default'
  return callResourceMethod('/api/user/subjectrules', {
    namespace,
  })
}

export function getKubeconfigData () {
  return getResource('/api/user/kubeconfig')
}

export function getUserGroups () {
  return getResource('/api/user/groups')
}

/* Info */
export function getInfo () {
  return getResource('/api/info')
}

/* Terminals */
export function createTerminal ({ namespace, name, target, body = {} }) {
  body.coordinate = {
    name,
    namespace,
    target,
  }
  return invokeTerminalMethod('create', body)
}

export function fetchTerminalSession ({ namespace, name, target, body = {} }) {
  body.coordinate = {
    name,
    namespace,
    target,
  }
  return invokeTerminalMethod('fetch', body)
}

export function listTerminalSessions ({ namespace, body = {} }) {
  body.coordinate = {
    namespace,
  }
  return invokeTerminalMethod('list', body)
}

export function deleteTerminal ({ namespace, name, target, body = {} }) {
  body.coordinate = {
    name,
    namespace,
    target,
  }
  return invokeTerminalMethod('remove', body)
}

export function heartbeat ({ namespace, name, target, body = {} }) {
  body.coordinate = {
    name,
    namespace,
    target,
  }
  return invokeTerminalMethod('heartbeat', body)
}

export function terminalConfig ({ namespace, name, target, body = {} }) {
  body.coordinate = {
    name,
    namespace,
    target,
  }
  return invokeTerminalMethod('config', body)
}

function invokeTerminalMethod (method, body) {
  return callResourceMethod('/api/terminals', {
    method,
    params: body,
  })
}

/* Terminal Shortcuts */

export function listProjectTerminalShortcuts ({ namespace, body = {} }) {
  body.coordinate = {
    namespace,
  }
  return invokeTerminalMethod('listProjectTerminalShortcuts', body)
}

/* Controller Registrations */

export function getGardenerExtensions () {
  return getResource('/api/gardenerextensions')
}

/* Resource Quotas */

export function getResourceQuotas ({ namespace }) {
  return getResource(`/api/namespaces/${namespace}/resourcequotas`)
}

export default {
  getConfiguration,
  getAnnouncement,
  patchAnnouncement,
  previewAnnouncement,
  getCloudProviderCredentials,
  createDnsProviderCredential,
  createInfraProviderCredential,
  updateDnsProviderCredential,
  updateInfraProviderCredential,
  deleteDnsProviderCredential,
  deleteInfraProviderCredential,
  getIssues,
  getIssuesAndComments,
  getShoots,
  getShoot,
  createShoot,
  deleteShoot,
  replaceShoot,
  patchShoot,
  addShootAnnotation,
  getShootInfo,
  updateShootVersion,
  updateShootMaintenance,
  updateShootHibernationSchedules,
  updateShootHibernation,
  patchShootProvider,
  updateShootAddons,
  updateShootDns,
  getShootSchemaDefinition,
  getSeedSchemaDefinition,
  updateShootPurpose,
  updateShootSeedName,
  updateShootCredentialName,
  createShootAdminKubeconfig,
  getCloudProfiles,
  getSeeds,
  getSeedStats,
  getSeedStat,
  getManagedSeedsForGardenNamespace,
  getManagedSeedShootsForGardenNamespace,
  getProjects,
  createProject,
  patchProject,
  updateProject,
  deleteProject,
  getMembers,
  addMember,
  updateMember,
  getMember,
  deleteMember,
  resetServiceAccount,
  createTokenReview,
  getSubjectRules,
  getKubeconfigData,
  getUserGroups,
  getInfo,
  createTerminal,
  fetchTerminalSession,
  listTerminalSessions,
  deleteTerminal,
  heartbeat,
  terminalConfig,
  listProjectTerminalShortcuts,
  getGardenerExtensions,
  getResourceQuotas,
  updateShootControlPlaneHighAvailability,
}
