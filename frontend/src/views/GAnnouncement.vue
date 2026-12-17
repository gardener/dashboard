<!--
SPDX-FileCopyrightText: Contributors to the Gardener project

SPDX-License-Identifier: Apache-2.0
-->

<template>
  <g-announcement-dialog
    v-if="authzStore.canManageAnnouncement"
    @close="closeEditor"
  />
  <g-not-found v-else />
</template>

<script setup>
import { useRouter } from 'vue-router'

import { useAuthzStore } from '@/store/authz'

import GNotFound from '@/views/GNotFound.vue'

import GAnnouncementDialog from '@/components/dialogs/GAnnouncementDialog.vue'

const router = useRouter()
const authzStore = useAuthzStore()

function closeEditor () {
  router.push({ name: 'Home' })
}
</script>
