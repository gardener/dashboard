<!--
SPDX-FileCopyrightText: Contributors to the Gardener project

SPDX-License-Identifier: Apache-2.0
-->

<template>
  <div class="announcement-banners">
    <g-alert-banner
      v-for="announcement in announcements"
      :key="announcement.id"
      :message="announcement.messageHtml"
      :type="announcement.type || 'info'"
      :identifier="dismissalIdentifier(announcement)"
    />
  </div>
</template>

<script setup>
import GAlertBanner from '@/components/GAlertBanner.vue'

defineProps({
  announcements: { type: Array, default: () => [] },
})

function dismissalIdentifier ({ id, identifier }) {
  if (!identifier) {
    return undefined
  }
  // Preserve existing singleton dismissals; future items have separate keys.
  if (id === 'dashboard') {
    return `announcement.${identifier}`
  }
  return `announcement.${id}.${identifier}`
}
</script>
