//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import _ from 'lodash-es'
import config from '../config/index.js'
import assert from 'assert/strict'

const constants = Object.freeze({
  EXISTS: '\u2203',
  NOT_EXISTS: '!\u2203',
  EQUAL: '=',
  NOT_EQUAL: '!=',
})

function decodeBase64 (value) {
  if (!value) {
    return
  }
  return Buffer.from(value, 'base64').toString('utf8')
}

function encodeBase64 (value) {
  if (!value) {
    return
  }
  return Buffer.from(value, 'utf8').toString('base64')
}

function guardUserGroups (user) {
  let groups
  Object.defineProperty(user, 'groups', {
    configurable: false,
    enumerable: false,
    get () {
      assert.ok(groups, 'User groups have not been ensured')
      return groups
    },
    set (value) {
      assert.ok(Array.isArray(value), 'User groups must be an array')
      groups = value
    },
  })
}

function isMemberOf (project, user, projectAllowList = []) {
  if (projectAllowList.includes(project.metadata?.name)) {
    return true
  }
  return _
    .chain(project)
    .get(['spec', 'members'])
    .find(({ kind, namespace, name }) => {
      switch (kind) {
        case 'Group':
          if (_.includes(user.groups, name)) {
            return true
          }
          break
        case 'User':
          if (user.id === name) {
            return true
          }
          break
        case 'ServiceAccount':
          if (user.id === `system:serviceaccount:${namespace}:${name}`) {
            return true
          }
          break
      }
      return false
    })
    .value()
}

function isProjectPending (project) {
  return _.get(project, ['status', 'phase'], 'Pending') === 'Pending'
}

// user.groups must be hydrated when canListProjects is false.
function projectVisibilityFilter (user, canListProjects = false, projectAllowList = []) {
  return project => canListProjects || !!isMemberOf(project, user, projectAllowList)
}

function nonPendingProjectFilter (user, canListProjects = false) {
  const isVisible = projectVisibilityFilter(user, canListProjects)
  return project => !isProjectPending(project) && isVisible(project)
}

function parseRooms (rooms) {
  let isAdmin = false
  const namespaces = []
  const qualifiedNames = []
  for (const room of rooms) {
    const parts = room.split(';')
    const keys = parts[0].split(':')
    if (keys.shift() !== 'shoots') {
      continue
    }
    if (keys.pop() === 'admin') {
      isAdmin = true
    }
    if (parts.length < 2) {
      continue
    }
    const [namespace, name] = parts[1].split('/')
    if (!name) {
      namespaces.push(namespace)
    } else {
      qualifiedNames.push([namespace, name].join('/'))
    }
  }
  return [
    isAdmin,
    namespaces,
    qualifiedNames,
  ]
}

function simplifyObjectMetadata (object) {
  object.metadata.managedFields = undefined
  if (object.metadata.annotations) {
    object.metadata.annotations['kubectl.kubernetes.io/last-applied-configuration'] = undefined
  }
  return object
}

function simplifyProject (project) {
  project = simplifyObjectMetadata(project)
  _.set(project, ['spec', 'members'], undefined)
  return project
}

function simplifySeed (seed) {
  return simplifyObjectMetadata(seed)
}

function simplifyManagedSeed (managedSeed) {
  return {
    metadata: {
      name: managedSeed.metadata.name,
      namespace: managedSeed.metadata.namespace,
      uid: managedSeed.metadata.uid,
    },
    spec: {
      shoot: {
        name: managedSeed.spec.shoot?.name,
      },
    },
  }
}

function simplifyManagedSeedShoot (shoot) {
  return {
    metadata: {
      name: shoot.metadata.name,
      namespace: shoot.metadata.namespace,
      uid: shoot.metadata.uid,
    },
    status: {
      conditions: shoot.status?.conditions,
      advertisedAddresses: shoot.status?.advertisedAddresses,
    },
  }
}

function parseSelector (selector = '') {
  let notOperator
  let key
  let operator
  let value = ''

  if (selector.startsWith('!')) {
    notOperator = '!'
    selector = selector.slice(1)
  }

  const index = selector.search(/[=!]/)
  if (index !== -1) {
    key = selector.slice(0, index)
    const remainingPart = selector.slice(index)
    if (remainingPart.startsWith('==')) {
      operator = '=='
      value = remainingPart.slice(2)
    } else if (remainingPart.startsWith('=')) {
      operator = '='
      value = remainingPart.slice(1)
    } else if (remainingPart.startsWith('!=')) {
      operator = '!='
      value = remainingPart.slice(2)
    } else {
      operator = ''
      value = remainingPart
    }
  } else {
    key = selector
  }

  const isValidPart = part => /^[a-zA-Z0-9._/-]*$/.test(part)

  if (!isValidPart(key) || !isValidPart(value)) {
    return
  }

  if (notOperator) {
    if (!operator) {
      return { op: constants.NOT_EXISTS, key }
    }
  } else if (!operator) {
    return { op: constants.EXISTS, key }
  } else if (operator === '!=') {
    return { op: constants.NOT_EQUAL, key, value }
  } else if (operator === '=' || operator === '==') {
    return { op: constants.EQUAL, key, value }
  }
}

function parseSelectors (selectors) {
  const items = []
  for (const selector of selectors) {
    const item = parseSelector(selector)
    if (item) {
      items.push(item)
    }
  }
  return items
}

function filterBySelectors (selectors) {
  return item => {
    const labels = item.metadata.labels ?? {}
    for (const { op, key, value } of selectors) {
      const labelValue = _.get(labels, [key], '')
      switch (op) {
        case constants.NOT_EXISTS: {
          if (key in labels) {
            return false
          }
          break
        }
        case constants.EXISTS: {
          if (!(key in labels)) {
            return false
          }
          break
        }
        case constants.NOT_EQUAL: {
          if (labelValue === value) {
            return false
          }
          break
        }
        case constants.EQUAL: {
          if (labelValue !== value) {
            return false
          }
          break
        }
      }
    }
    return true
  }
}

// A derived resource is computed by the dashboard and mirrors the identity of its parent resource.
function toDerivedResource (kind, parent, content) {
  const { name, namespace, uid } = parent.metadata
  return {
    apiVersion: 'dashboard.gardener.cloud/v1alpha1',
    kind,
    metadata: namespace
      ? { name, namespace, uid }
      : { name, uid },
    ...content,
  }
}

function getConfigValue (path, defaultValue) {
  const value = _.get(config, path, defaultValue)
  if (arguments.length === 1 && typeof value === 'undefined') {
    assert.fail(`no config with ${path} found`)
  }
  return value
}

function getSeedNameFromShoot ({ spec = {} }) {
  const seed = spec.seedName
  assert.ok(seed, 'There is no seed assigned to this shoot (yet)')
  return seed
}

function shootHasIssue (shoot) {
  return _.get(shoot, ['metadata', 'labels', 'shoot.gardener.cloud/status'], 'healthy') !== 'healthy'
}

function isTruthyValue (value) {
  return ['1', 't', 'T', 'true', 'TRUE', 'True'].includes(value)
}

function getSeedIngressDomain (seed) {
  return _.get(seed, ['spec', 'ingress', 'domain'])
}

function isSeedUnreachable (seed) {
  const matchLabels = _.get(config, ['unreachableSeeds', 'matchLabels'])
  if (!matchLabels) {
    return false
  }
  return _.isMatch(seed, { metadata: { labels: matchLabels } })
}

export {
  constants,
  decodeBase64,
  encodeBase64,
  guardUserGroups,
  isMemberOf,
  isProjectPending,
  projectVisibilityFilter,
  nonPendingProjectFilter,
  parseRooms,
  simplifyObjectMetadata,
  simplifyProject,
  simplifySeed,
  simplifyManagedSeed,
  simplifyManagedSeedShoot,
  parseSelector,
  parseSelectors,
  filterBySelectors,
  toDerivedResource,
  getConfigValue,
  getSeedNameFromShoot,
  shootHasIssue,
  isTruthyValue,
  getSeedIngressDomain,
  isSeedUnreachable,
}
