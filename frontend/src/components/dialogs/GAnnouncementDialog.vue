<!--
SPDX-FileCopyrightText: Contributors to the Gardener project

SPDX-License-Identifier: Apache-2.0
-->

<template>
  <g-dialog
    ref="dialog"
    v-model:error-message="error"
    width="600"
    confirm-button-text="Publish"
    :cancel-button-text="saving ? '' : 'Cancel'"
    :valid="!!draft && !saving && !!draft.resourceVersion"
    @dialog-closed="$emit('close')"
  >
    <template #caption>
      Dashboard announcement
    </template>
    <template #content>
      <v-card-text v-if="draft">
        <p class="text-body-large mb-4 pb-4">
          Configure a message to be displayed as a banner to <strong>all dashboard users</strong>
        </p>
        <v-textarea
          v-model="current.message"
          class="mb-4"
          label="Message"
          hint="Markdown and basic HTML are supported. Leave empty to remove the banner."
          persistent-hint
          :disabled="saving"
        />
        <v-select
          v-model="current.type"
          class="mb-4"
          label="Severity"
          :items="['info', 'warning', 'error', 'success']"
          :disabled="saving"
        />
        <v-text-field
          v-model="current.identifier"
          class="mb-4"
          label="Dismissal identifier (optional)"
          hint="Users who closed this message won't see it again on that browser until the identifier changes. Leave empty to derive it from the message, so a changed message is shown again."
          persistent-hint
          :disabled="saving"
        />
        <v-btn
          variant="outlined"
          class="mt-4"
          :disabled="saving || !current.message"
          :loading="previewLoading"
          @click="updatePreview"
        >
          View Preview
        </v-btn>
        <v-alert
          v-if="previewError"
          type="error"
          icon="mdi-alert-circle"
          variant="tonal"
          class="mt-4"
        >
          {{ previewError }}
        </v-alert>
        <div
          v-else-if="previewHtml"
          class="mt-4"
        >
          <div class="text-body-medium mb-2">
            Preview:
          </div>
          <g-alert-banner
            :message="previewHtml"
            :type="current.type"
            :closable="false"
          />
        </div>
      </v-card-text>
    </template>
  </g-dialog>
</template>

<script setup>
import {
  computed,
  onMounted,
  ref,
  watch,
} from 'vue'

import { useConfigStore } from '@/store/config'

import GDialog from '@/components/dialogs/GDialog.vue'
import GAlertBanner from '@/components/GAlertBanner.vue'

import { useApi } from '@/composables/useApi'

defineEmits(['close'])
const dialog = ref()
const draft = ref()
const saving = ref(false)
const error = ref('')
const previewHtml = ref('')
const previewLoading = ref(false)
const previewError = ref('')
const api = useApi()
const store = useConfigStore()

// the data model is a list, the editor handles the first announcement only for now
const current = computed(() => draft.value?.announcements[0])

watch(() => current.value?.message, () => {
  previewHtml.value = ''
  previewError.value = ''
})

async function updatePreview () {
  const message = current.value.message
  previewLoading.value = true
  previewError.value = ''
  try {
    const response = await api.previewAnnouncement({ message })
    if (current.value.message === message) {
      previewHtml.value = response.data.messageHtml
    }
  } catch (err) {
    if (current.value.message === message) {
      previewError.value = err.response?.data?.message || err.message
    }
  } finally {
    previewLoading.value = false
  }
}

onMounted(async () => {
  dialog.value.confirmWithDialog(async () => {
    saving.value = true
    error.value = ''
    try {
      await store.saveAnnouncement(draft.value)
      return true
    } catch (err) {
      error.value = err.response?.status === 409
        ? 'Announcement changed. Close and reopen the editor to reload it.'
        : err.response?.data?.message || err.message
      return false
    } finally {
      saving.value = false
    }
  })
  try {
    const response = await api.getAnnouncement()
    const announcements = response.data.announcements.map(item => ({
      message: item.message,
      type: item.type,
      identifier: item.identifier,
    }))
    if (!announcements.length) {
      announcements.push({ message: '', type: 'info', identifier: '' })
    }
    draft.value = {
      announcements,
      resourceVersion: response.data.resourceVersion,
    }
    if (!draft.value.resourceVersion) {
      error.value = 'The announcement ConfigMap does not exist. Ask an administrator to create it, then reopen this editor.'
    }
  } catch (err) {
    error.value = err.response?.data?.message || err.message
  }
})
</script>
