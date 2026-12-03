//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import { vi } from 'vitest'
import { camelCase } from 'lodash-es'
import http2 from 'http2'
import { mix } from 'mixwith'
import { V1, V1Alpha1, V1Beta1, CoreGroup, NamedGroup, NamespaceScoped, ClusterScoped, Readable, Observable, Writable } from '../lib/mixins.js'
import { PatchType } from '../lib/util.js'
import { Informer } from '../lib/cache/index.js'
import { http } from '../lib/symbols.js'
const { HTTP2_HEADER_CONTENT_TYPE } = http2.constants

describe('kube-client', () => {
  describe('mixins', () => {
    const testOptions = {
      foo: 'bar',
    }
    const dryRunOptions = {
      dryRun: true,
    }
    const reflectorOptions = {
      strategy: 'mostRecentPaginated',
      pageSize: 123,
    }
    const testInformer = {}
    Informer.create = vi.fn(() => testInformer)

    class TestClient {
      [http.request] (...args) {
        return args
      }

      [http.stream] (...args) {
        return args
      }

      static get group () {
        return 'group'
      }

      static get version () {
        return 'version'
      }

      static get names () {
        return {
          plural: 'dummies',
          kind: 'Dummy',
        }
      }
    }

    beforeEach(() => {
      Informer.create.mockClear()
    })

    describe('Version', () => {
      class V1Object extends V1(Object) {}
      class V1Alpha1Object extends V1Alpha1(Object) {}
      class V1Beta1Object extends V1Beta1(Object) {}

      it('should check that Version mixins do not occur in the inheritance hierarchy', () => {
        expect(new V1Object().constructor.version).toBe('v1')
        expect(() => new V1Object() instanceof V1).toThrow(TypeError)
        expect(new V1Alpha1Object().constructor.version).toBe('v1alpha1')
        expect(() => new V1Alpha1Object() instanceof V1Alpha1).toThrow(TypeError)
        expect(new V1Beta1Object().constructor.version).toBe('v1beta1')
        expect(() => new V1Beta1Object() instanceof V1Beta1).toThrow(TypeError)
      })
    })

    describe('ApiGroup', () => {
      class CoreGroupObject extends CoreGroup(Object) {}
      class NamedGroupObject extends NamedGroup(Object) {}

      it('should check that ApiGroup mixins do not occur in the inheritance hierarchy', () => {
        expect(() => new CoreGroupObject() instanceof CoreGroup).toThrow(TypeError)
        expect(() => new NamedGroupObject() instanceof NamedGroup).toThrow(TypeError)
      })
    })

    describe('ClusterScoped', () => {
      class TestObject extends mix(TestClient).with(ClusterScoped, Readable, Observable, Writable) {}

      it('should check that declared mixins do occur in the inheritance hierarchy', () => {
        const testObject = new TestObject()
        expect(testObject.constructor.scope).toBe('Cluster')
        expect(testObject).toBeInstanceOf(ClusterScoped)
        expect(testObject).toBeInstanceOf(Readable)
        expect(testObject).toBeInstanceOf(Observable)
        expect(testObject).toBeInstanceOf(Writable)
      })

      describe('Readable', () => {
        it('should get a resource', () => {
          const testObject = new TestObject()
          const signal = new AbortController().signal
          const [url, { method, searchParams, signal: forwardedSignal }] = testObject.get('name', { signal })
          expect(url).toBe('dummies/name')
          expect(method).toBe('get')
          expect(searchParams.toString()).toBe('')
          expect(forwardedSignal).toBe(signal)
        })

        it('should reject invalid get signals', () => {
          const testObject = new TestObject()
          expect(() => testObject.get('name', { signal: {} })).toThrow(
            'The parameter "signal" must be empty or an instance of AbortSignal',
          )
        })

        it('should list a resource', async () => {
          const testObject = new TestObject()
          const [url, { method, searchParams }] = await testObject.list({})
          expect(url).toBe('dummies')
          expect(method).toBe('get')
          expect(searchParams.toString()).toBe('')
        })

        it('should list with resourceVersionMatch', async () => {
          const testObject = new TestObject()
          const [, { searchParams }] = await testObject.list({
            resourceVersionMatch: 'NotOlderThan',
          })
          expect(searchParams.toString()).toBe('resourceVersionMatch=NotOlderThan')
        })

        it('should enrich listed items with apiVersion and kind', async () => {
          const body = {
            items: [
              { metadata: { name: 'foo' } },
            ],
          }
          const testObject = new TestObject()
          testObject[http.request] = vi.fn(() => body)

          const response = await testObject.list({})

          expect(response).toBe(body)
          expect(response.items).toEqual([
            {
              apiVersion: 'group/version',
              kind: 'Dummy',
              metadata: { name: 'foo' },
            },
          ])
        })

        it('should preserve apiVersion and kind on listed items if already set', async () => {
          const body = {
            items: [
              {
                apiVersion: 'custom/v1',
                kind: 'CustomDummy',
                metadata: { name: 'foo' },
              },
            ],
          }
          const testObject = new TestObject()
          testObject[http.request] = vi.fn(() => body)

          const response = await testObject.list({})

          expect(response.items[0]).toEqual({
            apiVersion: 'custom/v1',
            kind: 'CustomDummy',
            metadata: { name: 'foo' },
          })
        })
      })

      describe('Observable', () => {
        it('should watch a resource', () => {
          const testObject = new TestObject()
          const [url, { method, searchParams }] = testObject.watch('name')
          expect(url).toBe('dummies')
          expect(method).toBe('get')
          expect(searchParams.toString()).toBe('watch=true&fieldSelector=metadata.name%3Dname')
        })

        it('should watch a list of resources', () => {
          const testObject = new TestObject()
          const [url, { method, searchParams }] = testObject.watchList()
          expect(url).toBe('dummies')
          expect(method).toBe('get')
          expect(searchParams.toString()).toBe('watch=true')
        })

        it('should preserve WatchList search parameters', () => {
          const testObject = new TestObject()
          const [, { searchParams }] = testObject.watchList({
            sendInitialEvents: true,
            allowWatchBookmarks: true,
            resourceVersion: '',
            resourceVersionMatch: 'NotOlderThan',
            timeoutSeconds: 300,
          })
          expect(Object.fromEntries(searchParams)).toEqual({
            sendInitialEvents: 'true',
            allowWatchBookmarks: 'true',
            resourceVersion: '',
            resourceVersionMatch: 'NotOlderThan',
            timeoutSeconds: '300',
            watch: 'true',
          })
        })

        it('should create an informer', () => {
          const testObject = new TestObject()
          testObject.list = vi.fn()
          testObject.watchList = vi.fn()
          expect(testObject.informer()).toBe(testInformer)
          expect(Informer.create).toHaveBeenCalledTimes(1)
          const [listWatcher] = Informer.create.mock.calls[0]
          expect(listWatcher.group).toBe(TestObject.group)
          expect(listWatcher.version).toBe(TestObject.version)
          expect(listWatcher.names).toEqual(TestObject.names)
          listWatcher.list(testOptions)
          expect(testObject.list).toHaveBeenCalledTimes(1)
          const listCall = testObject.list.mock.calls[0]
          expect(listCall.length).toBe(1)
          expect(listCall[0].searchParams.toString()).toBe('foo=bar')
          listWatcher.watch(testOptions)
          const watchCall = testObject.watchList.mock.calls[0]
          expect(watchCall.length).toBe(1)
          expect(watchCall[0].searchParams.toString()).toBe('foo=bar')
        })

        it('should pass reflector options separately from the informer query', () => {
          const testObject = new TestObject()
          expect(testObject.informer(testOptions, reflectorOptions)).toBe(testInformer)
          expect(Informer.create).toHaveBeenCalledTimes(1)
          const [listWatcher, forwardedReflectorOptions] = Informer.create.mock.calls[0]
          expect(listWatcher.searchParams.toString()).toBe('foo=bar')
          expect(forwardedReflectorOptions).toBe(reflectorOptions)
        })
      })

      describe('Writable', () => {
        function patchMethodTest (patchType, testBody) {
          const testObject = new TestObject()
          const patchMethod = camelCase(patchType) + 'Patch'
          const patchContentType = 'application/' + patchType + '-patch+json'
          const [url, { method, searchParams, headers, json }] = testObject[patchMethod]('name', testBody, dryRunOptions)
          expect(url).toBe('dummies/name')
          expect(method).toBe('patch')
          expect(headers[HTTP2_HEADER_CONTENT_TYPE]).toBe(patchContentType)
          expect(searchParams.toString()).toBe('dryRun=true')
          expect(json).toBe(testBody)
        }

        it('should create a resource', () => {
          const testObject = new TestObject()
          const testBody = { bar: 'foo' }
          const [url, { method, searchParams, json }] = testObject.create(testBody, dryRunOptions)
          expect(url).toBe('dummies')
          expect(method).toBe('post')
          expect(searchParams.toString()).toBe('dryRun=true')
          expect(json).toBe(testBody)
        })

        it('should update a resource', () => {
          const testObject = new TestObject()
          const testBody = { bar: 'foo' }
          const [url, { method, searchParams, json }] = testObject.update('name', testBody, dryRunOptions)
          expect(url).toBe('dummies/name')
          expect(method).toBe('put')
          expect(searchParams.toString()).toBe('dryRun=true')
          expect(json).toBe(testBody)
        })

        it('should merge patch a resource', () => {
          expect.assertions(5)
          patchMethodTest(PatchType.MERGE, { bar: 'foo' })
        })

        it('should strategic merge patch a resource', () => {
          expect.assertions(5)
          patchMethodTest(PatchType.STRATEGIC_MERGE, { bar: 'foo' })
        })

        it('should json patch a resource', () => {
          expect.assertions(5)
          patchMethodTest(PatchType.JSON, ['foo'])
        })

        it('should delete a resource', () => {
          const testObject = new TestObject()
          const [url, { method, searchParams }] = testObject.delete('name', dryRunOptions)
          expect(url).toBe('dummies/name')
          expect(method).toBe('delete')
          expect(searchParams.toString()).toBe('dryRun=true')
        })

        it('should delete multiple resources', () => {
          const testObject = new TestObject()
          const [url, { method, searchParams }] = testObject.deleteCollection(dryRunOptions)
          expect(url).toBe('dummies')
          expect(method).toBe('delete')
          expect(searchParams.toString()).toBe('dryRun=true')
        })
      })
    })

    describe('NamespaceScoped', () => {
      class TestObject extends mix(TestClient).with(NamespaceScoped, Readable, Observable, Writable) {}

      it('should check that declared mixins do occur in the inheritance hierarchy', () => {
        const testObject = new TestObject()
        expect(testObject.constructor.scope).toBe('Namespaced')
        expect(testObject).toBeInstanceOf(NamespaceScoped)
        expect(testObject).toBeInstanceOf(Readable)
        expect(testObject).toBeInstanceOf(Observable)
        expect(testObject).toBeInstanceOf(Writable)
      })

      describe('Readable', () => {
        it('should get a resource', () => {
          const testObject = new TestObject()
          const signal = new AbortController().signal
          const [url, { method, searchParams, signal: forwardedSignal }] = testObject.get('namespace', 'name', { signal })
          expect(url).toBe('namespaces/namespace/dummies/name')
          expect(method).toBe('get')
          expect(searchParams.toString()).toBe('')
          expect(forwardedSignal).toBe(signal)
        })

        it('should reject invalid get signals', () => {
          const testObject = new TestObject()
          expect(() => testObject.get('namespace', 'name', { signal: {} })).toThrow(
            'The parameter "signal" must be empty or an instance of AbortSignal',
          )
        })

        it('should list a resource', async () => {
          const testObject = new TestObject()
          const [url, { method, searchParams }] = await testObject.list('namespace', {})
          expect(url).toBe('namespaces/namespace/dummies')
          expect(method).toBe('get')
          expect(searchParams.toString()).toBe('')
        })

        it('should list a resource across all namespaces', async () => {
          const testObject = new TestObject()
          const [url, { method, searchParams }] = await testObject.listAllNamespaces({})
          expect(url).toBe('dummies')
          expect(method).toBe('get')
          expect(searchParams.toString()).toBe('')
        })

        it('should enrich namespaced listed items with apiVersion and kind', async () => {
          const body = {
            items: [
              { metadata: { name: 'foo' } },
            ],
          }
          const testObject = new TestObject()
          testObject[http.request] = vi.fn(() => body)

          const response = await testObject.list('namespace', {})

          expect(response.items).toEqual([
            {
              apiVersion: 'group/version',
              kind: 'Dummy',
              metadata: { name: 'foo' },
            },
          ])
        })

        it('should enrich all-namespaces listed items with apiVersion and kind', async () => {
          const body = {
            items: [
              { metadata: { name: 'foo' } },
            ],
          }
          const testObject = new TestObject()
          testObject[http.request] = vi.fn(() => body)

          const response = await testObject.listAllNamespaces({})

          expect(response.items).toEqual([
            {
              apiVersion: 'group/version',
              kind: 'Dummy',
              metadata: { name: 'foo' },
            },
          ])
        })
      })

      describe('Observable', () => {
        it('should watch a resource', () => {
          const testObject = new TestObject()
          const [url, { method, searchParams }] = testObject.watch('namespace', 'name')
          expect(url).toBe('namespaces/namespace/dummies')
          expect(method).toBe('get')
          expect(searchParams.toString()).toBe('watch=true&fieldSelector=metadata.name%3Dname')
        })

        it('should watch a list of resources', () => {
          const testObject = new TestObject()
          const [url, { method, searchParams }] = testObject.watchList('namespace')
          expect(url).toBe('namespaces/namespace/dummies')
          expect(method).toBe('get')
          expect(searchParams.toString()).toBe('watch=true')
        })

        it('should watch a list of resources across all namespaces', () => {
          const testObject = new TestObject()
          const [url, { method, searchParams }] = testObject.watchListAllNamespaces()
          expect(url).toBe('dummies')
          expect(method).toBe('get')
          expect(searchParams.toString()).toBe('watch=true')
        })

        it('should create an informer', () => {
          const testObject = new TestObject()
          testObject.list = vi.fn()
          testObject.watchList = vi.fn()
          expect(testObject.informer('namespace')).toBe(testInformer)
          expect(Informer.create).toHaveBeenCalledTimes(1)
          const [listWatcher] = Informer.create.mock.calls[0]
          expect(listWatcher.group).toBe(TestObject.group)
          expect(listWatcher.version).toBe(TestObject.version)
          expect(listWatcher.names).toEqual(TestObject.names)
          listWatcher.list(testOptions)
          expect(testObject.list).toHaveBeenCalledTimes(1)
          const listCall = testObject.list.mock.calls[0]
          expect(listCall.length).toBe(2)
          expect(listCall[0]).toBe('namespace')
          expect(listCall[1].searchParams.toString()).toBe('foo=bar')
          listWatcher.watch(testOptions)
          const watchCall = testObject.watchList.mock.calls[0]
          expect(watchCall.length).toBe(2)
          expect(watchCall[0]).toBe('namespace')
          expect(watchCall[1].searchParams.toString()).toBe('foo=bar')
        })

        it('should create an informer across all namespaces', () => {
          const testObject = new TestObject()
          testObject.listAllNamespaces = vi.fn()
          testObject.watchListAllNamespaces = vi.fn()
          expect(testObject.informerAllNamespaces()).toBe(testInformer)
          expect(Informer.create).toHaveBeenCalledTimes(1)
          const [listWatcher] = Informer.create.mock.calls[0]
          expect(listWatcher.group).toBe(TestObject.group)
          expect(listWatcher.version).toBe(TestObject.version)
          expect(listWatcher.names).toEqual(TestObject.names)
          listWatcher.list(testOptions)
          expect(testObject.listAllNamespaces).toHaveBeenCalledTimes(1)
          const listCall = testObject.listAllNamespaces.mock.calls[0]
          expect(listCall.length).toBe(1)
          expect(listCall[0].searchParams.toString()).toBe('foo=bar')
          listWatcher.watch(testOptions)
          const watchCall = testObject.watchListAllNamespaces.mock.calls[0]
          expect(watchCall.length).toBe(1)
          expect(watchCall[0].searchParams.toString()).toBe('foo=bar')
        })

        it('should pass reflector options for namespaced informers', () => {
          const testObject = new TestObject()
          expect(testObject.informer('namespace', testOptions, reflectorOptions)).toBe(testInformer)
          expect(testObject.informerAllNamespaces(testOptions, reflectorOptions)).toBe(testInformer)
          expect(Informer.create.mock.calls).toEqual([
            [expect.anything(), reflectorOptions],
            [expect.anything(), reflectorOptions],
          ])
          expect(Informer.create.mock.calls[0][0].searchParams.toString()).toBe('foo=bar')
          expect(Informer.create.mock.calls[1][0].searchParams.toString()).toBe('foo=bar')
        })
      })

      describe('Writable', () => {
        function patchMethodTest (patchType, testBody) {
          const testObject = new TestObject()
          const patchMethod = camelCase(patchType) + 'Patch'
          const patchContentType = 'application/' + patchType + '-patch+json'
          const [url, { method, searchParams, headers, json }] = testObject[patchMethod]('namespace', 'name', testBody, dryRunOptions)
          expect(url).toBe('namespaces/namespace/dummies/name')
          expect(method).toBe('patch')
          expect(headers[HTTP2_HEADER_CONTENT_TYPE]).toBe(patchContentType)
          expect(searchParams.toString()).toBe('dryRun=true')
          expect(json).toBe(testBody)
        }

        it('should create a resource', () => {
          const testObject = new TestObject()
          const testBody = { bar: 'foo' }
          const [url, { method, searchParams, json }] = testObject.create('namespace', testBody, dryRunOptions)
          expect(url).toBe('namespaces/namespace/dummies')
          expect(method).toBe('post')
          expect(searchParams.toString()).toBe('dryRun=true')
          expect(json).toBe(testBody)
        })

        it('should update a resource', () => {
          const testObject = new TestObject()
          const testBody = { bar: 'foo' }
          const [url, { method, searchParams, json }] = testObject.update('namespace', 'name', testBody, dryRunOptions)
          expect(url).toBe('namespaces/namespace/dummies/name')
          expect(method).toBe('put')
          expect(searchParams.toString()).toBe('dryRun=true')
          expect(json).toBe(testBody)
        })

        it('should merge patch a resource', () => {
          expect.assertions(5)
          patchMethodTest(PatchType.MERGE, { bar: 'foo' })
        })

        it('should strategic merge patch a resource', () => {
          expect.assertions(5)
          patchMethodTest(PatchType.STRATEGIC_MERGE, { bar: 'foo' })
        })

        it('should json patch a resource', () => {
          expect.assertions(5)
          patchMethodTest(PatchType.JSON, ['foo'])
        })

        it('should delete a resource', () => {
          const testObject = new TestObject()
          const [url, { method, searchParams, json }] = testObject.delete('namespace', 'name', dryRunOptions)
          expect(url).toBe('namespaces/namespace/dummies/name')
          expect(method).toBe('delete')
          expect(searchParams.toString()).toBe('dryRun=true')
          expect(json).toBeUndefined()
        })

        it('sends delete preconditions in the HTTP/2 request body', () => {
          const testObject = new TestObject()
          const preconditions = { uid: 'original-uid' }
          const [, request] = testObject.delete('namespace', 'name', { preconditions })
          expect(request.json).toEqual({ apiVersion: 'v1', kind: 'DeleteOptions', preconditions })
          expect(request.endStream).toBe(false)
        })

        it('carries delete options into the body when preconditions are set', () => {
          const testObject = new TestObject()
          const preconditions = { uid: 'original-uid' }
          const [, request] = testObject.delete('namespace', 'name', {
            preconditions,
            dryRun: 'All',
            gracePeriodSeconds: 30,
            propagationPolicy: 'Foreground',
          })
          expect(request.json).toEqual({
            apiVersion: 'v1',
            kind: 'DeleteOptions',
            preconditions,
            dryRun: ['All'],
            gracePeriodSeconds: 30,
            propagationPolicy: 'Foreground',
          })
          expect(request.endStream).toBe(false)
        })

        it('preserves a query-only dry run when sending delete preconditions', () => {
          const testObject = new TestObject()
          const preconditions = { uid: 'original-uid' }
          const [, request] = testObject.delete('namespace', 'name', {
            preconditions,
            searchParams: new URLSearchParams({ dryRun: 'All' }),
          })
          expect(request.json).toEqual({ apiVersion: 'v1', kind: 'DeleteOptions', preconditions, dryRun: ['All'] })
        })

        it('uses explicit search params over top-level delete options and converts their types', () => {
          const testObject = new TestObject()
          const preconditions = { uid: 'original-uid' }
          const [, request] = testObject.delete('namespace', 'name', {
            preconditions,
            dryRun: ['ignored'],
            gracePeriodSeconds: 30,
            orphanDependents: true,
            propagationPolicy: 'Foreground',
            searchParams: new URLSearchParams({
              dryRun: 'All',
              gracePeriodSeconds: '0',
              orphanDependents: 'FaLsE',
            }),
          })
          expect(request.json).toEqual({
            apiVersion: 'v1',
            kind: 'DeleteOptions',
            preconditions,
            dryRun: ['All'],
            gracePeriodSeconds: 0,
            orphanDependents: false,
          })
        })

        it('should delete multiple resources', () => {
          const testObject = new TestObject()
          const [url, { method, searchParams }] = testObject.deleteCollection('namespace', dryRunOptions)
          expect(url).toBe('namespaces/namespace/dummies')
          expect(method).toBe('delete')
          expect(searchParams.toString()).toBe('dryRun=true')
        })
      })
    })
  })
})
