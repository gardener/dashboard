import {
  projectDetail,
  serviceAccountField,
  gcpWorkloadIdentity,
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
    help: `
      <ul class="pl-4">
        <li>Use the project that contains your DNS zones.</li>
        <li>Configure provider trust with Gardener's issuer, the exact subject from <code>status.sub</code> and the configured JWT audiences.</li>
        <li>For Federation Provider Audience, use <code>audience</code> from the downloaded credential configuration.</li>
        <li>Grant the federated principal or impersonated service account permission to list zones and manage records. For impersonation, also grant the principal the Workload Identity User role on the service account and specify its impersonation URL.</li>
      </ul>
      <p class="mt-2"><a href="https://github.com/gardener/gardener-extension-shoot-dns-service/blob/master/docs/usage/workloadidentity/gcp.md">Google Cloud DNS with Workload Identity</a></p>
    `,
  },
}
