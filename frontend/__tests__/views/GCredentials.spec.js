//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import { ref } from 'vue'
import { shallowMount } from '@vue/test-utils'
import { setActivePinia } from 'pinia'
import { createTestingPinia } from '@pinia/testing'

import { useAuthzStore } from '@/store/authz'
import { useCloudProfileStore } from '@/store/cloudProfile'
import { useConfigStore } from '@/store/config'
import { useGardenerExtensionStore } from '@/store/gardenerExtension'

import GCredentials from '@/views/GCredentials.vue'

import GCreateCredentialButton from '@/components/Credentials/GCreateCredentialButton.vue'
import GCredentialDialogWrapper from '@/components/Credentials/GCredentialDialogWrapper.vue'

import { useApi } from '@/composables/useApi'

const { createVuetifyPlugin } = global.fixtures.helper

const SlotStub = {
  template: '<div><slot /><slot name="append" /></div>',
}

const VMenuStub = {
  template: '<div><slot name="activator" :props="{}" /><slot /></div>',
}

const VBtnStub = {
  emits: ['click'],
  template: '<button @click="$emit(\'click\')"><slot /></button>',
}

const VListItemStub = {
  emits: ['click'],
  template: '<button @click="$emit(\'click\')"><slot name="prepend" /><slot /></button>',
}

describe('views', () => {
  describe('g-credentials', () => {
    let cloudProfileStore
    let canCreateCredentialSpy
    let pinia
    let wrapper

    async function mountComponent ({ infraProviderTypes, dnsProviderTypes }) {
      cloudProfileStore.setCloudProfiles(infraProviderTypes.map(type => ({
        spec: { type },
      })))
      useGardenerExtensionStore().dnsProviderTypes = dnsProviderTypes
      wrapper = shallowMount(GCredentials, {
        global: {
          plugins: [
            createVuetifyPlugin(),
            pinia,
          ],
          directives: {
            tooltip: () => {},
          },
          provide: {
            mainContainer: ref(null),
            mergeProps: () => ({}),
          },
          stubs: {
            GToolbar: SlotStub,
            GCreateCredentialButton: false,
            VBtn: VBtnStub,
            VCard: SlotStub,
            VCardText: SlotStub,
            VContainer: SlotStub,
            VList: SlotStub,
            VListItem: VListItemStub,
            VListItemTitle: SlotStub,
            VListSubheader: SlotStub,
            VMenu: VMenuStub,
          },
        },
      })
    }

    beforeEach(() => {
      pinia = createTestingPinia({ stubActions: false })
      setActivePinia(pinia)
      useConfigStore().setConfiguration(global.fixtures.config)
      cloudProfileStore = useCloudProfileStore()
      canCreateCredentialSpy = vi.spyOn(useAuthzStore(), 'canCreateCredential').mockImplementation(kind => kind === 'Secret')
    })

    afterEach(() => {
      wrapper?.unmount()
    })

    function createButton (vendorType) {
      return wrapper.findAllComponents(GCreateCredentialButton).find(component => {
        return component.props('vendorType') === vendorType
      })
    }

    function dialogState ({ operation, vendorType, providerType, credential, binding, credentialKind = 'Secret' }) {
      return {
        operation,
        credentialKind,
        vendorType,
        providerType,
        credential,
        binding,
      }
    }

    it('directly opens the infrastructure credential dialog for a single provider', async () => {
      await mountComponent({
        infraProviderTypes: ['aws'],
        dnsProviderTypes: ['aws-route53', 'google-clouddns'],
      })

      expect(wrapper.find('[data-test="create-infra-credential-menu"]').exists()).toBe(false)
      await wrapper.find('[data-test="create-infra-credential-button"]').trigger('click')

      expect(wrapper.vm.dialogState).toEqual(dialogState({
        operation: 'create',
        vendorType: 'infra',
        providerType: 'aws',
      }))
    })

    it('directly opens the DNS credential dialog for a single provider', async () => {
      await mountComponent({
        infraProviderTypes: ['aws', 'gcp'],
        dnsProviderTypes: ['aws-route53'],
      })

      expect(wrapper.find('[data-test="create-dns-credential-menu"]').exists()).toBe(false)
      await wrapper.find('[data-test="create-dns-credential-button"]').trigger('click')

      expect(wrapper.vm.dialogState).toEqual(dialogState({
        operation: 'create',
        vendorType: 'dns',
        providerType: 'aws-route53',
      }))
    })

    it('keeps provider menus and routes the selected provider when multiple choices are available', async () => {
      await mountComponent({
        infraProviderTypes: ['aws', 'gcp'],
        dnsProviderTypes: ['aws-route53', 'google-clouddns'],
      })

      expect(wrapper.find('[data-test="create-infra-credential-menu"]').exists()).toBe(true)
      expect(wrapper.find('[data-test="create-dns-credential-menu"]').exists()).toBe(true)

      const providerItems = createButton('infra').findAllComponents(VListItemStub)
      expect(providerItems).toHaveLength(2)

      await providerItems[1].trigger('click')

      expect(wrapper.vm.dialogState).toEqual(dialogState({
        operation: 'create',
        vendorType: 'infra',
        providerType: 'gcp',
      }))
    })

    it('shows each provider once and opens the kind chooser for a provider that supports both', async () => {
      canCreateCredentialSpy.mockReturnValue(true)
      await mountComponent({ infraProviderTypes: ['aws', 'gcp'], dnsProviderTypes: ['aws-route53', 'google-clouddns'] })

      const infraChoices = createButton('infra').findAllComponents(VListItemStub)
      const dnsChoices = createButton('dns').findAllComponents(VListItemStub)
      expect(infraChoices.map(choice => choice.text())).toEqual(['AWS', 'Google Cloud'])
      expect(dnsChoices.map(choice => choice.text())).toEqual(['Amazon Route53', 'Google Cloud DNS'])
      await infraChoices[0].trigger('click')

      expect(wrapper.vm.dialogState).toMatchObject({
        operation: 'create',
        vendorType: 'infra',
        providerType: 'aws',
        credentialKind: undefined,
      })

      wrapper.findComponent(GCredentialDialogWrapper).vm.$emit('select-kind', 'WorkloadIdentity')
      await wrapper.vm.$nextTick()
      expect(wrapper.vm.dialogState).toEqual(dialogState({
        operation: 'create',
        vendorType: 'infra',
        providerType: 'aws',
        credentialKind: 'WorkloadIdentity',
      }))
    })

    it('opens the kind chooser directly when there is one provider with both kinds', async () => {
      canCreateCredentialSpy.mockReturnValue(true)
      await mountComponent({ infraProviderTypes: ['aws'], dnsProviderTypes: [] })

      expect(wrapper.find('[data-test="create-infra-credential-menu"]').exists()).toBe(false)
      await wrapper.find('[data-test="create-infra-credential-button"]').trigger('click')
      expect(wrapper.vm.dialogState).toMatchObject({
        operation: 'create',
        providerType: 'aws',
        credentialKind: undefined,
      })
    })

    it('opens the Secret form for a provider without Workload Identity support', async () => {
      canCreateCredentialSpy.mockReturnValue(true)
      await mountComponent({ infraProviderTypes: ['openstack'], dnsProviderTypes: [] })

      await wrapper.find('[data-test="create-infra-credential-button"]').trigger('click')
      expect(wrapper.vm.dialogState).toEqual(dialogState({
        operation: 'create',
        vendorType: 'infra',
        providerType: 'openstack',
      }))
    })

    it('requires permission to create the infrastructure binding in addition to the credential', async () => {
      canCreateCredentialSpy.mockRestore()
      vi.spyOn(useApi(), 'getSubjectRules').mockResolvedValueOnce({
        data: {
          resourceRules: [{
            apiGroups: ['security.gardener.cloud'],
            resources: ['workloadidentities'],
            verbs: ['create'],
          }],
        },
      })
      await useAuthzStore().fetchRules('garden-test')
      await mountComponent({ infraProviderTypes: ['aws'], dnsProviderTypes: ['aws-route53'] })

      expect(wrapper.find('[data-test="create-infra-credential-button"]').exists()).toBe(false)
      await wrapper.find('[data-test="create-dns-credential-button"]').trigger('click')
      expect(wrapper.vm.dialogState).toEqual(dialogState({
        operation: 'create',
        vendorType: 'dns',
        providerType: 'aws-route53',
        credentialKind: 'WorkloadIdentity',
      }))
    })

    it('derives the kind of an orphaned binding from its typed reference', async () => {
      await mountComponent({ infraProviderTypes: ['aws'], dnsProviderTypes: [] })
      const binding = {
        kind: 'CredentialsBinding',
        metadata: { name: 'orphaned-identity' },
        provider: { type: 'aws' },
        credentialsRef: { kind: 'WorkloadIdentity', name: 'orphaned-identity' },
      }

      wrapper.vm.onDetailsInfraBinding(binding)
      expect(wrapper.vm.dialogState).toEqual(dialogState({
        operation: 'details',
        vendorType: 'infra',
        providerType: 'aws',
        binding,
        credentialKind: 'WorkloadIdentity',
      }))
    })

    it.each([
      ['kind', ['secret', 'wlid']],
      ['credentialUsageCount', ['wlid', 'secret']],
    ])('sorts by %s using the unwrapped item values', async (key, order) => {
      await mountComponent({ infraProviderTypes: ['aws'], dnsProviderTypes: [] })
      const items = [
        { credential: { kind: 'WorkloadIdentity', metadata: { name: 'wlid' } }, credentialKind: 'WorkloadIdentity', credentialUsageCount: 1 },
        { credential: { kind: 'Secret', metadata: { name: 'secret' } }, credentialKind: 'Secret', credentialUsageCount: 2 },
      ]
      expect(wrapper.vm.sortItems(items, [{ key, order: 'asc' }], 'name').map(item => item.credential.metadata.name)).toEqual(order)
    })

    it('preserves create authorization behavior', async () => {
      canCreateCredentialSpy.mockReturnValue(false)

      await mountComponent({
        infraProviderTypes: ['aws'],
        dnsProviderTypes: ['aws-route53'],
      })

      expect(wrapper.find('[data-test="create-infra-credential-button"]').exists()).toBe(false)
      expect(wrapper.find('[data-test="create-dns-credential-button"]').exists()).toBe(false)
    })

    it('routes edit, delete, and migration operations through dialog state and clears it on close', async () => {
      await mountComponent({
        infraProviderTypes: ['aws'],
        dnsProviderTypes: ['aws-route53'],
      })

      const binding = {
        kind: 'SecretBinding',
        metadata: { name: 'infra-secret' },
        provider: { type: 'aws' },
        secretRef: { name: 'infra-secret' },
      }
      const credential = {
        kind: 'Secret',
        metadata: {
          name: 'dns-secret',
          labels: { 'dashboard.gardener.cloud/dnsProviderType': 'aws-route53' },
        },
      }

      wrapper.vm.onUpdateInfraBinding(binding)
      expect(wrapper.vm.dialogState).toEqual(dialogState({
        operation: 'edit',
        vendorType: 'infra',
        providerType: 'aws',
        binding,
      }))

      wrapper.vm.onDeleteDnsCredential(credential)
      expect(wrapper.vm.dialogState).toEqual(dialogState({
        operation: 'delete',
        vendorType: 'dns',
        providerType: 'aws-route53',
        credential,
      }))

      wrapper.vm.onMigrateSecretBinding(binding)
      expect(wrapper.vm.dialogState).toEqual(dialogState({
        operation: 'migrate-secret-binding',
        vendorType: 'infra',
        providerType: 'aws',
        binding,
      }))

      wrapper.findComponent(GCredentialDialogWrapper).vm.$emit('dialog-closed')
      await wrapper.vm.$nextTick()

      expect(wrapper.vm.dialogState).toBeUndefined()
    })
  })
})
