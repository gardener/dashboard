//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import {
  nextTick,
  reactive,
} from 'vue'
import { shallowMount } from '@vue/test-utils'

import GAwsWorkerVolumeIops from '@/providers/infra/aws/GAwsWorkerVolumeIops.vue'

function mountComponent (worker) {
  return shallowMount(GAwsWorkerVolumeIops, {
    props: {
      worker,
      fieldName: 'Volume Type',
    },
    global: {
      stubs: {
        VTextField: {
          props: ['label'],
          template: '<div class="v-text-field" :data-label="label" />',
        },
      },
    },
  })
}

describe('GAwsWorkerVolumeIops', () => {
  it('renders and validates IOPS for AWS volume types that require it', async () => {
    const worker = reactive({
      volume: {
        type: 'io1',
      },
    })
    const wrapper = mountComponent(worker)

    expect(wrapper.find('[data-label="IOPS"]').exists()).toBe(true)
    await wrapper.vm.v$.$validate()
    expect(wrapper.vm.v$.workerIops.required.$invalid).toBe(true)

    wrapper.vm.onInputIops('99')
    await nextTick()
    expect(wrapper.vm.v$.workerIops.minValue.$invalid).toBe(true)

    wrapper.vm.onInputIops('300')
    await nextTick()
    expect(worker.providerConfig).toEqual({
      apiVersion: 'aws.provider.extensions.gardener.cloud/v1alpha1',
      kind: 'WorkerConfig',
      volume: {
        iops: 300,
      },
    })
    expect(wrapper.emitted('updateVolumeType')).toHaveLength(2)
    expect(wrapper.vm.v$.workerIops.required.$invalid).toBe(false)
    expect(wrapper.vm.v$.workerIops.minValue.$invalid).toBe(false)

    wrapper.vm.onInputIops('')
    expect(worker).not.toHaveProperty('providerConfig')

    wrapper.unmount()
  })

  it.each([
    ['io1', 'gp3', true],
    ['gp3', 'io1', true],
    ['io2', 'gp3', true],
    ['gp3', 'io2', true],
    ['io1', 'io2', true],
    ['io2', 'gp2', false],
  ])('removes configured IOPS when switching from %s to %s', async (previousVolumeType, volumeType, iopsFieldVisible) => {
    const worker = reactive({
      volume: {
        type: previousVolumeType,
      },
      providerConfig: {
        apiVersion: 'aws.provider.extensions.gardener.cloud/v1alpha1',
        kind: 'WorkerConfig',
        volume: {
          iops: 6000,
        },
      },
    })
    const wrapper = mountComponent(worker)

    expect(wrapper.vm.workerIops).toBe(6000)

    worker.volume.type = volumeType
    await nextTick()
    expect(worker).not.toHaveProperty('providerConfig')
    expect(wrapper.vm.workerIops).toBeUndefined()
    expect(wrapper.find('[data-label="IOPS"]').exists()).toBe(iopsFieldVisible)

    wrapper.unmount()
  })

  it('keeps the configured IOPS when the component receives a different worker', async () => {
    const wrapper = mountComponent(reactive({
      volume: { type: 'io2' },
      providerConfig: { volume: { iops: 500 } },
    }))
    const worker = reactive({
      volume: { type: 'gp3' },
      providerConfig: { volume: { iops: 6000 } },
    })

    await wrapper.setProps({ worker })

    expect(worker.providerConfig.volume.iops).toBe(6000)
    expect(wrapper.vm.workerIops).toBe(6000)

    wrapper.unmount()
  })

  it('preserves unrelated worker provider configuration when removing IOPS', async () => {
    const worker = reactive({
      volume: {
        type: 'io2',
      },
      providerConfig: {
        apiVersion: 'aws.provider.extensions.gardener.cloud/v1alpha1',
        kind: 'WorkerConfig',
        volume: {
          iops: 500,
          throughput: 125,
        },
        dataVolumes: [{ name: 'data' }],
      },
    })
    const wrapper = mountComponent(worker)

    worker.volume.type = 'gp3'
    await nextTick()

    expect(worker.providerConfig).toEqual({
      apiVersion: 'aws.provider.extensions.gardener.cloud/v1alpha1',
      kind: 'WorkerConfig',
      volume: {
        throughput: 125,
      },
      dataVolumes: [{ name: 'data' }],
    })
    expect(wrapper.vm.workerIops).toBeUndefined()

    wrapper.unmount()
  })

  it('removes an empty worker provider configuration without type metadata', async () => {
    const worker = reactive({
      volume: {
        type: 'io2',
      },
      providerConfig: {
        volume: {
          iops: 500,
        },
      },
    })
    const wrapper = mountComponent(worker)

    worker.volume.type = 'gp2'
    await nextTick()

    expect(worker).not.toHaveProperty('providerConfig')
    expect(wrapper.vm.workerIops).toBeUndefined()

    wrapper.unmount()
  })
})
