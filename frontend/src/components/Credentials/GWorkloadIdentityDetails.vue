<!--
SPDX-FileCopyrightText: Contributors to the Gardener project

SPDX-License-Identifier: Apache-2.0
-->

<template>
  <div>
    <div
      v-for="{ label, value, copy } in details"
      :key="label"
      class="py-2"
    >
      <div class="text-label-medium text-medium-emphasis">
        {{ label }}
      </div>
      <g-auto-hide right>
        <template #activator>
          <code
            v-if="value"
            class="detail-value"
          >{{ value }}</code>
          <span v-else>Not available yet</span>
        </template>
        <g-copy-btn
          v-if="copy && value"
          class="ml-1"
          :clipboard-text="value"
          :tooltip-text="`Copy ${label.toLowerCase()}`"
        />
      </g-auto-hide>
    </div>
    <div
      v-if="providerConfigYaml"
      class="mt-4"
    >
      <p
        v-if="!hasGuidedConfiguration"
        class="text-body-small text-medium-emphasis mb-2"
      >
        This provider configuration uses an unrecognized format.
        View the raw values under <strong>Raw provider configuration</strong>.
      </p>
      <details :open="!hasGuidedConfiguration">
        <summary class="text-label-medium py-2">
          Raw provider configuration
        </summary>
        <pre class="detail-value bg-surface-variant rounded pa-3 mt-2">{{ providerConfigYaml }}</pre>
      </details>
    </div>
    <v-alert
      type="info"
      variant="tonal"
      class="mt-4"
    >
      To use this Workload Identity, configure trust with your provider using your landscape's Gardener issuer
      and the exact subject and audiences shown above. Grant the identity the required provider permissions.
    </v-alert>
    <details
      v-if="helpHtml"
      class="mt-4"
    >
      <summary class="text-label-medium py-2">
        Provider help
      </summary>
      <div
        v-safe-html="helpHtml"
        class="markdown mt-2 pl-4"
      />
    </details>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { dump } from 'js-yaml'

import GAutoHide from '@/components/GAutoHide.vue'
import GCopyBtn from '@/components/GCopyBtn.vue'

import { matchesWorkloadIdentityConfiguration } from '@/composables/credential/helper'

import { transformHtml } from '@/utils'

import get from 'lodash/get'

const props = defineProps({
  workloadIdentity: { type: Object, required: true },
  configuration: Object,
})

const target = computed(() => props.workloadIdentity.spec?.targetSystem)
const hasGuidedConfiguration = computed(() => matchesWorkloadIdentityConfiguration(props.workloadIdentity, props.configuration))
const providerConfigYaml = computed(() => {
  const config = target.value?.providerConfig
  return config != null ? dump(config, { noRefs: true }) : undefined
})
const helpHtml = computed(() => transformHtml(props.configuration?.help))
const details = computed(() => {
  const { metadata, spec, status } = props.workloadIdentity
  const fields = hasGuidedConfiguration.value
    ? props.configuration?.fields ?? []
    : []
  return [
    { label: 'Name', value: metadata.name },
    { label: 'Target system', value: target.value?.type },
    { label: 'Subject', value: status?.sub, copy: true },
    ...((spec?.audiences?.length ? spec.audiences : [undefined]).map((value, index) => ({
      label: spec?.audiences?.length > 1 ? `Audience ${index + 1}` : 'Audience',
      value,
      copy: true,
    }))),
    ...fields.flatMap(field => {
      const value = get(target.value?.providerConfig, field.path ?? [field.key])
      if (value == null || value === '') {
        return []
      }
      return [{
        label: field.label,
        value: typeof value === 'string' ? value : JSON.stringify(value),
        copy: true,
      }]
    }),
  ]
})
</script>

<style scoped>
.detail-value {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
