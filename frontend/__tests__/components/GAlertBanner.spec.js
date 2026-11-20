// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0

import {
  createPinia,
  setActivePinia,
} from 'pinia'
import { shallowMount } from '@vue/test-utils'
import { nextTick } from 'vue'

import { useLocalStorageStore } from '@/store/localStorage'

import GAlertBanner from '@/components/GAlertBanner.vue'

describe('GAlertBanner dismissal', () => {
  let pinia
  let store
  let wrapper

  beforeEach(() => {
    window.localStorage.clear()
    pinia = createPinia()
    setActivePinia(pinia)
    store = useLocalStorageStore()
  })

  afterEach(() => wrapper.unmount())

  function mount (props = {}) {
    wrapper = shallowMount(GAlertBanner, {
      props: { message: 'Notice', type: 'info', ...props },
      global: {
        plugins: [pinia],
        directives: { safeHtml: () => {} },
      },
    })
  }

  it('dismisses without an identifier for the current component lifetime only', async () => {
    mount()
    expect(wrapper.vm.alertVisible).toBe(true)
    wrapper.vm.alertVisible = false
    await nextTick()
    expect(wrapper.vm.alertVisible).toBe(false)
    expect(store.hiddenMessages).toEqual({})
    wrapper.unmount()
    mount()
    expect(wrapper.vm.alertVisible).toBe(true)
  })

  it('shows a changed message after a nonpersistent dismissal', async () => {
    mount()
    wrapper.vm.alertVisible = false
    await wrapper.setProps({ message: 'Changed notice' })
    expect(wrapper.vm.alertVisible).toBe(true)
  })

  it('persists an identified dismissal and shows a new identifier', async () => {
    mount({ identifier: 'notice-v1' })
    wrapper.vm.alertVisible = false
    expect(store.hiddenMessages['notice-v1']).toBe(true)
    await wrapper.setProps({ message: 'Changed notice' })
    expect(wrapper.vm.alertVisible).toBe(false)
    await wrapper.setProps({ identifier: 'notice-v2' })
    expect(wrapper.vm.alertVisible).toBe(true)
  })
})
