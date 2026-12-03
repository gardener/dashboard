//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import {
  computed,
  isRef,
} from 'vue'

import filter from 'lodash/filter'
import get from 'lodash/get'
import head from 'lodash/head'
import orderBy from 'lodash/orderBy'

export function useShootAdvertisedAddresses (shootItem) {
  if (!isRef(shootItem)) {
    throw new TypeError('First argument `shootItem` must be a ref object')
  }

  const shootAdvertisedAddresses = computed(() => {
    return get(shootItem.value, ['status', 'advertisedAddresses'], [])
  })

  function useAdvertisedAddressesForApplication (applicationName) {
    const advertisedAddresses = computed(() => {
      const matches = filter(shootAdvertisedAddresses.value, { application: applicationName })
      return orderBy(matches, [a => a.priority ?? -Infinity], ['desc'])
    })

    const url = computed(() => {
      const advertisedAddress = head(advertisedAddresses.value)
      return advertisedAddress?.url
    })

    return {
      advertisedAddresses,
      url,
    }
  }

  const {
    advertisedAddresses: shootPlutonoAdvertisedAddresses,
    url: shootPlutonoUrl,
  } = useAdvertisedAddressesForApplication('credativ--plutono')
  const {
    advertisedAddresses: shootPrometheusAdvertisedAddresses,
    url: shootPrometheusUrl,
  } = useAdvertisedAddressesForApplication('prometheus--prometheus')
  const {
    advertisedAddresses: shootVictoriaLogsAdvertisedAddresses,
    url: shootVictoriaLogsUrl,
  } = useAdvertisedAddressesForApplication('victoria-metrics--victoria-logs')

  return {
    shootAdvertisedAddresses,
    shootPlutonoAdvertisedAddresses,
    shootPrometheusAdvertisedAddresses,
    shootVictoriaLogsAdvertisedAddresses,
    shootPlutonoUrl,
    shootPrometheusUrl,
    shootVictoriaLogsUrl,
    useAdvertisedAddressesForApplication,
  }
}
