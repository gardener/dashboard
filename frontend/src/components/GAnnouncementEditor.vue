<!--
SPDX-FileCopyrightText: Contributors to the Gardener project

SPDX-License-Identifier: Apache-2.0
-->

<template>
  <v-textarea
    v-model="draft.message"
    label="Message"
    rows="5"
    hint="Markdown links are supported. An empty message removes the banner when you publish."
    persistent-hint
    :error-messages="errors.message"
    :disabled="disabled"
  />
  <v-select
    v-model="draft.type"
    label="Severity"
    :items="severities"
    :error-messages="errors.type"
    :disabled="disabled"
    class="mt-4"
  />
  <v-radio-group
    v-model="dismissalBehavior"
    label="Dismissal behavior"
    :disabled="disabled"
    :error-messages="dismissalError"
    :hint="dismissalHint"
    persistent-hint
    class="mt-4"
    data-test="announcement-dismissal-behavior"
  >
    <v-radio
      value="remember"
      label="Keep dismissed announcements hidden"
    />
    <v-radio
      value="visit"
      label="Show it again on each visit"
    />
  </v-radio-group>
  <v-btn
    variant="outlined"
    class="mt-4"
    data-test="preview-announcement"
    :disabled="disabled || !draft.message || !!errors.message || previewLoading"
    @click="updatePreview"
  >
    View Preview
  </v-btn>
  <div
    v-if="previewHtml || previewLoading || previewError"
    class="mt-4"
  >
    <div class="text-body-medium mb-2">
      Preview — not published
    </div>
    <v-progress-linear
      v-if="previewLoading"
      indeterminate
      aria-label="Rendering announcement preview"
    />
    <v-alert
      v-if="previewError"
      type="error"
      variant="tonal"
    >
      {{ previewError }}
    </v-alert>
    <v-alert
      v-else-if="previewHtml"
      :type="draft.type"
    >
      <div
        v-safe-html="previewHtml"
        class="announcement-preview"
      />
    </v-alert>
  </div>
</template>

<script setup>
import {
  computed,
  onBeforeUnmount,
  ref,
  watch,
} from 'vue'

import { useApi } from '@/composables/useApi'

import { transformHtml } from '@/utils'
import { announcementErrors } from '@/utils/announcements'
import { errorDetailsFromError } from '@/utils/error'

const draft = defineModel({ type: Object, required: true })
const props = defineProps({ disabled: { type: Boolean, default: false } })
const api = useApi()
const severities = [
  { title: 'Info', value: 'info' },
  { title: 'Warning', value: 'warning' },
  { title: 'Error', value: 'error' },
  { title: 'Success', value: 'success' },
]
const errors = computed(() => announcementErrors(draft.value))
const dismissalError = computed(() => {
  if (errors.value.identifier) {
    return 'Choose a dismissal option to reset invalid dismissal settings.'
  }
  return ''
})
const previewHtml = ref('')
const previewLoading = ref(false)
const previewError = ref('')
let rememberedIdentifier = draft.value.identifier
let previewRequestId = 0

const dismissalBehavior = computed({
  get () {
    if (draft.value.identifier) {
      return 'remember'
    }
    return 'visit'
  },
  set (value) {
    if (props.disabled || !['remember', 'visit'].includes(value)) {
      return
    }
    if (value === 'remember') {
      rememberedIdentifier ||= crypto.randomUUID()
      draft.value.identifier = rememberedIdentifier
    } else {
      draft.value.identifier = ''
    }
  },
})

const dismissalHint = computed(() => {
  switch (dismissalBehavior.value) {
    case 'remember':
      return 'Dismissed announcements stay hidden on future visits, even if you edit the message.'
    default:
      return 'Closing hides the announcement temporarily. It can reappear after a reload or when the message changes.'
  }
})

function clearPreview () {
  ++previewRequestId
  previewHtml.value = ''
  previewError.value = ''
  previewLoading.value = false
}

watch(() => draft.value.message, clearPreview, { flush: 'sync' })
onBeforeUnmount(clearPreview)

async function updatePreview () {
  if (props.disabled || !draft.value.message || errors.value.message) {
    return
  }
  const requestId = ++previewRequestId
  previewLoading.value = true
  previewError.value = ''
  try {
    const { data } = await api.previewAnnouncement({ message: draft.value.message })
    if (requestId === previewRequestId) {
      previewHtml.value = transformHtml(data.messageHtml)
    }
  } catch (err) {
    if (requestId === previewRequestId) {
      if (err.response) {
        previewError.value = errorDetailsFromError(err).detailedMessage
      } else {
        previewError.value = err.message
      }
    }
  } finally {
    if (requestId === previewRequestId) {
      previewLoading.value = false
    }
  }
}

defineExpose({ previewHtml, updatePreview, dismissalBehavior })
</script>

<style scoped>
.announcement-preview {
  overflow-wrap: anywhere;
}
</style>
