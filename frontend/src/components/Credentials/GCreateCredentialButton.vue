<!--
SPDX-FileCopyrightText: Contributors to the Gardener project

SPDX-License-Identifier: Apache-2.0
 -->

<template>
  <v-btn
    v-if="choices.length === 1"
    v-tooltip:top="label"
    :aria-label="label"
    :data-test="buttonDataTest"
    icon="mdi-plus"
    @click="select(choices[0])"
  />
  <v-menu
    v-else-if="choices.length"
    v-model="menu"
    :data-test="menuDataTest"
    location="left"
    absolute
  >
    <template #activator="{ props: menuProps }">
      <v-btn
        v-tooltip:top="label"
        v-bind="menuProps"
        :aria-label="label"
        :data-test="buttonDataTest"
        icon="mdi-plus"
      />
    </template>
    <v-list density="compact">
      <v-list-subheader>
        {{ label }}
      </v-list-subheader>
      <v-list-item
        v-for="choice in choices"
        :key="choice.providerType"
        @click="select(choice)"
      >
        <template #prepend>
          <g-vendor-icon
            :name="choice.providerType"
            :vendor-type="vendorType"
            :size="24"
          />
        </template>
        <v-list-item-title>
          {{ vendorDisplayName({ type: vendorType, name: choice.providerType }) }}
        </v-list-item-title>
      </v-list-item>
    </v-list>
  </v-menu>
</template>

<script setup>
import {
  computed,
  ref,
} from 'vue'

import { useAuthzStore } from '@/store/authz'
import { useConfigStore } from '@/store/config'

import GVendorIcon from '@/components/GVendorIcon'

import { credentialKindSupported } from '@/composables/credential/helper'

const props = defineProps({
  vendorType: {
    type: String,
    required: true,
    validator: value => ['infra', 'dns'].includes(value),
  },
  providerTypes: {
    type: Array,
    default: () => [],
  },
})

const emit = defineEmits(['select'])

const menu = ref(false)
const { vendorDisplayName, vendorDetails } = useConfigStore()
const { canCreateCredential } = useAuthzStore()

const isInfra = computed(() => props.vendorType === 'infra')
const label = computed(() => isInfra.value ? 'Create Infrastructure Credential' : 'Create DNS Credential')
const buttonDataTest = computed(() => `create-${isInfra.value ? 'infra' : 'dns'}-credential-button`)
const menuDataTest = computed(() => `create-${isInfra.value ? 'infra' : 'dns'}-credential-menu`)
const choices = computed(() => {
  const allowedKinds = ['WorkloadIdentity', 'Secret'].filter(kind => canCreateCredential(kind, props.vendorType))
  return props.providerTypes.map(providerType => {
    const vendor = vendorDetails({ type: props.vendorType, name: providerType })
    const kinds = allowedKinds.filter(kind => credentialKindSupported(vendor, kind))
    return { providerType, kinds }
  }).filter(({ kinds }) => kinds.length)
})

function select ({ providerType, kinds }) {
  emit('select', providerType, kinds.length === 1 ? kinds[0] : undefined)
}
</script>
