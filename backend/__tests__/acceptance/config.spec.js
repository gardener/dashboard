//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
} from 'vitest'
import request from '@gardener-dashboard/request'

import config from '../../lib/config/index.js'

const { mockRequest } = request

describe('config', function () {
  let agent

  beforeAll(async () => {
    agent = await createAgent()
  })

  afterAll(() => {
    return agent.close()
  })

  beforeEach(() => {
    mockRequest.mockReset()
  })

  it('should return the frontend configuration', async function () {
    config.frontend.credentialTypeDescriptions = {
      workloadIdentity: '**Federation**',
      secret: 'Use an access key.',
    }

    mockRequest.mockResolvedValueOnce({ data: { 'cluster-identity': 'test-id' } })

    const user = fixtures.auth.createUser({ id: 'john.doe@example.org' })

    const res = await agent
      .get('/api/config')
      .set('cookie', await user.cookie)
      .expect('content-type', /json/)
      .expect(200)

    expect(mockRequest).toHaveBeenCalledTimes(1)
    expect(mockRequest.mock.calls).toMatchSnapshot()

    const { credentialTypeDescriptions, ...frontendConfig } = res.body
    expect(credentialTypeDescriptions).toEqual({
      workloadIdentity: '<p><strong>Federation</strong></p>',
      secret: '<p>Use an access key.</p>',
    })
    expect(frontendConfig).toMatchSnapshot()
  })
})
