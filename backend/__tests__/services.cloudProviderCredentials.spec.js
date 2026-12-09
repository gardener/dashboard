//
// SPDX-FileCopyrightText: Contributors to the Gardener project
//
// SPDX-License-Identifier: Apache-2.0
//

import {
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import createError from 'http-errors'

vi.mock('../lib/cache/index.js', () => ({
  default: {
    getQuotas: vi.fn(() => []),
  },
}))

import {
  list,
  createDns,
  createInfra,
  patchDns,
  patchInfra,
  removeDns,
  removeInfra,
} from '../lib/services/cloudProviderCredentials.js'

const namespace = 'garden-test'

function secret (overrides = {}) {
  const { metadata = {}, ...rest } = overrides
  return {
    apiVersion: 'v1',
    kind: 'Secret',
    metadata: {
      name: 'credential',
      namespace,
      ...metadata,
    },
    ...rest,
  }
}

function workloadIdentity (overrides = {}) {
  const { metadata = {}, spec = {}, ...rest } = overrides
  return {
    apiVersion: 'security.gardener.cloud/v1alpha1',
    kind: 'WorkloadIdentity',
    metadata: {
      name: 'credential',
      namespace,
      ...metadata,
    },
    spec: {
      audiences: ['audience'],
      targetSystem: { type: 'aws' },
      ...spec,
    },
    ...rest,
  }
}

function workloadIdentityBinding (overrides = {}) {
  const { credentialsRef = {}, ...rest } = overrides
  return credentialsBinding({
    credentialsRef: {
      apiVersion: 'security.gardener.cloud/v1alpha1',
      kind: 'WorkloadIdentity',
      ...credentialsRef,
    },
    ...rest,
  })
}

function credentialsBinding (overrides = {}) {
  const { metadata = {}, credentialsRef = {}, ...rest } = overrides
  return {
    apiVersion: 'security.gardener.cloud/v1alpha1',
    kind: 'CredentialsBinding',
    metadata: {
      name: 'credential',
      namespace,
      ...metadata,
    },
    provider: { type: 'aws' },
    credentialsRef: {
      apiVersion: 'v1',
      kind: 'Secret',
      name: 'credential',
      namespace,
      ...credentialsRef,
    },
    ...rest,
  }
}

function secretBinding (overrides = {}) {
  const { metadata = {}, secretRef = {}, ...rest } = overrides
  return {
    apiVersion: 'core.gardener.cloud/v1beta1',
    kind: 'SecretBinding',
    metadata: {
      name: 'credential',
      namespace,
      ...metadata,
    },
    provider: { type: 'aws' },
    secretRef: {
      name: 'credential',
      namespace,
      ...secretRef,
    },
    ...rest,
  }
}

function createClient () {
  const secrets = {
    create: vi.fn(async (_, value) => ({
      ...value,
      metadata: { ...value.metadata, uid: 'secret-uid' },
    })),
    get: vi.fn(async () => secret()),
    list: vi.fn(async () => ({ items: [] })),
    update: vi.fn(async (_, __, value) => value),
    delete: vi.fn(),
  }
  const secretbindings = {
    create: vi.fn(),
    get: vi.fn(async () => {
      throw createError(404)
    }),
    list: vi.fn(async () => ({ items: [] })),
    delete: vi.fn(async (_, name) => ({ metadata: { name } })),
  }
  const credentialsbindings = {
    create: vi.fn(async (_, value) => value),
    get: vi.fn(async () => {
      throw createError(404)
    }),
    list: vi.fn(async () => ({ items: [] })),
    delete: vi.fn(async (_, name) => ({ metadata: { name } })),
  }
  const workloadidentities = {
    create: vi.fn(async (_, value) => ({
      ...value,
      metadata: { ...value.metadata, uid: 'uid-1', resourceVersion: '42' },
      status: { sub: 'gardener.cloud:workloadidentity:garden-test:credential:uid-1' },
    })),
    get: vi.fn(),
    list: vi.fn(async () => ({ items: [] })),
    update: vi.fn(async (_, __, value) => value),
    delete: vi.fn(),
  }
  return {
    core: { secrets },
    'core.gardener.cloud': {
      secretbindings,
      shoots: { list: vi.fn(async () => ({ items: [] })) },
    },
    'security.gardener.cloud': {
      credentialsbindings,
      workloadidentities,
    },
  }
}

function deleteBinding (client, params = {}) {
  return removeInfra({
    user: { client },
    params: {
      bindingKind: 'CredentialsBinding',
      bindingNamespace: namespace,
      bindingName: 'credential',
      ...params,
    },
  })
}

describe('cloudProviderCredentials service', () => {
  it.each([
    [{ ...secret(), apiVersion: 'v2' }, 'v1, Kind=Secret'],
    [{ ...secret(), kind: 'ConfigMap' }, 'v1, Kind=Secret'],
    [{ ...secret(), metadata: { namespace } }, 'metadata.name'],
    [{ ...secret(), metadata: { name: 'credential' } }, 'metadata.namespace'],
  ])('rejects invalid Secret create and update manifests before mutation', async (value, message) => {
    const client = createClient()

    await expect(createDns({ user: { client }, params: { secret: value } })).rejects.toThrow(message)
    await expect(patchInfra({ user: { client }, params: { secret: value } })).rejects.toThrow(message)
    expect(client.core.secrets.create).not.toHaveBeenCalled()
    expect(client.core.secrets.update).not.toHaveBeenCalled()
  })

  it.each([
    ['without labels', {}],
    ['with an empty DNS provider label', { labels: { 'dashboard.gardener.cloud/dnsProviderType': '' } }],
    ['with a whitespace-only DNS provider label', { labels: { 'dashboard.gardener.cloud/dnsProviderType': ' ' } }],
  ])('rejects a DNS WorkloadIdentity %s before creating it', async (_, metadata) => {
    const client = createClient()
    const identity = workloadIdentity({ metadata })

    await expect(createDns({ user: { client }, params: { workloadIdentity: identity } })).rejects.toMatchObject({
      statusCode: 422,
      message: expect.stringContaining('dashboard.gardener.cloud/dnsProviderType'),
    })
    expect(client['security.gardener.cloud'].workloadidentities.create).not.toHaveBeenCalled()
  })

  it.each([
    ['cloudflare-dns', 'aws', 'WorkloadIdentity is not supported for DNS provider cloudflare-dns'],
    ['unknown-provider', 'aws', 'WorkloadIdentity is not supported for DNS provider unknown-provider'],
    ['aws-route53', 'azure', 'DNS provider aws-route53 requires WorkloadIdentity target system type aws'],
  ])('rejects a DNS WorkloadIdentity for %s targeting %s before creating it', async (dnsProviderType, targetSystemType, message) => {
    const client = createClient()
    const identity = workloadIdentity({
      metadata: { labels: { 'dashboard.gardener.cloud/dnsProviderType': dnsProviderType } },
      spec: { targetSystem: { type: targetSystemType } },
    })

    await expect(createDns({ user: { client }, params: { workloadIdentity: identity } })).rejects.toMatchObject({
      statusCode: 422,
      message,
    })
    expect(client['security.gardener.cloud'].workloadidentities.create).not.toHaveBeenCalled()
  })

  it.each([
    ['aws-route53', 'aws'],
    ['azure-dns', 'azure'],
    ['azure-private-dns', 'azure'],
    ['google-clouddns', 'gcp'],
  ])('creates and lists a DNS WorkloadIdentity for %s targeting %s', async (dnsProviderType, targetSystemType) => {
    const client = createClient()
    const identity = workloadIdentity({
      metadata: { labels: { 'dashboard.gardener.cloud/dnsProviderType': dnsProviderType } },
      spec: { targetSystem: { type: targetSystemType } },
    })

    const created = await createDns({ user: { client }, params: { workloadIdentity: identity } })
    const identities = client['security.gardener.cloud'].workloadidentities
    identities.list.mockResolvedValue({ items: [created.workloadIdentity, workloadIdentity()] })
    const credentials = await list({ user: { client }, params: { namespace } })

    expect(identities.create).toHaveBeenCalledExactlyOnceWith(namespace, identity)
    expect(credentials.workloadIdentities).toEqual([created.workloadIdentity])
  })

  it.each([
    [{ ...credentialsBinding(), apiVersion: 'v2' }, 'must use security.gardener.cloud/v1alpha1'],
    [{ ...credentialsBinding(), kind: 'SecretBinding' }, 'Creating SecretBindings is no longer supported'],
    [{ ...credentialsBinding(), kind: 'OtherBinding' }, 'A CredentialsBinding is required'],
    [{ ...credentialsBinding(), credentialsRef: { kind: 'Secret', name: 'credential' } }, 'complete credentialsRef'],
    [credentialsBinding({ credentialsRef: { kind: 'WorkloadIdentity' } }), 'Unknown credential reference'],
  ])('rejects invalid infrastructure bindings before mutation', async (binding, message) => {
    const client = createClient()

    await expect(createInfra({ user: { client }, params: { secret: secret(), binding } })).rejects.toThrow(message)
    expect(client.core.secrets.create).not.toHaveBeenCalled()
    expect(client['security.gardener.cloud'].credentialsbindings.create).not.toHaveBeenCalled()
  })

  it.each([
    [secret({ metadata: { name: 'other' } }), credentialsBinding(), 'matching API version, kind, name and namespace'],
    [secret({ metadata: { namespace: 'garden-other' } }), credentialsBinding(), 'matching API version, kind, name and namespace'],
    [secret(), credentialsBinding({ credentialsRef: { namespace: 'garden-other' } }), 'same namespace'],
  ])('rejects Secret and binding mismatches before mutation', async (value, binding, message) => {
    const client = createClient()

    await expect(createInfra({ user: { client }, params: { secret: value, binding } })).rejects.toThrow(message)
    expect(client.core.secrets.create).not.toHaveBeenCalled()
  })

  it('allows an exact same-name SecretBinding migration without a new Secret', async () => {
    const client = createClient()
    const binding = credentialsBinding()
    client['core.gardener.cloud'].secretbindings.get.mockResolvedValue(secretBinding())

    const result = await createInfra({ user: { client }, params: { binding } })

    expect(result).toEqual({ binding })
    expect(client.core.secrets.create).not.toHaveBeenCalled()
    expect(client['security.gardener.cloud'].credentialsbindings.create).toHaveBeenCalledWith(namespace, binding)
  })

  it.each([
    [createError(404), 'only supported when migrating'],
    [{ ...secretBinding(), kind: 'CredentialsBinding' }, 'only supported when migrating'],
    [secretBinding({ metadata: { name: 'other' } }), 'only supported when migrating'],
    [secretBinding({ provider: { type: 'azure' } }), 'preserve the provider'],
    [secretBinding({ secretRef: { name: 'other' } }), 'preserve the provider'],
  ])('rejects arbitrary credential-less binding creation', async (source, message) => {
    const client = createClient()
    if (source instanceof Error) {
      client['core.gardener.cloud'].secretbindings.get.mockRejectedValue(source)
    } else {
      client['core.gardener.cloud'].secretbindings.get.mockResolvedValue(source)
    }

    await expect(createInfra({ user: { client }, params: { binding: credentialsBinding() } })).rejects.toThrow(message)
    expect(client['security.gardener.cloud'].credentialsbindings.create).not.toHaveBeenCalled()
  })

  it('rolls back a newly created Secret when binding creation fails', async () => {
    const client = createClient()
    const originalError = createError(403, 'binding forbidden')
    client['security.gardener.cloud'].credentialsbindings.create.mockRejectedValue(originalError)

    await expect(createInfra({ user: { client }, params: { secret: secret(), binding: credentialsBinding() } })).rejects.toBe(originalError)
    expect(client.core.secrets.delete).toHaveBeenCalledWith(namespace, 'credential', { preconditions: { uid: 'secret-uid' } })
  })

  it('retains a newly created Secret when the binding exists after an ambiguous create failure', async () => {
    const client = createClient()
    const originalError = createError(500, 'binding response lost')
    client['security.gardener.cloud'].credentialsbindings.create.mockRejectedValue(originalError)
    client['security.gardener.cloud'].credentialsbindings.get.mockResolvedValue(credentialsBinding())

    await expect(createInfra({ user: { client }, params: { secret: secret(), binding: credentialsBinding() } })).rejects.toBe(originalError)
    expect(client.core.secrets.delete).not.toHaveBeenCalled()
  })

  it.each([
    ['Secret', { secret: secret(), binding: credentialsBinding() }],
    ['WorkloadIdentity', { workloadIdentity: workloadIdentity(), binding: workloadIdentityBinding() }],
  ])('reports a retained %s when the binding creation result cannot be verified', async (kind, params) => {
    const client = createClient()
    const originalError = createError(500, 'binding response lost')
    client['security.gardener.cloud'].credentialsbindings.create.mockRejectedValue(originalError)
    client['security.gardener.cloud'].credentialsbindings.get.mockRejectedValue(createError(500, 'lookup unavailable'))

    await expect(createInfra({ user: { client }, params })).rejects.toBe(originalError)
    expect(originalError.message).toBe(
      `binding response lost. Retained ${kind} ${namespace}/credential. Verify CredentialsBinding ${namespace}/credential and the credential before retrying.`,
    )
    expect(client.core.secrets.delete).not.toHaveBeenCalled()
    expect(client['security.gardener.cloud'].workloadidentities.delete).not.toHaveBeenCalled()
  })

  it.each([
    [403, 'cleanup forbidden'],
    [409, 'UID precondition failed for replacement Secret'],
  ])('reports rollback failure (%s) without retrying an unconditional delete', async (statusCode, message) => {
    const client = createClient()
    const originalError = createError(403, 'binding forbidden')
    client['security.gardener.cloud'].credentialsbindings.create.mockRejectedValue(originalError)
    client.core.secrets.delete.mockRejectedValue(createError(statusCode, message))

    await expect(createInfra({ user: { client }, params: { secret: secret(), binding: credentialsBinding() } })).rejects.toBe(originalError)
    expect(originalError.message).toContain('could not be cleaned up')
    expect(originalError.message).toContain(message)
    expect(client.core.secrets.delete).toHaveBeenCalledExactlyOnceWith(namespace, 'credential', { preconditions: { uid: 'secret-uid' } })
  })

  it('keeps the legacy update recovery that recreates a missing Secret', async () => {
    const client = createClient()
    client.core.secrets.get.mockRejectedValue(createError(404))

    const result = await patchInfra({ user: { client }, params: { secret: secret() } })

    expect(result.secret.metadata.uid).toBe('secret-uid')
    expect(client.core.secrets.create).toHaveBeenCalledWith(namespace, secret())
    expect(client.core.secrets.update).not.toHaveBeenCalled()
  })

  it('does not overwrite a Secret created concurrently during orphan repair', async () => {
    const client = createClient()
    const conflict = createError(409)
    client.core.secrets.get.mockRejectedValue(createError(404))
    client.core.secrets.create.mockRejectedValue(conflict)

    await expect(patchInfra({ user: { client }, params: { secret: secret() } })).rejects.toBe(conflict)
    expect(client.core.secrets.update).not.toHaveBeenCalled()
  })

  it.each([
    ['DNS', patchDns],
    ['infrastructure', patchInfra],
  ])('requires a nonzero resource version to update an existing %s Secret', async (_, patch) => {
    const client = createClient()

    for (const resourceVersion of [undefined, '', '0', '00']) {
      const draft = secret({ metadata: { resourceVersion } })
      await expect(patch({ user: { client }, params: { secret: draft } })).rejects.toMatchObject({
        statusCode: 422,
        message: expect.stringContaining('Secret metadata.resourceVersion is required for update'),
      })
    }

    expect(client.core.secrets.update).not.toHaveBeenCalled()
    expect(client.core.secrets.create).not.toHaveBeenCalled()
  })

  it('does not recreate a Secret that disappeared after the infrastructure edit was opened', async () => {
    const client = createClient()
    const missing = createError(404)
    const draft = secret({ metadata: { resourceVersion: '42' } })
    client.core.secrets.update.mockRejectedValue(missing)

    await expect(patchInfra({ user: { client }, params: { secret: draft } })).rejects.toBe(missing)
    expect(client.core.secrets.update).toHaveBeenCalledExactlyOnceWith(namespace, 'credential', draft)
    expect(client.core.secrets.create).not.toHaveBeenCalled()
  })

  it('creates a WorkloadIdentity and matching CredentialsBinding', async () => {
    const client = createClient()
    const identity = workloadIdentity()
    const binding = workloadIdentityBinding()

    const result = await createInfra({ user: { client }, params: { binding, workloadIdentity: identity } })

    expect(client['security.gardener.cloud'].workloadidentities.create).toHaveBeenCalledWith(namespace, identity)
    expect(client['security.gardener.cloud'].credentialsbindings.create).toHaveBeenCalledWith(namespace, binding)
    expect(result.workloadIdentity.status.sub).toContain('uid-1')
    expect(result.binding).toBe(binding)
  })

  it('rejects an infrastructure provider mismatch before creating either resource', async () => {
    const client = createClient()
    const binding = workloadIdentityBinding({ provider: { type: 'azure' } })

    await expect(createInfra({
      user: { client },
      params: { binding, workloadIdentity: workloadIdentity() },
    })).rejects.toMatchObject({
      statusCode: 422,
      message: 'CredentialsBinding provider type must match the WorkloadIdentity target system type',
    })
    expect(client['security.gardener.cloud'].workloadidentities.create).not.toHaveBeenCalled()
    expect(client['security.gardener.cloud'].credentialsbindings.create).not.toHaveBeenCalled()
  })

  it('rejects ambiguous and mismatched typed credential resources', async () => {
    const client = createClient()

    await expect(createInfra({
      user: { client },
      params: { binding: workloadIdentityBinding(), secret: secret(), workloadIdentity: workloadIdentity() },
    })).rejects.toThrow('exactly one')

    await expect(createInfra({
      user: { client },
      params: { binding: credentialsBinding(), workloadIdentity: workloadIdentity() },
    })).rejects.toThrow('matching API version, kind, name and namespace')
  })

  it('rolls back the new WorkloadIdentity when the existing binding references a same-name Secret', async () => {
    const client = createClient()
    const originalError = createError(409, 'binding already exists')
    client['security.gardener.cloud'].credentialsbindings.create.mockRejectedValue(originalError)
    client['security.gardener.cloud'].credentialsbindings.get.mockResolvedValue(credentialsBinding())

    await expect(createInfra({
      user: { client },
      params: { binding: workloadIdentityBinding(), workloadIdentity: workloadIdentity() },
    })).rejects.toBe(originalError)
    expect(client['security.gardener.cloud'].workloadidentities.delete).toHaveBeenCalledWith(namespace, 'credential', { preconditions: { uid: 'uid-1' } })
    expect(client.core.secrets.delete).not.toHaveBeenCalled()
  })

  it('updates a WorkloadIdentity with preserved status and never recreates it', async () => {
    const client = createClient()
    const current = workloadIdentity({
      metadata: { uid: 'uid-1', resourceVersion: '42' },
      status: { sub: 'subject-1', extra: 'keep' },
    })
    const draft = workloadIdentity({
      metadata: { uid: 'uid-1', resourceVersion: '42' },
      status: { sub: 'subject-1' },
    })
    client['security.gardener.cloud'].workloadidentities.get.mockResolvedValue(current)

    const result = await patchInfra({ user: { client }, params: { workloadIdentity: draft } })

    expect(client['security.gardener.cloud'].workloadidentities.update).toHaveBeenCalledWith(
      namespace,
      'credential',
      expect.objectContaining({ status: current.status }),
    )
    expect(client['security.gardener.cloud'].workloadidentities.create).not.toHaveBeenCalled()
    expect(result.workloadIdentity.status.extra).toBe('keep')
  })

  it('rejects a DNS WorkloadIdentity relabeled for a different target system', async () => {
    const client = createClient()
    const identities = client['security.gardener.cloud'].workloadidentities
    const current = workloadIdentity({
      metadata: {
        uid: 'uid-1',
        resourceVersion: '42',
        labels: { 'dashboard.gardener.cloud/dnsProviderType': 'aws-route53' },
      },
    })
    identities.get.mockResolvedValue(current)
    const draft = structuredClone(current)
    draft.metadata.labels['dashboard.gardener.cloud/dnsProviderType'] = 'azure-dns'

    await expect(patchDns({ user: { client }, params: { workloadIdentity: draft } })).rejects.toMatchObject({
      statusCode: 422,
      message: 'DNS provider azure-dns requires WorkloadIdentity target system type azure',
    })
    expect(identities.update).not.toHaveBeenCalled()
  })

  it('updates a DNS WorkloadIdentity for the same provider', async () => {
    const client = createClient()
    const identities = client['security.gardener.cloud'].workloadidentities
    const current = workloadIdentity({
      metadata: {
        uid: 'uid-1',
        resourceVersion: '42',
        labels: { 'dashboard.gardener.cloud/dnsProviderType': 'aws-route53' },
      },
    })
    identities.get.mockResolvedValue(current)
    const draft = structuredClone(current)
    draft.spec.audiences = ['updated-audience']

    const result = await patchDns({ user: { client }, params: { workloadIdentity: draft } })

    expect(identities.update).toHaveBeenCalledExactlyOnceWith(namespace, 'credential', expect.objectContaining({ spec: draft.spec }))
    expect(result.workloadIdentity.spec.audiences).toEqual(['updated-audience'])
  })

  it('does not recreate a missing WorkloadIdentity during update', async () => {
    const client = createClient()
    const error = createError(404)
    const draft = workloadIdentity({
      metadata: { uid: 'uid-1', resourceVersion: '42' },
      status: { sub: 'subject-1' },
    })
    client['security.gardener.cloud'].workloadidentities.get.mockRejectedValue(error)

    await expect(patchInfra({ user: { client }, params: { workloadIdentity: draft } })).rejects.toBe(error)
    expect(client['security.gardener.cloud'].workloadidentities.create).not.toHaveBeenCalled()
  })

  it('propagates a version conflict when updating from a stale draft', async () => {
    const client = createClient()
    const identities = client['security.gardener.cloud'].workloadidentities
    const draft = workloadIdentity({ metadata: { uid: 'uid-1', resourceVersion: '41' } })
    identities.get.mockResolvedValue(workloadIdentity({ metadata: { uid: 'uid-1', resourceVersion: '42' } }))
    const conflict = createError(409)
    identities.update.mockRejectedValue(conflict)

    await expect(patchInfra({ user: { client }, params: { workloadIdentity: draft } })).rejects.toBe(conflict)
    expect(identities.update).toHaveBeenCalledWith(namespace, 'credential', expect.objectContaining({ metadata: draft.metadata }))
  })

  it.each([
    ['azure', 'tenantID'],
    ['azure', 'subscriptionID'],
    ['gcp', 'projectID'],
  ])('rejects changes to the immutable %s field %s before updating', async (type, key) => {
    const client = createClient()
    const identities = client['security.gardener.cloud'].workloadidentities
    const current = workloadIdentity({
      metadata: { uid: 'uid-1', resourceVersion: '42' },
      spec: { targetSystem: { type, providerConfig: { [key]: 'original' } } },
    })
    identities.get.mockResolvedValue(current)
    const draft = structuredClone(current)
    draft.spec.targetSystem.providerConfig[key] = 'changed'

    await expect(patchInfra({ user: { client }, params: { workloadIdentity: draft } })).rejects.toThrow(`${key} cannot be changed`)
    expect(identities.update).not.toHaveBeenCalled()
  })

  it('deletes the binding before the credential without preflight reference reads', async () => {
    const client = createClient()
    client['security.gardener.cloud'].credentialsbindings.get.mockResolvedValue(credentialsBinding())

    const result = await deleteBinding(client)

    expect(client['security.gardener.cloud'].credentialsbindings.delete).toHaveBeenCalledWith(namespace, 'credential')
    expect(client.core.secrets.delete).toHaveBeenCalledWith(namespace, 'credential')
    expect(client['security.gardener.cloud'].credentialsbindings.delete.mock.invocationCallOrder[0])
      .toBeLessThan(client.core.secrets.delete.mock.invocationCallOrder[0])
    expect(client['core.gardener.cloud'].shoots.list).not.toHaveBeenCalled()
    expect(client['core.gardener.cloud'].secretbindings.list).not.toHaveBeenCalled()
    expect(client['security.gardener.cloud'].credentialsbindings.list).not.toHaveBeenCalled()
    expect(result).toMatchObject({
      credentialDeletionRequested: true,
      credentialMissing: false,
      credentialPreserved: false,
    })
  })

  it.each([
    ['apiVersion'],
    ['kind'],
  ])('rejects a CredentialsBinding with a missing credentialsRef.%s before mutation', async field => {
    const client = createClient()
    const binding = credentialsBinding()
    delete binding.credentialsRef[field]
    client['security.gardener.cloud'].credentialsbindings.get.mockResolvedValue(binding)

    await expect(deleteBinding(client)).rejects.toThrow('complete credential reference')
    expect(client['security.gardener.cloud'].credentialsbindings.delete).not.toHaveBeenCalled()
    expect(client.core.secrets.delete).not.toHaveBeenCalled()
  })

  it('rejects an unsupported credential apiVersion before mutation', async () => {
    const client = createClient()
    client['security.gardener.cloud'].credentialsbindings.get.mockResolvedValue(credentialsBinding({
      credentialsRef: { apiVersion: 'example.test/v1' },
    }))

    await expect(deleteBinding(client)).rejects.toThrow('Unknown credential reference')
    expect(client['security.gardener.cloud'].credentialsbindings.delete).not.toHaveBeenCalled()
    expect(client.core.secrets.delete).not.toHaveBeenCalled()
  })

  it('rejects cross-namespace credential deletion before mutating either resource', async () => {
    const client = createClient()
    client['security.gardener.cloud'].credentialsbindings.get.mockResolvedValue(credentialsBinding({
      credentialsRef: { namespace: 'garden-other' },
    }))

    await expect(deleteBinding(client)).rejects.toThrow('same namespace')
    expect(client['security.gardener.cloud'].credentialsbindings.delete).not.toHaveBeenCalled()
    expect(client.core.secrets.delete).not.toHaveBeenCalled()
  })

  it.each([403, 409])('reports the credential as preserved when its deletion request fails with %s', async statusCode => {
    const client = createClient()
    client['security.gardener.cloud'].credentialsbindings.get.mockResolvedValue(credentialsBinding())
    client.core.secrets.delete.mockRejectedValue(createError(statusCode, 'credential is still in use'))

    const result = await deleteBinding(client)

    expect(client['security.gardener.cloud'].credentialsbindings.delete).toHaveBeenCalled()
    expect(result.credentialPreserved).toBe(true)
    expect(result.credentialPreservedReason).toContain('credential is still in use')
    expect(client['core.gardener.cloud'].shoots.list).not.toHaveBeenCalled()
  })

  it('does not request credential deletion when binding deletion fails', async () => {
    const client = createClient()
    client['security.gardener.cloud'].credentialsbindings.get.mockResolvedValue(credentialsBinding())
    const deletionError = createError(403, 'binding deletion forbidden')
    client['security.gardener.cloud'].credentialsbindings.delete.mockRejectedValue(deletionError)

    await expect(deleteBinding(client)).rejects.toBe(deletionError)
    expect(client.core.secrets.delete).not.toHaveBeenCalled()
    expect(client['core.gardener.cloud'].shoots.list).not.toHaveBeenCalled()
  })

  it('supports binding-only deletion without attempting Secret access or deletion', async () => {
    const client = createClient()
    client['security.gardener.cloud'].credentialsbindings.get.mockResolvedValue(credentialsBinding())

    const result = await deleteBinding(client, { preserveCredential: true })

    expect(client.core.secrets.delete).not.toHaveBeenCalled()
    expect(client.core.secrets.get).not.toHaveBeenCalled()
    expect(result).toMatchObject({
      credentialDeletionRequested: false,
      credentialMissing: false,
      credentialPreserved: true,
      credentialPreservedReason: 'Only binding deletion was requested',
    })
  })

  it('deletes an orphaned binding and reports the missing Secret', async () => {
    const client = createClient()
    client['security.gardener.cloud'].credentialsbindings.get.mockResolvedValue(credentialsBinding())
    client.core.secrets.delete.mockRejectedValue(createError(404))

    const result = await deleteBinding(client)

    expect(result).toMatchObject({
      credentialDeletionRequested: false,
      credentialMissing: true,
      credentialPreserved: false,
    })
    expect(client['security.gardener.cloud'].credentialsbindings.delete).toHaveBeenCalled()
  })

  it('does not require access to project-wide reference lists', async () => {
    const client = createClient()
    client['security.gardener.cloud'].credentialsbindings.get.mockResolvedValue(credentialsBinding())
    client['core.gardener.cloud'].shoots.list.mockRejectedValue(createError(403))
    client['core.gardener.cloud'].secretbindings.list.mockRejectedValue(createError(403))
    client['security.gardener.cloud'].credentialsbindings.list.mockRejectedValue(createError(403))

    const result = await deleteBinding(client)

    expect(result.credentialDeletionRequested).toBe(true)
    expect(client['security.gardener.cloud'].credentialsbindings.delete).toHaveBeenCalled()
    expect(client.core.secrets.delete).toHaveBeenCalled()
    expect(client['core.gardener.cloud'].shoots.list).not.toHaveBeenCalled()
    expect(client['core.gardener.cloud'].secretbindings.list).not.toHaveBeenCalled()
    expect(client['security.gardener.cloud'].credentialsbindings.list).not.toHaveBeenCalled()
  })

  it('returns a recoverable partial outcome for an unexpected credential deletion error', async () => {
    const client = createClient()
    client['security.gardener.cloud'].credentialsbindings.get.mockResolvedValue(credentialsBinding())
    const deletionError = createError(500, 'apiserver unavailable')
    client.core.secrets.delete.mockRejectedValue(deletionError)

    const result = await deleteBinding(client)

    expect(client['security.gardener.cloud'].credentialsbindings.delete).toHaveBeenCalled()
    expect(result).toMatchObject({
      credentialRef: {
        apiVersion: 'v1',
        kind: 'Secret',
        namespace,
        name: 'credential',
      },
      credentialDeletionRequested: false,
      credentialMissing: false,
      credentialDeletionUnconfirmed: true,
      credentialDeletionError: 'apiserver unavailable',
      credentialPreserved: false,
    })
  })

  it('deletes old DNS bindings that reference the Secret after deleting the Secret', async () => {
    const client = createClient()
    const legacyBinding = secretBinding({ provider: { type: 'aws-route53' } })
    client['core.gardener.cloud'].secretbindings.list.mockResolvedValue({ items: [legacyBinding] })

    await removeDns({
      user: { client },
      params: { credentialKind: 'Secret', credentialNamespace: namespace, credentialName: 'credential' },
    })

    expect(client['core.gardener.cloud'].secretbindings.delete).toHaveBeenCalledWith(namespace, 'credential')
    expect(client.core.secrets.delete).toHaveBeenCalledWith(namespace, 'credential')
    expect(client.core.secrets.delete.mock.invocationCallOrder[0])
      .toBeLessThan(client['core.gardener.cloud'].secretbindings.delete.mock.invocationCallOrder[0])
    expect(client['core.gardener.cloud'].shoots.list).not.toHaveBeenCalled()
  })

  it('propagates DNS credential deletion errors', async () => {
    const client = createClient()
    const deletionError = createError(403, 'Secret deletion forbidden')
    client.core.secrets.delete.mockRejectedValue(deletionError)

    await expect(removeDns({
      user: { client },
      params: { credentialKind: 'Secret', credentialNamespace: namespace, credentialName: 'credential' },
    })).rejects.toBe(deletionError)

    expect(client.core.secrets.delete).toHaveBeenCalled()
    expect(client['core.gardener.cloud'].shoots.list).not.toHaveBeenCalled()
  })

  it('protects an unrelated same-name binding and never deletes a WorkloadIdentity binding', async () => {
    const client = createClient()
    const unrelated = credentialsBinding({
      provider: { type: 'aws-route53' },
      credentialsRef: {
        apiVersion: 'security.gardener.cloud/v1alpha1',
        kind: 'WorkloadIdentity',
      },
    })
    client['security.gardener.cloud'].credentialsbindings.list.mockResolvedValue({ items: [unrelated] })

    await removeDns({
      user: { client },
      params: { credentialKind: 'Secret', credentialNamespace: namespace, credentialName: 'credential' },
    })

    expect(client['security.gardener.cloud'].credentialsbindings.delete).not.toHaveBeenCalled()
    expect(client.core.secrets.delete).toHaveBeenCalledWith(namespace, 'credential')
  })

  it('propagates legacy binding lookup errors after requesting Secret deletion', async () => {
    const client = createClient()
    const lookupError = createError(403, 'binding list forbidden')
    client['core.gardener.cloud'].secretbindings.list.mockRejectedValue(lookupError)

    await expect(removeDns({
      user: { client },
      params: { credentialKind: 'Secret', credentialNamespace: namespace, credentialName: 'credential' },
    })).rejects.toBe(lookupError)

    expect(client.core.secrets.delete).toHaveBeenCalledWith(namespace, 'credential')
  })

  it('deletes a pre-existing WorkloadIdentity request without reference preflight', async () => {
    const client = createClient()

    await removeDns({
      user: { client },
      params: { credentialKind: 'WorkloadIdentity', credentialNamespace: namespace, credentialName: 'credential' },
    })

    expect(client['security.gardener.cloud'].workloadidentities.delete).toHaveBeenCalledWith(namespace, 'credential')
    expect(client['security.gardener.cloud'].workloadidentities.get).not.toHaveBeenCalled()
    expect(client['core.gardener.cloud'].shoots.list).not.toHaveBeenCalled()
  })
})
