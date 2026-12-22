import {
  subscriptionIdDetail,
  azureWorkloadIdentity,
} from '../infra/azure'

import {
  fields,
  help,
} from './azure-dns'

export default {
  name: 'azure-private-dns',
  displayName: 'Azure Private DNS',
  weight: 300,
  icon: 'azure-dns.svg',
  secret: {
    details: [
      subscriptionIdDetail,
    ],
    fields,
    help,
  },
  workloadIdentity: {
    ...azureWorkloadIdentity,
    help: `
      <ul class="pl-4">
        <li>Use the Entra application that will manage your private DNS zones.</li>
        <li>Grant its service principal the Private DNS Zone Contributor role at the scope required by the DNS provider.</li>
        <li>Add a standard federated identity credential to the app registration using Gardener's issuer, the exact subject from <code>status.sub</code> and the configured audience.</li>
      </ul>
      <p class="mt-2"><a href="https://github.com/gardener/gardener-extension-shoot-dns-service/blob/master/docs/usage/workloadidentity/azure.md">Azure Private DNS with Workload Identity</a></p>
    `,
  },
}
