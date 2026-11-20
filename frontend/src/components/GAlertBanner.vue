<!--
SPDX-FileCopyrightText: Contributors to the Gardener project

SPDX-License-Identifier: Apache-2.0
-->

<template>
  <v-alert
    v-model="alertVisible"
    class="alertBanner"
    :type="type"
    :color="color"
    :rounded="0"
    variant="flat"
    closable
  >
    <slot name="message">
      <div
        v-safe-html="messageHtml"
        class="alert-banner-message"
      />
    </slot>
  </v-alert>
</template>

<script setup>
import {
  computed,
  useSlots,
  toRef,
  toRefs,
  ref,
  watch,
} from 'vue'

import { useLocalStorageStore } from '@/store/localStorage'

import { transformHtml } from '@/utils'

const slots = useSlots()

// props
const props = defineProps({
  message: { // alternatively, use message slot
    type: String,
  },
  type: {
    type: String,
    default: 'error',
  },
  identifier: { // pass identifier to permanently hide the message on close
    type: String,
  },
  color: {
    type: String,
  },
  transition: {
    type: String,
  },
})

const { type, color } = toRefs(props)
const localStorageStore = useLocalStorageStore()
const hiddenMessages = toRef(localStorageStore, 'hiddenMessages')
const dismissed = ref(false)

watch(() => [props.message, props.type, props.identifier], () => {
  dismissed.value = false
})

// computed
const hasMessage = computed(() => {
  return !!(slots.message || props.message)
})
const permanentlyHidden = computed({
  get () {
    if (props.identifier) {
      return hiddenMessages.value[props.identifier] === true
    }
    return false
  },
  set (value) {
    if (props.identifier) {
      hiddenMessages.value[props.identifier] = value
    }
  },
})
const alertVisible = computed({
  get () {
    return hasMessage.value && !dismissed.value && !permanentlyHidden.value
  },
  set (value) {
    dismissed.value = !value
    if (!value) {
      permanentlyHidden.value = true
    }
  },
})
const messageHtml = computed(() => transformHtml(props.message))
</script>
