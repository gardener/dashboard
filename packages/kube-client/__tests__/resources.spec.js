//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//
const request = await import('@gardener-dashboard/request')
const { default: { mockClient } } = request
const gardenerCore = await import('../lib/resources/GardenerCore.js')
const { Shoot } = gardenerCore
const { default: { ConfigMap } } = await import('../lib/resources/Core.js')

describe('kube-client', () => {
  describe('resources', () => {
    describe('core/configmaps', () => {
      it('supports namespaced informers and merge patches for core v1 ConfigMaps', async () => {
        const configMap = new ConfigMap({ url: 'http://example.org' })
        mockClient.request.mockImplementation((url, options) => [url, options])

        expect(ConfigMap.group).toBe('')
        expect(ConfigMap.version).toBe('v1')
        expect(ConfigMap.names.kind).toBe('ConfigMap')

        const informer = configMap.informer('garden', { fieldSelector: 'metadata.name=dashboard-announcements' })
        expect(informer.store).toBeDefined()
        expect(typeof informer.run).toBe('function')
        expect(mockClient.request).not.toHaveBeenCalled()

        const body = { metadata: { resourceVersion: '1' }, data: { message: 'Notice' } }
        const args = await configMap.mergePatch('garden', 'dashboard-announcements', body)
        expect(args[0]).toBe('namespaces/garden/configmaps/dashboard-announcements')
        expect(args[1]).toMatchObject({
          method: 'patch',
          json: body,
          headers: { 'content-type': 'application/merge-patch+json' },
        })
      })
    })

    describe('core.gardener.cloud', () => {
      describe('shoots', () => {
        const url = 'http://example.org'
        const namespace = 'default'
        const name = 'test'
        const data = { foo: 'bar' }

        let shoot

        beforeEach(() => {
          shoot = new Shoot({ url })
          mockClient.request.mockImplementation((...args) => args)
        })

        it('should create an adminkubeconfig subresource', async () => {
          const args = await shoot.createAdminKubeconfigRequest(namespace, name, data)
          expect(args).toEqual([
            `namespaces/${namespace}/shoots/${name}/adminkubeconfig`,
            {
              method: 'post',
              json: data,
            },
          ])
        })
      })
    })
  })
})
