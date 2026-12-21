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
import GBindingRowActions from '@/components/Credentials/GBindingRowActions.vue'

import { useApi } from '@/composables/useApi'

import { awsWorkloadIdentity } from '@/data/vendors/infra/aws'

enableAutoUnmount(afterEach)

describe('GBindingRowActions', () => {
  async function mountBinding ({
    orphaned = false,
    shared = false,
    resourceRules = [{ apiGroups: ['*'], resources: ['*'], verbs: ['*'] }],
  } = {}) {
    const pinia = createTestingPinia({ stubActions: false })
    setActivePinia(pinia)
    useConfigStore().setConfiguration(fixtures.config)
    vi.spyOn(useApi(), 'getSubjectRules').mockResolvedValueOnce({ data: { resourceRules } })
    await useAuthzStore().fetchRules('garden-test')

    const binding = {
      apiVersion: 'security.gardener.cloud/v1alpha1',
      kind: 'CredentialsBinding',
      metadata: { namespace: 'garden-test', name: 'aws', uid: 'binding-uid' },
      provider: { type: 'aws' },
      credentialsRef: {
        apiVersion: 'security.gardener.cloud/v1alpha1',
        kind: 'WorkloadIdentity',
        namespace: shared ? 'garden-other' : 'garden-test',
        name: 'aws',
      },
    }
    const identity = {
      kind: 'WorkloadIdentity',
      metadata: { namespace: 'garden-test', name: 'aws', uid: 'identity-uid' },
      spec: {
        targetSystem: { type: 'aws', providerConfig: awsWorkloadIdentity.providerConfigDefaults },
      },
    }
    useCredentialStore()._setCredentials({
      credentialsBindings: [binding],
      workloadIdentities: orphaned ? [] : [identity],
    })

    const wrapper = shallowMount(GBindingRowActions, {
      props: { binding },
      global: { plugins: [pinia] },
    })
    return Object.fromEntries(wrapper.findAllComponents(GActionButton).map(action => [action.props('icon'), action]))
  }

  it('allows editing and deleting a supported Workload Identity', async () => {
    const actions = await mountBinding()
    expect(actions['mdi-information-outline'].props('tooltip')).toBe('Workload Identity details')
    expect(actions['mdi-pencil'].props('disabled')).toBe(false)
    expect(actions['mdi-delete'].props('disabled')).toBe(false)
  })

  it('allows deleting an orphaned binding without permission to delete the identity', async () => {
    const actions = await mountBinding({
      orphaned: true,
      resourceRules: [{
        apiGroups: ['security.gardener.cloud'],
        resources: ['credentialsbindings'],
        verbs: ['get', 'delete'],
      }],
    })
    expect(actions['mdi-information-outline']).toBeDefined()
    expect(actions['mdi-pencil']).toBeUndefined()
    expect(actions['mdi-delete'].props('disabled')).toBe(false)
  })

  it('keeps shared bindings inspectable and read-only', async () => {
    const actions = await mountBinding({ shared: true })
    expect(actions['mdi-information-outline']).toBeDefined()
    expect(actions['mdi-pencil'].props('disabled')).toBe(true)
    expect(actions['mdi-delete'].props('disabled')).toBe(true)
  })

  it('uses update permission for editing and binding permission for deletion', async () => {
    const actions = await mountBinding({
      resourceRules: [{
        apiGroups: ['security.gardener.cloud'],
        resources: ['workloadidentities'],
        verbs: ['get', 'patch', 'delete'],
      }],
    })
    expect(actions['mdi-pencil']).toBeUndefined()
    expect(actions['mdi-delete']).toBeUndefined()
  })
})
