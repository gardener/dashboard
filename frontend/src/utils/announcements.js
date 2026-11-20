// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0

export function announcementErrors ({ message, type, identifier }) {
  const errors = { message: '', type: '', identifier: '' }
  if (typeof message !== 'string') {
    errors.message = 'Enter a valid message.'
  }
  if (!['info', 'warning', 'error', 'success'].includes(type)) {
    errors.type = 'Choose a severity.'
  }
  if (typeof identifier !== 'string' || identifier.length > 256) {
    errors.identifier = 'Use at most 256 characters.'
  }
  return errors
}
