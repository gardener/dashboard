//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import {
  defineStore,
  acceptHMRUpdate,
} from 'pinia'
import {
  ref,
  computed,
} from 'vue'

import { useApi } from '@/composables/useApi'
import { bindingReferencesCredential } from '@/composables/credential/helper'

import { canI } from '@/utils'

import { useConfigStore } from './config'
import { useAuthnStore } from './authn'
import { useCredentialStore } from './credential'
import { useProjectStore } from './project'

const GARDEN_NAMESPACE = 'garden'

export const useAuthzStore = defineStore('authz', () => {
  const api = useApi()
  const authnStore = useAuthnStore()
  const configStore = useConfigStore()
  const projectStore = useProjectStore()

  const rulesMap = ref(new Map())
  const currentNamespace = ref(undefined)
  const rulesRequestIds = new Map()
  let rulesRequestId = 0

  function normalizeNamespace (namespace) {
    return namespace || null
  }

  const namespace = computed(() => {
    return currentNamespace.value
  })

  const status = computed(() => {
    return rulesMap.value.get(currentNamespace.value)
  })

  function statusForNamespace (namespace) {
    return rulesMap.value.get(normalizeNamespace(namespace))
  }

  function hasRulesForNamespace (namespace) {
    return rulesMap.value.has(normalizeNamespace(namespace))
  }

  function canCreateTerminalsForNamespace (namespace) {
    const status = statusForNamespace(namespace)
    return canI(status, 'create', 'dashboard.gardener.cloud', 'terminals')
  }

  function canGetCloudProviderCredentialsForNamespace (namespace) {
    const status = statusForNamespace(namespace)
    return canI(status, 'list', '', 'secrets') && canI(status, 'list', 'security.gardener.cloud', 'workloadidentities')
  }

  function canUseProjectTerminalShortcutsForNamespace (namespace) {
    return configStore.isProjectTerminalShortcutsEnabled &&
      canGetCloudProviderCredentialsForNamespace(namespace) &&
      canCreateTerminalsForNamespace(namespace)
  }

  const gardenStatus = computed(() => {
    return rulesMap.value.get(GARDEN_NAMESPACE)
  })

  const isGardenInitial = computed(() => {
    return !rulesMap.value.get(GARDEN_NAMESPACE)
  })

  const canCreateTerminals = computed(() => {
    return canCreateTerminalsForNamespace(currentNamespace.value)
  })

  const canCreateShoots = computed(() => {
    return canI(status.value, 'create', 'core.gardener.cloud', 'shoots')
  })

  const canPatchShoots = computed(() => {
    return canI(status.value, 'patch', 'core.gardener.cloud', 'shoots')
  })

  const canDeleteShoots = computed(() => {
    return canI(status.value, 'delete', 'core.gardener.cloud', 'shoots')
  })

  const canPatchShootsBinding = computed(() => {
    return canI(status.value, 'patch', 'core.gardener.cloud', 'shoots/binding')
  })

  const canGetCloudProviderCredentials = computed(() => {
    return canGetCloudProviderCredentialsForNamespace(currentNamespace.value)
  })

  function canAccessCredential (verb, kind, name) {
    switch (kind) {
      case 'Secret':
        return canI(status.value, verb, '', 'secrets', name)
      case 'SecretBinding':
        return canI(status.value, verb, 'core.gardener.cloud', 'secretbindings', name)
      case 'CredentialsBinding':
        return canI(status.value, verb, 'security.gardener.cloud', 'credentialsbindings', name)
      case 'WorkloadIdentity':
        return canI(status.value, verb, 'security.gardener.cloud', 'workloadidentities', name)
      default:
        return false
    }
  }

  function canCreateCredential (kind, vendorType) {
    return canAccessCredential('create', kind) &&
      (vendorType === 'dns' || canAccessCredential('create', 'CredentialsBinding'))
  }

  function canUpdateCredential (kind, name, { orphaned = false } = {}) {
    if (kind === 'Secret' && orphaned) {
      return canAccessCredential('get', kind, name) && canAccessCredential('create', kind)
    }

    // Saving a WorkloadIdentity reads the current object before updating it.
    return canAccessCredential('update', kind, name) &&
      (kind !== 'WorkloadIdentity' || canAccessCredential('get', kind, name))
  }

  function canDeleteDnsCredential (credential) {
    const kind = credential?.kind
    const name = credential?.metadata?.name
    const allowed = canAccessCredential('delete', kind, name)
    if (!allowed || kind !== 'Secret') {
      return allowed
    }

    // The DNS Secret delete endpoint also cleans up old Dashboard-created bindings.
    const { credentialsBindingList, secretBindingList } = useCredentialStore()
    const reference = { kind, name, namespace: credential.metadata?.namespace }
    return [...credentialsBindingList, ...secretBindingList]
      .filter(binding => bindingReferencesCredential(binding, reference))
      .every(binding => canAccessCredential('delete', binding.kind, binding.metadata.name))
  }

  function canDeleteCredentialBinding (kind, name) {
    return canAccessCredential('get', kind, name) && canAccessCredential('delete', kind, name)
  }

  function canMigrateSecretBinding (name) {
    return canAccessCredential('create', 'CredentialsBinding') && canAccessCredential('get', 'SecretBinding', name)
  }

  const canCreateShootsAdminkubeconfig = computed(() => {
    return canI(status.value, 'create', 'core.gardener.cloud', 'shoots/adminkubeconfig')
  })

  const canCreateShootsViewerkubeconfig = computed(() => {
    return canI(status.value, 'create', 'core.gardener.cloud', 'shoots/viewerkubeconfig')
  })

  const canCreateTokenRequest = computed(() => {
    return canI(status.value, 'create', '', 'serviceaccounts/token')
  })

  const canCreateServiceAccounts = computed(() => {
    return canI(status.value, 'create', '', 'serviceaccounts')
  })

  const canPatchServiceAccounts = computed(() => {
    return canI(status.value, 'patch', '', 'serviceaccounts')
  })

  const canDeleteServiceAccounts = computed(() => {
    return canI(status.value, 'delete', '', 'serviceaccounts')
  })

  const canCreateProject = computed(() => {
    return canI(status.value, 'create', 'core.gardener.cloud', 'projects')
  })

  function canCreateProjectForNamespace (namespace) {
    return canI(statusForNamespace(namespace), 'create', 'core.gardener.cloud', 'projects')
  }

  const canPatchProject = computed(() => {
    return canI(status.value, 'patch', 'core.gardener.cloud', 'projects', projectStore.projectName)
  })

  const canManageMembers = computed(() => {
    return canI(status.value, 'manage-members', 'core.gardener.cloud', 'projects', projectStore.projectName)
  })

  const canManageServiceAccountMembers = computed(() => {
    return canPatchProject.value || canManageMembers.value
  })

  const canDeleteProject = computed(() => {
    return canI(status.value, 'delete', 'core.gardener.cloud', 'projects', projectStore.projectName)
  })

  const canGetProjectTerminalShortcuts = computed(() => {
    return canGetCloudProviderCredentials.value
  })

  const canUseProjectTerminalShortcuts = computed(() => {
    return canUseProjectTerminalShortcutsForNamespace(currentNamespace.value)
  })

  const hasGardenTerminalAccess = computed(() => {
    return hasGardenTerminalAccessForNamespace(currentNamespace.value)
  })

  function hasGardenTerminalAccessForNamespace (namespace) {
    const status = statusForNamespace(namespace)
    return configStore.isTerminalEnabled &&
      canCreateTerminalsForNamespace(namespace) &&
      canI(status, 'patch', '', 'serviceaccounts') &&
      canI(status, 'create', '', 'serviceaccounts')
  }

  // Landscape-wide operator read views currently use the seed stats access
  // contract: list access to seeds plus cluster-wide list access to shoots.
  function canViewLandscapeForStatus (status) {
    // Seeds are cluster-scoped — SSRR is reliable.
    // Shoots are namespace-scoped — SSRR can't distinguish namespace-only from
    // cluster-wide access, so use JWT-based canListShootsAllNamespaces (via SSAR) instead.
    return canI(status, 'list', 'core.gardener.cloud', 'seeds') && authnStore.canListShootsAllNamespaces
  }

  function canViewLandscapeForNamespace (namespace) {
    return canViewLandscapeForStatus(statusForNamespace(namespace))
  }

  // Garden-namespace selectors
  const canGetManagedSeedAndShootInGarden = computed(() => {
    return canI(gardenStatus.value, 'get', 'seedmanagement.gardener.cloud', 'managedseeds') &&
      canI(gardenStatus.value, 'get', 'core.gardener.cloud', 'shoots')
  })

  const canViewLandscape = computed(() => {
    return canViewLandscapeForStatus(status.value)
  })

  const canCreateShootsAdminkubeconfigInGarden = computed(() => {
    return canI(gardenStatus.value, 'create', 'core.gardener.cloud', 'shoots/adminkubeconfig')
  })

  const canCreateShootsViewerkubeconfigInGarden = computed(() => {
    return canI(gardenStatus.value, 'create', 'core.gardener.cloud', 'shoots/viewerkubeconfig')
  })

  const canGetConfigMapsInGarden = computed(() => {
    return canI(gardenStatus.value, 'get', '', 'configmaps')
  })

  const canManageAnnouncement = computed(() => {
    return canI(gardenStatus.value, 'patch', '', 'configmaps', 'dashboard-announcements')
  })

  const hasControlPlaneTerminalAccess = computed(() => {
    return configStore.isTerminalEnabled &&
      canCreateTerminals.value &&
      canCreateShootsAdminkubeconfigInGarden.value
  })

  const hasShootTerminalAccess = computed(() => {
    return hasShootTerminalAccessForNamespace(currentNamespace.value)
  })

  function hasShootTerminalAccessForNamespace (namespace) {
    return configStore.isTerminalEnabled && canCreateTerminalsForNamespace(namespace)
  }

  async function getRules (namespace) {
    const body = { namespace }
    const response = await api.getSubjectRules(body)
    return response.data
  }

  async function prepareRules (namespace) {
    /**
     * The value of `currentNamespace` is:
     * - undefined if no rules have been fetched yet
     * - null if only cluster-scoped rules have been fetched
     * - a non-empty string if both cluster-scoped rules and the rules for the namespace have been fetched
     */
    namespace = normalizeNamespace(namespace)
    if (currentNamespace.value !== namespace) {
      const requestId = ++rulesRequestId
      rulesRequestIds.set(namespace, requestId)
      const data = await getRules(namespace)
      if (rulesRequestIds.get(namespace) === requestId) {
        rulesMap.value.set(namespace, data)
      }
    }
  }

  function activateRules (namespace, retainedNamespace) {
    namespace = normalizeNamespace(namespace)
    if (!rulesMap.value.has(namespace)) {
      return false
    }
    for (const key of rulesMap.value.keys()) {
      if (key !== GARDEN_NAMESPACE && key !== namespace && key !== retainedNamespace) {
        rulesMap.value.delete(key)
      }
    }
    currentNamespace.value = namespace
    return true
  }

  async function fetchRules (namespace) {
    await prepareRules(namespace)
    activateRules(namespace)
  }

  async function fetchGardenRules () {
    const data = await getRules(GARDEN_NAMESPACE)
    rulesMap.value.set(GARDEN_NAMESPACE, data)
  }

  // Unconditionally re-fetch rules for the current namespace.
  // Used after own-role changes (e.g. GMemberDialog) where the namespace
  // hasn't changed but the permissions have.
  async function refreshRules () {
    const namespace = currentNamespace.value
    const data = await getRules(namespace)
    setRules(namespace, data)
  }

  function setRules (namespace, data) {
    namespace = normalizeNamespace(namespace)
    rulesMap.value.set(namespace, data)
    activateRules(namespace)
  }

  // Test-only helper — production code should use fetchRules instead
  function _setNamespace (namespace) {
    currentNamespace.value = namespace
  }

  function $reset () {
    rulesMap.value = new Map()
    currentNamespace.value = undefined
    rulesRequestIds.clear()
  }

  return {
    namespace,
    _setNamespace,
    canCreateTerminals,
    canCreateShoots,
    canPatchShoots,
    canDeleteShoots,
    canPatchShootsBinding,
    canGetCloudProviderCredentials,
    canCreateCredential,
    canUpdateCredential,
    canDeleteDnsCredential,
    canDeleteCredentialBinding,
    canMigrateSecretBinding,
    canCreateShootsAdminkubeconfig,
    canCreateShootsViewerkubeconfig,
    canCreateTokenRequest,
    canCreateServiceAccounts,
    canPatchServiceAccounts,
    canDeleteServiceAccounts,
    canCreateProject,
    canCreateProjectForNamespace,
    canPatchProject,
    canDeleteProject,
    canManageMembers,
    canManageServiceAccountMembers,
    canGetProjectTerminalShortcuts,
    canUseProjectTerminalShortcuts,
    hasGardenTerminalAccess,
    hasGardenTerminalAccessForNamespace,
    hasControlPlaneTerminalAccess,
    hasShootTerminalAccess,
    hasShootTerminalAccessForNamespace,
    // Garden-namespace selectors
    canGetManagedSeedAndShootInGarden,
    canViewLandscape,
    canViewLandscapeForNamespace,
    canCreateShootsAdminkubeconfigInGarden,
    canCreateShootsViewerkubeconfigInGarden,
    canGetConfigMapsInGarden,
    canManageAnnouncement,
    isGardenInitial,
    hasRulesForNamespace,
    canGetCloudProviderCredentialsForNamespace,
    canUseProjectTerminalShortcutsForNamespace,
    prepareRules,
    activateRules,
    fetchRules,
    fetchGardenRules,
    refreshRules,
    $reset,
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useAuthzStore, import.meta.hot))
}
