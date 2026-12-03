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
      <p>Use AWS federation with Gardener's issuer. Enter the ARN of a role with the Route 53 permissions in the guide and the audience configured for that trust relationship.</p>
      <p>After creation, match the audience and the full subject from <code>status.sub</code> in the role's trust policy.</p>
      <p><a href="https://github.com/gardener/gardener-extension-shoot-dns-service/blob/master/docs/usage/workloadidentity/aws.md">Route 53 with Workload Identity</a></p>
    `,
  },
}
