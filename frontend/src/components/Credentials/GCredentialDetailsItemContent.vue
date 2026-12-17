<!--
SPDX-FileCopyrightText: Contributors to the Gardener project

SPDX-License-Identifier: Apache-2.0
-->

<template>
  <div :class="{ 'workload-identity-details': isWorkloadIdentity(credential) }">
    <g-list-item-content>
      <template #label>
        <span v-if="detailsTitle">Credential Details (</span>
        <span
          v-for="({ label }, index) in credentialDetails"
          :key="label"
        >
          <span>{{ label }}</span>
          <span v-if="index !== credentialDetails.length - 1"> / </span>
        </span>
        <span v-if="detailsTitle">)</span>
      </template>
      <span
        v-for="({ value, label, hidden, disabledText = hidden }, index) in credentialDetails"
        :key="label"
      >
        <span :class="{'font-weight-light text-disabled' : disabledText }">
          <template v-if="hidden">******</template>
          <template v-else-if="value">{{ value }}</template>
          <template v-else>unknown</template>
        </span>
        <span v-if="index !== credentialDetails.length - 1"> / </span>
      </span>
    </g-list-item-content>
  </div>
</template>

<script>
import { mapActions } from 'pinia'

import { useConfigStore } from '@/store/config'

import {
  credentialDetails,
  isWorkloadIdentity,
} from '@/composables/credential/helper'

export default {

  props: {
    credential: {
      type: Object,
    },
    shared: {
      type: Boolean,
      default: false,
    },
    providerType: {
      type: String,
    },
    vendorType: {
      type: String,
    },
    detailsTitle: {
      type: Boolean,
      default: false,
    },
  },
  computed: {
    credentialDetails () {
      if (this.shared) {
        return [
          {
            label: 'Shared',
            value: 'Details not available for shared credentials',
            disabledText: true,
          },
        ]
      }
      if (this.vendorType && this.providerType) {
        const providerConfig = this.vendorDetails({
          type: this.vendorType,
          name: this.providerType,
        })
        const details = credentialDetails({
          credential: this.credential,
          providerConfig,
        })
        if (details) {
          return details
        }
      }
      return [
        {
          label: this.credential?.kind || 'Unknown',
          value: 'Details not available',
          disabledText: true,
        },
      ]
    },
  },
  methods: {
    isWorkloadIdentity,
    ...mapActions(useConfigStore, ['vendorDetails']),
  },
}
</script>

<style scoped>
.workload-identity-details {
  overflow-wrap: anywhere;
}
</style>
