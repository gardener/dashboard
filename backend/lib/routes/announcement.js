// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0

import express from 'express'
import * as announcement from '../services/announcement.js'
import { metricsRoute } from '../middleware.js'

const router = express.Router()
router.route('/preview')
  .all(metricsRoute('announcement'))
  .post(async (req, res) => res.send(await announcement.preview({ user: req.user, body: req.body })))
router.route('/')
  .all(metricsRoute('announcement'))
  .get(async (req, res) => res.send(await announcement.read()))
  .post(async (req, res) => res.send(await announcement.patch({ user: req.user, body: req.body })))

export default router
