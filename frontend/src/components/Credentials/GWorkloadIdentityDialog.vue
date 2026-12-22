<!--
SPDX-FileCopyrightText: Contributors to the Gardener project

SPDX-License-Identifier: Apache-2.0
-->

<template>
  <g-credential-form-dialog
    v-model="visible"
    :title="title"
    body-class="px-3 pb-2"
    icon="mdi-id-card"
    :close-label="savedIdentity ? 'Done' : 'Cancel'"
    :submit-label="submitLabel"
    @submit="submit"
  >
    <template v-if="savedIdentity">
      <v-alert
        type="info"
        variant="tonal"
        class="mb-4"
      >
        You can view this information again using the <strong>Details</strong> button on the Credentials page.
      </v-alert>
      <g-workload-identity-details
        :workload-identity="savedIdentity"
        :configuration="configuration"
      />
    </template>
    <form
      v-else-if="ready"
      @submit.prevent="submit"
    >
      <template v-if="isCreateMode">
        <v-text-field
          v-model.trim="v$.workloadIdentityName.$model"
          label="Workload Identity name"
          color="primary"
          :error-messages="getErrorMessages(v$.workloadIdentityName)"
          variant="underlined"
          @blur="v$.workloadIdentityName.$touch()"
        />
        <div
          v-if="!isDnsProvider"
          class="text-body-small text-medium-emphasis mb-4"
        >
          A <code>CredentialsBinding</code> referencing this Workload Identity will be created automatically.
        </div>
      </template>
      <div
        class="mb-3"
        role="group"
        aria-label="JWT audiences"
      >
        <div
          v-for="(_, index) in audiences"
          :key="index"
          class="d-flex align-center ga-2"
        >
          <v-text-field
            v-model="audiences[index]"
            :label="audiences.length === 1 ? 'JWT audience' : `JWT audience ${index + 1}`"
            color="primary"
            variant="underlined"
            hide-details
            @blur="v$.audiences.$touch()"
          />
          <v-btn
            v-if="audiences.length > 1"
            :aria-label="`Remove audience ${index + 1}`"
            icon="mdi-close"
            size="small"
            variant="text"
            @click="audiences.splice(index, 1)"
          />
        </div>
        <div
          v-for="message in getErrorMessages(v$.audiences)"
          :key="message"
          class="text-error text-body-small"
        >
          {{ message }}
        </div>
        <v-btn
          class="mt-1 px-0"
          variant="text"
          color="primary"
          size="small"
          slim
          prepend-icon="mdi-plus"
          @click="audiences.push('')"
        >
          Add audience
        </v-btn>
      </div>
      <p
        v-if="!isCreateMode && !formConfiguration"
        class="text-body-small text-medium-emphasis"
      >
        This provider configuration uses an unsupported format for editing. You can still edit JWT audiences.
      </p>
      <g-generic-input-fields
        v-model="fieldValues"
        :fields="fields"
      />
    </form>
    <g-message
      v-model:message="errorMessage"
      v-model:detailed-message="detailedErrorMessage"
      color="error"
      class="mt-3"
    />
    <template
      v-if="helpHtml && !savedIdentity"
      #help
    >
      <div
        v-safe-html="helpHtml"
        class="markdown"
      />
    </template>
    <template
      v-if="!isCreateMode && (usedByClusters || referencedByOtherBindings)"
      #alerts
    >
      <v-alert
        type="warning"
        rounded="0"
      >
        Changes to this Workload Identity can affect {{ usageDescription }} that use it.
      </v-alert>
    </template>
  </g-credential-form-dialog>
</template>

<script setup>
import {
  computed,
  inject,
  ref,
  toRefs,
} from 'vue'
import { useVuelidate } from '@vuelidate/core'
import {
  maxLength,
  required,
} from '@vuelidate/validators'

import { useConfigStore } from '@/store/config'
import { useCredentialStore } from '@/store/credential'

import GCredentialFormDialog from '@/components/Credentials/GCredentialFormDialog.vue'
import GGenericInputFields from '@/components/GGenericInputFields.vue'
import GMessage from '@/components/GMessage.vue'
import GWorkloadIdentityDetails from '@/components/Credentials/GWorkloadIdentityDetails.vue'

import { useCloudProviderBinding } from '@/composables/credential/useCloudProviderBinding'
import { useCredentialsBindingContext } from '@/composables/credential/useCredentialsBindingContext'
import { useDnsProviderCredential } from '@/composables/credential/useDnsProviderCredential'
import { createWorkloadIdentityContextComposable } from '@/composables/credential/useWorkloadIdentityContext'
import { matchesWorkloadIdentityConfiguration } from '@/composables/credential/helper'

import {
  getErrorMessages,
  transformHtml,
} from '@/utils'
import {
  errorDetailsFromError,
  isConflict,
} from '@/utils/error'
import {
  dnsSubdomain,
  messageFromErrors,
  withFieldName,
  withMessage,
} from '@/utils/validators'

const props = defineProps({
  credential: Object,
  binding: Object,
  providerType: { type: String, required: true },
  vendorType: { type: String, required: true },
})

const visible = defineModel({ type: Boolean, required: true })
const logger = inject('logger')
const credentialStore = useCredentialStore()
const configStore = useConfigStore()
const vendor = configStore.vendorDetails({ type: props.vendorType, name: props.providerType })
const configuration = vendor?.workloadIdentity
const isDnsProvider = props.vendorType === 'dns'
const isCreateMode = !props.binding && !props.credential

const { binding, credential } = toRefs(props)
const {
  credential: existingIdentity,
  credentialName,
  credentialUsageCount,
  bindingsWithSameCredential,
} = props.binding ? useCloudProviderBinding(binding) : useDnsProviderCredential(credential)
const ready = isCreateMode ? Boolean(configuration) : Boolean(existingIdentity.value)
const formConfiguration = isCreateMode || matchesWorkloadIdentityConfiguration(existingIdentity.value, configuration)
  ? configuration
  : undefined

const {
  createWorkloadIdentityManifest,
  setWorkloadIdentityManifest,
  workloadIdentityManifest,
  workloadIdentityName,
  workloadIdentityNamespace,
  audiences,
  dnsProviderType,
  getWorkloadIdentityFieldValues,
  setWorkloadIdentityFieldValues,
  validateProviderConfig,
} = createWorkloadIdentityContextComposable()

const {
  createBindingManifest,
  bindingManifest,
  bindingName,
  bindingProviderType,
  bindingRef,
} = useCredentialsBindingContext()

const savedIdentity = ref()
const errorMessage = ref()
const detailedErrorMessage = ref()
const fields = (formConfiguration?.fields ?? []).map(field => {
  if (isCreateMode) {
    return field
  }
  return {
    ...field,
    defaultValue: undefined,
    ...(field.immutableOnEdit ? { inputProps: { ...field.inputProps, readonly: true } } : {}),
  }
})
const fieldValues = computed({
  get: () => getWorkloadIdentityFieldValues(fields),
  set: value => setWorkloadIdentityFieldValues(fields, value),
})
const helpHtml = transformHtml(formConfiguration?.help)
const title = computed(() => {
  if (savedIdentity.value) {
    return 'Workload Identity created'
  }
  return isCreateMode
    ? `Create ${vendor?.displayName ?? props.providerType} Workload Identity`
    : `Edit Workload Identity · ${credentialName.value}`
})
const submitLabel = computed(() => {
  if (!ready || savedIdentity.value) {
    return undefined
  }
  return isCreateMode ? 'Create Workload Identity' : 'Save changes'
})
const usedByClusters = computed(() => credentialUsageCount.value > 0)
const referencedByOtherBindings = computed(() => Boolean(bindingsWithSameCredential?.value.length))
const usageDescription = computed(() => {
  if (usedByClusters.value && referencedByOtherBindings.value) {
    return 'clusters and other bindings'
  }
  return usedByClusters.value ? 'clusters' : 'other bindings'
})

// Gardener limits subjects to 255 characters. The fixed prefix, separators and
// UID leave 185 characters for the namespace and name.
const maxSubjectNamespaceAndNameLength = 185
const rules = computed(() => ({
  ...(isCreateMode
    ? {
        workloadIdentityName: withFieldName('Workload Identity name', {
          required,
          dnsSubdomain,
          maxLength: maxLength(maxSubjectNamespaceAndNameLength - (workloadIdentityNamespace.value?.length ?? 0)),
          available: withMessage('A Workload Identity or CredentialsBinding already uses this name', name => {
            const namespace = workloadIdentityNamespace.value
            return !credentialStore.getWorkloadIdentity({ name, namespace }) &&
              (isDnsProvider || !credentialStore.credentialsBindingList.some(({ metadata }) =>
                metadata.namespace === namespace && metadata.name === name))
          }),
        }),
      }
    : {}),
  audiences: withFieldName('JWT audiences', {
    validAudiences: withMessage('Enter at least one audience and make every audience non-empty and unique', values => {
      const normalized = values.map(value => value?.trim())
      return normalized.length > 0 && normalized.every(Boolean) && new Set(normalized).size === normalized.length
    }),
  }),
}))

const v$ = useVuelidate(rules, { workloadIdentityName, audiences })

if (!ready) {
  errorMessage.value = isCreateMode
    ? 'A guided form is unavailable for this provider.'
    : 'The referenced Workload Identity is unavailable.'
} else if (isCreateMode) {
  createWorkloadIdentityManifest({ workloadIdentityConfig: configuration })
} else {
  setWorkloadIdentityManifest(existingIdentity.value)
}

function showError (message, error) {
  errorMessage.value = message
  const { errorCode, detailedMessage } = errorDetailsFromError(error)
  detailedErrorMessage.value = detailedMessage
  logger.error(message, errorCode, detailedMessage, error)
}

async function submit () {
  try {
    const valid = await v$.value.$validate()
    const validationMessage = valid
      ? validateProviderConfig(formConfiguration).join(', ')
      : messageFromErrors(v$.value.$errors)
    if (!valid || validationMessage) {
      errorMessage.value = 'Resolve the input errors before saving.'
      detailedErrorMessage.value = validationMessage
      return
    }

    if (isDnsProvider && !dnsProviderType.value) {
      dnsProviderType.value = props.providerType
    }
    const workloadIdentity = workloadIdentityManifest.value
    workloadIdentity.spec.audiences = audiences.value.map(value => value.trim())
    if (isCreateMode) {
      if (isDnsProvider) {
        savedIdentity.value = await credentialStore.createDnsCredential({ workloadIdentity })
      } else {
        const { apiVersion, kind, metadata: { namespace, name } } = workloadIdentity
        createBindingManifest()
        bindingName.value = name
        bindingProviderType.value = props.providerType
        bindingRef.value = { apiVersion, kind, namespace, name }
        savedIdentity.value = await credentialStore.createInfraCredential({ workloadIdentity, binding: bindingManifest.value })
      }
    } else {
      if (isDnsProvider) {
        await credentialStore.updateDnsCredential({ workloadIdentity })
      } else {
        await credentialStore.updateInfraCredential({ workloadIdentity, binding: props.binding })
      }
      visible.value = false
    }
  } catch (error) {
    if (isCreateMode && isConflict(error)) {
      showError(`The name '${workloadIdentityName.value}' is already in use. Choose another name.`, error)
    } else {
      showError(isCreateMode ? 'Could not create the Workload Identity.' : 'Could not update the Workload Identity.', error)
    }
  }
}
</script>
