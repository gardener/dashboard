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
        v-for="{ kind, summary, help, description } in choices"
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
          <div class="d-flex align-center ga-1">
            <span>{{ summary }}</span>
            <v-menu
              location="bottom"
              :max-width="360"
            >
              <template #activator="{ props: activatorProps }">
                <v-btn
                  v-bind="activatorProps"
                  :aria-label="`More information about ${credentialKindLabel(kind)}`"
                  icon="mdi-information-outline"
                  variant="text"
                  density="compact"
                  size="x-small"
                  color="action-button"
                />
              </template>
              <v-card>
                <v-card-text>{{ help }}</v-card-text>
              </v-card>
            </v-menu>
          </div>
          <div
            v-if="description"
            v-safe-html="description"
            class="credential-description mt-1"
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
    summary: 'Authenticate with short-lived tokens through federation.',
    help: 'This reduces the need to store and rotate long-lived provider keys. After creating the identity, configure provider trust and grant the required permissions using the subject and audiences shown in the Dashboard.',
    description: transformHtml(configStore.credentialTypeDescriptions.workloadIdentity),
  },
  {
    kind: 'Secret',
    summary: 'Store provider credentials and manage their rotation.',
    help: 'Use an existing provider credential, such as an access key or service account key. Gardener stores it in a Kubernetes Secret. You manage the lifetime and rotation of the provider credentials.',
    description: transformHtml(configStore.credentialTypeDescriptions.secret),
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
