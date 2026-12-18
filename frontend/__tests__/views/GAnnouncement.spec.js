//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import { shallowMount } from '@vue/test-utils'
import {
  createPinia,
  setActivePinia,
} from 'pinia'

import { useAuthzStore } from '@/store/authz'

import GAnnouncement from '@/views/GAnnouncement.vue'
import GNotFound from '@/views/GNotFound.vue'

import GAnnouncementDialog from '@/components/dialogs/GAnnouncementDialog.vue'

const { push } = vi.hoisted(() => ({ push: vi.fn() }))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push }),
}))

function mountView (canManageAnnouncement) {
  const pinia = createPinia()
  setActivePinia(pinia)
  vi.spyOn(useAuthzStore(), 'canManageAnnouncement', 'get').mockReturnValue(canManageAnnouncement)
  return shallowMount(GAnnouncement, {
    global: {
      plugins: [pinia],
    },
  })
}

describe('views', () => {
  describe('g-announcement', () => {
    it('shows the editor for users who can manage announcements', () => {
      const wrapper = mountView(true)

      expect(wrapper.findComponent(GAnnouncementDialog).exists()).toBe(true)
      expect(wrapper.findComponent(GNotFound).exists()).toBe(false)
    })

    it('shows not found without permission', () => {
      const wrapper = mountView(false)

      expect(wrapper.findComponent(GAnnouncementDialog).exists()).toBe(false)
      expect(wrapper.findComponent(GNotFound).exists()).toBe(true)
    })

    it('returns home when the editor is closed', () => {
      const wrapper = mountView(true)

      wrapper.findComponent(GAnnouncementDialog).vm.$emit('close')

      expect(push).toHaveBeenCalledWith({ name: 'Home' })
    })
  })
})
