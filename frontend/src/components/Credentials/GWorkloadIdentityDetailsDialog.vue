<!--
SPDX-FileCopyrightText: Contributors to the Gardener project

SPDX-License-Identifier: Apache-2.0
-->

<template>
  <g-credential-form-dialog
    v-model="visible"
    icon="mdi-id-card"
    :title="`Workload Identity details · ${credentialName}`"
    close-label="Close"
  >
    <g-workload-identity-details
      v-if="identity && !isSharedBinding"
      :workload-identity="identity"
      :configuration="providerConfig?.workloadIdentity"
    />
    <v-alert
      v-else
      type="info"
      variant="tonal"
    >
      <template v-if="isSharedBinding">
        This binding references a shared Workload Identity in {{ credentialNamespace }}. Open the owning project to view its subject and provider configuration.
      </template>
      <template v-else>
        The referenced Workload Identity is unavailable. It may have been deleted.
      </template>
    </v-alert>
  </g-credential-form-dialog>
</template>

<script setup>
import { toRefs } from 'vue'

import GCredentialFormDialog from '@/components/Credentials/GCredentialFormDialog.vue'
import GWorkloadIdentityDetails from '@/components/Credentials/GWorkloadIdentityDetails.vue'

import { useCloudProviderBinding } from '@/composables/credential/useCloudProviderBinding'
import { useDnsProviderCredential } from '@/composables/credential/useDnsProviderCredential'

const props = defineProps({
  credential: Object,
  binding: Object,
  providerType: String,
  vendorType: String,
})

const visible = defineModel({ type: Boolean, required: true })

const { binding, credential: dnsCredential } = toRefs(props)
const {
  credential: identity,
  credentialName,
  credentialNamespace,
  isSharedBinding,
  providerConfig,
} = binding.value ? useCloudProviderBinding(binding) : useDnsProviderCredential(dnsCredential)
</script>
