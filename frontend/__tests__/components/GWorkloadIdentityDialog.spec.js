//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import {
  enableAutoUnmount,
  flushPromises,
  mount,
} from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'

import { useAuthzStore } from '@/store/authz'
import { useConfigStore } from '@/store/config'
import { useCredentialStore } from '@/store/credential'

import GCopyBtn from '@/components/GCopyBtn.vue'
import GMessage from '@/components/GMessage.vue'
import GWorkloadIdentityDetailsDialog from '@/components/Credentials/GWorkloadIdentityDetailsDialog.vue'
import GWorkloadIdentityDialog from '@/components/Credentials/GWorkloadIdentityDialog.vue'

import { safeHtml } from '@/directives/safeHtml'
import { azureWorkloadIdentity } from '@/data/vendors/infra/azure'

const { createVuetifyPlugin } = fixtures.helper

enableAutoUnmount(afterEach)

const Slot = { template: '<div><slot /></div>' }
const Button = {
  props: ['loading', 'disabled'],
  template: '<button :disabled="loading || disabled"><slot /></button>',
}
const TextField = {
  props: ['modelValue', 'label', 'readonly', 'errorMessages'],
  emits: ['update:modelValue', 'blur'],
  template: `
    <input
      :aria-label="label"
      :value="modelValue"
      :readonly="readonly"
      :data-error="errorMessages?.[0]"
      @input="$emit('update:modelValue', $event.target.value)"
      @blur="$emit('blur')"
    />
  `,
}

function azureIdentity () {
  return {
    apiVersion: 'security.gardener.cloud/v1alpha1',
    kind: 'WorkloadIdentity',
    metadata: {
      name: 'identity',
      namespace: 'garden-test',
      uid: 'uid-1',
      resourceVersion: '42',
      labels: { 'dashboard.gardener.cloud/dnsProviderType': 'azure-dns' },
    },
    spec: {
      audiences: ['jwt-audience'],
      targetSystem: {
        type: 'azure',
        providerConfig: {
          ...azureWorkloadIdentity.providerConfigDefaults,
          clientID: '00000000-0000-0000-0000-000000000001',
          tenantID: '00000000-0000-0000-0000-000000000002',
          subscriptionID: '00000000-0000-0000-0000-000000000003',
          extra: { empty: [], nil: null },
        },
      },
    },
    status: { sub: 'exact-subject-with-uid-1' },
  }
}

async function mountDialog (props = {}, component = GWorkloadIdentityDialog) {
  const pinia = createTestingPinia({ stubActions: false })
  useAuthzStore(pinia)._setNamespace('garden-test')
  useConfigStore(pinia).setConfiguration(fixtures.config)
  const store = useCredentialStore(pinia)
  vi.spyOn(store, 'createDnsCredential').mockImplementation(async ({ workloadIdentity }) => ({
    ...workloadIdentity,
    spec: { ...workloadIdentity.spec, audiences: ['api-returned-audience'] },
    status: { sub: 'api-returned-subject' },
  }))
  vi.spyOn(store, 'createInfraCredential').mockImplementation(async ({ workloadIdentity }) => workloadIdentity)
  vi.spyOn(store, 'fetchCredentials')
  vi.spyOn(store, 'updateDnsCredential').mockResolvedValue(undefined)

  const wrapper = mount(component, {
    props: { modelValue: true, vendorType: 'dns', providerType: 'aws-route53', ...props },
    global: {
      plugins: [pinia, createVuetifyPlugin()],
      provide: { logger: { error: vi.fn() } },
      directives: { safeHtml },
      stubs: {
        VDialog: Slot,
        VCard: Slot,
        VCardText: Slot,
        VCardActions: Slot,
        VAlert: Slot,
        VSlideXReverseTransition: Slot,
        VTextField: TextField,
        VBtn: Button,
        VDivider: true,
        VSpacer: true,
        GToolbar: { props: ['title'], template: '<h2>{{ title }}</h2>' },
        GCopyBtn: true,
        GMessage: true,
      },
    },
  })
  await flushPromises()
  return { wrapper, store }
}

function input (wrapper, label) {
  return wrapper.get(`[aria-label="${label}"]`)
}

async function click (wrapper, label) {
  await wrapper.findAll('button').find(button => button.text() === label).trigger('click')
  await flushPromises()
}

describe('GWorkloadIdentityDialog', () => {
  it('creates a DNS identity and shows the copyable subject and audiences returned by the API', async () => {
    const { wrapper, store } = await mountDialog()
    await input(wrapper, 'Workload Identity name').setValue('dns.identity')
    await input(wrapper, 'JWT audience').setValue('jwt-audience')
    await click(wrapper, 'Create Workload Identity')
    expect(store.createDnsCredential).not.toHaveBeenCalled()

    await input(wrapper, 'IAM Role ARN').setValue('arn:aws:iam::123456789012:role/gardener')
    await click(wrapper, 'Create Workload Identity')

    expect(store.createDnsCredential).toHaveBeenCalledExactlyOnceWith({
      workloadIdentity: expect.objectContaining({
        kind: 'WorkloadIdentity',
        metadata: {
          name: 'dns.identity',
          namespace: 'garden-test',
          labels: { 'dashboard.gardener.cloud/dnsProviderType': 'aws-route53' },
        },
        spec: expect.objectContaining({ audiences: ['jwt-audience'] }),
      }),
    })
    expect(wrapper.findAllComponents(GCopyBtn).map(button => button.props('clipboardText')))
      .toEqual([
        'api-returned-subject',
        'api-returned-audience',
        'arn:aws:iam::123456789012:role/gardener',
      ])
    expect(wrapper.get('details pre').text()).toContain('kind: WorkloadIdentityConfig')
    expect(wrapper.text()).toContain('You can view this information again using the Details button')
    expect(wrapper.findAll('.markdown li').map(item => item.text())).toContain('Use an IAM role with the Route 53 permissions in the provider guide.')
  })

  it('shows the provider setup instructions when reopening Details', async () => {
    const { wrapper } = await mountDialog({ providerType: 'azure-dns', credential: azureIdentity() }, GWorkloadIdentityDetailsDialog)

    const helpSection = wrapper.findAll('details').at(-1)
    expect(helpSection.get('summary').text()).toBe('Provider help')
    expect(helpSection.element.open).toBe(false)
    expect(wrapper.findAll('.markdown li').map(item => item.text())).toContain('Grant its service principal the DNS Zone Contributor role at the scope required by the DNS provider.')
    expect(wrapper.findAllComponents(GCopyBtn).map(button => button.props('clipboardText'))).toContain('exact-subject-with-uid-1')
  })

  it('creates a typed CredentialsBinding and omits provider configuration for Local', async () => {
    const { wrapper, store } = await mountDialog({ vendorType: 'infra', providerType: 'local' })
    await input(wrapper, 'Workload Identity name').setValue('local-identity')
    await click(wrapper, 'Create Workload Identity')

    const { workloadIdentity, binding } = store.createInfraCredential.mock.calls[0][0]
    expect(workloadIdentity.spec).toEqual({ audiences: ['provider-local'], targetSystem: { type: 'local' } })
    expect(binding).toMatchObject({
      kind: 'CredentialsBinding',
      metadata: { name: 'local-identity', namespace: 'garden-test' },
      credentialsRef: {
        kind: 'WorkloadIdentity',
        apiVersion: 'security.gardener.cloud/v1alpha1',
        name: 'local-identity',
        namespace: 'garden-test',
      },
    })
  })

  it.each([
    ['invalid..name', 'another-audience'],
    [`${'a'.repeat(63)}.${'a'.repeat(63)}.${'a'.repeat(47)}`, 'another-audience'],
    ['valid-name', ''],
    ['valid-name', ' provider-local '],
  ])('rejects invalid names, blank or duplicate audiences (%s, %s)', async (name, audience) => {
    const { wrapper, store } = await mountDialog({ vendorType: 'infra', providerType: 'local' })
    await input(wrapper, 'Workload Identity name').setValue(name)
    await click(wrapper, 'Add audience')
    await input(wrapper, 'JWT audience 2').setValue(audience)
    await click(wrapper, 'Create Workload Identity')
    expect(store.createInfraCredential).not.toHaveBeenCalled()
  })

  it('accepts a DNS-subdomain name at the Gardener subject limit', async () => {
    const { wrapper, store } = await mountDialog({ vendorType: 'infra', providerType: 'local' })
    const name = `${'a'.repeat(63)}.${'a'.repeat(63)}.${'a'.repeat(46)}`
    await input(wrapper, 'Workload Identity name').setValue(name)
    await click(wrapper, 'Create Workload Identity')

    expect(store.createInfraCredential.mock.lastCall[0].workloadIdentity.metadata.name).toBe(name)
  })

  it('keeps the draft and explains a name conflict on create', async () => {
    const { wrapper, store } = await mountDialog({ vendorType: 'infra', providerType: 'local' })
    store.createInfraCredential.mockRejectedValueOnce({ response: { status: 409 } })
    await input(wrapper, 'Workload Identity name').setValue('taken')
    await click(wrapper, 'Create Workload Identity')

    expect(wrapper.findComponent(GMessage).props('message')).toMatch(/The name 'taken' is already in use/)
    expect(input(wrapper, 'Workload Identity name').element.value).toBe('taken')
    expect(store.fetchCredentials).not.toHaveBeenCalled()
  })

  it.each([
    ['infra', 'gcp'],
    ['dns', 'google-clouddns'],
  ])('requires a valid GCP project ID for %s', async (vendorType, providerType) => {
    const { wrapper, store } = await mountDialog({ vendorType, providerType })
    await input(wrapper, 'Workload Identity name').setValue('gcp-identity')
    await input(wrapper, 'JWT audience').setValue('jwt-audience')
    await input(wrapper, 'Federation Provider Audience').setValue('//iam.googleapis.com/provider')
    await click(wrapper, 'Create Workload Identity')

    expect(store.createInfraCredential).not.toHaveBeenCalled()
    expect(store.createDnsCredential).not.toHaveBeenCalled()
    expect(input(wrapper, 'Project ID').element.dataset.error).toBe('Enter the Google Cloud project ID')

    await input(wrapper, 'Project ID').setValue('Bad-Project')
    await click(wrapper, 'Create Workload Identity')

    expect(store.createInfraCredential).not.toHaveBeenCalled()
    expect(store.createDnsCredential).not.toHaveBeenCalled()
    expect(input(wrapper, 'Project ID').element.dataset.error).toBe('Enter a valid Google Cloud project ID')

    await input(wrapper, 'Project ID').setValue('my-project')
    await click(wrapper, 'Create Workload Identity')

    const createCredential = vendorType === 'infra' ? store.createInfraCredential : store.createDnsCredential
    expect(createCredential).toHaveBeenCalledTimes(1)
    expect(createCredential.mock.lastCall[0].workloadIdentity.spec.targetSystem.providerConfig.projectID).toBe('my-project')
  })

  it('edits the cached identity and preserves the subject, metadata, immutable values, and unknown fields', async () => {
    const credential = azureIdentity()
    const { wrapper, store } = await mountDialog({ providerType: 'azure-dns', credential })
    const clientID = '00000000-0000-0000-0000-000000000004'

    expect(wrapper.get('h2').text()).toContain(credential.metadata.name)
    expect(input(wrapper, 'Tenant ID').attributes('readonly')).toBeDefined()
    await input(wrapper, 'Tenant ID').setValue('00000000-0000-0000-0000-000000000005')
    await input(wrapper, 'Client ID').setValue(clientID)
    await click(wrapper, 'Save changes')

    expect(store.fetchCredentials).not.toHaveBeenCalled()
    const { workloadIdentity } = store.updateDnsCredential.mock.calls[0][0]
    expect(workloadIdentity.metadata).toEqual(credential.metadata)
    expect(workloadIdentity.status).toEqual(credential.status)
    expect(workloadIdentity.spec.targetSystem.providerConfig).toEqual({ ...credential.spec.targetSystem.providerConfig, clientID })
  })

  it('preserves the provider configuration when editing audiences with an unrecognized config version', async () => {
    const credential = azureIdentity()
    const config = credential.spec.targetSystem.providerConfig
    config.apiVersion = 'azure.provider.extensions.gardener.cloud/v2'
    const { wrapper, store } = await mountDialog({ providerType: 'azure-dns', credential })

    expect(wrapper.find('[aria-label="Client ID"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('You can still edit JWT audiences.')
    await input(wrapper, 'JWT audience').setValue('updated-audience')
    await click(wrapper, 'Save changes')

    const { workloadIdentity } = store.updateDnsCredential.mock.lastCall[0]
    expect(workloadIdentity.spec.audiences).toEqual(['updated-audience'])
    expect(workloadIdentity.spec.targetSystem.providerConfig).toEqual(config)
  })

  it.each([404, 409])('shows the regular update error for HTTP %s and keeps the form open', async status => {
    const { wrapper, store } = await mountDialog({ providerType: 'azure-dns', credential: azureIdentity() })
    store.updateDnsCredential.mockRejectedValueOnce({ response: { status } })
    await input(wrapper, 'JWT audience').setValue('draft-audience')
    await click(wrapper, 'Save changes')
    expect(wrapper.findComponent(GMessage).props('message')).toBe('Could not update the Workload Identity.')
    expect(input(wrapper, 'JWT audience').element.value).toBe('draft-audience')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(wrapper.text()).not.toContain('Reload')
    expect(store.fetchCredentials).not.toHaveBeenCalled()
  })
})
