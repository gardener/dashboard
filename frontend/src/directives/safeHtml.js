//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import DOMPurify from 'dompurify'

const BASE_CONFIG = {
  ADD_ATTR: ['target', 'rel', 'style'],
  FORBID_TAGS: ['style'],
}

const STYLE_TAGS_CONFIG = {
  ...BASE_CONFIG,
  ADD_TAGS: ['style'],
  FORBID_TAGS: [],
  FORCE_BODY: true,
}

// usage: either with plain HTML string (i.e. v-safe-html="myElement")
// or with an object containing HTML and an optional allowStyleTags flag (i.e. v-safe-html="{ html: myElement, allowStyleTags: true }")
export const safeHtml = (htmlElement, { value }) => {
  const isString = typeof value === 'string'
  const html = isString ? value : value?.html ?? ''
  const config = !isString && value?.allowStyleTags ? STYLE_TAGS_CONFIG : BASE_CONFIG
  const sanitizedHtml = DOMPurify.sanitize(html, config)

  // Keep the existing DOM nodes and focus when only the containing component updates.
  if (htmlElement.innerHTML !== sanitizedHtml) {
    htmlElement.innerHTML = sanitizedHtml
  }
}
