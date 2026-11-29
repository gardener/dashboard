//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import { useAppStore } from '@/store/app'
import { useAuthzStore } from '@/store/authz'
import { useAuthnStore } from '@/store/authn'
import { useProjectStore } from '@/store/project'
import { useConfigStore } from '@/store/config'
import { useCloudProfileStore } from '@/store/cloudProfile'
import { useGardenerExtensionStore } from '@/store/gardenerExtension'
import { useKubeconfigStore } from '@/store/kubeconfig'
import { useMemberStore } from '@/store/member'
import { useCredentialStore } from '@/store/credential'
import { useSeedStore } from '@/store/seed'
import { useManagedSeedStore } from '@/store/managedSeed'
import { useManagedSeedShootStore } from '@/store/managedSeedShoot'
import { useShootStore } from '@/store/shoot'
import { useTerminalStore } from '@/store/terminal'

import { useOpenMFP } from '@/composables/useOpenMFP'
import { useLogger } from '@/composables/useLogger'
import { isProjectPending } from '@/composables/useProjectItem'
import { useShootListFilters } from '@/composables/useShootListFilters'
import { useApi } from '@/composables/useApi'

import {
  getShootListContext,
  isShootListRoute,
  normalizeShootListRoute,
} from './shootList'

export function createGlobalBeforeGuards () {
  const logger = useLogger()
  const api = useApi()
  const appStore = useAppStore()
  const authnStore = useAuthnStore()
  const authzStore = useAuthzStore()
  const configStore = useConfigStore()
  const projectStore = useProjectStore()
  const cloudProfileStore = useCloudProfileStore()
  const seedStore = useSeedStore()
  const managedSeedStore = useManagedSeedStore()
  const managedSeedShootStore = useManagedSeedShootStore()
  const gardenerExtensionStore = useGardenerExtensionStore()
  const kubeconfigStore = useKubeconfigStore()

  function ensureUserAuthenticatedForNonPublicRoutes () {
    return async to => {
      const {
        meta = {},
        fullPath: redirectPath,
      } = to

      if (meta.public) {
        return true
      }

      await authnStore.$reset()

      if (!(await authnStore.isExpired())) {
        return true
      }

      const openMFP = useOpenMFP()
      const context = await openMFP.getLuigiContext()
      if (context) {
        logger.debug('Luigi context:', context)
      }
      const token = context?.token
      if (token) {
        try {
          await api.createTokenReview({ token })
          await authnStore.$reset()
          if (!(await authnStore.isExpired())) {
            return true
          }
        } catch (err) {
          logger.error('Luigi token review error: %s', err.message)
        }
      }

      const message = !authnStore.user
        ? 'User not found'
        : 'Session has expired'
      logger.info('%s --> Redirecting to login page', message)

      const query = redirectPath && redirectPath !== '/'
        ? { redirectPath }
        : undefined
      return {
        name: 'Login',
        query,
      }
    }
  }

  function ensureCommonDataLoaded () {
    return async to => {
      if (to.meta?.public) {
        return
      }

      try {
        // Load garden rules, then conditionally load managed seeds once resolved
        const gardenRulesAndManagedSeeds = async () => {
          await ensureGardenRulesLoaded(authzStore)
          if (authzStore.canGetManagedSeedAndShootInGarden) {
            await Promise.all([
              ensureManagedSeedsLoaded(managedSeedStore),
              ensureManagedSeedShootsLoaded(managedSeedShootStore),
            ])
          }
        }

        await Promise.all([
          ensureConfigLoaded(configStore),
          ensureProjectsLoaded(projectStore),
          ensureCloudProfilesLoaded(cloudProfileStore),
          ensureSeedsLoaded(seedStore),
          ensureGardenerExtensionsLoaded(gardenerExtensionStore),
          ensureKubeconfigLoaded(kubeconfigStore),
          gardenRulesAndManagedSeeds(),
        ])
      } catch (err) {
        appStore.setRouterError(err)
      }
    }
  }

  return [
    (to, from) => {
      appStore.loading = true
    },
    ensureUserAuthenticatedForNonPublicRoutes(),
    ensureCommonDataLoaded(),
  ]
}

export function createGlobalResolveGuards () {
  const logger = useLogger()
  const appStore = useAppStore()
  const authnStore = useAuthnStore()
  const authzStore = useAuthzStore()
  const projectStore = useProjectStore()
  const memberStore = useMemberStore()
  const credentialStore = useCredentialStore()
  const shootStore = useShootStore()
  const terminalStore = useTerminalStore()
  const { shootListFilters } = useShootListFilters()

  function applyShootListRouteDefaults () {
    return to => normalizeShootListRoute(to, shootListFilters.value)
  }

  function ensureDataLoaded () {
    return async to => {
      if (to.meta?.public) {
        shootStore.unsubscribeShoots()
        return
      }

      try {
        const { accountId } = useOpenMFP()
        const effectiveAccountId = accountId.value ?? to.query?.accountId
        const prepareRules = effectiveAccountId === undefined
          ? authzStore.prepareRules
          : namespace => authzStore.prepareRules(namespace, effectiveAccountId)
        let namespace = null
        if (to.name === 'AllClusters') {
          namespace = '_all'
        } else if (to.meta.projectScoped) {
          const project = projectStore.projectByRouteParams(to.params)
          if (isProjectPending(project)) {
            return { name: 'ProjectList', replace: true }
          }
          namespace = project?.spec.namespace
          if (!namespace) {
            const resource = to.params.namespace
              ? `namespace ${to.params.namespace}`
              : `Project ${to.params.projectName}`
            const message = `User ${authnStore.username} has no authorization for ${resource}`
            logger.error(message)
            throw Object.assign(new Error(message), {
              status: 403,
              reason: 'Forbidden',
            })
          }
        }
        to.meta.namespace = namespace
        const projectNavigationNamespace = to.meta.projectScoped
          ? undefined
          : projectStore.lastProject?.spec.namespace
        await Promise.all([
          prepareRules(namespace),
          projectNavigationNamespace && projectNavigationNamespace !== namespace
            ? prepareRules(projectNavigationNamespace)
            : undefined,
        ])

        if (namespace && namespace !== '_all' && !projectStore.namespaces.includes(namespace)) {
          authzStore.$reset()
          const message = `User ${authnStore.username} has no authorization for namespace ${namespace}`
          logger.error(message)
          throw Object.assign(new Error(message), {
            status: 403,
            reason: 'Forbidden',
          })
        }

        switch (to.name) {
          case 'Home':
          case 'ProjectList': {
            shootStore.unsubscribeShoots()
            await projectStore.fetchProjects()
            break
          }
          case 'Credentials':
          case 'Credential': {
            shootStore.subscribeShoots({ namespace })
            await credentialStore.fetchCredentials(namespace)
            break
          }
          case 'NewShoot':
          case 'NewShootEditor': {
            shootStore.subscribeShoots({ namespace })
            if (authzStore.canGetCloudProviderCredentialsForNamespace(namespace)) {
              await credentialStore.fetchCredentials(namespace)
            }
            break
          }
          case 'ShootList':
          case 'AllClusters': {
            const promises = []
            if (authzStore.canUseProjectTerminalShortcutsForNamespace(namespace)) {
              promises.push(terminalStore.ensureProjectTerminalShortcutsLoaded(namespace))
            }
            if (authzStore.canGetCloudProviderCredentialsForNamespace(namespace)) {
              promises.push(credentialStore.fetchCredentials(namespace))
            }
            await Promise.all(promises)
            break
          }
          case 'ShootItem':
          case 'ShootItemEditor':
          case 'ShootItemHibernationSettings':
          case 'ShootItemTerminal': {
            // shoot subscription and data retrieval is done in GShootItemPlaceholder
            break
          }
          case 'Members':
          case 'Administration': {
            shootStore.subscribeShoots({ namespace })
            await memberStore.fetchMembers(namespace)
            break
          }
          default: {
            shootStore.unsubscribeShoots()
            break
          }
        }
      } catch (err) {
        appStore.setRouterError(err)
      }
    }
  }

  return [
    applyShootListRouteDefaults(),
    ensureDataLoaded(),
  ]
}

export function createGlobalAfterHooks () {
  const appStore = useAppStore()
  const authzStore = useAuthzStore()
  const projectStore = useProjectStore()
  const shootStore = useShootStore()

  return [
    (to, from, failure) => {
      if (!failure) {
        if (to.meta?.public) {
          shootStore.deactivateShootList()
        } else {
          const namespace = to.meta.namespace
          const retainedNamespace = to.meta.projectScoped
            ? undefined
            : projectStore.lastProject?.spec.namespace
          authzStore.activateRules(namespace, retainedNamespace)
          if (to.meta.projectScoped) {
            projectStore.rememberProject(projectStore.projectNameByNamespace(namespace))
          }

          if (isShootListRoute(to)) {
            shootStore.activateShootList(getShootListContext(to))
          } else {
            shootStore.deactivateShootList()
          }
        }
      }
      appStore.loading = false
      appStore.fromRoute = from
    },
  ]
}

async function ensureConfigLoaded (store) {
  if (store.isInitial) {
    return store.fetchConfig()
  }
}

function ensureProjectsLoaded (store) {
  if (store.isInitial) {
    return store.fetchProjects()
  }
}

function ensureCloudProfilesLoaded (store) {
  if (store.isInitial) {
    return store.fetchCloudProfiles()
  }
}

function ensureSeedsLoaded (store) {
  if (store.isInitial) {
    return store.fetchSeeds()
  }
}

function ensureManagedSeedsLoaded (store) {
  if (store.isInitial) {
    return store.fetchManagedSeeds()
  }
}

function ensureManagedSeedShootsLoaded (store) {
  if (store.isInitial) {
    return store.fetchManagedSeedShoots()
  }
}

function ensureGardenerExtensionsLoaded (store) {
  if (store.isInitial) {
    return store.fetchGardenerExtensions()
  }
}

function ensureKubeconfigLoaded (store) {
  if (store.isInitial) {
    return store.fetchKubeconfig()
  }
}

function ensureGardenRulesLoaded (store) {
  if (store.isGardenInitial) {
    return store.fetchGardenRules()
  }
}
