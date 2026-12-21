<!--
SPDX-FileCopyrightText: Contributors to the Gardener project

SPDX-License-Identifier: Apache-2.0
 -->

<template>
  <v-container
    fluid
    class="d-flex flex-column h-100 overflow-hidden min-h-800px"
    @click="resetHighlighted"
  >
    <v-card
      class="ma-3 d-flex flex-column overflow-hidden"
      :style="infraCardStyle"
    >
      <g-toolbar
        prepend-icon="mdi-key"
        :height="toolbarHeight"
      >
        <div class="text-title-large">
          Infrastructure Credentials
        </div>
        <template #append>
          <v-text-field
            v-model="infraCredentialFilter"
            prepend-inner-icon="mdi-magnify"
            color="primary"
            label="Search"
            single-line
            hide-details
            variant="solo"
            clearable
            clear-icon="mdi-close"
            density="compact"
            flat
            class="g-table-search-field mr-3"
            @keyup.esc="infraCredentialFilter = ''"
          />
          <g-create-credential-button
            vendor-type="infra"
            :provider-types="sortedInfraProviderTypeList"
            @select="onAddInfraBinding"
          />
          <g-table-column-selection
            :headers="infraCredentialTableHeaders"
            @set-selected-header="setSelectedInfraHeader"
            @reset="resetInfraTableSettings"
          />
        </template>
      </g-toolbar>

      <v-card-text v-if="!sortedInfraProviderTypeList.length">
        <v-alert
          class="ma-3"
          type="warning"
        >
          No supported cloud profile found.
          There must be at least one cloud profile supported by the dashboard as well as a seed that matches its seed selector.
        </v-alert>
      </v-card-text>
      <v-card-text v-else-if="!infrastructureBindingList.length">
        <div class="text-title-large text-grey-darken-1 my-4">
          Add Infrastructure Credentials to your project
        </div>
        <p class="text-body-large">
          Before you can provision and access a Kubernetes cluster, you need to add infrastructure account credentials. The Gardener needs the credentials to provision and operate the infrastructure for your Kubernetes cluster.
        </p>
      </v-card-text>
      <v-data-table-virtual
        v-else
        ref="infraCredentialTableRef"
        v-model:sort-by="infraCredentialSortBy"
        :headers="visibleInfraCredentialTableHeaders"
        :items="infrastructureCredentialSortedItems"
        :item-key="getBindingItemKey"
        :custom-key-sort="disableCustomKeySort(visibleInfraCredentialTableHeaders)"
        must-sort
        hover
        :custom-filter="customFilter"
        :search="infraCredentialFilter"
        density="compact"
        class="g-table flex-grow-1 min-h-0px"
        fixed-header
      >
        <template #item="{ item, itemRef }">
          <g-binding-row-infra
            :ref="itemRef"
            :item="item"
            :highlighted="isHighlightedBinding(item.binding)"
            :headers="infraCredentialTableHeaders"
            @update-infra-binding="onUpdateInfraBinding"
            @details-infra-binding="onDetailsInfraBinding"
            @delete-infra-binding="onDeleteInfraBinding"
            @migrate-secret-binding="onMigrateSecretBinding"
          />
        </template>
        <template #bottom>
          <g-data-table-footer
            ref="infraFooter"
            :items-length="infrastructureBindingList.length"
            items-label="Infrastructure Credentials"
          />
        </template>
      </v-data-table-virtual>
    </v-card>

    <v-card
      v-if="dnsProviderTypes.length"
      class="ma-3 mt-6 d-flex flex-column overflow-hidden"
      :style="dnsCardStyle"
    >
      <g-toolbar
        prepend-icon="mdi-key"
        :height="toolbarHeight"
      >
        <div class="text-title-large">
          DNS Credentials
        </div>

        <template #append>
          <v-text-field
            v-model="dnsCredentialFilter"
            prepend-inner-icon="mdi-magnify"
            color="primary"
            label="Search"
            single-line
            hide-details
            variant="solo"
            clearable
            clear-icon="mdi-close"
            density="compact"
            flat
            class="g-table-search-field mr-3"
            @keyup.esc="dnsCredentialFilter = ''"
          />
          <g-create-credential-button
            vendor-type="dns"
            :provider-types="dnsProviderTypes"
            @select="onAddDnsCredential"
          />
          <g-table-column-selection
            :headers="dnsCredentialTableHeaders"
            @set-selected-header="setSelectedDnsHeader"
            @reset="resetDnsTableSettings"
          />
        </template>
      </g-toolbar>

      <v-card-text v-if="!dnsCredentialList.length">
        <div class="text-title-large text-grey-darken-1 my-4">
          Add DNS Credentials to your project
        </div>
        <p class="text-body-large">
          Before you can use your DNS Provider account for your cluster, you need to configure the credentials here.
        </p>
      </v-card-text>
      <v-data-table-virtual
        v-else
        ref="dnsCredentialTableRef"
        v-model:sort-by="dnsCredentialSortBy"
        :headers="visibleDnsCredentialTableHeaders"
        :items="dnsCredentialSortedItems"
        :item-key="getCredentialItemKey"
        :custom-key-sort="disableCustomKeySort(visibleDnsCredentialTableHeaders)"
        must-sort
        hover
        :custom-filter="customFilter"
        :search="dnsCredentialFilter"
        density="compact"
        class="g-table flex-grow-1 min-h-0px"
        fixed-header
      >
        <template #item="{ item, itemRef }">
          <g-credential-row-dns
            :ref="itemRef"
            :item="item"
            :highlighted="isHighlightedCredential(item.credential)"
            :headers="dnsCredentialTableHeaders"
            @update-dns-credential="onUpdateDnsCredential"
            @details-dns-credential="onDetailsDnsCredential"
            @delete-dns-credential="onDeleteDnsCredential"
          />
        </template>
        <template #bottom>
          <g-data-table-footer
            :items-length="dnsCredentialList.length"
            items-label="DNS Credentials"
          />
        </template>
      </v-data-table-virtual>
    </v-card>

    <g-credential-dialog-wrapper
      :dialog-state="dialogState"
      @select-kind="onSelectCredentialKind"
      @dialog-closed="onDialogClosed"
    />
  </v-container>
</template>

<script>
import {
  mapActions,
  mapState,
  mapWritableState,
  storeToRefs,
} from 'pinia'
import { useUrlSearchParams } from '@vueuse/core'
import {
  inject,
  toRef,
  unref,
  computed,
  useTemplateRef,
} from 'vue'

import { useCloudProfileStore } from '@/store/cloudProfile'
import { useGardenerExtensionStore } from '@/store/gardenerExtension'
import { useCredentialStore } from '@/store/credential'
import { useConfigStore } from '@/store/config'
import { useAuthzStore } from '@/store/authz'
import { useShootStore } from '@/store/shoot'
import { useLocalStorageStore } from '@/store/localStorage'

import GCredentialDialogWrapper from '@/components/Credentials/GCredentialDialogWrapper'
import GCreateCredentialButton from '@/components/Credentials/GCreateCredentialButton.vue'
import GTableColumnSelection from '@/components/GTableColumnSelection.vue'
import GBindingRowInfra from '@/components/Credentials/GBindingRowInfra.vue'
import GCredentialRowDns from '@/components/Credentials/GCredentialRowDns.vue'
import GToolbar from '@/components/GToolbar'
import GDataTableFooter from '@/components/GDataTableFooter.vue'

import { useCloudProviderBinding } from '@/composables/credential/useCloudProviderBinding'
import { useDnsProviderCredential } from '@/composables/credential/useDnsProviderCredential'
import {
  isSecretBinding,
  isCredentialsBinding,
  credentialProviderType,
  bindingProviderType,
  bindingCredentialKind,
  workloadIdentitySearchValues,
} from '@/composables/credential/helper'
import { useTwoTableLayout } from '@/composables/useTwoTableLayout'

import { mapTableHeader } from '@/utils'

import orderBy from 'lodash/orderBy'
import mapValues from 'lodash/mapValues'
import mapKeys from 'lodash/mapKeys'
import map from 'lodash/map'
import head from 'lodash/head'
import filter from 'lodash/filter'
import get from 'lodash/get'
import findIndex from 'lodash/findIndex'
import toLower from 'lodash/toLower'

export default {
  components: {
    GCredentialDialogWrapper,
    GCreateCredentialButton,
    GTableColumnSelection,
    GBindingRowInfra,
    GCredentialRowDns,
    GToolbar,
    GDataTableFooter,
  },
  inject: ['mergeProps'],
  setup () {
    const hashParams = useUrlSearchParams('hash-params')
    const highlightedCredentialUid = toRef(hashParams, 'credential-uid')
    const highlightedBindingUid = toRef(hashParams, 'binding-uid')

    const credentialStore = useCredentialStore()
    const {
      infrastructureBindingList,
      dnsCredentialList,
    } = storeToRefs(credentialStore)

    const toolbarHeight = 64
    const tableHeaderHeight = 40
    const itemHeight = 58

    const firstItemCount = computed(() => infrastructureBindingList.value.length)
    const { dnsProviderTypes } = storeToRefs(useGardenerExtensionStore())
    const secondItemCount = computed(() => dnsProviderTypes.value.length ? dnsCredentialList.value.length : 0)

    const infraFooter = useTemplateRef('infraFooter')

    // Card margins are intentionally excluded from the offset. Over-estimating
    // table height avoids unused space in the container and in edge cases only
    // makes the larger scrollable table slightly smaller than the smaller static one.
    const staticOffset = computed(() => {
      return toolbarHeight + tableHeaderHeight + (infraFooter.value?.footerHeight ?? 0)
    })

    const {
      firstTableStyle: infraCardStyle,
      secondTableStyle: dnsCardStyle,
    } = useTwoTableLayout({
      container: inject('mainContainer', null),
      firstItemCount,
      secondItemCount,
      itemHeight,
      staticOffset,
    })

    return {
      toolbarHeight,
      highlightedCredentialUid,
      highlightedBindingUid,
      infrastructureBindingList,
      dnsCredentialList,
      itemHeight,
      infraCardStyle,
      dnsCardStyle,
    }
  },
  data () {
    return {
      infraCredentialFilter: '',
      dnsCredentialFilter: '',
      dialogState: undefined,
    }
  },
  computed: {
    ...mapState(useCloudProfileStore, ['sortedInfraProviderTypeList']),
    ...mapState(useGardenerExtensionStore, ['dnsProviderTypes']),
    ...mapState(useAuthzStore, ['namespace']),
    ...mapState(useShootStore, ['shootList']),
    ...mapWritableState(useLocalStorageStore, [
      'infraCredentialSelectedColumns',
      'infraCredentialSortBy',
      'dnsCredentialSelectedColumns',
      'dnsCredentialSortBy',
    ]),
    infraCredentialTableHeaders () {
      const headers = [
        {
          title: 'NAME',
          align: 'start',
          key: 'name',
          sortable: true,
          defaultSelected: true,
        },
        {
          title: 'KIND',
          align: 'start',
          key: 'kind',
          sortable: true,
          defaultSelected: true,
        },
        {
          title: 'INFRASTRUCTURE',
          align: 'start',
          key: 'infrastructure',
          sortable: true,
          defaultSelected: true,
        },
        {
          title: 'DETAILS',
          align: 'start',
          key: 'details',
          sortable: false,
          defaultSelected: true,
        },
        {
          title: 'USED BY',
          align: 'start',
          key: 'credentialUsageCount',
          defaultSelected: true,
        },
        {
          title: 'ACTIONS',
          align: 'end',
          key: 'actions',
          sortable: false,
          defaultSelected: true,
        },
      ]
      return map(headers, header => ({
        ...header,
        class: 'nowrap',
        selected: get(this.infraCredentialSelectedColumns, header.key, header.defaultSelected),
      }))
    },
    visibleInfraCredentialTableHeaders () {
      return filter(this.infraCredentialTableHeaders, ['selected', true])
    },
    infrastructureItems () {
      return map(this.infrastructureBindingList, this.computeItem)
    },
    infrastructureCredentialSortedItems () {
      const secondSortCriteria = 'name'
      return this.sortItems(this.infrastructureItems, this.infraCredentialSortBy, secondSortCriteria)
    },
    dnsCredentialTableHeaders () {
      const headers = [
        {
          title: 'NAME',
          align: 'start',
          key: 'name',
          sortable: true,
          defaultSelected: true,
        },
        {
          title: 'KIND',
          align: 'start',
          key: 'kind',
          sortable: true,
          defaultSelected: true,
        },
        {
          title: 'DNS PROVIDER',
          align: 'start',
          key: 'dnsProvider',
          sortable: true,
          defaultSelected: true,
        },
        {
          title: 'DETAILS',
          align: 'start',
          key: 'details',
          sortable: false,
          defaultSelected: true,
        },
        {
          title: 'USED BY',
          align: 'start',
          key: 'credentialUsageCount',
          defaultSelected: true,
        },
        {
          title: 'ACTIONS',
          align: 'end',
          key: 'actions',
          sortable: false,
          defaultSelected: true,
        },
      ]
      return map(headers, header => ({
        ...header,
        class: 'nowrap',
        selected: get(this.dnsCredentialSelectedColumns, header.key, header.defaultSelected),
      }))
    },
    visibleDnsCredentialTableHeaders () {
      return filter(this.dnsCredentialTableHeaders, ['selected', true])
    },
    dnsItems () {
      return map(this.dnsCredentialList, this.computeItem)
    },
    dnsCredentialSortedItems () {
      const secondSortCriteria = 'name'
      return this.sortItems(this.dnsItems, this.dnsCredentialSortBy, secondSortCriteria)
    },
  },
  watch: {
    namespace () {
      this.onDialogClosed()
      this.reset()
    },
    highlightedCredentialUid: {
      handler (value) {
        setTimeout(() => {
          // Cannot start scrolling before the table is rendered
          this.scrollToItem(value, this.dnsCredentialSortedItems, this.$refs.dnsCredentialTableRef)
        }, 100)
      },
      immediate: true,
    },
    highlightedBindingUid: {
      handler (value) {
        setTimeout(() => {
          // Cannot start scrolling before the table is rendered
          this.scrollToItem(value, this.infrastructureCredentialSortedItems, this.$refs.infraCredentialTableRef)
        }, 100)
      },
      immediate: true,
    },
  },
  methods: {
    ...mapActions(useConfigStore, ['vendorDetails']),
    computeItem (resource) {
      const refResource = toRef(resource)
      let composable
      if (isSecretBinding(resource) || isCredentialsBinding(resource)) {
        composable = useCloudProviderBinding(refResource)
      } else {
        composable = useDnsProviderCredential(refResource)
      }
      const {
        credentialUsageCount,
        isSharedBinding,
        isOrphanedBinding,
        credentialNamespace,
        credential,
        credentialDetails,
        credentialKind,
        providerType,
      } = composable

      return {
        binding: isSecretBinding(resource) || isCredentialsBinding(resource) ? resource : undefined,
        credential: unref(credential),
        credentialUsageCount: unref(credentialUsageCount),
        isSharedBinding: unref(isSharedBinding),
        isOrphanedBinding: unref(isOrphanedBinding),
        credentialNamespace: unref(credentialNamespace),
        credentialDetails: unref(credentialDetails),
        credentialKind: unref(credentialKind),
        providerType: unref(providerType),
      }
    },
    openCredentialDialog ({ operation, vendorType, providerType, credential, binding, credentialKind }) {
      this.dialogState = {
        operation,
        credentialKind: credentialKind ?? credential?.kind ?? bindingCredentialKind(binding),
        vendorType,
        providerType,
        credential,
        binding,
      }
    },
    onAddInfraBinding (providerType, credentialKind) {
      this.openCredentialDialog({ operation: 'create', vendorType: 'infra', providerType, credentialKind })
    },
    onAddDnsCredential (providerType, credentialKind) {
      this.openCredentialDialog({ operation: 'create', vendorType: 'dns', providerType, credentialKind })
    },
    onSelectCredentialKind (credentialKind) {
      this.dialogState = { ...this.dialogState, credentialKind }
    },
    onUpdateInfraBinding (binding) {
      const providerType = bindingProviderType(binding)
      this.openCredentialDialog({ operation: 'edit', vendorType: 'infra', providerType, binding })
    },
    onDetailsInfraBinding (binding) {
      const providerType = bindingProviderType(binding)
      this.openCredentialDialog({ operation: 'details', vendorType: 'infra', providerType, binding })
    },
    onDeleteInfraBinding (binding) {
      const providerType = bindingProviderType(binding)
      this.openCredentialDialog({ operation: 'delete', vendorType: 'infra', providerType, binding })
    },
    onMigrateSecretBinding (binding) {
      const providerType = bindingProviderType(binding)
      this.openCredentialDialog({ operation: 'migrate-secret-binding', vendorType: 'infra', providerType, binding })
    },
    onUpdateDnsCredential (credential) {
      const providerType = credentialProviderType(credential)
      this.openCredentialDialog({ operation: 'edit', vendorType: 'dns', providerType, credential })
    },
    onDetailsDnsCredential (credential) {
      const providerType = credentialProviderType(credential)
      this.openCredentialDialog({ operation: 'details', vendorType: 'dns', providerType, credential })
    },
    onDeleteDnsCredential (credential) {
      const providerType = credentialProviderType(credential)
      this.openCredentialDialog({ operation: 'delete', vendorType: 'dns', providerType, credential })
    },
    setSelectedInfraHeader (header) {
      this.infraCredentialSelectedColumns[header.key] = !header.selected
    },
    reset () {
      this.infraCredentialFilter = ''
      this.dnsCredentialFilter = ''
    },
    resetInfraTableSettings () {
      this.infraCredentialSelectedColumns = mapTableHeader(this.infraCredentialTableHeaders, 'defaultSelected')
      this.infraCredentialSortBy = [{ key: 'name', order: 'asc' }]
    },
    setSelectedDnsHeader (header) {
      this.dnsCredentialSelectedColumns[header.key] = !header.selected
    },
    resetDnsTableSettings () {
      this.dnsCredentialSelectedColumns = mapTableHeader(this.dnsCredentialTableHeaders, 'defaultSelected')
      this.dnsCredentialSortBy = [{ key: 'name', order: 'asc' }]
    },
    onDialogClosed () {
      // This forces re-rendering of credential dialogs when re-opened so we don't need to reset them manually
      this.dialogState = undefined
    },
    sortItems (items, sortByArr, secondSortCriteria) {
      const sortByObj = head(sortByArr)
      if (!sortByObj || !sortByObj.key) {
        return items
      }

      const sortBy = sortByObj.key
      const sortOrder = sortByObj.order

      return orderBy(items, [item => this.getRawVal(item, sortBy), item => this.getRawVal(item, secondSortCriteria)], [sortOrder, 'asc'])
    },
    getRawVal (item, column) {
      const {
        credentialKind,
        credentialUsageCount,
        credential,
        binding,
      } = item

      switch (column) {
        case 'name':
          return (binding ?? credential).metadata.name
        case 'infrastructure':
          return item.providerType
        case 'dnsProvider':
          return item.providerType
        case 'kind':
          return `${(binding ?? credential).kind} (${credentialKind})`
        case 'credentialUsageCount':
          return credentialUsageCount
      }
    },
    disableCustomKeySort (tableHeaders) {
      const sortableTableHeaders = filter(tableHeaders, ['sortable', true])
      const tableKeys = mapKeys(sortableTableHeaders, ({ key }) => key)
      return mapValues(tableKeys, () => () => 0)
    },
    isHighlightedCredential (credential) {
      return this.highlightedCredentialUid && this.highlightedCredentialUid === credential.metadata.uid
    },
    isHighlightedBinding (binding) {
      return this.highlightedBindingUid && this.highlightedBindingUid === binding.metadata.uid
    },
    customFilter (_, query, internalItem) {
      const item = internalItem.raw
      const {
        credentialDetails,
        credential,
        binding,
        providerType,
        credentialKind,
      } = item

      const identityValues = credential?.kind === 'WorkloadIdentity'
        ? workloadIdentitySearchValues(credential, this.vendorDetails({ type: binding ? 'infra' : 'dns', name: providerType }))
        : []
      const detailValues = map(credentialDetails, 'value')
      const values = [
        (binding ?? credential).metadata.name,
        providerType,
        credentialKind,
        binding?.kind,
        ...detailValues,
        ...identityValues,
      ]

      return values.some(value => {
        if (value) {
          return toLower(value).includes(toLower(query))
        }
        return false
      })
    },
    getBindingItemKey (item, fallback) {
      const bindingUid = item?.binding?.metadata?.uid
      return bindingUid ?? fallback
    },
    getCredentialItemKey (item, fallback) {
      const credentialUid = item?.credential?.metadata?.uid
      return credentialUid ?? fallback
    },
    resetHighlighted () {
      this.highlightedCredentialUid = null
      this.highlightedBindingUid = null
    },
    scrollToItem (itemUid, items, tableRef) {
      const itemIndex = findIndex(items, item => {
        const uid = item.binding?.metadata.uid ?? item.credential?.metadata.uid
        return uid === itemUid
      })
      if (itemIndex !== -1) {
        tableRef.scrollToIndex(itemIndex)
      }
    },
  },
}
</script>

<style lang="scss" scoped>
.min-h-800px {
  min-height: 800px;
}
</style>
