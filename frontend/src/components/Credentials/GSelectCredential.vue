<!--
SPDX-FileCopyrightText: Contributors to the Gardener project

SPDX-License-Identifier: Apache-2.0
-->

<template>
  <div>
    <v-select
      ref="secret"
      v-model="v$.internalValue.$model"
      color="primary"
      item-color="primary"
      :label="label"
      :disabled="disabled"
      :items="allowedCredentials"
      item-value="metadata.uid"
      item-title="metadata.name"
      return-object
      :error-messages="getErrorMessages(v$.internalValue)"
      persistent-hint
      :hint="credentialHint"
      variant="underlined"
      @blur="v$.internalValue.$touch()"
    >
      <template #item="{ item, props }">
        <v-list-item
          v-bind="props"
          :title="undefined"
        >
          <g-credential-name
            v-if="isDnsProvider"
            :credential="item"
          />
          <g-binding-name
            v-else
            :binding="item"
          />
        </v-list-item>
      </template>
      <template #selection="{ item }">
        <g-credential-name
          v-if="isDnsProvider"
          :credential="item"
        />
        <g-binding-name
          v-else
          :binding="item"
        />
      </template>
      <template
        v-if="canAddSecret"
        #append-item
      >
        <v-divider class="mb-2" />
        <v-btn
          text
          class="mx-2 text-primary"
          @click="openSecretDialog"
        >
          <v-icon class="mr-2">
            mdi-plus
          </v-icon>
          Add new Secret
        </v-btn>
      </template>
    </v-select>
    <g-credential-dialog-wrapper
      :dialog-state="credentialDialogState"
      @dialog-closed="onSecretDialogClosed"
    />
  </div>
</template>

<script>
import {
  toRef,
  computed,
} from 'vue'
import { useVuelidate } from '@vuelidate/core'
import { required } from '@vuelidate/validators'

import { useAuthzStore } from '@/store/authz'
import { useProjectStore } from '@/store/project'
import { useCredentialStore } from '@/store/credential'
import { useConfigStore } from '@/store/config'

import GCredentialDialogWrapper from '@/components/Credentials/GCredentialDialogWrapper'
import GCredentialName from '@/components/Credentials/GCredentialName'
import GBindingName from '@/components/Credentials/GBindingName'

import { useProjectCostObject } from '@/composables/useProjectCostObject'
import { useCloudProviderEntityList } from '@/composables/credential/useCloudProviderEntityList'
import { useCloudProviderBinding } from '@/composables/credential/useCloudProviderBinding'
import { useDnsProviderCredential } from '@/composables/credential/useDnsProviderCredential'
import { credentialKindSupported } from '@/composables/credential/helper'

import {
  withParams,
  withMessage,
  withFieldName,
} from '@/utils/validators'
import { getErrorMessages } from '@/utils'

import head from 'lodash/head'
import isEqual from 'lodash/isEqual'
import differenceWith from 'lodash/differenceWith'
import cloneDeep from 'lodash/cloneDeep'

export default {
  components: {
    GCredentialDialogWrapper,
    GCredentialName,
    GBindingName,
  },
  props: {
    modelValue: {
      type: Object,
    },
    disabled: {
      type: Boolean,
      default: false,
    },
    providerType: {
      type: String,
    },
    vendorType: {
      type: String,
      required: true,
      validator: value => ['infra', 'dns'].includes(value),
    },
    registerVuelidateAs: {
      type: String,
    },
    filterFn: {
      type: Function,
    },
    label: {
      type: String,
      default: 'Credential',
    },
  },
  emits: [
    'update:modelValue',
  ],
  setup (props) {
    const projectStore = useProjectStore()
    const authzStore = useAuthzStore()
    const configStore = useConfigStore()
    const canAddSecret = computed(() => {
      const vendor = configStore.vendorDetails({ type: props.vendorType, name: props.providerType })
      return credentialKindSupported(vendor, 'Secret') && authzStore.canCreateCredential('Secret', props.vendorType)
    })
    const projectItem = toRef(projectStore, 'project')
    const {
      costObjectsSettingEnabled,
      costObjectErrorMessage,
      costObject,
    } = useProjectCostObject(projectItem)
    const credentialStore = useCredentialStore()

    const v$ = useVuelidate({
      $registerAs: props.registerVuelidateAs,
    })

    const providerType = toRef(props, 'providerType')
    const vendorType = toRef(props, 'vendorType')
    const credential = toRef(props, 'modelValue')

    const cloudProviderEntityList = useCloudProviderEntityList(providerType, { credentialStore, vendorType })

    const isDnsProvider = computed(() => vendorType.value === 'dns')
    let composable
    if (isDnsProvider.value) {
      composable = useDnsProviderCredential(credential)
    } else {
      composable = useCloudProviderBinding(credential)
    }
    const {
      isSharedBinding,
      selfTerminationDays,
    } = composable

    return {
      costObjectsSettingEnabled,
      costObjectErrorMessage,
      costObject,
      cloudProviderEntityList,
      canAddSecret,
      isSharedBinding,
      selfTerminationDays,
      isDnsProvider,
      v$,
    }
  },
  data () {
    return {
      secretItemsBeforeAdd: undefined,
      credentialDialogState: undefined,
    }
  },
  validations () {
    const requiresCostObjectIfEnabled = (enabled = false) => withParams(
      { type: 'requiresCostObjectIfEnabled', enabled },
      function requiresCostObjectIfEnabled () {
        return enabled
          ? !!this.costObject || this.isSharedBinding
          : true
      },
    )

    return {
      internalValue: withFieldName('Credential', {
        required,
        requiresCostObjectIfEnabled: withMessage(
          'A Cost Object is required. Go to the ADMINISTRATION page to edit the project and set the Cost Object.',
          requiresCostObjectIfEnabled(this.costObjectsSettingEnabled),
        ),
      }),
    }
  },
  computed: {
    internalValue: {
      get () {
        return this.modelValue
      },
      set (value) {
        this.$emit('update:modelValue', value)
      },
    },
    allowedCredentials () {
      if (!this.filterFn) {
        return this.cloudProviderEntityList
      }
      return this.cloudProviderEntityList.filter(this.filterFn)
    },
    credentialHint () {
      if (this.selfTerminationDays) {
        return `The selected credential has an associated quota that will cause the cluster to self terminate after ${this.selfTerminationDays} days`
      }
      return undefined
    },
  },
  mounted () {
    this.v$.internalValue.$touch()
  },
  methods: {
    openSecretDialog () {
      this.credentialDialogState = {
        operation: 'create',
        credentialKind: 'Secret',
        vendorType: this.vendorType,
        providerType: this.providerType,
        credential: undefined,
        binding: undefined,
      }
      this.secretItemsBeforeAdd = cloneDeep(this.allowedCredentials)
    },
    onSecretDialogClosed () {
      this.credentialDialogState = undefined
      const value = head(differenceWith(this.allowedCredentials, this.secretItemsBeforeAdd, isEqual))
      if (value) {
        this.internalValue = value
      }
    },
    getErrorMessages,
  },
}
</script>
