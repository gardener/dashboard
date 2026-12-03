//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//
import { ref } from 'vue'

import { useShootAdvertisedAddresses } from '@/composables/useShootAdvertisedAddresses'

describe('composables', () => {
  describe('useShootAdvertisedAddresses', () => {
    it('throws when shootItem is not a ref', () => {
      expect(() => useShootAdvertisedAddresses({})).toThrow(TypeError)
    })

    it('returns empty array when shoot has no advertisedAddresses', () => {
      const shoot = ref({ status: {} })
      const { shootAdvertisedAddresses } = useShootAdvertisedAddresses(shoot)
      expect(shootAdvertisedAddresses.value).toEqual([])
    })

    it('returns all advertised addresses', () => {
      const addresses = [
        { name: 'external', url: 'https://api.foo.bar' },
        { name: 'internal', url: 'https://api.internal.foo.bar' },
      ]
      const shoot = ref({ status: { advertisedAddresses: addresses } })
      const { shootAdvertisedAddresses } = useShootAdvertisedAddresses(shoot)
      expect(shootAdvertisedAddresses.value).toEqual(addresses)
    })

    it('filters addresses by application name', () => {
      const shoot = ref({
        status: {
          advertisedAddresses: [
            { name: 'external', url: 'https://api.foo.bar' },
            { name: 'ingress/plutono/0/0', url: 'https://plutono.foo.bar', application: 'credativ--plutono' },
            { name: 'ingress/prometheus/0/0', url: 'https://prometheus.foo.bar', application: 'prometheus--prometheus' },
          ],
        },
      })
      const { shootPlutonoUrl, shootPrometheusUrl } = useShootAdvertisedAddresses(shoot)
      expect(shootPlutonoUrl.value).toBe('https://plutono.foo.bar')
      expect(shootPrometheusUrl.value).toBe('https://prometheus.foo.bar')
    })

    it('returns undefined url when no address matches the application', () => {
      const shoot = ref({ status: { advertisedAddresses: [{ name: 'external', url: 'https://api.foo.bar' }] } })
      const { shootPlutonoUrl } = useShootAdvertisedAddresses(shoot)
      expect(shootPlutonoUrl.value).toBeUndefined()
    })

    it('prefers the highest-priority address when multiple match the same application', () => {
      const shoot = ref({
        status: {
          advertisedAddresses: [
            { name: 'ingress/plutono-low/0/0', url: 'https://plutono-low.foo.bar', application: 'credativ--plutono', priority: 1 },
            { name: 'ingress/plutono-high/0/0', url: 'https://plutono-high.foo.bar', application: 'credativ--plutono', priority: 10 },
            { name: 'ingress/plutono-mid/0/0', url: 'https://plutono-mid.foo.bar', application: 'credativ--plutono', priority: 5 },
          ],
        },
      })
      const { shootPlutonoUrl } = useShootAdvertisedAddresses(shoot)
      expect(shootPlutonoUrl.value).toBe('https://plutono-high.foo.bar')
    })

    it('treats addresses without priority as lower than any explicit priority', () => {
      const shoot = ref({
        status: {
          advertisedAddresses: [
            { name: 'ingress/plutono-no-prio/0/0', url: 'https://plutono-no-prio.foo.bar', application: 'credativ--plutono' },
            { name: 'ingress/plutono-prio/0/0', url: 'https://plutono-prio.foo.bar', application: 'credativ--plutono', priority: 1 },
          ],
        },
      })
      const { shootPlutonoUrl } = useShootAdvertisedAddresses(shoot)
      expect(shootPlutonoUrl.value).toBe('https://plutono-prio.foo.bar')
    })

    it('returns all filtered addresses sorted by priority descending via useAdvertisedAddressesForApplication', () => {
      const shoot = ref({
        status: {
          advertisedAddresses: [
            { name: 'addr-b', url: 'https://b.foo.bar', application: 'my-app', priority: 5 },
            { name: 'addr-a', url: 'https://a.foo.bar', application: 'my-app', priority: 20 },
            { name: 'addr-c', url: 'https://c.foo.bar', application: 'my-app' },
          ],
        },
      })
      const { useAdvertisedAddressesForApplication } = useShootAdvertisedAddresses(shoot)
      const { advertisedAddresses } = useAdvertisedAddressesForApplication('my-app')
      expect(advertisedAddresses.value.map(a => a.url)).toEqual([
        'https://a.foo.bar',
        'https://b.foo.bar',
        'https://c.foo.bar',
      ])
    })
  })
})
