//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import {
  ref,
  nextTick,
} from 'vue'
import { createPinia } from 'pinia'
import {
  enableAutoUnmount,
  shallowMount,
} from '@vue/test-utils'

import { useCredentialStore } from '@/store/credential'
import { useGardenerExtensionStore } from '@/store/gardenerExtension'

import GSelectCredential from '@/components/Credentials/GSelectCredential.vue'
import GDnsProviderRow from '@/components/ShootDns/GDnsProviderRow.vue'
import GManageDns from '@/components/ShootDns/GManageDns.vue'

import { useShootDns } from '@/composables/useShootDns'

enableAutoUnmount(afterEach)

const namespace = 'garden-test'
const type = 'aws-route53'
const name = 'same-name'
const secretRef = { apiVersion: 'v1', kind: 'Secret', name }
const identityRef = { apiVersion: 'security.gardener.cloud/v1alpha1', kind: 'WorkloadIdentity', name }

function credential ({ apiVersion, kind, name }) {
  return {
    apiVersion,
    kind,
    metadata: {
      name,
      namespace,
      uid: `${kind}-uid`,
      labels: { 'dashboard.gardener.cloud/dnsProviderType': type },
    },
  }
}

function setupDns () {
  const pinia = createPinia()
  const credentialStore = useCredentialStore(pinia)
  const gardenerExtensionStore = useGardenerExtensionStore(pinia)
  gardenerExtensionStore.list = fixtures.gardenerExtensions
  const secret = credential(secretRef)
  const workloadIdentity = credential(identityRef)
  credentialStore._setCredentials({ secrets: [secret], workloadIdentities: [workloadIdentity] })

  const manifest = ref({ metadata: { namespace }, spec: {} })
  const dns = useShootDns(manifest, { gardenerExtensionStore, credentialStore })
  const Slot = { template: '<div><slot /></div>' }
  const global = {
    plugins: [pinia],
    provide: { 'shoot-context': { ...dns, isNewCluster: ref(true) } },
    stubs: { VRow: Slot, VCol: Slot },
  }

  return { manifest, dns, secret, workloadIdentity, global }
}

describe('Shoot DNS credential selection', () => {
  it('selects and reloads a primary DNS Workload Identity alongside a same-name Secret', async () => {
    const { manifest, dns, secret, workloadIdentity, global } = setupDns()
    dns.dnsDomain.value = 'example.org'
    dns.dnsPrimaryProviderType.value = type
    dns.dnsPrimaryProviderCredentialsRef.value = secretRef
    const wrapper = shallowMount(GManageDns, { global })
    const picker = wrapper.getComponent(GSelectCredential)

    expect(picker.props('modelValue')).toEqual(secret)
    picker.vm.$emit('update:modelValue', workloadIdentity)
    await nextTick()

    expect(manifest.value.spec.dns.providers[0].credentialsRef).toEqual(identityRef)
    expect(picker.props('modelValue')).toEqual(workloadIdentity)
    const reloaded = shallowMount(GManageDns, { global })
    expect(reloaded.getComponent(GSelectCredential).props('modelValue')).toEqual(workloadIdentity)
  })

  it('keeps a Workload Identity selectable when another DNS service provider uses a same-name Secret', async () => {
    const { manifest, dns, secret, workloadIdentity, global } = setupDns()
    dns.addDnsServiceExtensionProvider({ type, credentialsRef: secretRef })
    dns.addDnsServiceExtensionProvider({ type })
    const wrapper = shallowMount(GDnsProviderRow, {
      props: { dnsProvider: dns.dnsServiceExtensionProviders.value[1] },
      global,
    })
    const picker = wrapper.getComponent(GSelectCredential)
    picker.vm.$emit('update:modelValue', undefined)
    await nextTick()

    expect(picker.props('modelValue')).toBeUndefined()
    expect(picker.props('filterFn')(secret)).toBe(false)
    expect(picker.props('filterFn')(workloadIdentity)).toBe(true)

    picker.vm.$emit('update:modelValue', workloadIdentity)
    await nextTick()

    expect(picker.props('modelValue')).toEqual(workloadIdentity)
    expect(manifest.value.spec.resources.map(({ resourceRef }) => resourceRef)).toEqual([secretRef, identityRef])
  })
})
