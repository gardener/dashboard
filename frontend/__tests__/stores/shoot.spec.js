//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import {
  setActivePinia,
  createPinia,
} from 'pinia'

import { useAuthnStore } from '@/store/authn'
import { useAuthzStore } from '@/store/authz'
import { useShootStore } from '@/store/shoot'
import { useProjectStore } from '@/store/project'
import { useSocketStore } from '@/store/socket'
import { useConfigStore } from '@/store/config'
import { useTicketStore } from '@/store/ticket'

import { useApi } from '@/composables/useApi'

import cloneDeep from 'lodash/cloneDeep'
import map from 'lodash/map'
import find from 'lodash/find'

const globalSetImmediate = global.setImmediate

const noop = () => {}

describe('stores', () => {
  describe('shoot', () => {
    const notFound = Object.assign(new Error('Not found'), {
      response: {
        status: 404,
        data: {
          code: 404,
          message: 'Not found',
        },
      },
    })

    const api = useApi()
    let mockGetShoots
    /* eslint-disable no-unused-vars */
    let mockGetIssues
    let mockGetShoot
    let mockGetIssuesAndComments
    let mockGetShootInfo
    let mockEmitSubscribe
    let mockEmitUnsubscribe
    let mockSynchronize
    /* eslint-enable no-unused-vars */
    let authnStore
    let authzStore
    let projectStore
    let socketStore
    let configStore
    let ticketStore
    let shootStore

    const flushEvents = () => {
      shootStore.state.subscriptionEventHandler.flush?.()
      return new Promise(resolve => globalSetImmediate(resolve))
    }

    const shootList = [
      {
        metadata: {
          name: 'shoot2',
          namespace: 'foo',
          uid: '3',
        },
        spec: {
          creationTimestamp: '2020-01-01T20:00:00Z',
          kubernetes: {
            version: '1.0.0',
          },
          region: 'region1',
          provider: {
            type: 'infra1',
          },
          purpose: 'development',
        },
        status: {
          lastOperation: {
            progress: 100,
            state: 'Succeeded',
          },
          conditions: [
            {
              type: 'ObservabilityComponentsHealthy',
              status: 'True',
              lastTransitionTime: '2020-03-01T20:00:00Z',
            },
            {
              type: 'ControlPlaneHealthy',
              status: 'False',
              lastTransitionTime: '2020-01-01T20:00:00Z',
            },
          ],
        },
      },
      {
        metadata: {
          name: 'shoot1',
          namespace: 'foo',
          uid: '2',
        },
        spec: {
          creationTimestamp: '2020-02-01T20:00:00Z',
          kubernetes: {
            version: '1.1.0',
          },
          region: 'region1',
          provider: {
            type: 'infra2',
          },
          purpose: 'production',
        },
        status: {
          lastOperation: {
            progress: 90,
            state: 'Processing',
          },
          conditions: [
            {
              type: 'APIServerAvailable',
              status: 'False',
              lastTransitionTime: '2022-02-01T20:00:00Z',
            },
          ],
        },
      },
      {
        metadata: {
          name: 'shoot3',
          namespace: 'foo',
          uid: '1',
        },
        spec: {
          creationTimestamp: '2020-01-01T20:00:00Z',
          kubernetes: {
            version: '1.0.0',
          },
          region: 'region2',
          provider: {
            type: 'infra1',
          },
          purpose: 'development',
        },
        status: {
          lastOperation: {
            progress: 100,
            state: 'Succeeded',
          },
          lastErrors: [
            {
              description: 'bar',
            },
          ],
          conditions: [
            {
              type: 'APIServerAvailable',
              status: 'False',
              lastTransitionTime: '2022-01-01T20:00:00Z',
            },
          ],
        },
      },
    ]

    function setProjectData ({ shootCustomFields, ...data } = {}) {
      const annotations = {}
      if (shootCustomFields) {
        annotations['dashboard.gardener.cloud/shootCustomFields'] = JSON.stringify(shootCustomFields)
      }
      projectStore.list = [{
        metadata: {
          annotations,
        },
        spec: {
          namespace: 'foo',
        },
      }]
    }

    function createShoot ({
      name,
      uid,
      health,
      annotations,
      status = {},
    }) {
      return {
        metadata: {
          name,
          namespace: 'foo',
          uid,
          annotations,
          labels: {
            'shoot.gardener.cloud/status': health,
          },
        },
        spec: {
          provider: {},
        },
        status,
      }
    }

    function createIssue ({
      name,
      number,
      labels,
      state = 'open',
    }) {
      return {
        metadata: {
          name,
          number,
          projectName: 'foo',
          state,
          updated_at: '2026-01-01T00:00:00Z',
        },
        data: {
          labels: labels.map((label, index) => ({
            id: index + 1,
            name: label,
          })),
        },
      }
    }

    beforeEach(() => {
      setActivePinia(createPinia())

      mockGetShoots = vi.spyOn(api, 'getShoots').mockResolvedValue({
        data: {
          items: cloneDeep(shootList),
        },
      })
      mockGetIssues = vi.spyOn(api, 'getIssues').mockResolvedValue({
        data: {
          issues: [],
        },
      })
      mockGetShoot = vi.spyOn(api, 'getShoot').mockResolvedValue({
        data: cloneDeep(shootList[0]),
      })
      mockGetIssuesAndComments = vi.spyOn(api, 'getIssuesAndComments').mockResolvedValue({
        data: {
          issues: [],
          comments: [],
        },
      })
      mockGetShootInfo = vi.spyOn(api, 'getShootInfo').mockRejectedValue(notFound)

      authnStore = useAuthnStore()
      authnStore.user = {
        isAdmin: false,
        email: 'john.doe@example.org',
      }
      authzStore = useAuthzStore()
      authzStore._setNamespace('foo')
      projectStore = useProjectStore()
      setProjectData({
        shootCustomFields: [
          {
            name: 'Column uid',
            path: 'metadata.uid',
          },
        ],
      })
      socketStore = useSocketStore()
      configStore = useConfigStore()
      ticketStore = useTicketStore()
      shootStore = useShootStore()

      mockEmitSubscribe = vi.spyOn(socketStore, 'emitSubscribe').mockImplementation(noop)
      mockEmitUnsubscribe = vi.spyOn(socketStore, 'emitUnsubscribe').mockImplementation(noop)
      const getShoots = uids => map(uids, uid => {
        return find(shootList, ['metadata.uid', uid]) ?? {
          metadata: {
            name: `shoot${uid}`,
            namespace: 'foo',
            uid: `${uid}`,
          },
        }
      })
      mockSynchronize = vi.spyOn(socketStore, 'synchronize').mockImplementation((key, uids) => Promise.resolve(getShoots(uids)))
    })

    describe('#sortItems', () => {
      let items

      beforeEach(() => {
        items = cloneDeep(shootList)
      })

      it('should sort shoots by name', () => {
        const sortBy = [{ key: 'name', order: 'desc' }]
        const sortedShoots = shootStore.sortItems(items, sortBy)
        expect(map(sortedShoots, 'metadata.name')).toEqual(['shoot3', 'shoot2', 'shoot1'])
      })

      it('should sort shoots by purpose', () => {
        const sortBy = [{ key: 'purpose', order: 'desc' }]
        const sortedShoots = shootStore.sortItems(items, sortBy)
        expect(map(sortedShoots, 'metadata.name')).toEqual(['shoot2', 'shoot3', 'shoot1'])
      })

      it('should sort shoots by creationTimestamp', () => {
        const sortBy = [{ key: 'creationTimestamp', order: 'asc' }]
        const sortedShoots = shootStore.sortItems(items, sortBy)
        expect(map(sortedShoots, 'metadata.name')).toEqual(['shoot1', 'shoot2', 'shoot3'])
      })

      it('should sort shoots by kubernetes version', () => {
        const sortBy = [{ key: 'k8sVersion', order: 'asc' }]
        const sortedShoots = shootStore.sortItems(items, sortBy)
        expect(map(sortedShoots, 'metadata.name')).toEqual(['shoot2', 'shoot3', 'shoot1'])
      })

      it('should sort shoots by infrastructure', () => {
        const sortBy = [{
          key: 'infrastructure',
          order: 'desc',
        }]
        const sortedShoots = shootStore.sortItems(items, sortBy)
        expect(map(sortedShoots, 'metadata.name')).toEqual(['shoot1', 'shoot3', 'shoot2'])
      })

      it('should sort shoots by lastOperation (status)', () => {
        const sortBy = [{
          key: 'lastOperation',
          order: 'desc',
        }]
        const sortedShoots = shootStore.sortItems(items, sortBy)
        expect(map(sortedShoots, 'metadata.name')).toEqual(['shoot2', 'shoot1', 'shoot3'])
      })

      it('should sort shoots by readiness', () => {
        const sortBy = [{
          key: 'readiness',
          order: 'asc',
        }]
        const sortedShoots = shootStore.sortItems(items, sortBy)
        expect(map(sortedShoots, 'metadata.name')).toEqual(['shoot3', 'shoot1', 'shoot2'])
      })

      it('should sort shoots by custom column', () => {
        const sortBy = [{
          key: 'Z_columnUid',
          order: 'asc',
        }]
        const sortedShoots = shootStore.sortItems(items, sortBy)
        expect(map(sortedShoots, 'metadata.name')).toEqual(['shoot3', 'shoot1', 'shoot2'])
      })
    })

    describe('subscription initialization', () => {
      it('should mark store initialized and process events when initial single-shoot fetch returns 404', async () => {
        mockGetShoot.mockRejectedValueOnce(notFound)

        await expect(shootStore.subscribe({
          namespace: 'foo',
          name: 'missing',
        })).rejects.toThrow('Not found')

        expect(shootStore.isInitial).toBe(false)

        shootStore.handleEvent({
          type: 'ADDED',
          uid: '4',
        })
        await flushEvents()

        expect(mockSynchronize).toHaveBeenCalledWith('shoots', ['4'])
        expect(shootStore.shootByNamespaceAndName({
          namespace: 'foo',
          name: 'shoot4',
        })).toEqual(expect.objectContaining({
          metadata: expect.objectContaining({
            uid: '4',
          }),
        }))
      })

      it('should reset initialization when unsubscribing after an initial single-shoot 404', async () => {
        mockGetShoot.mockRejectedValueOnce(notFound)

        await expect(shootStore.subscribe({
          namespace: 'foo',
          name: 'missing',
        })).rejects.toThrow('Not found')

        expect(shootStore.isInitial).toBe(false)

        await shootStore.unsubscribe()

        expect(shootStore.isInitial).toBe(true)
      })

      it('should remain initial when the initial single-shoot fetch fails permanently', async () => {
        mockGetShoot.mockRejectedValueOnce(new Error('boom'))

        await expect(shootStore.subscribe({
          namespace: 'foo',
          name: 'broken',
        })).rejects.toThrow('boom')

        expect(shootStore.isInitial).toBe(true)

        shootStore.handleEvent({
          type: 'ADDED',
          uid: '4',
        })

        expect(mockSynchronize).not.toHaveBeenCalled()
      })
    })

    describe('focus mode', () => {
      let uid

      beforeEach(async () => {
        await shootStore.subscribe({ namespace: '_all' })
      })

      it('should mark no longer existing shoots as stale when shoot list is freezed', async () => {
        uid = shootStore.activeShoots[0].metadata.uid
        expect(shootStore.isShootActive(uid)).toBe(true)
        shootStore.handleEvent({
          type: 'DELETED',
          uid,
        })
        await flushEvents()
        expect(shootStore.activeShoots).toHaveLength(2)
        expect(shootStore.shootList).toHaveLength(2)
        expect(shootStore.isShootActive(uid)).toBe(false)
        expect(shootStore.staleShoots[uid]).toBeUndefined()

        shootStore.setFocusMode(true)

        uid = shootStore.activeShoots[0].metadata.uid
        expect(shootStore.isShootActive(uid)).toBe(true)
        shootStore.handleEvent({
          type: 'DELETED',
          uid,
        })
        await flushEvents()
        expect(shootStore.activeShoots).toHaveLength(1)
        expect(shootStore.shootList).toHaveLength(2)
        expect(shootStore.isShootActive(uid)).toBe(false)
        expect(shootStore.staleShoots[uid]).toBeDefined()
      })

      it('should not add new shoots to list when shoot list is freezed', async () => {
        uid = 4
        shootStore.setFocusMode(true)
        shootStore.handleEvent({
          type: 'ADDED',
          uid,
        })
        await flushEvents()
        expect(shootStore.activeShoots).toHaveLength(4)
        expect(shootStore.state.froozenUids).toHaveLength(3)
        expect(shootStore.shootList).toHaveLength(3)

        shootStore.setFocusMode(false)
        expect(shootStore.shootList).toHaveLength(4)

        shootStore.setFocusMode(true)
        expect(shootStore.shootList).toHaveLength(4)
      })

      it('should add and remove staleShoots', async () => {
        const shoot = shootList[1]
        uid = shoot.metadata.uid
        shootStore.setFocusMode(true)

        shootStore.handleEvent({
          type: 'DELETED',
          uid,
        })
        await flushEvents()
        expect(shootStore.staleShoots[uid]).toEqual(shoot)

        shootStore.handleEvent({
          type: 'ADDED',
          uid,
        })
        await flushEvents()
        expect(shootStore.staleShoots[uid]).toBeUndefined()
      })

      it('should receive items and update staleShoots', async () => {
        const deletedItem = shootList[0]
        const receivedItems = [shootList[0], shootList[1]]
        const missingItem = shootList[2]

        shootStore.setFocusMode(true)
        shootStore.handleEvent({
          type: 'DELETED',
          uid: deletedItem.metadata.uid,
        })
        await flushEvents()
        expect(shootStore.state.froozenUids).toHaveLength(3)
        expect(shootStore.staleShoots[deletedItem.metadata.uid]).toBeDefined()
        expect(shootStore.activeShoots).toHaveLength(2)
        expect(map(shootStore.activeShoots, 'metadata.name').sort()).toEqual([
          'shoot1',
          'shoot3',
        ])

        mockGetShoots.mockResolvedValueOnce({
          data: {
            items: cloneDeep(receivedItems),
          },
        })
        await shootStore.synchronize()

        expect(shootStore.state.froozenUids).toHaveLength(3)
        expect(shootStore.staleShoots[missingItem.metadata.uid]).toEqual(missingItem)
        expect(shootStore.staleShoots[deletedItem.metadata.uid]).toBeUndefined()
        expect(shootStore.activeShoots).toHaveLength(2)
        expect(map(shootStore.activeShoots, 'metadata.name').sort()).toEqual([
          'shoot1',
          'shoot2',
        ])
      })
    })

    describe('#subscribe', () => {
      it('should not clear and resubscribe when the subscription target is unchanged', async () => {
        const metadata = {
          namespace: 'foo',
          name: 'shoot2',
        }

        await shootStore.subscribe(metadata)

        expect(shootStore.shootByNamespaceAndName(metadata)).toEqual(expect.objectContaining({
          metadata: expect.objectContaining(metadata),
        }))

        vi.clearAllMocks()

        await shootStore.subscribe({ ...metadata })

        expect(mockEmitUnsubscribe).not.toHaveBeenCalled()
        expect(mockEmitSubscribe).not.toHaveBeenCalled()
        expect(mockGetShoot).not.toHaveBeenCalled()
        expect(shootStore.shootByNamespaceAndName(metadata)).toEqual(expect.objectContaining({
          metadata: expect.objectContaining(metadata),
        }))
      })

      it('should not resubscribe when list search changes without changing the server target', async () => {
        await shootStore.activateShootList({
          namespace: '_all',
          search: 'provider:aws',
        })
        shootStore.setFocusMode(true)
        const frozenUids = [...shootStore.state.froozenUids]

        vi.clearAllMocks()

        await shootStore.activateShootList({
          namespace: '_all',
          search: 'provider:gcp',
        })

        expect(shootStore.shootListContext).toEqual({
          namespace: '_all',
          search: 'provider:gcp',
        })
        expect(mockEmitUnsubscribe).not.toHaveBeenCalled()
        expect(mockEmitSubscribe).not.toHaveBeenCalled()
        expect(mockGetShoots).not.toHaveBeenCalled()
        expect(shootStore.focusMode).toBe(true)
        expect(shootStore.state.froozenUids).toEqual(frozenUids)
      })

      it('should exit focus mode when coalescing equal ShootList targets during replacement', async () => {
        await shootStore.activateShootList({
          namespace: '_all',
          search: 'provider:aws',
        })
        shootStore.setFocusMode(true)

        vi.clearAllMocks()

        let finishClose
        mockEmitUnsubscribe.mockImplementationOnce(() => new Promise(resolve => {
          finishClose = resolve
        }))

        const firstActivation = shootStore.activateShootList({
          namespace: '_all',
          search: 'health:unhealthy provider:aws',
        })
        expect(shootStore.focusMode).toBe(false)
        shootStore.setFocusMode(true)
        const secondActivation = shootStore.activateShootList({
          namespace: '_all',
          search: 'health:unhealthy provider:gcp',
        })

        expect(mockEmitUnsubscribe).toHaveBeenCalledTimes(1)
        expect(Object.keys(shootStore.state.shoots)).toHaveLength(shootList.length)
        expect(shootStore.focusMode).toBe(false)
        expect(shootStore.state.froozenUids).toEqual([])

        finishClose()
        await Promise.all([firstActivation, secondActivation])

        expect(mockGetShoots).toHaveBeenCalledTimes(1)
        expect(mockGetShoots).toHaveBeenCalledWith({
          namespace: '_all',
          labelSelector: 'shoot.gardener.cloud/status!=healthy',
        })
        expect(shootStore.shootListContext).toEqual({
          namespace: '_all',
          search: 'health:unhealthy provider:gcp',
        })
      })

      it('should keep generic list subscriptions unfiltered by the active ShootList search', async () => {
        await shootStore.activateShootList({
          namespace: '_all',
          search: 'health:unhealthy',
        })

        vi.clearAllMocks()

        await shootStore.subscribe({ namespace: '_all' })

        expect(mockGetShoots).toHaveBeenCalledWith({ namespace: '_all' })
        expect(mockEmitSubscribe).toHaveBeenCalledWith('shoots', { namespace: '_all' })
        expect(shootStore.subscription).toEqual({ namespace: '_all' })
        expect(Object.keys(shootStore.state.shoots)).toHaveLength(shootList.length)

        shootStore.handleEvent({
          type: 'ADDED',
          uid: '4',
        })
        await flushEvents()

        expect(shootStore.state.shoots['4']).toBeDefined()
      })

      it('should resubscribe when search query changes the subscription options', async () => {
        authzStore._setNamespace('_all')

        await shootStore.activateShootList({
          namespace: '_all',
          search: '',
        })

        expect(mockEmitSubscribe).toHaveBeenCalledWith('issues', {
          namespace: '_all',
        })
        expect(mockEmitSubscribe).toHaveBeenCalledWith('shoots', {
          namespace: '_all',
        })

        vi.clearAllMocks()

        await shootStore.activateShootList({
          namespace: '_all',
          search: 'health:unhealthy',
        })

        expect(mockEmitUnsubscribe).toHaveBeenCalledWith('shoots')
        expect(mockGetShoots).toHaveBeenCalledTimes(1)
        expect(mockEmitSubscribe).toHaveBeenCalledWith('shoots', {
          namespace: '_all',
          labelSelector: 'shoot.gardener.cloud/status!=healthy',
        })
      })

      it('should resubscribe without the unhealthy label selector when health search includes all shoots', async () => {
        authzStore._setNamespace('_all')

        await shootStore.activateShootList({
          namespace: '_all',
          search: 'health:unhealthy',
        })

        expect(mockGetShoots).toHaveBeenCalledWith({
          namespace: '_all',
          labelSelector: 'shoot.gardener.cloud/status!=healthy',
        })
        expect(mockEmitSubscribe).toHaveBeenCalledWith('shoots', {
          namespace: '_all',
          labelSelector: 'shoot.gardener.cloud/status!=healthy',
        })

        vi.clearAllMocks()

        await shootStore.activateShootList({
          namespace: '_all',
          search: 'health:any',
        })

        expect(mockEmitUnsubscribe).toHaveBeenCalledWith('shoots')
        expect(mockGetShoots).toHaveBeenCalledTimes(1)
        expect(mockGetShoots).toHaveBeenCalledWith({
          namespace: '_all',
        })
        expect(mockEmitSubscribe).toHaveBeenCalledWith('shoots', {
          namespace: '_all',
        })
      })

      it('should resubscribe with the unhealthy label selector when health search requests unhealthy shoots', async () => {
        authzStore._setNamespace('_all')

        await shootStore.activateShootList({
          namespace: '_all',
          search: '',
        })

        expect(mockEmitSubscribe).toHaveBeenCalledWith('shoots', {
          namespace: '_all',
        })

        vi.clearAllMocks()

        await shootStore.activateShootList({
          namespace: '_all',
          search: 'health:unhealthy',
        })

        expect(mockEmitUnsubscribe).toHaveBeenCalledWith('shoots')
        expect(mockGetShoots).toHaveBeenCalledTimes(1)
        expect(mockGetShoots).toHaveBeenCalledWith({
          namespace: '_all',
          labelSelector: 'shoot.gardener.cloud/status!=healthy',
        })
        expect(mockEmitSubscribe).toHaveBeenCalledWith('shoots', {
          namespace: '_all',
          labelSelector: 'shoot.gardener.cloud/status!=healthy',
        })
      })

      it('should use normalized health terms for subscription params', async () => {
        authzStore._setNamespace('_all')

        for (const search of ['health:unhealthy', '-health:healthy']) {
          await shootStore.unsubscribe()
          vi.clearAllMocks()

          await shootStore.activateShootList({
            namespace: '_all',
            search,
          })

          expect(mockEmitSubscribe).toHaveBeenCalledWith('shoots', {
            namespace: '_all',
            labelSelector: 'shoot.gardener.cloud/status!=healthy',
          })
        }
      })

      it('should keep multiple agreeing health terms and subscribe to unhealthy shoots', async () => {
        authzStore._setNamespace('_all')

        await shootStore.activateShootList({
          namespace: '_all',
          search: 'health:unhealthy -health:healthy',
        })

        expect(mockEmitSubscribe).toHaveBeenCalledWith('shoots', {
          namespace: '_all',
          labelSelector: 'shoot.gardener.cloud/status!=healthy',
        })
      })

      it('should not narrow the subscription for an excluded unknown health value', async () => {
        authzStore._setNamespace('_all')

        await shootStore.activateShootList({
          namespace: '_all',
          search: '-health:foo',
        })

        expect(mockEmitSubscribe).toHaveBeenCalledWith('shoots', {
          namespace: '_all',
        })
      })

      it('should let progressing search override the persisted progressing exclusion', () => {
        authzStore._setNamespace('_all')
        const progressingShoot = createShoot({ name: 'progressing-shoot', uid: 'progressing', health: 'progressing' })
        const unhealthyShoot = createShoot({ name: 'unhealthy-shoot', uid: 'unhealthy', health: 'unhealthy' })
        shootStore.receive([progressingShoot, unhealthyShoot])

        // Persisted prefs no longer drive the list — all shoots visible without a search query
        expect(map(shootStore.shootList, 'metadata.name')).toEqual(['progressing-shoot', 'unhealthy-shoot'])

        shootStore.setShootSearchQuery('progressing:false')

        // Search-driven filtering now hides progressing shoots from the active list
        expect(map(shootStore.shootList, 'metadata.name')).toEqual(['unhealthy-shoot'])

        const predicate = shootStore.searchItems('progressing:true')
        expect(map(shootStore.shootList.filter(predicate), 'metadata.name')).toEqual([])
      })

      it('should let operatorAction search override the persisted operator-action exclusion', () => {
        authzStore._setNamespace('_all')
        const operatorActionShoot = createShoot({ name: 'operator-action-shoot', uid: 'operator-action', health: 'unhealthy' })
        const userErrorShoot = createShoot({
          name: 'user-error-shoot',
          uid: 'user-error',
          health: 'unhealthy',
          status: {
            lastErrors: [{
              codes: ['ERR_CONFIGURATION_PROBLEM'],
            }],
          },
        })
        shootStore.receive([operatorActionShoot, userErrorShoot])

        // Persisted prefs no longer drive the list — all shoots visible without a search query
        expect(map(shootStore.shootList, 'metadata.name')).toEqual(['operator-action-shoot', 'user-error-shoot'])

        shootStore.setShootSearchQuery('operatorAction:true')

        // Search-driven filtering now hides non-operator-action shoots from the active list
        expect(map(shootStore.shootList, 'metadata.name')).toEqual(['operator-action-shoot'])

        const predicate = shootStore.searchItems('operatorAction:false')
        expect(map(shootStore.shootList.filter(predicate), 'metadata.name')).toEqual([])
      })

      it('should let operatorAction:any deactivate the persisted operator-action exclusion', () => {
        authzStore._setNamespace('_all')
        const operatorActionShoot = createShoot({ name: 'operator-action-shoot', uid: 'operator-action', health: 'unhealthy' })
        const userErrorShoot = createShoot({
          name: 'user-error-shoot',
          uid: 'user-error',
          health: 'unhealthy',
          status: {
            lastErrors: [{
              codes: ['ERR_CONFIGURATION_PROBLEM'],
            }],
          },
        })
        shootStore.receive([operatorActionShoot, userErrorShoot])

        shootStore.setShootSearchQuery('operatorAction:any')

        const predicate = shootStore.searchItems('operatorAction:any')
        expect(map(shootStore.shootList.filter(predicate), 'metadata.name')).toEqual([
          'operator-action-shoot',
          'user-error-shoot',
        ])
      })

      it('should let allTicketsIgnored search override the persisted all-tickets-ignored exclusion', () => {
        authzStore._setNamespace('_all')
        configStore.setConfiguration({
          ticket: {
            gitHubRepoUrl: 'https://github.com/org/repo',
            hideClustersWithLabels: ['ignore'],
          },
        })
        const ignoredTicketShoot = createShoot({ name: 'ignored-ticket-shoot', uid: 'ignored-ticket', health: 'unhealthy' })
        const visibleTicketShoot = createShoot({ name: 'visible-ticket-shoot', uid: 'visible-ticket', health: 'unhealthy' })
        ticketStore.receiveIssues([
          createIssue({
            name: 'ignored-ticket-shoot',
            number: 1,
            labels: ['ignore'],
          }),
          createIssue({
            name: 'visible-ticket-shoot',
            number: 2,
            labels: ['needs-attention'],
          }),
        ])
        shootStore.receive([ignoredTicketShoot, visibleTicketShoot])

        // Persisted prefs no longer drive the list — all shoots visible without a search query
        expect(map(shootStore.shootList, 'metadata.name')).toEqual(['ignored-ticket-shoot', 'visible-ticket-shoot'])

        shootStore.setShootSearchQuery('allTicketsIgnored:false')

        // Search-driven filtering now hides shoots with only ignored tickets
        expect(map(shootStore.shootList, 'metadata.name')).toEqual(['visible-ticket-shoot'])

        const predicate = shootStore.searchItems('allTicketsIgnored:true')
        expect(map(shootStore.shootList.filter(predicate), 'metadata.name')).toEqual([])
      })
    })
  })
})
