// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0

import {
  createPinia,
  setActivePinia,
} from 'pinia'
import {
  shallowMount,
  flushPromises,
} from '@vue/test-utils'
import { nextTick } from 'vue'

import { useConfigStore } from '@/store/config'
import { useAuthzStore } from '@/store/authz'

import GAnnouncementDialog from '@/components/dialogs/GAnnouncementDialog.vue'
import GAnnouncementEditor from '@/components/GAnnouncementEditor.vue'

import { useApi } from '@/composables/useApi'

import { safeHtml } from '@/directives'

describe('GAnnouncementDialog', () => {
  let wrapper
  let store
  let authz
  let fetch
  let save
  let preview

  beforeEach(() => {
    const pinia = createPinia()
    setActivePinia(pinia)
    store = useConfigStore()
    authz = useAuthzStore()
    vi.spyOn(authz, 'canManageAnnouncement', 'get').mockReturnValue(true)
    fetch = vi.spyOn(useApi(), 'getAnnouncement').mockResolvedValue({ data: { message: 'Notice', type: 'warning', identifier: '', resourceVersion: '1' } })
    save = vi.spyOn(store, 'saveAnnouncement').mockResolvedValue({ message: 'Changed' })
    preview = vi.spyOn(useApi(), 'previewAnnouncement').mockResolvedValue({ data: { messageHtml: '<p>Notice</p>' } })
    wrapper = shallowMount(GAnnouncementDialog, {
      props: { modelValue: false },
      global: {
        plugins: [pinia],
        directives: { safeHtml },
        stubs: {
          GAnnouncementEditor: false,
          GToolbar: false,
          VToolbar: { template: '<header><slot /></header>' },
          VToolbarTitle: { template: '<div data-test="toolbar-title"><slot /></div>' },
          VRadioGroup: { name: 'VRadioGroup', props: ['modelValue', 'hint'], template: '<div><slot /></div>' },
          VDialog: { template: '<div><slot /></div>' },
          VCard: { template: '<div><slot /></div>' },
          VCardText: { template: '<div><slot /></div>' },
          VCardActions: { template: '<div><slot /></div>' },
          VAlert: { template: '<div><slot /></div>' },
        },
      },
    })
  })

  afterEach(() => wrapper.unmount())

  async function open () {
    await wrapper.setProps({ modelValue: true })
    await flushPromises()
  }

  function editor () {
    return wrapper.findComponent(GAnnouncementEditor)
  }

  it('loads only on opening and defaults optional identifier to empty', async () => {
    expect(fetch).not.toHaveBeenCalled()
    await open()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(wrapper.vm.draft.identifier).toBe('')
    expect(editor().vm.previewHtml).toBe('')
    expect(preview).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Dashboard announcement')
  })

  it('renders the close action beside the toolbar title rather than inside it', async () => {
    await open()
    const header = wrapper.find('header')
    const title = header.find('[data-test="toolbar-title"]')
    expect(title.text()).toBe('Dashboard announcement')
    expect(title.find('[aria-label="Close announcement dialog"]').exists()).toBe(false)
    expect(header.find('[aria-label="Close announcement dialog"]').exists()).toBe(true)
  })

  it('saves fields and the editor version, then closes', async () => {
    await open()
    wrapper.vm.draft.message = 'Changed'
    await wrapper.vm.save()
    expect(save).toHaveBeenCalledWith({ message: 'Changed', type: 'warning', identifier: '', resourceVersion: '1' })
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
    expect(wrapper.emitted('published')).toEqual([[true]])
  })

  it('preserves the identifier when clearing the message', async () => {
    await open()
    wrapper.vm.draft.identifier = 'notice-v1'
    wrapper.vm.draft.message = ''
    await nextTick()
    expect(wrapper.vm.draft.identifier).toBe('notice-v1')
    await wrapper.vm.save()
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ message: '', identifier: 'notice-v1', type: 'warning' }))
  })

  it('preserves a stored identifier without introducing an implicit unpublished change', async () => {
    fetch.mockResolvedValue({ data: { message: '', type: 'warning', identifier: 'notice-v1', resourceVersion: '1' } })
    await open()
    expect(wrapper.vm.draft.identifier).toBe('notice-v1')
    expect(wrapper.vm.draft.type).toBe('warning')
    expect(wrapper.vm.dirty).toBe(false)
    expect(save).not.toHaveBeenCalled()
    expect(preview).not.toHaveBeenCalled()
  })

  it('renders Markdown links in the draft preview without saving', async () => {
    await open()
    wrapper.vm.draft.message = 'Read [the documentation](https://gardener.cloud/docs/).'
    preview.mockResolvedValue({ data: { messageHtml: '<p>Read <a href="https://gardener.cloud/docs/">the documentation</a>.</p>' } })
    await nextTick()
    expect(editor().vm.previewHtml).toBe('')
    expect(preview).not.toHaveBeenCalled()
    editor().findComponent('[data-test="preview-announcement"]').vm.$emit('click')
    await flushPromises()
    await nextTick()
    expect(preview).toHaveBeenCalledWith({ message: 'Read [the documentation](https://gardener.cloud/docs/).' })
    const link = wrapper.find('.announcement-preview a')
    expect(link.text()).toBe('the documentation')
    expect(link.attributes('href')).toBe('https://gardener.cloud/docs/')
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toContain('noopener')
    expect(save).not.toHaveBeenCalled()
  })

  it('clears a rendered preview after editing and does not regenerate it automatically', async () => {
    await open()
    await editor().vm.updatePreview()
    expect(editor().vm.previewHtml).toContain('Notice')
    preview.mockClear()
    wrapper.vm.draft.message = 'An edited draft'
    await nextTick()
    expect(editor().vm.previewHtml).toBe('')
    expect(preview).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
  })

  it('sanitizes unsafe HTML and link URLs in the Markdown preview', async () => {
    await open()
    wrapper.vm.draft.message = '<script>alert(1)</script>\n\n<img src="x" onerror="alert(1)">\n\n[unsafe](javascript:alert(1))'
    preview.mockResolvedValue({ data: { messageHtml: '<script>alert(1)</script><img src="x" onerror="alert(1)"><a href="javascript:alert(1)">unsafe</a>' } })
    await nextTick()
    await editor().vm.updatePreview()
    await nextTick()
    const previewElement = wrapper.find('.announcement-preview')
    expect(previewElement.find('script').exists()).toBe(false)
    expect(previewElement.find('img').attributes('onerror')).toBeUndefined()
    expect(previewElement.find('a').attributes('href')).toBeUndefined()
  })

  it('shows preview errors without writing the draft', async () => {
    await open()
    preview.mockRejectedValue(new Error('Preview unavailable'))
    await editor().vm.updatePreview()
    await nextTick()
    expect(wrapper.text()).toContain('Preview unavailable')
    expect(save).not.toHaveBeenCalled()
  })

  it('ignores a preview response for an older draft', async () => {
    await open()
    let resolvePreview
    preview.mockReturnValue(new Promise(resolve => {
      resolvePreview = resolve
    }))
    const pending = editor().vm.updatePreview()
    wrapper.vm.draft.message = 'A newer draft'
    await nextTick()
    resolvePreview({ data: { messageHtml: '<p>Old draft</p>' } })
    await pending
    expect(editor().vm.previewHtml).toBe('')
  })

  it('keeps the draft and dialog open on a conflict', async () => {
    await open()
    save.mockRejectedValue(Object.assign(new Error('Request failed with status code 409'), { response: { status: 409, data: { message: 'The announcement changed. Reload it before saving again.' } } }))
    wrapper.vm.draft.message = 'Draft'
    await wrapper.vm.save()
    expect(wrapper.vm.draft.message).toBe('Draft')
    expect(wrapper.text()).toContain('The announcement changed.')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(wrapper.vm.canPublish).toBe(false)
    wrapper.vm.requestReload()
    expect(wrapper.vm.confirmation).toBe('reload')
    expect(fetch).toHaveBeenCalledTimes(1)
    wrapper.vm.confirmDiscard()
    await flushPromises()
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(wrapper.vm.draft.message).toBe('Notice')
    expect(wrapper.vm.conflict).toBe(false)
  })

  it('does not publish unchanged content and notices reverted changes', async () => {
    await open()
    expect(wrapper.vm.canPublish).toBe(false)
    await wrapper.vm.save()
    expect(save).not.toHaveBeenCalled()
    wrapper.vm.draft.message = 'Changed'
    expect(wrapper.vm.canPublish).toBe(true)
    wrapper.vm.draft.message = 'Notice'
    expect(wrapper.vm.canPublish).toBe(false)
  })

  it('confirms discarding a draft before closing and allows keeping it', async () => {
    await open()
    wrapper.vm.draft.message = 'Unpublished'
    wrapper.vm.requestClose()
    expect(wrapper.vm.confirmation).toBe('close')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    wrapper.vm.confirmation = ''
    expect(wrapper.vm.draft.message).toBe('Unpublished')
    wrapper.vm.requestClose()
    wrapper.vm.confirmDiscard()
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
    expect(save).not.toHaveBeenCalled()
  })

  it('closes a clean draft without a confirmation', async () => {
    await open()
    wrapper.vm.requestClose()
    expect(wrapper.vm.confirmation).toBe('')
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
  })

  it.each([
    ['message', null],
    ['identifier', 'x'.repeat(257)],
    ['type', 'critical'],
  ])('shows inline validation and prevents publishing invalid %s', async (field, value) => {
    await open()
    wrapper.vm.draft[field] = value
    await nextTick()
    expect(wrapper.vm.canPublish).toBe(false)
    expect(editor().vm.errors[field]).not.toBe('')
    await wrapper.vm.save()
    expect(save).not.toHaveBeenCalled()
  })

  it('preserves drafts after ordinary save errors and allows a retry', async () => {
    await open()
    save.mockRejectedValueOnce(new Error('Unavailable'))
    wrapper.vm.draft.message = 'Draft'
    await wrapper.vm.save()
    expect(wrapper.vm.draft.message).toBe('Draft')
    expect(wrapper.vm.canPublish).toBe(true)
    expect(wrapper.text()).toContain('Unavailable')
    await wrapper.vm.save()
    expect(save).toHaveBeenCalledTimes(2)
  })

  it('generates dismissal identifiers through plain-language choices and restores them when toggling modes', async () => {
    await open()
    expect(editor().vm.dismissalBehavior).toBe('visit')
    editor().vm.dismissalBehavior = 'remember'
    const identifier = wrapper.vm.draft.identifier
    expect(identifier).not.toBe('')
    editor().vm.dismissalBehavior = 'visit'
    await nextTick()
    expect(wrapper.vm.draft.identifier).toBe('')
    editor().vm.dismissalBehavior = 'remember'
    expect(wrapper.vm.draft.identifier).toBe(identifier)
    expect(editor().findAllComponents({ name: 'VRadioGroup' })).toHaveLength(1)
    expect(editor().findComponent({ name: 'VCheckbox' }).exists()).toBe(false)
    expect(save).not.toHaveBeenCalled()
  })

  it('offers only persistent or temporary dismissal and rejects the removed reset option', async () => {
    fetch.mockResolvedValue({ data: { message: 'Notice', type: 'warning', identifier: 'notice-v1', resourceVersion: '1' } })
    await open()
    expect(editor().vm.dismissalBehavior).toBe('remember')
    expect(wrapper.vm.dirty).toBe(false)
    expect(editor().findAllComponents({ name: 'VRadio' }).map(radio => radio.props('value'))).toEqual(['remember', 'visit'])
    editor().vm.dismissalBehavior = 'redisplay'
    expect(wrapper.vm.draft.identifier).toBe('notice-v1')
    expect(wrapper.vm.dirty).toBe(false)
    expect(save).not.toHaveBeenCalled()
  })

  it('keeps dismissals when editing and restores the original identifier when toggling dismissal behavior', async () => {
    fetch.mockResolvedValue({ data: { message: 'Notice', type: 'warning', identifier: 'notice-v1', resourceVersion: '1' } })
    await open()
    wrapper.vm.draft.message = 'Edited notice'
    expect(wrapper.vm.draft.identifier).toBe('notice-v1')
    editor().vm.dismissalBehavior = 'visit'
    await nextTick()
    expect(editor().vm.dismissalBehavior).toBe('visit')
    editor().vm.dismissalBehavior = 'remember'
    expect(wrapper.vm.draft.identifier).toBe('notice-v1')
    expect(editor().vm.dismissalBehavior).toBe('remember')
  })

  it('warns before publishing an empty message and reports removal', async () => {
    await open()
    wrapper.vm.draft.message = ''
    save.mockResolvedValue({ message: '' })
    await nextTick()
    expect(wrapper.text()).toContain('Publishing will remove the current banner for all users.')
    await wrapper.vm.save()
    expect(wrapper.emitted('published')).toEqual([[false]])
  })

  it('does not close or reload while a publish is pending', async () => {
    await open()
    wrapper.vm.saving = true
    wrapper.vm.draft.message = 'Draft'
    wrapper.vm.requestClose()
    wrapper.vm.requestReload()
    expect(wrapper.vm.confirmation).toBe('')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('does not save after permission is lost', async () => {
    await open()
    vi.spyOn(authz, 'canManageAnnouncement', 'get').mockReturnValue(false)
    await wrapper.vm.save()
    expect(save).not.toHaveBeenCalled()
  })

  it('ignores a load response from a previous opening', async () => {
    let resolveOld
    fetch.mockReturnValueOnce(new Promise(resolve => {
      resolveOld = resolve
    }))
    await wrapper.setProps({ modelValue: true })
    await wrapper.setProps({ modelValue: false })
    await open()
    expect(wrapper.vm.draft.message).toBe('Notice')
    resolveOld({ data: { message: 'Old opening', type: 'info', identifier: '', resourceVersion: '0' } })
    await flushPromises()
    expect(wrapper.vm.draft.message).toBe('Notice')
  })

  it('does not permit saving when loading fails', async () => {
    fetch.mockRejectedValue(new Error('Unavailable'))
    await open()
    await wrapper.vm.save()
    expect(save).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Unavailable')
  })
})
