import {
  projectDetail,
  serviceAccountField,
  gcpWorkloadIdentity,
  workloadIdentityProjectField,
  validateGcpProviderConfig,
} from '../infra/gcp'

export default {
  name: 'google-clouddns',
  displayName: 'Google Cloud DNS',
  weight: 400,
  icon: 'google-clouddns.svg',
  secret: {
    details: [
      projectDetail,
    ],
    fields: [
      serviceAccountField,
    ],
    help: `
      <p>
        You need to provide a service account and a key (serviceaccount.json) to allow the dns-controller-manager to authenticate and execute calls to Cloud DNS.
      </p>
      <p>
        For details on Cloud DNS see
        <a href="https://cloud.google.com/dns/docs/zones">Cloud DNS documentation</a>,
        and on Service Accounts see
        <a href="https://cloud.google.com/iam/docs/service-accounts">Service Account documentation</a>.
      </p>
      <p>
        The service account needs permissions on the hosted zone to list and change DNS records. For details on which permissions or roles are required see
        <a href="https://cloud.google.com/dns/docs/access-control">Access Control documentation</a>.
        A possible role is roles/dns.admin "DNS Administrator".
      </p>
    `,
  },
  workloadIdentity: {
    ...gcpWorkloadIdentity,
    fields: gcpWorkloadIdentity.fields.map(field => {
      if (field !== workloadIdentityProjectField) {
        return field
      }
      return {
        ...field,
        validators: {
          ...field.validators,
          required: { type: 'required', message: 'Enter the Google Cloud project ID' },
        },
      }
    }),
    validateProviderConfig: config => validateGcpProviderConfig(config, { requireProjectID: true }),
    help: `
      <p>Enter the project that contains your DNS zones. For JWT Audience, use the value your OIDC provider accepts in the token. For Federation Provider Audience, copy <code>audience</code> from the downloaded credential configuration.</p>
      <p>Grant the federated principal or impersonated service account permission to list zones and manage records. If you use impersonation, enter its URL and grant the principal the Workload Identity User role on the service account.</p>
      <p><a href="https://github.com/gardener/gardener-extension-shoot-dns-service/blob/master/docs/usage/workloadidentity/gcp.md">Google Cloud DNS with Workload Identity</a></p>
    `,
  },
}
