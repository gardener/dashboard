//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import {
  setActivePinia,
  createPinia,
} from 'pinia'

import { useAuthzStore } from '@/store/authz'
import { useAuthnStore } from '@/store/authn'
import { useCredentialStore } from '@/store/credential'

import { useApi } from '@/composables/useApi'

function createRulesResponse (resourceRules = []) {
  return {
    data: {
      resourceRules,
    },
  }
}

describe('stores', () => {
  describe('authz', () => {
    const api = useApi()
    let authzStore
    let authnStore
    let mockGetSubjectRules

    beforeEach(() => {
      setActivePinia(createPinia())
      authzStore = useAuthzStore()
      authnStore = useAuthnStore()
      mockGetSubjectRules = vi.spyOn(api, 'getSubjectRules')
    })

    it('does not publish prepared rules until they are activated', async () => {
      mockGetSubjectRules
        .mockResolvedValueOnce(createRulesResponse([]))
        .mockResolvedValueOnce(createRulesResponse([]))

      await authzStore.fetchRules('garden-source')
      await authzStore.prepareRules('garden-target')

      expect(authzStore.namespace).toBe('garden-source')
      expect(authzStore.hasRulesForNamespace('garden-target')).toBe(true)

      authzStore.activateRules('garden-target')

      expect(authzStore.namespace).toBe('garden-target')
    })

    it('retains prepared Project rules when activating global rules', async () => {
      mockGetSubjectRules
        .mockResolvedValueOnce(createRulesResponse([]))
        .mockResolvedValueOnce(createRulesResponse([]))

      await authzStore.fetchRules('garden-source')
      await authzStore.prepareRules()
      authzStore.activateRules(undefined, 'garden-source')

      expect(authzStore.namespace).toBeNull()
      expect(authzStore.hasRulesForNamespace('garden-source')).toBe(true)
    })

    it('evaluates landscape access against prepared rules before activation', async () => {
      authnStore.user = { canListShootsAllNamespaces: true }
      mockGetSubjectRules
        .mockResolvedValueOnce(createRulesResponse([]))
        .mockResolvedValueOnce(createRulesResponse([{
          apiGroups: ['core.gardener.cloud'],
          resources: ['seeds'],
          verbs: ['list'],
        }]))

      await authzStore.fetchRules('garden-source')
      await authzStore.prepareRules()

      expect(authzStore.namespace).toBe('garden-source')
      expect(authzStore.canViewLandscape).toBe(false)
      expect(authzStore.canViewLandscapeForNamespace()).toBe(true)
    })

    it('checks deletion permission on bindings that reference a DNS Secret', async () => {
      const namespace = 'garden-test'
      const metadata = { name: 'dns', namespace }
      const secret = { kind: 'Secret', metadata }
      const credentialStore = useCredentialStore()
      mockGetSubjectRules.mockResolvedValueOnce(createRulesResponse([{
        apiGroups: [''],
        resources: ['secrets'],
        verbs: ['delete'],
        resourceNames: ['dns'],
      }]))
      await authzStore.fetchRules(namespace)

      const binding = {
        kind: 'CredentialsBinding',
        metadata: { name: 'binding', namespace },
      }
      credentialStore._setCredentials({
        credentialsBindings: [{ ...binding, credentialsRef: { kind: 'Secret', name: 'dns' } }],
      })
      expect(authzStore.canDeleteDnsCredential(secret)).toBe(false)

      credentialStore._setCredentials({
        credentialsBindings: [{ ...binding, credentialsRef: { kind: 'WorkloadIdentity', name: 'dns' } }],
      })
      expect(authzStore.canDeleteDnsCredential(secret)).toBe(true)
    })

    describe('canViewLandscape', () => {
      it('should return true when user can list seeds (SSRR) and list shoots cluster-wide (JWT)', async () => {
        authnStore.user = { canListShootsAllNamespaces: true }
        const rules = [{
          apiGroups: ['core.gardener.cloud'],
          resources: ['seeds'],
          verbs: ['list'],
        }]
        mockGetSubjectRules.mockResolvedValueOnce(createRulesResponse(rules))
        await authzStore.fetchRules()
        expect(authzStore.canViewLandscape).toBe(true)
      })

      it('should return false when user can list seeds but not shoots cluster-wide', async () => {
        authnStore.user = { canListShootsAllNamespaces: false }
        const rules = [{
          apiGroups: ['core.gardener.cloud'],
          resources: ['seeds'],
          verbs: ['list'],
        }]
        mockGetSubjectRules.mockResolvedValueOnce(createRulesResponse(rules))
        await authzStore.fetchRules()
        expect(authzStore.canViewLandscape).toBe(false)
      })

      it('should return false when user can list shoots cluster-wide but not seeds', async () => {
        authnStore.user = { canListShootsAllNamespaces: true }
        mockGetSubjectRules.mockResolvedValueOnce(createRulesResponse([]))
        await authzStore.fetchRules()
        expect(authzStore.canViewLandscape).toBe(false)
      })

      it('should return false when SSRR shows list shoots in namespace but JWT lacks cluster-wide', async () => {
        authnStore.user = { canListShootsAllNamespaces: false }
        const rules = [
          {
            apiGroups: ['core.gardener.cloud'],
            resources: ['seeds'],
            verbs: ['list'],
          },
          {
            apiGroups: ['core.gardener.cloud'],
            resources: ['shoots'],
            verbs: ['list'],
          },
        ]
        mockGetSubjectRules.mockResolvedValueOnce(createRulesResponse(rules))
        await authzStore.fetchRules('garden-foo')
        expect(authzStore.canViewLandscape).toBe(false)
      })

      it('should return false when seed stats are not accessible', async () => {
        authnStore.user = { canListShootsAllNamespaces: false }
        const gardenRules = [
          {
            apiGroups: ['seedmanagement.gardener.cloud'],
            resources: ['managedseeds'],
            verbs: ['get'],
          },
          {
            apiGroups: ['core.gardener.cloud'],
            resources: ['shoots'],
            verbs: ['get'],
          },
        ]

        mockGetSubjectRules.mockResolvedValueOnce(createRulesResponse(gardenRules))
        await authzStore.fetchGardenRules()

        expect(authzStore.canViewLandscape).toBe(false)
      })
    })
  })
})
