# Manage project credentials

Open **Credentials** in your project to manage the credentials Gardener uses for Shoots.

| Section | What the Shoot uses |
| --- | --- |
| **Infrastructure Credentials** | A `CredentialsBinding` that refers to a Secret or Workload Identity. When you create an infrastructure credential, the Dashboard creates a binding with the same name. |
| **DNS Credentials** | A Secret or Workload Identity selected directly in the DNS provider configuration. |

Use **Workload Identity** when your provider supports federation. Gardener authenticates with short-lived tokens after you configure trust. Use **Secret** when you already have provider credentials, such as an access key or a service account key. You manage the rotation of credentials stored in a Secret.

## Create a credential

1. Select the plus button under **Infrastructure Credentials** or **DNS Credentials**, then choose your provider. The choices depend on your project, the available providers, and your permissions.
2. If the Dashboard offers both credential types, it preselects **Workload Identity**. Choose the type you want and select **Continue**. If only one type is available, the provider form opens directly.
3. For a **Secret**, enter a name and fill in the provider fields. Use the help button if the form offers one, then select **Add Secret**. For a **Workload Identity**, follow the steps to create the identity and configure provider trust. [Use Workload Identity credentials](workload-identities.md#create-an-identity-and-configure-trust)

## Use a credential in a Shoot

- For infrastructure, select the binding in the Shoot creation wizard. To change the binding on an existing Shoot, use **Configure Credential** in the **Infrastructure** card when the action is available.
- For DNS, select the credential in the primary DNS provider configuration or in the provider settings for the `shoot-dns-service` extension.

Use the icon next to a credential to distinguish a Secret from a Workload Identity with the same name.

## Rotate a Secret

1. Create the replacement key or credential in the same provider account.
2. On the project's **Credentials** page, select the pencil icon on the Secret row, enter the new values, and select **Update Secret**. Shoots that use the Secret through other bindings will also pick up the replacement.
3. Reconcile all affected Shoots, or wait for their next scheduled maintenance. Wait for them to reconcile successfully before revoking the old credential in the provider account.

If a binding's Secret is missing, the **Edit** action can recreate that Secret with the values you enter.

## Remove a credential or binding

Check the **Used By** column and move any affected Shoots to a different credential before deleting one. Read the confirmation to see which resources the Dashboard will request to delete. When other bindings reference the same infrastructure credential, deleting one unused binding preserves the credential.

For clusters that still use a legacy `SecretBinding`, follow the migration guide before deleting their old binding. [Migrate SecretBindings to CredentialsBindings](migrate-secret-bindings.md)
