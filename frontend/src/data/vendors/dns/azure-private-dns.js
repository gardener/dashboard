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
      <p>Use the Entra application that will manage your private DNS zones. Grant its service principal the Private DNS Zone Contributor role at the scope required by the DNS provider.</p>
      <p>After creation, add a standard federated identity credential to the app registration using Gardener's issuer, the exact subject from <code>status.sub</code> and the same audience you entered here.</p>
      <p><a href="https://github.com/gardener/gardener-extension-shoot-dns-service/blob/master/docs/usage/workloadidentity/azure.md">Azure Private DNS with Workload Identity</a></p>
    `,
  },
}
