//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import { read } from '../services/announcement.js'

export async function synchronize () {
  return [await read()]
}
