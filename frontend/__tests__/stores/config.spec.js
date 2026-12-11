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
import { useSocketStore } from '@/store/socket'

import { useApi } from '@/composables/useApi'

import netlifyDns from '@/data/vendors/dns/netlify'

describe('stores', () => {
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

    it('coalesces pending announcement refreshes after a failed synchronization', async () => {
      let rejectFirst
      const latest = { message: 'Latest' }
      const synchronize = vi.spyOn(useSocketStore(), 'synchronize')
        .mockReturnValueOnce(new Promise((resolve, reject) => {
          rejectFirst = reject
        }))
        .mockResolvedValueOnce([latest])
      try {
        const pending = configStore.synchronizeAnnouncement()
        await configStore.synchronizeAnnouncement()
        await configStore.synchronizeAnnouncement()
        expect(synchronize).toHaveBeenCalledTimes(1)
        rejectFirst(new Error('Acknowledgement failed'))
        await pending
        expect(synchronize).toHaveBeenCalledTimes(2)
        expect(synchronize).toHaveBeenLastCalledWith('announcements', ['dashboard-announcements'])
        expect(configStore.announcement).toEqual(latest)
      } finally {
        synchronize.mockRestore()
      }
    })

    it('retries a failed announcement synchronization without a pending event', async () => {
      vi.useFakeTimers()
      const socketStore = useSocketStore()
      const latest = { message: 'Latest' }
      vi.spyOn(socketStore, 'connected', 'get').mockReturnValue(true)
      const synchronize = vi.spyOn(socketStore, 'synchronize')
        .mockRejectedValueOnce(new Error('operation has timed out'))
        .mockRejectedValueOnce(new Error('Internal Server Error'))
        .mockResolvedValueOnce([latest])
      try {
        const pending = configStore.synchronizeAnnouncement()
        await vi.runAllTimersAsync()
        await pending
        expect(synchronize).toHaveBeenCalledTimes(3)
        expect(configStore.announcement).toEqual(latest)
      } finally {
        synchronize.mockRestore()
        vi.useRealTimers()
      }
    })

    it('does not retry when no announcement is configured', async () => {
      const socketStore = useSocketStore()
      const empty = { message: '', type: 'info', identifier: '', messageHtml: '', configMapExists: false }
      vi.spyOn(socketStore, 'connected', 'get').mockReturnValue(true)
      const synchronize = vi.spyOn(socketStore, 'synchronize').mockResolvedValue([empty])
      try {
        await configStore.synchronizeAnnouncement()
        expect(synchronize).toHaveBeenCalledTimes(1)
        expect(configStore.announcement).toEqual(empty)
      } finally {
        synchronize.mockRestore()
      }
    })

    it('does not overwrite synchronized banner state with the save response', async () => {
      let resolveSave
      const patchAnnouncement = vi.spyOn(useApi(), 'patchAnnouncement').mockReturnValue(new Promise(resolve => {
        resolveSave = resolve
      }))
      try {
        const saved = { message: 'Saved', resourceVersion: '2' }
        const latest = { message: 'Latest', resourceVersion: '3' }
        const saving = configStore.saveAnnouncement(saved)
        configStore.setAnnouncement(latest)
        resolveSave({ data: saved })
        expect(await saving).toEqual(saved)
        expect(patchAnnouncement).toHaveBeenCalledWith(saved)
        expect(configStore.announcement).toEqual(latest)
        await configStore.$reset()
        expect(configStore.announcement).toBeNull()
      } finally {
        patchAnnouncement.mockRestore()
      }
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

    it.each([
      ['infra', 'aws', 'aws'],
      ['infra', 'azure', 'azure'],
      ['infra', 'gcp', 'gcp'],
      ['infra', 'ironcore-metal', 'ironcore-metal'],
      ['infra', 'local', 'local'],
      ['dns', 'aws-route53', 'aws'],
      ['dns', 'azure-dns', 'azure'],
      ['dns', 'azure-private-dns', 'azure'],
      ['dns', 'google-clouddns', 'gcp'],
    ])('provides a static WorkloadIdentity schema for %s/%s', (type, name, targetSystemType) => {
      const workloadIdentity = configStore.vendorDetails({ type, name }).workloadIdentity
      expect(workloadIdentity.targetSystemType).toBe(targetSystemType)
    })

    it.each([
      ['infra', 'aws'],
      ['infra', 'azure'],
      ['infra', 'gcp'],
      ['dns', 'aws-route53'],
      ['dns', 'azure-dns'],
      ['dns', 'azure-private-dns'],
      ['dns', 'google-clouddns'],
    ])('provides guided WorkloadIdentity fields for %s/%s', (type, name) => {
      const workloadIdentity = configStore.vendorDetails({ type, name }).workloadIdentity
      expect(workloadIdentity.fields.length).toBeGreaterThan(0)
      expect(workloadIdentity.omitProviderConfig).not.toBe(true)
    })

    it.each(['ironcore-metal', 'local'])('omits provider configuration for infra/%s', name => {
      const workloadIdentity = configStore.vendorDetails({ type: 'infra', name }).workloadIdentity
      expect(workloadIdentity.omitProviderConfig).toBe(true)
      expect(workloadIdentity).not.toHaveProperty('fields')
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
