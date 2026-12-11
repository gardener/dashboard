//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import cache from '../cache/index.js'
import { createAnnouncementSnapshot } from '../services/announcement.js'

export async function synchronize () {
  // This singleton always returns its current value, including the deletion fallback.
  return [await createAnnouncementSnapshot(cache.getAnnouncementConfigMap())]
}
