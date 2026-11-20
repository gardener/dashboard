//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import express from 'express'
import * as announcement from '../services/announcement.js'
import { metricsRoute } from '../middleware.js'

const router = express.Router()
router.route('/')
  .all(metricsRoute('announcement'))
  .get(async (req, res, next) => {
    try {
      res.send(await announcement.read())
    } catch (err) {
      next(err)
    }
  })
  .post(async (req, res, next) => {
    try {
      res.send(await announcement.patch({ user: req.user, body: req.body }))
    } catch (err) {
      next(err)
    }
  })

router.route('/preview')
  .all(metricsRoute('announcement'))
  .post(async (req, res, next) => {
    try {
      res.send(await announcement.preview(req.body))
    } catch (err) {
      next(err)
    }
  })

export default router
