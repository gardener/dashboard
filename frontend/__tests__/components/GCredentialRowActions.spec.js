//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import { setActivePinia } from 'pinia'
import { createTestingPinia } from '@pinia/testing'
import {
  enableAutoUnmount,
  shallowMount,
} from '@vue/test-utils'

import { useAuthzStore } from '@/store/authz'
import { useConfigStore } from '@/store/config'
import { useCredentialStore } from '@/store/credential'

import GActionButton from '@/components/GActionButton.vue'
import GCredentialRowActions from '@/components/Credentials/GCredentialRowActions.vue'

import { useApi } from '@/composables/useApi'

import { awsWorkloadIdentity } from '@/data/vendors/infra/aws'

enableAutoUnmount(afterEach)

describe('GCredentialRowActions', () => {
  it.each([
    { refKind: 'Secret', canGet: true },
    { refKind: 'WorkloadIdentity', canGet: true },
    { refKind: 'WorkloadIdentity', canGet: false },
  ])('shows the DNS credential actions with a $refKind binding and get permission $canGet', async ({ refKind, canGet }) => {
    const pinia = createTestingPinia({ stubActions: false })
    setActivePinia(pinia)
    useConfigStore().setConfiguration(fixtures.config)
    vi.spyOn(useApi(), 'getSubjectRules').mockResolvedValueOnce({
      data: {
        resourceRules: [
          { apiGroups: [''], resources: ['secrets'], verbs: ['list'] },
          { apiGroups: ['security.gardener.cloud'], resources: ['workloadidentities'], verbs: ['list'] },
          {
            apiGroups: ['security.gardener.cloud'],
            resources: ['workloadidentities'],
            verbs: canGet ? ['get', 'update', 'delete'] : ['update', 'delete'],
            resourceNames: ['identity'],
          },
        ],
      },
    })
    const authzStore = useAuthzStore()
    await authzStore.fetchRules('garden-test')
    expect(authzStore.canGetCloudProviderCredentials).toBe(true)
    useCredentialStore()._setCredentials({
      credentialsBindings: [{
        kind: 'CredentialsBinding',
        metadata: { name: 'binding', namespace: 'garden-test' },
        credentialsRef: { kind: refKind, name: 'identity' },
      }],
    })

    const credential = {
      apiVersion: 'security.gardener.cloud/v1alpha1',
      kind: 'WorkloadIdentity',
      metadata: {
        name: 'identity',
        namespace: 'garden-test',
        labels: { 'dashboard.gardener.cloud/dnsProviderType': 'aws-route53' },
      },
      spec: {
        targetSystem: { type: 'aws', providerConfig: awsWorkloadIdentity.providerConfigDefaults },
      },
    }
    const wrapper = shallowMount(GCredentialRowActions, {
      props: { credential },
      global: { plugins: [pinia] },
    })

    const actions = Object.fromEntries(wrapper.findAllComponents(GActionButton).map(action => [action.props('icon'), action]))
    expect(actions['mdi-information-outline']).toBeDefined()
    expect(Boolean(actions['mdi-pencil'])).toBe(canGet)
    expect(actions['mdi-delete'].props('disabled')).toBe(false)
  })
})
