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
import { useBrowserLocation } from '@vueuse/core'

import { useSocketStore } from '@/store/socket'
import { getBackoffDuration } from '@/store/socket/helper'

import { useApi } from '@/composables/useApi'
import { useLogger } from '@/composables/useLogger'

import { isValidMaintenanceHours } from '@/utils'
import knownInfraVendors from '@/data/vendors/infra'
import knownDNSVendors from '@/data/vendors/dns'
import knownMachineImageVendors from '@/data/vendors/machineImage'

import map from 'lodash/map'
import get from 'lodash/get'
import isEmpty from 'lodash/isEmpty'
import find from 'lodash/find'
import uniq from 'lodash/uniq'
import pick from 'lodash/pick'
import filter from 'lodash/filter'
import sortBy from 'lodash/sortBy'

const logger = useLogger()

const maxAnnouncementRetries = 3
const announcementBackoff = {
  min: 1000,
  max: 20_000,
  factor: 2,
  jitter: 0.5,
}

const configurableVendorProperties = [
  'displayName',
  'weight',
  'icon',
  'hidden',
]

const wellKnownConditions = {
  APIServerAvailable: {
    name: 'API Server',
    shortName: 'API',
    description: 'Indicates whether the shoot\'s kube-apiserver is healthy and available. If this is in error state then no interaction with the cluster is possible. The workload running on the cluster is most likely not affected.',
    sortOrder: '0',
  },
  ControlPlaneHealthy: {
    name: 'Control Plane',
    shortName: 'CP',
    description: 'Indicates whether all control plane components are up and running.',
    showLandscapeViewerOnly: true,
    sortOrder: '1',
  },
  SystemComponentsHealthy: {
    name: 'System Components',
    shortName: 'SC',
    description: 'Indicates whether all system components in the kube-system namespace are up and running. Gardener manages these system components and should automatically take care that the components become healthy again.',
    sortOrder: '2',
  },
  EveryNodeReady: {
    name: 'Nodes',
    shortName: 'N',
    description: 'Indicates whether all worker nodes are healthy, at their desired Kubernetes and OS versions, and present in the expected number. Often transiently unhealthy during node rollouts, scaling, or maintenance. A persistent error usually means nodes failed to join or turn ready, a rollout is stuck, or nodes are under resource pressure - which can disrupt their workloads.',
    sortOrder: '3',
  },
  ObservabilityComponentsHealthy: {
    name: 'Observability Components',
    shortName: 'OC',
    description: 'Indicates whether all observability components like Prometheus, Vali, Plutono, etc. are up and running. Gardener manages these system components and should automatically take care that the components become healthy again.',
    sortOrder: '4',
  },
  MaintenancePreconditionsSatisfied: {
    name: 'Maintenance Preconditions Satisfied',
    shortName: 'M',
    description: 'Indicates whether Gardener is able to perform required actions during maintenance. If you do not resolve this issue your cluster will eventually turn into an error state.',
    sortOrder: '5',
  },
  HibernationPossible: {
    name: 'Hibernation Preconditions Satisfied',
    shortName: 'H',
    description: 'Indicates whether Gardener is able to hibernate this cluster. If you do not resolve this issue your hibernation schedule may not have any effect.',
    sortOrder: '6',
  },
  BackupBucketsReady: {
    name: 'Seed Backup Buckets',
    shortName: 'BB',
    description: 'Indicates that associated BackupBuckets are ready.',
    sortOrder: '7',
  },
  ExtensionsReady: {
    name: 'Seed Extensions',
    shortName: 'E',
    description: 'Indicates that the extensions are ready.',
    sortOrder: '8',
  },
  GardenletReady: {
    name: 'Seed Gardenlet',
    shortName: 'G',
    description: 'Indicates that the Gardenlet is ready.',
    sortOrder: '9',
  },
  SeedSystemComponentsHealthy: {
    name: 'Seed System Components',
    shortName: 'SSC',
    description: 'Indicates the system components health',
    sortOrder: '10',
  },
  CRDsWithProblematicConversionWebhooks: {
    name: 'CRDs with Problematic Conversion Webhooks',
    shortName: 'CRD',
    description: 'Indicates that there is at least one CustomResourceDefinition in the cluster which has multiple stored versions and a conversion webhook configured. This could break the reconciliation flow of a Shoot cluster in some cases.',
    sortOrder: '11',
  },
  CACertificateValiditiesAcceptable: {
    name: 'CA Certificate Validities',
    shortName: 'CA',
    description: 'Indicates that there is at least one CA certificate which expires in less than 1 year. A credentials rotation operation should be considered.',
    sortOrder: '12',
  },
  DualStackNodesMigrationReady: {
    name: 'Dual Stack Nodes Migration Ready',
    shortName: 'DSNM',
    description: 'Indicates that the nodes of a shoot are ready for dual-stack migration of the cluster. If this is in error state, the nodes need to be rolled before the migration can continue. This error is expected at the beginning of the migration process and does not require immediate user action.',
    sortOrder: '13',
  },
}

export function getCondition (type) {
  if (type in wellKnownConditions) {
    return get(wellKnownConditions, [type])
  }

  let name = ''
  let shortName = ''
  const words = type
    .replace(/(Available|Healthy|Ready|Availability)$/, '')
    // Cannot use lookbehind regex as not supported by all browsers (e.g. Safari)
    // therefore need to do it in two steps
    .replace(/([a-z])([A-Z])/g, '$1 $2') // split before new words
    .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')// split after uppercase only words
    .split(' ')

  for (const word of words) {
    if (name) {
      name += ' '
    }
    name += word
    shortName += word[0]
  }
  return {
    name,
    shortName,
    sortOrder: shortName,
  }
}

export const useConfigStore = defineStore('config', () => {
  const api = useApi()
  const browserLocation = useBrowserLocation()

  const state = ref(null)
  const announcement = ref(null)
  let synchronizingAnnouncement = false
  let announcementRefreshRequested = false

  const isInitial = computed(() => {
    return state.value === null
  })

  const avatarSource = computed(() => {
    return state.value?.avatarSource
  })

  const accessRestriction = computed(() => {
    return state.value?.accessRestriction
  })

  const sla = computed(() => {
    return state.value?.sla ?? {}
  })

  const costObject = computed(() => {
    return state.value?.costObject
  })

  const features = computed(() => {
    return state.value?.features
  })

  const experimental = computed(() => {
    return state.value?.experimental
  })

  const grantTypes = computed(() => {
    return state.value?.grantTypes ?? ['auto', 'authcode', 'device-code']
  })

  const knownConditions = computed(() => {
    return state.value?.knownConditions
  })

  const allKnownConditions = computed(() => {
    return {
      ...wellKnownConditions,
      ...knownConditions.value,
    }
  })

  const resourceQuotaHelp = computed(() => {
    return state.value?.resourceQuotaHelp
  })

  const themes = computed(() => {
    return state.value?.themes
  })

  const branding = computed(() => {
    const branding = {
      productLogoUrl: '/static/assets/logo.svg',
      productName: 'Gardener',
      productTitleSuperscript: appVersion.value,
      productSlogan: 'Universal Kubernetes at Scale',
      ...state.value?.branding,
    }
    if (branding.productTitle === undefined) {
      branding.productTitle = branding.productName
    }
    return branding
  })

  const configInfraVendors = computed(() => {
    const vendors = branding.value.infraVendors
    if (vendors && Array.isArray(vendors)) {
      return vendors
    }
    return []
  })

  const configDNSVendors = computed(() => {
    const vendors = branding.value.dnsVendors
    if (vendors && Array.isArray(vendors)) {
      return vendors
    }
    return []
  })

  const configMachineImageVendors = computed(() => {
    const vendors = branding.value.machineImageVendors
    if (vendors && Array.isArray(vendors)) {
      return vendors
    }
    return []
  })

  const configVendors = computed(() => ({
    infra: configInfraVendors.value,
    dns: configDNSVendors.value,
    machineImage: configMachineImageVendors.value,
  }))

  const terminal = computed(() => {
    return state.value?.terminal
  })

  const terminalShortcuts = computed(() => {
    return terminal.value?.shortcuts
  })

  const ticket = computed(() => {
    return state.value?.ticket
  })

  const vendorHints = computed(() => {
    return state.value?.vendorHints ?? []
  })

  const helpMenuItems = computed(() => {
    return state.value?.helpMenuItems ?? []
  })

  const externalTools = computed(() => {
    return state.value?.externalTools ?? []
  })

  const shootDefaults = computed(() => {
    return state.value?.shootDefaults ?? {}
  })

  const controlPlaneHighAvailabilityHelp = computed(() => {
    return shootDefaults.value.controlPlaneHighAvailabilityHelp ?? state.value?.controlPlaneHighAvailabilityHelp
  })

  const defaultHibernationSchedule = computed(() => {
    return shootDefaults.value.hibernationSchedule ?? state.value?.defaultHibernationSchedule
  })

  const defaultNodesCIDR = computed(() => {
    return shootDefaults.value.nodesCIDR ?? state.value?.defaultNodesCIDR ?? '10.250.0.0/16'
  })

  const defaultPurposes = computed(() => {
    return shootDefaults.value.purposes ?? ['evaluation', 'development', 'testing', 'production']
  })

  const defaultWorkerlessCluster = computed(() => {
    return shootDefaults.value.workerlessCluster ?? false
  })

  const defaultNetworkingType = computed(() => {
    return shootDefaults.value.networkingType
  })

  const defaultFloatingPool = computed(() => {
    return shootDefaults.value.floatingPool
  })

  const defaultLoadBalancerProvider = computed(() => {
    return shootDefaults.value.loadBalancerProvider ?? shootDefaults.value.loadbalancerProvider
  })

  const defaultControlPlaneHighAvailability = computed(() => {
    return shootDefaults.value.controlPlaneHighAvailability ?? false
  })

  const defaultContainerRuntime = computed(() => {
    return shootDefaults.value.containerRuntime
  })

  const defaultAutoscalerMin = computed(() => {
    return shootDefaults.value.autoscalerMin ?? 1
  })

  const defaultAutoscalerMax = computed(() => {
    return shootDefaults.value.autoscalerMax ?? 2
  })

  const defaultMaxSurge = computed(() => {
    return shootDefaults.value.maxSurge ?? 1
  })

  const defaultZonesSelectAll = computed(() => {
    return shootDefaults.value.zonesSelectAll ?? false
  })

  const defaultMaintenanceHours = computed(() => {
    const maintenanceHours = shootDefaults.value.maintenanceHours
    return isValidMaintenanceHours(maintenanceHours)
      ? maintenanceHours
      : ['22', '23', '00', '01', '02', '03', '04', '05']
  })

  const defaultMaintenanceWindowSizeMinutes = computed(() => {
    return shootDefaults.value.maintenanceWindowSizeMinutes ?? 60
  })

  const defaultAutoUpdateOS = computed(() => {
    return shootDefaults.value.autoUpdateOS ?? true
  })

  const defaultAutoUpdateKubernetes = computed(() => {
    return shootDefaults.value.autoUpdateKubernetes ?? true
  })

  const shootAdminKubeconfig = computed(() => {
    return state.value?.shootAdminKubeconfig
  })

  const apiServerUrl = computed(() => {
    return state.value?.apiServerUrl ?? browserLocation.value.origin
  })

  const clusterIdentity = computed(() => {
    return state.value?.clusterIdentity
  })

  const seedCandidateDeterminationStrategy = computed(() => {
    return state.value?.seedCandidateDeterminationStrategy
  })

  const serviceAccountDefaultTokenExpiration = computed(() => {
    return state.value?.serviceAccountDefaultTokenExpiration ?? 0
  })

  const isTerminalEnabled = computed(() => {
    return features.value?.terminalEnabled === true
  })

  const isProjectTerminalShortcutsEnabled = computed(() => {
    return features.value?.projectTerminalShortcutsEnabled === true
  })

  const isShootForceDeletionEnabled = computed(() => {
    return features.value?.shootForceDeletionEnabled === true
  })

  const isOidcObservabilityUrlsEnabled = computed(() => {
    return features.value?.oidcObservabilityUrlsEnabled === true
  })

  const throttleDelayPerCluster = computed(() => {
    return experimental.value?.throttleDelayPerCluster ?? 10
  })

  const costObjectsSettings = computed(() => {
    const costObjects = state.value?.costObjects
    if (!costObjects) {
      return undefined
    }

    return map(costObjects, costObject => {
      const type = costObject.type || ''
      const title = costObject.title || ''
      const description = costObject.description || ''
      const regex = costObject.regex
      const errorMessage = costObject.errorMessage

      return {
        type,
        regex,
        title,
        description,
        errorMessage,
      }
    })
  })

  const appVersion = computed(() => {
    return state.value?.appVersion ?? import.meta.env.VITE_APP_VERSION
  })

  const resourceQuotaHelpText = computed(() => {
    return resourceQuotaHelp.value?.text
  })

  const controlPlaneHighAvailabilityHelpText = computed(() => {
    return controlPlaneHighAvailabilityHelp.value?.text
  })

  const unreachableSeeds = computed(() => {
    return state.value?.unreachableSeeds
  })

  async function fetchConfig () {
    const response = await api.getConfiguration()
    setConfiguration({
      themes: {},
      ...response.data,
    })
    fetchAnnouncement()
  }

  async function fetchAnnouncement () {
    try {
      const response = await api.getAnnouncement()
      if (announcement.value === null) {
        setAnnouncement(response.data)
      }
    } catch (err) {
      logger.error('Failed to fetch dashboard announcement: %s', err.message)
    }
  }

  function setConfiguration (value) {
    state.value = value
  }

  function setAnnouncement (value) {
    announcement.value = value
  }

  async function requestAnnouncement (retries = 0) {
    const socketStore = useSocketStore()
    try {
      return await socketStore.synchronize('announcements', ['dashboard-announcements'])
    } catch (err) {
      if (retries >= maxAnnouncementRetries || !socketStore.connected) {
        throw err
      }
      logger.warn('Retrying dashboard announcement synchronization: %s', err.message)
      const delay = getBackoffDuration({ ...announcementBackoff, attempts: retries })
      await new Promise(resolve => setTimeout(resolve, delay))
      return requestAnnouncement(retries + 1)
    }
  }

  async function synchronizeAnnouncement () {
    announcementRefreshRequested = true
    if (synchronizingAnnouncement) {
      return
    }
    synchronizingAnnouncement = true
    try {
      while (announcementRefreshRequested) {
        announcementRefreshRequested = false
        try {
          const items = await requestAnnouncement()
          setAnnouncement(items[0])
        } catch (err) {
          logger.error('Failed to synchronize dashboard announcement: %s', err.message)
        }
      }
    } finally {
      synchronizingAnnouncement = false
    }
  }

  async function saveAnnouncement (body) {
    const response = await api.patchAnnouncement(body)
    // The save response never updates the banner; only synchronized snapshots do.
    return response.data
  }

  async function $reset () {
    state.value = null
    announcement.value = null
  }

  function purposeRequiresHibernationSchedule (purpose) {
    if (defaultHibernationSchedule.value) {
      if (!purpose) {
        return true
      }
      return !!get(defaultHibernationSchedule.value, [purpose], false)
    }
    return false
  }

  function isShootHasNoHibernationScheduleWarning (shoot) {
    const purpose = get(shoot, ['spec', 'purpose'])
    const annotations = get(shoot, ['metadata', 'annotations'], {})
    if (purposeRequiresHibernationSchedule(purpose)) {
      const hasNoScheduleFlag = annotations['dashboard.gardener.cloud/no-hibernation-schedule'] === 'true' || annotations['dashboard.garden.sapcloud.io/no-hibernation-schedule'] === 'true'
      if (!hasNoScheduleFlag && isEmpty(get(shoot, ['spec', 'hibernation', 'schedules']))) {
        return true
      }
    }
    return false
  }

  function conditionForType (type) {
    const condition = get(allKnownConditions.value, [type])
    if (condition) {
      return condition
    }
    // Fallback: generate condition dynamically
    return getCondition(type)
  }

  const knownVendors = {
    infra: knownInfraVendors,
    dns: knownDNSVendors,
    machineImage: knownMachineImageVendors,
  }

  const vendorTypes = computed(() => {
    return new Set([
      ...Object.keys(knownVendors),
      ...Object.keys(configVendors.value),
    ])
  })

  const vendorDetailsMap = computed(() => {
    const detailsMap = new Map()

    for (const type of vendorTypes.value) {
      const detailsByName = new Map()
      const knownArr = get(knownVendors, [type], [])
      const confArr = get(configVendors.value, [type], [])

      const names = new Set([
        ...map(knownArr, 'name'),
        ...map(confArr, 'name'),
      ])

      for (const name of names) {
        const knownVendor = find(knownArr, ['name', name])
        const configuredVendor = find(confArr, ['name', name])

        detailsByName.set(name, {
          weight: Number.MAX_SAFE_INTEGER,
          ...knownVendor,
          ...pick(configuredVendor, configurableVendorProperties),
          type,
          name,
        })
      }

      detailsMap.set(type, detailsByName)
    }

    return detailsMap
  })

  function vendorDetails ({ type, name }) {
    const vendor = vendorDetailsMap.value.get(type)?.get(name)
    if (vendor) {
      return vendor
    }

    logger.warn(`VendorDetails: No vendor found for type='${type}' name='${name}'`)

    return {
      type,
      name,
      weight: Number.MAX_SAFE_INTEGER,
    }
  }

  function vendorDisplayName ({ type, name }) {
    return get(vendorDetails({ type, name }), ['displayName'], name)
  }

  const dnsProviderTypesList = computed(() => {
    return uniq([
      ...map(knownDNSVendors, 'name'),
      ...map(configDNSVendors.value, 'name'),
    ])
  })

  const sortedDnsProviderTypeList = computed(() => {
    const dnsProviderVendors = map(dnsProviderTypesList.value, name => vendorDetails({ type: 'dns', name }))
    const visibleDnsProviderVendors = filter(dnsProviderVendors, vendor => !vendor.hidden)
    const sortedVisibleDnsVendors = sortBy(visibleDnsProviderVendors, 'weight')
    return map(sortedVisibleDnsVendors, 'name')
  })

  return {
    isInitial,
    appVersion,
    avatarSource,
    accessRestriction,
    sla,
    costObject,
    features,
    grantTypes,
    knownConditions,
    resourceQuotaHelp,
    resourceQuotaHelpText,
    controlPlaneHighAvailabilityHelp,
    controlPlaneHighAvailabilityHelpText,
    defaultHibernationSchedule,
    themes,
    branding,
    terminal,
    terminalShortcuts,
    ticket,
    vendorHints,
    helpMenuItems,
    externalTools,
    defaultAutoUpdateKubernetes,
    defaultAutoUpdateOS,
    defaultAutoscalerMax,
    defaultAutoscalerMin,
    defaultContainerRuntime,
    defaultControlPlaneHighAvailability,
    defaultFloatingPool,
    defaultLoadBalancerProvider,
    defaultMaintenanceHours,
    defaultMaintenanceWindowSizeMinutes,
    defaultMaxSurge,
    defaultNetworkingType,
    defaultNodesCIDR,
    defaultPurposes,
    defaultWorkerlessCluster,
    defaultZonesSelectAll,
    shootAdminKubeconfig,
    apiServerUrl,
    clusterIdentity,
    seedCandidateDeterminationStrategy,
    serviceAccountDefaultTokenExpiration,
    isTerminalEnabled,
    isProjectTerminalShortcutsEnabled,
    isShootForceDeletionEnabled,
    isOidcObservabilityUrlsEnabled,
    throttleDelayPerCluster,
    costObjectsSettings,
    sortedDnsProviderTypeList,
    unreachableSeeds,
    purposeRequiresHibernationSchedule,
    isShootHasNoHibernationScheduleWarning,
    fetchConfig,
    setAnnouncement,
    synchronizeAnnouncement,
    saveAnnouncement,
    announcement,
    setConfiguration,
    conditionForType,
    vendorDetails,
    vendorDisplayName,
    $reset,
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useConfigStore, import.meta.hot))
}
