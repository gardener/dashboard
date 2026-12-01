# Dashboard announcements

The Dashboard supports one UI-managed, cluster-wide announcement. The legacy
deployment-configured `frontendConfig.alert` is no longer displayed; migrate its
message to the dedicated announcement ConfigMap if it should remain visible.
Seed-scoped announcements are not supported.

## Storage and permissions

Pre-create the `dashboard-announcements` ConfigMap in the `garden` namespace of
the **virtual garden cluster**, using
[`example/01-configmap-dashboard-announcements.yaml`](../../example/01-configmap-dashboard-announcements.yaml).
Keep it separate from operator-generated configuration. Do not continually
reconcile its `data` from deployment configuration: that would overwrite UI edits.

The backend reads and writes it using its own configured garden credentials
(the backend service account in a service-account deployment). Reads use a
name-filtered informer. These credentials need `get`, `list`, `watch`, and `patch`
access to this ConfigMap. An RBAC rule can restrict those verbs using
`resourceNames: [dashboard-announcements]`; list/watch requests include the
corresponding name field selector. All authenticated Dashboard users can read the
announcement through the backend without ConfigMap access of their own.

Grant the backend identity these permissions in the garden cluster and bind the
Role to the service account or user used by the backend:

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: dashboard-announcement-backend
  namespace: garden
rules:
- apiGroups: [""]
  resources: [configmaps]
  resourceNames: [dashboard-announcements]
  verbs: [get, list, watch, patch]
```

Before writing with backend credentials, the backend checks the authenticated
user's `patch` permission on this ConfigMap in `garden`; read-only namespace
access is insufficient. User credentials are used only for this authorization
check, not for the ConfigMap write. For
example, the following Role can be bound to the appropriate garden administrators:

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: dashboard-announcement-editor
  namespace: garden
rules:
- apiGroups: [""]
  resources: [configmaps]
  resourceNames: [dashboard-announcements]
  verbs: [patch]
```

Users do not need `create` or `delete` permission. A missing ConfigMap cannot be
created through the UI; an operator must provision it first.

## User interface

Authorized users can open the editor using the gear icon beside **Dashboard
announcement configuration**, under **Global** on User Settings
(tooltip: **Manage dashboard announcement**).
The standalone dialog puts message text first, followed by severity (`info`,
`warning`, `error`, or `success`) and dismissal controls. The preview starts empty and is rendered
only when the user clicks **View Preview**. It stays inside the dialog and never writes
the ConfigMap. The draft preview and published banner use the same backend Markdown
renderer, including links, with HTML sanitization. Editing the message clears the
preview; click **View Preview** again to render the edited draft.

An empty message disables the banner without deleting its resource. **Clear
message** clears only the draft message; **Publish changes** publishes the change.
Identifier and severity are preserved, including when opening an empty stored
message. Publishing is disabled for unchanged or invalid drafts. Cancel and Close
never write and ask for confirmation when unpublished changes would be discarded.
Failed saves retain the draft. A concurrent-edit conflict requires reloading the
published announcement, with confirmation before replacing unpublished changes.
User Settings shows confirmation after publishing or removing an announcement.

The single **Dismissal behavior** control offers:

- **Keep dismissed announcements hidden**: dismissals survive future visits and
  message edits.
- **Show it again on each visit**: dismissals are temporary and can also reset
  when the message changes.

Identifiers are managed internally; existing identifiers and remembered dismissals
are preserved unless the operator explicitly changes the dismissal behavior.

Connected clients reload announcements when the ConfigMap changes and on socket
reconnection. Frontend state and banner rendering use a collection with a stable
item identity separate from dismissal identifiers. The current API and ConfigMap
still store one announcement; multiple-message publishing and seed scope are not
part of this V1 API.

## Backend API

`GET /api/announcement` returns the cached message, severity (`type`), identifier,
sanitized `messageHtml`, and ConfigMap `resourceVersion`. If there is no resource,
it returns an empty message and `info` severity.

`POST /api/announcement` patches supplied fields; omitted fields remain unchanged:

```json
{
  "message": "Ticket integration is unavailable. [View tickets](https://example.org).",
  "type": "warning",
  "identifier": "ticket-notice-v1",
  "resourceVersion": "123"
}
```

`identifier` and `resourceVersion` are optional. Empty `identifier` clears it.
The identifier limit is 256 characters.
Unknown fields and invalid severities are rejected.

Identical content is an authorized no-op: POST returns success without rewriting
the ConfigMap, even if a repeated request carries its earlier resource version.
For changed content, a supplied stale version returns HTTP 409. Actual patches
also include a fresh resource-version precondition to prevent racing writes.
There is no DELETE endpoint.

`POST /api/announcement/preview` renders a draft using the same validation
and Markdown conversion, without reading or writing the ConfigMap. It is available
to authenticated users. The dialog calls it only when **View Preview** is clicked;
**Publish changes** is the only action that writes announcement content.
