import get from 'lodash/get'

const GCP_PROJECT_ID_PATTERN = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/

export const projectDetail = {
  label: 'Project',
  valueFrom: {
    key: ['serviceaccount.json'],
    parse: 'json',
    path: ['project_id'],
  },
}

export const serviceAccountField = {
  key: 'serviceaccount.json',
  label: 'Service Account Key',
  hint: 'Enter or drop a service account key in JSON format',
  type: 'json',
  sensitive: true,
  validators: {
    required: {
      type: 'required',
    },
    isJSON: {
      type: 'isValidObject',
    },
    projectID: {
      type: 'hasObjectProp',
      key: 'project_id',
      pattern: GCP_PROJECT_ID_PATTERN,
    },
    type: {
      type: 'hasObjectProp',
      key: 'type',
      value: 'service_account',
    },
  },
}

export const workloadIdentityProjectField = {
  key: 'projectID',
  path: ['projectID'],
  label: 'Project ID',
  hint: 'my-gcp-project',
  type: 'text',
  immutableOnEdit: true,
  omitWhenEmpty: true,
  validators: {
    required: { type: 'required', message: 'Enter the Google Cloud project ID' },
    projectID: {
      type: 'regex',
      pattern: GCP_PROJECT_ID_PATTERN,
      message: 'Enter a valid Google Cloud project ID',
    },
  },
}

const GCP_CREDENTIAL_KEYS = new Set([
  'audience',
  'subject_token_type',
  'token_url',
  'type',
  'universe_domain',
  'service_account_impersonation_url',
])

export function validateGcpProviderConfig (config) {
  const credentialsConfig = config?.credentialsConfig
  if (!credentialsConfig || typeof credentialsConfig !== 'object' || Array.isArray(credentialsConfig)) {
    return ['GCP credentialsConfig must be an object']
  }
  const unknownKeys = Object.keys(credentialsConfig).filter(key => !GCP_CREDENTIAL_KEYS.has(key))
  if (unknownKeys.length) {
    return [`Remove unsupported GCP credentialsConfig keys: ${unknownKeys.join(', ')}. Gardener supplies credential_source itself.`]
  }
  const errors = []
  const projectID = config.projectID
  const hasProjectID = typeof projectID === 'string' && projectID.trim() !== ''
  if (!hasProjectID) {
    errors.push('GCP Project ID is required')
  }
  if (credentialsConfig.type !== 'external_account') {
    errors.push('GCP credentialsConfig.type must be external_account')
  }
  if (credentialsConfig.subject_token_type !== 'urn:ietf:params:oauth:token-type:jwt') {
    errors.push('GCP credentialsConfig.subject_token_type must be urn:ietf:params:oauth:token-type:jwt')
  }
  for (const key of ['audience', 'universe_domain', 'token_url']) {
    const value = get(credentialsConfig, [key])
    if (typeof value !== 'string' || !value.trim()) {
      errors.push(`GCP credentialsConfig.${key} is required`)
    }
  }
  return errors
}

export const gcpWorkloadIdentityFields = [
  workloadIdentityProjectField,
  {
    key: 'credentialsAudience',
    path: ['credentialsConfig', 'audience'],
    label: 'Federation Provider Audience',
    hint: '//iam.googleapis.com/projects/123456789012/locations/global/workloadIdentityPools/my-pool/providers/gardener',
    type: 'text',
    validators: { required: { type: 'required' } },
  },
  {
    key: 'serviceAccountImpersonationURL',
    path: ['credentialsConfig', 'service_account_impersonation_url'],
    label: 'Service Account Impersonation URL (optional)',
    hint: 'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/gardener@my-gcp-project.iam.gserviceaccount.com:generateAccessToken',
    type: 'text',
    omitWhenEmpty: true,
    validators: {
      httpsUrl: { type: 'httpsUrl', message: 'Enter a valid HTTPS URL' },
    },
  },
]

export const gcpWorkloadIdentity = {
  targetSystemType: 'gcp',
  validateProviderConfig: validateGcpProviderConfig,
  providerConfigDefaults: {
    apiVersion: 'gcp.provider.extensions.gardener.cloud/v1alpha1',
    kind: 'WorkloadIdentityConfig',
    credentialsConfig: {
      type: 'external_account',
      subject_token_type: 'urn:ietf:params:oauth:token-type:jwt',
      universe_domain: 'googleapis.com',
      token_url: 'https://sts.googleapis.com/v1/token',
    },
  },
  fields: gcpWorkloadIdentityFields,
  details: [{
    label: 'Project ID',
    valueFrom: { key: ['spec', 'targetSystem', 'providerConfig', 'projectID'] },
  }],
  help: `
    <ul class="pl-4">
      <li>Configure a workload identity pool and OIDC provider that trust Gardener's issuer. Use the Project ID of the project that the identity will access.</li>
      <li>Match the JWT audience to the value your OIDC provider accepts. For Federation Provider Audience, use <code>audience</code> from the downloaded credential configuration. Gardener supplies the token source.</li>
      <li>Use the full subject from <code>status.sub</code> when granting access.</li>
      <li>For service-account impersonation, specify the impersonation URL and grant the federated principal the Workload Identity User role on the service account. For direct access, ensure the principal can also access the Shoot's machine images.</li>
    </ul>
    <p class="mt-2"><a href="https://github.com/gardener/gardener-extension-provider-gcp/blob/master/docs/usage/usage.md#gcp-workload-identity-federation">GCP Workload Identity Federation</a></p>
  `,
}

export default {
  name: 'gcp',
  displayName: 'Google Cloud',
  weight: 300,
  icon: 'gcp.svg',
  secret: {
    details: [
      projectDetail,
    ],
    fields: [
      serviceAccountField,
    ],
    help: `
      <p>
        A service account is a special account that can be used by services and applications running on your Google
        Compute Engine instance to interact with other Google Cloud Platform APIs. Applications can use service
        account credentials to authorize themselves to a set of APIs and perform actions within the permissions
        granted to the service account and virtual machine instance.
      </p>
      <p>
        Ensure that the service account has at least the roles below.
      </p>
      <ul>
        <li>Service Account Admin</li>
        <li>Service Account Token Creator</li>
        <li>Service Account User</li>
        <li>Compute Admin</li>
      </ul>
      <p>
        The Service Account has to be enabled for the Google Identity and Access Management API.
      </p>
      <p>
        Read the
        <a href="https://cloud.google.com/compute/docs/access/service-accounts">Service Account Documentation</a>
        on how to apply for credentials to service accounts.
      </p>
    `,
  },
  workloadIdentity: gcpWorkloadIdentity,
}
