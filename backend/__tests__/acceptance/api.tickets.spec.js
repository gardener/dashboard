//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import {
  describe,
  it,
  expect,
  vi,
  beforeAll,
  afterAll,
  beforeEach,
  afterEach,
} from 'vitest'
import {
  mockListIssues,
  mockListComments,
} from '@octokit/core'
import { seedProjectNamespaceIndex } from '../helpers/cache.js'
import cache from '../../lib/cache/index.js'
import config from '../../lib/config/index.js'
import * as authorization from '../../lib/services/authorization.js'
import * as tickets from '../../lib/services/tickets.js'
import request from '@gardener-dashboard/request'

const { mockRequest } = request

describe('api', function () {
  let agent

  beforeAll(async () => {
    // The tickets route keeps a reference to the cache when the app is loaded.
    // Reset it before creating the agent so tickets.loadIssues populates that
    // same cache, independent of other acceptance tests.
    cache.cache.resetTicketCache()
    agent = await createAgent()
    vi.spyOn(cache, 'getProjects').mockReturnValue(fixtures.projects.list())
    seedProjectNamespaceIndex()
  })

  afterAll(async () => {
    await agent.close()
    cache.cache.resetTicketCache()
  })

  beforeEach(async () => {
    mockRequest.mockReset()
    mockListIssues.mockReturnValue([
      fixtures.github.createIssue(1, 'foo'),
      fixtures.github.createIssue(2, 'bar', { comments: 1 }),
      fixtures.github.createIssue(3, 'foobar'),
      fixtures.github.createIssue(4, 'foo', { comments: 1, state: 'closed' }),
    ])
    mockListComments.mockReturnValue([
      fixtures.github.createComment(1, 2),
      fixtures.github.createComment(2, 4),
    ])
    await tickets.loadIssues()
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  describe('tickets', function () {
    const user = fixtures.auth.createUser({
      id: 'foo@example.org',
    })

    it('should fetch open issues for all namespaces when user can list projects', async () => {
      const namespace = '_all'
      vi.spyOn(authorization, 'canListProjects').mockResolvedValueOnce(true)

      const res = await agent
        .get(`/api/namespaces/${namespace}/tickets`)
        .set('cookie', await user.cookie)
        .expect('content-type', /json/)
        .expect(200)

      expect(mockListIssues).toHaveBeenCalledTimes(1)
      expect(mockListComments).not.toHaveBeenCalled()

      expect(res.body).toMatchSnapshot()
    })

    it('should fetch only member project issues (open) for all namespaces when user cannot list projects', async () => {
      const namespace = '_all'
      vi.spyOn(authorization, 'canListProjects').mockResolvedValueOnce(false)
      mockRequest.mockImplementationOnce(fixtures.auth.mocks.reviewToken())

      const res = await agent
        .get(`/api/namespaces/${namespace}/tickets`)
        .set('cookie', await user.cookie)
        .expect('content-type', /json/)
        .expect(200)

      expect(res.body.issues.map(issue => issue.metadata.projectName)).not.toContain('foobar')
      expect(res.body).toMatchSnapshot()
    })

    it('should fetch open issues for namespace foo', async () => {
      const namespace = 'garden-foo'
      vi.spyOn(authorization, 'canListProjects').mockResolvedValueOnce(true)

      const res = await agent
        .get(`/api/namespaces/${namespace}/tickets`)
        .set('cookie', await user.cookie)
        .expect('content-type', /json/)
        .expect(200)

      expect(mockListIssues).toHaveBeenCalledTimes(1)
      expect(mockListComments).not.toHaveBeenCalled()

      expect(res.body).toMatchSnapshot()
    })

    it('should return 403 for namespace the user is not a member of', async () => {
      const namespace = 'garden-GroupMember1'
      vi.spyOn(authorization, 'canListProjects').mockResolvedValueOnce(false)
      mockRequest.mockImplementationOnce(fixtures.auth.mocks.reviewToken())

      const result = await agent
        .get(`/api/namespaces/${namespace}/tickets`)
        .set('cookie', await user.cookie)
      expect(result.status).toEqual(403)
    })

    it('should return 403 for a namespace that does not exist', async () => {
      const namespace = 'garden-nonexistent'
      vi.spyOn(authorization, 'canListProjects').mockResolvedValueOnce(false)
      mockRequest.mockImplementationOnce(fixtures.auth.mocks.reviewToken())

      const result = await agent
        .get(`/api/namespaces/${namespace}/tickets`)
        .set('cookie', await user.cookie)
      expect(result.status).toEqual(403)
    })

    it('should fetch tickets for a group-only project with a group-free dashboard JWT', async () => {
      const groupUser = fixtures.auth.createUser({
        id: 'group-user@example.org',
        groups: ['group1'],
      })
      vi.spyOn(authorization, 'canListProjects').mockResolvedValueOnce(false)
      mockRequest.mockImplementationOnce(fixtures.auth.mocks.reviewToken())

      const res = await agent
        .get('/api/namespaces/garden-GroupMember1/tickets')
        .set('cookie', await groupUser.cookie)
        .expect('content-type', /json/)
        .expect(200)

      expect(mockRequest).toHaveBeenCalledTimes(1)
      expect(mockRequest.mock.calls[0][0][':path']).toBe('/apis/authentication.k8s.io/v1/tokenreviews')
      expect(res.body).toEqual({
        issues: [],
      })
    })

    it('should not include closed issues when closedIssuesLookbackDays is 0', async () => {
      const namespace = '_all'
      vi.spyOn(authorization, 'canListProjects').mockResolvedValueOnce(true)

      const res = await agent
        .get(`/api/namespaces/${namespace}/tickets`)
        .set('cookie', await user.cookie)
        .expect('content-type', /json/)
        .expect(200)

      const closedIssues = res.body.issues.filter(issue => issue.metadata.state === 'closed')
      expect(closedIssues).toHaveLength(0)
    })

    it('should not include closed issues when closedIssuesLookbackDays is negative', async () => {
      const namespace = '_all'
      const originalValue = config.gitHub.closedIssuesLookbackDays
      try {
        config.gitHub.closedIssuesLookbackDays = -1
        mockListIssues.mockClear()
        await tickets.loadIssues()

        vi.spyOn(authorization, 'canListProjects').mockResolvedValueOnce(true)

        const res = await agent
          .get(`/api/namespaces/${namespace}/tickets`)
          .set('cookie', await user.cookie)
          .expect('content-type', /json/)
          .expect(200)

        expect(mockListIssues).toHaveBeenCalledTimes(1)
        expect(res.body.issues.filter(issue => issue.metadata.state === 'closed')).toHaveLength(0)
      } finally {
        config.gitHub.closedIssuesLookbackDays = originalValue
      }
    })

    it('should only include open issues for a specific namespace when closedIssuesLookbackDays is 0', async () => {
      const namespace = 'garden-foo'
      vi.spyOn(authorization, 'canListProjects').mockResolvedValueOnce(true)

      const res = await agent
        .get(`/api/namespaces/${namespace}/tickets`)
        .set('cookie', await user.cookie)
        .expect('content-type', /json/)
        .expect(200)

      const openIssues = res.body.issues.filter(issue => issue.metadata.state === 'open')
      const closedIssues = res.body.issues.filter(issue => issue.metadata.state === 'closed')
      expect(openIssues).toHaveLength(1)
      expect(closedIssues).toHaveLength(0)
    })

    it('should include closed issues when closedIssuesLookbackDays is greater than 0', async () => {
      const namespace = '_all'
      const originalValue = config.gitHub.closedIssuesLookbackDays
      try {
        config.gitHub.closedIssuesLookbackDays = 30
        mockListIssues.mockClear()
        await tickets.loadIssues()

        vi.spyOn(authorization, 'canListProjects').mockResolvedValueOnce(true)

        const res = await agent
          .get(`/api/namespaces/${namespace}/tickets`)
          .set('cookie', await user.cookie)
          .expect('content-type', /json/)
          .expect(200)

        expect(mockListIssues).toHaveBeenCalledTimes(2)

        const openIssues = res.body.issues.filter(issue => issue.metadata.state === 'open')
        const closedIssues = res.body.issues.filter(issue => issue.metadata.state === 'closed')
        expect(openIssues.length).toBeGreaterThan(0)
        expect(closedIssues).toHaveLength(1)
        expect(closedIssues[0].metadata.number).toBe(4)
        expect(closedIssues[0].metadata.projectName).toBe('foo')
      } finally {
        config.gitHub.closedIssuesLookbackDays = originalValue
      }
    })

    it('should fetch open issues and comments for shoot cluster test in namespace bar', async () => {
      const namespace = 'garden-bar'
      const name = 'test'
      vi.spyOn(authorization, 'canListProjects').mockResolvedValueOnce(true)

      const res = await agent
        .get(`/api/namespaces/${namespace}/tickets/${name}`)
        .set('cookie', await user.cookie)
        .expect('content-type', /json/)
        .expect(200)

      expect(res.body).toMatchSnapshot()
    })

    it('should return 403 for /:name when user is not a member of the namespace', async () => {
      const namespace = 'garden-GroupMember1'
      const name = 'test'
      vi.spyOn(authorization, 'canListProjects').mockResolvedValueOnce(false)
      mockRequest.mockImplementationOnce(fixtures.auth.mocks.reviewToken())

      const result = await agent
        .get(`/api/namespaces/${namespace}/tickets/${name}`)
        .set('cookie', await user.cookie)
      expect(result.status).toEqual(403)
    })
  })
})
