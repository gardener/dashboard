//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import semver from 'semver'
import {
  unref,
  nextTick,
} from 'vue'

import { useLogger } from '@/composables/useLogger'

import moment from './moment'
import {
  sha256,
  hash,
} from './crypto'
import TimeWithOffset from './TimeWithOffset'

import capitalize from 'lodash/capitalize'
import replace from 'lodash/replace'
import get from 'lodash/get'
import set from 'lodash/set'
import head from 'lodash/head'
import map from 'lodash/map'
import toLower from 'lodash/toLower'
import filter from 'lodash/filter'
import words from 'lodash/words'
import some from 'lodash/some'
import isEmpty from 'lodash/isEmpty'
import includes from 'lodash/includes'
import split from 'lodash/split'
import join from 'lodash/join'
import sample from 'lodash/sample'
import compact from 'lodash/compact'
import forEach from 'lodash/forEach'
import omit from 'lodash/omit'

const serviceAccountRegex = /^system:serviceaccount:([^:]+):([^:]+)$/
const colorCodeRegex = /^#([a-f0-9]{6}|[a-f0-9]{3})$/i

const logger = useLogger()

export function emailToDisplayName (value) {
  if (value) {
    const names = map(words(replace(value, /@.*$/, '')), capitalize)
    const givenName = names.shift()
    return join(compact([join(names, ' '), givenName]), ', ')
  }
}

function fileExtension (file) {
  const name = file?.name ?? ''
  const extensionIndex = name.lastIndexOf('.')
  if (extensionIndex === -1) {
    return ''
  }
  return name.slice(extensionIndex).toLowerCase()
}

function normalizedFileExtensions (extensions = []) {
  return extensions.map(extension => {
    const normalizedExtension = extension.toLowerCase()
    return normalizedExtension.startsWith('.')
      ? normalizedExtension
      : `.${normalizedExtension}`
  })
}

function fileTypeDescription (file) {
  return file.type || fileExtension(file) || 'unknown file type'
}

export function handleTextFieldDrop (textField, fileTypePattern, onDrop = () => {}, {
  acceptedFileDescription = 'a supported file',
  acceptedFileExtensions = [],
  onReject = () => {},
} = {}) {
  const extensions = normalizedFileExtensions(acceptedFileExtensions)

  function rejectDrop (code, message, file) {
    onReject({
      code,
      file,
      message,
    })
  }

  function isAcceptedFile (file) {
    fileTypePattern.lastIndex = 0
    if (file.type && fileTypePattern.test(file.type)) {
      return true
    }

    const extension = fileExtension(file)
    return !!extension && extensions.includes(extension)
  }

  function drop (event) {
    event.stopPropagation()
    event.preventDefault()

    const files = event.dataTransfer?.files ?? []
    if (!files.length) {
      rejectDrop('missing-file', `Drop ${acceptedFileDescription} to import its contents.`)
      return
    }

    if (files.length > 1) {
      rejectDrop('too-many-files', `Drop only one file at a time. Expected ${acceptedFileDescription}.`)
      return
    }

    const file = files[0]
    if (!isAcceptedFile(file)) {
      rejectDrop(
        'unsupported-file-type',
        `File "${file.name}" was rejected. Expected ${acceptedFileDescription}, but received ${fileTypeDescription(file)}.`,
        file,
      )
      return
    }

    const reader = new FileReader()
    reader.onload = event => {
      onDrop(event.target.result)
    }
    reader.onerror = () => {
      rejectDrop('read-error', `Could not read file "${file.name}".`, file)
    }
    try {
      reader.readAsText(file)
    } catch {
      rejectDrop('read-error', `Could not read file "${file.name}".`, file)
    }
  }

  function dragOver (event) {
    event.stopPropagation()
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
  }

  const field = textField.$el
  field.addEventListener('dragover', dragOver, false)
  field.addEventListener('drop', drop, false)

  return () => {
    field.removeEventListener('dragover', dragOver, false)
    field.removeEventListener('drop', drop, false)
  }
}

export function getErrorMessages (property) {
  return property.$errors.map(e => e.$message)
}

export function setDelayedInputFocus (...args) {
  const options = typeof args[1] === 'string'
    ? args[2]
    : args[1]
  const delay = options?.delay ?? 200
  setTimeout(() => setInputFocus(...args), delay)
}

export function setInputFocus (vm, fieldName, options) {
  if (typeof fieldName === 'string') {
    vm = get(vm.$refs, fieldName)
  } else {
    vm = unref(vm)
    options = fieldName
  }
  const noSelect = options?.noSelect === true
  if (vm) {
    if (noSelect) {
      vm.focus()
    } else {
      (async vm => {
        await nextTick()
        // Ensure that the input field has been rendered
        vm.focus()
        vm.select()
      })(vm)
    }
  }
}

export function fullDisplayName (username) {
  if (!username) {
    return ''
  }
  if (isEmail(username)) {
    return emailToDisplayName(username)
  }
  if (isServiceAccountUsername(username)) {
    const [namespace, serviceAccount] = split(username, ':', 4).slice(2)
    return `${namespace} / ${serviceAccount}`
  }
  return username
}

export function displayName (username) {
  if (!username) {
    return ''
  }
  if (isEmail(username)) {
    return emailToDisplayName(username)
  }
  if (isServiceAccountUsername(username)) {
    const [, serviceAccount] = split(username, ':', 4).slice(2)
    return serviceAccount
  }
  return username
}

export function cloudProfileDisplayName (cloudProfile) {
  if (!cloudProfile) {
    return ''
  }
  const name = get(cloudProfile, ['metadata', 'name'])
  const displayNameFallback = get(cloudProfile, ['metadata', 'annotations', 'garden.sapcloud.io/displayName'], name)
  return get(cloudProfile, ['metadata', 'annotations', 'dashboard.gardener.cloud/displayName'], displayNameFallback)
}

export function convertToGibibyte (value) {
  if (!value) {
    throw new TypeError('Value is empty')
  }
  if (typeof value === 'number') {
    value = value.toString()
  }

  value = value.trim().toLowerCase()
  let size = ''
  let unit = ''
  let isFloat = false

  for (let i = 0; i < value.length; i++) {
    const c = value[i] // eslint-disable-line security/detect-object-injection -- loop variable is controlled
    if (c >= '0' && c <= '9') {
      size += c
    } else if (c === '.' && !isFloat) {
      isFloat = true
      size += c
    } else {
      unit = value.slice(i)
      break
    }
  }

  if (size === '') {
    throw new TypeError('Invalid value')
  }

  const num = parseFloat(size)

  if (unit === '') {
    return num * 1e9 / Math.pow(2, 6 * 10)
  }

  const multipliers = {
    k: 1e9 * Math.pow(1024, -5),
    m: 1e9 * Math.pow(1024, -4),
    g: 1e9 * Math.pow(1024, -3),
    t: 1e9 * Math.pow(1024, -2),
    p: 1e9 * Math.pow(1024, -1),
    e: 1e9 * Math.pow(1024, 0),
    ki: Math.pow(1024, -2),
    mi: Math.pow(1024, -1),
    gi: Math.pow(1024, 0),
    ti: Math.pow(1024, 1),
    pi: Math.pow(1024, 2),
    ei: Math.pow(1024, 3),
  }

  if (!(unit in multipliers)) {
    throw new TypeError('Invalid value')
  }

  return num * multipliers[unit] // eslint-disable-line security/detect-object-injection -- value of unit is validated
}

export function convertToGi (value) {
  try {
    return convertToGibibyte(value)
  } catch (err) {
    logger.error('Failed to convert value %s to GiB: %s', value, err.message)
    return 0
  }
}

export function isEmail (value) {
  if (typeof value !== 'string' || value.length > 320) {
    return false
  }

  const parts = value.split('@')
  if (parts.length !== 2) {
    return false
  }

  const [local, domain] = parts
  if (!/^[a-zA-Z0-9.!#$%&’*+/=?^_`{|}~-]{1,64}$/.test(local)) {
    return false
  }

  const domainParts = domain.split('.')
  if (domainParts.length < 2) {
    return false
  }
  const lastIndex = domainParts.length - 1
  const isValidPart = (part, index) => {
    const minLength = index < lastIndex ? 1 : 2
    return part.length < minLength || part.length > 63
      ? false
      : /^[a-zA-Z0-9-]*$/.test(part)
  }
  if (!domainParts.every(isValidPart)) {
    return false
  }

  return true
}

export async function gravatarUrlGeneric (username, size = 128, avatarSource = 'gravatar') {
  // Support 'none' option - return undefined to hide avatar
  if (avatarSource === 'none') {
    return undefined
  }

  if (!username) {
    return await gravatarUrlMp('undefined', size)
  }
  if (isEmail(username)) {
    return await gravatarUrlIdenticon(username, size)
  }
  if (isServiceAccountUsername(username)) {
    return await gravatarUrlRobohash(username, size)
  }
  return await gravatarUrlRetro(username, size)
}

export function gravatarUrlMp (username, size = 128) {
  return gravatarUrl(username, 'mp', size)
}

export function gravatarUrlRetro (username, size = 128) {
  return gravatarUrl(username, 'retro', size)
}

export function gravatarUrlIdenticon (email, size = 128) {
  return gravatarUrl(email, 'identicon', size)
}

export function gravatarUrlRobohash (username, size = 128) {
  return gravatarUrl(username, 'robohash', size)
}

export async function gravatarUrl (value, image, size) {
  let hash = await sha256(toLower(value))
  hash = encodeURIComponent(hash)
  image = encodeURIComponent(image)
  size = encodeURIComponent(size)
  return `https://www.gravatar.com/avatar/${hash}?d=${image}&s=${size}`
}

export function routeName (route) {
  if (route.name) {
    return route.name
  }
  const firstChild = head(route.children)
  if (firstChild && firstChild.name) {
    return firstChild.name
  }
  logger.error('could not determine routeName')
}

export function getDateFormatted (timestamp) {
  if (!timestamp) {
    return undefined
  }
  return moment(timestamp).format('YYYY-MM-DD')
}

export function getTimestampFormatted (timestamp) {
  if (!timestamp) {
    return undefined
  }
  return moment(timestamp).format('lll')
}

export function getTimeStringFrom (time, fromTime, withoutSuffix = false) {
  if (!time) {
    return undefined
  }
  return moment(time).from(fromTime, withoutSuffix)
}

export function getTimeStringTo (time, toTime, withoutPrefix = false) {
  if (!time) {
    return undefined
  }
  return moment(time).to(toTime, withoutPrefix)
}

export function getCreatedBy (metadata) {
  return get(metadata, ['annotations', 'gardener.cloud/created-by']) || get(metadata, ['annotations', 'garden.sapcloud.io/createdBy'])
}

export function getIssueSince (shootStatus) {
  const issueTimestamps = []
  const lastOperation = get(shootStatus, ['lastOperation'], {})
  if (lastOperation.state === 'False') {
    issueTimestamps.push(lastOperation.lastUpdateTime)
  }
  forEach([...get(shootStatus, ['conditions'], []), ...get(shootStatus, ['constraints'], [])], readiness => {
    if (readiness.status !== 'True') {
      issueTimestamps.push(readiness.lastTransitionTime)
    }
  })
  forEach(get(shootStatus, ['lastErrors']), lastError => {
    issueTimestamps.push(lastError.lastUpdateTime)
  })
  return head(issueTimestamps.sort())
}

export function getSeedPlutonoUrl (ingressDomain, oidcObservabilityUrlsEnabled) {
  if (!ingressDomain) {
    return ''
  }
  // gardenlet exposes the seed Plutono as `g-seed`; the oidc-apps-controller names its host `<deployment>-<namespace>`
  const prefix = oidcObservabilityUrlsEnabled
    ? 'plutono-garden'
    : 'g-seed'
  return `https://${prefix}.${ingressDomain}`
}

export function getSeedVictoriaLogsUrl (ingressDomain, oidcObservabilityUrlsEnabled) {
  // gardenlet does not expose the seed VictoriaLogs, only the oidc-apps-controller does
  if (!ingressDomain || !oidcObservabilityUrlsEnabled) {
    return ''
  }
  return `https://vlsingle-victoria-logs-garden.${ingressDomain}`
}

export function isStatusHibernated (status) {
  return get(status, ['hibernated'], false)
}

export function isReconciliationDeactivated (metadata) {
  const ignore = get(metadata, ['annotations', 'shoot.gardener.cloud/ignore'])
  return isTruthyValue(ignore)
}

export function isTruthyValue (value) {
  return ['1', 't', 'T', 'true', 'TRUE', 'True'].includes(value)
}

export function isStatusProgressing (metadata) {
  return get(metadata, ['labels', 'shoot.gardener.cloud/status']) === 'progressing'
}

export function isSelfTerminationWarning (expirationTimestamp) {
  if (!isValidTerminationDate(expirationTimestamp)) {
    return true
  }
  return new Date(expirationTimestamp) - new Date() < 24 * 60 * 60 * 1000 * 3 // 3 days
}

export function isValidTerminationDate (expirationTimestamp) {
  return !!expirationTimestamp && new Date(expirationTimestamp) > new Date()
}

export function isTypeDelete (lastOperation) {
  return get(lastOperation, ['type']) === 'Delete'
}

export function isServiceAccountUsername (username) {
  return serviceAccountRegex.test(username)
}

export function isForeignServiceAccount (currentNamespace, username) {
  if (username && currentNamespace) {
    const { namespace } = parseServiceAccountUsername(username) || {}
    if (namespace && namespace !== currentNamespace) {
      return true
    }
  }
  return false
}

export function parseServiceAccountUsername (username) {
  if (!username) {
    return undefined
  }
  const [, namespace, name] = serviceAccountRegex.exec(username) || []
  return { namespace, name }
}

export function encodeBase64 (input) {
  return new TextEncoder().encode(input).toBase64()
}

export function encodeBase64Url (input) {
  return new TextEncoder().encode(input).toBase64({
    alphabet: 'base64url',
    omitPadding: true,
  })
}

export function decodeBase64 (input) {
  return new TextDecoder().decode(Uint8Array.fromBase64(input))
}

export function shortRandomString (length) {
  const start = 'abcdefghijklmnopqrstuvwxyz'
  const possible = start + '0123456789'
  let text = start.charAt(Math.floor(Math.random() * start.length))
  for (let i = 0; i < (length - 1); i++) {
    text += possible.charAt(Math.floor(Math.random() * possible.length))
  }
  return text
}

export const shootAddonList = [
  {
    name: 'kubernetesDashboard',
    title: 'Dashboard',
    description: 'The general-purpose web UI for Kubernetes clusters has exhibited vulnerabilities in several high-profile attacks, making its installation not recommended.',
    visible: true,
    enabled: false,
  },
  {
    name: 'nginxIngress',
    title: 'Nginx Ingress',
    description: 'The default ingress controller has a static configuration and a conservative size, which cannot be changed. For production clusters, we recommend installing an alternative ingress controller of your choice, which you can freely configure, program, and scale according to your production needs.',
    visible: true,
    enabled: false,
  },
]

function htmlToDocumentFragment (html) {
  const template = document.createElement('template')
  template.innerHTML = html.trim() // Never return a text node of whitespace as the result
  return template.content
}

function documentFragmentToHtml (documentFragment) {
  const div = document.createElement('div')
  div.appendChild(documentFragment.cloneNode(true))
  return div.innerHTML
}

export function transformHtml (html, transformToExternalLinks = true) {
  if (!html) {
    return undefined
  }

  const documentFragment = htmlToDocumentFragment(html)
  if (!documentFragment) {
    return html
  }

  const linkElements = documentFragment.querySelectorAll('a')
  linkElements.forEach(linkElement => {
    if (transformToExternalLinks) {
      linkElement.classList.add('text-anchor', 'text-decoration-none')
      linkElement.setAttribute('target', '_blank')
      linkElement.setAttribute('rel', 'noopener')
      const linkText = linkElement.innerHTML
      linkElement.innerHTML = `<span class="text-decoration-underline pr-1">${linkText}</span><em class="v-icon mdi mdi-open-in-new text-body-large"></em>`
    }
  })

  return documentFragmentToHtml(documentFragment)
}

export function renderTemplate (template, data) {
  const variables = new Map(Object.entries(data).map(([key, value]) => {
    return [key, String(value ?? '')]
  }))
  const chunks = []
  let cursor = 0

  while (cursor < template.length) {
    const mustacheStart = template.indexOf('{{', cursor)
    const dollarStart = template.indexOf('${', cursor)
    if (mustacheStart === -1 && dollarStart === -1) {
      chunks.push(template.slice(cursor))
      break
    }

    let placeholderStart = mustacheStart
    if (mustacheStart === -1) {
      placeholderStart = dollarStart
    } else if (dollarStart !== -1) {
      placeholderStart = Math.min(mustacheStart, dollarStart)
    }
    chunks.push(template.slice(cursor, placeholderStart))

    const isMustache = placeholderStart === mustacheStart
    const closingDelimiter = isMustache ? '}}' : '}'
    const placeholderEnd = template.indexOf(closingDelimiter, placeholderStart + 2)
    if (placeholderEnd === -1) {
      chunks.push(template.slice(placeholderStart))
      break
    }

    const end = placeholderEnd + closingDelimiter.length
    const key = template.slice(placeholderStart + 2, placeholderEnd)
    const normalizedKey = key.trim()
    const hasMixedClosingDelimiter = !isMustache && template.charAt(end) === '}'
    if (!hasMixedClosingDelimiter && variables.has(normalizedKey)) {
      chunks.push(variables.get(normalizedKey))
    } else {
      chunks.push(template.slice(placeholderStart, end + Number(hasMixedClosingDelimiter)))
    }
    cursor = end + Number(hasMixedClosingDelimiter)
  }

  return chunks.join('')
}
const defaultMaintenanceHours = ['22', '23', '00', '01', '02', '03', '04', '05']
const maintenanceHourRegex = /^(?:[01]\d|2[0-3])$/

export function isValidMaintenanceHours (hours) {
  return Array.isArray(hours) &&
    hours.length > 0 &&
    hours.every(hour => typeof hour === 'string' && maintenanceHourRegex.test(hour))
}

export function randomMaintenanceBegin (hours = defaultMaintenanceHours) {
  // randomize maintenance time window
  const randomHour = sample(isValidMaintenanceHours(hours) ? hours : defaultMaintenanceHours)
  return `${randomHour}:00`
}

export function maintenanceWindowWithBeginAndTimezone (beginTime, beginTimezone, windowSize = 60) {
  const maintenanceTimezone = new TimeWithOffset(beginTimezone)
  if (!maintenanceTimezone.isValid()) {
    return
  }
  const timezoneString = maintenanceTimezone.getTimezoneString({ colon: false })

  if (!beginTime) {
    return undefined
  }
  const beginMoment = moment(beginTime, 'HH:mm')
  if (!beginMoment || !beginMoment.isValid()) {
    return undefined
  }

  const begin = `${beginMoment.format('HHmm')}00${timezoneString}`
  const endMoment = beginMoment.add(windowSize, 'm')
  const end = `${endMoment.format('HHmm')}00${timezoneString}`
  return { begin, end }
}

export function getDurationInMinutes (begin, end) {
  const beginMoment = moment.utc(begin, 'HH:mm')
  let endMoment = moment.utc(end, 'HH:mm')
  if (!beginMoment.isValid() || !endMoment.isValid()) {
    return undefined
  }
  if (endMoment.isBefore(beginMoment)) {
    endMoment = endMoment.add(1, 'day')
  }

  return endMoment.diff(beginMoment, 'minutes')
}

export function defaultCriNameByKubernetesVersion (criNames, kubernetesVersion) {
  const criName = semver.lt(kubernetesVersion, '1.22.0')
    ? 'docker'
    : 'containerd'
  return includes(criNames, criName)
    ? criName
    : head(criNames)
}

export const MEMBER_ROLE_DESCRIPTORS = [
  {
    name: 'owner',
    displayName: 'Owner',
    notEditable: true,
    tooltip: 'You can change the project owner on the administration page',
  },
  {
    name: 'uam',
    displayName: 'UAM',
  },
  {
    name: 'admin',
    displayName: 'Admin',
  },
  {
    name: 'serviceaccountmanager',
    displayName: 'Service Account Manager',
  },
  {
    name: 'viewer',
    displayName: 'Viewer',
  },
]

function includesNameOrAll (list, name) {
  return includes(list, name) || includes(list, '*')
}

export function canI (subjectRules, verb, apiGroup, resouce, resourceName) {
  let { resourceRules } = unref(subjectRules) ?? {}
  if (isEmpty(resourceRules)) {
    return false
  }

  resourceRules = filter(resourceRules, ({ apiGroups }) => includesNameOrAll(apiGroups, apiGroup))
  resourceRules = filter(resourceRules, ({ resources }) => includesNameOrAll(resources, resouce))
  resourceRules = filter(resourceRules, ({ verbs }) => includesNameOrAll(verbs, verb))
  resourceRules = filter(resourceRules, ({ resourceNames }) => isEmpty(resourceNames) || includesNameOrAll(resourceNames, resourceName))

  return !isEmpty(resourceRules)
}

export const TargetEnum = {
  GARDEN: 'garden',
  CONTROL_PLANE: 'cp',
  SHOOT: 'shoot',
}

export function targetText (target) {
  switch (target) {
    case TargetEnum.CONTROL_PLANE:
      return 'Control Plane'
    case TargetEnum.SHOOT:
      return 'Cluster'
    case TargetEnum.GARDEN:
      return 'Garden Cluster'
    default:
      return undefined
  }
}

const allowedSemverDiffs = {
  patch: ['patch'],
  minor: ['patch', 'minor'],
  major: ['patch', 'minor', 'major'],
}

export function machineImageHasUpdate (machineImage, machineImages) {
  return some(machineImages, ({ version, vendorName, isSupported }) => {
    return isSupported &&
      machineImage.vendorName === vendorName &&
      semver.gt(version, machineImage.version)
  })
}

export function machineImageHasUpdateForAutoUpdateStrategy (machineImage, machineImages) {
  let { updateStrategy } = machineImage
  if (!Object.keys(allowedSemverDiffs).includes(updateStrategy)) {
    updateStrategy = 'major'
  }
  return some(machineImages, ({ version, vendorName, isSupported }) => {
    return isSupported &&
      machineImage.vendorName === vendorName &&
      semver.gt(version, machineImage.version) &&
      get(allowedSemverDiffs, [updateStrategy], []).includes(semver.diff(version, machineImage.version))
  })
}

export function machineVendorHasSupportedVersion (machineImage, machineImages) {
  const { vendorName, isSupported } = machineImage
  return some(machineImages, { vendorName, isSupported })
}

export function getVersionExpirationWarning ({
  isExpirationWarning,
  autoPatchEnabled,
  updateAvailable,
  autoUpdatePossible,
}) {
  const autoPatchEnabledAndPossible =
    autoPatchEnabled && autoUpdatePossible

  if (!isExpirationWarning && !autoPatchEnabledAndPossible) {
    return undefined
  }

  const noUpdate = isExpirationWarning && !updateAvailable
  const forcedUpdate = isExpirationWarning && updateAvailable
  const regularUpdate = !isExpirationWarning

  let severity = 'info'
  if (noUpdate) {
    severity = 'error'
  } else if (forcedUpdate) {
    severity = 'warning'
  }

  return {
    severity,
    regularUpdate,
    forcedUpdate,
    noUpdate,
  }
}

export const UNKNOWN_EXPIRED_TIMESTAMP = '1970-01-01T00:00:00Z'

export function sortedRoleDescriptors (roleNames) {
  return filter(MEMBER_ROLE_DESCRIPTORS, role => includes(roleNames, role.name))
}

export function mapTableHeader (headers, valueKey) {
  const obj = {}
  for (const header of headers) {
    const {
      key,
      [valueKey]: value,
    } = header
    set(obj, [key], value)
  }
  return obj
}

export function isHtmlColorCode (value) {
  return colorCodeRegex.test(value)
}

export class Shortcut {
  constructor (shortcut, unverified = true) {
    Object.assign(this, shortcut)
    Object.defineProperty(this, 'id', {
      value: hash(shortcut),
    })
    Object.defineProperty(this, 'unverified', {
      value: unverified,
    })
  }
}

export function omitKeysWithSuffix (obj, suffix) {
  const keys = Object.keys(obj).filter(key => key.endsWith(suffix))
  return omit(obj, keys)
}

export function parseNumberWithMagnitudeSuffix (quantity) {
  // Kubernetes quantity format, see k8s.io/apimachinery/pkg/api/resource/quantity.go
  const [, number, suffix] = /^([+-]?(?:\d+\.?\d*|\.\d+))(.*)$/.exec(String(quantity).trim()) ?? []
  const suffixFactors = {
    '': 1,
    n: 1e-9,
    u: 1e-6,
    m: 1e-3,
    k: 1e3,
    M: 1e6,
    G: 1e9,
    T: 1e12,
    P: 1e15,
    E: 1e18,
    Ki: Math.pow(2, 10),
    Mi: Math.pow(2, 20),
    Gi: Math.pow(2, 30),
    Ti: Math.pow(2, 40),
    Pi: Math.pow(2, 50),
    Ei: Math.pow(2, 60),
  }
  let factor
  if (Object.hasOwn(suffixFactors, suffix)) {
    factor = suffixFactors[suffix] // eslint-disable-line security/detect-object-injection -- value of suffix is validated
  } else if (/^[eE][+-]?\d+$/.test(suffix)) {
    factor = Math.pow(10, Number(suffix.slice(1)))
  } else {
    logger.error(`Failed to parse ${quantity} because it is not a valid Kubernetes quantity: a number optionally with a decimal, followed by an optional binary suffix ('Ki', 'Mi', 'Gi', 'Ti', 'Pi', 'Ei'), decimal suffix ('n', 'u', 'm', 'k', 'M', 'G', 'T', 'P', 'E') or decimal exponent (e.g. 'e3').`)
    return null
  }
  return Number(number) * factor
}

export function normalizeVersion (version) {
  let suffix = ''

  const index = version.search(/[+-]/)
  if (index !== -1) {
    suffix = version.substring(index)
    version = version.substring(0, index)
  }

  const parts = version.split('.')
  if (!parts.every(part => /^\d+$/.test(part))) {
    return
  }
  const [major, minor = '0', patch = '0'] = parts
  return [major, minor, patch].map(Number).join('.') + suffix
}

export function isIpv4Cidr (cidr) {
  // eslint-disable-next-line security/detect-unsafe-regex
  const ipv4CidrRegex = /^([0-9]{1,3}\.){3}[0-9]{1,3}\/[0-9]{1,2}$/
  return !!cidr?.match(ipv4CidrRegex)
}
