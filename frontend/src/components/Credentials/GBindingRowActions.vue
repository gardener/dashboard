<!--
SPDX-FileCopyrightText: Contributors to the Gardener project

SPDX-License-Identifier: Apache-2.0
-->

<template>
  <div class="d-flex justify-end">
    <g-action-button
      v-if="hasWorkloadIdentity"
      icon="mdi-information-outline"
      tooltip="Workload Identity details"
      @click="emit('details', binding)"
    />
    <g-action-button
      v-if="isSecretBinding && credentialUsageCount > 0 && canMigrateSecretBinding(resourceName)"
      icon="mdi-key-change"
      tooltip="Migrate SecretBinding"
      :disabled="isSharedBinding || isMarkedForDeletion"
      @click="emit('migrate-secret-binding', binding)"
    >
      <template #tooltip>
        <p class="font-weight-bold">
          SecretBindings are deprecated and unsupported in Kubernetes 1.34 or later
        </p>
        <p>
          Click to review the migration steps and create a CredentialsBinding to replace this deprecated SecretBinding
        </p>
      </template>
    </g-action-button>
    <g-action-button
      v-if="canUpdateCredential(credentialKind, credentialName, { orphaned: isOrphanedBinding })"
      icon="mdi-pencil"
      :disabled="Boolean(editDisabledReason)"
      :tooltip="editDisabledReason || `Edit ${credentialLabel}`"
      @click="emit('update', binding)"
    />
    <g-action-button
      v-if="canDeleteCredentialBinding(resourceKind, resourceName)"
      icon="mdi-delete"
      :disabled="Boolean(deleteDisabledReason)"
      :tooltip="deleteDisabledReason || (deleteBindingOnly ? 'Delete binding only' : `Delete ${credentialLabel} and binding`)"
      @click="emit('delete', binding)"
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

import { useCloudProviderBinding } from '@/composables/credential/useCloudProviderBinding'
import { credentialKindLabel } from '@/composables/credential/helper'

const props = defineProps({
  binding: Object,
})

const emit = defineEmits(['details', 'update', 'delete', 'migrate-secret-binding'])

const { canDeleteCredentialBinding, canMigrateSecretBinding, canUpdateCredential } = useAuthzStore()
const {
  bindingsWithSameCredential,
  credentialKind,
  credentialName,
  credentialUsageCount,
  hasWorkloadIdentity,
  isMarkedForDeletion,
  isOrphanedBinding,
  isSecretBinding,
  isSharedBinding,
  resourceKind,
  resourceName,
} = useCloudProviderBinding(toRef(props, 'binding'))
const deleteBindingOnly = computed(() => isOrphanedBinding.value || bindingsWithSameCredential.value.length > 0)

const credentialLabel = computed(() => credentialKindLabel(credentialKind.value))

const editDisabledReason = computed(() => {
  if (isSharedBinding.value) {
    return 'Shared credentials are read-only'
  }
  if (isMarkedForDeletion.value) {
    return 'Deletion is already in progress'
  }
  if (hasWorkloadIdentity.value && isOrphanedBinding.value) {
    return 'The Workload Identity is unavailable'
  }
  return undefined
})

const deleteDisabledReason = computed(() => {
  if (isSharedBinding.value) {
    return 'Shared credentials are read-only'
  }
  if (isMarkedForDeletion.value) {
    return 'The binding is already marked for deletion'
  }
  if (credentialUsageCount.value > 0) {
    return 'Clusters still use this binding'
  }
  return undefined
})
</script>
