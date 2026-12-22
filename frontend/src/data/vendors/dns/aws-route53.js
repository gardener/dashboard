import {
  accessKeyIdDetail,
  accessKeyIdField,
  secretAccessKeyField,
  awsWorkloadIdentity,
} from '../infra/aws'

export default {
  name: 'aws-route53',
  displayName: 'Amazon Route53',
  weight: 100,
  icon: 'aws-route53.svg',
  secret: {
    details: [
      accessKeyIdDetail,
    ],
    fields: [
      { ...accessKeyIdField, aliases: ['AWS_ACCESS_KEY_ID'] },
      { ...secretAccessKeyField, aliases: ['AWS_SECRET_ACCESS_KEY'] },
      {
        key: 'region',
        aliases: ['AWS_REGION'],
        label: 'Region (optional)',
        hint: 'Overwrite default region of Route 53 endpoint. Required for certain regions. Example value: eu-central-1',
        type: 'text',
        omitWhenEmpty: true,
      },
    ],
  },
  workloadIdentity: {
    ...awsWorkloadIdentity,
    help: `
      <ul class="pl-4">
        <li>Use AWS federation with Gardener's issuer.</li>
        <li>Use an IAM role with the Route 53 permissions in the provider guide.</li>
        <li>Match the configured audience and full subject from <code>status.sub</code> in the role's trust policy.</li>
      </ul>
      <p class="mt-2"><a href="https://github.com/gardener/gardener-extension-shoot-dns-service/blob/master/docs/usage/workloadidentity/aws.md">Route 53 with Workload Identity</a></p>
    `,
  },
}
