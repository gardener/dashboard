<!--
SPDX-FileCopyrightText: Contributors to the Gardener project

SPDX-License-Identifier: Apache-2.0
-->

<template>
  <g-credential-form-dialog
    v-model="visible"
    :title="`Create ${providerName} credential`"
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
        :description="description"
        color="primary"
        class="my-1"
      >
        <template #label>
          <span class="text-title-medium">
            {{ credentialKindLabel(kind) }}
          </span>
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

const props = defineProps({
  providerType: { type: String, required: true },
  vendorType: { type: String, required: true },
})

defineEmits(['select-kind'])

const visible = defineModel({ type: Boolean, required: true })
const selectedKind = ref('WorkloadIdentity')
const { vendorDisplayName } = useConfigStore()
const providerName = computed(() => vendorDisplayName({ type: props.vendorType, name: props.providerType }))

const choices = [
  {
    kind: 'WorkloadIdentity',
    description: 'Configure trust with your provider so Gardener can authenticate with short-lived tokens through federation.',
  },
  {
    kind: 'Secret',
    description: 'Store an access key or another existing provider credential in a Kubernetes Secret. You manage credential rotation.',
  },
]
</script>
