export const subscriptionIdDetail = {
  label: 'Subscription ID',
  valueFrom: {
    key: ['subscriptionID'],
  },
}

export const clientIdField = {
  key: 'clientID',
  label: 'Client Id',
  type: 'text',
  validators: {
    required: {
      type: 'required',
    },
    guid: {
      type: 'guid',
    },
  },
}

export const clientSecretField = {
  key: 'clientSecret',
  label: 'Client Secret',
  type: 'text',
  sensitive: true,
  validators: {
    required: {
      type: 'required',
    },
  },
}

export const tenantIdField = {
  key: 'tenantID',
  label: 'Tenant Id',
  type: 'text',
  validators: {
    required: {
      type: 'required',
    },
    guid: {
      type: 'guid',
    },
  },
}

export const subscriptionIdField = {
  key: 'subscriptionID',
  label: 'Subscription Id',
  type: 'text',
  validators: {
    required: {
      type: 'required',
    },
    guid: {
      type: 'guid',
    },
  },
}

export const workloadIdentityClientIdField = {
  ...clientIdField,
  label: 'Client ID',
  path: ['clientID'],
}

export const workloadIdentityTenantIdField = {
  ...tenantIdField,
  label: 'Tenant ID',
  path: ['tenantID'],
  immutableOnEdit: true,
}

export const workloadIdentitySubscriptionIdField = {
  ...subscriptionIdField,
  label: 'Subscription ID',
  path: ['subscriptionID'],
  immutableOnEdit: true,
}

export const azureWorkloadIdentity = {
  targetSystemType: 'azure',
  providerConfigDefaults: {
    apiVersion: 'azure.provider.extensions.gardener.cloud/v1alpha1',
    kind: 'WorkloadIdentityConfig',
  },
  fields: [
    workloadIdentityClientIdField,
    workloadIdentityTenantIdField,
    workloadIdentitySubscriptionIdField,
  ],
  details: [
    { label: 'Subscription ID', valueFrom: { key: ['spec', 'targetSystem', 'providerConfig', 'subscriptionID'] } },
    { label: 'Client ID', valueFrom: { key: ['spec', 'targetSystem', 'providerConfig', 'clientID'] } },
  ],
  help: `
    <ul class="pl-4">
      <li>Use the Client ID of your Microsoft Entra app registration, its Directory Tenant ID and the Azure Subscription ID. Tenant and subscription are fixed after creation.</li>
      <li>Add a standard federated identity credential to the app registration. Use Gardener's issuer from the <code>gardener-info</code> ConfigMap, the exact subject from <code>status.sub</code> and the configured audience.</li>
      <li>Grant the application's service principal the Azure permissions listed in the provider guide.</li>
    </ul>
    <p class="mt-2"><a href="https://github.com/gardener/gardener-extension-provider-azure/blob/master/docs/usage/usage.md#azure-workload-identity-federation">Azure Workload Identity Federation</a></p>
  `,
}

export default {
  name: 'azure',
  displayName: 'Azure',
  weight: 200,
  icon: 'azure.svg',
  secret: {
    details: [
      subscriptionIdDetail,
    ],
    fields: [
      clientIdField,
      clientSecretField,
      tenantIdField,
      subscriptionIdField,
    ],
    help: `
      <p>
        Before you can provision and access a Kubernetes cluster on Azure, you need to add account/subscription credentials.
        The Gardener needs the credentials of a service principal assigned to an account/subscription to provision
        and operate the Azure infrastructure for your Kubernetes cluster.
      </p>
      <p>
        Ensure that the service principal has the permissions defined
        <a href="https://github.com/gardener/gardener-extension-provider-azure/blob/master/docs/usage/azure-permissions.md">here</a>
        within your subscription assigned.
        If no fine-grained permissions are required then assign the <strong>Contributor</strong> role.
      </p>
      <p>
        Read the
        <a href="https://docs.microsoft.com/azure/active-directory/role-based-access-control-configure">IAM Console help section</a>
        on how to manage your credentials and subscriptions.
      </p>
    `,
  },
  workloadIdentity: azureWorkloadIdentity,
}
