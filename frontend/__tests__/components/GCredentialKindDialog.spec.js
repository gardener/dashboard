//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import { createPinia } from 'pinia'
import {
  enableAutoUnmount,
  mount,
} from '@vue/test-utils'

import { useConfigStore } from '@/store/config'

import GCredentialKindDialog from '@/components/Credentials/GCredentialKindDialog.vue'

enableAutoUnmount(afterEach)

const { createVuetifyPlugin } = fixtures.helper

function mountChooser () {
  const pinia = createPinia()
  useConfigStore(pinia).setConfiguration(fixtures.config)
  return mount(GCredentialKindDialog, {
    props: { modelValue: true, vendorType: 'infra', providerType: 'aws' },
    global: {
      plugins: [pinia, createVuetifyPlugin()],
      stubs: { VDialog: { template: '<div><slot /></div>' } },
    },
  })
}

describe('GCredentialKindDialog', () => {
  it('lists Workload Identity first and continues with it by default', async () => {
    const wrapper = mountChooser()
    const options = wrapper.findAll('input[type="radio"]')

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
})
