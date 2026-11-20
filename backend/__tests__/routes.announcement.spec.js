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
  beforeEach,
} from 'vitest'
import express from 'express'
import request from 'supertest'
import * as announcement from '../lib/services/announcement.js'
import router from '../lib/routes/announcement.js'

vi.mock('../lib/services/announcement.js', () => ({ read: vi.fn(), patch: vi.fn(), preview: vi.fn() }))

describe('routes/announcement', () => {
  let app
  const user = { id: 'user' }

  beforeEach(() => {
    app = express()
    app.use(express.json())
    app.use((req, res, next) => {
      req.user = user
      next()
    })
    app.use('/api/announcement', router)
    app.use((err, req, res, next) => res.status(err.statusCode || 500).send({ message: err.message }))
  })

  it('GET returns the cached announcement', async () => {
    announcement.read.mockResolvedValue({ message: 'Notice' })
    const res = await request(app).get('/api/announcement').expect(200)
    expect(res.body).toEqual({ message: 'Notice' })
  })

  it('POST passes user and partial content to the service', async () => {
    announcement.patch.mockResolvedValue({ message: 'Notice', type: 'info' })
    await request(app).post('/api/announcement').send({ message: 'Notice' }).expect(200)
    expect(announcement.patch).toHaveBeenCalledWith({ user, body: { message: 'Notice' } })
  })

  it('POST preview renders without invoking the write service', async () => {
    announcement.preview.mockResolvedValue({ messageHtml: '<p>Notice</p>' })
    const res = await request(app).post('/api/announcement/preview').send({ message: 'Notice' }).expect(200)
    expect(res.body.messageHtml).toBe('<p>Notice</p>')
    expect(announcement.preview).toHaveBeenCalledWith({ message: 'Notice' })
    expect(announcement.patch).not.toHaveBeenCalled()
  })

  it('forwards service errors', async () => {
    announcement.patch.mockRejectedValue(Object.assign(new Error('Forbidden'), { statusCode: 403 }))
    const res = await request(app).post('/api/announcement').send({ message: 'Notice' }).expect(403)
    expect(res.body.message).toBe('Forbidden')
  })

  it.each(['delete', 'put', 'patch'])('does not expose %s', async method => {
    const res = await request(app)[method]('/api/announcement').expect(404)
    expect(res.status).toBe(404)
  })
})
