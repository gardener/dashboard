<!--
SPDX-FileCopyrightText: Contributors to the Gardener project

SPDX-License-Identifier: Apache-2.0
-->

<template>
  <v-dialog
    v-model="visible"
    :max-width="maxWidth"
    scrollable
    persistent
  >
    <v-card>
      <g-toolbar
        :prepend-icon="icon"
        :title="title"
      >
        <template #append>
          <v-btn
            v-if="$slots.help"
            aria-label="Provider help"
            variant="text"
            size="small"
            icon="mdi-help"
            :class="helpVisible ? 'toolbar-title text-toolbar' : 'toolbar text-toolbar-title'"
            @click="helpVisible = !helpVisible"
          />
        </template>
      </g-toolbar>
      <v-card-text>
        <div
          class="d-flex flex-column flex-md-row"
          :class="bodyClass"
        >
          <div
            ref="formContent"
            class="flex-grow-1 min-w-0"
          >
            <slot />
          </div>
          <v-slide-x-reverse-transition>
            <div
              v-if="helpVisible && $slots.help"
              class="ml-md-6 help-container"
              :style="helpContainerStyles()"
            >
              <g-scroll-container class="help-content">
                <slot name="help" />
              </g-scroll-container>
            </div>
          </v-slide-x-reverse-transition>
        </div>
      </v-card-text>
      <slot name="alerts" />
      <v-divider />
      <v-card-actions>
        <v-spacer />
        <v-btn
          variant="text"
          @click="visible = false"
        >
          {{ closeLabel }}
        </v-btn>
        <v-btn
          v-if="submitLabel"
          variant="text"
          color="primary"
          @click="$emit('submit')"
        >
          {{ submitLabel }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup>
import {
  ref,
  useTemplateRef,
} from 'vue'

import GScrollContainer from '@/components/GScrollContainer'
import GToolbar from '@/components/GToolbar.vue'

defineProps({
  title: String,
  maxWidth: {
    type: Number,
    default: 850,
  },
  bodyClass: {
    type: String,
    default: 'pa-3',
  },
  icon: {
    type: String,
    default: 'mdi-account-plus',
  },
  submitLabel: String,
  closeLabel: {
    type: String,
    default: 'Cancel',
  },
})

defineEmits(['submit'])

const visible = defineModel({ type: Boolean, required: true })
const helpVisible = ref(false)
const formContent = useTemplateRef('formContent')

function helpContainerStyles () {
  return { maxHeight: `${formContent.value?.getBoundingClientRect().height ?? 0}px` }
}
</script>

<style lang="scss" scoped>
.help-container {
  position: relative;
  overflow: hidden;

  @media (min-width: 960px) {
    max-width: 50%;
  }
}

.help-content {
  height: 100%;
  padding-right: 15px;
  box-sizing: content-box;
}
</style>
