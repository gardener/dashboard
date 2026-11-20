// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0

import {
  createPinia,
  setActivePinia,
} from 'pinia'
import { mount } from '@vue/test-utils'

import { useLocalStorageStore } from '@/store/localStorage'

import GAnnouncementBanners from '@/components/GAnnouncementBanners.vue'
import GAlertBanner from '@/components/GAlertBanner.vue'

describe('GAnnouncementBanners', () => {
  let wrapper

  beforeEach(() => {
    window.localStorage.clear()
    const pinia = createPinia()
    setActivePinia(pinia)
    wrapper = mount(GAnnouncementBanners, {
      global: {
        plugins: [pinia],
        stubs: { VAlert: { template: '<div><slot /></div>' } },
        directives: { safeHtml: () => {} },
      },
    })
  })

  afterEach(() => wrapper.unmount())

  it('renders an empty collection without banners', () => {
    expect(wrapper.findAllComponents(GAlertBanner)).toHaveLength(0)
  })

  it('renders multiple announcements and keeps dismissals independent when reordered', async () => {
    const announcements = [
      { id: 'first', messageHtml: '<p>First</p>', type: 'warning', identifier: 'v1' },
      { id: 'second', messageHtml: '<p>Second</p>', type: 'info', identifier: '' },
    ]
    await wrapper.setProps({ announcements })
    let banners = wrapper.findAllComponents(GAlertBanner)
    expect(banners).toHaveLength(2)
    expect(banners[0].props('identifier')).toBe('announcement.first.v1')
    expect(banners[1].props('identifier')).toBeUndefined()
    banners[1].vm.alertVisible = false
    expect(banners[0].vm.alertVisible).toBe(true)
    await wrapper.setProps({ announcements: [...announcements].reverse() })
    banners = wrapper.findAllComponents(GAlertBanner)
    expect(banners[0].props('message')).toBe('<p>Second</p>')
    expect(banners[0].vm.alertVisible).toBe(false)
    banners[1].vm.alertVisible = false
    expect(useLocalStorageStore().hiddenMessages).toEqual({ 'announcement.first.v1': true })
  })

  it('preserves singleton dismissal keys and isolates messages that share an identifier', async () => {
    await wrapper.setProps({
      announcements: [
        { id: 'dashboard', messageHtml: '<p>Existing</p>', identifier: 'v1' },
        { id: 'another', messageHtml: '<p>Another</p>', identifier: 'v1' },
      ],
    })
    const banners = wrapper.findAllComponents(GAlertBanner)
    expect(banners[0].props('identifier')).toBe('announcement.v1')
    banners[0].vm.alertVisible = false
    expect(banners[1].props('identifier')).toBe('announcement.another.v1')
    expect(banners[1].vm.alertVisible).toBe(true)
  })
})
