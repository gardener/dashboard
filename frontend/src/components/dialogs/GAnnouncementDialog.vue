<!--
SPDX-FileCopyrightText: Contributors to the Gardener project

SPDX-License-Identifier: Apache-2.0
-->

<template>
  <g-dialog
    ref="dialog"
    width="600"
    confirm-button-text="Publish"
    :valid="!!draft && !saving"
    :error-message="error"
    @dialog-closed="$emit('close')"
  >
    <template #caption>
      Dashboard announcement
    </template>
    <template #content>
      <v-card-text v-if="draft">
        <v-textarea
          v-model="draft.message"
          label="Message"
          hint="Markdown supported. Leave empty to remove the banner."
          persistent-hint
          :disabled="saving"
        />
        <v-select
          v-model="draft.type"
          label="Severity"
          :items="['info', 'warning', 'error', 'success']"
          :disabled="saving"
        />
        <v-text-field
          v-model="draft.identifier"
          label="Dismissal identifier (optional)"
          hint="Remember dismissals for this identifier. Change it to show the banner again."
          persistent-hint
          :disabled="saving"
        />
      </v-card-text>
    </template>
  </g-dialog>
</template>

<script setup>
import {
  onMounted,
  ref,
} from 'vue'

import { useConfigStore } from '@/store/config'

import GDialog from '@/components/dialogs/GDialog.vue'

import { useApi } from '@/composables/useApi'

defineEmits(['close'])
const dialog = ref()
const draft = ref()
const saving = ref(false)
const error = ref('')
const api = useApi()
const store = useConfigStore()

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
    const { data: { message, type, identifier, resourceVersion } } = await api.getAnnouncement()
    draft.value = { message, type, identifier, resourceVersion }
  } catch (err) {
    error.value = err.response?.data?.message || err.message
  }
})
</script>
