<!--
SPDX-FileCopyrightText: Contributors to the Gardener project

SPDX-License-Identifier: Apache-2.0
-->

<template>
  <div class="d-flex justify-end">
    <g-action-button
      v-if="isWorkloadIdentity"
      icon="mdi-information-outline"
      tooltip="Workload Identity details"
      @click="emit('details', credential)"
    />
    <g-action-button
      v-if="canUpdateCredential(credentialKind, credentialName)"
      icon="mdi-pencil"
      :disabled="Boolean(editDisabledReason)"
      :tooltip="editDisabledReason || `Edit ${credentialLabel}`"
      @click="emit('update', credential)"
    />
    <g-action-button
      v-if="canDeleteDnsCredential(credential)"
      icon="mdi-delete"
      :disabled="Boolean(deleteDisabledReason)"
      :tooltip="deleteDisabledReason || `Delete ${credentialLabel}`"
      @click="emit('delete', credential)"
    />
  </div>
</template>

<script setup>
import {
  computed,
  toRef,
} from 'vue'

import { useAuthzStore } from '@/store/authz'

import GActionButton from '@/components/GActionButton.vue'

import { useDnsProviderCredential } from '@/composables/credential/useDnsProviderCredential'
import { credentialKindLabel } from '@/composables/credential/helper'

const props = defineProps({
  credential: Object,
})

const emit = defineEmits(['details', 'update', 'delete'])

const { canDeleteDnsCredential, canUpdateCredential } = useAuthzStore()
const {
  isWorkloadIdentity,
  credentialKind,
  credentialName,
  credentialUsageCount,
  isMarkedForDeletion,
} = useDnsProviderCredential(toRef(props, 'credential'))

const credentialLabel = computed(() => credentialKindLabel(credentialKind.value))
const editDisabledReason = computed(() => {
  if (isMarkedForDeletion.value) {
    return 'Deletion is already in progress'
  }
  return undefined
})
const deleteDisabledReason = computed(() => {
  if (isMarkedForDeletion.value) {
    return 'Deletion is already in progress'
  }
  if (credentialUsageCount.value > 0) {
    return 'Clusters still use this credential'
  }
  return undefined
})
</script>
