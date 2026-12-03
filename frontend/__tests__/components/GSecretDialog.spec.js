//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import { shallowMount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'

import { useCredentialStore } from '@/store/credential'

import GSecretDialog from '@/components/Credentials/GSecretDialog'

import { createSecretContextComposable } from '@/composables/credential/useSecretContext'

const namespace = 'garden-test'
const secret = {
  apiVersion: 'v1',
  kind: 'Secret',
  type: 'Opaque',
  metadata: {
    name: 'test-secret',
    namespace,
    resourceVersion: '42',
  },
}
const binding = {
  apiVersion: 'security.gardener.cloud/v1alpha1',
  kind: 'CredentialsBinding',
  metadata: { name: 'test-binding', namespace },
  credentialsRef: {
    apiVersion: 'v1',
    kind: 'Secret',
    name: secret.metadata.name,
  },
  provider: { type: 'aws' },
}

function mountDialog (props, secrets) {
  const pinia = createTestingPinia({ stubActions: ['updateInfraCredential', 'updateDnsCredential'] })
  const credentialStore = useCredentialStore(pinia)
  credentialStore._setCredentials({ secrets })
  const secretContext = createSecretContextComposable({ authzStore: { namespace } })
  const wrapper = shallowMount(GSecretDialog, {
    props: { modelValue: true, secretValidations: {}, ...props },
    global: {
      plugins: [pinia],
      provide: { 'secret-context': secretContext, logger: {} },
      stubs: { VDialog: true },
    },
  })
  secretContext.secretStringData.value = { field: 'edited' }
  return { wrapper, credentialStore }
}

describe('GSecretDialog', () => {
  it('submits the fetched version when editing an existing DNS Secret', async () => {
    const { wrapper, credentialStore } = mountDialog({
      credential: secret,
      providerType: 'aws-route53',
      vendorType: 'dns',
    }, [secret])

    await wrapper.vm.save()

    expect(credentialStore.updateDnsCredential).toHaveBeenCalledExactlyOnceWith({
      secret: expect.objectContaining({ metadata: expect.objectContaining({ resourceVersion: '42' }) }),
    })
  })

  it('submits the fetched version when editing an existing infrastructure Secret', async () => {
    const { wrapper, credentialStore } = mountDialog({ binding, providerType: 'aws', vendorType: 'infra' }, [secret])

    await wrapper.vm.save()

    expect(credentialStore.updateInfraCredential).toHaveBeenCalledExactlyOnceWith({
      binding,
      secret: expect.objectContaining({ metadata: expect.objectContaining({ resourceVersion: '42' }) }),
    })
  })

  it('submits a versionless Secret for the reference of an orphaned binding', async () => {
    const { wrapper, credentialStore } = mountDialog({ binding, providerType: 'aws', vendorType: 'infra' }, [])

    await wrapper.vm.save()

    expect(credentialStore.updateInfraCredential).toHaveBeenCalledExactlyOnceWith({
      binding,
      secret: {
        apiVersion: 'v1',
        kind: 'Secret',
        type: 'Opaque',
        metadata: { name: secret.metadata.name, namespace },
        data: { field: 'ZWRpdGVk' },
      },
    })
  })
})
