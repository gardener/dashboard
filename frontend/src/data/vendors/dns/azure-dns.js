import {
  clientIdField,
  clientSecretField,
  subscriptionIdDetail,
  subscriptionIdField,
  tenantIdField,
  azureWorkloadIdentity,
} from '../infra/azure'

export const cloudField = {
  key: 'AZURE_CLOUD',
  label: 'Azure Cloud',
  type: 'select',
  defaultValue: '',
  omitWhenEmpty: true,
  values: [
    {
      title: 'Provider default (Azure Public)',
      value: '',
    },
    {
      title: 'AzurePublic',
      value: 'AzurePublic',
    },
    {
      title: 'AzureChina',
      value: 'AzureChina',
    },
    {
      title: 'AzureGovernment',
      value: 'AzureGovernment',
    },
  ],
}

export const help = `
  <p>
    Follow the steps as described in the Azure documentation to
    <a href="https://docs.microsoft.com/en-us/azure/dns/dns-sdk#create-a-service-principal-account">create a service principal account</a>
    and grant the service principal account 'DNS Zone Contributor' permissions to the resource group.
  </p>
`

export const fields = [
  { ...clientIdField, aliases: ['AZURE_CLIENT_ID'] },
  { ...clientSecretField, aliases: ['AZURE_CLIENT_SECRET'] },
  { ...tenantIdField, aliases: ['AZURE_TENANT_ID'] },
  { ...subscriptionIdField, aliases: ['AZURE_SUBSCRIPTION_ID'] },
  cloudField,
]

export default {
  name: 'azure-dns',
  displayName: 'Azure DNS',
  weight: 200,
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
        <li>Use the Entra application that will manage your DNS zones.</li>
        <li>Grant its service principal the DNS Zone Contributor role at the scope required by the DNS provider.</li>
        <li>Add a standard federated identity credential to the app registration using Gardener's issuer, the exact subject from <code>status.sub</code> and the configured audience.</li>
      </ul>
      <p class="mt-2"><a href="https://github.com/gardener/gardener-extension-shoot-dns-service/blob/master/docs/usage/workloadidentity/azure.md">Azure DNS with Workload Identity</a></p>
    `,
  },
}
