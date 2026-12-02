# Dashboard announcements

Users with `patch` permission on `garden/dashboard-announcements` can edit the
global banner under **User Settings → Global → Dashboard Announcement Configuration**.
Set Markdown text and severity; an empty message removes the banner. An optional
identifier remembers dismissals across visits. Change it to show the banner again.
Connected clients refresh automatically. Concurrent edits return a conflict;
close and reopen the editor to reload before retrying.

The backend creates the ConfigMap on first read or edit, copying `frontendConfig.alert`
(including the legacy default severity `error`). An existing ConfigMap, even with
an empty message, is never reseeded. Keep its data separate from deployment
reconciliation. After migration, remove the legacy setting; retain it temporarily
if rollback to the old Dashboard is needed. UI edits are not copied back, and old
browser dismissals do not carry over. Deleting the ConfigMap triggers creation again.

The backend requires `get/list/watch/patch` on this ConfigMap and `create`
on ConfigMaps in `garden`. Kubernetes cannot restrict `create` by resource name.
For gardener-operator deployments, grant equivalent permissions to the virtual
garden's `kube-system/gardener-dashboard` ServiceAccount in Gardener's
`pkg/component/gardener/dashboard/rbac.go` or a separate Role/RoleBinding.

`GET /api/announcement` returns `message`, `type`, `identifier`, sanitized `messageHtml`,
and `resourceVersion`. `POST /api/announcement` patches supplied fields; pass the
editor's `resourceVersion` to detect conflicts. Messages have no field-specific length cap.
