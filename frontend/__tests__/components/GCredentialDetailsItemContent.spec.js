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

import GCredentialDetailsItemContent from '@/components/Credentials/GCredentialDetailsItemContent.vue'
import GListItemContent from '@/components/GListItemContent.vue'

enableAutoUnmount(afterEach)

describe('GCredentialDetailsItemContent', () => {
  it('wraps Workload Identity details without passing a class to the fragment', () => {
    const pinia = createPinia()
    useConfigStore(pinia).setConfiguration(fixtures.config)
    const warnHandler = vi.fn()
    const roleARN = 'arn:aws:iam::123456789012:role/workload-identity'
    const wrapper = mount(GCredentialDetailsItemContent, {
      props: {
        credential: {
          kind: 'WorkloadIdentity',
          spec: { targetSystem: { providerConfig: { roleARN } } },
        },
        vendorType: 'dns',
        providerType: 'aws-route53',
      },
      attrs: { class: 'py-1' },
      global: {
        plugins: [pinia],
        components: { GListItemContent },
        config: { warnHandler },
      },
    })

    expect(warnHandler).not.toHaveBeenCalled()
    expect(wrapper.classes()).toEqual(expect.arrayContaining(['py-1', 'workload-identity-details']))
    expect(wrapper.text()).toContain(roleARN)
  })
})
