//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import {
  createPinia,
  setActivePinia,
} from 'pinia'

import { useConfigStore } from '@/store/config'

import { useApi } from '@/composables/useApi'

import netlifyDns from '@/data/vendors/dns/netlify'

describe('stores', () => {
  describe('runtime announcements', () => {
    let store
    let get
    let post

    beforeEach(() => {
      setActivePinia(createPinia())
      store = useConfigStore()
      get = vi.spyOn(useApi(), 'getAnnouncement')
      post = vi.spyOn(useApi(), 'patchAnnouncement')
    })

    it('ignores the legacy alert and has no generated identifier', async () => {
      store.setConfiguration({ alert: { message: 'Legacy alert', identifier: 'legacy' } })
      expect(store.alertBannerMessage).toBeUndefined()
      get.mockResolvedValue({ data: { messageHtml: '<p>Notice</p>', type: 'info', identifier: '' } })
      await store.fetchAnnouncement()
      expect(store.alertBannerMessage).toBe('<p>Notice</p>')
      expect(store.alertBannerIdentifier).toBeUndefined()
    })

    it('prefixes dismissal identifiers without changing persisted content', async () => {
      get.mockResolvedValue({ data: { messageHtml: '<p>Notice</p>', identifier: 'notice-v1' } })
      await store.fetchAnnouncement()
      expect(store.alertBannerIdentifier).toBe('announcement.notice-v1')
    })

    it('adapts the singleton API to a collection with an identity independent of dismissal identifiers', async () => {
      expect(store.announcements).toEqual([])
      get.mockResolvedValue({ data: { message: 'Notice', messageHtml: '<p>Notice</p>', type: 'info', identifier: 'v1' } })
      await store.fetchAnnouncement()
      expect(store.announcements).toEqual([{
        id: 'dashboard', message: 'Notice', messageHtml: '<p>Notice</p>', type: 'info', identifier: 'v1',
      }])
      post.mockResolvedValue({ data: { message: 'Changed', messageHtml: '<p>Changed</p>', identifier: 'v2' } })
      await store.saveAnnouncement({ message: 'Changed', identifier: 'v2' })
      expect(store.announcements[0].id).toBe('dashboard')
      expect(store.announcements[0].identifier).toBe('v2')
      await store.$reset()
      expect(store.announcements).toEqual([])
    })

    it('deduplicates simultaneous initial reads', async () => {
      get.mockResolvedValue({ data: { messageHtml: '<p>Notice</p>' } })
      await Promise.all([store.fetchAnnouncement(), store.fetchAnnouncement()])
      expect(get).toHaveBeenCalledTimes(1)
    })

    it('updates the published banner from a successful save', async () => {
      post.mockResolvedValue({ data: { messageHtml: '<p>Saved</p>', type: 'warning', identifier: 'v1' } })
      await store.saveAnnouncement({ message: 'Saved' })
      expect(post).toHaveBeenCalledWith({ message: 'Saved' })
      expect(store.alertBannerMessage).toBe('<p>Saved</p>')
      expect(store.alertBannerType).toBe('warning')
    })

    it('ignores an older pending read after a save', async () => {
      let resolveRead
      get.mockReturnValue(new Promise(resolve => {
        resolveRead = resolve
      }))
      const pending = store.fetchAnnouncement()
      post.mockResolvedValue({ data: { messageHtml: '<p>Saved</p>' } })
      await store.saveAnnouncement({ message: 'Saved' })
      resolveRead({ data: { messageHtml: '<p>Old</p>' } })
      await pending
      expect(store.alertBannerMessage).toBe('<p>Saved</p>')
    })

    it('refreshes socket updates after a pending save instead of overwriting newer content', async () => {
      let resolveSave
      post.mockReturnValue(new Promise(resolve => {
        resolveSave = resolve
      }))
      get.mockResolvedValue({ data: { messageHtml: '<p>Newer update</p>' } })
      const saving = store.saveAnnouncement({ message: 'Saved' })
      const refresh = store.fetchAnnouncement()
      expect(get).not.toHaveBeenCalled()
      resolveSave({ data: { messageHtml: '<p>Saved</p>' } })
      await Promise.all([saving, refresh])
      expect(store.alertBannerMessage).toBe('<p>Newer update</p>')
    })

    it('does not lose a notification arriving during an older read', async () => {
      let resolveRead
      get.mockReturnValueOnce(new Promise(resolve => {
        resolveRead = resolve
      })).mockResolvedValueOnce({ data: { messageHtml: '<p>Latest</p>' } })
      const reading = store.fetchAnnouncement()
      const notification = store.fetchAnnouncement(true)
      resolveRead({ data: { messageHtml: '<p>Older</p>' } })
      await Promise.all([reading, notification])
      expect(get).toHaveBeenCalledTimes(2)
      expect(store.alertBannerMessage).toBe('<p>Latest</p>')
    })

    it('refreshes after a failed save when a notification was queued', async () => {
      let rejectSave
      post.mockReturnValue(new Promise((resolve, reject) => {
        rejectSave = reject
      }))
      get.mockResolvedValue({ data: { messageHtml: '<p>Concurrent update</p>' } })
      const saving = store.saveAnnouncement({ message: 'Draft' })
      const refresh = store.fetchAnnouncement(true)
      rejectSave(new Error('Conflict'))
      await expect(saving).rejects.toThrow('Conflict')
      await refresh
      expect(store.alertBannerMessage).toBe('<p>Concurrent update</p>')
    })

    it('resets published state and invalidates pending requests', async () => {
      let resolveRead
      get.mockReturnValue(new Promise(resolve => {
        resolveRead = resolve
      }))
      const pending = store.fetchAnnouncement()
      await store.$reset()
      resolveRead({ data: { messageHtml: '<p>Old</p>' } })
      await pending
      expect(store.alertBannerMessage).toBeUndefined()
    })
  })

  describe('config', () => {
    let configStore

    beforeEach(() => {
      setActivePinia(createPinia())
      configStore = useConfigStore()
      configStore.setConfiguration({
        branding: {
          infraVendors: [{
            name: 'aws',
            displayName: 'Infrastructure Provider',
          }, {
            name: 'custom-infra',
            displayName: 'Custom Infrastructure Provider',
            hidden: true,
            secret: {
              details: [{ label: 'Injected Detail' }],
            },
          }],
          dnsVendors: [{
            name: 'netlify-dns',
            displayName: 'Branded Netlify',
            weight: 1,
            icon: 'custom-netlify.svg',
            type: 'infra',
            secret: {
              details: [{ label: 'Injected Detail' }],
              fields: [],
              help: '<p>Injected help</p>',
            },
            undocumented: true,
          }, {
            name: 'custom-dns',
            displayName: 'Custom DNS Provider',
            weight: 2,
            icon: 'custom-dns.svg',
            hidden: false,
            secret: {
              fields: [],
              help: '<p>Injected help</p>',
            },
          }],
          machineImageVendors: [{
            name: 'custom-image',
            displayName: 'Custom Image',
            weight: 2,
            icon: 'custom-image.svg',
            hidden: true,
            secret: {
              fields: [],
            },
          }],
        },
      })
    })

    it('applies documented overrides without replacing internal vendor metadata', () => {
      expect(configStore.vendorDetails({
        type: 'dns',
        name: 'netlify-dns',
      })).toEqual({
        ...netlifyDns,
        type: 'dns',
        displayName: 'Branded Netlify',
        weight: 1,
        icon: 'custom-netlify.svg',
      })

      expect(configStore.sortedDnsProviderTypeList[0]).toBe('netlify-dns')
    })

    it('uses configured display names for known providers', () => {
      expect(configStore.vendorDisplayName({
        type: 'infra',
        name: 'aws',
      })).toBe('Infrastructure Provider')

      expect(configStore.vendorDisplayName({
        type: 'dns',
        name: 'netlify-dns',
      })).toBe('Branded Netlify')
    })

    it('allows custom vendors using documented properties only', () => {
      expect(configStore.sortedDnsProviderTypeList).toContain('custom-dns')
      expect(configStore.vendorDetails({
        type: 'infra',
        name: 'custom-infra',
      })).toEqual({
        type: 'infra',
        name: 'custom-infra',
        displayName: 'Custom Infrastructure Provider',
        hidden: true,
        weight: Number.MAX_SAFE_INTEGER,
      })
      expect(configStore.vendorDetails({
        type: 'dns',
        name: 'custom-dns',
      })).toEqual({
        type: 'dns',
        name: 'custom-dns',
        displayName: 'Custom DNS Provider',
        weight: 2,
        icon: 'custom-dns.svg',
        hidden: false,
      })
    })

    it('hides gdch-dns by default', () => {
      expect(configStore.sortedDnsProviderTypeList).not.toContain('gdch-dns')
    })

    it('allows showing a DNS provider that is hidden by default', () => {
      configStore.setConfiguration({
        branding: {
          dnsVendors: [{
            name: 'gdch-dns',
            hidden: false,
          }],
        },
      })

      expect(configStore.sortedDnsProviderTypeList).toContain('gdch-dns')
    })

    it('allows hiding a DNS provider using vendor branding', () => {
      configStore.setConfiguration({
        branding: {
          dnsVendors: [{
            name: 'aws-route53',
            hidden: true,
          }],
        },
      })

      expect(configStore.sortedDnsProviderTypeList).not.toContain('aws-route53')
    })

    it('allows branding CloudProfile-provided machine image names using documented properties only', () => {
      expect(configStore.vendorDetails({
        type: 'machineImage',
        name: 'custom-image',
      })).toEqual({
        type: 'machineImage',
        name: 'custom-image',
        displayName: 'Custom Image',
        weight: 2,
        icon: 'custom-image.svg',
        hidden: true,
      })
    })

    it('provides built-in shoot defaults', () => {
      expect(configStore.defaultNodesCIDR).toBe('10.250.0.0/16')
      expect(configStore.defaultPurposes).toEqual(['evaluation', 'development', 'testing', 'production'])
      expect(configStore.defaultWorkerlessCluster).toBe(false)
      expect(configStore.defaultControlPlaneHighAvailability).toBe(false)
      expect(configStore.defaultAutoscalerMin).toBe(1)
      expect(configStore.defaultAutoscalerMax).toBe(2)
      expect(configStore.defaultMaxSurge).toBe(1)
      expect(configStore.defaultZonesSelectAll).toBe(false)
      expect(configStore.defaultMaintenanceHours).toEqual(['22', '23', '00', '01', '02', '03', '04', '05'])
      expect(configStore.defaultMaintenanceWindowSizeMinutes).toBe(60)
      expect(configStore.defaultAutoUpdateOS).toBe(true)
      expect(configStore.defaultAutoUpdateKubernetes).toBe(true)
    })

    it('uses nested shoot defaults and preserves explicit falsy values', () => {
      configStore.setConfiguration({
        shootDefaults: {
          workerlessCluster: false,
          controlPlaneHighAvailability: false,
          autoscalerMin: 0,
          autoscalerMax: 0,
          maxSurge: 0,
          zonesSelectAll: false,
          autoUpdateOS: false,
          autoUpdateKubernetes: false,
          loadBalancerProvider: 'octavia',
          loadbalancerProvider: 'legacy-spelling',
        },
      })

      expect(configStore.defaultWorkerlessCluster).toBe(false)
      expect(configStore.defaultControlPlaneHighAvailability).toBe(false)
      expect(configStore.defaultAutoscalerMin).toBe(0)
      expect(configStore.defaultAutoscalerMax).toBe(0)
      expect(configStore.defaultMaxSurge).toBe(0)
      expect(configStore.defaultZonesSelectAll).toBe(false)
      expect(configStore.defaultAutoUpdateOS).toBe(false)
      expect(configStore.defaultAutoUpdateKubernetes).toBe(false)
      expect(configStore.defaultLoadBalancerProvider).toBe('octavia')
    })

    it('supports legacy settings while preferring nested replacements', () => {
      configStore.setConfiguration({
        controlPlaneHighAvailabilityHelp: { text: 'legacy help' },
        defaultHibernationSchedule: { evaluation: [{ start: 'legacy' }] },
        defaultNodesCIDR: '10.0.0.0/16',
        shootDefaults: {
          controlPlaneHighAvailabilityHelp: { text: 'nested help' },
          hibernationSchedule: { development: [{ start: 'nested' }] },
          nodesCIDR: '10.1.0.0/16',
        },
      })

      expect(configStore.controlPlaneHighAvailabilityHelp).toEqual({ text: 'nested help' })
      expect(configStore.defaultHibernationSchedule).toEqual({ development: [{ start: 'nested' }] })
      expect(configStore.defaultNodesCIDR).toBe('10.1.0.0/16')

      configStore.setConfiguration({
        controlPlaneHighAvailabilityHelp: { text: 'legacy help' },
        defaultHibernationSchedule: { evaluation: [{ start: 'legacy' }] },
        defaultNodesCIDR: '10.0.0.0/16',
      })

      expect(configStore.controlPlaneHighAvailabilityHelp).toEqual({ text: 'legacy help' })
      expect(configStore.defaultHibernationSchedule).toEqual({ evaluation: [{ start: 'legacy' }] })
      expect(configStore.defaultNodesCIDR).toBe('10.0.0.0/16')
    })

    it.each([
      { maintenanceHours: [] },
      { maintenanceHours: ['24'] },
      { maintenanceHours: ['1'] },
      { maintenanceHours: [12] },
      { maintenanceHours: ['12.5'] },
    ])('falls back to safe maintenance hours for an invalid configuration: $maintenanceHours', ({ maintenanceHours }) => {
      configStore.setConfiguration({
        shootDefaults: {
          maintenanceHours,
        },
      })

      expect(configStore.defaultMaintenanceHours).toEqual(['22', '23', '00', '01', '02', '03', '04', '05'])
    })

    it('accepts configured maintenance hours from 00 through 23', () => {
      configStore.setConfiguration({
        shootDefaults: {
          maintenanceHours: ['00', '12', '23'],
        },
      })

      expect(configStore.defaultMaintenanceHours).toEqual(['00', '12', '23'])
    })
  })
})
