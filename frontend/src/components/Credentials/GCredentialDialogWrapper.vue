<!--
SPDX-FileCopyrightText: Contributors to the Gardener project

SPDX-License-Identifier: Apache-2.0
 -->

<template>
  <g-credential-kind-dialog
    v-if="dialogState?.operation === 'create' && !dialogState.credentialKind"
    v-model="visibleDialogState"
    :provider-type="dialogState.providerType"
    :vendor-type="dialogState.vendorType"
    @select-kind="$emit('select-kind', $event)"
  />
  <component
    :is="resolvedComponent"
    v-else-if="dialogState"
    v-model="visibleDialogState"
    :credential="dialogState.credential"
    :binding="dialogState.binding"
    :provider-type="dialogState.providerType"
    :vendor-type="dialogState.vendorType"
  >
    <template
      v-if="resolvedHelpComponent"
      #help
    >
      <component
        :is="resolvedHelpComponent"
        :provider-type="dialogState.providerType"
      />
    </template>
  </component>
</template>

<script>
import { defineAsyncComponent } from 'vue'

import GCredentialKindDialog from '@/components/Credentials/GCredentialKindDialog.vue'

const OpenstackDialog = defineAsyncComponent(() => import('@/components/Credentials/GSecretDialogOpenstack'))
const GdchDnsDialog = defineAsyncComponent(() => import('@/components/Credentials/GSecretDialogGdchDns'))
const GenericDialog = defineAsyncComponent(() => import('@/components/Credentials/GSecretDialogGeneric'))
const WorkloadIdentityDialog = defineAsyncComponent(() => import('@/components/Credentials/GWorkloadIdentityDialog'))
const WorkloadIdentityDetailsDialog = defineAsyncComponent(() => import('@/components/Credentials/GWorkloadIdentityDetailsDialog'))
const DeleteDialog = defineAsyncComponent(() => import('@/components/Credentials/GCredentialDialogDelete'))
const MigrationDialog = defineAsyncComponent(() => import('@/components/Credentials/GSecretDialogMigration'))
const AlicloudHelp = defineAsyncComponent(() => import('@/components/Credentials/GSecretDialogHelpAlicloud'))
const AwsHelp = defineAsyncComponent(() => import('@/components/Credentials/GSecretDialogHelpAws'))

export default {
  components: { GCredentialKindDialog },
  props: {
    dialogState: { type: Object, required: false },
  },
  emits: ['dialog-closed', 'select-kind'],
  data () {
    return { visibleDialogState: false }
  },
  computed: {
    resolvedComponent () {
      const { operation, credentialKind, providerType } = this.dialogState ?? {}

      if (operation === 'delete') {
        return DeleteDialog
      }
      if (operation === 'migrate-secret-binding') {
        return MigrationDialog
      }

      if (credentialKind === 'WorkloadIdentity') {
        return operation === 'details' ? WorkloadIdentityDetailsDialog : WorkloadIdentityDialog
      }

      switch (providerType) {
        // Custom Dialogs for specific provider types
        case 'openstack': return OpenstackDialog
        case 'openstack-designate': return OpenstackDialog
        case 'gdch-dns': return GdchDnsDialog

        // Generic Dialogs
        default: return GenericDialog
      }
    },
    resolvedHelpComponent () {
      const { operation, credentialKind, providerType } = this.dialogState ?? {}
      if (credentialKind !== 'Secret' || !['create', 'edit'].includes(operation)) {
        return undefined
      }

      switch (providerType) {
        case 'alicloud':
          return AlicloudHelp
        case 'aws':
        case 'aws-route53':
          return AwsHelp
        default:
          return undefined
      }
    },
  },
  watch: {
    dialogState: {
      handler (dialogState) {
        this.visibleDialogState = Boolean(dialogState)
      },
      immediate: true,
    },
    visibleDialogState (visibleDialogState) {
      if (!visibleDialogState) {
        this.$emit('dialog-closed')
      }
    },
  },
}
</script>
