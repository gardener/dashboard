<!--
SPDX-FileCopyrightText: Contributors to the Gardener project

SPDX-License-Identifier: Apache-2.0
-->

<template>
  <v-dialog
    v-model="visible"
    max-width="720"
    scrollable
    persistent
    aria-labelledby="announcement-dialog-title"
    @keydown.esc.stop.prevent="requestClose"
  >
    <v-card>
      <g-toolbar size="large">
        <span id="announcement-dialog-title">Dashboard announcement</span>
        <template #append>
          <v-btn
            icon="mdi-close"
            variant="text"
            aria-label="Close announcement dialog"
            :disabled="saving"
            @click="requestClose"
          />
        </template>
      </g-toolbar>
      <v-card-text>
        <v-alert
          v-if="error"
          type="error"
          variant="tonal"
          class="mb-4"
        >
          {{ error }}
          <p v-if="conflict">
            Your draft has been kept. Reload the published announcement before trying again.
          </p>
          <v-btn
            variant="text"
            :disabled="loading || saving"
            @click="requestReload"
          >
            Reload published announcement
          </v-btn>
        </v-alert>
        <v-progress-linear
          v-if="loading"
          indeterminate
          aria-label="Loading announcement"
          class="mb-4"
        />
        <g-announcement-editor
          v-if="draft && visible"
          v-model="draft"
          :disabled="loading || saving"
        />
        <v-alert
          v-if="draft && !draft.message"
          type="info"
          variant="tonal"
          class="mt-4"
        >
          <template v-if="baseline?.message">
            Publishing will remove the current banner for all users.
          </template>
          <template v-else>
            No announcement is currently displayed.
          </template>
        </v-alert>
      </v-card-text>
      <v-divider />
      <v-card-actions class="px-6 flex-wrap">
        <v-btn
          :disabled="loading || saving || !draft?.message"
          @click="draft.message = ''"
        >
          Clear message
        </v-btn>
        <v-spacer />
        <v-btn
          :disabled="saving"
          @click="requestClose"
        >
          Cancel
        </v-btn>
        <v-btn
          color="primary"
          variant="flat"
          data-test="publish-announcement"
          :disabled="!canPublish"
          :loading="saving"
          @click="save"
        >
          Publish changes
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
  <v-dialog
    :model-value="!!confirmation"
    max-width="440"
    persistent
    aria-labelledby="announcement-discard-title"
    @keydown.esc.stop.prevent="confirmation = ''"
  >
    <v-card>
      <v-card-title id="announcement-discard-title">
        Discard unpublished changes?
      </v-card-title>
      <v-card-text>
        <template v-if="confirmation === 'reload'">
          Reloading will replace your draft with the published announcement.
        </template>
        <template v-else>
          Your changes have not been published.
        </template>
      </v-card-text>
      <v-card-actions class="flex-wrap">
        <v-spacer />
        <v-btn @click="confirmation = ''">
          Keep editing
        </v-btn>
        <v-btn
          color="error"
          @click="confirmDiscard"
        >
          <template v-if="confirmation === 'reload'">
            Discard and reload
          </template>
          <template v-else>
            Discard changes
          </template>
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup>
import {
  computed,
  onBeforeUnmount,
  ref,
  watch,
} from 'vue'

import { useConfigStore } from '@/store/config'
import { useAuthzStore } from '@/store/authz'

import GToolbar from '@/components/GToolbar.vue'
import GAnnouncementEditor from '@/components/GAnnouncementEditor.vue'

import { useApi } from '@/composables/useApi'

import { announcementErrors } from '@/utils/announcements'
import { errorDetailsFromError } from '@/utils/error'

const visible = defineModel({ type: Boolean, default: false })
const emit = defineEmits(['published'])
const store = useConfigStore()
const authzStore = useAuthzStore()
const api = useApi()
const draft = ref(null)
const baseline = ref(null)
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const conflict = ref(false)
const confirmation = ref('')
let active = true
let loadRequestId = 0

const dirty = computed(() => {
  return !!draft.value && !!baseline.value &&
    (draft.value.message !== baseline.value.message ||
      draft.value.type !== baseline.value.type ||
      draft.value.identifier !== baseline.value.identifier)
})
const canPublish = computed(() => {
  return active && visible.value && dirty.value && !loading.value && !saving.value && !conflict.value &&
    authzStore.canManageAnnouncement &&
    Object.values(announcementErrors(draft.value)).every(error => !error)
})

onBeforeUnmount(() => {
  active = false
  ++loadRequestId
})

function requestClose () {
  if (saving.value) {
    return
  }
  if (dirty.value) {
    confirmation.value = 'close'
  } else {
    visible.value = false
  }
}

function requestReload () {
  if (loading.value || saving.value) {
    return
  }
  if (dirty.value) {
    confirmation.value = 'reload'
  } else {
    load()
  }
}

function confirmDiscard () {
  const action = confirmation.value
  confirmation.value = ''
  if (action === 'reload') {
    load()
  } else if (action === 'close') {
    visible.value = false
  }
}

async function load () {
  const requestId = ++loadRequestId
  loading.value = true
  draft.value = null
  baseline.value = null
  error.value = ''
  conflict.value = false
  try {
    const { data } = await api.getAnnouncement()
    if (active && visible.value && requestId === loadRequestId) {
      baseline.value = {
        message: data.message,
        type: data.type,
        identifier: data.identifier || '',
        resourceVersion: data.resourceVersion,
      }
      draft.value = { ...baseline.value }
    }
  } catch (err) {
    if (active && visible.value && requestId === loadRequestId) {
      error.value = errorMessage(err)
    }
  } finally {
    if (requestId === loadRequestId) {
      loading.value = false
    }
  }
}

async function save () {
  if (!canPublish.value) {
    return
  }
  saving.value = true
  error.value = ''
  try {
    const result = await store.saveAnnouncement({ ...draft.value })
    if (active) {
      emit('published', !!result.message)
      visible.value = false
    }
  } catch (err) {
    if (active) {
      conflict.value = err.response?.status === 409 || err.statusCode === 409
      error.value = errorMessage(err)
    }
  } finally {
    saving.value = false
  }
}

watch(visible, value => {
  confirmation.value = ''
  if (value) {
    load()
  } else {
    ++loadRequestId
  }
}, { immediate: true })

function errorMessage (err) {
  if (err.response) {
    return errorDetailsFromError(err).detailedMessage
  }
  return err.message
}
</script>
