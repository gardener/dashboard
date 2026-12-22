export const accessKeyIdDetail = {
  label: 'Access Key ID',
  valueFrom: {
    key: ['accessKeyID'],
  },
}

export const accessKeyIdField = {
  key: 'accessKeyID',
  label: 'Access Key ID',
  hint: 'e.g. AKIAIOSFODNN7EXAMPLE',
  type: 'text',
  validators: {
    required: {
      type: 'required',
    },
    minLength: {
      type: 'minLength',
      length: 16,
    },
    maxLength: {
      type: 'maxLength',
      length: 128,
    },
    alphaNumUnderscore: {
      type: 'alphaNumUnderscore',
    },
  },
}

export const secretAccessKeyField = {
  key: 'secretAccessKey',
  label: 'Secret Access Key',
  hint: 'e.g. wJalrXUtnFEMIK7MDENG/bPxRfiCYzEXAMPLEKEY',
  type: 'text',
  sensitive: true,
  validators: {
    required: {
      type: 'required',
    },
    minLength: {
      type: 'minLength',
      length: 40,
    },
    base64: {
      type: 'base64',
    },
  },
}

export const workloadIdentityRoleArnField = {
  key: 'roleARN',
  path: ['roleARN'],
  label: 'IAM Role ARN',
  hint: 'arn:aws:iam::123456789012:role/gardener-workload-identity',
  type: 'text',
  validators: {
    required: { type: 'required' },
    roleARN: {
      type: 'regex',
      // The AWS extension accepts printable ASCII in the path and restricts the role name.
      pattern: /^arn:aws[a-z0-9-]*:iam::\d{12}:role(?:\/[!-~]+\/|\/)[\w+=,.@-]+$/,
      message: 'Enter a valid IAM role ARN',
    },
  },
}

export const awsWorkloadIdentity = {
  targetSystemType: 'aws',
  providerConfigDefaults: {
    apiVersion: 'aws.provider.extensions.gardener.cloud/v1alpha1',
    kind: 'WorkloadIdentityConfig',
  },
  fields: [workloadIdentityRoleArnField],
  details: [{
    label: 'Role ARN',
    valueFrom: { key: ['spec', 'targetSystem', 'providerConfig', 'roleARN'] },
  }],
  help: `
    <ul class="pl-4">
      <li>Register Gardener's issuer as an IAM OIDC identity provider. Find the issuer URL in the <code>gardener-info</code> ConfigMap in the Garden cluster.</li>
      <li>Use an IAM role with the permissions in the provider guide. Use an audience unique to this trust relationship and match it in the OIDC provider and the role's trust policy.</li>
      <li>Use the full subject from <code>status.sub</code>, including its UID, to restrict which identity can assume the role.</li>
    </ul>
    <p class="mt-2"><a href="https://github.com/gardener/gardener-extension-provider-aws/blob/master/docs/usage/usage.md#aws-workload-identity-federation">AWS Workload Identity Federation</a></p>
  `,
}

export default {
  name: 'aws',
  displayName: 'AWS',
  weight: 100,
  icon: 'aws.svg',
  secret: {
    details: [
      accessKeyIdDetail,
    ],
    fields: [
      accessKeyIdField,
      secretAccessKeyField,
    ],
  },
  workloadIdentity: awsWorkloadIdentity,
}
