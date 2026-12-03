//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import { helpers } from '@vuelidate/validators'

import get from 'lodash/get'
import set from 'lodash/set'
import includes from 'lodash/includes'

const { withParams, regex, withMessage } = helpers

const alphaNumUnderscorePattern = /^\w+$/
const lowerCaseAlphaNumHyphenPattern = /^[-a-z0-9]*$/
const consecutiveHyphenPattern = /.?-{2,}.?/
const startEndHyphenPattern = /^-.*.|.*-$/
const numberOrPercentagePattern = /^[\d]+[%]?$/
const guidPattern = /^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$/
const rfc1123LabelNamePattern = /^(?!.*-$)(?!-)[a-z0-9-]{1,63}$/
const subdomainSegmentPattern = /^(?!-)[a-z0-9-]*[a-z0-9]$/
const gardenNamePattern = /^(?!.*[-_]$)(?![-_])[a-zA-Z0-9-_]+$/
export const timezonePattern = /^([+-])(\d{2}):(\d{2})$/

const base64 = withMessage('Must be a valid base64 string', value => {
  if (typeof value !== 'string') {
    return false
  }
  try {
    Uint8Array.fromBase64(value, { lastChunkHandling: 'strict' })
    return true
  } catch {
    return false
  }
})
const alphaNumUnderscore = withMessage('Must contain only alphanumeric characters and underscore', regex(alphaNumUnderscorePattern))
const lowerCaseAlphaNumHyphen = withMessage('Must contain only lowercase alphanumeric characters or hyphen', regex(lowerCaseAlphaNumHyphenPattern))
const noConsecutiveHyphen = withMessage('Must not contain consecutive hyphens', value => {
  return !consecutiveHyphenPattern.test(value)
})
const noStartEndHyphen = withMessage('Must not start or end with a hyphen', value => {
  return !startEndHyphenPattern.test(value)
})
const numberOrPercentage = withMessage('Must be a number or percentage', value => {
  return numberOrPercentagePattern.test(value)
})
const guid = withMessage('Must be a valid GUID', regex(guidPattern))

const isRfc1123LabelName = value => {
  return rfc1123LabelNamePattern.test(value)
}
const isDnsSubdomainName = value => {
  if (typeof value !== 'string' || value.length > 253) {
    return false
  }
  return value.split('.').every(segment => subdomainSegmentPattern.test(segment))
}
const dnsSubdomain = withMessage('Must be a valid DNS subdomain name', value => !value || isDnsSubdomainName(value))
const isGardenName = value => {
  return gardenNamePattern.test(value)
}
const isTimezone = withMessage('TimeZone must have format [+|-]HH:mm', value => {
  return timezonePattern.test(value)
})

const unique = key => withMessage(`Value of property '${key}' must be unique`, withParams(
  { type: 'unique', key },
  function unique (value) {
    const keys = this[
      typeof key === 'function'
        ? key.call(this, value)
        : key
    ]
    return !includes(keys, value)
  },
))

const includesIfAvailable = (key, reference) => withMessage(`Value of property '${key}' must be selected`,
  withParams(
    { type: 'includesIfAvailable', key },
    function includesIfAvailable (selectedKeys) {
      const availableKeys = get(this, [reference])
      return includes(availableKeys, key) ? includes(selectedKeys, key) : true
    },
  ))

const withFieldMetadata = (metadata, validators) => {
  const resolvedMetadata = Object.fromEntries(
    Object.entries(metadata).map(([key, value]) => [
      key,
      typeof value === 'function' ? value() : value,
    ]),
  )
  for (const [key, validator] of Object.entries(validators)) {
    set(validators, [key], withParams(resolvedMetadata, validator))
  }
  return validators
}

const withFieldName = (fieldName, validators) => withFieldMetadata({ fieldName }, validators)

const messageFromErrors = (errors, { includeFieldContext = true } = {}) => {
  const errorMessages = []
  if (errors) {
    errors.forEach(error => {
      const fieldName = error.$params.fieldName || error.$propertyPath
      const fieldContext = includeFieldContext
        ? error.$params.fieldContext
        : undefined
      errorMessages.push({
        fieldName: fieldContext ? `[${fieldContext}] ${fieldName}` : fieldName,
        message: error.$message,
      })
    })
  }

  return errorMessages.map(msg => `${msg.fieldName}: ${msg.message}`).join(', ')
}

export {
  withParams,
  withMessage,
  withFieldMetadata,
  withFieldName,
  messageFromErrors,
  regex,
  unique,
  alphaNumUnderscore,
  base64,
  lowerCaseAlphaNumHyphen,
  noConsecutiveHyphen,
  noStartEndHyphen,
  includesIfAvailable,
  numberOrPercentage,
  isTimezone,
  guid,
  isRfc1123LabelName,
  isDnsSubdomainName,
  dnsSubdomain,
  isGardenName,
}
