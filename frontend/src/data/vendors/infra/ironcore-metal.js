export default {
  name: 'ironcore-metal',
  displayName: 'IronCore Metal',
  weight: 950,
  icon: 'ironcore.svg',
  workloadIdentity: {
    targetSystemType: 'ironcore-metal',
    omitProviderConfig: true,
    details: [{
      label: 'Audience',
      valueFrom: { key: ['spec', 'audiences'] },
    }],
    help: `
      <ul class="pl-4">
        <li>Use the audience your operator configured for the Metal API.</li>
        <li>The operator sets up trust for Gardener's issuer, permissions and the Metal namespace.</li>
      </ul>
    `,
  },
}
