//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

export default (io, informer) => {
  // No resource data is sent; authenticated clients reload from the cached API.
  const notify = () => io.of('/').emit('announcement')
  informer.on('add', notify)
  informer.on('update', notify)
  informer.on('delete', notify)
}
