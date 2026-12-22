export default {
  name: 'local',
  displayName: 'Local',
  weight: 10100,
  workloadIdentity: {
    targetSystemType: 'local',
    omitProviderConfig: true,
    audiencesDefault: ['provider-local'],
    details: [{
      label: 'Audience',
      valueFrom: { key: ['spec', 'audiences'] },
    }],
    help: `
      <ul class="pl-4">
        <li>For Gardener's local development setup, use the default audience <code>provider-local</code>.</li>
      </ul>
    `,
  },
}
