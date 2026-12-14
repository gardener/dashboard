//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

export default (io, informer) => {
  const namespace = io.of('/')

  function handleEvent (type, object) {
    const uid = object.metadata.uid
    namespace.emit('announcements', { uid, type })
  }

  informer.on('add', object => handleEvent('ADDED', object))
  informer.on('update', (object, oldObject) => {
    if (object.metadata.resourceVersion !== oldObject?.metadata.resourceVersion) {
      handleEvent('MODIFIED', object)
    }
  })
  informer.on('delete', object => handleEvent('DELETED', object))

  informer.store.untilHasSynced.then(() => {
    if (!informer.store.size) {
      namespace.emit('announcements', { type: 'SYNCED' })
    }
  })
}
