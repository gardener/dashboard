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
      let configMap

      beforeEach(() => {
        configMap = new ConfigMap({ url: 'http://example.org' })
        mockClient.request.mockImplementation((...args) => args)
      })

      it('creates a namespaced informer without making a request', () => {
        const informer = configMap.informer('garden', { fieldSelector: 'metadata.name=dashboard-announcements' })
        expect(informer.store).toBeDefined()
        expect(typeof informer.run).toBe('function')
        expect(mockClient.request).not.toHaveBeenCalled()
      })

      it('merge patches the announcement data with a resource-version precondition', async () => {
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
