# Use Workload Identity credentials

Workload Identity lets Gardener authenticate to a provider using federation. The provider needs to trust your Gardener landscape's issuer and the identity's exact subject and audiences.

For the Credentials page overview and Secret-based setup, see [Manage project credentials](credentials.md).

## Create an identity and configure trust

1. Open **Credentials** in your project and select the plus button under **Infrastructure Credentials** or **DNS Credentials**.
2. Select your provider. If both credential types are available, **Workload Identity** is preselected. Select **Continue**, then enter a name, at least one JWT audience, and the provider configuration. An infrastructure identity also gets a same-name `CredentialsBinding`.
3. After creation, copy the **Subject** and **Audience** values. Expand **Provider help** in the dialog for instructions on configuring federation. The subject includes the identity's UID, so use the exact value returned by Gardener. You can reopen this information using **Details**. If the subject is still pending, refresh the Credentials page and open **Details**.

To find the issuer URL, use your Garden cluster context and read `workloadIdentityIssuerURL` in the `gardenerAPIServer` entry. See the [Gardener Info ConfigMap reference](https://gardener.cloud/docs/gardener/configmap/).

```sh
kubectl -n gardener-system-public get configmap gardener-info -o yaml
```

| Use | Supported providers |
| --- | --- |
| Infrastructure | AWS, Microsoft Azure, Google Cloud, IronCore Metal, Local |
| DNS | Amazon Route 53, Azure DNS, Azure Private DNS, Google Cloud DNS |

The available options depend on the project's cloud profiles, DNS extensions, and your permissions. Google Cloud Workload Identities require a valid Project ID. For Google Cloud DNS, use the project containing your DNS zones.

## Use the identity in a Shoot

Create the credential and configure federation before opening the Shoot wizard. Select the Workload Identity-backed binding in the infrastructure credential picker, or select the identity as the credential for the primary DNS provider or a `shoot-dns-service` provider. Use the kind icon to distinguish a Workload Identity from a same-name Secret. The infrastructure credential picker on an existing Shoot also accepts Workload Identity-backed bindings.

## Edit or remove an identity

Use **Details** to copy the subject, audiences, and provider fields and review the provider setup instructions. Expand **Raw provider configuration** to see the stored YAML. Use **Edit** to change audiences and supported provider fields. Some fields, such as the Azure Tenant and Subscription IDs, are fixed at creation. For a shared binding, open the owning project to view the identity.

Delete a credential when its Shoots no longer use it. If other bindings reference an infrastructure identity, you can remove the unused binding and keep the identity. The confirmation dialog shows whether the identity is included in the deletion request.
