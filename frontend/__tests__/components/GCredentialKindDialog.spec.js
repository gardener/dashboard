//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import { createPinia } from 'pinia'
import {
  enableAutoUnmount,
  flushPromises,
  mount,
} from '@vue/test-utils'

import { useConfigStore } from '@/store/config'

import GCredentialKindDialog from '@/components/Credentials/GCredentialKindDialog.vue'

import { useApi } from '@/composables/useApi'

import { safeHtml } from '@/directives/safeHtml'

enableAutoUnmount(afterEach)

const { createVuetifyPlugin } = fixtures.helper

function mountChooser () {
  const pinia = createPinia()
  useConfigStore(pinia).setConfiguration(fixtures.config)
  return mount(GCredentialKindDialog, {
    attachTo: document.body,
    props: { modelValue: true, vendorType: 'infra', providerType: 'aws' },
    global: {
      plugins: [pinia, createVuetifyPlugin()],
      directives: { safeHtml },
      stubs: { VDialog: { template: '<div><slot /></div>' } },
    },
  })
}

describe('GCredentialKindDialog', () => {
  it('lists Workload Identity first and continues with it by default', async () => {
    const wrapper = mountChooser()
    const options = wrapper.findAll('input[type="radio"]')

    expect(wrapper.text()).toContain('Create AWS Credential')
    expect(options.map(option => option.element.value)).toEqual(['WorkloadIdentity', 'Secret'])
    expect(options[0].element.checked).toBe(true)

    await wrapper.findAll('button').find(button => button.text() === 'Continue').trigger('click')
    expect(wrapper.emitted('select-kind')).toEqual([['WorkloadIdentity']])
  })

  it('continues with Secret when selected', async () => {
    const wrapper = mountChooser()
    await wrapper.get('input[value="Secret"]').setValue(true)
    await wrapper.findAll('button').find(button => button.text() === 'Continue').trigger('click')

    expect(wrapper.emitted('select-kind')).toEqual([['Secret']])
  })

  it('opens the information popover without changing the selected credential type', async () => {
    const wrapper = mountChooser()
    const infoButton = wrapper.get('button[aria-label="More information about Secret"]')
    await infoButton.trigger('click')
    await flushPromises()

    expect(document.body.textContent).toContain('Gardener stores it in a Kubernetes Secret.')
    expect(wrapper.get('input[value="WorkloadIdentity"]').element.checked).toBe(true)
  })

  it('appends descriptions received from the config API to both default descriptions', async () => {
    const wrapper = mountChooser()
    vi.spyOn(useApi(), 'getConfiguration').mockResolvedValueOnce({
      data: {
        ...fixtures.config,
        credentialTypeDescriptions: {
          workloadIdentity: '<p>Read our <a href="https://example.org/credentials">credential guide</a>.</p>',
          secret: '<p>Follow our credential rotation policy.</p>',
        },
      },
    })
    await useConfigStore().fetchConfig()
    await wrapper.vm.$nextTick()
    const link = wrapper.get('a')
    expect(link.text()).toContain('credential guide')
    expect(link.attributes('target')).toBe('_blank')
    const [workloadIdentityDescription, secretDescription] = wrapper.findAll('.credential-description')
    expect(wrapper.text()).toContain('Authenticate with short-lived tokens through federation.')
    expect(workloadIdentityDescription.text()).toContain('Read our credential guide')
    expect(wrapper.text()).toContain('Store provider credentials and manage their rotation.')
    expect(secretDescription.text()).toContain('Follow our credential rotation policy.')

    link.element.focus()
    await wrapper.vm.$nextTick()
    expect(wrapper.get('a').element).toBe(link.element)
    expect(document.activeElement).toBe(link.element)
  })
})
