<!--
SPDX-FileCopyrightText: Contributors to the Gardener project

SPDX-License-Identifier: Apache-2.0
-->

<template>
  <v-text-field
    v-if="worker.volume.type !== 'gp2'"
    v-model.number="workerIops"
    class="ml-4"
    style="width: 80px;"
    color="primary"
    :error-messages="getErrorMessages(iopsValidation)"
    type="number"
    min="100"
    label="IOPS"
    hint="I/O operations per second"
    persistent-placeholder
    variant="underlined"
    @update:model-value="onInputIops"
    @blur="iopsValidation.$touch()"
  />
</template>

<script>
import { createWorkerConfig } from '@/providers/infra/aws/shoot'
import { getErrorMessages } from '@/utils'

import isEmpty from 'lodash/isEmpty'
import omit from 'lodash/omit'
import set from 'lodash/set'
import unset from 'lodash/unset'

function requiresIops (volumeType) {
  return volumeType === 'io1' || volumeType === 'io2'
}

export default {
  props: {
    worker: {
      type: Object,
      required: true,
    },
    iopsValidation: {
      type: Object,
      required: true,
    },
  },
  emits: [
    'updateVolumeType',
  ],
  data () {
    return {
      workerIops: undefined,
    }
  },
  watch: {
    'worker.providerConfig.volume.iops': {
      handler (iops) {
        this.workerIops = iops
        this.iopsValidation.$touch()
      },
      immediate: true,
    },
  },
  created () {
    this.$watch(
      () => [this.worker, this.worker.volume?.type],
      ([worker, volumeType], [previousWorker, previousVolumeType]) => {
        if (worker === previousWorker && volumeType !== previousVolumeType) {
          this.unsetWorkerConfig()
        }
      },
    )
  },
  methods: {
    onInputIops (value) {
      const iopsValue = parseInt(value)
      if (value && iopsValue > 0) {
        if (!this.worker.providerConfig) {
          this.worker.providerConfig = createWorkerConfig()
        }
        set(this.worker.providerConfig, ['volume', 'iops'], iopsValue)
      } else {
        this.unsetWorkerConfig()
      }
      this.iopsValidation.$touch()
      this.$emit('updateVolumeType')
    },
    unsetWorkerConfig () {
      unset(this.worker, ['providerConfig', 'volume', 'iops'])
      if (isEmpty(this.worker.providerConfig?.volume)) {
        unset(this.worker, ['providerConfig', 'volume'])
      }
      if (isEmpty(omit(this.worker.providerConfig, ['apiVersion', 'kind']))) {
        unset(this.worker, ['providerConfig'])
      }
      this.workerIops = undefined
    },
    getErrorMessages,
  },
}
</script>
