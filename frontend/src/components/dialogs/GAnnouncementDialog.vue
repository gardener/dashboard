<!--
SPDX-FileCopyrightText: Contributors to the Gardener project

SPDX-License-Identifier: Apache-2.0
-->

<template>
  <g-dialog
    ref="dialog"
    width="600"
    confirm-button-text="Publish"
    :cancel-button-text="saving ? '' : 'Cancel'"
    :valid="!!draft && !saving && !cannotCreateAnnouncement"
    :error-message="error"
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
          v-model="draft.message"
          class="mb-4"
          label="Message"
          hint="Markdown and basic HTML are supported. Leave empty to remove the banner."
          persistent-hint
          :disabled="saving"
        />
        <v-select
          v-model="draft.type"
          class="mb-4"
          label="Severity"
          :items="['info', 'warning', 'error', 'success']"
          :disabled="saving"
        />
        <v-text-field
          v-model="draft.identifier"
          class="mb-4"
          label="Dismissal identifier (optional)"
          hint="Set an identifier to permanently hide the message on close.
          If this is not set, the message will be shown after a reload."
          persistent-hint
          :disabled="saving"
        />
        <v-btn
          variant="outlined"
          class="mt-4"
          :disabled="saving || !draft.message"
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
            :type="draft.type"
            :closable="false"
          />
        </div>
        <v-alert
          v-if="cannotCreateAnnouncement"
          type="warning"
          icon="mdi-alert"
          color="tonal-warning"
          variant="tonal"
          class="mt-4"
        >
          You do not have permission to create the announcement ConfigMap.
          Ask an administrator to initialize it, then reopen this editor.
        </v-alert>
        <v-alert
          v-else-if="hasLegacyAnnouncement"
          type="warning"
          icon="mdi-alert"
          color="tonal-warning"
          variant="tonal"
          class="mt-4"
        >
          This announcement was loaded from legacy configuration. Click "Publish" to save it as a dashboard announcement.
        </v-alert>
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
import { useAuthzStore } from '@/store/authz'

import GDialog from '@/components/dialogs/GDialog.vue'
import GAlertBanner from '@/components/GAlertBanner.vue'

import { useApi } from '@/composables/useApi'

defineEmits(['close'])
const dialog = ref()
const draft = ref()
const hasLegacyAnnouncement = ref(false)
const saving = ref(false)
const error = ref('')
const previewHtml = ref('')
const previewLoading = ref(false)
const previewError = ref('')
const api = useApi()
const store = useConfigStore()
const authzStore = useAuthzStore()

const cannotCreateAnnouncement = computed(() => {
  return draft.value?.resourceVersion === '' && !authzStore.canCreateConfigMapsInGarden
})

watch(() => draft.value?.message, () => {
  previewHtml.value = ''
  previewError.value = ''
})

async function updatePreview () {
  const message = draft.value.message
  previewLoading.value = true
  previewError.value = ''
  try {
    const response = await api.previewAnnouncement({ message })
    if (draft.value.message === message) {
      previewHtml.value = response.data.messageHtml
    }
  } catch (err) {
    if (draft.value.message === message) {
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
    hasLegacyAnnouncement.value = !response.data.configMapExists && Boolean(response.data.message)
    draft.value = {
      message: response.data.message,
      type: response.data.type,
      identifier: response.data.identifier,
      resourceVersion: response.data.resourceVersion ?? '',
    }
  } catch (err) {
    error.value = err.response?.data?.message || err.message
  }
})
</script>
