//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

'use strict'

const { helm } = fixtures

const renderTemplates = helm.renderDashboardApplicationTemplates

describe('gardener-dashboard', function () {
  describe('clusterrole', function () {
    let templates

    beforeEach(() => {
      templates = [
        'clusterrole',
      ]
    })

    it('should render the template with default values', async function () {
      const values = {}
      const documents = await renderTemplates(templates, values)
      expect(documents).toHaveLength(1)
      const [clusterRole] = documents
      expect(clusterRole).toMatchSnapshot()
    })

    it('should restrict ConfigMap access to read-only named resources', async function () {
      const documents = await renderTemplates(templates, {})
      const configMapRules = documents[0].rules.filter(rule => rule.resources.includes('configmaps'))
      expect(configMapRules).toEqual([
        {
          apiGroups: [''],
          resources: ['configmaps'],
          verbs: ['get'],
          resourceNames: ['cluster-identity'],
        },
        {
          apiGroups: [''],
          resources: ['configmaps'],
          verbs: ['list', 'watch'],
          resourceNames: ['dashboard-announcements'],
        },
      ])
    })
  })
})
