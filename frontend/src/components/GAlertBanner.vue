<!--
SPDX-FileCopyrightText: Contributors to the Gardener project

SPDX-License-Identifier: Apache-2.0
-->

<template>
  <!-- To avoid confusion we override the warning and error icons here
  because the default error icon looks like a "close" button -->
  <v-alert
    v-model="alertVisible"
    class="alertBanner"
    :type="type"
    :icon="icon"
    :color="color"
    :rounded="0"
    variant="flat"
    :closable="props.closable"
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
  closable: {
    type: Boolean,
    default: true,
  },
})

const { type, color } = toRefs(props)
const localStorageStore = useLocalStorageStore()
const hiddenMessages = toRef(localStorageStore, 'hiddenMessages')
const dismissed = ref(false)

watch(() => [props.message, props.type, props.identifier], () => {
  dismissed.value = false
})

const hasMessage = computed(() => {
  return !!(slots.message || props.message)
})
const icon = computed(() => {
  switch (type.value) {
    case 'warning':
      return 'mdi-alert'
    case 'error':
      return 'mdi-alert-circle'
    default:
      return undefined
  }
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

<style lang="scss" scoped>
.alertBanner {
  grid-template-areas: "prepend content append close";
  align-items: start;

  :deep(.v-alert__content) {
    align-self: start;
  }
}

.alert-banner-message {
  > :deep(:first-child) {
    margin-top: 0;
  }

  > :deep(:last-child) {
    margin-bottom: 0;
  }

  :deep(a) {
    color: inherit !important;
    text-decoration: underline !important;
  }

  :deep(a:hover),
  :deep(a:hover .text-decoration-underline) {
    text-decoration-thickness: 3px !important;
  }
}
</style>
