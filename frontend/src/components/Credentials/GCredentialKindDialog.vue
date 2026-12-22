<!--
SPDX-FileCopyrightText: Contributors to the Gardener project

SPDX-License-Identifier: Apache-2.0
-->

<template>
  <g-credential-form-dialog
    v-model="visible"
    :title="`Create ${providerName} Credential`"
    :max-width="560"
    body-class="py-1"
    icon="mdi-key"
    submit-label="Continue"
    @submit="$emit('select-kind', selectedKind)"
  >
    <v-radio-group
      v-model="selectedKind"
      aria-label="Credential type"
      density="comfortable"
      hide-details
    >
      <v-radio
        v-for="{ kind, description } in choices"
        :key="kind"
        :value="kind"
        color="primary"
        class="my-1"
      >
        <template #label>
          <span class="text-title-medium">
            {{ credentialKindLabel(kind) }}
          </span>
        </template>
        <template #description>
          <div
            v-safe-html="description"
            class="credential-description"
          />
        </template>
      </v-radio>
    </v-radio-group>
  </g-credential-form-dialog>
</template>

<script setup>
import {
  computed,
  ref,
} from 'vue'

import { useConfigStore } from '@/store/config'

import GCredentialFormDialog from '@/components/Credentials/GCredentialFormDialog.vue'

import { credentialKindLabel } from '@/composables/credential/helper'

import { transformHtml } from '@/utils'

const props = defineProps({
  providerType: { type: String, required: true },
  vendorType: { type: String, required: true },
})

defineEmits(['select-kind'])

const visible = defineModel({ type: Boolean, required: true })
const selectedKind = ref('WorkloadIdentity')
const configStore = useConfigStore()
const { vendorDisplayName } = configStore
const providerName = computed(() => vendorDisplayName({ type: props.vendorType, name: props.providerType }))

const choices = computed(() => [
  {
    kind: 'WorkloadIdentity',
    description: transformHtml(`
      <p>Gardener authenticates to your cloud provider with <strong>short-lived tokens</strong> through federation.
      This reduces the need to store and rotate long-lived provider keys.</p>
      <p>After creating the identity, configure provider trust and grant the required permissions using the subject and audiences shown in the Dashboard.</p>
      ${configStore.credentialTypeDescriptions.workloadIdentity ?? ''}
    `),
  },
  {
    kind: 'Secret',
    description: transformHtml(`
      <p>Use an existing provider credential, such as an access key or service account key.
      Gardener stores it in a Kubernetes Secret.</p>
      <p>You manage the lifetime and rotation of the provider credentials.</p>
      ${configStore.credentialTypeDescriptions.secret ?? ''}
    `),
  },
])
</script>

<style lang="scss" scoped>
.credential-description {
  :deep(> * + *) {
    margin-top: 0.5em;
  }
  :deep(ul),
  :deep(ol) {
    padding-inline-start: 1.25em;
  }
}
</style>
