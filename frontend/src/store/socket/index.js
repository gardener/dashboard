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
  computed,
  reactive,
  markRaw,
  watch,
} from 'vue'

import { useLogger } from '@/composables/useLogger'

import { createError } from '@/utils/errors'

import { useAuthnStore } from '../authn'
import { useShootStore } from '../shoot'
import { useTicketStore } from '../ticket'
import { useProjectStore } from '../project'
import { useSeedStore } from '../seed'
import { useSeedStatStore } from '../seedStat'
import { useManagedSeedStore } from '../managedSeed'
import { useManagedSeedShootStore } from '../managedSeedShoot'
import { useConfigStore } from '../config'

import { createSocket } from './helper'

const acknowledgementTimeout = 60_000

export const useSocketStore = defineStore('socket', () => {
  const logger = useLogger()

  const authnStore = useAuthnStore()
  const shootStore = useShootStore()
  const ticketStore = useTicketStore()
  const projectStore = useProjectStore()
  const seedStore = useSeedStore()
  const seedStatStore = useSeedStatStore()
  const managedSeedStore = useManagedSeedStore()
  const managedSeedShootStore = useManagedSeedShootStore()
  const configStore = useConfigStore()

  const state = reactive({
    id: null,
    readyState: 'closed',
    active: false,
    connected: false,
    reason: null,
    error: null,
    backoff: {
      min: 1000,
      max: 5000,
      factor: 2,
      jitter: 0.5,
      attempts: 0,
    },
  })

  const synchronizing = new Map([
    ['shoots', false],
    ['projects', false],
    ['announcements', false],
    ['seeds', false],
    ['seedstats', false],
    ['managedseeds', false],
    ['managedseed-shoots', false],
  ])

  const socket = createSocket(state, {
    logger,
    authnStore,
    shootStore,
    ticketStore,
    projectStore,
    seedStore,
    seedStatStore,
    managedSeedStore,
    managedSeedShootStore,
    configStore,
  })

  const id = computed(() => {
    return state.id
  })

  const readyState = computed(() => {
    return state.readyState
  })

  const active = computed(() => {
    return state.active || state.backoff.attempts > 0
  })

  const connected = computed(() => {
    return state.connected
  })

  const reason = computed(() => {
    return state.reason
  })

  const error = computed(() => {
    return state.error
  })

  // mutations
  function connect () {
    if (!socket.connected) {
      socket.connect()
    }
  }

  function disconnect () {
    socket.disconnect()
  }

  async function emitSubscribe (key, options) {
    if (!socket.connected) {
      return
    }
    const {
      statusCode = 500,
      message = `Failed to subscribe ${key}`,
    } = await socket.timeout(acknowledgementTimeout).emitWithAck('subscribe', key, options)
    if (statusCode !== 200) {
      logger.debug('Subscribe Error: %s', message)
      throw createError(statusCode, message, {
        name: 'SubscribeError',
      })
    }
  }

  async function emitUnsubscribe (key) {
    if (!socket.connected) {
      return
    }
    const {
      statusCode = 500,
      message = `Failed to unsubscribe ${key}`,
    } = await socket.timeout(acknowledgementTimeout).emitWithAck('unsubscribe', key)
    if (statusCode !== 200) {
      logger.debug('Unsubscribe Error: %s', message)
      throw createError(statusCode, message, {
        name: 'UnsubscribeError',
      })
    }
  }

  async function synchronize (key, uids, options) {
    if (!uids.length) {
      return []
    }
    if (synchronizing.get(key)) {
      throw createError(429, 'Synchronization is still in progress', { name: 'TooManyRequests' })
    }
    synchronizing.set(key, true)
    try {
      const {
        statusCode = 500,
        name = 'InternalError',
        message = `Failed to synchronize ${key}`,
        items = [],
      } = await socket.timeout(acknowledgementTimeout).emitWithAck('synchronize', key, uids, options)
      if (statusCode === 200) {
        return items
      }
      throw createError(statusCode, message, { name })
    } finally {
      synchronizing.set(key, false)
    }
  }

  watch(
    () => authnStore.user,
    async (value, oldValue, onCleanup) => {
      let cancelled = false
      onCleanup(() => {
        cancelled = true
      })
      const expired = await authnStore.isExpired()
      if (cancelled) {
        return
      }
      if (expired) {
        disconnect()
      } else {
        connect()
      }
    },
  )

  return {
    socket: markRaw(socket),
    id,
    readyState,
    active,
    connected,
    reason,
    error,
    connect,
    disconnect,
    emitSubscribe,
    emitUnsubscribe,
    synchronize,
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useSocketStore, import.meta.hot))
}
